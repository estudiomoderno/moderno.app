begin;

create schema billing;
revoke all on schema billing from public, anon, authenticated;

create table billing.plans (
  code text primary key,
  seats integer not null check (seats > 0),
  storage_gb integer not null check (storage_gb > 0),
  secretary_monthly integer not null check (secretary_monthly >= 0),
  collaboration boolean not null,
  client_portal boolean not null,
  advanced_finance boolean not null
);
insert into billing.plans values
  ('free', 1, 1, 0, false, false, false),
  ('profesional', 1, 10, 50, false, true, true),
  ('estudio', 3, 60, 250, true, true, true),
  ('agencia', 10, 250, 1000, true, true, true);

-- Existing studies deliberately have no row and retain the established pilot access.
create table billing.study_accounts (
  estudio_id uuid primary key references public.estudios(id) on delete cascade,
  created_at timestamptz not null default clock_timestamp(),
  trial_started_at timestamptz,
  stripe_customer_id text unique check (stripe_customer_id ~ '^cus_[A-Za-z0-9]+$'),
  review_required_at timestamptz
);

create table billing.owner_access (
  estudio_id uuid primary key references public.estudios(id) on delete cascade,
  usuario_id uuid not null references auth.users(id) on delete cascade,
  granted_at timestamptz not null default clock_timestamp(),
  revoked_at timestamptz
);
create unique index billing_owner_active_identity on billing.owner_access(usuario_id) where revoked_at is null;

-- Retain the immutable audit record even if the privileged grant is later revoked.
create table billing.owner_access_audit (
  id uuid primary key default gen_random_uuid(),
  estudio_id uuid not null,
  usuario_id uuid not null,
  active boolean not null,
  actor text not null,
  reason text not null check (length(reason) between 1 and 500),
  recorded_at timestamptz not null default clock_timestamp()
);

create table billing.subscriptions (
  stripe_subscription_id text primary key check (stripe_subscription_id ~ '^sub_[A-Za-z0-9]+$'),
  estudio_id uuid not null references billing.study_accounts(estudio_id) on delete cascade,
  stripe_customer_id text not null check (stripe_customer_id ~ '^cus_[A-Za-z0-9]+$'),
  stripe_price_id text not null check (stripe_price_id ~ '^price_[A-Za-z0-9]+$'),
  stripe_product_id text not null check (stripe_product_id ~ '^prod_[A-Za-z0-9]+$'),
  plan text not null references billing.plans(code) check (plan <> 'free'),
  interval text not null check (interval in ('month', 'year')),
  status text not null check (status in ('incomplete','incomplete_expired','trialing','active','past_due','canceled','unpaid','paused')),
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean not null,
  stripe_invoice_id text check (stripe_invoice_id ~ '^in_[A-Za-z0-9]+$'),
  payment_confirmed boolean not null default false,
  paid_plan text references billing.plans(code) check (paid_plan <> 'free'),
  paid_through timestamptz,
  is_current boolean not null default true,
  created_at timestamptz not null default clock_timestamp(),
  refreshed_at timestamptz not null default clock_timestamp(),
  check ((paid_plan is null) = (paid_through is null)),
  check (current_period_end is null or current_period_start is null or current_period_end > current_period_start)
);
create index billing_subscriptions_study on billing.subscriptions(estudio_id);
create unique index billing_subscription_current_study on billing.subscriptions(estudio_id) where is_current;

create table billing.checkout_operations (
  id uuid primary key default gen_random_uuid(),
  estudio_id uuid not null references billing.study_accounts(estudio_id) on delete cascade,
  usuario_id uuid references auth.users(id) on delete set null,
  plan text not null references billing.plans(code) check (plan <> 'free'),
  interval text not null check (interval in ('month', 'year')),
  status text not null default 'open' check (status in ('open', 'completed', 'released')),
  stripe_session_id text unique check (stripe_session_id ~ '^cs_test_[A-Za-z0-9]+$'),
  stripe_subscription_id text unique references billing.subscriptions(stripe_subscription_id),
  checkout_url text check (length(checkout_url) <= 8192 and checkout_url ~ '^https://checkout\.stripe\.com/'),
  expires_at timestamptz,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp()
);
create index billing_checkout_study on billing.checkout_operations(estudio_id);
create unique index billing_checkout_open_per_study on billing.checkout_operations(estudio_id) where status = 'open';

create table billing.webhook_events (
  event_id text primary key check (event_id ~ '^evt_[A-Za-z0-9]+$'),
  event_type text not null,
  event_created bigint not null check (event_created > 0),
  estudio_id uuid references billing.study_accounts(estudio_id) on delete cascade,
  stripe_customer_id text,
  stripe_subscription_id text,
  checkout_operation_id uuid references billing.checkout_operations(id) on delete cascade,
  status text not null check (status in ('processing', 'applied', 'failed', 'unmapped')),
  lease_token uuid,
  lease_until timestamptz,
  attempts integer not null default 0 check (attempts >= 0),
  received_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  check ((status = 'processing') = (lease_token is not null and lease_until is not null))
);
create index billing_webhooks_study on billing.webhook_events(estudio_id);
create index billing_webhooks_lease on billing.webhook_events(estudio_id, lease_until) where status = 'processing';

alter table billing.plans enable row level security;
alter table billing.study_accounts enable row level security;
alter table billing.owner_access enable row level security;
alter table billing.owner_access_audit enable row level security;
alter table billing.subscriptions enable row level security;
alter table billing.checkout_operations enable row level security;
alter table billing.webhook_events enable row level security;
revoke all on all tables in schema billing from public, anon, authenticated, service_role;

create function billing.new_study() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into billing.study_accounts(estudio_id) values (new.id);
  return new;
end;
$$;
create trigger moderno_billing_new_study after insert on public.estudios
for each row execute function billing.new_study();

create function billing.require_admin(p_estudio uuid, p_usuario uuid) returns void
language plpgsql stable security invoker set search_path = '' as $$
begin
  if p_usuario is null or coalesce(public.app_rol_usuario(p_estudio, p_usuario), '') <> 'admin' then
    raise exception 'Solo el administrador de este estudio puede gestionar su facturación.' using errcode = '42501';
  end if;
end;
$$;

create function billing.owner_active(p_estudio uuid) returns boolean
language sql stable security invoker set search_path = '' as $$
  select exists (
    select 1 from billing.owner_access o
    where o.estudio_id = p_estudio and o.revoked_at is null
      and public.app_rol_usuario(o.estudio_id, o.usuario_id) = 'admin'
  );
$$;

create function billing.set_owner(p_estudio uuid, p_usuario uuid, p_active boolean, p_reason text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare previous billing.owner_access;
begin
  if p_active is null or coalesce(length(trim(p_reason)), 0) not between 1 and 500 then
    raise exception 'Se requiere una decisión y un motivo de auditoría.' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_estudio::text, 339));
  perform 1 from public.estudios where id = p_estudio for key share;
  if not found then raise exception 'Estudio no disponible.' using errcode = '22023'; end if;
  -- Serialize grants against commercial actions for managed studies.
  perform 1 from billing.study_accounts where estudio_id = p_estudio for update;
  select * into previous from billing.owner_access where estudio_id = p_estudio for update;
  if p_active then
    perform billing.require_admin(p_estudio, p_usuario);
    -- Password sign-up can confirm a technical login alias without proving the mailbox.
    if not exists (select 1 from auth.users u where u.id = p_usuario and u.email_confirmed_at is not null
      and u.email is not null and lower(u.email) not like '%@acceso.moderno.invalid') then
      raise exception 'La identidad debe estar verificada.' using errcode = '42501';
    end if;
    if previous.revoked_at is null and previous.usuario_id is not null then
      if previous.usuario_id = p_usuario then return false; end if;
      raise exception 'Revoca primero el privilegio anterior.' using errcode = '22023';
    end if;
    insert into billing.owner_access(estudio_id, usuario_id) values (p_estudio, p_usuario)
    on conflict (estudio_id) do update set usuario_id = excluded.usuario_id, granted_at = excluded.granted_at, revoked_at = null;
  else
    update billing.owner_access set revoked_at = clock_timestamp()
    where estudio_id = p_estudio and usuario_id = p_usuario and revoked_at is null;
    if not found then return false; end if;
  end if;
  insert into billing.owner_access_audit(estudio_id, usuario_id, active, actor, reason)
  values (p_estudio, p_usuario, p_active,
    coalesce(auth.uid()::text, nullif(current_setting('request.jwt.claim.role', true), ''), session_user::text), trim(p_reason));
  return true;
end;
$$;

create function billing.commercial_plan(p_estudio uuid, p_now timestamptz) returns text
language sql stable security invoker set search_path = '' as $$
  select coalesce((
    select s.paid_plan from billing.subscriptions s
    where s.estudio_id = p_estudio and s.is_current and s.paid_through > p_now and s.status <> 'canceled'
  ), (
    select 'estudio' from billing.study_accounts a
    where a.estudio_id = p_estudio and a.trial_started_at + interval '336 hours' > p_now
  ), 'free');
$$;

create function billing.overview(p_estudio uuid, p_usuario uuid) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
declare
  a billing.study_accounts;
  s billing.subscriptions;
  limits billing.plans;
  now_at timestamptz := statement_timestamp();
  trial_end timestamptz;
  stage text;
  active_plan text;
  owner_study boolean;
  trial_active boolean;
  paid_active boolean;
  subscription_open boolean;
begin
  perform billing.require_admin(p_estudio, p_usuario);
  owner_study := billing.owner_active(p_estudio);
  select * into a from billing.study_accounts where estudio_id = p_estudio;
  select * into s from billing.subscriptions where estudio_id = p_estudio and is_current;
  trial_end := a.trial_started_at + interval '336 hours';
  trial_active := coalesce(trial_end > now_at, false);
  paid_active := coalesce(s.paid_through > now_at and s.status <> 'canceled', false);
  subscription_open := coalesce(s.status not in ('canceled', 'incomplete_expired'), false);
  stage := case
    when owner_study and exists(select 1 from billing.owner_access where estudio_id = p_estudio and usuario_id = p_usuario and revoked_at is null) then 'owner'
    when a.estudio_id is null or owner_study then 'pilot'
    when paid_active then 'paid'
    when trial_active then 'trial'
    else 'free'
  end;
  active_plan := case stage when 'paid' then s.paid_plan when 'trial' then 'estudio' when 'free' then 'free' end;
  select * into limits from billing.plans where code = active_plan;
  return jsonb_build_object(
    'state', stage, 'plan', active_plan,
    'trial', jsonb_build_object(
      'available', stage = 'free' and a.trial_started_at is null and s.stripe_subscription_id is null and a.review_required_at is null,
      'started_at', a.trial_started_at, 'ends_at', trial_end,
      'days_remaining', case when stage = 'trial' then ceil(extract(epoch from trial_end - now_at) / 86400)::integer else 0 end
    ),
    'subscription', case when s.stripe_subscription_id is not null then jsonb_build_object(
      'status', s.status, 'interval', s.interval, 'current_period_end', s.current_period_end,
      'cancel_at_period_end', s.cancel_at_period_end
    ) end,
    'checkout_available', stage in ('free','trial') and not subscription_open and a.review_required_at is null,
    'portal_available', stage not in ('owner','pilot') and a.stripe_customer_id is not null,
    'review_required', a.review_required_at is not null,
    'entitlements', jsonb_build_object(
      'seats', limits.seats, 'storage_gb', limits.storage_gb, 'secretary_monthly', limits.secretary_monthly,
      'collaboration', coalesce(limits.collaboration, true), 'client_portal', coalesce(limits.client_portal, true),
      'advanced_finance', coalesce(limits.advanced_finance, true)
    )
  );
end;
$$;

create function public.app_billing_overview(p_estudio uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select billing.overview(p_estudio, auth.uid());
$$;

create function public.app_billing_start_trial(p_estudio uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare summary jsonb;
begin
  perform billing.require_admin(p_estudio, auth.uid());
  perform 1 from billing.study_accounts where estudio_id = p_estudio for update;
  summary := billing.overview(p_estudio, auth.uid());
  -- Repeat clicks during the trial return the existing end, never extend it.
  if summary->>'state' = 'trial' then return summary; end if;
  if not coalesce((summary #>> '{trial,available}')::boolean, false) then
    raise exception 'La prueba gratuita no está disponible para este estudio.' using errcode = '22023';
  end if;
  update billing.study_accounts set trial_started_at = statement_timestamp() where estudio_id = p_estudio;
  return billing.overview(p_estudio, auth.uid());
end;
$$;

-- Real commercial limit for newly managed studies, without changing role grants
-- or revoking existing memberships/invitations on downgrade.
create function billing.enforce_seats() returns trigger
language plpgsql security definer set search_path = '' as $$
declare seats_limit integer; occupied bigint;
begin
  perform 1 from billing.study_accounts where estudio_id = new.estudio_id for update;
  if not found or billing.owner_active(new.estudio_id) then return new; end if;
  select p.seats into strict seats_limit from billing.plans p
  where p.code = billing.commercial_plan(new.estudio_id, clock_timestamp());
  if tg_table_name = 'miembros' then
    if exists (select 1 from public.miembros m where m.estudio_id = new.estudio_id and m.user_id = new.user_id) then return new; end if;
  end if;
  select count(*) into occupied from public.miembros m where m.estudio_id = new.estudio_id;
  if tg_table_name = 'invitaciones' then
    if exists (select 1 from public.invitaciones i where i.estudio_id = new.estudio_id and lower(i.email) = lower(new.email)) then
      return new;
    end if;
    occupied := occupied + (select count(*) from public.invitaciones i where i.estudio_id = new.estudio_id);
  end if;
  if occupied >= seats_limit then
    raise exception 'El plan del estudio no dispone de plazas adicionales.' using errcode = 'PT409';
  end if;
  return new;
end;
$$;
create trigger moderno_billing_member_seats before insert on public.miembros
for each row execute function billing.enforce_seats();
do $$
begin
  -- Moderno Prueba may be provisioned without the separate invitation module.
  if to_regclass('public.invitaciones') is not null then
    execute 'create trigger moderno_billing_invitation_seats before insert on public.invitaciones for each row execute function billing.enforce_seats()';
  end if;
end;
$$;

create function billing.checkout_json(operation billing.checkout_operations, customer text) returns jsonb
language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'operation_id', operation.id, 'plan', operation.plan, 'interval', operation.interval,
    'stripe_customer_id', customer, 'stripe_session_id', operation.stripe_session_id,
    'checkout_url', operation.checkout_url, 'expires_at', operation.expires_at,
    'created_at', operation.created_at,
    'can_create', operation.status = 'open' and operation.stripe_session_id is null
      and operation.created_at + interval '23 hours' > statement_timestamp()
  );
$$;

create function public.app_billing_checkout_begin(p_estudio uuid, p_usuario uuid, p_plan text, p_interval text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a billing.study_accounts; op billing.checkout_operations;
begin
  perform billing.require_admin(p_estudio, p_usuario);
  if p_plan is null or p_plan not in ('profesional','estudio','agencia') or p_interval is null or p_interval not in ('month','year') then
    raise exception 'Plan o periodicidad no disponible.' using errcode = '22023';
  end if;
  select * into a from billing.study_accounts where estudio_id = p_estudio for update;
  if not found or billing.owner_active(p_estudio) or a.review_required_at is not null then
    raise exception 'Este estudio no puede abrir una contratación nueva.' using errcode = 'PT409';
  end if;
  if exists (select 1 from billing.subscriptions s where s.estudio_id = p_estudio and s.is_current and s.status not in ('canceled','incomplete_expired')) then
    raise exception 'El estudio ya tiene una suscripción. Gestiona su estado desde Facturación.' using errcode = 'PT409';
  end if;
  select * into op from billing.checkout_operations where estudio_id = p_estudio and status = 'open';
  if not found then
    insert into billing.checkout_operations(estudio_id, usuario_id, plan, interval)
    values (p_estudio, p_usuario, p_plan, p_interval) returning * into op;
  end if;
  return billing.checkout_json(op, a.stripe_customer_id);
end;
$$;

create function public.app_billing_checkout_customer(p_estudio uuid, p_usuario uuid, p_operation uuid, p_customer text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare current_customer text;
begin
  perform billing.require_admin(p_estudio, p_usuario);
  select stripe_customer_id into current_customer from billing.study_accounts where estudio_id = p_estudio for update;
  if not found or p_customer is null or p_customer !~ '^cus_[A-Za-z0-9]+$' or not exists (
    select 1 from billing.checkout_operations where id = p_operation and estudio_id = p_estudio and status = 'open'
  ) then raise exception 'Operación de contratación no disponible.' using errcode = 'PT409'; end if;
  if current_customer is not null and current_customer <> p_customer then
    raise exception 'El estudio ya tiene un cliente de facturación distinto.' using errcode = 'PT409';
  end if;
  update billing.study_accounts set stripe_customer_id = p_customer where estudio_id = p_estudio;
  return jsonb_build_object('stripe_customer_id', p_customer);
end;
$$;

create function public.app_billing_checkout_finish(p_estudio uuid, p_usuario uuid, p_operation uuid, p_session text, p_url text, p_expires_at timestamptz) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare customer text; op billing.checkout_operations;
begin
  perform billing.require_admin(p_estudio, p_usuario);
  select a.stripe_customer_id into customer from billing.study_accounts a where a.estudio_id = p_estudio for update;
  if customer is null or p_session is null or p_session !~ '^cs_test_[A-Za-z0-9]+$' or p_url is null or p_expires_at is null then
    raise exception 'No se pudo confirmar la sesión de contratación Sandbox.' using errcode = '22023';
  end if;
  select * into op from billing.checkout_operations where id = p_operation and estudio_id = p_estudio;
  if not found or op.status = 'released' or (op.stripe_session_id is not null and op.stripe_session_id <> p_session) then
    raise exception 'La sesión no corresponde a la contratación abierta.' using errcode = 'PT409';
  end if;
  if op.stripe_session_id is null then
    update billing.checkout_operations set stripe_session_id = p_session, checkout_url = p_url,
      expires_at = p_expires_at, updated_at = clock_timestamp()
    where id = p_operation returning * into op;
  end if;
  return billing.checkout_json(op, customer);
end;
$$;

create function public.app_billing_checkout_release(p_estudio uuid, p_usuario uuid, p_operation uuid, p_session text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform billing.require_admin(p_estudio, p_usuario);
  perform 1 from billing.study_accounts where estudio_id = p_estudio for update;
  update billing.checkout_operations set status = 'released', updated_at = clock_timestamp()
  where estudio_id = p_estudio and id = p_operation and stripe_session_id = p_session and status = 'open';
  return found;
end;
$$;

create function public.app_billing_portal_context(p_estudio uuid, p_usuario uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare summary jsonb; customer text; subscription text;
begin
  summary := billing.overview(p_estudio, p_usuario);
  if summary->>'state' not in ('pilot','owner') then
    select stripe_customer_id into customer from billing.study_accounts where estudio_id = p_estudio;
    select stripe_subscription_id into subscription from billing.subscriptions where estudio_id = p_estudio and is_current;
  end if;
  return jsonb_build_object(
    'stripe_customer_id', customer, 'stripe_subscription_id', subscription,
    'has_subscription', coalesce((summary #>> '{subscription,status}') not in ('canceled','incomplete_expired'), false),
    'checkout_available', summary->'checkout_available', 'portal_available', summary->'portal_available',
    'review_required', summary->'review_required'
  );
end;
$$;

create function public.app_billing_webhook_begin(
  p_id text, p_type text, p_created bigint, p_estudio uuid, p_customer text, p_subscription text,
  p_checkout_session text default null
) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  event billing.webhook_events;
  a billing.study_accounts;
  s billing.subscriptions;
  op billing.checkout_operations;
  token uuid := gen_random_uuid();
  moment timestamptz := clock_timestamp();
begin
  if p_id is null or p_id !~ '^evt_[A-Za-z0-9]+$' or p_created is null or p_created <= 0 or p_type is null
     or (p_type not in ('checkout.session.completed','checkout.session.async_payment_succeeded','invoice.paid','invoice.payment_failed',
        'charge.refunded','charge.dispute.created','radar.early_fraud_warning.created') and p_type !~ '^customer\.subscription\.[a-z_]+$') then
    raise exception 'Evento de facturación no válido.' using errcode = '22023';
  end if;
  perform pg_advisory_xact_lock(hashtextextended(p_id, 339));
  select * into event from billing.webhook_events where event_id = p_id;
  if event.status = 'applied' then return jsonb_build_object('outcome', 'duplicate'); end if;
  if event.status = 'processing' and event.lease_until > moment then return jsonb_build_object('outcome', 'busy'); end if;

  select * into a from billing.study_accounts where stripe_customer_id = p_customer for update;
  if found then
    if p_estudio is not null and p_estudio <> a.estudio_id then
      raise exception 'El cliente y el estudio no coinciden.' using errcode = 'PT409';
    end if;
    select * into s from billing.subscriptions where stripe_subscription_id = p_subscription;
    if s.stripe_subscription_id is not null and (s.estudio_id <> a.estudio_id or s.stripe_customer_id <> p_customer) then
      raise exception 'La suscripción no corresponde a este cliente.' using errcode = 'PT409';
    end if;
    if p_checkout_session is not null then
      select * into op from billing.checkout_operations
      where stripe_session_id = p_checkout_session and estudio_id = a.estudio_id and status <> 'released';
      if op.stripe_subscription_id is not null and op.stripe_subscription_id is distinct from p_subscription then
        raise exception 'La contratación consta para otra suscripción.' using errcode = 'PT409';
      end if;
    end if;
  elsif p_checkout_session is null then
    return jsonb_build_object('outcome','unrelated');
  end if;

  if a.estudio_id is null or (p_checkout_session is not null and op.id is null)
     or (p_subscription is not null and s.stripe_subscription_id is null and op.id is null) then
    insert into billing.webhook_events(event_id, event_type, event_created, estudio_id, stripe_customer_id, stripe_subscription_id, status, attempts)
    values (p_id, p_type, p_created, a.estudio_id, p_customer, p_subscription, 'unmapped', 1)
    on conflict (event_id) do update set status = 'unmapped', lease_token = null, lease_until = null,
      attempts = billing.webhook_events.attempts + 1, updated_at = clock_timestamp();
    return jsonb_build_object('outcome','unmapped');
  end if;

  -- Holding the study row serializes this reservation with other event claims.
  -- The durable lease stays held while the Edge Function reads Stripe outside SQL.
  moment := clock_timestamp();
  if exists (
    select 1 from billing.webhook_events e where e.estudio_id = a.estudio_id and e.event_id <> p_id
      and e.status = 'processing' and e.lease_until > moment
  ) then return jsonb_build_object('outcome','busy'); end if;

  insert into billing.webhook_events(event_id, event_type, event_created, estudio_id, stripe_customer_id, stripe_subscription_id,
    checkout_operation_id, status, lease_token, lease_until, attempts)
  values (p_id, p_type, p_created, a.estudio_id, p_customer, p_subscription, op.id, 'processing', token, moment + interval '90 seconds', 1)
  on conflict (event_id) do update set estudio_id = excluded.estudio_id, stripe_customer_id = excluded.stripe_customer_id,
    stripe_subscription_id = excluded.stripe_subscription_id, checkout_operation_id = excluded.checkout_operation_id,
    status = excluded.status, lease_token = excluded.lease_token, lease_until = excluded.lease_until,
    attempts = billing.webhook_events.attempts + 1, updated_at = clock_timestamp();
  return jsonb_build_object('outcome','claimed','token',token,'study_id',a.estudio_id,'stripe_customer_id',a.stripe_customer_id,
    'stripe_subscription_id',s.stripe_subscription_id,'checkout_operation_id',op.id,'checkout_plan',op.plan,'checkout_interval',op.interval);
end;
$$;

create function public.app_billing_webhook_finish(p_id text, p_token uuid, p_subscription jsonb, p_review_required boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  event billing.webhook_events;
  a billing.study_accounts;
  s billing.subscriptions;
  op billing.checkout_operations;
  plan_code text;
  plan_interval text;
  subscription_status text;
  period_start timestamptz;
  period_end timestamptz;
  is_paid boolean;
  recognized_plan text;
  recognized_paid_through timestamptz;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_id, 339));
  select * into event from billing.webhook_events where event_id = p_id;
  if not found or p_token is null or event.status <> 'processing' or event.lease_token is distinct from p_token then
    raise exception 'Esta reserva de webhook ya no es válida.' using errcode = 'PT409';
  end if;
  select * into a from billing.study_accounts where estudio_id = event.estudio_id for update;
  if a.stripe_customer_id is distinct from event.stripe_customer_id or event.lease_until <= clock_timestamp() then
    raise exception 'La reserva de facturación caducó o cambió el cliente.' using errcode = 'PT409';
  end if;

  if p_subscription is not null and p_subscription <> 'null'::jsonb then
    if jsonb_typeof(p_subscription) <> 'object' or event.stripe_subscription_id is null
      or p_subscription->>'stripe_customer_id' is distinct from event.stripe_customer_id
      or p_subscription->>'stripe_subscription_id' is distinct from event.stripe_subscription_id then
      raise exception 'La proyección no corresponde al evento reservado.' using errcode = 'PT409';
    end if;
    plan_code := p_subscription->>'plan';
    plan_interval := p_subscription->>'interval';
    subscription_status := p_subscription->>'status';
    period_start := (p_subscription->>'current_period_start')::timestamptz;
    period_end := (p_subscription->>'current_period_end')::timestamptz;
    is_paid := coalesce((p_subscription->>'payment_confirmed')::boolean, false);
    if is_paid and (period_end is null or period_start is null or p_subscription->>'stripe_invoice_id' is null) then
      raise exception 'El pago necesita factura y periodo confirmados.' using errcode = '22023';
    end if;
    select * into s from billing.subscriptions where stripe_subscription_id = event.stripe_subscription_id;
    if s.stripe_subscription_id is null then
      select * into op from billing.checkout_operations where id = event.checkout_operation_id and estudio_id = event.estudio_id;
      if op.id is null or op.status <> 'open' or op.stripe_session_id is null or op.plan is distinct from plan_code or op.interval is distinct from plan_interval then
        raise exception 'No se encontró la contratación confirmada para esta suscripción.' using errcode = 'PT409';
      end if;
      if exists (select 1 from billing.subscriptions existing where existing.estudio_id = event.estudio_id and existing.is_current
        and existing.status not in ('canceled','incomplete_expired')) then
        raise exception 'El estudio conserva otra suscripción abierta.' using errcode = 'PT409';
      end if;
      update billing.subscriptions set is_current = false where estudio_id = event.estudio_id and is_current;
    elsif s.estudio_id <> event.estudio_id or s.stripe_customer_id <> event.stripe_customer_id then
      raise exception 'La suscripción pertenece a otro estudio.' using errcode = 'PT409';
    end if;

    -- Preserve the last paid entitlement until its confirmed end. An observed
    -- schedule change or an unpaid invoice cannot elevate the commercial plan.
    recognized_plan := s.paid_plan;
    recognized_paid_through := s.paid_through;
    if is_paid and subscription_status = 'active' and (s.paid_through is null or period_end >= s.paid_through) then
      recognized_plan := plan_code;
      recognized_paid_through := period_end;
    end if;
    insert into billing.subscriptions(stripe_subscription_id, estudio_id, stripe_customer_id, stripe_price_id, stripe_product_id,
      plan, interval, status, current_period_start, current_period_end, cancel_at_period_end, stripe_invoice_id,
      payment_confirmed, paid_plan, paid_through)
    values (event.stripe_subscription_id, event.estudio_id, event.stripe_customer_id, p_subscription->>'stripe_price_id', p_subscription->>'stripe_product_id',
      plan_code, plan_interval, subscription_status, period_start, period_end, coalesce((p_subscription->>'cancel_at_period_end')::boolean,false),
      p_subscription->>'stripe_invoice_id', is_paid, recognized_plan, recognized_paid_through)
    on conflict (stripe_subscription_id) do update set stripe_price_id = excluded.stripe_price_id, stripe_product_id = excluded.stripe_product_id,
      plan = excluded.plan, interval = excluded.interval,
      status = case when billing.subscriptions.status = 'canceled' then 'canceled' else excluded.status end,
      current_period_start = excluded.current_period_start, current_period_end = excluded.current_period_end,
      cancel_at_period_end = excluded.cancel_at_period_end, stripe_invoice_id = excluded.stripe_invoice_id,
      payment_confirmed = excluded.payment_confirmed, paid_plan = excluded.paid_plan, paid_through = excluded.paid_through,
      refreshed_at = clock_timestamp();
    if op.id is not null then
      update billing.checkout_operations set status = 'completed', stripe_subscription_id = event.stripe_subscription_id,
        checkout_url = null, updated_at = clock_timestamp() where id = op.id;
    end if;
  end if;

  if p_review_required is true then
    update billing.study_accounts set review_required_at = coalesce(review_required_at, clock_timestamp()) where estudio_id = event.estudio_id;
  end if;
  update billing.webhook_events set status = 'applied', lease_token = null, lease_until = null, updated_at = clock_timestamp()
  where event_id = p_id;
  return jsonb_build_object('outcome','applied');
end;
$$;

create function public.app_billing_webhook_fail(p_id text, p_token uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended(p_id, 339));
  update billing.webhook_events set status = 'failed', lease_token = null, lease_until = null, updated_at = clock_timestamp()
  where event_id = p_id and status = 'processing' and lease_token = p_token;
  return found;
end;
$$;

revoke all on all functions in schema billing from public, anon, authenticated, service_role;
grant usage on schema billing to service_role;
grant execute on function billing.set_owner(uuid,uuid,boolean,text) to service_role;

revoke all on function public.app_billing_overview(uuid), public.app_billing_start_trial(uuid) from public, anon, authenticated, service_role;
grant execute on function public.app_billing_overview(uuid), public.app_billing_start_trial(uuid) to authenticated;

revoke all on function public.app_billing_checkout_begin(uuid,uuid,text,text),
  public.app_billing_checkout_customer(uuid,uuid,uuid,text), public.app_billing_checkout_finish(uuid,uuid,uuid,text,text,timestamptz),
  public.app_billing_checkout_release(uuid,uuid,uuid,text), public.app_billing_portal_context(uuid,uuid),
  public.app_billing_webhook_begin(text,text,bigint,uuid,text,text,text), public.app_billing_webhook_finish(text,uuid,jsonb,boolean),
  public.app_billing_webhook_fail(text,uuid) from public, anon, authenticated, service_role;
grant execute on function public.app_billing_checkout_begin(uuid,uuid,text,text),
  public.app_billing_checkout_customer(uuid,uuid,uuid,text), public.app_billing_checkout_finish(uuid,uuid,uuid,text,text,timestamptz),
  public.app_billing_checkout_release(uuid,uuid,uuid,text), public.app_billing_portal_context(uuid,uuid),
  public.app_billing_webhook_begin(text,text,bigint,uuid,text,text,text), public.app_billing_webhook_finish(text,uuid,jsonb,boolean),
  public.app_billing_webhook_fail(text,uuid) to service_role;

commit;

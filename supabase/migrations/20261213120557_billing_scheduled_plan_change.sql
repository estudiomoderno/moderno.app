begin;

create table billing.plan_changes (
  id uuid primary key default gen_random_uuid(),
  estudio_id uuid not null references billing.study_accounts(estudio_id) on delete cascade,
  usuario_id uuid references auth.users(id) on delete set null,
  stripe_subscription_id text not null references billing.subscriptions(stripe_subscription_id) on delete cascade,
  stripe_schedule_id text unique check (stripe_schedule_id ~ '^sub_sched_[A-Za-z0-9]+$'),
  old_plan text not null references billing.plans(code) check (old_plan <> 'free'),
  old_interval text not null check (old_interval in ('month', 'year')),
  plan text not null references billing.plans(code) check (plan <> 'free'),
  interval text not null check (interval in ('month', 'year')),
  state text not null default 'reserved' check (state in ('reserved', 'scheduled', 'applied')),
  effective_at timestamptz not null,
  created_at timestamptz not null default clock_timestamp(),
  updated_at timestamptz not null default clock_timestamp(),
  check ((old_plan, old_interval) <> (plan, interval)),
  check (state = 'reserved' or stripe_schedule_id is not null)
);
create index billing_plan_changes_study on billing.plan_changes(estudio_id);
create index billing_plan_changes_subscription on billing.plan_changes(stripe_subscription_id);
create unique index billing_plan_change_pending on billing.plan_changes(estudio_id) where state in ('reserved','scheduled');
alter table billing.plan_changes enable row level security;
revoke all on billing.plan_changes from public, anon, authenticated, service_role;

create function public.app_billing_change_context(p_estudio uuid, p_usuario uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare account billing.study_accounts; subscription billing.subscriptions; pending billing.plan_changes;
begin
  perform billing.require_admin(p_estudio, p_usuario);
  select * into account from billing.study_accounts where estudio_id = p_estudio;
  select * into subscription from billing.subscriptions where estudio_id = p_estudio and is_current;
  select * into pending from billing.plan_changes where estudio_id = p_estudio and state in ('reserved','scheduled');
  return jsonb_build_object(
    'can_change', coalesce(account.stripe_customer_id = subscription.stripe_customer_id
      and account.review_required_at is null and not billing.owner_active(p_estudio)
      and subscription.status = 'active' and not subscription.cancel_at_period_end
      and subscription.payment_confirmed and subscription.paid_plan = subscription.plan
      and subscription.paid_through >= subscription.current_period_end
      and subscription.current_period_end > clock_timestamp() + interval '5 minutes'
      and (pending.id is null or (pending.state = 'scheduled' and pending.effective_at < clock_timestamp())
        or (pending.state = 'reserved' and pending.created_at + interval '23 hours' > clock_timestamp())), false),
    'pending_operation_id', pending.id, 'pending_schedule_id', pending.stripe_schedule_id,
    'pending_plan', pending.plan, 'pending_interval', pending.interval,
    'scheduled_change', case when pending.state = 'scheduled' and pending.effective_at > clock_timestamp() then
      jsonb_build_object('plan', pending.plan, 'interval', pending.interval, 'effective_at', pending.effective_at) end);
end;
$$;

create function public.app_billing_change_begin(p_estudio uuid, p_usuario uuid, p_plan text, p_interval text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare account billing.study_accounts; subscription billing.subscriptions; pending billing.plan_changes;
begin
  perform billing.require_admin(p_estudio, p_usuario);
  if p_plan is null or p_plan not in ('profesional','estudio','agencia') or p_interval is null or p_interval not in ('month','year') then
    raise exception 'Plan o periodo inválido.' using errcode = '22023';
  end if;
  select * into account from billing.study_accounts where estudio_id = p_estudio for update;
  select * into subscription from billing.subscriptions where estudio_id = p_estudio and is_current;
  if account.stripe_customer_id is null or account.stripe_customer_id is distinct from subscription.stripe_customer_id
    or account.review_required_at is not null or billing.owner_active(p_estudio)
    or subscription.status is distinct from 'active' or subscription.cancel_at_period_end
    or subscription.payment_confirmed is distinct from true or subscription.paid_plan is distinct from subscription.plan
    or subscription.paid_through is null or subscription.current_period_end is null
    or subscription.paid_through < subscription.current_period_end
    or subscription.current_period_end <= clock_timestamp() + interval '5 minutes' then
    raise exception 'La suscripción no admite un cambio programado.' using errcode = '55000';
  end if;
  if (subscription.plan, subscription.interval) = (p_plan, p_interval) then
    raise exception 'El plan y periodo solicitados ya están activos.' using errcode = '55000';
  end if;

  update billing.plan_changes set state = 'applied', updated_at = clock_timestamp()
  where estudio_id = p_estudio and state = 'scheduled' and stripe_subscription_id = subscription.stripe_subscription_id
    and (plan, interval) = (subscription.plan, subscription.interval) and effective_at < clock_timestamp()
    and subscription.paid_through > effective_at;
  select * into pending from billing.plan_changes where estudio_id = p_estudio and state in ('reserved','scheduled');
  if pending.id is not null then
    if (pending.plan, pending.interval) <> (p_plan, p_interval) or
      pending.stripe_subscription_id <> subscription.stripe_subscription_id or
      pending.effective_at is distinct from subscription.current_period_end or
      (pending.state = 'reserved' and pending.created_at + interval '23 hours' <= clock_timestamp()) then
      raise exception 'Hay un cambio pendiente que requiere verificación.' using errcode = '55000';
    end if;
  else
    insert into billing.plan_changes(estudio_id, usuario_id, stripe_subscription_id, old_plan, old_interval, plan, interval, effective_at)
    values(p_estudio, p_usuario, subscription.stripe_subscription_id, subscription.plan, subscription.interval,
      p_plan, p_interval, subscription.current_period_end) returning * into pending;
  end if;
  return jsonb_build_object('operation_id', pending.id, 'created_at', pending.created_at, 'status', pending.state,
    'stripe_customer_id', account.stripe_customer_id, 'stripe_subscription_id', pending.stripe_subscription_id,
    'stripe_schedule_id', pending.stripe_schedule_id, 'effective_at', pending.effective_at,
    'old_plan', pending.old_plan, 'old_interval', pending.old_interval, 'plan', pending.plan, 'interval', pending.interval);
end;
$$;

create function public.app_billing_change_schedule(p_estudio uuid, p_usuario uuid, p_operation uuid, p_schedule text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  perform billing.require_admin(p_estudio, p_usuario);
  if p_schedule is null or p_schedule !~ '^sub_sched_[A-Za-z0-9]+$' then
    raise exception 'Programación inválida.' using errcode = '22023';
  end if;
  update billing.plan_changes set stripe_schedule_id = p_schedule, updated_at = clock_timestamp()
  where id = p_operation and estudio_id = p_estudio and state in ('reserved','scheduled')
    and (stripe_schedule_id is null or stripe_schedule_id = p_schedule);
  return found;
end;
$$;

create function public.app_billing_change_finish(p_estudio uuid, p_usuario uuid, p_operation uuid, p_schedule text, p_effective_at timestamptz)
returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform billing.require_admin(p_estudio, p_usuario);
  update billing.plan_changes set state = 'scheduled', updated_at = clock_timestamp()
  where id = p_operation and estudio_id = p_estudio and stripe_schedule_id = p_schedule
    and effective_at = p_effective_at and state in ('reserved','scheduled');
  return found;
end;
$$;

revoke all on function public.app_billing_change_context(uuid, uuid) from public, anon, authenticated;
revoke all on function public.app_billing_change_begin(uuid, uuid, text, text) from public, anon, authenticated;
revoke all on function public.app_billing_change_schedule(uuid, uuid, uuid, text) from public, anon, authenticated;
revoke all on function public.app_billing_change_finish(uuid, uuid, uuid, text, timestamptz) from public, anon, authenticated;
grant execute on function public.app_billing_change_context(uuid, uuid) to service_role;
grant execute on function public.app_billing_change_begin(uuid, uuid, text, text) to service_role;
grant execute on function public.app_billing_change_schedule(uuid, uuid, uuid, text) to service_role;
grant execute on function public.app_billing_change_finish(uuid, uuid, uuid, text, timestamptz) to service_role;

commit;

-- Run only against Moderno Prueba or a local test DB after both billing migrations.
begin;

insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
 ('33900000-0000-4000-8000-000000000011','change-339-admin@example.invalid',now(),'{}','{}'),
 ('33900000-0000-4000-8000-000000000012','change-339-other@example.invalid',now(),'{}','{}');
insert into public.estudios(id,nombre) values
 ('33900000-0000-4000-8000-000000000111','Cambio ficticio de plan'),
 ('33900000-0000-4000-8000-000000000112','Otro estudio ficticio');
insert into public.miembros(user_id,estudio_id,rol) values
 ('33900000-0000-4000-8000-000000000011','33900000-0000-4000-8000-000000000111','admin'),
 ('33900000-0000-4000-8000-000000000012','33900000-0000-4000-8000-000000000112','admin');
update billing.study_accounts set stripe_customer_id = 'cus_ChangeFixture339'
where estudio_id = '33900000-0000-4000-8000-000000000111';
insert into billing.subscriptions(estudio_id,stripe_customer_id,stripe_subscription_id,stripe_price_id,stripe_product_id,
 plan,interval,status,current_period_start,current_period_end,cancel_at_period_end,payment_confirmed,paid_plan,paid_through)
values('33900000-0000-4000-8000-000000000111','cus_ChangeFixture339','sub_ChangeFixture339',
 'price_1UmAyWDMoeLRgGbPDGUG0qwo','prod_VnmXgsLlQsUS6w','profesional','month','active',
 now()-interval '25 days', now()+interval '5 days', false,true,'profesional',now()+interval '5 days');

do $$ begin
  if has_table_privilege('authenticated','billing.plan_changes','SELECT') or
    has_function_privilege('authenticated','public.app_billing_change_begin(uuid,uuid,text,text)','EXECUTE') then
    raise exception 'An untrusted role can access the plan change ledger';
  end if;
end $$;

set local role service_role;
do $$ declare
  studio uuid := '33900000-0000-4000-8000-000000000111';
  admin uuid := '33900000-0000-4000-8000-000000000011';
  unrelated uuid := '33900000-0000-4000-8000-000000000012';
  first jsonb; retry jsonb; snapshot jsonb; operation uuid; effective_at timestamptz;
begin
  begin
    perform public.app_billing_change_begin(studio, unrelated, 'estudio', 'year');
    raise exception 'Cross-studio administrator was allowed to schedule a change';
  exception when insufficient_privilege then null; end;
  first := public.app_billing_change_begin(studio, admin, 'estudio', 'year');
  retry := public.app_billing_change_begin(studio, admin, 'estudio', 'year');
  operation := (first->>'operation_id')::uuid;
  effective_at := (first->>'effective_at')::timestamptz;
  if first is distinct from retry or effective_at <> now()+interval '5 days' then
    raise exception 'Plan change does not reuse an identical operation at the paid period end';
  end if;
  if not public.app_billing_change_schedule(studio,admin,operation,'sub_sched_ChangeFixture339')
    or public.app_billing_change_schedule(studio,admin,operation,'sub_sched_AnotherFixture339') then
    raise exception 'A Stripe schedule cannot be replaced once bound';
  end if;
  if public.app_billing_change_finish(studio,admin,operation,'sub_sched_ChangeFixture339',effective_at+interval '1 second')
    or not public.app_billing_change_finish(studio,admin,operation,'sub_sched_ChangeFixture339',effective_at) then
    raise exception 'The Stripe schedule must have the exact expected effective date';
  end if;
  begin
    perform public.app_billing_change_begin(studio, admin, 'agencia', 'year');
    raise exception 'A conflicting change was allowed';
  exception when object_not_in_prerequisite_state then null; end;
  snapshot := public.app_billing_change_context(studio,admin);
  if snapshot#>>'{scheduled_change,plan}' <> 'estudio' or snapshot#>>'{scheduled_change,interval}' <> 'year' then
    raise exception 'Confirmed schedule state is missing from billing context';
  end if;
end $$;
reset role;

do $$ begin
  if (select paid_plan from billing.subscriptions where stripe_subscription_id = 'sub_ChangeFixture339') <> 'profesional' then
    raise exception 'Scheduled change granted entitlements without a Stripe payment';
  end if;
end $$;

rollback;

-- Run only against Moderno Prueba or a local test DB after the billing migration.
-- All fixtures and billing mutations remain inside this transaction and roll back.
begin;

create function pg_temp.check_billing(value boolean, message text) returns void language plpgsql as $$
begin
  if value is not true then raise exception 'Billing check failed: %', message; end if;
end;
$$;

select pg_temp.check_billing(not has_schema_privilege('authenticated','billing','USAGE'), 'authenticated has no private billing access');
select pg_temp.check_billing(not has_schema_privilege('anon','billing','USAGE'), 'anon has no private billing access');
select pg_temp.check_billing(not has_table_privilege('service_role','billing.study_accounts','SELECT'), 'server must use scoped RPCs');
select pg_temp.check_billing(not has_function_privilege('authenticated','public.app_billing_webhook_finish(text,uuid,jsonb,boolean)','EXECUTE'), 'auth cannot settle payments');
select pg_temp.check_billing(not has_function_privilege('authenticated','public.app_billing_checkout_begin(uuid,uuid,text,text)','EXECUTE'), 'auth cannot bind checkout');
select pg_temp.check_billing(not has_function_privilege('authenticated','billing.set_owner(uuid,uuid,boolean,text)','EXECUTE'), 'auth cannot grant owner');
select pg_temp.check_billing(has_function_privilege('service_role','billing.set_owner(uuid,uuid,boolean,text)','EXECUTE'), 'trusted service can grant owner');

insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
 ('33900000-0000-4000-8000-000000000001','billing-339-admin@example.invalid',now(),'{}','{}'),
 ('33900000-0000-4000-8000-000000000002','billing-339-collaborator@example.invalid',now(),'{}','{}'),
 ('33900000-0000-4000-8000-000000000003','billing-339-collaborator2@example.invalid',now(),'{}','{}'),
 ('33900000-0000-4000-8000-000000000004','billing-339-extra@example.invalid',now(),'{}','{}'),
 ('33900000-0000-4000-8000-000000000005','billing-339-owner@example.invalid',now(),'{}','{}'),
 ('33900000-0000-4000-8000-000000000006','billing-339-pilot@example.invalid',now(),'{}','{}'),
 ('33900000-0000-4000-8000-000000000007','billing-339-unverified@example.invalid',null,'{}','{"email":"billing-339-owner@example.invalid"}');
insert into public.estudios(id,nombre) values
 ('33900000-0000-4000-8000-000000000101','Billing ficticio Free'),
 ('33900000-0000-4000-8000-000000000102','Billing ficticio propietario'),
 ('33900000-0000-4000-8000-000000000103','Billing ficticio piloto'),
 ('33900000-0000-4000-8000-000000000104','Billing ficticio sin verificar');
-- Represent an earlier enrollment with this test-only study. Never backfill actual pilot IDs.
delete from billing.study_accounts where estudio_id='33900000-0000-4000-8000-000000000103';
insert into public.miembros(user_id,estudio_id,rol) values
 ('33900000-0000-4000-8000-000000000001','33900000-0000-4000-8000-000000000101','admin'),
 ('33900000-0000-4000-8000-000000000005','33900000-0000-4000-8000-000000000102','admin'),
 ('33900000-0000-4000-8000-000000000006','33900000-0000-4000-8000-000000000103','admin'),
 ('33900000-0000-4000-8000-000000000007','33900000-0000-4000-8000-000000000104','admin');

set local role authenticated;
select set_config('request.jwt.claim.sub','33900000-0000-4000-8000-000000000001',true);
select pg_temp.check_billing(public.app_billing_overview('33900000-0000-4000-8000-000000000101')->>'state'='free', 'a new study begins on Free');
select pg_temp.check_billing((public.app_billing_overview('33900000-0000-4000-8000-000000000101')#>>'{entitlements,seats}')::int=1, 'Free has one seat');
select pg_temp.check_billing((public.app_billing_overview('33900000-0000-4000-8000-000000000101')#>>'{trial,available}')::boolean, 'new study can start trial');
do $$ begin
  begin perform public.app_billing_overview('33900000-0000-4000-8000-000000000102'); raise exception 'Cross-study read succeeded';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

do $$ begin
  begin insert into public.miembros(user_id,estudio_id,rol)
    values('33900000-0000-4000-8000-000000000002','33900000-0000-4000-8000-000000000101','colaborador');
    raise exception 'Free allowed an extra member'; exception when sqlstate 'PT409' then null; end;
  if to_regclass('public.invitaciones') is not null then
    begin insert into public.invitaciones(estudio_id,email,rol)
      values('33900000-0000-4000-8000-000000000101','extra-339@example.invalid','miembro');
      raise exception 'Free allowed an extra invitation'; exception when sqlstate 'PT409' then null; end;
  end if;
end $$;

set local role authenticated;
do $$ declare
  studio uuid := '33900000-0000-4000-8000-000000000101'; first jsonb; second jsonb;
begin
  first := public.app_billing_start_trial(studio);
  second := public.app_billing_start_trial(studio);
  perform pg_temp.check_billing(first->>'state'='trial' and first->>'plan'='estudio', 'the voluntary trial enables Estudio');
  perform pg_temp.check_billing(first#>>'{trial,ends_at}'=second#>>'{trial,ends_at}', 'repeated trial cannot extend its end');
  perform pg_temp.check_billing((first#>>'{trial,days_remaining}')::int=14, 'trial begins with exactly 14 days');
  perform pg_temp.check_billing(first->'subscription'='null'::jsonb, 'trial never creates a paid subscription');
end $$;
reset role;

insert into public.miembros(user_id,estudio_id,rol) values
 ('33900000-0000-4000-8000-000000000002','33900000-0000-4000-8000-000000000101','colaborador'),
 ('33900000-0000-4000-8000-000000000003','33900000-0000-4000-8000-000000000101','colaborador');
do $$ begin
  begin insert into public.miembros(user_id,estudio_id,rol)
    values('33900000-0000-4000-8000-000000000004','33900000-0000-4000-8000-000000000101','colaborador');
    raise exception 'Estudio trial allowed a fourth member'; exception when sqlstate 'PT409' then null; end;
end $$;
update billing.study_accounts set trial_started_at=now()-interval '15 days' where estudio_id='33900000-0000-4000-8000-000000000101';
select pg_temp.check_billing((select count(*)=3 from public.miembros where estudio_id='33900000-0000-4000-8000-000000000101'), 'expiry retains existing memberships');
select pg_temp.check_billing((select stripe_customer_id is null from billing.study_accounts where estudio_id='33900000-0000-4000-8000-000000000101'), 'Free and trial never create a Stripe customer');
set local role authenticated;
select pg_temp.check_billing(public.app_billing_overview('33900000-0000-4000-8000-000000000101')->>'state'='free', 'expired trial returns to Free');
do $$ begin
  begin perform public.app_billing_start_trial('33900000-0000-4000-8000-000000000101'); raise exception 'Trial renewed';
  exception when invalid_parameter_value then null; end;
end $$;
select set_config('request.jwt.claim.sub','33900000-0000-4000-8000-000000000002',true);
do $$ begin
  begin perform public.app_billing_overview('33900000-0000-4000-8000-000000000101'); raise exception 'Collaborator could read billing';
  exception when insufficient_privilege then null; end;
end $$;
reset role;

select set_config('request.jwt.claim.sub','',true);
set local role service_role;
select pg_temp.check_billing(billing.set_owner('33900000-0000-4000-8000-000000000102','33900000-0000-4000-8000-000000000005',true,'Fictitious verified owner check'), 'verified owner grant');
do $$ begin
  begin perform billing.set_owner('33900000-0000-4000-8000-000000000104','33900000-0000-4000-8000-000000000007',true,'Must reject unverified');
    raise exception 'Unverified user with editable owner metadata gained access'; exception when insufficient_privilege then null; end;
  begin perform public.app_billing_checkout_begin('33900000-0000-4000-8000-000000000102','33900000-0000-4000-8000-000000000005','profesional','month');
    raise exception 'Owner could start Checkout'; exception when sqlstate 'PT409' then null; end;
  begin perform public.app_billing_checkout_begin('33900000-0000-4000-8000-000000000103','33900000-0000-4000-8000-000000000006','profesional','month');
    raise exception 'Pilot could start Checkout'; exception when sqlstate 'PT409' then null; end;
end $$;
reset role;
update auth.users set email='billing-339-alias@acceso.moderno.invalid',email_confirmed_at=now()
where id='33900000-0000-4000-8000-000000000007';
set local role service_role;
do $$ begin
  begin perform billing.set_owner('33900000-0000-4000-8000-000000000104','33900000-0000-4000-8000-000000000007',true,'Reject a confirmed technical alias');
    raise exception 'Confirmation of a technical login alias granted owner'; exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','33900000-0000-4000-8000-000000000005',true);
select pg_temp.check_billing(public.app_billing_overview('33900000-0000-4000-8000-000000000102')->>'state'='owner', 'verified grant projects owner');
select pg_temp.check_billing(public.app_billing_overview('33900000-0000-4000-8000-000000000102')#>'{entitlements,seats}'='null'::jsonb, 'owner has no commercial seat cap');
select set_config('request.jwt.claim.sub','33900000-0000-4000-8000-000000000006',true);
select pg_temp.check_billing(public.app_billing_overview('33900000-0000-4000-8000-000000000103')->>'state'='pilot', 'pilot state is independent of Free');
reset role;

-- A second operation is never opened until Stripe confirms expiry of the first.
set local role service_role;
do $$ declare
  studio uuid := '33900000-0000-4000-8000-000000000101'; actor uuid := '33900000-0000-4000-8000-000000000001';
  first jsonb; second jsonb; operation uuid; checkout jsonb; claim jsonb; result jsonb;
  ts bigint := extract(epoch from clock_timestamp())::bigint; subscription jsonb;
begin
  first := public.app_billing_checkout_begin(studio, actor, 'profesional', 'month');
  second := public.app_billing_checkout_begin(studio, actor, 'agencia', 'year');
  operation := (first->>'operation_id')::uuid;
  perform pg_temp.check_billing(first->>'operation_id'=second->>'operation_id' and second->>'plan'='profesional', 'checkout has one open operation across competing choices');
  perform pg_temp.check_billing((first->>'can_create')::boolean and first->>'created_at' is not null, 'new checkout may provision Stripe');
  perform public.app_billing_checkout_customer(studio, actor, operation, 'cus_BillingFixture339');
  checkout := public.app_billing_checkout_finish(studio, actor, operation, 'cs_test_BillingOldExpired339','https://checkout.stripe.com/c/pay/cs_test_BillingOldExpired339', now()-interval '1 minute');
  perform pg_temp.check_billing(not public.app_billing_checkout_release(studio, actor, operation, 'cs_test_notOurSession339'), 'releasing a wrong session fails');
  perform pg_temp.check_billing(public.app_billing_checkout_release(studio, actor, operation, 'cs_test_BillingOldExpired339'), 'confirmed expired session releases the operation');
  second := public.app_billing_checkout_begin(studio, actor, 'profesional', 'month');
  perform pg_temp.check_billing(operation<>(second->>'operation_id')::uuid, 'explicit release permits a new attempt');
  operation := (second->>'operation_id')::uuid;
  checkout := public.app_billing_checkout_finish(studio, actor, operation, 'cs_test_BillingFixture339','https://checkout.stripe.com/c/pay/cs_test_BillingFixture339', now()+interval '1 hour');
  perform pg_temp.check_billing(checkout->>'stripe_session_id'='cs_test_BillingFixture339', 'checkout session links to the operation');
  perform pg_temp.check_billing(not (public.app_billing_portal_context(studio,actor)->>'has_subscription')::boolean, 'Checkout response cannot grant a subscription');

  claim := public.app_billing_webhook_begin('evt_BillingBeforeCheckout339','invoice.paid',ts,null,'cus_BillingFixture339','sub_BillingFixture339');
  perform pg_temp.check_billing(claim->>'outcome'='unmapped', 'unordered invoice cannot bind an unknown subscription');
  claim := public.app_billing_webhook_begin('evt_BillingCheckout339','checkout.session.completed',ts,null,'cus_BillingFixture339','sub_BillingFixture339','cs_test_BillingFixture339');
  perform pg_temp.check_billing(claim->>'outcome'='claimed' and claim->>'checkout_operation_id'=operation::text and claim->>'stripe_subscription_id' is null, 'only a correlated Checkout may bind a new subscription');
  perform pg_temp.check_billing(public.app_billing_webhook_begin('evt_BillingRisk339','charge.refunded',ts,null,'cus_BillingFixture339',null)->>'outcome'='busy', 'other events wait for the study lease');

  subscription := jsonb_build_object('stripe_customer_id','cus_BillingFixture339','stripe_subscription_id','sub_BillingFixture339',
    'stripe_product_id','prod_BillingFixture339','stripe_price_id','price_BillingFixture339','plan','profesional','interval','month','status','active',
    'current_period_start',now()-interval '1 day','current_period_end',now()+interval '29 days','cancel_at_period_end',false,'payment_confirmed',false);
  result := public.app_billing_webhook_finish('evt_BillingCheckout339',(claim->>'token')::uuid,subscription,false);
  perform pg_temp.check_billing(result->>'outcome'='applied', 'checkout event persists subscription without granting an unpaid entitlement');
  perform pg_temp.check_billing(public.app_billing_webhook_begin('evt_BillingCheckout339','checkout.session.completed',ts,null,'cus_BillingFixture339','sub_BillingFixture339','cs_test_BillingFixture339')->>'outcome'='duplicate','webhook replay applies once');
  perform pg_temp.check_billing((public.app_billing_portal_context(studio,actor)->>'has_subscription')::boolean, 'linked subscription is available to the administrator portal');
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','33900000-0000-4000-8000-000000000001',true);
select pg_temp.check_billing(public.app_billing_overview('33900000-0000-4000-8000-000000000101')->>'state'='free', 'active Stripe status without confirmed payment grants no paid entitlement');
reset role;

set local role service_role;
do $$ declare
  ts bigint := extract(epoch from clock_timestamp())::bigint; claim jsonb; subscription jsonb;
begin
  claim := public.app_billing_webhook_begin('evt_BillingBeforeCheckout339','invoice.paid',ts,null,'cus_BillingFixture339','sub_BillingFixture339');
  perform pg_temp.check_billing(claim->>'outcome'='claimed' and claim->>'stripe_subscription_id'='sub_BillingFixture339', 'unordered invoice retries after Checkout is mapped');
  subscription := jsonb_build_object('stripe_customer_id','cus_BillingFixture339','stripe_subscription_id','sub_BillingFixture339',
    'stripe_product_id','prod_BillingFixture339','stripe_price_id','price_BillingFixture339','plan','profesional','interval','month','status','active',
    'current_period_start',now()-interval '1 day','current_period_end',now()+interval '29 days','cancel_at_period_end',false,
    'payment_confirmed',true,'stripe_invoice_id','in_BillingFixture339');
  perform public.app_billing_webhook_finish('evt_BillingBeforeCheckout339',(claim->>'token')::uuid,subscription,false);
  subscription := subscription || '{"plan":"agencia","stripe_price_id":"price_BillingAgencia339","payment_confirmed":false}'::jsonb;
  claim := public.app_billing_webhook_begin('evt_BillingFuturePlan339','customer.subscription.updated',ts,null,'cus_BillingFixture339','sub_BillingFixture339');
  perform public.app_billing_webhook_finish('evt_BillingFuturePlan339',(claim->>'token')::uuid,subscription,false);
  claim := public.app_billing_webhook_begin('evt_BillingRisk339','charge.refunded',ts,null,'cus_BillingFixture339',null);
  perform public.app_billing_webhook_finish('evt_BillingRisk339',(claim->>'token')::uuid,null,true);
end $$;
reset role;
set local role authenticated;
select pg_temp.check_billing(public.app_billing_overview('33900000-0000-4000-8000-000000000101')->>'state'='paid', 'verified payment grants paid status');
select pg_temp.check_billing(public.app_billing_overview('33900000-0000-4000-8000-000000000101')->>'plan'='profesional', 'unpaid change preserves the last paid plan');
select pg_temp.check_billing((public.app_billing_overview('33900000-0000-4000-8000-000000000101')->>'review_required')::boolean, 'risk requires review but retains data');
select pg_temp.check_billing(public.app_billing_overview('33900000-0000-4000-8000-000000000101')::text !~ '(cus_|sub_|in_Billing|price_)', 'client projection contains no Stripe IDs');
reset role;

select pg_temp.check_billing((select count(*)=1 from billing.owner_access_audit where estudio_id='33900000-0000-4000-8000-000000000102'), 'grant has one audit record');
select pg_temp.check_billing(billing.set_owner('33900000-0000-4000-8000-000000000102','33900000-0000-4000-8000-000000000005',false,'Fictitious owner revocation check'), 'owner grant can be revoked explicitly');
select pg_temp.check_billing((select count(*)=2 from billing.owner_access_audit where estudio_id='33900000-0000-4000-8000-000000000102'), 'revocation adds a separate audit record');

select 'PASS: signed study roles, Free/trial expiry, owner verification and audit, pilot retention, seats, checkout, webhook leasing, paid rights and isolation' as result;
rollback;

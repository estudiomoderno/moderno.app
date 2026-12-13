-- Only Moderno Prueba. Exercise its installed enrollment RPC and roll back all data.
begin;

insert into auth.users(id,email,email_confirmed_at,raw_app_meta_data,raw_user_meta_data) values
 ('33900000-0000-4000-8000-000000000021','billing-339-email-enrollment@example.invalid',now(),'{"provider":"email"}','{}'),
 ('33900000-0000-4000-8000-000000000022','billing-339-google-enrollment@example.invalid',now(),'{"provider":"google"}','{}');

set local role authenticated;
do $$
declare actor uuid; enrolled jsonb; study uuid;
begin
  foreach actor in array array['33900000-0000-4000-8000-000000000021'::uuid,'33900000-0000-4000-8000-000000000022'::uuid] loop
    perform set_config('request.jwt.claim.sub',actor::text,true);
    enrolled := public.unirse_al_estudio();
    study := (enrolled->>'estudio_id')::uuid;
    if study is null or enrolled->>'rol' is distinct from 'admin' then raise exception 'Enrollment did not create an administrable study'; end if;
    if public.app_billing_overview(study)->>'state' is distinct from 'free' then raise exception 'An enrolled study did not begin on Free'; end if;
    if (public.unirse_al_estudio()->>'estudio_id')::uuid is distinct from study then raise exception 'Repeated enrollment created a different study'; end if;
  end loop;
end $$;
reset role;

do $$
begin
  if (select count(*) from public.miembros m join billing.study_accounts a on a.estudio_id=m.estudio_id
      where m.user_id in ('33900000-0000-4000-8000-000000000021','33900000-0000-4000-8000-000000000022')
        and a.trial_started_at is null and a.stripe_customer_id is null
        and billing.commercial_plan(a.estudio_id,now()+interval '10 years')='free') <> 2 then
    raise exception 'Free enrollment did not remain independent of a trial, Stripe and time';
  end if;
end $$;

select 'PASS: actual enrollment RPC, two identities, Free with no Stripe and no expiry' as result;
rollback;

-- Only for Moderno Prueba. Never uses the customer tables.
create schema moderno_admin;
revoke all on schema moderno_admin from public, anon, authenticated;
create table moderno_admin.rules(kind text primary key, readers text not null, writers text not null);
insert into moderno_admin.rules values
('home','01234567',''),
('tasks','01234567','01234567'),
('calendar','01234567','01234567'),
('chat','01234567','01234567'),
('clients','01234','012'),
('users','01234','014'),
('leads','0126','012'),
('plans','01234','013'),
('invoices','013','03'),
('promos','01236','0136'),
('education','0127','017'),
('partners','01236','0126'),
('support','014','014'),
('bugs','0145','0145'),
('releases','014567','015'),
('academy','01467','017'),
('news','012467','016'),
('brands','01267','016'),
('ai','0135','015'),
('integrations','0145','015'),
('stats','01',''),
('team','01','0'),
('system','015','015'),
('security','01',''),
('settings','01','0');
create table moderno_admin.entries(
 id uuid primary key default gen_random_uuid(), kind text not null references moderno_admin.rules,
 data jsonb not null check(jsonb_typeof(data)='object' and octet_length(data::text)<32000),
 rev int not null default 1, archived boolean not null default false,
 created timestamptz not null default now(), updated timestamptz not null default now()
);
create unique index ma_emails on moderno_admin.entries (kind,lower(data->>'email')) where kind in ('team','users') and not archived;
create unique index ma_codes on moderno_admin.entries(kind,lower(data->>'title')) where kind in ('invoices','promos') and not archived;
create unique index ma_settings on moderno_admin.entries((data->>'category')) where kind='settings' and not archived and data->>'status'='Activa';
create index ma_entries_kind on moderno_admin.entries(kind,updated desc);
create table moderno_admin.events(
 id bigint generated always as identity primary key, actor uuid not null, actor_name text not null,
 kind text not null, item uuid, action text not null, label text, at timestamptz not null default clock_timestamp()
);
create table moderno_admin.comments(
 id uuid primary key default gen_random_uuid(), item uuid not null references moderno_admin.entries,
 author text not null, body text not null check(length(body) between 1 and 4000), at timestamptz not null default clock_timestamp()
);
create index ma_notes on moderno_admin.comments(item,at);
alter table moderno_admin.entries enable row level security;
alter table moderno_admin.rules enable row level security;
alter table moderno_admin.events enable row level security;
alter table moderno_admin.comments enable row level security;
revoke all on all tables in schema moderno_admin from public, anon, authenticated;
-- Deny all client access. Edge verifies the bearer with GoTrue; recheck the session and role on every call.
create function moderno_admin.run(op text, actor_id uuid, sid uuid, args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $fn$
declare
 me moderno_admin.entries; rec moderno_admin.entries;
 rank text; k text:=args->>'kind'; target uuid:=(args->>'id')::uuid;
 payload jsonb:=args->'data'; email text; result jsonb; change text; relation text; refkind text;
begin
 if op='allowed' then
   return to_jsonb(exists(select 1 from moderno_admin.entries where kind='team' and not archived and data->>'status'='Activo' and lower(data->>'email')=lower(args->>'email')));
 end if;
 select lower(u.email) into email from auth.users u join auth.sessions s on s.user_id=u.id
 where u.id=actor_id and s.id=sid and s.aal='aal2' and (s.not_after is null or s.not_after>now())
 and s.created_at > now()-interval '10 hours' and u.email_confirmed_at is not null
 and u.deleted_at is null and (u.banned_until is null or u.banned_until<now());
 if email is null then raise insufficient_privilege; end if;
 select * into me from moderno_admin.entries where kind='team' and not archived and data->>'status'='Activo' and lower(data->>'email')=email for share;
 rank:=(array_position(array['Superadministrador','Dirección','Comercial','Administración','Soporte','Desarrollo','Marketing','Formación'],me.data->>'role')-1)::text;
 if rank is null then raise insufficient_privilege; end if;
 if op in ('open','close') then
   insert into moderno_admin.events(actor,actor_name,kind,item,action,label) values(me.id,me.data->>'title','security',me.id,op,me.data->>'role');
 end if;
 if op in ('read','open') then
   select jsonb_build_object(
    'me',me.data||jsonb_build_object('id',me.id),
    'studios',case when rank='5' then coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',data->>'title')) from moderno_admin.entries where kind='clients' and not archived),'[]') else '[]'::jsonb end,
    'staff',coalesce((select jsonb_agg(jsonb_build_object('id',id,'title',data->>'title','status',data->>'status')) from moderno_admin.entries where kind='team' and not archived),'[]'),
    'rows',coalesce((select jsonb_agg(e.data||jsonb_build_object('id',e.id,'kind',e.kind,'rev',e.rev,'created',e.created,'updated',e.updated,'archived',e.archived) order by e.updated desc)
     from moderno_admin.entries e join moderno_admin.rules r using(kind) where strpos(r.readers,rank)>0),'[]'),
    'comments',coalesce((select jsonb_agg(to_jsonb(c) order by c.at) from moderno_admin.comments c join moderno_admin.entries e on c.item=e.id join moderno_admin.rules r using(kind) where strpos(r.readers,rank)>0),'[]'),
    'events',coalesce((select jsonb_agg(to_jsonb(a) order by a.id desc) from (select ev.* from moderno_admin.events ev join moderno_admin.rules r using(kind)
      where rank in ('0','1') or (ev.actor=me.id and strpos(r.readers,rank)>0) order by ev.id desc limit 500) a),'[]')
   ) into result;
   return result;
 elsif op='close' then return 'true';
 end if;
 if not exists(select 1 from moderno_admin.rules where kind=k and strpos(writers,rank)>0) then raise insufficient_privilege; end if;
 if target is not null then
   select * into rec from moderno_admin.entries where id=target and kind=k for update;
   if rec.id is null or rec.rev is distinct from (args->>'rev')::integer then raise exception 'conflict'; end if;
   if target=me.id and k='team' then raise exception 'self_change'; end if;
   if k='team' and payload->>'email' is distinct from rec.data->>'email' and op='save' then raise exception 'immutable_email'; end if;
 end if;
 if op='save' then
   if rec.archived then raise exception 'conflict'; end if;
   if k='team' and (payload->>'role' is null or payload->>'role' not in ('Superadministrador','Dirección','Comercial','Administración','Soporte','Desarrollo','Marketing','Formación')) then raise insufficient_privilege; end if;
   foreach relation in array array['owner','client','ticket'] loop
     refkind:=case relation when 'owner' then 'team' when 'client' then 'clients' when 'ticket' then 'support' end;
     if payload ? relation and (rec.data->>relation is distinct from payload->>relation)
       and not exists(select 1 from moderno_admin.entries a join moderno_admin.rules b using(kind) where a.id=(payload->>relation)::uuid and a.kind=refkind and not a.archived
       and (relation='owner' and a.data->>'status'='Activo' or relation<>'owner' and (strpos(b.readers,rank)>0 or (rank='5' and k='ai' and relation='client'))) for share of a)
       then raise exception 'invalid_relation'; end if;
   end loop;
   if target is null then
     insert into moderno_admin.entries(kind,data) values (k,payload) returning * into rec;
     change:='create';
   else
     update moderno_admin.entries set data=payload,rev=rev+1,updated=clock_timestamp() where id=target returning * into rec;
     change:='edit';
   end if;
 elsif op='comment' and rec.id is not null and not rec.archived then
   insert into moderno_admin.comments(item,author,body) values(target,me.data->>'title',trim(args->>'body'));
   change:='comment';
 elsif op in ('archive','restore') and rec.id is not null and k<>'team' then
   if op='archive' and exists(select 1 from moderno_admin.entries where not archived and target::text in (data->>'client',data->>'ticket')) then raise exception 'linked'; end if;
   if op='restore' and exists(select 1 from moderno_admin.entries where archived and id::text in (rec.data->>'client',rec.data->>'ticket')) then raise exception 'linked'; end if;
   update moderno_admin.entries set archived=(op='archive'),rev=rev+1,updated=clock_timestamp() where id=target returning * into rec;
   change:=op;
 else raise insufficient_privilege;
 end if;
 insert into moderno_admin.events(actor,actor_name,kind,item,action,label) values(me.id,me.data->>'title',k,rec.id,change,rec.data->>'title');
 return jsonb_build_object('id',rec.id,'rev',rec.rev);
end; $fn$;
revoke all on function moderno_admin.run(text,uuid,uuid,jsonb) from public,anon,authenticated;
grant usage on schema moderno_admin to service_role;
grant execute on function moderno_admin.run(text,uuid,uuid,jsonb) to service_role;
create function public.moderno_staff_rpc(op text,actor_id uuid,sid uuid,args jsonb) returns jsonb
language sql security invoker set search_path='' as $$select moderno_admin.run(op,actor_id,sid,args)$$;
revoke all on function public.moderno_staff_rpc(text,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.moderno_staff_rpc(text,uuid,uuid,jsonb) to service_role;

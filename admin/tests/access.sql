begin;
do $test$
declare
 u uuid:=gen_random_uuid(); sess uuid:=gen_random_uuid(); staff uuid; first jsonb; snap jsonb; c uuid; roles text[]:=array['Superadministrador','Dirección','Comercial','Administración','Soporte','Desarrollo','Marketing','Formación'];
 r text; allow boolean; m record; granted integer:=0; denied integer:=0;
begin
 insert into auth.users (id,email,email_confirmed_at,created_at,updated_at) values (u,u::text||'@example.invalid',now(),now(),now());
 insert into auth.sessions (id,user_id,aal,created_at,updated_at) values(sess,u,'aal1',now(),now());
 begin
  perform moderno_admin.run('read',u,sess,'{}'); raise exception 'unapproved access';
 exception when insufficient_privilege then null; end;
 insert into moderno_admin.entries(kind,data) values ('team',jsonb_build_object('title','Cuenta de prueba','email',u::text||'@example.invalid','status','Activo','role',roles[1])) returning id into staff;
 begin
  perform moderno_admin.run('read',u,sess,'{}'); raise exception 'missing MFA';
 exception when insufficient_privilege then null; end;
 update auth.sessions set aal='aal2' where id=sess;
 snap:=moderno_admin.run('open',u,sess,'{}');
 assert snap->'me'->>'id'=staff::text;
 first:=moderno_admin.run('save',u,sess,'{"kind":"clients","data":{"title":"Estudio ficticio","status":"Activo"}}');
 c:=(first->>'id')::uuid;
 perform moderno_admin.run('comment',u,sess,first||'{"kind":"clients","body":"solo pruebas"}');
 perform moderno_admin.run('archive',u,sess,first||'{"kind":"clients"}');
 begin
  perform moderno_admin.run('restore',u,sess,first||'{"kind":"clients"}'); raise exception 'stale write';
 exception when raise_exception then if sqlerrm<>'conflict' then raise; end if; end;
 perform moderno_admin.run('restore',u,sess,first||'{"kind":"clients","rev":2}');
 begin
  perform moderno_admin.run('save',u,sess,jsonb_build_object('id',staff,'rev',1,'kind','team','data','{}'::jsonb));raise exception 'self';
 exception when raise_exception then if sqlerrm<>'self_change' then raise; end if; end;
 foreach r in array roles loop
   update moderno_admin.entries set data=jsonb_set(data,'{role}',to_jsonb(r)) where id=staff;
   snap:=moderno_admin.run('read',u,sess,'{}');
   assert (exists(select 1 from jsonb_array_elements(snap->'rows') t where t->>'id'=c::text))=(r not in ('Desarrollo','Marketing','Formación'));
   for m in select * from moderno_admin.rules loop
     allow:=strpos(m.writers,(array_position(roles,r)-1)::text)>0;
     begin
      perform moderno_admin.run('save',u,sess,jsonb_build_object('kind',m.kind,'data',jsonb_build_object('title',gen_random_uuid(),'role','Soporte')));
      assert allow; granted:=granted+1;
     exception when insufficient_privilege then assert not allow; denied:=denied+1; end;
   end loop;
 end loop;
 assert granted+denied=200;
 update moderno_admin.entries set data=jsonb_set(data,'{status}','"Suspendido"') where id=staff;
 begin
  perform moderno_admin.run('read',u,sess,'{}');raise exception 'revoked';
 exception when insufficient_privilege then null; end;
end; $test$;
rollback;

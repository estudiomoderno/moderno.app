-- Sonda de solo ensayo para moderno-pruebas, después de permisos-calendario.sql.
-- IDs aleatorios y filas ficticias en una única transacción revertida.
begin;
create temp table cal_fixture (
 estudio uuid default gen_random_uuid(), ajeno uuid default gen_random_uuid(),
 admin uuid default gen_random_uuid(), colaborador uuid default gen_random_uuid(),
 enlace_admin text, enlace_colaborador text, renovado text
) on commit drop;
create temp table cal_resultados (prueba text primary key, correcta boolean not null) on commit drop;
insert into cal_fixture default values;
insert into auth.users(id) select admin from cal_fixture union all select colaborador from cal_fixture;
insert into public.estudios(id,nombre)
 select estudio,'Calendario ficticio permitido' from cal_fixture
 union all select ajeno,'Calendario ficticio ajeno' from cal_fixture;
insert into public.miembros(user_id,estudio_id,rol)
 select admin,estudio,'admin' from cal_fixture
 union all select colaborador,estudio,'colaborador' from cal_fixture;
insert into public.datos_estudio(estudio_id,bloque,contenido)
 select estudio,'proyectos','[{"id":1,"num":"QA-1","tasks":[{"id":2,"title":"Tarea ficticia autorizada","due":"2026-12-16"}]}]'::jsonb from cal_fixture
 union all select estudio,'agenda','{"events":[{"title":"Cita ficticia de administrador","date":"2026-12-14"}]}'::jsonb from cal_fixture
 union all select ajeno,'proyectos','[{"id":3,"num":"QA-2","tasks":[{"id":4,"title":"Tarea ficticia ajena","due":"2026-12-13"}]}]'::jsonb from cal_fixture;

grant select,update on cal_fixture to authenticated;
grant select on cal_fixture to service_role;
grant insert on cal_resultados to authenticated,service_role;

set local role authenticated;
do $$
declare f record;
begin
 select * into f from cal_fixture;
 perform set_config('request.jwt.claim.sub',f.admin::text,true);
 insert into cal_resultados values('estado_sin_crear_credencial',not public.app_calendario_suscripcion(f.estudio));
 begin
  perform public.calendario_token(f.ajeno,false);
  insert into cal_resultados values('estudio_ajeno_rechazado',false);
 exception when insufficient_privilege then
  insert into cal_resultados values('estudio_ajeno_rechazado',true);
 end;
 update cal_fixture set enlace_admin=public.calendario_token(f.estudio,false);
 insert into cal_resultados values('admin_con_agenda_normal',exists(
  select 1 from public.app_leer_bloques(f.estudio,array['agenda'])
  where contenido#>>'{events,0,title}'='Cita ficticia de administrador'
 ));
 perform set_config('request.jwt.claim.sub',f.colaborador::text,true);
 insert into cal_resultados values('enlace_de_otro_actor_no_aparece',not public.app_calendario_suscripcion(f.estudio));
 insert into cal_resultados values('colaborador_sin_agenda_normal',not exists(select 1 from public.app_leer_bloques(f.estudio,array['agenda'])));
 update cal_fixture set enlace_colaborador=public.calendario_token(f.estudio,false);
end $$;

set local role service_role;
insert into cal_resultados select 'admin_feed_con_cita',
 public.app_calendario_consultar(enlace_admin)#>>'{agenda,events,0,title}'='Cita ficticia de administrador'
 from cal_fixture;
insert into cal_resultados select 'colaborador_solo_tarea_sin_cita_o_estudio_ajeno',
 public.app_calendario_consultar(enlace_colaborador)#>>'{proyectos,0,tasks,0,title}'='Tarea ficticia autorizada'
 and public.app_calendario_consultar(enlace_colaborador)->'agenda'='{}'::jsonb
 and jsonb_array_length(public.app_calendario_consultar(enlace_colaborador)->'proyectos')=1
 from cal_fixture;

set local role authenticated;
do $$
declare f record;
begin
 select * into f from cal_fixture;
 perform set_config('request.jwt.claim.sub',f.admin::text,true);
 update cal_fixture set renovado=public.calendario_token(f.estudio,true);
end $$;

set local role service_role;
insert into cal_resultados select 'rotacion_invalida_anterior_y_aisla_otros_actores',
 enlace_admin<>renovado and public.app_calendario_consultar(enlace_admin) is null
 and public.app_calendario_consultar(renovado) is not null
 and public.app_calendario_consultar(enlace_colaborador) is not null from cal_fixture;

set local role authenticated;
insert into cal_resultados select 'revocacion_propia',public.app_calendario_revocar(estudio) from cal_fixture;
insert into cal_resultados select 'revocacion_idempotente',not public.app_calendario_revocar(estudio) from cal_fixture;

reset role;
delete from public.miembros where (user_id,estudio_id) in (select colaborador,estudio from cal_fixture);
set local role service_role;
insert into cal_resultados select 'baja_revoca_enlace',
 public.app_calendario_consultar(renovado) is null and public.app_calendario_consultar(enlace_colaborador) is null
 from cal_fixture;

reset role;
insert into cal_resultados select 'agenda_permanece_tras_revocacion',
 exists(select 1 from public.datos_estudio where estudio_id=estudio and bloque='agenda') from cal_fixture;
insert into cal_resultados select 'sin_acceso_directo_a_tokens_ni_rpc_de_feed',
 not has_table_privilege('authenticated','public.calendario_tokens','select')
 and not has_table_privilege('anon','public.calendario_tokens','select')
 and not has_function_privilege('authenticated','public.app_calendario_consultar(text)','execute')
 and not has_function_privilege('anon','public.app_calendario_consultar(text)','execute');

do $$
declare fallos text;
begin
 select string_agg(prueba,', ') into fallos from cal_resultados where not correcta;
 if fallos is not null then raise exception 'Sonda de calendario: %',fallos; end if;
end $$;
select count(*) as comprobaciones_apple_calendario_correctas from cal_resultados;
rollback;

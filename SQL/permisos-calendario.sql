-- Candidato. Requiere permisos-roles.sql y permisos-colaboradores.sql.
-- Entregar junto con la nueva función calendario-ics. No modifica eventos.
begin;
create table if not exists public.calendario_tokens (
 user_id uuid not null references auth.users(id) on delete cascade,
 estudio_id uuid not null references public.estudios(id) on delete cascade,
 token text not null unique check (token ~ '^[a-f0-9]{48}$'),
 primary key (user_id,estudio_id)
);
alter table public.calendario_tokens enable row level security;
revoke all on public.calendario_tokens from public,anon,authenticated;

create or replace function public.calendario_token(p_estudio uuid, p_regenerar boolean default false)
returns text language plpgsql security definer set search_path='' as $$
declare token_actual text;
begin
 perform 1 from public.miembros m where m.user_id=auth.uid() and m.estudio_id=p_estudio for update;
 if not found or coalesce(public.app_rol(p_estudio),'') not in ('admin','colaborador') then
  raise exception 'No tienes acceso al calendario del estudio' using errcode='42501';
 end if;
 if p_regenerar then delete from public.calendario_tokens where user_id=auth.uid() and estudio_id=p_estudio; end if;
 select t.token into token_actual from public.calendario_tokens t where t.user_id=auth.uid() and t.estudio_id=p_estudio;
 if token_actual is null then
  token_actual:=substr(replace(pg_catalog.gen_random_uuid()::text||pg_catalog.gen_random_uuid()::text,'-',''),1,48);
  insert into public.calendario_tokens(user_id,estudio_id,token) values(auth.uid(),p_estudio,token_actual);
 end if;
 return token_actual;
end $$;
revoke all on function public.calendario_token(uuid,boolean) from public,anon;
grant execute on function public.calendario_token(uuid,boolean) to authenticated;

-- Conserva el contrato del acceso existente en Calendario. El centro envía
-- siempre el estudio activo de forma explícita.
create or replace function public.calendario_token(p_regenerar boolean default false)
returns text language sql security definer set search_path='' as $$
 select public.calendario_token((
  select (array_agg(m.estudio_id))[1] from public.miembros m where m.user_id=auth.uid()
  having count(*)=1
 ),p_regenerar);
$$;
revoke all on function public.calendario_token(boolean) from public,anon;
grant execute on function public.calendario_token(boolean) to authenticated;

create or replace function public.app_calendario_suscripcion(p_estudio uuid)
returns boolean language plpgsql stable security definer set search_path='' as $$
begin
 if not exists(select 1 from public.miembros m where m.user_id=auth.uid() and m.estudio_id=p_estudio)
 or coalesce(public.app_rol(p_estudio),'') not in ('admin','colaborador') then
  raise exception 'No tienes acceso al calendario del estudio' using errcode='42501';
 end if;
 return exists(select 1 from public.calendario_tokens t where t.user_id=auth.uid() and t.estudio_id=p_estudio);
end $$;
revoke all on function public.app_calendario_suscripcion(uuid) from public,anon;
grant execute on function public.app_calendario_suscripcion(uuid) to authenticated;

create or replace function public.app_calendario_revocar(p_estudio uuid)
returns boolean language plpgsql security definer set search_path='' as $$
begin
 perform 1 from public.miembros m where m.user_id=auth.uid() and m.estudio_id=p_estudio for update;
 if not found then return false; end if;
 delete from public.calendario_tokens where user_id=auth.uid() and estudio_id=p_estudio;
 return found;
end $$;
revoke all on function public.app_calendario_revocar(uuid) from public,anon;
grant execute on function public.app_calendario_revocar(uuid) to authenticated;

-- Solo la función del servidor puede resolver un token. El permiso se vuelve
-- a comprobar en cada petición, también para enlaces emitidos anteriormente.
create or replace function public.app_calendario_consultar(p_token text) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare titular uuid; estudio uuid; rol text; proyectos jsonb; agenda jsonb;
begin
 if p_token is null or p_token !~ '^[a-f0-9]{48}$' then return null; end if;
 select t.user_id,t.estudio_id into titular,estudio from public.calendario_tokens t where t.token=p_token;
 if estudio is null then return null; end if;
 rol:=public.app_rol_usuario(estudio,titular);
 if coalesce(rol,'') not in ('admin','colaborador') then return null; end if;
 select d.contenido into proyectos from public.datos_estudio d where d.estudio_id=estudio and d.bloque='proyectos';
 -- Prueba solo concede el bloque agenda al administrador. Conserva el
 -- subconjunto que usa el feed sin ampliar el ámbito del colaborador.
 if rol='admin' then
  select d.contenido into agenda from public.datos_estudio d where d.estudio_id=estudio and d.bloque='agenda';
  agenda:=jsonb_build_object('events',public.app_colaborador_filtrar(
   case when jsonb_typeof(agenda->'events')='array' then agenda->'events' else '[]'::jsonb end
  ));
 end if;
 return jsonb_build_object('proyectos',public.app_colaborador_filtrar(coalesce(proyectos,'[]')),
  'agenda',coalesce(agenda,'{}'));
end $$;
revoke all on function public.app_calendario_consultar(text) from public,anon,authenticated;
grant execute on function public.app_calendario_consultar(text) to service_role;
commit;

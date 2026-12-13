-- Use only with the bare disposable PostgreSQL fixture.
begin;
do $$
begin
  if to_regclass('public.estudios') is not null or to_regclass('auth.sessions') is not null then
    raise exception 'Se requiere una base local desechable';
  end if;
end $$;

grant usage on schema auth to authenticated;
create table public.estudios(id uuid primary key);
create table public.miembros (user_id uuid primary key, estudio_id uuid not null, rol text not null);
create function public.app_rol(p_estudio uuid) returns text
language sql stable security definer set search_path = '' as $$
  select m.rol from public.miembros m where m.user_id = auth.uid() and m.estudio_id = p_estudio;
$$;
revoke all on function public.app_rol(uuid) from public, anon;
grant execute on function public.app_rol(uuid) to authenticated;

-- INSTALL_RECEIPTS_MIGRATION

insert into public.estudios values
 ('11111111-1111-4111-8111-111111111111'),
 ('22222222-2222-4222-8222-222222222222');
insert into auth.users values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'),
 ('cccccccc-cccc-4ccc-8ccc-cccccccccccc');
insert into public.miembros values
 ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', 'admin'),
 ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '11111111-1111-4111-8111-111111111111', 'colaborador'),
 ('cccccccc-cccc-4ccc-8ccc-cccccccccccc', '11111111-1111-4111-8111-111111111111', 'cliente');

do $$ begin
  if has_function_privilege('anon', 'public.app_avisos_leidos(uuid,uuid,text[],boolean)', 'EXECUTE') then
    raise exception 'Un anónimo puede operar sobre avisos';
  end if;
end $$;

set local role authenticated;
select set_config('request.jwt.claim.sub','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',true);
do $$
declare
  estudio uuid := '11111111-1111-4111-8111-111111111111';
  usuario uuid := auth.uid();
  lote text[] := array(select md5(n::text) || md5('aviso-' || n) from generate_series(1,300) n);
  nuevo text := repeat('f',64);
begin
  if jsonb_array_length(public.app_avisos_leidos(estudio, usuario, lote, true)) <> 300 then
    raise exception 'El lote completo de 300 avisos debe persistir';
  end if;
  if jsonb_array_length(public.app_avisos_leidos(estudio, usuario, lote, true)) <> 300 then
    raise exception 'Repetir la solicitud debe ser idempotente';
  end if;
  if jsonb_array_length(public.app_avisos_leidos(estudio, usuario, array_append(lote, nuevo))) <> 300 then
    raise exception 'El aviso posterior debe continuar pendiente';
  end if;
  begin
    perform public.app_avisos_leidos(estudio, usuario, array[nuevo,'huella-inválida'], true);
    raise exception 'Se aceptó un lote inválido';
  exception when check_violation then null; end;
  if public.app_avisos_leidos(estudio, usuario, array[nuevo]) <> '[]' then
    raise exception 'Una escritura fallida dejó parte de su lote';
  end if;
  begin
    perform public.app_avisos_leidos('22222222-2222-4222-8222-222222222222', usuario, array[nuevo], true);
    raise exception 'Una identidad pudo escribir en otro estudio';
  exception when insufficient_privilege then null; end;
  begin
    perform public.app_avisos_leidos(estudio, 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', lote);
    raise exception 'Una identidad pudo leer recibos ajenos';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claim.sub','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',true);
do $$
begin
  if exists (select 1 from public.app_aviso_recibos) then
    raise exception 'La política SELECT expuso recibos de otra persona';
  end if;
  begin
    insert into public.app_aviso_recibos(estudio_id, usuario_id, huella)
    values ('11111111-1111-4111-8111-111111111111', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', repeat('e',64));
    raise exception 'La política INSERT permitió suplantar otro usuario';
  exception when insufficient_privilege then null; end;
end $$;

select set_config('request.jwt.claim.sub','cccccccc-cccc-4ccc-8ccc-cccccccccccc',true);
do $$
begin
  begin
    perform public.app_avisos_leidos('11111111-1111-4111-8111-111111111111', auth.uid(), array[repeat('e',64)], true);
    raise exception 'Un cliente del portal pudo registrar un aviso de equipo';
  exception when insufficient_privilege then null; end;
end $$;

reset role;
select 'PASS: recibos, lote completo, aviso posterior, idempotencia, rollback y RLS' as avisos;
rollback;

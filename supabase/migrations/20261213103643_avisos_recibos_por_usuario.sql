begin;

-- A receipt contains only the digest of a notification already visible to this user.
create table public.app_aviso_recibos (
  estudio_id uuid not null references public.estudios(id) on delete cascade,
  usuario_id uuid not null references auth.users(id) on delete cascade,
  huella text not null check (huella ~ '^[0-9a-f]{64}$'),
  leido_en timestamptz not null default now(),
  primary key (estudio_id, usuario_id, huella)
);

alter table public.app_aviso_recibos enable row level security;
revoke all on public.app_aviso_recibos from public, anon, authenticated;
grant select, insert (estudio_id, usuario_id, huella) on public.app_aviso_recibos to authenticated;

create policy "consulta los avisos leídos propios" on public.app_aviso_recibos
for select to authenticated using (
  usuario_id = (select auth.uid())
  and public.app_rol(estudio_id) in ('admin', 'miembro', 'colaborador')
);

create policy "registra la lectura de avisos propios" on public.app_aviso_recibos
for insert to authenticated with check (
  usuario_id = (select auth.uid())
  and public.app_rol(estudio_id) in ('admin', 'miembro', 'colaborador')
);

-- As one transaction, confirm the exact set present when the user clicked.
-- Notices whose digests arrive later are outside that set.
create function public.app_avisos_leidos(
  p_estudio uuid, p_usuario uuid, p_huellas text[], p_marcar boolean default false
) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare actor uuid := auth.uid();
begin
  if actor is null or actor is distinct from p_usuario
     or coalesce(public.app_rol(p_estudio), '') not in ('admin', 'miembro', 'colaborador') then
    raise exception 'Avisos no disponibles para este usuario' using errcode = '42501';
  end if;

  if p_marcar then
    insert into public.app_aviso_recibos (estudio_id, usuario_id, huella)
    select p_estudio, actor, item.huella from unnest(p_huellas) as item(huella)
    on conflict do nothing;
  end if;

  return (
    select coalesce(jsonb_agg(r.huella), '[]'::jsonb)
    from public.app_aviso_recibos r
    where r.estudio_id = p_estudio and r.usuario_id = actor and r.huella = any(p_huellas)
  );
end;
$$;

revoke all on function public.app_avisos_leidos(uuid, uuid, text[], boolean) from public, anon;
grant execute on function public.app_avisos_leidos(uuid, uuid, text[], boolean) to authenticated;

commit;

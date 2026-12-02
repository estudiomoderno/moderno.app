-- Exclusivo de Moderno Prueba (chsilowzrtumbcofspwv). No incluir en el despliegue web.
create schema office_docs;
revoke all on schema office_docs from public, anon, authenticated;
grant usage on schema office_docs to authenticated;

create table office_docs.documents (
  estudio_id uuid not null references public.estudios(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null,
  body jsonb not null,
  original jsonb,
  revision integer not null check (revision > 0),
  updated bigint not null,
  checkpoint bigint not null,
  primary key (estudio_id, owner_id, id),
  check ((jsonb_typeof(body) = 'object' and body->'content'->>'type' = 'doc'
     and jsonb_typeof(body->'layout') = 'object' and length(body->>'name') between 1 and 180
     and octet_length(body::text) <= 24 * 1024 * 1024) is true),
  check (original is null or (jsonb_typeof(original) = 'object'
    and length(original->>'data') between 1 and 20 * 1024 * 1024 and length(original->>'name') between 1 and 255) is true)
);

create table office_docs.folders (
  estudio_id uuid not null references public.estudios(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  id uuid not null,
  name text not null check (length(name) between 1 and 180),
  primary key (estudio_id, owner_id, id)
);
create unique index folders_name on office_docs.folders(estudio_id, owner_id, lower(name));

create table office_docs.versions (
  estudio_id uuid not null,
  owner_id uuid not null,
  document_id uuid not null,
  revision integer not null,
  saved bigint not null,
  snapshot jsonb not null,
  primary key (estudio_id, owner_id, document_id, revision),
  foreign key (estudio_id, owner_id, document_id) references office_docs.documents(estudio_id, owner_id, id) on delete cascade
);

create function office_docs.project_visible(study uuid, project_id text) returns boolean
language sql stable security invoker set search_path = '' as $$
  select coalesce(project_id, '') = '' or exists (
    select 1 from public.app_leer_bloques(study, array['proyectos']) as block
    cross join lateral jsonb_array_elements(case when jsonb_typeof(block.contenido) = 'array' then block.contenido else '[]'::jsonb end) as project
    where block.rol = 'admin' and block.bloque = 'proyectos'
      and project->>'id' = project_id and coalesce(project->>'tpl', 'false') in ('false', '')
  );
$$;
revoke all on function office_docs.project_visible(uuid,text) from public, anon;
grant execute on function office_docs.project_visible(uuid,text) to authenticated;

alter table office_docs.documents enable row level security;
alter table office_docs.folders enable row level security;
alter table office_docs.versions enable row level security;
revoke all on all tables in schema office_docs from public, anon, authenticated;
grant select, insert, update on office_docs.documents to authenticated;
grant select, insert on office_docs.folders, office_docs.versions to authenticated;

create policy documents_owner on office_docs.documents for all to authenticated
using (owner_id = (select auth.uid()) and public.app_rol(estudio_id) = 'admin'
  and office_docs.project_visible(estudio_id, body->>'projectId'))
with check (owner_id = (select auth.uid()) and public.app_rol(estudio_id) = 'admin'
  and office_docs.project_visible(estudio_id, body->>'projectId'));

create policy folders_owner on office_docs.folders for all to authenticated
using (owner_id = (select auth.uid()) and public.app_rol(estudio_id) = 'admin')
with check (owner_id = (select auth.uid()) and public.app_rol(estudio_id) = 'admin');

create policy versions_owner on office_docs.versions for all to authenticated
using (owner_id = (select auth.uid()) and public.app_rol(estudio_id) = 'admin'
  and exists (select 1 from office_docs.documents d where d.estudio_id = versions.estudio_id
    and d.owner_id = versions.owner_id and d.id = versions.document_id)
  and office_docs.project_visible(estudio_id, snapshot->>'projectId'))
with check (owner_id = (select auth.uid()) and public.app_rol(estudio_id) = 'admin'
  and exists (select 1 from office_docs.documents d where d.estudio_id = versions.estudio_id
    and d.owner_id = versions.owner_id and d.id = versions.document_id)
  and office_docs.project_visible(estudio_id, snapshot->>'projectId'));

create function office_docs.assert_admin(study uuid) returns void
language plpgsql stable security invoker set search_path = '' as $$
begin
  if auth.uid() is null or public.app_rol(study) is distinct from 'admin' then
    raise exception 'Documentos requiere acceso de administrador al estudio.' using errcode = '42501';
  end if;
end;
$$;
revoke all on function office_docs.assert_admin(uuid) from public, anon;
grant execute on function office_docs.assert_admin(uuid) to authenticated;

-- La biblioteca recupera metadatos. El contenido y el DOCX original se leen al abrir.
create function public.office_documents_list(p_estudio uuid) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  perform office_docs.assert_admin(p_estudio);
  return jsonb_build_object(
    'documents', (select coalesce(jsonb_agg(d.body - 'content' - 'layout' || jsonb_build_object(
      'id', d.id, 'revision', d.revision, 'updated', d.updated, 'checkpoint', d.checkpoint,
      'hasOriginal', d.original is not null, 'heading', d.body #>> '{content,content,0,content,0,text}'
    ) order by d.updated desc, d.id), '[]'::jsonb) from office_docs.documents d
      where d.estudio_id=p_estudio and d.owner_id=(select auth.uid())),
    'folders', (select coalesce(jsonb_agg(jsonb_build_object('id', f.id, 'name', f.name) order by f.name), '[]'::jsonb)
      from office_docs.folders f where f.estudio_id=p_estudio and f.owner_id=(select auth.uid()))
  );
end;
$$;

create function public.office_document_read(p_estudio uuid, p_id uuid) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  perform office_docs.assert_admin(p_estudio);
  return (select d.body || jsonb_build_object('id', d.id, 'original', d.original, 'revision', d.revision,
    'updated', d.updated, 'checkpoint', d.checkpoint) from office_docs.documents d
    where d.estudio_id=p_estudio and d.owner_id=(select auth.uid()) and d.id=p_id);
end;
$$;

create function public.office_document_versions(p_estudio uuid, p_id uuid) returns jsonb
language plpgsql stable security invoker set search_path = '' as $$
begin
  perform office_docs.assert_admin(p_estudio);
  return (select coalesce(jsonb_agg(jsonb_build_object('revision', v.revision, 'saved', v.saved,
    'snapshot', v.snapshot) order by v.revision desc), '[]'::jsonb) from office_docs.versions v
    where v.estudio_id=p_estudio and v.owner_id=(select auth.uid()) and v.document_id=p_id);
end;
$$;

create function public.office_document_folder(p_estudio uuid, p_id uuid, p_name text) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  perform office_docs.assert_admin(p_estudio);
  insert into office_docs.folders(estudio_id, owner_id, id, name) values (p_estudio, auth.uid(), p_id, btrim(p_name));
end;
$$;

create function public.office_document_save(p_estudio uuid, p_id uuid, p_revision integer, p_body jsonb,
  p_original jsonb, p_checkpoint boolean) returns jsonb
language plpgsql security invoker set search_path = '' as $$
declare
  actor uuid := auth.uid();
  stamp bigint := floor(extract(epoch from clock_timestamp()) * 1000);
  next_record office_docs.documents%rowtype;
begin
  perform office_docs.assert_admin(p_estudio);
  if p_body is null or p_revision is null or p_revision < 0 then
    raise exception 'Documento no válido.' using errcode = '22023';
  end if;
  if coalesce(p_body->>'folderId', '') <> '' and not exists (
      select 1 from office_docs.folders where estudio_id=p_estudio and owner_id=actor and id::text = p_body->>'folderId'
    ) then raise exception 'La carpeta ya no está disponible.' using errcode = '22023'; end if;
  if p_revision = 0 then
    insert into office_docs.documents(estudio_id, owner_id, id, body, original, revision, updated, checkpoint)
    values (p_estudio, actor, p_id, p_body, p_original, 1, stamp, stamp)
    on conflict do nothing returning * into next_record;
  else
    update office_docs.documents as d set body=p_body, revision=d.revision+1, updated=stamp,
      checkpoint=case when p_checkpoint or stamp-d.checkpoint >= 180000 then stamp else d.checkpoint end
    where d.estudio_id=p_estudio and d.owner_id=actor and d.id=p_id and d.revision=p_revision returning * into next_record;
  end if;
  if next_record.id is null then
    -- If the server committed but the browser missed the acknowledgement, retry the same content.
    select * into next_record from office_docs.documents d where d.estudio_id=p_estudio and d.owner_id=actor
      and d.id=p_id and d.revision=p_revision+1 and d.body=p_body and (p_revision>0 or d.original is not distinct from p_original);
    if next_record.id is null then raise exception 'El documento tiene otra revisión.' using errcode = '40001'; end if;
  elsif next_record.checkpoint = stamp then
    insert into office_docs.versions(estudio_id, owner_id, document_id, revision, saved, snapshot)
    values (p_estudio, actor, p_id, next_record.revision, stamp, next_record.body);
  end if;
  return jsonb_build_object('revision', next_record.revision, 'updated', next_record.updated, 'checkpoint', next_record.checkpoint);
end;
$$;

revoke all on function public.office_documents_list(uuid), public.office_document_read(uuid, uuid),
  public.office_document_versions(uuid, uuid), public.office_document_folder(uuid, uuid, text),
  public.office_document_save(uuid, uuid, integer, jsonb, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.office_documents_list(uuid), public.office_document_read(uuid, uuid),
  public.office_document_versions(uuid, uuid), public.office_document_folder(uuid, uuid, text),
  public.office_document_save(uuid, uuid, integer, jsonb, jsonb, boolean) to authenticated;

-- An administrative, versioned removal. Files are removed through the existing
-- authenticated Storage API after the database commits their ownership check.
create schema if not exists moderno_project_private;
revoke all on schema moderno_project_private from public, anon, authenticated;

create table moderno_project_private.removals (
  estudio_id uuid not null references public.estudios(id) on delete cascade,
  proyecto_id text not null,
  referencia text not null,
  rutas text[] not null default array[]::text[],
  requested_at timestamptz not null default clock_timestamp(),
  completed_at timestamptz,
  primary key (estudio_id, proyecto_id)
);
alter table moderno_project_private.removals enable row level security;
revoke all on moderno_project_private.removals from public, anon, authenticated;

create function moderno_project_private.paths(document jsonb)
returns setof text
language plpgsql stable set search_path='' as $$
declare value text; parsed text;
begin
  for value in select distinct x #>> '{}' from jsonb_path_query(document,'strict $.** ? (@.type() == "string")') x
  loop
    parsed := null;
    if value ~ '^storage://archivos/[[:alnum:]._-]+(/[[:alnum:]._-]+)+$'
       and value !~ '/\.{1,2}(/|$)' then
      parsed := substr(value,20);
    elsif value like '%/storage/v1/object/%' and to_regprocedure('public.app_ruta_storage(text)') is not null then
      parsed := public.app_ruta_storage(value);
    end if;
    if parsed is not null then return next parsed;end if;
  end loop;
end
$$;

create function moderno_project_private.require_admin(study uuid)
returns void
language plpgsql stable set search_path='' as $$
begin
  if auth.uid() is null or public.app_rol(study) is distinct from 'admin' then
    raise exception 'Solo un administrador de este estudio puede eliminar definitivamente proyectos.' using errcode='42501';
  end if;
end
$$;

-- Reject stale devices before they can restore a removed ID or attach a path
-- that is already reserved for removal through Storage.
create function moderno_project_private.prevent_resurrection()
returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.bloque='proyectos' and exists(
    select 1 from jsonb_array_elements(new.contenido) p
    join moderno_project_private.removals r on r.estudio_id=new.estudio_id and r.proyecto_id=p->>'id'
  ) then raise exception 'Un proyecto se eliminó definitivamente. Actualiza el listado.' using errcode='PT409';end if;

  if exists(select 1 from moderno_project_private.removals r where r.estudio_id=new.estudio_id and cardinality(r.rutas)>0)
     and exists(
       select 1 from moderno_project_private.paths(new.contenido) as path
       join moderno_project_private.removals r on r.estudio_id=new.estudio_id and path=any(r.rutas)
     ) then
    raise exception 'Un archivo está pendiente de retirada. Actualiza antes de guardarlo.' using errcode='PT409';
  end if;
  return new;
end
$$;
revoke all on function moderno_project_private.paths(jsonb), moderno_project_private.require_admin(uuid),
  moderno_project_private.prevent_resurrection() from public, anon, authenticated;
create trigger moderno_proyecto_eliminado
before insert or update of contenido on public.datos_estudio
for each row execute function moderno_project_private.prevent_resurrection();

create function public.app_borrar_proyecto_archivado(
  p_estudio uuid, p_proyecto text, p_referencia text, p_version timestamptz
) returns jsonb
language plpgsql security definer set search_path='' set statement_timeout='60s' as $$
declare projects public.datos_estudio%rowtype;
        calendar public.datos_estudio%rowtype;
        target jsonb; remaining jsonb; candidates text[]; shared text[];
        removed_events jsonb; saved_version timestamptz;
begin
  perform moderno_project_private.require_admin(p_estudio);
  if p_proyecto is null or p_proyecto !~ '^[0-9]{1,16}$'
     or p_referencia is null or char_length(p_referencia) not between 1 and 80 or p_referencia ~ '[[:cntrl:]]' then
    raise exception 'Identificador de proyecto no válido.' using errcode='22023';
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_estudio::text,331));
  perform d.bloque from public.datos_estudio d where d.estudio_id=p_estudio order by d.bloque for update;
  select * into projects from public.datos_estudio d where d.estudio_id=p_estudio and d.bloque='proyectos';
  if not found or jsonb_typeof(projects.contenido) is distinct from 'array' then
    raise exception 'No se encontró el listado de proyectos de este estudio.' using errcode='PT409';
  end if;
  if exists(select 1 from moderno_project_private.removals r where r.estudio_id=p_estudio and r.proyecto_id=p_proyecto and r.referencia=p_referencia) then
    return jsonb_build_object('proyectos',projects.contenido,'updated_at',projects.updated_at);
  end if;
  if p_version is null or projects.updated_at is distinct from p_version then
    raise exception 'El listado cambió. Actualiza antes de eliminar el proyecto.' using errcode='PT409';
  end if;
  select p into strict target from jsonb_array_elements(projects.contenido) p where p->>'id'=p_proyecto;
  if target->>'status' is distinct from 'Archivado' or target->>'num' is distinct from p_referencia
     or target->>'tpl'='true' then
    raise exception 'Solo se puede eliminar el proyecto archivado que coincide con la referencia.' using errcode='PT409';
  end if;

  -- Accounting and office records live in other blocks and are kept byte for
  -- byte. A contract or fiscal copy stored only in the project needs review in
  -- the archive before permanently removing its original context.
  if exists(
    select 1 from jsonb_path_query(target,'strict $.** ? (@.type() == "object")') item
    where item ?| array['url','data','body']
    and lower(concat_ws(' ',item->>'cat',item->>'docKind',item->>'name',item->>'type'))
        ~ '(contrato|hoja de encargo|acuerdo|autorizaci[oó]n|factura|justificante|certificad|escritura|contract|invoice|receipt)'
    and nullif(item->>'docRef','') is null
  ) then
    raise exception 'Hay documentación fiscal o contractual guardada solo en este proyecto. Se conserva archivado hasta que esa documentación quede custodiada por separado.' using errcode='PT409';
  end if;
  if to_regclass('public.app_operaciones') is not null then
    if exists(select 1 from public.app_operaciones o where o.estudio_id=p_estudio and o.proyecto_id=p_proyecto and o.tipo='pedido') then
      raise exception 'El proyecto contiene pedidos con historial económico. Se conserva archivado para mantener su trazabilidad.' using errcode='PT409';
    end if;
    delete from public.app_operaciones where estudio_id=p_estudio and proyecto_id=p_proyecto;
    delete from public.app_operacion_eventos where estudio_id=p_estudio and proyecto_id=p_proyecto;
  end if;

  select coalesce(jsonb_agg(p order by ordinal),'[]'::jsonb) into remaining
    from jsonb_array_elements(projects.contenido) with ordinality as records(p,ordinal) where p->>'id' is distinct from p_proyecto;
  select * into calendar from public.datos_estudio d where d.estudio_id=p_estudio and d.bloque='agenda';
  if jsonb_typeof(calendar.contenido->'events')='array' then
    select coalesce(jsonb_agg(event),'[]'::jsonb) into removed_events
      from jsonb_array_elements(calendar.contenido->'events') event
      where coalesce(event->>'projectId',event->>'pid',event#>>'{src,pid}')=p_proyecto;
    if jsonb_array_length(removed_events)>0 then
      update public.datos_estudio set contenido=jsonb_set(calendar.contenido,'{events}',(
        select coalesce(jsonb_agg(event order by ordinal),'[]'::jsonb)
        from jsonb_array_elements(calendar.contenido->'events') with ordinality records(event,ordinal)
        where coalesce(event->>'projectId',event->>'pid',event#>>'{src,pid}') is distinct from p_proyecto
      )),updated_at=greatest(clock_timestamp(),calendar.updated_at+interval '1 microsecond')
      where estudio_id=p_estudio and bloque='agenda';
    end if;
  end if;
  if to_regclass('public.portal_respuestas') is not null then
    delete from public.portal_respuestas response
    where response.estudio_id=p_estudio and response.token in (target#>>'{cliShare,token}',target#>>'{obraShare,token}')
      and not exists(select 1 from jsonb_array_elements(remaining) p where response.token in (p#>>'{cliShare,token}',p#>>'{obraShare,token}'));
  end if;

  saved_version:=greatest(clock_timestamp(),projects.updated_at+interval '1 microsecond');
  update public.datos_estudio set contenido=remaining,updated_at=saved_version
    where estudio_id=p_estudio and bloque='proyectos';

  select coalesce(array_agg(distinct path),array[]::text[]) into candidates
  from moderno_project_private.paths(jsonb_build_array(target,removed_events)) path
  where split_part(path,'/',1)=p_estudio::text
    and exists(select 1 from storage.objects o where o.bucket_id='archivos' and o.name=path);
  if cardinality(candidates)>0 then
    select coalesce(array_agg(distinct refs.path),array[]::text[]) into shared
      from public.datos_estudio d cross join lateral moderno_project_private.paths(d.contenido) as refs(path)
      where d.estudio_id=p_estudio and refs.path=any(candidates);
    if to_regclass('public.app_operaciones') is not null then
      shared:=shared||coalesce((
        select array_agg(distinct refs.path) from (
          select contenido data from public.app_operaciones where estudio_id=p_estudio
          union all
          select jsonb_build_array(entrada,salida) from public.app_operacion_eventos where estudio_id=p_estudio
        ) records cross join lateral moderno_project_private.paths(records.data) as refs(path) where refs.path=any(candidates)
      ),array[]::text[]);
    end if;
    candidates:=array(select path from unnest(candidates) path where not path=any(shared));
  end if;
  insert into moderno_project_private.removals(estudio_id,proyecto_id,referencia,rutas,completed_at)
  values(p_estudio,p_proyecto,p_referencia,candidates,case when cardinality(candidates)=0 then clock_timestamp() end);

  return jsonb_build_object('proyectos',remaining,'updated_at',saved_version);
exception
  when no_data_found or too_many_rows then
    raise exception 'El proyecto no está disponible o el identificador es ambiguo.' using errcode='PT409';
end
$$;

create function public.app_archivos_borrado_proyecto(p_estudio uuid,p_proyecto text)
returns text[]
language plpgsql security definer set search_path='' as $$
begin
  perform moderno_project_private.require_admin(p_estudio);
  return coalesce((select rutas from moderno_project_private.removals where estudio_id=p_estudio and proyecto_id=p_proyecto),array[]::text[]);
end
$$;

create function public.app_fin_borrado_proyecto(p_estudio uuid,p_proyecto text)
returns void
language plpgsql security definer set search_path='' as $$
declare paths text[];
begin
  perform moderno_project_private.require_admin(p_estudio);
  select rutas into paths from moderno_project_private.removals where estudio_id=p_estudio and proyecto_id=p_proyecto for update;
  if exists(select 1 from storage.objects o where o.bucket_id='archivos' and o.name=any(paths)) then
    raise exception 'Quedan archivos pendientes de retirar. Puedes reintentarlo desde Archivados.' using errcode='PT409';
  end if;
  update moderno_project_private.removals set rutas=array[]::text[],completed_at=clock_timestamp()
  where estudio_id=p_estudio and proyecto_id=p_proyecto and completed_at is null;
  if to_regclass('public.app_archivos_compartidos') is not null then
    delete from public.app_archivos_compartidos where estudio_id=p_estudio and nombre=any(paths);
    delete from public.app_archivos_privados where estudio_id=p_estudio and nombre=any(paths);
  end if;
end
$$;

create function public.app_proyectos_borrado_estado(p_estudio uuid)
returns jsonb
language plpgsql stable security definer set search_path='' as $$
begin
  perform moderno_project_private.require_admin(p_estudio);
  return coalesce((select jsonb_agg(jsonb_build_object('id',proyecto_id,'referencia',referencia) order by requested_at)
    from moderno_project_private.removals where estudio_id=p_estudio and completed_at is null),'[]'::jsonb);
end
$$;

revoke all on function public.app_borrar_proyecto_archivado(uuid,text,text,timestamptz),
  public.app_archivos_borrado_proyecto(uuid,text), public.app_fin_borrado_proyecto(uuid,text),
  public.app_proyectos_borrado_estado(uuid) from public, anon, authenticated;
grant execute on function public.app_borrar_proyecto_archivado(uuid,text,text,timestamptz),
  public.app_archivos_borrado_proyecto(uuid,text), public.app_fin_borrado_proyecto(uuid,text),
  public.app_proyectos_borrado_estado(uuid) to authenticated;

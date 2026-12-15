-- Reutilizar la captura existente y crear únicamente la lista pendiente al absorberla.
-- La absorción, la lista y su producto comparten el bloqueo y la transacción existentes.
-- Ejecutar solo donde estén instaladas las funciones de SQL/productos-entrantes.sql.
begin;

do $$
begin
 if not exists (select 1 from pg_proc where oid='public.clipper_destino(uuid,jsonb)'::regprocedure and
   md5(replace(prosrc,chr(13),''))='890f401d9db69bc202539c52eafd0c45' and prosecdef and provolatile='s' and proconfig=array['search_path=""']) or
  not exists (select 1 from pg_proc where oid='public.clipper_absorber(uuid,jsonb)'::regprocedure and
   md5(replace(prosrc,chr(13),''))='4866151b0e8bc031fab2f2fc79ffaf56' and prosecdef and provolatile='v' and proconfig=array['search_path=""']) then
  raise exception 'Las funciones de captura no coinciden con la revisión verificada';
 end if;
end $$;

create or replace function public.clipper_destino(p_estudio uuid,p_destino jsonb) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare p jsonb;r jsonb;s jsonb; cfg jsonb;draft jsonb:=p_destino->'draftRoom';
begin
 if public.app_rol(p_estudio) not in ('admin','colaborador') then raise exception 'Sin permiso para añadir productos' using errcode='42501';end if;
 if p_destino->>'kind'='biblioteca' then
  select contenido into cfg from public.datos_estudio where estudio_id=p_estudio and bloque='config';
  if not exists(select 1 from jsonb_array_elements_text(coalesce(cfg->'wsOrder','[]')) b where b=p_destino->>'brand') then raise exception 'Espacio no disponible';end if;
  return jsonb_build_object('kind','biblioteca','brand',p_destino->>'brand');
 elsif p_destino->>'kind'='lista' then
  select x into strict p from public.datos_estudio d cross join lateral jsonb_array_elements(d.contenido) x where d.estudio_id=p_estudio and d.bloque='proyectos' and x->>'id'=p_destino->>'projectId';
  if draft is not null then
   if jsonb_typeof(draft) is distinct from 'object' or draft - array['id','name','kind','icon','created'] <> '{}'::jsonb
    or jsonb_typeof(draft->'id') is distinct from 'number' or coalesce(draft->>'id','') !~ '^[0-9]{1,15}$'
    or draft->>'id' is distinct from p_destino->>'roomId'
    or jsonb_typeof(draft->'name') is distinct from 'string' or not (length(btrim(draft->>'name')) between 1 and 200)
    or coalesce(draft->>'kind','') not in ('estancia','pav','otra')
    or jsonb_typeof(draft->'icon') is distinct from 'string' or coalesce(draft->>'icon','') !~ '^[a-z0-9_-]{1,60}$'
    or jsonb_typeof(draft->'created') is distinct from 'string' or coalesce(draft->>'created','') !~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'
    or coalesce(p_destino->>'sectionId','') !~* '^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$' then
    raise exception 'La lista pendiente no es válida';
   end if;
   perform (draft->>'created')::date;
  end if;
  begin
   select x into strict r from jsonb_array_elements(coalesce(p->'rooms','[]')) x where x->>'id'=p_destino->>'roomId';
  exception when no_data_found then
   if draft is null then raise;end if;
   return jsonb_build_object('kind','lista','projectId',p->>'id','projectName',p->>'name',
    'roomId',draft->>'id','roomName',draft->>'name','sectionId',p_destino->>'sectionId','sectionName','General');
  end;
  if draft is not null and (r->'id' is distinct from draft->'id' or r->'name' is distinct from draft->'name' or
   r->'kind' is distinct from draft->'kind' or r->'icon' is distinct from draft->'icon' or r->'created' is distinct from draft->'created') then
   raise exception 'La lista pendiente cambió; vuelve a abrirla' using errcode='PT409';
  end if;
  select x into strict s from jsonb_array_elements(coalesce(r->'sections','[]')) x where x->>'id'=p_destino->>'sectionId';
  return jsonb_build_object('kind','lista','projectId',p->>'id','projectName',p->>'name','roomId',r->>'id','roomName',r->>'name','sectionId',s->>'id','sectionName',s->>'name');
 end if;
 raise exception 'Destino no válido';
exception when no_data_found or too_many_rows then raise exception 'Destino ausente o ambiguo; actualiza la pantalla' using errcode='PT409';
end $$;

create or replace function public.clipper_absorber(p_id uuid,p_revision jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
<<absorb>>
declare fila public.productos_entrantes;actual jsonb;contenido jsonb;item jsonb;images jsonb;itemid uuid;bloque text;rev timestamptz;
 pidx integer;ridx integer;sidx integer;price numeric;name text;imagen jsonb;ref text;nombre text;
begin
 select * into strict fila from public.productos_entrantes where id=p_id and actor=auth.uid() for update;
 actual:=public.clipper_destino(fila.estudio_id,fila.destino);
 if fila.estado='absorbido' then return jsonb_build_object('status','already_absorbed','itemId',fila.item_id);end if;
 if fila.estado not in ('listo','incompleto') or fila.expires_at<clock_timestamp() then raise exception 'La captura no está lista o ha caducado';end if;
 if p_revision->>'confirmed' is distinct from 'true' then raise exception 'Revisa los datos antes de guardar';end if;
 if actual<>fila.destino_snapshot then raise exception 'El destino cambió; vuelve a capturar para revisarlo' using errcode='PT409';end if;
 if octet_length(p_revision::text)>20000 then raise exception 'Revisión demasiado grande';end if;
 name:=trim(coalesce(p_revision->>'name',fila.captura#>>'{fields,name,value}',''));
 if length(name) not between 1 and 500 then raise exception 'Escribe el nombre del producto';end if;
 if coalesce(p_revision->>'category','')='' then raise exception 'Elige una categoría';end if;
 if length(trim(coalesce(p_revision->>'unit',''))) not between 1 and 40 then raise exception 'Confirma la unidad de venta';end if;
 -- Price remains a source snapshot. Only explicitly confirmed EUR gross amounts enter the EUR app price.
 price:=null;
 if p_revision->>'useSourcePrice'='true' then
  if fila.captura#>>'{fields,currency,value}' is distinct from 'EUR' or fila.captura#>>'{tax,status}' is distinct from 'included'
   or fila.captura#>>'{variant,verified}' is distinct from 'true' then raise exception 'Confirma el precio en euros e impuestos manualmente en la ficha; el precio de origen no es compatible';end if;
  price:=(fila.captura#>>'{fields,price,value}')::numeric;
  if price is null or price<0 or price>100000000 then raise exception 'Precio no válido';end if;
 end if;
 images:='[]';
 for imagen in select value from jsonb_array_elements(coalesce(fila.captura->'images','[]')) with ordinality order by (value->>'storagePath'=p_revision->>'primaryImage') desc nulls last,ordinality loop
  ref:=imagen->>'storagePath';
  if ref is null then continue;end if;
  if ref not like fila.estudio_id::text||'/clipper/'||fila.id::text||'/%' then raise exception 'Imagen fuera de la captura';end if;
  if imagen->>'storageUrl' not like 'https://%/storage/v1/object/public/archivos/'||ref then raise exception 'Referencia de imagen no válida';end if;
  images:=images||jsonb_build_array(jsonb_build_object('name','Imagen producto','type',imagen->>'contentType','data',imagen->>'storageUrl'));
 end loop;
 itemid:=gen_random_uuid();
 item:=jsonb_build_object('id',itemid,'name',name,'status','Borrador','qty',1,'unit',coalesce(nullif(p_revision->>'unit',''),'ud'),
 'cat',left(p_revision->>'category',150),'price',price,'cost',null,'url',fila.url,'sku',fila.captura#>>'{fields,sku,value}',
 'supplier',coalesce(fila.captura#>>'{fields,brand,value}',fila.captura->>'domain'),'desc',fila.captura#>>'{fields,description,value}',
 'material',fila.captura#>>'{fields,material,value}','color',fila.captura#>>'{fields,color,value}',
 'dims',(select string_agg((x->>'axis')||': '||case when x->>'cm' is not null then x->>'cm'||' cm' else concat_ws(' ',x->>'value',x->>'unit') end,'; ') from jsonb_array_elements(coalesce(fila.captura->'dimensions','[]')) x),
 'plazo',fila.captura#>>'{fields,leadTime,value}',
 'img',coalesce(images#>>'{0,data}',''),'files',images,'capture',fila.captura,'captureId',fila.id,
 'createdBy',auth.uid(),'createdAt',clock_timestamp(),'review',p_revision);
 bloque:=case when fila.destino->>'kind'='biblioteca' then 'compras' else 'proyectos' end;
 select d.contenido,d.updated_at into contenido,rev from public.datos_estudio d where d.estudio_id=fila.estudio_id and d.bloque=absorb.bloque for update;
 if not found or jsonb_typeof(contenido)<>'array' then raise exception 'El destino no está preparado';end if;
 if public.clipper_destino(fila.estudio_id,fila.destino)<>fila.destino_snapshot then raise exception 'El destino cambió durante el guardado' using errcode='PT409';end if;
 if bloque='compras' then
  item:=item||jsonb_build_object('brand',fila.destino->>'brand');contenido:=contenido||jsonb_build_array(item);
 else
  select (ordinality-1)::integer into strict pidx from jsonb_array_elements(contenido) with ordinality where value->>'id'=fila.destino->>'projectId';
  if fila.destino ? 'draftRoom' and not exists (
   select 1 from jsonb_array_elements(coalesce(contenido->pidx->'rooms','[]')) as room where room->>'id'=fila.destino->>'roomId'
  ) then
   contenido:=jsonb_set(contenido,array[pidx::text,'rooms'],coalesce(contenido->pidx->'rooms','[]')||jsonb_build_array(
    (fila.destino->'draftRoom')||jsonb_build_object('sections',jsonb_build_array(
     jsonb_build_object('id',fila.destino->>'sectionId','name','General','items','[]'::jsonb)))));
  end if;
  select (ordinality-1)::integer into strict ridx from jsonb_array_elements(contenido->pidx->'rooms') with ordinality where value->>'id'=fila.destino->>'roomId';
  select (ordinality-1)::integer into strict sidx from jsonb_array_elements(contenido->pidx->'rooms'->ridx->'sections') with ordinality where value->>'id'=fila.destino->>'sectionId';
  contenido:=jsonb_set(contenido,array[pidx::text,'rooms',ridx::text,'sections',sidx::text,'items'],coalesce(contenido->pidx->'rooms'->ridx->'sections'->sidx->'items','[]')||jsonb_build_array(item));
 end if;
 rev:=greatest(clock_timestamp(),rev+interval '1 microsecond');
 update public.datos_estudio d set contenido=absorb.contenido,updated_at=rev where d.estudio_id=fila.estudio_id and d.bloque=absorb.bloque;
 update public.productos_entrantes set estado='absorbido',item_id=itemid,absorbido_en=clock_timestamp(),actualizado=clock_timestamp(),revision=p_revision where id=p_id;
 return jsonb_build_object('status','absorbed','itemId',itemid,'bloque',bloque,'updated_at',rev);
end $$;

commit;

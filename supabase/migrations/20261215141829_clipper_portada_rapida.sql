-- La misma captura y el mismo objeto sobreviven a los reintentos. Las fotos de
-- previsualización no entran en Storage ni en los productos del estudio.
begin;

do $$
begin
 if not exists (select 1 from pg_proc where oid='public.clipper_absorber(uuid,jsonb)'::regprocedure and
  md5(replace(prosrc,chr(13),''))='a9262fd00d70ac2942a3f985b4936818' and prosecdef and proconfig=array['search_path=""']) then
  raise exception 'Primero verifica la instalación de captura en listas pendientes';
 end if;
end $$;

create or replace function public.clipper_reservar_portada(p_id uuid,p_actor uuid,p_revision jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare fila public.productos_entrantes; imagen text:=p_revision->>'primaryImage'; anterior text; token uuid; retirar boolean;
begin
 select * into fila from public.productos_entrantes where id=p_id and actor=p_actor for update;
 if not found or coalesce(public.app_rol_usuario(fila.estudio_id,p_actor),'sin_acceso') not in ('admin','colaborador') then
  raise exception 'Captura no autorizada' using errcode='42501';end if;
 if fila.destino->>'captureMode' is distinct from 'cover-only' then raise exception 'Captura incompatible';end if;
 if fila.estado='absorbido' then return jsonb_build_object('status','already_absorbed','itemId',fila.item_id);end if;
 if fila.estado not in ('listo','incompleto') or fila.expires_at<clock_timestamp() or fila.captura->>'mode' is distinct from 'cover-only' then
  raise exception 'La captura no está lista o ha caducado' using errcode='PT409';end if;
 if imagen is not null and not exists(select 1 from jsonb_array_elements(coalesce(fila.captura->'images','[]')) x where x->>'id'=imagen) then
  raise exception 'Portada no disponible' using errcode='PT409';end if;
 if p_revision->>'useSourcePrice'='true' and (fila.captura#>>'{fields,currency,value}' is distinct from 'EUR'
  or fila.captura#>>'{tax,status}' is distinct from 'included' or fila.captura#>>'{variant,verified}' is distinct from 'true'
  or coalesce((fila.captura#>>'{fields,price,value}')::numeric,-1) not between 0 and 100000000) then
  raise exception 'El precio de origen no es compatible';end if;
 anterior:=fila.revision->>'coverCandidate';
 if coalesce((fila.revision->>'coverUntil')::timestamptz,'-infinity')>clock_timestamp() then
  raise exception 'La portada se está guardando' using errcode='PT409';end if;
 if fila.revision->>'coverReady'='true' and anterior is not distinct from imagen then return jsonb_build_object('status','ready');end if;
 token:=gen_random_uuid();
 retirar:=coalesce(fila.revision->>'coverRemove'='true',false) or (anterior is not null and anterior is distinct from imagen);
 update public.productos_entrantes set revision=jsonb_build_object('coverCandidate',imagen,'coverToken',token,
  'coverRemove',retirar,'coverUntil',clock_timestamp()+interval '3 minutes'),
  expires_at=greatest(expires_at,clock_timestamp()+interval '3 minutes') where id=p_id;
 return jsonb_build_object('status','reserved','token',token,'removePrevious',retirar,
  'reuse',not retirar and imagen is not null and imagen is not distinct from anterior);
end $$;
revoke all on function public.clipper_reservar_portada(uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.clipper_reservar_portada(uuid,uuid,jsonb) to service_role;

create or replace function public.clipper_terminar_portada(p_id uuid,p_actor uuid,p_token uuid,p_archivo jsonb,p_abort boolean) returns void
language plpgsql security definer set search_path='' as $$
declare fila public.productos_entrantes; ruta text;
begin
 select * into fila from public.productos_entrantes where id=p_id and actor=p_actor for update;
 if not found or coalesce(public.app_rol_usuario(fila.estudio_id,p_actor),'sin_acceso') not in ('admin','colaborador') then
  raise exception 'Captura no autorizada' using errcode='42501';end if;
 if fila.estado not in ('listo','incompleto') or fila.destino->>'captureMode' is distinct from 'cover-only'
  or p_token is null or fila.revision->>'coverToken' is distinct from p_token::text then
  raise exception 'La preparación de portada ya no está disponible' using errcode='PT409';end if;
 if p_abort then
  update public.productos_entrantes set revision=revision-array['coverToken','coverUntil'] where id=p_id;
  return;
 end if;
 ruta:=fila.estudio_id::text||'/clipper/'||fila.id::text||'/cover';
 if fila.revision->>'coverCandidate' is not null then
  if p_archivo->>'storagePath' is distinct from ruta or p_archivo->>'data' is distinct from 'storage://archivos/'||ruta
   or coalesce(p_archivo->>'contentType','') not in ('image/jpeg','image/png','image/webp','image/avif') then
   raise exception 'Portada almacenada no válida';end if;
 elsif p_archivo is not null then raise exception 'No se eligió una portada';
 end if;
 update public.productos_entrantes set revision=(revision-array['coverToken','coverUntil','coverRemove'])||
  jsonb_build_object('coverReady',true,'cover',p_archivo) where id=p_id;
end $$;
revoke all on function public.clipper_terminar_portada(uuid,uuid,uuid,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.clipper_terminar_portada(uuid,uuid,uuid,jsonb,boolean) to service_role;

create or replace function public.clipper_cancelar_rapida(p_id uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare fila public.productos_entrantes; limpiar boolean;
begin
 select * into fila from public.productos_entrantes where id=p_id and actor=auth.uid() for update;
 if not found or coalesce(public.app_rol(fila.estudio_id),'sin_acceso') not in ('admin','colaborador') then raise exception 'Captura no autorizada' using errcode='42501';end if;
 if fila.destino->>'captureMode' is distinct from 'cover-only' then raise exception 'Captura incompatible';end if;
 if fila.estado='absorbido' then return jsonb_build_object('status','already_absorbed','itemId',fila.item_id);end if;
 if coalesce((fila.revision->>'coverUntil')::timestamptz,'-infinity')>clock_timestamp() then
  raise exception 'La portada se está guardando' using errcode='PT409';end if;
 limpiar:=fila.revision->>'coverCandidate' is not null or coalesce(fila.revision->>'coverRemove'='true',false)
  or coalesce(fila.revision->>'coverCleanup'='true',false);
 update public.productos_entrantes set estado='error',error_code='cancelled',actualizado=clock_timestamp(),expires_at=clock_timestamp(),
  captura=null,revision=jsonb_build_object('coverCleanup',limpiar) where id=p_id;
 return jsonb_build_object('status','cancelled','studyId',fila.estudio_id,'cleanup',limpiar);
end $$;
revoke all on function public.clipper_cancelar_rapida(uuid) from public,anon;
grant execute on function public.clipper_cancelar_rapida(uuid) to authenticated;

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
 if fila.destino->>'captureMode'='cover-only' then
  if fila.captura->>'mode' is distinct from 'cover-only' or fila.revision->>'coverReady' is distinct from 'true'
   or fila.revision->>'coverCandidate' is distinct from p_revision->>'primaryImage' then
   raise exception 'Confirma la portada con el importador' using errcode='PT409';end if;
  if p_revision->>'primaryImage' is not null then
   imagen:=fila.revision->'cover';
   ref:=fila.estudio_id::text||'/clipper/'||fila.id::text||'/cover';
   if imagen->>'storagePath' is distinct from ref or imagen->>'data' is distinct from 'storage://archivos/'||ref then
    raise exception 'Portada almacenada no válida';end if;
   images:=jsonb_build_array(jsonb_build_object('name','Imagen producto','type',imagen->>'contentType','data',imagen->>'data'));
  end if;
  fila.captura:=fila.captura-array['images','gallery'];
  p_revision:=jsonb_build_object('confirmed',true,'name',name,'category',left(p_revision->>'category',150),
   'unit',p_revision->>'unit','useSourcePrice',coalesce(p_revision->>'useSourcePrice'='true',false),'primaryImage',p_revision->>'primaryImage');
 else
 for imagen in select value from jsonb_array_elements(coalesce(fila.captura->'images','[]')) with ordinality order by (value->>'storagePath'=p_revision->>'primaryImage') desc nulls last,ordinality loop
  ref:=imagen->>'storagePath';
  if ref is null then continue;end if;
  if ref not like fila.estudio_id::text||'/clipper/'||fila.id::text||'/%' then raise exception 'Imagen fuera de la captura';end if;
  if imagen->>'storageUrl' not like 'https://%/storage/v1/object/public/archivos/'||ref then raise exception 'Referencia de imagen no válida';end if;
  images:=images||jsonb_build_array(jsonb_build_object('name','Imagen producto','type',imagen->>'contentType','data',imagen->>'storageUrl'));
 end loop;
 end if;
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
 -- El servidor sube la portada, pero el archivo pertenece al estudio del
 -- producto confirmado. Se reutiliza su registro privado de referencias.
 if fila.destino->>'captureMode'='cover-only' and ref is not null and to_regclass('public.app_archivos_compartidos') is not null then
  insert into public.app_archivos_compartidos(estudio_id,nombre) values(fila.estudio_id,ref) on conflict do nothing;
 end if;
 update public.productos_entrantes set captura=fila.captura,estado='absorbido',item_id=itemid,absorbido_en=clock_timestamp(),actualizado=clock_timestamp(),revision=p_revision where id=p_id;
 return jsonb_build_object('status','absorbed','itemId',itemid,'bloque',bloque,'updated_at',rev);
end $$;

commit;

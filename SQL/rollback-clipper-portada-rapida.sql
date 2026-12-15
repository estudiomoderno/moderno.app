-- Solo antes de que haya capturas rápidas. Una vez activada la función,
-- conservar la migración compatible y revertir la activación del cliente.
begin;
lock table public.productos_entrantes in access exclusive mode;
do $$
begin
 if exists(select 1 from public.productos_entrantes where destino->>'captureMode'='cover-only') then
  raise exception 'Ya existen capturas rápidas. Revierte el cliente y conserva el soporte del servidor';
 end if;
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

drop function public.clipper_cancelar_rapida(uuid);
drop function public.clipper_terminar_portada(uuid,uuid,uuid,jsonb,boolean);
drop function public.clipper_reservar_portada(uuid,uuid,jsonb);
commit;

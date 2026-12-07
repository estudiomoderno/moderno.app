begin;
insert into public.estudios values ('00000000-0000-4000-8000-000000000001'),('00000000-0000-4000-8000-000000000002');
insert into public.miembros values
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000003','admin'),
 ('00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000004','colaborador');
insert into public.datos_estudio(estudio_id,bloque,contenido,updated_at) values
 ('00000000-0000-4000-8000-000000000001','proyectos','[
   {"id":24,"num":"PR-24","status":"Archivado","cliShare":{"token":"portal-prueba"},"tasks":[{"name":"Ficticia"}],"internalChat":[{"text":"Mensaje ficticio"}],
    "obraPlanos":[{"data":"storage://archivos/00000000-0000-4000-8000-000000000001/plano.pdf","revisions":[{"url":"storage://archivos/00000000-0000-4000-8000-000000000001/previo.pdf"}]}],
    "files":[{"url":"storage://archivos/00000000-0000-4000-8000-000000000001/compartido.png"},{"url":"storage://archivos/00000000-0000-4000-8000-000000000002/ajeno.png"}]},
   {"id":25,"num":"PR-25","status":"En progreso","files":[{"url":"storage://archivos/00000000-0000-4000-8000-000000000001/compartido.png"}]},
   {"id":26,"num":"PR-26","status":"Archivado","files":[{"name":"Hoja de encargo ficticia","body":"Texto ficticio"}]},
   {"id":27,"num":"PR-27","status":"Archivado"}
 ]','2026-01-01'),
 ('00000000-0000-4000-8000-000000000002','proyectos','[{"id":24,"num":"PR-24","status":"Archivado"}]','2026-01-01'),
 ('00000000-0000-4000-8000-000000000001','facturas','{"invoices":[{"projectId":24,"ref":"Factura ficticia","total":100}]}','2026-01-01'),
 ('00000000-0000-4000-8000-000000000001','agenda','{"events":[{"projectId":24,"title":"Visita ficticia"},{"projectId":25,"title":"Otra visita"}]}','2026-01-01');
insert into storage.objects values
 ('archivos','00000000-0000-4000-8000-000000000001/plano.pdf'),
 ('archivos','00000000-0000-4000-8000-000000000001/previo.pdf'),
 ('archivos','00000000-0000-4000-8000-000000000001/compartido.png'),
 ('archivos','00000000-0000-4000-8000-000000000002/ajeno.png');
insert into public.app_operaciones values
 ('00000000-0000-4000-8000-000000000001','24','solicitud','{}'),
 ('00000000-0000-4000-8000-000000000001','27','pedido','{}');
insert into public.app_operacion_eventos values ('00000000-0000-4000-8000-000000000001','24','{}','{}');
insert into public.portal_respuestas values ('00000000-0000-4000-8000-000000000001','portal-prueba','Ficticia');

set local role authenticated;
do $$
declare study uuid:='00000000-0000-4000-8000-000000000001'; result jsonb; paths text[];
begin
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000004',true);
 begin
  perform public.app_borrar_proyecto_archivado(study,'24','PR-24','2026-01-01');
  raise exception 'Colaborador pudo eliminar';
 exception when insufficient_privilege then null;end;
 perform set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000003',true);
 begin
  perform public.app_borrar_proyecto_archivado('00000000-0000-4000-8000-000000000002','24','PR-24','2026-01-01');
  raise exception 'Administrador pudo eliminar en otro estudio';
 exception when insufficient_privilege then null;end;
 begin
  perform public.app_borrar_proyecto_archivado(study,'25','PR-25','2026-01-01');
  raise exception 'Se pudo eliminar un proyecto activo';
 exception when sqlstate 'PT409' then null;end;
 begin
  perform public.app_borrar_proyecto_archivado(study,'24','PR-25','2026-01-01');
  raise exception 'Se aceptó una referencia incorrecta';
 exception when sqlstate 'PT409' then null;end;
 begin
  perform public.app_borrar_proyecto_archivado(study,'24','PR-24','2026-01-02');
  raise exception 'Se aceptó una versión obsoleta';
 exception when sqlstate 'PT409' then null;end;
 begin
  perform public.app_borrar_proyecto_archivado(study,'26','PR-26','2026-01-01');
  raise exception 'Se perdió un contrato sin custodia';
 exception when sqlstate 'PT409' then null;end;
 begin
  perform public.app_borrar_proyecto_archivado(study,'27','PR-27','2026-01-01');
  raise exception 'Se perdió un pedido';
 exception when sqlstate 'PT409' then null;end;

 result:=public.app_borrar_proyecto_archivado(study,'24','PR-24','2026-01-01');
 if jsonb_array_length(result->'proyectos')<>3 or result->'proyectos' @> '[{"id":24}]' then raise exception 'Proyecto no retirado';end if;
 if public.app_borrar_proyecto_archivado(study,'24','PR-24','2026-01-01')<>result then raise exception 'La repetición no fue idempotente';end if;
 paths:=public.app_archivos_borrado_proyecto(study,'24');
 if cardinality(paths)<>2 or not (paths @> array[study::text||'/plano.pdf',study::text||'/previo.pdf']) then
  raise exception 'Inventario de retirada incorrecto %',paths;
 end if;
 begin
  perform public.app_fin_borrado_proyecto(study,'24');
  raise exception 'Se anunció borrado de archivos antes de la API de Storage';
 exception when sqlstate 'PT409' then null;end;
end $$;

reset role;
do $$
declare study uuid:='00000000-0000-4000-8000-000000000001';
begin
 if exists(select from public.app_operaciones where proyecto_id='24') or exists(select from public.app_operacion_eventos) or exists(select from public.portal_respuestas) then
  raise exception 'Quedaron registros auxiliares exclusivos';
 end if;
 if not exists(select from public.datos_estudio where estudio_id=study and bloque='facturas' and contenido->'invoices' @> '[{"projectId":24,"total":100}]') then
  raise exception 'Se alteró el documento contable';
 end if;
 if not exists(select from public.datos_estudio where estudio_id=study and bloque='agenda' and contenido->'events'='[{"projectId":25,"title":"Otra visita"}]') then
  raise exception 'Se alteró la agenda de otro proyecto';
 end if;
 begin
  update public.datos_estudio set contenido=contenido||'[{"id":24}]' where bloque='proyectos' and estudio_id=study;
  raise exception 'Un guardado obsoleto resucitó el proyecto';
 exception when sqlstate 'PT409' then null;end;
 begin
  update public.datos_estudio set contenido=contenido||'[{"id":29,"url":"storage://archivos/00000000-0000-4000-8000-000000000001/plano.pdf"}]' where bloque='proyectos' and estudio_id=study;
  raise exception 'Se compartió un archivo durante su retirada';
 exception when sqlstate 'PT409' then null;end;
 -- In this disposable fixture only, emulate successful Storage API unlinks.
 delete from storage.objects where name=any(public.app_archivos_borrado_proyecto(study,'24'));
 perform public.app_fin_borrado_proyecto(study,'24');
 if public.app_proyectos_borrado_estado(study)<>'[]' or (select count(*) from storage.objects)<>2 then
  raise exception 'No finalizó la retirada o se perdió un archivo compartido';
 end if;
end $$;
rollback;
select 'OK: roles, isolation, versions, archived-only, attachments and retention' as result;

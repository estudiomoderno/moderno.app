-- Ejecutar solo en Moderno Prueba. Usuarios, estudios y documentos ficticios, revertidos al final.
begin;
insert into auth.users(id, email) values
 ('00641700-0000-4000-8000-000000000001', 'documentos-propietario@example.invalid'),
 ('00641700-0000-4000-8000-000000000002', 'documentos-coadministrador@example.invalid'),
 ('00641700-0000-4000-8000-000000000003', 'documentos-otro-estudio@example.invalid'),
 ('00641700-0000-4000-8000-000000000004', 'documentos-colaborador@example.invalid');
insert into public.estudios(id, nombre) values
 ('00641701-0000-4000-8000-000000000001', 'Prueba documentos A'),
 ('00641701-0000-4000-8000-000000000002', 'Prueba documentos B');
insert into public.miembros(user_id, estudio_id, rol) values
 ('00641700-0000-4000-8000-000000000001', '00641701-0000-4000-8000-000000000001', 'admin'),
 ('00641700-0000-4000-8000-000000000002', '00641701-0000-4000-8000-000000000001', 'admin'),
 ('00641700-0000-4000-8000-000000000003', '00641701-0000-4000-8000-000000000002', 'admin'),
 ('00641700-0000-4000-8000-000000000004', '00641701-0000-4000-8000-000000000001', 'miembro');
insert into public.datos_estudio(estudio_id, bloque, contenido) values
 ('00641701-0000-4000-8000-000000000001', 'proyectos', '[{"id":101,"name":"Proyecto ficticio A"}]'),
 ('00641701-0000-4000-8000-000000000002', 'proyectos', '[{"id":202,"name":"Proyecto ficticio B"}]');

set local role authenticated;
do $$
declare
  studio_a constant uuid := '00641701-0000-4000-8000-000000000001';
  studio_b constant uuid := '00641701-0000-4000-8000-000000000002';
  doc constant uuid := '00641702-0000-4000-8000-000000000001';
  folder constant uuid := '00641703-0000-4000-8000-000000000001';
  body constant jsonb := jsonb_build_object('name','Acta ficticia', 'layout','{}'::jsonb,
    'content','{"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Una prueba"}]}]}'::jsonb,
    'folderId', folder, 'projectId', '101', 'status', 'Borrador');
  original constant jsonb := '{"name":"orig.docx","data":"dGVzdA==","warnings":["Prueba"]}';
  response jsonb;
begin
  perform set_config('request.jwt.claim.sub', '00641700-0000-4000-8000-000000000001', true);
  perform public.office_document_folder(studio_a, folder, 'Carpeta ficticia');
  response := public.office_document_save(studio_a, doc, 0, body, original, true);
  if response->>'revision' is distinct from '1' then raise exception 'Falló la creación'; end if;
  if public.office_document_save(studio_a, doc, 0, body, original, true) <> response then
    raise exception 'La respuesta reintentada no es idempotente';
  end if;
  if public.office_document_read(studio_a, doc)->'original' is distinct from original then raise exception 'Se perdió el original'; end if;
  if jsonb_array_length(public.office_documents_list(studio_a)->'documents') <> 1
    or public.office_documents_list(studio_a)->'documents'->0 ? 'content' then raise exception 'Falló el listado'; end if;
  response := public.office_document_save(studio_a, doc, 1, body || '{"status":"Finalizado"}', null, true);
  if response->>'revision' is distinct from '2' then raise exception 'Falló la actualización'; end if;
  if public.office_document_read(studio_a, doc)->'original' is distinct from original then raise exception 'Se perdió el original al editar'; end if;
  begin
    perform public.office_document_save(studio_a, doc, 1, body || '{"name":"No debe prevalecer"}', null, true);
    raise exception 'La revisión anterior sobrescribió contenido';
  exception when serialization_failure then null;
  end;
  begin
    perform public.office_document_save(studio_a, doc, 2, body || '{"projectId":"202"}', null, true);
    raise exception 'Se vinculó un proyecto de otro estudio';
  exception when insufficient_privilege then null;
  end;
  response := public.office_document_versions(studio_a, doc);
  if jsonb_array_length(response) <> 2 or response->1->'snapshot'->>'status' is distinct from 'Borrador' then
    raise exception 'Falló el historial';
  end if;
  response := public.office_document_save(studio_a, doc, 2, response->1->'snapshot', null, true);
  if response->>'revision' is distinct from '3' then raise exception 'Falló la recuperación de versión'; end if;
  if public.office_document_read(studio_a, doc)->>'status' is distinct from 'Borrador' then raise exception 'No se restauró la versión'; end if;

  perform set_config('request.jwt.claim.sub', '00641700-0000-4000-8000-000000000002', true);
  if public.office_document_read(studio_a, doc) is not null or jsonb_array_length(public.office_documents_list(studio_a)->'documents') <> 0
    or jsonb_array_length(public.office_document_versions(studio_a, doc)) <> 0 then
    raise exception 'Otro administrador accedió a documentos del propietario';
  end if;
  begin
    perform public.office_document_save(studio_a, doc, 3, body - 'folderId', null, true);
    raise exception 'Otro administrador sobrescribió el documento';
  exception when serialization_failure then null;
  end;

  perform set_config('request.jwt.claim.sub', '00641700-0000-4000-8000-000000000003', true);
  if public.office_document_read(studio_b, doc) is not null then raise exception 'Datos cruzados entre estudios'; end if;
  begin
    perform public.office_documents_list(studio_a);
    raise exception 'Un usuario externo leyó la biblioteca privada';
  exception when insufficient_privilege then null;
  end;
  begin
    perform public.office_document_save(studio_a, doc, 3, body, null, true);
    raise exception 'Un usuario externo pudo escribir';
  exception when insufficient_privilege then null;
  end;
  perform set_config('request.jwt.claim.sub', '00641700-0000-4000-8000-000000000004', true);
  begin
    perform public.office_documents_list(studio_a);
    raise exception 'La API aceptó un colaborador que no puede abrir el módulo';
  exception when insufficient_privilege then null;
  end;
end;
$$;

set local role anon;
do $$
begin
  begin
    perform public.office_documents_list('00641701-0000-4000-8000-000000000001');
    raise exception 'La API permitió una lectura anónima';
  exception when insufficient_privilege then null;
  end;
end;
$$;
rollback;

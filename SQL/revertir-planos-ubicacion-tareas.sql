-- Tras revertir la interfaz, retirar solo la rama añadida. Las ubicaciones
-- guardadas siguen en los registros de tareas.
do $rollback$
declare
  routine regprocedure := 'public.app_colaborador_filtrar(jsonb)'::regprocedure;
  definition text := pg_get_functiondef(routine);
  patched text;
begin
  if strpos(definition, '-- moderno: planLocation start') = 0 then return; end if;
  patched := regexp_replace(definition,
    'elsif k=''planLocation'' then[[:space:]]+-- moderno: planLocation start(.|\n)*?-- moderno: planLocation end[[:space:]]+elsif k=any\(array\[',
    'elsif k=any(array[');
  if patched=definition or strpos(patched, '-- moderno: planLocation start')>0 then
    raise exception 'La proyección de colaboradores cambió. Revisar antes de revertir.';
  end if;
  execute patched;
end $rollback$;

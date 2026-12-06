-- Concede al colaborador acceso al campo planLocation dentro de las tareas
-- de los proyectos que ya puede leer y editar. Conserva propietario, ACL y
-- el resto de la proyección vigente de cada entorno.
do $migration$
declare
  routine regprocedure := 'public.app_colaborador_filtrar(jsonb)'::regprocedure;
  original_body text;
  definition text;
  field_value text;
  anchor constant text := 'elsif k=any(array[';
  branch text;
begin
  select prosrc, pg_get_functiondef(oid) into strict original_body, definition
  from pg_proc where oid = routine;
  if strpos(original_body, '-- moderno: planLocation start') > 0 then return; end if;
  field_value := case md5(original_body)
    when '5c98f91749518999640f48aa86e8845b' then 'child'  -- Moderno Prueba
    when '00c7bf6f4d67e9272f61972a4189499c' then 'hijo'   -- Moderno App
    else null
  end;
  if field_value is null or array_length(string_to_array(original_body, anchor), 1) <> 2 then
    raise exception 'La proyección de colaboradores cambió. Revisar antes de migrar.';
  end if;
  branch := replace($branch$elsif k='planLocation' then
     -- moderno: planLocation start
     if v ?& array['id','title','col']
        and (v->>'col') in ('pend','prog','rev','listo')
        and jsonb_typeof(task_location_value)='object' then
       if task_location_value ?& array['projectId','collection','fileId','revision','page','x','y']
          and task_location_value - array['projectId','collection','fileId','revision','page','x','y'] = '{}'::jsonb
          and jsonb_typeof(task_location_value->'projectId')='string'
          and (task_location_value->>'projectId') ~ '^[A-Za-z0-9_-]{1,128}$'
          and (task_location_value->>'collection') in ('files','obraPlanos')
          and jsonb_typeof(task_location_value->'fileId')='string'
          and (task_location_value->>'fileId') ~ '^(id:[A-Za-z0-9_-]{1,128}|legacy:[0-9a-f]{64})$'
          and jsonb_typeof(task_location_value->'revision')='string'
          and (task_location_value->>'revision') ~ '^sha256:[0-9a-f]{64}$'
          and jsonb_typeof(task_location_value->'page')='number'
          and (task_location_value->>'page') ~ '^[1-9][0-9]{0,5}$'
          and jsonb_typeof(task_location_value->'x')='number'
          and jsonb_typeof(task_location_value->'y')='number'
          and (task_location_value->'x') between '0'::jsonb and '1'::jsonb
          and (task_location_value->'y') between '0'::jsonb and '1'::jsonb then
         r:=r||jsonb_build_object(k,task_location_value);
       end if;
     end if;
     -- moderno: planLocation end
   $branch$, 'task_location_value', field_value);
  execute replace(definition, anchor, branch || anchor);
end $migration$;

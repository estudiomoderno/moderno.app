# Cronograma y Seguimiento de Obra

## Alcance

La herramienta Obra ofrece dos vistas sobre el mismo registro de capítulos y trabajos. Seguimiento aparece primero y Cronograma, segundo. La última vista elegida se guarda por usuario y estudio en el navegador. Los proyectos sin capítulos comienzan vacíos. Los trabajos siguen siendo registros de ejecución separados de las tareas de gestión.

## Componentes y código

- `app/project-work.js` conserva el modelo `obraF` y los datos históricos. Asigna identificadores al editar, valida fechas, calcula el avance y utiliza el guardado versionado existente a través de `app/project-studio.js`.
- `ui/team-profile/project-work-gantt.tsx` conserva Gantt 1 y activa selección de intervalos, movimiento, ajuste de duración y redimensionamiento del árbol. `project-work-followup.tsx` conecta Data Grid Grouping 7 con búsqueda, filtros y barras segmentadas. El selector usa Toggle Group 8 y los formularios comparten Dialog y Alert Dialog de Base Nova.
- `ui/team-profile/install-project-work-followup.mjs` comprueba la huella de los bloques originales antes de adaptar sus campos. El módulo compilado se sirve desde `app/project-work-gantt.js`.
- `app/workspace-views.js`, `app/calendar-ui.js` y la exportación ICS obtienen las fechas de los trabajos y capítulos existentes. El calendario muestra referencias a los registros de Obra y los archivos ICS usan identificadores estables por proyecto y registro. Las plantillas del estudio se guardan en la biblioteca de fases existente.
- El menú copia el enlace de obra únicamente si el administrador ya tiene el portal activo. La opción de compartir no activa el portal ni cambia quién tiene acceso.

Fuentes oficiales [Gantt 1](https://reui.io/blocks/application/gantt/gantt-1) · [Data Grid Grouping 7](https://reui.io/blocks/data-grid/grouping/data-grid-grouping-7) · [Toggle Group 8](https://reui.io/components/toggle-group/c-toggle-group-8)

## Importar capítulos

La cabecera de Obra, el estado vacío y la acción «Cargar plantilla de obra» abren el mismo panel lateral. El panel ofrece el catálogo de ocho plantillas de Moderno, las plantillas guardadas del estudio y los CSV con columnas «Capítulo» y «Trabajo». Permite elegir capítulos, seleccionar trabajos individuales o importar solo la estructura. El CSV de ejemplo se descarga desde el panel.

La vista previa separa las incorporaciones de los registros que ya existen. La importación añade los trabajos que faltan al capítulo correspondiente y conserva los identificadores, responsables, fechas y avances anteriores. Los trabajos nuevos quedan pendientes, sin responsable ni fechas. El guardado reutiliza el plan de obra existente.

Recursos del panel [Sheet 8](https://reui.io/blocks/application/sheet/sheet-8) · [Accordion 2](https://reui.io/components/accordion/c-accordion-2) · [Checkbox 16](https://reui.io/components/checkbox/c-checkbox-16) · [File Upload 3](https://reui.io/components/file-upload/c-file-upload-3)

## Comprobaciones y límites

- `node --test scripts/*.test.mjs` cubre el modelo, las fechas inválidas, los conflictos, la separación de tareas, la copia local y el rollback ante errores.
- `python scripts/project-work-browser.test.py` prueba las dos vistas en Chromium con registros ficticios y tráfico externo bloqueado. Cubre anchos de 1440, 768 y 390 píxeles, ambos temas, filtros, edición, arrastre, ajuste de duración, creación de intervalos, cambio de proyecto y persistencia tras recargar. Si se indica un directorio de salida genera las doce capturas de la entrega.
- La prueba de importación verifica la selección de un capítulo de cocina, el avance conservado al volver a importar la plantilla completa, las fechas visibles en Cronograma tras recargar y la descarga y validación del CSV. Una transacción revertida en Moderno Prueba comprobó el guardado y la lectura de los registros añadidos mediante los RPC existentes, la conservación de los registros previos y el aislamiento entre estudios.
- Una transacción revertida en Moderno Prueba verificó el guardado versionado, la recuperación, el rechazo de una versión obsoleta y el aislamiento entre estudios. El rol colaborador leyó el avance y el ensayo de escritura se rechazó con la política vigente de ese entorno. La comprobación de navegador usó un transporte aislado debido a que la red del Taller no tiene acceso HTTP al servicio de Moderno Prueba.
- No se modifica la suscripción externa de calendario ni se amplían los permisos del portal. Las dependencias entre trabajos y las conexiones con planos, documentos y Diario de obra quedan fuera de esta fase.

## Riesgo y reversión

Los datos se guardan con los campos que ya admite el servidor. `done` se conserva para el portal y el avance se almacena en `status`. Las ediciones y la navegación comparten registros, así que cualquier fallo de guardado local conserva la versión previa en el modelo y permite corregir el formulario. La integración usa un único cambio reversible en Git. Una reversión del despliegue mantiene los registros guardados y el cronograma anterior sigue leyendo las fechas y la casilla de trabajo terminado.

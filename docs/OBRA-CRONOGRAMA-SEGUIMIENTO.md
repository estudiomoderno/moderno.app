# Cronograma y Seguimiento de Obra

## Alcance

La herramienta Obra ofrece dos vistas sobre el mismo registro de capítulos y trabajos. Cronograma es la vista inicial. La elección se guarda por usuario y estudio en el navegador. Los proyectos sin capítulos comienzan vacíos. Los trabajos siguen siendo registros de ejecución separados de las tareas de gestión.

## Componentes y código

- `app/project-work.js` conserva el modelo `obraF` y los datos históricos. Asigna identificadores al editar, valida fechas, calcula el avance y utiliza el guardado versionado existente a través de `app/project-studio.js`.
- `ui/team-profile/project-work-gantt.tsx` conserva Gantt 1 y activa selección de intervalos, movimiento, ajuste de duración y redimensionamiento del árbol. `project-work-followup.tsx` conecta Data Grid Grouping 7 con búsqueda, filtros y barras segmentadas. El selector usa Toggle Group 8 y los formularios comparten Dialog y Alert Dialog de Base Nova.
- `ui/team-profile/install-project-work-followup.mjs` comprueba la huella de los bloques originales antes de adaptar sus campos. El módulo compilado se sirve desde `app/project-work-gantt.js`.
- `app/workspace-views.js`, `app/calendar-ui.js` y la exportación ICS obtienen las fechas de los trabajos y capítulos existentes. El calendario muestra referencias a los registros de Obra y los archivos ICS usan identificadores estables por proyecto y registro. Las plantillas se guardan en la biblioteca de fases existente y se cargan como estructura nueva con identificadores propios.
- El menú copia el enlace de obra únicamente si el administrador ya tiene el portal activo. La opción de compartir no activa el portal ni cambia quién tiene acceso.

Fuentes oficiales [Gantt 1](https://reui.io/blocks/application/gantt/gantt-1) · [Data Grid Grouping 7](https://reui.io/blocks/data-grid/grouping/data-grid-grouping-7) · [Toggle Group 8](https://reui.io/components/toggle-group/c-toggle-group-8)

## Comprobaciones y límites

- `node --test scripts/*.test.mjs` cubre el modelo, las fechas inválidas, los conflictos, la separación de tareas, la copia local y el rollback ante errores.
- `python scripts/project-work-browser.test.py` prueba las dos vistas en Chromium con registros ficticios y tráfico externo bloqueado. Cubre anchos de 1440, 768 y 390 píxeles, ambos temas, filtros, edición, arrastre, ajuste de duración, creación de intervalos, cambio de proyecto y persistencia tras recargar. Si se indica un directorio de salida genera las doce capturas de la entrega.
- Una transacción revertida en Moderno Prueba verificó el guardado versionado, la recuperación, el rechazo de una versión obsoleta y el aislamiento entre estudios. El rol colaborador leyó el avance y el ensayo de escritura se rechazó con la política vigente de ese entorno. La comprobación de navegador usó un transporte aislado debido a que la red del Taller no tiene acceso HTTP al servicio de Moderno Prueba.
- No se modifica la suscripción externa de calendario ni se amplían los permisos del portal. Las dependencias entre trabajos y las conexiones con planos, documentos y Diario de obra quedan fuera de esta fase.

## Riesgo y reversión

Los datos se guardan con los campos que ya admite el servidor. `done` se conserva para el portal y el avance se almacena en `status`. Las ediciones y la navegación comparten registros, así que cualquier fallo de guardado local conserva la versión previa en el modelo y permite corregir el formulario. La integración usa un único cambio reversible en Git. Una reversión del despliegue mantiene los registros guardados y el cronograma anterior sigue leyendo las fechas y la casilla de trabajo terminado.

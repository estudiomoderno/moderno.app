# Desarrollo integral del espacio de Proyectos

## Arquitectura común

El espacio usa el shell de Moderno.app, `App Shell 31` y el menú flotante que controla las doce secciones. `app/project-workspace.js` conserva el contexto de cada pestaña. `app/project-studio.js` conserva la vista y el encuadre por proyecto y plano. Las vistas reutilizan los registros que ya cargan los módulos de la aplicación. La referencia de Rayon se aplica a la organización del espacio y a los controles contextuales. [Conceptos de Rayon](https://docs.rayon.design/core-concepts/rayon-documentation)

## Inventario y dependencias

| Herramienta | Base actual que se conserva | Trabajo que requiere comprobaciones adicionales |
|---|---|---|
| Planos | `project.files`, `project.obraPlanos`, visor PDF e imágenes, lector DXF, editor de anotaciones y galería | Historial persistente de revisiones, calibración por página, mediciones y anclajes. El guardado actual genera un PDF anotado. La revisión del original y las capas editables necesitan una estrategia de almacenamiento compatible. |
| Compras | Las listas de `project.rooms`, sus partidas, operaciones de pedidos y aprobaciones. Con plano reutiliza la misma lista | Relación por ID estable entre partida y puntos. La etiqueta actual se dibuja en el plano y no sincroniza la ficha con Compras. |
| Tareas | `project.tasks`, los estados y las acciones que usa también Tareas general | Nueva vista de lista y vínculos tipados. Mantener el ID de tarea y los controles de permisos del editor. |
| Obra | `project.obraF`, fechas, fases e historial existentes | Cronograma, responsables y desviaciones cuando existan fechas comparables. No interpretar la fecha programada como fecha real. |
| Calendario | Calendario general y vista de obra con Event Calendar Base Nova | Auditar fuentes por tipo de evento y qué cambios puede hacer cada rol. Las entregas, fases y tareas vinculadas se leen de sus entidades de origen. |
| Diario de obra | Visitas de `project.events` con categoría `diario-obra` | Vincular observaciones y fotos sin reescribir el historial de una visita cuando cambien los registros asociados. |
| Notas | Texto de `project.notes` y guardas de edición | Compatibilidad del formato guardado y permisos de notas privadas y compartidas. Priorizar extensión compatible y reversible. |
| Documentos | Archivos de proyecto y documentos administrativos con referencias existentes | Jerarquía y versiones con referencias al archivo original, acceso probado desde ambas vistas. |
| Presentaciones | Editor de dossieres, composición y vista de cliente existentes | El acceso a PDF del editor aún muestra un mensaje de demostración. Implementar exportación real y conservar las versiones entregadas independientemente del borrador. |
| Finanzas | Vistas financieras del proyecto, facturas, presupuestos y compras existentes | Integrar información por ID y fase documental. Probar importes conciliados y evitar duplicar pedidos, facturas y pagos. |
| Conversaciones | Acceso actual reservado a los perfiles autorizados | Persistencia de mensajes, hilos y adjuntos con notificación y aislamiento. Sigue pendiente de una interfaz operativa. |
| Portal cliente | Portal y proyección autorizada existentes | Verificar en servidor las nuevas proyecciones antes de exponerlas, incluidas las versiones compartidas. |

## Contrato de vínculos espaciales

Una relación se resolverá por estudio, ID de proyecto, colección e ID estable de plano, revisión, número de página, coordenadas normalizadas del documento original y tipo e ID estable del registro relacionado. La lista maestra de compras o tareas será la autoridad para los datos actuales. Varias coordenadas podrán apuntar al mismo registro. Al comparar revisiones, solo se podrá mostrar la relación en su revisión original o tras una reubicación confirmada. La ordenación de arrays, los nombres visibles y los índices de archivo no identifican registros de forma persistente.

La integración debe probar en Moderno Prueba el aislamiento de estudios y roles, la recuperación y los conflictos de edición. Consulté el catálogo de la base aislada y confirmé RLS en `estudios`, `datos_estudio` y `datos_estudio_hist`. Las verificaciones de navegador se ejecutan con fixtures de la aplicación y red exterior bloqueada. Esta entrega no aplica migraciones, cambia políticas ni prueba escrituras en producción.

## Recursos consultados

La variante vigente es **Base Nova**. La integración autenticada devolvió las referencias de App Shell 31, Whiteboard 1, Data Grid Editing 2, Kanban Board 1, Form 7, Gantt 1, Timeline 4/6/8, Rich Text Editor 1, Form 3 y Event Calendar 1. El registro Base Nova devolvió las fuentes de esos bloques y de los ejemplos de Planos. `data-grid-advanced-27` corresponde a **Project Budget** y `data-grid-advanced-28` a **Invoice Manager**. [Catálogo MCP](https://reui.io/docs/mcp) · [Project Budget](https://reui.io/blocks/data-grid/advanced/data-grid-advanced-27) · [Invoice Manager](https://reui.io/blocks/data-grid/advanced/data-grid-advanced-28)

## Primera entrega

- El carril de App Shell 31 se alinea a la derecha según el nuevo encargo, con su geometría, tonos y estados. Las doce herramientas siguen usando el controlador de proyecto individual.
- Planos conserva el visor actual a todo el ancho. Se añade selección por formato con la composición original `c-combobox-7`, estado vacío `c-empty-5`, subida mediante la operación existente y un Sheet de capas con Checkbox de Base Nova. El plano base y las anotaciones se pueden mostrar u ocultar de forma independiente. Las capas nativas DXF se presentan para consulta.
- La franja inferior del visor usa el grupo de zoom de `c-button-group-37` y el patrón de botones de paginación de `c-button-group-11`, conectados a los límites y páginas del motor actual. Se conserva la barra original de edición y el soporte de anotaciones. Los controles de Excalidraw de Whiteboard 1 dependen de su motor y quedan como referencia para reorganizar la edición en una fase posterior. [Whiteboard 1](https://reui.io/blocks/application/whiteboard/whiteboard-1)
- La selección y las capas persisten durante el trabajo entre pestañas; la visibilidad es una preferencia de sesión que no cambia archivos ni anotaciones. El guardado de nombres, anotaciones y archivos usa las operaciones existentes.
- La validación cubre cinco anchos, modos claro y oscuro, cambio de proyecto, selección de plano, operación de capas y navegación protegida. Revertir el PR y publicar la revisión anterior revierte la interfaz. Las relaciones persistentes, herramientas avanzadas y sus ensayos de permisos siguen pendientes.

## Segunda entrega

- **Compras.** La lista completa conserva su presentación y operaciones. En **Con plano**, el componente original Resizable de Base Nova ajusta el lienzo y la lista sobre el mismo contenido. El separador funciona con ratón y teclado. Los paneles se apilan en pantallas estrechas y conservan sus tamaños durante el trabajo con cada proyecto. Se usó el registro público Base Nova para este componente compartido. [Resizable](https://reui.io/components/resizable)
- **Tareas.** La nueva vista Lista usa el Data Grid, Input, Select, Badge y Empty originales. La búsqueda, el filtro y la página quedan en el contexto de la pestaña. Lista y tablero abren el editor actual sobre la misma tarea. [Data Grid](https://reui.io/components/data-grid)
- **Calendario y Diario de obra.** Event Calendar representa las tareas con vencimiento, las fases programadas y las visitas registradas en el proyecto activo. Las visitas también aparecen en el calendario general solo para los perfiles internos autorizados. Desde el calendario se abre la visita existente. El Diario usa las piezas del bloque Timeline 4 para ordenar las visitas, abrir el formulario actual y consultar fotos mediante el mismo acceso privado. En el calendario del proyecto se conserva el período seleccionado al cambiar de herramienta. [Event Calendar 1](https://reui.io/blocks/application/event-calendar/event-calendar-1) · [Timeline 4](https://reui.io/blocks/application/timeline/timeline-4)
- La verificación aislada cubre el separador, la lista de tareas, la edición de una visita con foto y la consulta de los mismos registros en ambos calendarios. Se consultó el catálogo de permisos de Moderno Prueba.
- Las referencias de compra, tarea y visita sobre planos necesitan el contrato de vínculos espaciales. También quedan pendientes el panel Timeline 8 del Diario y la ampliación de las demás herramientas según el inventario. Para recompilar el Diario, `npm --prefix ui/team-profile run install:project-diary` verifica la huella de la fuente Base Nova de Timeline 4 mediante la licencia del entorno.

## Tercera entrega

- **Documentos del proyecto.** Cuadrícula con Item y File Type, lista con Data Grid y controles originales Base Nova de Tabs, Input, Select, Dropdown Menu y Empty. Ambas vistas consultan los mismos archivos, con búsqueda por nombre y filtro por formato. El estado permanece en la pestaña del proyecto.
- Las acciones siguen usando el visor, archivo, subida, papelera y control de acceso existentes. El acceso a la biblioteca aplica el filtro de proyecto. La opción de mover a Planos cambia la categoría mediante la operación actual. Los archivos administrativos vinculados conservan su asociación.
- Pendientes la jerarquía de carpetas del proyecto y la gestión de versiones de archivos. Revertir el PR recupera la presentación previa y conserva los archivos y sus categorías.

## Verificación en Moderno Prueba

Una transacción con dos estudios y tres usuarios ficticios verificó `app_guardar_lote_v2` y la posterior lectura mediante `app_leer_bloques`. El cambio de título de una tarea conservó la visita que ya pertenecía al proyecto. Se comprobó el rechazo de lecturas cruzadas entre estudios y del acceso anónimo al bloque. La transacción se revirtió y se verificó la ausencia de los usuarios y estudios de prueba. La lectura directa de `datos_estudio` no se acreditó porque la política del entorno requiere un permiso que el perfil autenticado no tiene. El entorno no dispone del bucket `archivos` ni de las RPC `portal_cliente_lee` y `portal_filtrar`. Las verificaciones de archivos privados y permisos del Portal cliente necesitan esos recursos en pruebas.

## Cuarta entrega

- **Obra.** El Cronograma usa las fuentes públicas originales Base Nova de Gantt, Gantt Nav y Gantt View, con la composición de navegación de Gantt 1. Los originales se fijaron al commit documentado en `ui/team-profile/vendor/reui/SOURCE.json`. El módulo se carga al abrir el cronograma. [Gantt 1](https://reui.io/blocks/application/gantt/gantt-1)
- Cada fase se representa a partir de sus fechas previstas y sus puntos completados. Las fases sin fechas conservan su fila. Al pulsar una fase se abre el editor existente, que guarda en el mismo registro utilizado por el Calendario. Se conservan el período y la escala por proyecto durante la sesión.
- La vista de seguimiento conserva la planificación, contactos y exportaciones existentes. Las dependencias de obra, los vínculos con planos y la comparación entre fechas previstas y reales siguen pendientes. Revertir el PR retira la nueva vista y conserva las fases guardadas.
- En Chromium con un proyecto ficticio se verificaron 450 documentos con paginación, la búsqueda entre 600 tareas y las 150 filas de un cronograma. En una ejecución local, las operaciones tardaron respectivamente 0,66 s, 1,03 s y 1,75 s. Las medidas corresponden a ese entorno aislado.

## Quinta entrega

- **Finanzas del proyecto.** El resumen usa Card y Progress originales de Base Nova. Representa las mismas cifras de valor, cobros, facturación pendiente, previsión y gastos calculadas por la aplicación. La presentación conserva el plan de pagos, los documentos vinculados y sus acciones.
- Las pruebas aíslan los movimientos ficticios por proyecto y comparan los importes mostrados con el cálculo actual. Se conservan las reglas fiscales y los indicadores de origen. Siguen pendientes la conciliación de compras, pedidos y pagos y los nuevos desgloses de coste de obra.
- Las nuevas subidas a Documentos y Planos y las copias de planos de la colección de documentos empiezan como ocultas al cliente. La acción de compartir del Portal conserva su funcionamiento. La comprobación de metadatos de producción confirmó que la RPC del portal delega en el filtro que excluye `cli:false` y que el bucket de archivos es privado. Queda pendiente comprobar la descarga con tokens de cliente ficticios en un entorno con ambos recursos.
- Se recorrieron los doce accesos del menú inferior a 390 y 1440 px, verificando el destino y el estado activo con un proyecto ficticio.

# Revisión integral de Proyectos y avisos globales

## Comprobaciones por encargo

| Área | Requisito | Comprobación |
| --- | --- | --- |
| Planos | Zoom fijo, ancho útil de la columna y separador original | Comparar anchos, alturas y márgenes con el panel abierto; desplazar el listado con 250 capas de prueba y mantener los controles en las mismas coordenadas. |
| Planos | Posición al cerrar y espacio para el menú y el Secretario | Cerrar y abrir el panel con zoom activo, redimensionar el alto y comprobar la esquina del lienzo y la separación respecto a los controles flotantes. |
| Diario de obra | Sheet 8, fecha, hora, asistentes de Agenda y externos, observaciones y galería | Crear y editar una visita ficticia en escritorio, tablet y móvil. Probar selector, adjuntos, miniaturas y los límites de fotos existentes. |
| Diario de obra | Tarea e incidencia con o sin foto, borrador y retorno desde Planos | Colocar una incidencia en la página 2 de un plano, volver al borrador, empezar otra ubicación y cancelarla. Confirmar que los registros visibles en Diario, Tareas y Planos se guardan juntos. |
| Tareas | Kanban de cuatro columnas y controles alineados | Medir el reparto de columnas, el espacio útil con menú lateral abierto y cerrado, y el desplazamiento horizontal en móvil. |
| Tareas | Sheet 9 unificado, idioma y adjuntos | Abrir desde varios orígenes, comprobar calendario en español con lunes primero, cargar dos archivos, descargar y comprobar los bytes y su proyección en Documentos. |
| Tareas | Eliminación, marcador y referencias de Diario | Confirmar la operación, comprobar que el marcador y los enlaces desaparecen y conservar el archivo original de la visita. |
| Compras | Cabecera y acciones | Comparar escritorio y móvil con las vistas de lista y cuadrícula y verificar que exportación y ajustes siguen visibles. |
| Compras | Alta desde URL, producto, edición y alta en blanco | Extraer una ficha ficticia, corregirla, elegir imagen, abrir un producto y editarlo desde la misma ficha lateral que sirve para el alta. Comprobar restricciones de costes y conservación de referencias. |
| Finanzas | Dashboard 8, moneda e indicadores | Comprobar alineación, adaptación al ancho y lectura separada de contrato, facturas, impuestos, retenciones, saldos y gastos. |
| Finanzas | Cobros, pagos, justificantes y Contabilidad | Registrar parciales y el importe pendiente con datos ficticios. Comprobar límites, reversión trazable, versión obsoleta e idempotencia. |
| Finanzas | Plan de pagos completo | Crear, editar, repartir y retirar hitos. Al retirar un hito vinculado, conservar su factura y sus movimientos contables. |
| Notas | Cuadernos, páginas, papel y Whiteboard 1 | Probar árbol plegable, organización, lienzo editable, cambios de formato, búsqueda y miniaturas. |
| Notas | Lápiz, gestos, archivos y exportación | Probar eventos de lápiz y gestos emulados, cambio de orientación, incorporación de imagen y PDF, exportación de página y cuaderno y recuperación tras recargar. |
| Documentos | Altura, anchura, desplazamientos y traducción | Medir el raíl y el explorador, comprobar sus extremos inferiores y la posición del pie. Revisar «Vista», recuento y tamaño. |
| Documentos | Excluir galerías de Compras | Comprobar que imágenes y miniaturas de origen Compras quedan fuera del índice, y los documentos técnicos o archivos vinculados expresamente siguen accesibles. |
| Avisos globales | Historial, destinatarios, contador y destino | Abrir el centro en varios anchos, comprobar categorías y permisos, abrir una tarea, marcar avisos como leídos y recargar. |
| Avisos globales | Guardado silencioso, error y confirmaciones | Confirmar que el estado correcto deja libre el espacio de trabajo, que el error conserva la acción de reintentar y que la confirmación de una acción aparece arriba a la derecha. |
| Editar proyecto | Sheet 8, dirección, cliente y posición | Editar desde un listado desplazado, pasar por el alta de cliente y recuperar el borrador, guardar, reabrir y comprobar la dirección y el foco de la tarjeta. |
| Editar proyecto | Cancelación, fallo y pantalla estrecha | Probar Cancelar, ×, Escape, clic exterior, descarte, fallo de guardado y reintento. Reducir la altura de tablet y comprobar que el botón inferior sigue accesible. |

## Evidencia del servidor y límites

El guardado versionado de Moderno Prueba confirmó con identidades ficticias la lectura de un proyecto editado, la asociación de una visita con una incidencia, la conservación de la foto cuando se retira la tarea, los cobros y pagos parciales, y el cierre de una factura. Una repetición con el mismo identificador devolvió el recibo anterior. El servidor rechazó la versión obsoleta y el acceso de otro estudio. Todas las escrituras de comprobación se revirtieron. Una transacción separada verificó los cuadernos y el lienzo editable con la misma separación entre estudios.

El guardado de Compras se comprobó en una transacción revertida. Una edición conservó la misma referencia y el servidor devolvió el mismo recibo al reintentarlo. Un colaborador autorizado pudo leer el precio sin coste ni margen y el servidor mantuvo el aislamiento del estudio.

La interfaz se comprobó en Chromium con datos ficticios y tráfico remoto bloqueado. El bucket privado de Moderno Prueba carece de las políticas de archivos instaladas en producción. El entorno de pruebas tampoco dispone de la tabla y los procedimientos que utiliza el extractor de productos por URL. Los recorridos de navegador ejercitan ambos transportes con datos ficticios, incluidos los bytes de descarga. La revisión de producción se limita a metadatos de acceso y a los recursos públicos del despliegue. La comprobación de presión y rechazo de palma con Apple Pencil, Safari de iPadOS y tablets Android físicas queda pendiente. El centro conserva el historial de lectura por usuario y estudio en el navegador.

## Pruebas ejecutadas

- 1.041 comprobaciones JavaScript de la aplicación completadas en la rama integrada.
- Planos mantiene el zoom al desplazar 250 capas ficticias y cambia su ubicación al cerrar el panel. Las sesiones de prueba recuperan las pestañas abiertas, el plano activo y la posición del panel tras recargar, con separación por usuario y estudio.
- Diario y Tareas completaron la edición de una incidencia vinculada a una foto, el cambio de página del plano, el retorno al borrador y la cancelación. El Kanban y el plano leyeron los mismos registros. El ciclo de adjuntos comprobó subida, descarga y proyección en Documentos en el navegador aislado.
- Compras se comprobó entre 320 y 1440 píxeles. La galería conserva sus acciones incluso a 320 × 568. El alta manual, edición y cambio de lista conservan sus datos y permisos.
- Finanzas del proyecto pasó a 1440, 768 y 390 píxeles. Las siete resoluciones de la regresión de Contabilidad y Finanzas de Oficina pasaron entre 320 y 1440 píxeles. Las capturas usan los registros ficticios y ambos temas.
- Notas exportó un PNG y un cuaderno PDF real de dos páginas. La prueba de tablet emuló presión de lápiz y pinza en modo de escritura con lápiz. El archivo PDF y el lienzo editable volvieron a abrirse tras recargar.
- Documentos pasó en escritorio, tablet y móvil con lista, cuadrícula, carpetas, subida y descarga ZIP. Los archivos técnicos explícitos se mantuvieron en su categoría y las imágenes de compras quedaron fuera del índice.
- El centro de notificaciones conservó el historial, resolvió avisos y abrió sus tareas. Los avisos temporales quedaron en la esquina superior derecha sin interceptar la navegación y el guardado correcto quedó oculto.
- Editar proyecto pasó a 1440, 1024, 768 y 390 píxeles. La dirección se mantuvo tras reabrir, el panel conservó el borrador cuando falló el guardado y el listado recuperó su posición.

## Recursos de diseño

- Planos utiliza el separador y el área de desplazamiento de ReUI con el control de zoom existente.
- Diario utiliza Sheet 8, Gallery File Upload 4 y Timeline 4. La creación de tareas e incidencias abre el mismo Sheet 9 que Tareas.
- Tareas conserva Kanban Board 6 y Sheet 9 e incorpora Calendar, File Upload, Attachment, Dropdown Menu y Alert Dialog 5.
- Compras utiliza Dialog 3 para el importador, Dialog 2 y Carousel para la vista de producto, y Sheet 8 con los campos de Form 12 para la edición y el alta manual.
- Finanzas conserva Dashboard 8, utiliza Sheet 8 para los movimientos, y Data Grid, Dialog 3 y Alert Dialog 5 para el Plan de pagos.
- Notas utiliza el motor de Whiteboard 1, con Tree y los controles Base Nova. Las páginas de documento conservan Rich Text Editor 1.
- Documentos conserva Solution Files 1 como explorador.
- Avisos utiliza Notifications Dropdown 17, Spinner 9, Alert 4 y Sonner 19.
- Editar proyecto utiliza Sheet 8 y el diálogo de cambios pendientes que comparte Moderno.app.

## Integración y reversión

Los formularios y las vistas mantienen los identificadores de proyecto, tarea, visita, documento y movimiento. Los datos se guardan por los mecanismos versionados existentes. Los nuevos gráficos, paneles y editores se publican junto con sus recursos compilados y las fuentes ReUI fijadas por huella. Para revertir un problema de presentación, revertir el cambio de interfaz correspondiente y mantener los registros ingresados. Comprobar la lectura de los movimientos parciales antes de revertir el modelo contable compartido.

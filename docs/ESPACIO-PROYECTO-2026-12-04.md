# Espacio de trabajo del proyecto — primera entrega

Encargo del propietario en «Web Moderno.app», 4 de diciembre de 2026. Destino autorizado: https://app.moderno.app. Base: main `b8c3090`, después de retirar el prototipo anterior en #292. Se adapta la aplicación vigente; no se recupera aquel prototipo ni se eliminan datos.

## Disponible y acceso

- Abrir un proyecto entra en **Planos**. Un plano compatible se abre encajado; varios muestran el explorador; sin planos se ofrece subir el primero. **Gestionar archivos y revisiones** conserva la galería y las acciones existentes; **Documentos** conserva su sección.
- Se reutiliza el controlador de pestañas, también en tablet y móvil. Los nombres largos se desplazan dentro de la barra; cerrar pestañas no elimina registros. Se conservan sección, estancia de compras, plano, página, escala y desplazamiento durante la sesión. Cambiar de cuenta, estudio, rol o espacio limpia ese contexto.
- El shell original conserva la navegación plegable. La cabecera reúne las pestañas de App Shell 31 y el botón **Ajustes del proyecto**, con tooltip de ReUI. **KOI** aparece al final de las pestañas abiertas, antes de «+».
- **Recursos** reúne la búsqueda de planos, visibilidad, gestión de archivos y revisiones, subida y acceso a Documentos. Al cerrarlo queda un botón para abrirlo en el borde izquierdo. La vista de Planos usa el espacio que ocupaba su segunda barra.
- Menú inferior: Planos / Documentos; Compras / Finanzas; Tareas / Calendario; Obra / Diario de obra; Notas / Conversaciones; Presentaciones / Portal cliente. Incluye nombres accesibles, tooltips, selección y teclado. No se borran los antiguos módulos por retirar sus accesos.
- **Compras → Lista completa / Con plano** mueve el contenido real de la lista al panel derecho; en móvil, el plano queda encima. No se copian productos ni se crean pedidos al cambiar de vista. Se mantienen los controladores, filtros, edición, cálculos y exportaciones existentes.
- **Notas** edita el campo de texto `project.notes`, conserva su contenido previo y usa `persistEditorCopy` y `cloudDirty`. La interfaz distingue la copia local comprobada de la sincronización remota, que sigue en el indicador general. Guardar, descartar o seguir editando protege la salida por sección, proyecto, pestaña, espacio, historial y cierre de sesión; el cierre o recarga del navegador usa su aviso nativo. La actualización de versión pide resolver las notas y pulsar Actualizar de nuevo. Un error conserva el borrador. No hay conversión automática de otros formatos.
- Las notas son internas: no se añade ninguna acción de publicación y el filtro de portales existente excluye `notes`. Los comentarios del plano y los eventos del diario siguen siendo registros distintos.

## Capacidades reales y límites

El visor existente se integra en un fondo continuo sin marco ni sombra de folio. No se recorta ni modifica el archivo por cambiar su presentación. Ajustar usa encaje completo en este espacio; abrir paneles mantiene la escala actual y Ajustar permite recalcularla.

- PDF: visor existente, hasta 100 páginas; imágenes PNG/JPEG/WebP; límite de archivo de 50 MB y de rasterización de 20 megapíxeles según las validaciones actuales.
- DXF: consulta del lector actual; LINE, LWPOLYLINE, CIRCLE, ARC, POINT, TEXT y MTEXT. Se muestran los nombres de capas realmente analizados, sin prometer edición ni visibilidad individual que el lector no ofrece. No se afirma fidelidad completa para todas las entidades CAD.
- DWG: **requiere conversión antes de previsualizar**. Puede seguir gestionándose como archivo. No se publica un conversor nuevo.
- Visibilidad distingue documento base y anotaciones editables disponibles. Ocultar no elimina datos. Las marcas ya incrustadas en un PDF son parte del documento base.
- Se conserva el guardado/exportación PDF del editor y sus revisiones y comentarios. La etiqueta de producto ya existente es una anotación; no constituye una relación espacial persistente bidireccional con Compras.
- Diario de obra reutiliza las visitas existentes en `project.events` (`cat: diario-obra`): fecha, texto y fotografías. No genera tareas automáticamente. Obra y Tareas conservan sus formularios y estados.
- Presentaciones conserva los dossieres y el editor existentes. No se crea un módulo nuevo. Conversaciones conserva la pantalla pendiente que ya tenía la aplicación; no se presenta como un chat operativo.

## ReUI, fuentes y licencia

Se revisaron las fuentes autorizadas de ReUI Pro **App Shell 14 — View Toolbar Workspace**, **Sheet 6 — View Customizer** y **Rich Text Editor 1 — Document Editor** con acceso Pro vigente. Sirven de referencia para la composición; no se sustituyó el shell original ni se copiaron fuentes Pro al repositorio público. Sheet 6 contiene una acción de cierre de demostración, no persistencia; el editor de documentos usa otro modelo de contenido y queda para una evolución compatible de Notas.

Se reutilizan los componentes originales integrados en `ui/team-profile/vendor/reui`, registrados en `SOURCE.json` (upstream `keenthemes/reui`, commit `067aa0dc7f8bbfec1cd76fc5ad31f842be5f569a`), el controlador original de pestañas y el AlertDialog compartido. Se mantienen fuentes, temas, tamaños y estados originales de esos controles. No se editan los archivos originales del catálogo. La compilación actualiza los artefactos y su manifiesto de integridad; las fuentes privadas de licencia permanecen excluidas.

## Validación

Las pruebas usan el servidor oficial de desarrollo con identificador de Supabase ficticio, registros inventados, archivos generados y bloqueo de red externa y de escrituras. No ensayan guardados con clientes reales.

Pruebas principales: `scripts/project-studio-browser.test.py` (1440, 1024, 768, 390 y 320 px), suite JavaScript, navegación y salida del visor, confirmaciones compartidas, proyectos, acceso, visitas y compras. La prueba del espacio cubre cero/uno/varios planos, visibilidad, ajuste y zoom, lista/convivencia sin mutación de compras, errores y protección de Notas, 14 pestañas con nombres largos, cierre sin borrado, teclado, permisos, desbordamiento y separación del Secretario. La evidencia concreta y el resultado del candidato se registran en el PR y sus checks.

No se cambia SQL, RLS, Storage, autenticación, permisos ni contratos de sincronización. No se ensaya una escritura autenticada en producción. La publicación se comprueba por GitHub Actions y por los recursos públicos del commit, incluido el nuevo módulo y su CSS.

## Fuera de esta entrega

Antes de activar nuevos guardados, definir y comprobar por separado: relaciones persistentes de compras/tareas/incidencias con puntos del plano, nuevas capas de gestión y desvinculación, localización de visitas en el plano, mediciones avanzadas con escala/unidades, escritura manual/audio/OCR/cuadernos, evolución enriquecida de Notas y nuevas capacidades de Presentaciones o Conversaciones. No se añaden controles ficticios para estas funciones.

## Reversión

Revertir el commit de interfaz y publicar por el workflow habitual. No requiere migraciones inversas ni restaurar datos. Las notas guardadas permanecen en el campo existente; las compras, documentos, anotaciones y visitas conservan sus identificadores y contratos.

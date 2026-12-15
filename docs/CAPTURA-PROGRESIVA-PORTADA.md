# Captura progresiva de productos y portada privada

Biblioteca y Compras reutilizan el panel Sheet 8 de ReUI Pro (`@reui/sheet-8`). El importador entrega primero el nombre, precio y demás datos de la ficha. Las previsualizaciones llegan por separado con un máximo de tres solicitudes simultáneas. Una miniatura se puede elegir cuando el navegador la ha cargado. La clasificación es opcional, se solicita una sola vez por captura y respeta los cambios que ya haya hecho el usuario.

«Guardar en Biblioteca» y «Añadir a la lista» son los únicos pasos que crean el producto. Las previsualizaciones se reciben en memoria. Si se selecciona una portada, el confirmador la guarda en el bucket privado `archivos`. La portada y su adjunto comparten la ruta `estudio/clipper/captura/cover`; la ficha conserva una sola imagen. La reserva en el servidor protege esa ruta ante confirmaciones simultáneas. Si se pierde la respuesta de una confirmación, repetirla con el mismo identificador comprueba el estado antes de escribir. Las capturas anteriores y sus galerías siguen usando su contrato original.

## Verificación con datos ficticios

- `scripts/product-clipper-progressive-browser.test.py` reproduce ambos accesos en escritorio e iPad emulado. Comprueba edición durante la carga, selección de la tercera foto, fallo de imagen, cancelación, reintento y recarga.
- `scripts/quick-capture-storage-e2e.mjs` inicia PostgreSQL, GoTrue, PostgREST y el servicio oficial Supabase Storage en Docker. Ejecuta el importador con una tienda ficticia y comprueba el objeto y sus bytes, el acceso privado, los reintentos, la cancelación y la conservación de los registros anteriores. Elimina esos servicios desechables al terminar.
- `scripts/product-clipper-sql.mjs` verifica el contrato del importador y los casos de permisos, datos anteriores e idempotencia sobre PostgreSQL aislado. `scripts/product-clipper-proxy.test.php` cubre el puente PHP.

## Activación y reversión

El proyecto hospedado `moderno-pruebas` dispone del bucket privado, pero carece de `productos_entrantes`, de las funciones base del importador y del control de archivos `app_archivo_roles` que requiere esta versión. Los ensayos de este PR se ejecutan en el entorno desechable descrito arriba. Verificar los prerrequisitos y aplicar los SQL canónicos de captura y almacenamiento en pruebas antes de la migración `20261215141829_clipper_portada_rapida.sql`. Repetir allí la prueba con usuarios y archivos ficticios.

Con la autorización de producción y las pruebas completadas, verificar las copias de base de datos y Storage y la huella de `clipper_absorber`. Aplicar la migración, desplegar la Edge Function `product-clipper` y publicar después el puente PHP y el cliente. El workflow de la web publica sus recursos antes de la página de entrada. El cliente anterior puede seguir usando la función actualizada durante el cambio.

Para revertir una activación de cliente, retirar primero la versión web que solicita la nueva captura. Conservar en el servidor el código capaz de consultar y confirmar una captura que haya quedado abierta, así como las portadas privadas ya guardadas. Si nunca se ha activado una captura rápida, `SQL/rollback-clipper-portada-rapida.sql` repone la definición anterior tras comprobar ese prerrequisito. La reversión después de una activación requiere preservar los registros y objetos resultantes.

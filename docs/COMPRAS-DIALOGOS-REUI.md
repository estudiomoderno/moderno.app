# Cabecera y fichas de Compras

La cabecera conserva el selector de listas, sus importes, la exportación y los ajustes de lista. Se reduce su separación superior. Las opciones de visuales y moodboards dejan de aparecer en esta cabecera. Los datos de imágenes y moodboards se conservan en sus registros.

## Recursos y contratos

- El índice de listas utiliza `@reui/category-card-1` en Base Nova. Las portadas reutilizan las fotos autorizadas de los productos. Si ninguna imagen está disponible, se muestra el icono de la estancia con su cantidad. El control de orden es independiente de la apertura. [Category Browse Grid](https://reui.io/blocks/ecommerce/category-card/category-card-1)
- «Capturar producto» utiliza `@reui/sheet-8`, reutiliza el importador y muestra la lista de destino. Se pueden revisar el nombre, la categoría, la unidad, la portada y el precio de origen. La confirmación de una captura para una lista pendiente incorpora la lista y su primer producto en la misma transacción. `clipper_absorber` conserva el identificador de la captura para confirmar reintentos sin duplicar la ficha. [Relay Settings](https://reui.io/blocks/application/sheet/sheet-8)
- La galería utiliza `@reui/c-dialog-2` y Carousel de Base Nova cuando hay varias fotografías en la ficha. Las imágenes conservan su proporción y los nombres de dimensiones se traducen al mostrar los datos.
- Crear en blanco y editar abren `@reui/sheet-8`, con los campos y la carga de medios de `@reui/form-12`. `@reui/c-alert-dialog-5` confirma la eliminación. Las referencias de origen, los archivos y los campos históricos siguen formando parte de la misma ficha.
- Las modificaciones conservan `ModernoSpec` para mover, duplicar y eliminar fichas, además de las validaciones económicas del guardado de producto. El acceso al coste y al margen sigue sujeto al rol. Carousel utiliza Embla 8.6.0 con licencia MIT y funcionamiento local.

## Verificación y reversión

- `python scripts/project-shopping-browser.test.py` cubre las listas y el importador con respuestas ficticias, el destino exacto, la apertura de la ficha y la incorporación de productos desde el formulario o la biblioteca.
- `python scripts/shopping-product-editor-browser.test.py` cubre el panel responsive, la galería, la edición de importes, la asociación de adjuntos y la ocultación de los controles de coste para colaboradores.
- `python scripts/shopping-list-capture-browser.test.py` reproduce el recorrido del índice a la lista y de vuelta tras recargar, con datos ficticios en escritorio y emulación táctil de iPad. Comprueba las miniaturas, la captura directa, la recuperación tras un fallo y el reintento tras perder la respuesta de confirmación.
- En Moderno Prueba se prepararon tablas y funciones temporales para comprobar la captura de una lista pendiente, el rechazo a otra cuenta y la confirmación repetida. La transacción se revirtió. El servicio de extracción que usa producción no está instalado en Moderno Prueba. El navegador usa respuestas ficticias del capturador.
- Las unidades comprueban la revisión selectiva desde biblioteca, la reubicación de fichas, sus referencias, la validación del guardado y la conservación de archivos. Las comprobaciones de navegador se ejecutan sin solicitudes de captura a tiendas ni escrituras sobre datos de producción.
- La reversión consiste en revertir el cambio de aplicación y publicar los recursos de la versión anterior por el procedimiento habitual. Los datos de la ficha se mantienen en el modelo existente.
- La migración de captura conserva las firmas y permisos de las funciones existentes. La creación conjunta se activa al instalarla. Si la versión anterior del servidor rechaza la lista pendiente antes de empezar a capturar, la interfaz la guarda por el mecanismo habitual y vuelve a solicitar la captura sin intervención del usuario. `SQL/rollback-clipper-listas-pendientes.sql` repone las dos definiciones anteriores sin retirar listas ni productos guardados. Para regenerar los recursos compilados, ejecuta `npm --prefix ui/team-profile run install:shopping-categories` con la licencia ReUI Pro del Taller y luego `npm --prefix ui/team-profile run build`.

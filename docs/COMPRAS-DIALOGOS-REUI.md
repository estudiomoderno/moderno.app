# Cabecera y fichas de Compras

La cabecera conserva el selector de listas, sus importes, la exportación y los ajustes de lista. Se reduce su separación superior. Las opciones de visuales y moodboards dejan de aparecer en esta cabecera. Los datos de imágenes y moodboards se conservan en sus registros.

## Recursos y contratos

- La revisión de URL utiliza `@reui/c-dialog-3`. El mismo importador prepara y confirma la captura mediante el flujo existente. Nombre, categoría, unidad, portada y precio de origen se pueden revisar según el contrato de captura. Tras añadir el producto, la ficha permite completar o corregir sus propiedades.
- La galería utiliza `@reui/c-dialog-2` y Carousel de Base Nova cuando hay varias fotografías en la ficha. Las imágenes conservan su proporción y los nombres de dimensiones se traducen al mostrar los datos.
- Crear en blanco y editar abren `@reui/sheet-8`, con los campos y la carga de medios de `@reui/form-12`. `@reui/c-alert-dialog-5` confirma la eliminación. Las referencias de origen, los archivos y los campos históricos siguen formando parte de la misma ficha.
- Las modificaciones conservan `ModernoSpec` para mover, duplicar y eliminar fichas, además de las validaciones económicas del guardado de producto. El acceso al coste y al margen sigue sujeto al rol. Carousel utiliza Embla 8.6.0 con licencia MIT y funcionamiento local.

## Verificación y reversión

- `python scripts/project-shopping-browser.test.py` cubre las listas y el importador con respuestas ficticias, el destino exacto, la apertura de la ficha y la incorporación de productos desde el formulario o la biblioteca.
- `python scripts/shopping-product-editor-browser.test.py` cubre el panel responsive, la galería, la edición de importes, la asociación de adjuntos y la ocultación de los controles de coste para colaboradores.
- Las unidades comprueban la revisión selectiva desde biblioteca, la reubicación de fichas, sus referencias, la validación del guardado y la conservación de archivos. Las comprobaciones de navegador se ejecutan sin solicitudes de captura a tiendas ni escrituras sobre datos de producción.
- La reversión consiste en revertir el cambio de aplicación y publicar los recursos de la versión anterior por el procedimiento habitual. Los datos de la ficha se mantienen en el modelo existente.

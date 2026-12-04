# Vista proyecto en Moderno Prueba

La prueba abre Casa Lirio, un proyecto ficticio con un PDF de dos páginas, cuatro compras, una visita y referencias de ejemplo. IndexedDB conserva las compras, las visitas, las capas, los archivos originales y las fotos en este navegador. Las referencias utilizan el documento, la página y coordenadas normalizadas para acompañar al plano al cambiar el zoom o el tamaño de la ventana.

## Abrir en la aplicación

En `app.moderno.app`, abre **Finanzas → Vista proyecto** o sigue la ruta `/es/finanzas/vista-proyecto`. La pestaña utiliza los permisos de acceso a Presupuestos. El guardado del ejemplo se separa por estudio, usuario y navegador. Las compras y los planos de proyectos reales conservan su propio flujo.

La reversión consiste en revertir la entrega y publicar de nuevo. Los archivos de la prueba se pueden retirar del navegador con **Restablecer prueba**.

## Abrir una prueba aislada

Desde la raíz del repositorio:

```bash
npm ci --prefix ui/team-profile
node ui/team-profile/project-view/build.mjs
SUPABASE_URL=https://chsilowzrtumbcofspwv.supabase.co PORT=3000 node scripts/dev-server.mjs --preview --vista-proyecto
```

La ruta directa de la prueba aislada es `/es/vista-proyecto`. El servidor admite esta ruta y sus recursos estáticos por defecto. Con `--con-app` y la clave pública de Moderno Prueba también se puede entrar por **Finanzas → Vista proyecto**. La política de red del visor limita las conexiones al mismo origen.

En Codex Cloud, configura un HTTP Preview del puerto 3000 y usa la ruta directa en la URL proporcionada por el entorno.

## Adaptación de los recursos oficiales

| Recurso | Adaptación |
| --- | --- |
| `whiteboard-1` | Cabecera compacta, controles de lienzo agrupados y tooltips. La barra se mantiene abajo, con los iconos de Moderno. El plano usa el visor de Moderno. |
| `form-7` | `EditableDetailRow` original, enmarcado con `Frame`, para guardar propiedades de una compra. |
| `sheet-9` | Cabecera fija, hoja con márgenes y `ScrollArea` para el mismo contenido contextual en móvil. |
| `sheet-6` | Filas originales de interruptores para Compras, Visitas y Anotaciones en el contexto compartido. |
| `data-grid-editing-2` | `Frame`, barra de búsqueda, `DataGrid` y pie con guardado y descarte. Las columnas del ejemplo se sustituyen por campos de compras y el guardado se confirma al finalizar la escritura en IndexedDB. |
| `timeline-4` | Jerarquía cronológica, indicadores y grupo para abrir o descargar adjuntos. Cada observación con referencia lleva a su página del plano. |

Se reutilizan los componentes oficiales Button Group, Toggle Group, Tooltip, Separator, Select y Combobox, y el patrón File Upload instalado. La primera versión permite seleccionar, desplazar y colocar referencias desde el lienzo. Para cambiar el contenido de una compra, edita su ficha o guarda el conjunto de cambios en el listado.

El visor acepta PDF de hasta 100 páginas y DXF ASCII 2D con las entidades compatibles del visor existente. El límite por plano es 50 MB. Las fotos admiten JPEG, PNG y WebP de hasta 8 MB. DWG, DXF binario y CAD 3D quedan pendientes. El guardado es por navegador. El botón **Restablecer prueba** recupera los datos de ejemplo y elimina los archivos de esta prueba del navegador.

## Prueba de navegador

Con el servidor anterior activo y Playwright para Python instalado:

```bash
python scripts/vista-proyecto-browser.py
```

La prueba usa contextos limpios de Chromium en escritorio y móvil. Comprueba el plano, la relación con las compras, las visitas, la posición de las referencias, la recuperación, la descarga del PDF original y el restablecimiento. Las operaciones usan fixtures en memoria y el PDF ficticio del repositorio.

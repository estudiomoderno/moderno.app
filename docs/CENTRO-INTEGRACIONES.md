# Centro de Integraciones de Moderno.app

El centro se abre desde **Perfil → Integraciones**. La ruta canónica es `/es/ajustes/integraciones`. El alias `/es/integraciones` abre el mismo centro. El inventario contiene 18 entradas agrupadas por tipo. [Inventario de Drive](https://drive.google.com/drive/folders/1thpCbOwS3oWwWFti2QU6x33jAo2u6CEn)

Las tarjetas consultan las autorizaciones de la sesión y del estudio activo. La cuenta de Gmail se muestra únicamente a su titular con permiso de administrador. La etiqueta verde «Conectada» requiere un estado activo y una comprobación registrada por Mail. El panel de la tarjeta permite elegir la cuenta cuando hay varias. La suscripción de solo lectura de Apple Calendar se gestiona desde su ficha. Los enlaces de Rayon se administran desde cada proyecto.

## Estado por integración

| Integración | Modalidad y punto de uso | Prueba o dependencia |
| --- | --- | --- |
| Google Drive | **Planificada**. Selección de una unidad personal o compartida desde Documentos del proyecto. | Listado del inventario autorizado del Taller verificado. La app requiere Google Picker, origen autorizado, consentimiento `drive.file` y un usuario ficticio con permiso en una unidad compartida. Verificar el acceso con `supportsAllDrives` y conservar la referencia protegida de Google. |
| Dropbox | **Planificada**. Selección en Documentos del proyecto. | Requiere aplicación Dropbox y verificar que la referencia mantiene las condiciones de acceso del archivo. |
| Microsoft OneDrive | **Planificada**. Selección de OneDrive o SharePoint en Documentos del proyecto. | Requiere aplicación de Microsoft Entra, origen de retorno autorizado, selección delegada y una cuenta ficticia. |
| Gmail | **Gestión de autorizaciones existentes** en Integraciones. El buzón se utiliza desde Mail. | Las RPC de estado y desconexión están disponibles en Moderno Prueba. Con datos ficticios se comprobó listar la cuenta, confirmar, mostrar un fallo recuperable y retirar solo la credencial. La Edge de Prueba es anterior al código actual de Mail. La autorización nueva requiere comprobar el cliente OAuth, su retorno y las operaciones del buzón con Google. |
| Google Calendar | **Planificada**. Sincronización desde Calendario. | Hay una interfaz previa. Faltan la función de servidor en Moderno Prueba, la autorización, la selección de calendario y la prueba de la dirección de sincronización. |
| Apple Calendar | **Suscripción de lectura** desde Integraciones. Conserva la descarga `.ics` si el feed está ausente. | Emisión, acceso, renovación y revocación probados con PostgreSQL 17 y la función HTTP sobre datos ficticios. El servidor comprueba los permisos con cada lectura. La apertura nativa en Apple Calendar queda por verificar. |
| Zoom | **Planificada**. Crear o asociar una reunión a una cita. | Requiere aplicación de Zoom, autorización de prueba y guardar el enlace en la cita. |
| WhatsApp | **Abrir conversación** desde un contacto de Agenda. **WhatsApp Business planificada**. | El enlace abre el número internacional en WhatsApp. La cuenta Business necesita una aplicación de Meta, una cuenta empresarial de prueba y autorización propia. |
| AutoCAD / Autodesk | **Subir archivo local DWG o DXF** desde Planos. **Conexión Autodesk planificada**. | DWG AC1015/AC1032, carga y revisión DXF ASCII y error de DXF binario probados. Para Autodesk se necesita cliente APS registrado, OAuth de usuario, hub/proyecto/dibujo de prueba, acceso a las versiones y verificación de una actualización. El marcador permanece en su coordenada documentada al cambiar el encuadre y no se reutiliza automáticamente en otra revisión. |
| Rayon Design | **Vincular enlace** desde Planos. Apertura en Rayon mediante su propio acceso. | Guardar, abrir, editar, recargar y desvincular en 1440, 820 y 390 px con enlace ficticio y respuestas simuladas. El visor integrado, enlaces reales y MCP se verifican por separado. |
| SketchUp | **Planificada**. Modelo 3D de proyecto. | Sin visor local SKP. La vía oficial de Trimble Connect requiere proyecto de prueba, cuenta autorizada y revisar los términos de acceso e inserción. |
| Revit | **Planificada**. Modelo BIM y revisión de proyecto. | Sin lector local RVT. Debe reutilizarse la cuenta de Autodesk donde el proveedor lo permite y verificarse qué revisiones y vistas puede devolver. |
| OpenAI / ChatGPT | **Servicio gestionado** del Secretario. Su disponibilidad depende de los permisos y configuración de cada función. | Recorridos de escritorio y móvil con transporte interceptado. La Edge de Prueba solo admite orígenes locales y no quedó verificada una operación remota actual. Finanzas usa navegación local con IA pausada. |
| Anthropic / Claude | **Planificada como proveedor del Secretario**. | El uso existente es la clasificación opcional del Clipper. Esta envía el título y hasta 1.200 caracteres de descripción al clasificador para sugerir categoría y estancia. |
| Make | **Planificada**. Automatización de eventos de Moderno. | Requiere publicar eventos salientes autorizados y probar un escenario de Make y su receptor. |
| Zapier | **Planificada**. Desencadenantes y acciones de Moderno. | Requiere API para eventos, acciones autorizadas y una cuenta o escenario ficticio de Zapier. |
| Webhooks / API de Moderno | **Planificada**. Destinos del estudio para tareas terminadas y visitas registradas. | Tareas y visitas se guardan en la aplicación. Falta emitir eventos tras confirmar el guardado y verificar destinos, firmas, reintentos e idempotencia. El webhook de Stripe tiene un cometido separado. |
| Chrome Product Clipper | **Importación web desde URL** en Compras y Biblioteca. **Extensión Chrome planificada**. | Flujo de Compras probado con transporte ficticio. Moderno Prueba requiere el esquema de capturas, permisos de archivo y un proxy aislado. El repositorio carece de una extensión instalable. |

## Interfaz Base Nova

- `@reui/settings-13` conserva el marco, el panel interior, el pie separado y los espaciados de la galería. Las tarjetas muestran datos y acciones de Moderno en una cuadrícula continua de hasta cuatro columnas.
- `@reui/c-tabs-7` conserva la variante Base Nova con subrayado activo y los contadores pequeños. El filtro empieza en «Todas» y su fila se desplaza horizontalmente cuando falta espacio.
- `@reui/c-badge-4` usa la variante `success` y el verde del tema para conexiones activas y verificadas.
- `@reui/sheet-8` reutiliza el panel instalado para explicar el ámbito, abrir el módulo y gestionar una conexión.
- `@reui/c-input-group-4` aporta el buscador. Busca por nombre y función dentro del tipo seleccionado, conserva la consulta al cambiar de tipo y se reinicia al salir.

El instalador `ui/team-profile/install-integrations.mjs` consulta el registro Base Nova y valida las huellas SHA-256. A partir del JSX original prepara los componentes enlazados con el catálogo, los filtros y los estados de Moderno. Las fuentes licenciadas quedan fuera del control de versiones. [Integrations Gallery](https://reui.io/blocks/application/settings/settings-13) · [Tabs 7](https://reui.io/components/tabs/c-tabs-7) · [Badge 4](https://reui.io/components/badge/c-badge-4) · [Sheet 8](https://reui.io/blocks/application/sheet/sheet-8) · [Input Group 4](https://reui.io/components/input-group/c-input-group-4)

Los logotipos se sirven desde la aplicación. Google Drive usa su marca de 2020 a partir de una copia de AEM Design cotejada con otra copia pública. Dropbox y OneDrive proceden de ejemplos del proveedor. [Google Drive](https://github.com/aem-design/aem.design/tree/82df4b44edec82c79673864817ee25e09f03dc9d/services/nginx/content/logos) · [Dropbox](https://github.com/dropbox/agent-filesystem-samples/blob/4657c7e5a7d56bb29f1a032d0f2abd19546359f8/foldersync/src/renderer/assets/dropbox-glyph.svg) · [OneDrive](https://github.com/microsoft/agent-academy/blob/848e4c6e6ee4b58db37260e7f384735a0556a3b7/docs/public/product-icons/onedrive.svg)

Google Calendar, Zoom, WhatsApp, OpenAI, Anthropic y Chrome proceden de Logos (CC0). AutoCAD, SketchUp, Revit, Make y Zapier proceden de Simple Icons 14.0.0 (CC0). El símbolo de Apple procede de SVGL (MIT, Copyright 2022 Pablo Hdez). Las marcas corresponden a sus respectivos titulares. [Logos](https://github.com/gilbarbara/logos/tree/875d71c/logos) · [Simple Icons](https://github.com/simple-icons/simple-icons/tree/14.0.0) · [SVGL](https://github.com/pheralb/svgl/tree/69f2cee)

## Entorno y pruebas

La versión web de pruebas utiliza exclusivamente el proyecto Supabase `moderno-pruebas`. El servidor oficial sirve la ruta `/es/ajustes/integraciones` en el puerto Cloud 4174. El acceso desde otro dispositivo requiere un portal autenticado configurado para ese puerto. La rama del centro y el despliegue web de producción son independientes.

En Supabase Moderno Prueba se aplicó `calendario_suscripcion_por_estudio` y se desplegó la Edge Function `calendario-ics` v1. Se comprobó el acceso directo cerrado a los tokens, el rechazo de un enlace inexistente y que el proyecto de pruebas tiene cero enlaces emitidos. La prueba integrada de emisión, lectura, rotación y revocación se ejecutó en PostgreSQL y HTTP locales con datos ficticios. La sonda transaccional remota quedó pendiente por el vencimiento de la confirmación del conector SQL. La red de Cloud bloquea el acceso HTTP directo a la Edge remota.

El enlace contiene una credencial revocable y debe mantenerse privado. Las citas se editan en Moderno. Emitir, renovar o retirar el enlace conserva las citas y los registros de obra.

Los recorridos solicitados de Google Drive y Autodesk necesitan cuentas ficticias autorizadas por los proveedores. La validación local de archivos y marcadores no equivale a recibir una revisión desde un hub de Autodesk.

Fuentes técnicas [Google Picker](https://developers.google.com/workspace/drive/picker/reference/picker.docsview.setenabledrives) · [Autodesk Data Management](https://github.com/autodesk-platform-services/aps-sdk-openapi/blob/main/datamanagement/datamanagement.yaml) · [Autodesk Webhooks](https://github.com/autodesk-platform-services/aps-sdk-openapi/blob/main/webhooks/webhooks.yaml) · [Trimble Connect](https://components.connect.trimble.com/trimble-connect-workspace-api/index.html)

## Alcance de la publicación web v2.0.91

La entrega web incorpora el catálogo Base Nova de 18 entradas en **Perfil → Integraciones**. La ruta canónica es `/es/ajustes/integraciones` y la dirección anterior conduce a la misma pantalla. Cada entrada indica su disponibilidad y remite a la herramienta que gestiona su uso.

- **Planos.** Las referencias de Rayon se guardan en el proyecto y se abren en Rayon con los permisos del proveedor. Los archivos PDF, DWG y DXF ASCII se consultan localmente y admiten revisiones. El visor integrado de Rayon y la conexión con Autodesk permanecen pendientes.
- **WhatsApp y Gmail.** Agenda permite abrir una conversación de WhatsApp desde un contacto con teléfono válido. El administrador titular puede consultar y retirar las autorizaciones existentes de su Gmail. Las autorizaciones de cuentas nuevas pertenecen al flujo de Mail y requieren su propia validación OAuth.
- **Apple Calendar.** Calendario conserva su suscripción anterior y la descarga de archivos `.ics`. En el nuevo catálogo, la emisión, renovación y revocación por estudio se comprueban en Moderno Prueba. Cuando ese servicio falta, el catálogo ofrece la descarga `.ics`.

El despliegue de esta versión comprende los archivos web. La migración de suscripciones y la nueva función `calendario-ics` se mantienen en el procedimiento de Moderno Prueba documentado arriba.

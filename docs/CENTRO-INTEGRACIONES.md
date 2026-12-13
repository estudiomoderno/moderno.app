# Centro de Integraciones de Moderno.app

El centro se abre desde **Perfil → Integraciones**. La ruta canónica es `/es/ajustes/integraciones`. El alias `/es/integraciones` abre el mismo centro. El inventario contiene 18 entradas agrupadas por tipo. [Inventario de Drive](https://drive.google.com/drive/folders/1thpCbOwS3oWwWFti2QU6x33jAo2u6CEn)

**Mis conexiones** consulta las autorizaciones de la sesión y del estudio activo. Gmail se muestra únicamente a su titular con permiso de administrador. «Conectada» requiere que el servicio de Mail haya registrado una comprobación. Apple Calendar indica «Enlace emitido», porque la aplicación de Apple gestiona la suscripción. Los recursos de proyecto como un enlace de Rayon se administran desde su proyecto.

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

- `@reui/settings-13` aporta el patrón original de tarjetas. Se agrupó por tipo y las acciones corresponden a la modalidad disponible.
- `@reui/settings-4` aporta los paneles y filas de conexiones. Se conectan con las autorizaciones devueltas por el servidor.
- `@reui/sheet-8` reutiliza el panel instalado para explicar el ámbito, abrir el módulo y gestionar una conexión.
- `@reui/c-input-group-4` aporta el buscador. Busca por nombre y función. Se reinicia al salir o cambiar de pestaña.

El instalador `ui/team-profile/install-integrations.mjs` consulta el registro Base Nova, valida las huellas SHA-256 y guarda las fuentes licenciadas fuera del control de versiones. El compilado versionado utiliza las primitivas ya instaladas. [Integrations Gallery](https://reui.io/blocks/application/settings/settings-13) · [App Connections](https://reui.io/blocks/application/settings/settings-4) · [Sheet 8](https://reui.io/blocks/application/sheet/sheet-8) · [Input Group 4](https://reui.io/components/input-group/c-input-group-4)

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

## Tareas del Taller y candidato de Moderno Prueba

La página usa una cuadrícula de ReUI Integrations Gallery `@reui/settings-13`, el filtro inicial **Todas** y pestañas por tipo con contador `@reui/c-tabs-7`. El estado comprobado usa `@reui/c-badge-4`. Los enlaces emitidos y las conexiones que requieren reconexión tienen sus propios estados. [Galería](https://reui.io/blocks/application/settings/settings-13) · [Pestañas](https://reui.io/components/tabs/c-tabs-7) · [Badge](https://reui.io/components/badge/c-badge-4)

| Tarea | Recorrido en Moderno Prueba | Pendiente de la prueba real |
| --- | --- | --- |
| Google | `/es/ajustes/integraciones` → Google Drive → Conectar cuenta → Abrir Proyectos → proyecto → Documentos → Vincular desde Google Drive. Gmail se gestiona desde su tarjeta y el buzón corresponde a `/es/mail`. Google Calendar corresponde a `/es/calendario`. | Drive necesita el proyecto de Google detallado abajo. Para Gmail, actualizar el servicio Mail de Prueba, registrar el retorno OAuth de Prueba y usar buzón y destinatario ficticios con los permisos del caso. Para Calendar, desplegar el servicio de Prueba, registrar el retorno OAuth y autorizar un calendario ficticio con permiso acorde a la sincronización. |
| Archivos y calendarios | `/es/ajustes/integraciones` → Apple Calendar → Suscribirse → Mostrar enlace. Después, abrir el enlace en Apple Calendar; para retirarlo, Mis conexiones → Configurar → Revocar enlace. Dropbox y OneDrive muestran sus requisitos en la cuadrícula. | Verificar Apple Calendar nativo con su conexión a la Edge de Prueba. Dropbox requiere app registrada, origen de retorno y cuenta de prueba. OneDrive requiere app web en Microsoft Entra, origen de retorno y cuenta de prueba con acceso a OneDrive o SharePoint. |
| Planos y diseño | `/es/proyectos` → proyecto → Planos → Recursos → Vincular plano de Rayon, o Añadir plano → Subir archivos para DWG/DXF. Las tarjetas de Revit y SketchUp muestran requisitos. | Validar enlace privado real de un modelo Rayon ficticio. Para Autodesk y Revit, cliente APS OAuth, usuario de prueba autorizado y hub/proyecto con dibujo DWG y modelo RVT versionados. Para SketchUp, cuenta Trimble Connect autorizada y proyecto de prueba con archivo SKP. |
| Comunicación | `/es/agenda` → acciones de un contacto → Abrir conversación en WhatsApp. Zoom muestra requisitos en Integraciones y su destino previsto es `/es/calendario`. | WhatsApp Business requiere aplicación Meta y cuenta empresarial de prueba con número de prueba. Zoom requiere app OAuth con retorno de Prueba, usuario anfitrión ficticio y reunión de prueba. |
| Secretario | Cabecera → Secretario. Las tarjetas de OpenAI y Claude detallan la modalidad de servicio. | OpenAI requiere servicio y secreto de servidor de Moderno Prueba, origen autorizado y proyecto API de prueba. Claude requiere credencial de Anthropic aislada y servidor del Secretario que ejecute el flujo autorizado. |
| Automatización | `/es/ajustes/integraciones` → Webhooks / API de Moderno, Make o Zapier → Ver requisitos. `/es/automatizaciones` contiene las plantillas de carpetas. | Implementar el contrato de eventos y su entrega autorizada antes de probar receptor con secreto de firma, cuenta y escenario de pruebas de Make, y cuenta y flujo de pruebas de Zapier. |
| Captura de productos | `/es/biblioteca` → Productos → Importar producto, o `/es/proyecto/<id>` → Compras → lista → importar desde URL. Integraciones describe la importación web. | Preparar esquema, Storage y proxy del Clipper de Prueba, con una ficha de producto ficticia. La extensión Chrome y su recorrido de instalación siguen pendientes. |

### Google Drive

El candidato habilita la acción de Drive únicamente en el servidor oficial conectado a Moderno Prueba y configurado con las cuatro variables de `.env.example`. Usa un cliente OAuth web en un proyecto de Google Cloud dedicado a pruebas, con Google Drive API y Google Picker API habilitadas. Registrar el origen HTTPS exacto de Prueba como origen JavaScript autorizado, restringir al mismo origen la clave pública de Picker, e incluir como usuario de prueba una cuenta ficticia de Google Workspace con acceso a un documento ficticio de la unidad autorizada «03 Moderno App». El número de proyecto de Google configura Picker y el ID de la unidad limita qué documentos se aceptan. El entorno Cloud necesita permitir el host de Supabase de Prueba y los hosts de Google requeridos por el consentimiento, Picker y Drive.

La autorización personal dura la sesión del navegador y utiliza `drive.file`. La tarjeta toma el correo de `Drive about.get` y muestra el estado verificado durante la vigencia del token. Se puede reconectar al caducar. Desconectar solicita que Google revoque el token activo. La app guarda en el bloque existente del proyecto el nombre, el identificador de Drive y su enlace. Al abrirlo, Google comprueba los permisos del usuario. Desvincular retira solo la referencia del proyecto. Los tokens quedan en memoria y la referencia no se ofrece en el portal del cliente.

`python3 scripts/google-drive-browser.test.py` recorre en Chromium 1440 y 390 px la conexión, el rechazo de otra unidad, la vinculación, la apertura, el duplicado, la desvinculación, la conservación del original y la desaparición del estado conectado tras revocar. La app y su navegador son reales; OAuth, Picker, Drive y la sesión de Moderno usan respuestas ficticias. Falta repetir con Google y Supabase de Prueba accesibles. Se verificó el proyecto Supabase aislado y la existencia de las RPC de Gmail y Apple Calendar mediante el conector. El acceso HTTP local desde Cloud al proyecto devolvió 403 en el proxy y la configuración publicada del entorno rechazó la ampliación de red desde esta sesión.

La reversión en pruebas consiste en retirar las variables de Drive y volver al commit anterior. Los documentos originales permanecen en Drive. Las referencias nuevas se pueden retirar individualmente desde Documentos.

### Evidencia adicional del candidato

- La suite de Node pasó. La prueba de navegador de Ajustes confirmó en 1440 y 820 px la desconexión de Gmail con error recuperable y desaparición del estado, y la emisión y revocación del enlace de Apple Calendar. La ejecución usó sesiones y respuestas ficticias.
- Compras pasó en 1440, 768, 390 y 320 px. El recorrido de importación web desde una URL ficticia comprobó la revisión y el guardado en la lista mediante un transporte simulado. La función `product-clipper` está instalada en el Supabase de Prueba. Falta probar su esquema y la pasarela desde el navegador con datos ficticios.
- Agenda comprobó en escritorio la acción que abre el número internacional de WhatsApp. La ejecución completa se interrumpió al cambiar de tamaño. No se envió un mensaje.
- Planos pasó las pruebas de lectura local CAD de Node. La suite amplia de navegador quedó incompleta en cambios de vista DWG tanto en el candidato como en una ejecución sobre la revisión base, en pasos distintos. El recorrido de Rayon sí pasó en escritorio y tablet.
- El Secretario recorrió consultas y navegación con el transporte de OpenAI interceptado. La prueba amplia excedió el tiempo de espera al mostrar una respuesta completa. Supabase de Prueba tiene instaladas las funciones de Secretario. Falta verificar una llamada real de prueba.

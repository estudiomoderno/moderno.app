# Perfil ReUI original

Componente aislado encargado por el propietario el 18/10/2026 desde https://reui.io/components/button-group, ejemplo `c-button-group-5` (Base UI, Nova, Inter). Código público MIT de https://github.com/keenthemes/reui, referencia `067aa0dc7f8bbfec1cd76fc5ad31f842be5f569a`.

`vendor/reui/` conserva los componentes originales. `SOURCE.json` identifica sus blobs Git y la única adaptación de una primitiva: permitir que el portal del menú se monte en el contenedor aislado. `style-nova.css` contiene sus secciones originales de Avatar, Button, Button Group y Dropdown Menu. `theme.css` toma los tokens originales de `styles/globals.css`; el alias local de Inter evita que la fuente cambie otros componentes de Moderno.app. No se rediseñan ni se reducen tamaños en móvil.

`pattern.tsx` utiliza los mismos componentes y clases del código enviado. Cambios funcionales solicitados: retirar + y reloj, sustituir usuarios/cifra de ejemplo por presencia existente y utilizar acciones actuales del menú, con etiquetas en español. Muestra cuatro retratos y el total real de conectados. Desde v3.65.51 se retira «Cambiar estudio» y su puente al selector antiguo por decisión del propietario. Las acciones de perfil, ajustes y herramientas mantienen sus manejadores originales; no se altera la identidad de la sesión ni se migran datos.

`notifications.tsx` incorpora el patrón Button/BellIcon/Badge enviado después por el propietario. Badge procede de `registry-reui/bases/base/reui/badge.tsx`, sin modificaciones; no es la primitiva Badge de shadcn/ui. Se conservan `size="icon"`, `variant="outline"`, el Badge destructivo `xs` y sus clases de posición. El ejemplo fijo 8 se sustituye por el contador actual de avisos no leídos, oculto a cero y abreviado a 99+; la etiqueta accesible conserva el total completo. La acción delega en el botón original de la aplicación, sin sustituir su lógica.

`project-settings.tsx` utiliza el último patrón DropdownMenu enviado por el propietario para las opciones del proyecto: Button outline/icon con EllipsisVerticalIcon, contenido w-48 alineado al final, etiqueta Acciones y eliminación destructiva separada. Se conservan las cinco acciones actuales mediante sus botones nativos; no se añaden submenús, atajos o acciones ficticias del ejemplo. Comparte fuente, primitiva y estilos originales con los otros componentes aislados.

Antes de App Shell 31, `project-windows.tsx` usaba el patrón Badge outline y el botón de cierre pequeño que envió el propietario. El código de ventanas mantiene sus guardas y callbacks. El componente se conserva al cambiar de pestaña y se desmonta al salir de su ámbito.

Desde v3.65.53, el propietario pide alinear toda la franja: el Badge adopta `h-8` (32 px) sin cambiar texto ni cierre. «+» usa Button ghost/icon con PlusIcon y despliega hacia la derecha, durante 220 ms, el patrón Autocomplete original. Se conservan su Input de 32 px/texto de 14 px, listado, Empty y ScrollArea originales. Los proyectos existentes reemplazan los elementos de ejemplo, con búsqueda por número, nombre y cliente, incluyendo acentos; se muestran hasta 50 coincidencias. La adaptación de Autocomplete se limita a un contenedor opcional para mantener su portal en Shadow DOM, igual que el menú. Procedencia de ambas primitivas en SOURCE.json. La sección Scroll Area de style-nova.css se copia literalmente del mismo origen. Escape/cierre exterior vuelven a contraer el campo; movimiento reducido desactiva la transición. El contenedor usa overflow:clip para evitar desplazamientos de la entrada al recibir foco durante el despliegue.

`index.tsx` monta React en el perfil, campana, menú de proyecto, presentación de sus pestañas y confirmación de eliminar una lista de compra, en árboles Shadow DOM separados que comparten los mismos recursos locales. El resto de la app mantiene su HTML, JavaScript, navegación y persistencia. El menú usa Base UI original, con posicionamiento, Escape, teclado y retorno del foco. Ante un fallo del componente o de su CSS se recupera la presentación nativa anterior.

Construcción reproducible, desde la raíz del repositorio:

```sh
npm ci --prefix ui/team-profile --ignore-scripts --no-audit --no-fund
npm run install:document-form --prefix ui/team-profile
npm run install:project-tabs --prefix ui/team-profile
npm run install:project-card --prefix ui/team-profile
npm run build --prefix ui/team-profile
node --test scripts/reui-profile-build.test.mjs
```

Las dependencias están fijadas en `package.json`/`package-lock.json`. Se versionan los artefactos de `app/`, los originales y las licencias completas. El despliegue continúa siendo estático y no necesita Node en producción. El manifiesto SHA-256 detecta fuentes o artefactos pendientes de recompilar. La fuente se sirve localmente; no se carga React, CSS ni fuentes desde un CDN. Las imágenes de perfil conservan su origen autorizado actual.

Desde v3.65.54, `page-breadcrumbs.tsx` incorpora el patrón Card/Breadcrumb original enviado por el propietario. Primitivas y secciones Nova sin modificar, registradas por identidad Git en SOURCE.json. Mantiene Inter 14 px, Card p-2, CardContent px-1/py-0, separación 1.5 y página final semibold. Etiquetas en español tomadas de la navegación existente. Inicio delega en el enrutador con sus guardas; categorías intermedias son texto, sin enlaces ficticios. Alineación por centro con el perfil en escritorio, con espacio reservado y truncado para rutas largas. La casa de Proyectos sigue visible sin pestañas. Móvil, portales y editores independientes conservan su navegación.

Desde v3.65.55 el propietario pide igualar las rutas a los nombres de proyectos: Inter/text-xs (12 px), font-medium (500), línea 16 px y Card h-8 (32 px), con el mismo borde superior y centro que los Badge de pestañas. Se aplican clases a la composición sin modificar las primitivas originales.

Desde v3.65.56, `calendar-pattern.tsx` adapta la composición EventCalendar original del propietario a los registros y callbacks existentes. El motor original se compila en `app/calendar-component.js`, independiente y cargado solo al abrir Calendario. Mismo Inter y Nova; sin personas/eventos demo. Adaptaciones de portal y drag carry registradas y comprobadas contra su identidad Git. Dependencias originales requeridas fijadas con lockfile; licencias completas incluidas. El calendario comparte CSS aislado con el resto de componentes, sin añadir estilos globales. Detalle, pruebas y recuperación en docs/CALENDARIO-REUI.md.

Desde v3.65.57, la composición de Ajustes aplica explícitamente flex-col al contenedor Tabs y h-8/shrink-0 a TabsList. El componente original usa variantes data-horizontal que no corresponden a los atributos de orientación emitidos en esta integración: sin esas clases el contenedor se colocaba en fila y comprimía el contenido. El ajuste se limita al panel del calendario, sin cambiar primitivas ni tipografía. La prueba visual comprueba geometría de las tres pestañas y sus opciones, incluido el selector de intervalo, en escritorio y móvil.


Desde v3.65.70, `shopping-delete.tsx` utiliza el patrón AlertDialog pequeño enviado por el propietario: Media con Trash2Icon y tonos destructivos, Title/Description, Cancel ghost y Action destructive, con los originales Nova/Inter y texto en español. `alert-dialog.tsx` procede de la misma revisión MIT; SOURCE.json registra su blob Git. La única adaptación es permitir container en Content para el portal Shadow DOM. La sección Alert Dialog de style-nova.css se copia literalmente de registry/styles/style-nova.css.

La presentación se monta después de cargar su CSS para que Cancelar reciba el foco inicial. Mantiene los callbacks nativos askConfirmGo/askCancelGo, con guardas de instancia y confirmación, sin ejecutar el borrado al abrir. La acción se cierra una sola vez; teclado, Escape y foco siguen Base UI. Se desactiva únicamente para esta confirmación la trampa nativa de teclado, para no competir con Base UI. El modal nativo permanece como recuperación si el componente o su hoja de estilo fallan. Cerrar o reemplazar un modal desmonta el componente y restaura la presentación nativa; no cambia formularios ajenos.


## Editor de facturas y presupuestos

`document-form.tsx` adapta la tarjeta, la barra y las secciones de `@reui/form-3` a los datos y operaciones de Moderno.app. La sección original se recupera con la licencia existente y permanece en `licensed/`, fuera de Git. Para recompilar desde este directorio, ejecuta `npm ci`, `npm run install:document-form` y `npm run build`. En Codex Cloud, el instalador de Node usa `NODE_USE_ENV_PROXY=1` cuando el entorno exige pasar por el proxy.

El tablero de tareas del proyecto compila `@reui/kanban-board-6` en Base Nova. Ejecuta `npm run install:project-task-board` con la licencia del entorno antes de compilar. El instalador verifica la fuente original y conecta el tablero a los estados y las acciones de tareas de Moderno.app. Los archivos con licencia permanecen en `licensed/`.

El detalle de tareas compila los controles y la composición original de `@reui/sheet-9` en Base Nova. Ejecuta `npm run install:project-task-detail` con la licencia del entorno antes de recompilar. El marcador del plano usa el SVG `check-square-offset-light.svg` de `@phosphor-icons/core@2.1.1`, con su licencia MIT en `app/brand/planos/`.

La vista previa y la salida A4 comparten `app/document-pdf.js`. El diseño elegido en la sesión es una preferencia de presentación y queda fuera del registro financiero y de la revisión de Compras. Las pruebas de navegador usan documentos ficticios y bloquean las escrituras de red.

En Presupuestos, `document-line-sheet.tsx`, `quote-product-picker.tsx` y `parts-export-sheet.tsx` reutilizan el adaptador Base Nova de Sheet 8. El selector aplica las filas con miniatura y datos en columnas de Table 11. Los colaboradores se presentan con Item 2. El editor utiliza Date Selector 2 para las fechas civiles y conserva el almacenamiento ISO. `scripts/budget-panels-browser.test.py` comprueba la copia de las partidas, la base imponible y la salida de cada PDF. Para revertir la presentación, revierte el cambio de interfaz. Los presupuestos guardados conservan sus propios importes y fechas porque los registros usan el mismo formato de almacenamiento.

## Pestañas de proyectos · App Shell 31

`install:project-tabs` recupera **Folder Tab Workspace** en la variante Base Nova con la licencia existente. El instalador comprueba la identidad de las dos fuentes y extrae las curvas SVG, los tonos, la tipografía y los estados de `workspace-panel.tsx` en `licensed/`. La compilación integra esas piezas en el producto. [Bloque oficial](https://reui.io/blocks/application/app-shell/app-shell-31)

`project-windows.tsx` emplea Tabs originales y extiende el carril del bloque para el número variable de proyectos del estudio. Los nombres largos se desplazan dentro del carril. El buscador y el cierre delegan en el controlador actual. Este conserva el apartado, el plano, el encuadre y la protección de los cambios pendientes. En móvil estrecho, el buscador ocupa temporalmente el espacio del carril. «Ver todos los proyectos» está en el menú lateral.

La pestaña activa usa la superficie elevada `--shell-sheet`. Las inactivas comparten el tinte neutro original de App Shell 31 en ambos temas, independientemente de su posición. La geometría SVG del bloque se aplica tanto a la superficie elevada como a las pestañas de fondo.

`scripts/project-studio-browser.test.py` comprueba la geometría, los controles y la conservación del contexto con datos ficticios. La reversión consiste en revertir el cambio de interfaz y publicar la revisión anterior.

## Índice de Proyectos · Fase 1

`projects-overview.tsx` comparte búsqueda, filtros, orden y paginación entre Compacta, Visual y Lista. Compacta combina Card e Item de Base Nova con el icono y la tipografía recuperados con licencia de [Application Card 21](https://reui.io/blocks/application/card/card-21). Visual adapta la imagen interior y la composición de [Card 7](https://reui.io/components/card/c-card-7). Lista utiliza Data Grid y su paginación. Los controles se basan en [Toggle Group 8](https://reui.io/components/toggle-group/c-toggle-group-8) y [Button Group 16](https://reui.io/components/button-group/c-button-group-16), con Badge, Tooltip y Dropdown Menu.

`app/projects-overview.js` usa las filas del espacio autorizado, la portada elegida en el proyecto y sus acciones existentes. La vista inicial es Compacta y la paginación muestra 30 proyectos cada vez. La barra Folder Tab Workspace sigue perteneciendo al espacio de trabajo. Los estilos añadidos a `vendor/reui/style-nova.css` son secciones originales de Nova.

Las pruebas de navegador del índice usan registros ficticios y comprueban las tres vistas, imágenes, filtros, orden, permisos y navegación. Para revertir la fase se revierte su PR y se publica la revisión anterior.

Compras usa `@reui/wishlist-5`, `@reui/wishlist-1`, `@reui/product-grid-3` y `@reui/c-accordion-6` en Base Nova. Ejecuta `npm run install:project-shopping` con la licencia del entorno antes de compilar. El instalador comprueba el código original e incorpora las composiciones de grupos, filas y cuadrícula. Los archivos con licencia se mantienen en `licensed/`.

El Diario usa la composición original de [Timeline 4 en Base Nova](https://reui.io/blocks/application/timeline/timeline-4). `npm run install:project-diary` verifica los tres archivos del bloque y adapta el código de la cronología, los avatares, el menú y los adjuntos a visitas reales. Las tareas abren Sheet 9 y guardan una referencia a la foto de la visita mediante `files[].src`. Las fotos antiguas sin identificador se vinculan por su posición en la visita, cuyo formulario añade las nuevas fotos al final.

Notas combina Sidebar 3, Rich Text Editor 1 y Whiteboard 1 en Base Nova. Ejecuta `npm run install:project-notes` con la licencia ReUI del entorno y `npm run build:project-notes` desde este directorio. El instalador comprueba los archivos de los tres bloques y usa los motores locales Tiptap 3.35.1 y Excalidraw 0.18.1 con licencia MIT. El lienzo carga sus fuentes desde la aplicación.

`app/project-notes.js` usa la copia local y la sincronización del proyecto vigentes. Los cuadernos se serializan en `project.note` con el prefijo `moderno-notas/1`; `project.notes` sigue siendo el texto histórico. Las imágenes se guardan mediante el Storage privado existente. La reversión de la interfaz conserva ambos campos y las imágenes de las notas.

Obra compila la composición principal de `@reui/gantt-1` (Project Timeline, Base Nova) en su módulo de carga diferida. Ejecuta `npm run install:project-work-gantt` con la licencia del entorno antes de compilar. El instalador comprueba el recurso completo y conecta su cronograma con los capítulos y trabajos de Moderno.app.

### Explorador de Documentos del proyecto

`project-drive/install.mjs` obtiene Solution Files 1 (Base Nova) y el hook oficial de subida mediante el registro. Las huellas de los recursos originales están en `project-drive/sources.json` y `project-drive/hook-source.json`. Ejecuta `node --use-env-proxy ui/team-profile/project-drive/install.mjs` en Cloud con la licencia ReUI del entorno y `node ui/team-profile/project-drive/build.mjs` para regenerar los recursos públicos.

El explorador deriva sus archivos de los registros autorizados de cada herramienta. Las carpetas propias usan el campo `folder` existente del proyecto y las asignaciones al archivo usan su campo `folder`. La reversión del código conserva referencias, carpetas y archivos.

### Resumen de Finanzas de Oficina

El módulo `finance-summary/` usa Dashboard 7 en Base Nova para la cabecera y los indicadores. Los gráficos parten de `@reui/c-chart-2`, `@reui/c-chart-19`, `@reui/c-chart-13` y `@reui/c-chart-12`. [Dashboard 7](https://reui.io/blocks/application/dashboard/dashboard-7)

Desde la raíz del repositorio, instala las dependencias con `npm ci --prefix ui/team-profile` y `npm ci --prefix ui/team-profile/finance-summary`. Recupera la fuente del bloque con `node --use-env-proxy ui/team-profile/install-finance-dashboard.mjs` y la licencia ReUI del entorno. El código con licencia se conserva en `ui/team-profile/licensed/`. Genera los archivos públicos con `npm run build --prefix ui/team-profile/finance-summary`.

El módulo consume las cifras de `vInformes()` y mantiene sus filtros y permisos. Las pruebas de navegador cubren los importes, el periodo y la navegación del resumen con datos ficticios. El despliegue puede revertirse publicando la revisión anterior.

### Perfil, Facturación y Ajustes

`node --use-env-proxy ui/team-profile/install-account-settings.mjs` materializa las composiciones de `@reui/profile-3`, `@reui/profile-8` y `@reui/settings-3` de Base Nova en la carpeta privada `licensed/`. El instalador comprueba las huellas SHA-256 de los archivos originales. `account-settings.tsx` usa las filas, tarjetas y controles oficiales sobre el perfil y las preferencias existentes de Moderno.app. Los guardados normales mantienen el botón sin mensajes de estado. Ante un fallo, Alert 4 permite reintentar con los cambios todavía visibles.

`node --use-env-proxy ui/team-profile/install-account-team-settings.mjs` añade la estructura y los paneles Workspace y Team de `@reui/profile-1`. `node --use-env-proxy ui/team-profile/install-tax-settings.mjs` prepara la fila fiscal original `@reui/c-field-7`. Preferencias integra el patrón de notificaciones `@reui/c-field-10`. Las seis secciones de Ajustes comparten la estructura de `settings-workspace.tsx` y admiten enlaces `/es/ajustes/<sección>` con los mismos permisos que la navegación lateral.

Facturación muestra la suscripción del estudio y un estado vacío de facturas. El repositorio carece de una API de suscripciones y facturas de cliente operativa. La pantalla deja las compras, ventas y gastos del estudio en Finanzas y solo ofrece navegación hacia Perfil. Los enlaces Perfil, Facturación y Ajustes se abren desde el menú de usuario. Facturación conserva el permiso de administrador.

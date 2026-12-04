# Vista proyecto en Moderno Prueba

En **Pruebas** aparecen las pestañas de Casa Lirio y Estudio Álamo. Son dos de los seis proyectos ficticios disponibles en **Abrir otro proyecto**. La cabecera reúne las pestañas, los controles de planta, documento y revisión y el estado de guardado. El lienzo ocupa el resto de la pantalla con el menú principal plegado. La barra inferior reproduce las 16 posiciones de projectTabsHtml y agrupa las herramientas del lienzo en una cápsula independiente.

## Acceso de pruebas

~~~bash
npm ci --prefix ui/team-profile
node ui/team-profile/project-view/build.mjs
SUPABASE_URL=https://chsilowzrtumbcofspwv.supabase.co PORT=3000 node scripts/dev-server.mjs --preview --vista-proyecto
~~~

La ruta integrada es **/es/pruebas**. Abre la URL de HTTP Preview del puerto 3000 con esa ruta. **/es/vista-proyecto** abre el lienzo aislado para comprobaciones sin la navegación general. El servidor aplica una configuración sin autenticación remota a la carcasa ficticia y a la vista de apartados nativos.

La demo también se sirve desde **app.moderno.app → Pruebas**, con el mismo acceso que tenía esa entrada. El despliegue genera la vista nativa a partir del HTML actual, con conexiones de datos desactivadas y almacenamiento temporal aislado. Solo el lienzo guarda las modificaciones ficticias en su espacio local del navegador.

## Recorridos

- **Proyectos abiertos** permite buscar por código o nombre y cambiar entre los proyectos ficticios. Usa las flechas y Enter para cambiar desde el teclado y Supr para cerrar la pestaña enfocada. Cerrar una pestaña conserva los datos y permite recuperar el contexto si se vuelve a abrir en la misma sesión.
- Cada pestaña conserva el encuadre, los paneles, la selección y los filtros. La lista completa permanece abierta al cambiar de proyecto. Si hay una edición nativa abierta, guárdala o ciérrala antes de cambiar. IndexedDB conserva las compras, los planos y sus capas por proyecto al recargar.
- **Compras** abre las filas compactas junto al plano. Seleccionar una fila marca sus referencias y **Ver en plano** centra una de ellas. **Abrir lista completa** usa vProject, vRoom y los manejadores originales de Moderno para navegar por las listas, editar productos y calcular sus importes. La edición y la ficha visual utilizan los mismos identificadores de partida. **Volver al plano** recupera el encuadre y la selección.
- Una compra puede tener varias referencias en la misma página o en planos distintos. Mover y quitar actúan sobre la referencia seleccionada. La opción **Sin plano** permite utilizar las listas con el lienzo vacío.
- **Planos** permite cargar un PDF o DXF y conservar el archivo original. **Definir área de trabajo** usa dos esquinas del PDF. **Ver documento completo** recupera la página íntegra. Las referencias utilizan coordenadas normalizadas del documento original.
- **Capas** separa los controles de selección, visibilidad y bloqueo. Bloquear el plano base evita arrastrarlo en selección. **Desplazar** mueve explícitamente el encuadre. Las capas nativas DXF aparecen en su propio grupo y el dibujo conserva su extensión cuando se oculta una.
- **Tareas** utiliza las fases y el tablero del proyecto original. **Diario** muestra las visitas y observaciones ancladas y permite abrir el diario completo. Los demás accesos disponibles conservan los renderizadores actuales, entre ellos Obra, Calendario, Presentaciones, Utilidades, Finanzas, Portal Cliente, Documentos y Ajustes. AI Asistente abre la interfaz existente del Secretario en la sesión ficticia.
- El indicador de la cabecera confirma el guardado cuando IndexedDB termina la escritura. **Restablecer prueba** restaura el ejemplo dentro del navegador.

## Componentes

| Recurso | Adaptación |
| --- | --- |
| c-tabs-5 y c-scroll-area-2 | Tabs con icono y cierre independiente, con desbordamiento horizontal en su propia fila. |
| Button, Tooltip y Combobox | Acciones de pestaña, nombre completo y búsqueda de proyectos ficticios. |
| Select y Dropdown Menu | Controles de plano y revisiones disponibles, más acciones secundarias y navegación por páginas en móvil. |
| whiteboard-1, Button Group y Toggle Group | Controles y cápsulas del lienzo. |
| ReUI Resizable y Tree | Panel ajustable superpuesto al lienzo y árbol de capas con acciones independientes. |
| ReUI Item | Filas compactas de compras con ubicación, cantidad y estado. |
| form-7 y sheet-9 | Ficha de propiedades y presentación móvil. |
| timeline-4 | Cronología de visitas y observaciones. |
| data-grid-editing-2 | Referencia para la edición. La lista completa utiliza los renderizadores y cálculos actuales de Moderno. |
| Select, Combobox y File Upload | Selección de plantas y documentos, carga de planos y fotos. |
| Visores, compras y proyecto de Moderno | PDF, DXF ASCII 2D, listas completas, cálculos, edición y apartados nativos del proyecto. |

## Límites y comprobación

El guardado es local al navegador. El visor admite PDF hasta 100 páginas y DXF ASCII 2D con las entidades del visor actual. Los planos admiten hasta 50 MB. DWG, DXF binario y edición CAD quedan pendientes. Estudio de Diseño y Mediciones conservan su estado de no disponibilidad. La sesión ficticia limita las funciones de nube y servicios externos, incluido el modelo del Secretario.

Con el servidor activo, **python scripts/vista-proyecto-browser.py** comprueba el lienzo, las pestañas y su contexto, la lista completa, el guardado, las capas, los archivos y sus referencias en Chromium. **node --test scripts/*.test.mjs** comprueba los contratos del servidor y las regresiones de la aplicación. La reversión consiste en volver a servir la revisión anterior y recargar la ruta de pruebas.

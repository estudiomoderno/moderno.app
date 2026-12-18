# Marcos del espacio de trabajo y Agenda

El shell de Moderno compone el marco exterior con `Frame` y `FramePanel` de Base Nova. El marco contiene la cabecera y el nodo principal existente. Su margen exterior usa el mismo espaciado que el lateral flotante de ReUI. El desplazamiento general sigue a cargo de `.main`. La tabla de Agenda y los visores que necesitan desplazamiento propio lo gestionan dentro de su área de trabajo. [Basic Frame](https://reui.io/components/frame/c-frame-1)

El contenido del shell usa el mismo margen interior a izquierda y derecha. Seguimiento, Diario de obra, Documentos y Cuadernos de proyecto llegan al borde inferior del marco. Sus zonas desplazables reservan el espacio de la barra de herramientas flotante para que la última acción siga accesible. Las pestañas de proyectos tienen desplazamiento horizontal propio entre Inicio y Nuevo proyecto.

Los desplegables de acciones comparten el ancho intrínseco de sus opciones con icono y respetan el espacio disponible. Los menús alineados al extremo derecho crecen hacia la izquierda. [Dropdown Menu with Icons](https://reui.io/components/dropdown-menu/c-dropdown-menu-3)

Agenda obtiene la disposición de cabecera y tabla de Lead Scoring Contacts y la carga continua de Data Grid Remote Infinite Scroll. Los filtros y la ordenación operan sobre la colección de contactos del estudio y el virtualizador incorpora el siguiente tramo al acercarse al final de las filas visibles. La tabla usa desplazamiento horizontal interno. [Lead Scoring Contacts](https://reui.io/blocks/data-grid/base/data-grid-base-2) · [Data Grid Remote Infinite Scroll](https://reui.io/components/data-grid/c-data-grid-28)

Para regenerar la composición de Agenda desde el registro oficial Base Nova, ejecuta `npm --prefix ui/team-profile run install:agenda-grid` con la licencia ReUI Pro del Taller. A continuación ejecuta `npm --prefix ui/team-profile run build`.

## Comprobaciones

- Agenda con cero, pocos y más de 150 contactos ficticios. Recorrido de todos los tramos, columna de acciones y última fila en escritorio y en una emulación de iPad.
- Navegación entre las nueve herramientas de Proyectos, incluidas Planos y el detalle de tareas. El borde pertenece al espacio de trabajo y el visor PDF conserva la superficie del lienzo.
- Oficina con Agenda, Resumen, Ventas, Gastos, Presupuestos, Previsión, Documentos, Biblioteca y Servicios. También Tareas, Calendario, Mail, Integraciones y las seis pestañas de Ajustes, incluidos paneles de detalle.
- Medición de altura, radio, grosor del borde y márgenes en Chromium con el lateral expandido y plegado, en modo claro y oscuro. Los ensayos con datos ficticios se ejecutan en el servidor aislado del Taller. La revisión de iPad usa emulación de Chromium.

La reversión consiste en revertir el PR web y volver a desplegar los recursos. La entrega solo cambia recursos de la aplicación y sus pruebas.

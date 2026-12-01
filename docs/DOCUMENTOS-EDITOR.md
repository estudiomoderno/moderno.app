# Documentos en el Taller de Moderno.app

La ruta `/es/documentos` aparece en Oficina, entre Finanzas y Productos. Utiliza el acceso de administrador que ya tenía el generador documental. La biblioteca local abre también los documentos y plantillas del generador y los archivos autorizados de los proyectos, usando sus referencias existentes. Desde Documentos de un proyecto se abre la misma biblioteca filtrada.

## Edición y archivos

Un editor Tiptap reúne las barras y el formato de ReUI Pro, la tabla editable y el índice del bloque de páginas, y el motor de sugerencias del bloque de revisión. Las sugerencias de texto pueden aceptarse o rechazarse individualmente. El bloque de archivos aporta la presentación de carpetas y tarjetas. Los seis bloques se verificaron en ReUI MCP y en el registro con licencia. Los bloques de colaboración y asistente quedan como referencias para esas fases. El editor funciona sin una sala de demostración ni un servicio de IA.

El área de edición distribuye el contenido en columnas que corresponden a páginas A4. Las páginas se recorren de lado a lado en el área de trabajo, con controles de página, zoom y ajuste al ancho. La paginación de impresión la calcula PDFMake, con los márgenes, orientación, saltos, encabezado, pie y numeración configurados en el documento. La tipografía y los motores de composición pueden mover una línea entre páginas respecto a la vista de edición. El visor PDF existente trabaja sobre un solo archivo para previsualizar, descargar, imprimir y compartir. La opción de compartir usa el sistema nativo del dispositivo cuando admite PDF.

Los modelos jurídicos llevan el aviso «Borrador pendiente de revisión profesional». Los campos inteligentes toman los datos disponibles del estudio, la agenda y el proyecto seleccionados. Los marcadores de información ausente siguen visibles para completarlos.

### Compatibilidad DOCX

- **Importación con Mammoth.** Convierte títulos, párrafos, listas, formatos básicos, tablas, enlaces web e imágenes PNG/JPEG. La vista de importación explica qué se ha convertido y avisa sobre encabezados, pies, estilos avanzados, referencias, paginación, comentarios y control de cambios. El archivo original y los avisos se conservan con el documento.
- **Exportación con docx.** Genera un DOCX con texto editable, formato, tablas, imágenes, encabezado, pie, orientación, márgenes y numeración. Las sugerencias de texto de Moderno.app se exportan como revisiones de Word. Word puede recalcular los saltos automáticos según las fuentes disponibles. Para distribuir la composición final de páginas se utiliza el PDF.
- **PDF con PDFMake.** Generación local con texto seleccionable. Los tamaños de hoja, tablas y paginación se comprueban con el lector PDF.js existente.

## Guardado y permisos

Esta entrega de pruebas guarda los documentos ricos y sus versiones en IndexedDB, por identidad de usuario y estudio. El estado de guardado identifica el navegador como destino. La operación de guardar comprueba la revisión anterior y escribe el documento y su versión en una transacción. Si otra pestaña ha guardado, se conserva la edición actual y se puede guardar una copia. Recuperar una versión registra primero un punto de recuperación del documento actual. Los proyectos, documentos del generador y archivos privados existentes conservan sus permisos y almacenamientos.

El diálogo global de ReUI se usa para salir de una edición con cambios pendientes. El guardado automático espera mientras el diálogo está abierto. Al cerrar sesión o cambiar de estudio, las lecturas, acciones y vistas previas comprueban nuevamente la identidad. Los documentos ricos usan identificadores estables y revisiones que pueden servir de base para una autorización posterior de comentarios, colaboración y propuestas del Secretario. Esa integración necesita verificar el acceso en el servidor a cada documento y revisión antes de leer o aplicar cambios.

## Comprobación y reversión

```sh
npm ci --prefix ui/team-profile
npm run build:documents --prefix ui/team-profile
node --test scripts/*.test.mjs
python scripts/office-documents-browser.test.py
```

La prueba de navegador usa el servidor local oficial, un estudio ficticio y una conexión simulada. Cubre 320, 390, 768 y 1440 px, navegación, campos, plantillas, guardado, revisiones y documentos PDF de 1, 5 y 20 páginas. Comprueba también un PDF apaisado con tabla larga e imagen y una ida y vuelta por DOCX. La rama de pruebas queda separada de producción. Para retirar el candidato se descarta la rama. Las colecciones locales se conservan en su origen de navegador.

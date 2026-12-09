# Cuadernos digitales de proyecto

## Interfaz

Notas utiliza el lienzo Whiteboard 1 de ReUI Pro con Excalidraw 0.18.1, los controles de Base Nova y el editor Tiptap para las páginas de documento existentes. El árbol de cuadernos se puede plegar. Mantiene la búsqueda, los nombres y los colores. Las páginas se pueden mover, ordenar, duplicar y eliminar con confirmación. Los lienzos muestran miniaturas cuando se genera su vista previa tras una edición.

Cada página de dibujo puede usar papel liso, cuadriculado, rayado o punteado en A4 vertical, A4 horizontal o lienzo infinito. Cambiar el papel conserva las coordenadas del contenido editable. El PDF de una hoja A4 utiliza sus dimensiones físicas y recorta la zona de impresión de esa hoja. Los colores recientes se mantienen durante la edición de la página.

Los útiles de lápiz, bolígrafo y resaltador aplican configuraciones del trazo nativo. El lazo selecciona los elementos cuyo centro cae dentro del contorno. El modo de lápiz utiliza la presión que entrega el navegador y mantiene los gestos de desplazamiento y zoom con los dedos. Al escribir con el lápiz, los contactos táctiles se ignoran hasta que se levanta la punta. En navegadores sin API de pantalla completa, el lienzo se expande para ocupar la ventana.

## Documentos y guardado

Las fotos se pueden capturar, seleccionar o recuperar de Documentos del proyecto. Los PDF se importan página a página como fondos bloqueados. La imagen del fondo se genera localmente a partir del PDF original cuando se abre el lienzo. Los archivos que se añaden desde Notas usan el almacenamiento existente y se proyectan al explorador documental por referencia al original. Una foto reutilizada de Documentos mantiene su referencia. Duplicar una página reutiliza sus archivos. Eliminar una página o cuaderno elimina su relación y mantiene el archivo físico.

El guardado espera a que termine el trazo y utiliza la copia local comprobada y la sincronización de proyecto existente. Un borrador interrumpido en la misma pestaña se recupera si coincide la versión base. Si la versión remota ha cambiado, la interfaz permite descargar el borrador conservando la versión remota. Las notas históricas en `project.notes` se conservan como texto, con guardado automático. Los cuadernos siguen en el formato original `moderno-notas/1`, con campos opcionales para papel, miniaturas y referencias documentales.

Las exportaciones generan imágenes PNG y PDF localmente. El PDF de cuaderno reúne las páginas de dibujo y documento. Las imágenes de exportación son vistas renderizadas. El archivo `.excalidraw` conserva una copia editable de la página de dibujo.

## Verificación y límites

La prueba `scripts/project-notes-browser.test.py` utiliza el servidor oficial con el identificador de Moderno Prueba, registros ficticios y tráfico externo bloqueado. Cubre dibujo con ratón, eventos de lápiz con presión emulada, gestos táctiles emulados, orientación, fondo PDF, exportación, gestión de páginas y persistencia. El ensayo emulado permite verificar el flujo de eventos del navegador. La latencia, sensibilidad y rechazo de palma con hardware real requieren un iPad con Apple Pencil, Safari de iPadOS y tablets Android con lápiz físico.

En Moderno Prueba se comprobó el guardado versionado de un cuaderno ficticio, la conservación de la nota histórica y el aislamiento frente a otro estudio. Un colaborador autorizado pudo leer el cuaderno y el servidor mantuvo su restricción de escritura. La transacción se revirtió. El ensayo de navegador valida las referencias documentales. Moderno Prueba carece del firmador de archivos usado en producción y esa comprobación usa el transporte aislado.

El proyecto no requiere servicios externos ni migraciones. Para revertir esta entrega basta con restaurar el código y los artefactos de Notas. Los datos se mantienen en los campos preexistentes y los archivos originales conservan sus identificadores.

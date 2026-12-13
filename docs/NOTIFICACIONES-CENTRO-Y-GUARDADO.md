# Centro de notificaciones y guardado

La campana global usa Notifications Dropdown 17 de ReUI con datos de cada sesión. El contador y las acciones se conservan al navegar. Las incidencias usan el mismo registro que su tarea. Cada aviso de cobro representa un único asiento aunque esté vencido. El centro también recoge los pagos vencidos con una fecha registrada, los retrasos de obra, las citas del día y la actividad de colaboradores visible para esa sesión.

La aplicación calcula los avisos desde los registros existentes. Los datos financieros se ofrecen al administrador y los proyectos se filtran por permisos y espacio activo. La campana muestra solo los avisos nuevos. Supabase guarda los recibos de lectura por usuario y estudio. El recibo contiene una huella y la fecha de lectura. El navegador conserva una caché local y sincroniza los recibos al abrir la campana, al recuperar el foco y periódicamente. Marcar todos captura el conjunto completo de pendientes al pulsar y lo registra de forma atómica. Un aviso recibido después permanece pendiente. Si el servidor no confirma la lectura, se recupera el estado pendiente y «Reintentar» vuelve a enviar el mismo conjunto. Las fuentes recientes de actividad se muestran durante 60 días.

El guardado normal y la recuperación de conexión conservan los cambios en segundo plano. Alert 4 muestra los fallos junto al contenido afectado con «No se han podido guardar los cambios» y «Reintentar». Los conflictos de edición mantienen las acciones para resolver cambios o conservar copias. Gestoría conserva su acción para actualizar la consulta. Sonner 19 se utiliza para las confirmaciones de acciones distintas del autoguardado.

## Procedencia ReUI

Los ejemplos usan el registro oficial Base Nova. La aplicación conserva su disposición, espaciados, tamaños, variantes e iconografía de Lucide. Los datos en español sustituyen los de demostración. La opción de reintento amplía el ejemplo de alerta. Sonner 2.0.7 ya estaba instalado en el proyecto.

| Recurso | SHA-256 del JSON de registro |
| --- | --- |
| `c-dropdown-menu-17` | `9fc208690fbf84726784d7970fda9be1d63c31cbf481f4c116be3e11157a8052` |
| `c-alert-4` | `3c1348170fbe83d14b187167976dcc99ebdc940a7a6bccd340d706a2d32b34cf` |
| `c-sonner-19` | `2beee12b0941830001ced1ac06b47be84e0f97531b1a85eb8570cf006e9c89a8` |

## Verificación y reversión

La campana sincronizada requiere la migración `avisos_recibos_por_usuario`. El RPC es de invocador y la tabla aplica RLS por identidad y estudio. La suite `scripts/build-notification-receipts-checks.mjs` comprueba en PostgreSQL un lote de 300 avisos, lectura repetida, avisos posteriores, reversión atómica y aislamiento. En Moderno Prueba se comprobó también el RPC con un lote ficticio de 151 avisos y la separación por usuario y estudio. La transacción de prueba se revirtió. Para revertir la interfaz basta restaurar los archivos de aplicación. Los recibos pueden conservarse para mantener el estado de lectura.

Las pruebas de Chromium comprueban los avisos pendientes, la recarga, el segundo dispositivo, la privacidad entre roles, el guardado silencioso, el error persistente, el reintento, los temas y las posiciones. El navegador usa el servidor oficial aislado con registros ficticios y un transporte local para la campana. El guardado de datos de trabajo conserva el sistema existente.

Pruebas reproducibles con `node --test scripts/notification-center.test.mjs scripts/daily-work.test.mjs scripts/gestoria.test.mjs scripts/local-copy-recovery.test.mjs` y `python scripts/notification-center-browser.test.py`.

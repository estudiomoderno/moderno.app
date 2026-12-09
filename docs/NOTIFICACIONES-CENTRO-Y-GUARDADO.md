# Centro de notificaciones y guardado

La campana global usa Notifications Dropdown 17 de ReUI con datos de cada sesión. El contador y las acciones se conservan al navegar. Las incidencias usan el mismo registro que su tarea. Cada aviso de cobro representa un único asiento aunque esté vencido. El centro también recoge los pagos vencidos con una fecha registrada, los retrasos de obra, las citas del día y la actividad de colaboradores visible para esa sesión.

La aplicación calcula los avisos desde los registros existentes. Los datos financieros están disponibles para el administrador y los proyectos se filtran con los permisos vigentes. La lectura y la ocultación del historial se guardan por estudio y usuario en el navegador. Cuando se resuelve una situación, el aviso pasa a leído y muestra su estado en el historial mientras el registro de origen siga disponible. El estado de lectura queda en ese navegador. Las fuentes recientes de actividad se muestran durante 60 días.

El guardado confirmado deja libre el espacio de trabajo. Mientras se guardan los cambios aparece Spinner 9 en la interfaz. Alert 4 muestra fallos reales, conserva el aviso hasta la confirmación y mantiene accesibles el reintento y las copias. Gestoría conserva su propia lectura y su acción para actualizar la consulta. Las confirmaciones de acciones usan Sonner 19 arriba a la derecha. Los avisos de inicio se ofrecen en la campana y los fallos de acceso al portal se muestran en el formulario de acceso.

## Procedencia ReUI

Los cuatro ejemplos usan el registro oficial Base Nova. La aplicación conserva su disposición, espaciados, tamaños, variantes e iconografía de Lucide. Los datos en español sustituyen los de demostración. La opción de reintento amplía el ejemplo de alerta. Sonner 2.0.7 ya estaba instalado en el proyecto.

| Recurso | SHA-256 del JSON de registro |
| --- | --- |
| `c-dropdown-menu-17` | `9fc208690fbf84726784d7970fda9be1d63c31cbf481f4c116be3e11157a8052` |
| `c-spinner-9` | `dae26ba5570eabf92ebb356e0ddb754949d96a4594c88b8e30621fd1bcd2fbd9` |
| `c-alert-4` | `3c1348170fbe83d14b187167976dcc99ebdc940a7a6bccd340d706a2d32b34cf` |
| `c-sonner-19` | `2beee12b0941830001ced1ac06b47be84e0f97531b1a85eb8570cf006e9c89a8` |

## Verificación y reversión

Las pruebas comprueban los importes pendientes, la actividad y el historial, el saldo resuelto, la ausencia de duplicados al recargar, la privacidad entre roles, el guardado silencioso, el error persistente, el reintento, los temas y las posiciones en Chromium con registros ficticios. El navegador utiliza el servidor oficial aislado y bloquea el tráfico externo. El guardado queda a cargo del sistema existente. El despliegue no requiere esquemas, permisos ni bloque nuevo en Supabase. Revertir el cambio de código restaura la interfaz anterior y deja los registros de negocio intactos.

Pruebas reproducibles con `node --test scripts/notification-center.test.mjs scripts/daily-work.test.mjs scripts/gestoria.test.mjs scripts/local-copy-recovery.test.mjs` y `python scripts/notification-center-browser.test.py`.

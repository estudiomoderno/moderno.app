# Finanzas de proyecto y registro de movimientos

El resumen adapta Dashboard 8 al ancho de trabajo. Separa contrato y previsiones, facturación con y sin impuestos, gastos, saldos y resultado. Para un periodo seleccionado, los ingresos y gastos se agrupan por fecha del asiento y el efectivo por fecha del movimiento si quedó desglosado.

## Registros y permisos

- Las dos entradas, Finanzas del proyecto y Contabilidad, utilizan el mismo Sheet 8 de ReUI Pro y el mismo asiento. Los cobros permanecen en `cobros` y los pagos se guardan en `pagos`. Cada registro conserva identidad, fecha del movimiento, alta, autor, forma de pago y observaciones. Una corrección conserva el movimiento anulado con autor, fecha y motivo.
- Se validan importes en céntimos contra el saldo exigible y el estado del documento. Los gastos con retención siguen el redondeo del asiento. Un identificador por envío y la combinación versionada evitan aplicar envíos repetidos o sumar cambios concurrentes sobre el mismo saldo. El registro no envía instrucciones al banco.
- Los justificantes se referencian en Documentos desde el bloque `facturas` y se sirven mediante la autorización de archivos existente. La subida reutiliza `archivos`, con un nombre determinista por movimiento y contenido. Si se cancela antes de confirmar, todavía no hay una subida.
- El Plan de pagos usa Data Grid, Dialog 3, Alert Dialog 5 y Calendar de ReUI. El reparto conserva los hitos ya facturados. Quitar un hito vinculado mantiene su factura y sus cobros y conserva la asociación documental en el proyecto cuando dependía del identificador del hito.
- Finanzas verifica la sesión, la marca activa y los registros visibles del proyecto al abrir, guardar y descargar. Los permisos de base de datos y Storage permanecen en sus reglas vigentes. No requiere migraciones ni servicios nuevos.

## Verificación y reversión

- `node --test scripts/project-finance.test.mjs scripts/invoice-collections.test.mjs scripts/finance-redesign.test.mjs` cubre retenciones, saldos, importes excesivos, repeticiones, anulación, conflicto de edición, reparto, históricos y cálculo de indicadores.
- `python scripts/project-finance-chat-browser.test.py` usa Chromium y registros ficticios. Permite solicitar capturas indicando `MODERNO_FINANCE_SCREENSHOTS`. Los justificantes se comprueban con un transporte de prueba aislado.
- En Moderno Prueba se comprobó el RPC versionado de contabilidad con una transacción revertida para cobro y pago parciales y completos, cierres y permisos, conflicto de versión e idempotencia. Ese entorno carece de las funciones y políticas de Storage privado de producción. La transferencia de binarios se prueba con el transporte aislado y las políticas vigentes se comprobaron por metadatos de solo lectura.
- La reversión del código conserva los asientos, las facturas, sus archivos y los nuevos datos de auditoría. Una versión anterior seguirá leyendo los campos anteriores de la factura, aunque no presentará el detalle de pagos parcial hasta actualizarse de nuevo.

Recursos [Dashboard 8 de ReUI Pro](https://reui.io/blocks/application/dashboard/dashboard-8) · [Sheet 8 de ReUI Pro](https://reui.io/blocks/application/sheet/sheet-8) · [Dialog 3 de ReUI](https://reui.io/components/dialog/c-dialog-3) · [Alert Dialog 5 de ReUI](https://reui.io/components/alert-dialog/c-alert-dialog-5)

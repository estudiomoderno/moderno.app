# Editor de líneas de facturas y presupuestos

Oficina → Finanzas → Ventas reutiliza ReUI Pro Sheet 8 (`@reui/sheet-8`), el panel integrado en `ui/team-profile/document-line-sheet.tsx` que ya abría Presupuestos. `addManualDocumentLine()` y `lineEditModal()` abren el mismo editor. La edición se aplica al borrador activo al confirmar y usa el permiso del tipo de documento. Guardar el documento sigue siendo una acción independiente. [ReUI Pro Sheet 8](https://reui.io/blocks/application/sheet/sheet-8)

## Matriz de comprobación

Se usaron una factura y un presupuesto ficticios en el servidor aislado del Taller, con el proyecto Moderno Prueba configurado y las llamadas externas bloqueadas. Chromium se ejecutó en escritorio claro de 1440 × 900 y en iPad emulado en oscuro de 820 × 1180.

| Ruta desde el botón visible | Comparación con v2.0.99 | Resultado |
| --- | --- | --- |
| Ventas → Editar factura FC-0042 → Añadir línea | El formulario central añadía una fila provisional. | Abre Sheet 8 a la derecha. Cancelar con el botón, la X o Escape conserva el borrador. Confirmar una línea de 2,5 × 64 € añade 160,00 € al subtotal. |
| Ventas → Editar factura FC-0042 → concepto o lápiz | Ambos accesos conducían al formulario central. | Abre el mismo Sheet 8. La edición cambia únicamente la línea elegida. Guardar, reabrir y recargar conserva el cambio, la referencia y un solo movimiento contable. |
| Presupuestos → Editar el presupuesto PS-0020 → Añadir línea | Ya abría Sheet 8. | Conserva el panel derecho y el importe. Cancelar deja el borrador intacto. |
| Presupuestos → Editar el presupuesto PS-0020 → concepto o lápiz | Ya abría Sheet 8. | Se actualiza una sola línea. Al guardar y reabrir se recupera el mismo presupuesto con los datos editados. |

El total de ambos documentos ficticios pasó de 121,00 € a 383,57 € después de alta y edición, con el IVA al 21 %. La vista previa y el PDF descargado conservan el importe sin incluir proveedor ni coste interno. Guardar en Biblioteca dejó la copia de producto y conservó el número de líneas de la factura. Las pruebas unitarias cubren permisos por tipo, roles de lectura, concurrencia de borrador y la elección de alcance de precio del catálogo.

## Criterio para la auditoría

Registrar una comprobación por módulo de origen, tipo de documento y acción visible. Compartir un controlador o un nombre de botón no acredita el recorrido. La matriz cubre los accesos del listado de Ventas y Presupuestos. La conversión desde un presupuesto, la emisión desde un hito y el editor abierto desde un borrador recuperado quedan fuera de esta matriz de entradas a líneas.

El entorno Cloud bloqueó Auth de Moderno Prueba. El resultado de persistencia procede de la copia local del navegador y los PDF de documentos ficticios, con datos de sesión controlados. La reversión se realiza mediante un revert del cambio de aplicación.

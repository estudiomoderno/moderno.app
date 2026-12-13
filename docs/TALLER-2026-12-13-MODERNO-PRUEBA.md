# Taller del 13 de diciembre · Moderno Prueba

El candidato v2.0.87 se comprueba con el servidor oficial y datos ficticios. El despliegue web de producción sigue asociado a `main`. El servidor de prueba usa el proyecto Supabase de Moderno Prueba y su espacio separado de almacenamiento local.

| Cambio | Acceso y comprobación |
|---|---|
| Guardado | En Notas, recorrer edición, navegación y recuperación. El guardado habitual queda silencioso. Ante un fallo, Alert 4 conserva el contenido y ofrece reintentar. |
| Avisos | Abrir la campana desde la cabecera. La lista muestra pendientes. «Marcar todas» registra los avisos presentes al pulsar y deja pendientes los que llegan después. |
| Rayon | Proyectos → Planos → Recursos → Vincular plano de Rayon. El recurso se guarda como referencia de ese proyecto y abre otra pestaña. Permite editar o desvincular. Las pruebas de acceso al proveedor usaron respuestas ficticias. La incrustación dentro del lienzo queda pendiente de documentación y prueba autorizada. |
| Agenda | Oficina → Agenda. Data Grid 27 con lotes locales y cabecera fija. La prueba recorre cuatro lotes de contactos ficticios con filtros y orden. |
| Previsión | Oficina → Finanzas → Previsión. Cashflow Trend conserva la serie de cobros. Table 2 muestra la relación mensual y el total. El Date Selector permite comprobar un mes con 0,00 €. |
| Biblioteca | Oficina → Productos. Product Grid 2 reutiliza la presentación de productos y abre la ficha existente. La incorporación a Compras conserva los datos y la identidad del artículo de biblioteca. |
| Tareas | Tareas en el menú principal. El tablero conserva sus columnas, acciones y filtros. Se adapta al menú abierto o contraído y desplaza sus columnas dentro del tablero en tablet. |
| Cuenta | Menú de usuario → Perfil, Facturación y Ajustes. Se usan Profile 3, Profile 8 y Settings 3. Facturación muestra las operaciones que admite la cuenta. El entorno de esta prueba carece de una integración de suscripción con Stripe. |

## Persistencia de avisos y reversión

La migración `20261213103643_avisos_recibos_por_usuario.sql` está aplicada en Moderno Prueba. Los recibos contienen una huella por aviso, usuario y estudio. El RPC es de invocador y la tabla restringe la lectura e inserción mediante RLS. El lote se escribe en una transacción. Se comprobó el esquema instalado con 151 avisos y dos usuarios ficticios en una transacción revertida.

Para revertir la presentación, volver al commit anterior en la rama o servidor de pruebas. Los recibos existentes pueden permanecer. El esquema y el RPC se podrían retirar mediante una migración de reversión independiente si se quisiera descartar su uso. Las referencias a Rayon también se pueden retirar individualmente desde Recursos.

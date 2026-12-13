# Stripe Billing — plan de configuración de Moderno.app

**Fecha:** 2026-12-13  
**Estado inicial de preparación:** Arquitectura y catálogo preparados documentalmente. La sección de integración registra el estado posterior de la rama Sandbox.
**Cuenta conectada al momento de la inspección:** Moderno.app, acceso a través de Stripe Connector **solo en modo live**. No usar este acceso para escribir productos, precios, suscripciones, clientes, emails o configuración fiscal.  
**Bloqueo actual:** Vincular un Stripe Sandbox/test independiente al conector; después inspeccionar sandbox y crear allí el catálogo.

## Fuente de verdad comercial

Consultar [PLANES-COMERCIALES-2026-12-13.md](PLANES-COMERCIALES-2026-12-13.md). No inventar precios ni cambiar límites por inferencia. Tabla de configuración propuesta:

| Producto Stripe (test) | Precio mensual en céntimos EUR | Precio anual en céntimos EUR | Modelo | Nota |
|---|---:|---:|---|---|
| Moderno Profesional | 1900 | 19200 | 1 suscripción por estudio, cantidad=1 | 1 usuario incluido |
| Moderno Estudio | 5900 | 58800 | 1 suscripción por estudio, cantidad=1 | 3 usuarios incluidos |
| Moderno Agencia | 14900 | 148800 | 1 suscripción por estudio, cantidad=1 | 10 usuarios incluidos |
| Moderno Marca Blanca | 1900 | Sin aprobar | Add-on mensual | Se añade a plan elegible |
| Moderno Almacenamiento Extra 50 GB | 900 | Sin aprobar | Add-on mensual | Cuota conjunta por estudio |
| Moderno Almacenamiento Plus 200 GB | 2900 | Sin aprobar | Add-on mensual | Cuota conjunta por estudio |
| Moderno IA Extra | Desde 900 | Sin aprobar | Bolsa adicional con unidades a definir | No crear precio definitivo sin definir unidades de créditos |
| Free / Education / Docentes / Campus | 0 | 0 | Derechos internos, sin Checkout ni suscripción pagada | Education: elegibilidad anual verificada |
| Enterprise | A medida | A medida | Oferta/contrato individual | Sin Price fijo |

**Reglas:** Un Product Stripe por plan de pago y por add-on; dos Prices para mensual/anual cuando ambos estén aprobados. Moneda EUR; importes indicados son base sin IVA. No comercializar funciones aún no operativas. No crear una suscripción Stripe gratuita para cada registro Free salvo decisión técnica futura.

## Recorrido comercial

1. **www.moderno.app** presenta precios y lleva a **app.moderno.app**; autenticar usuario con Supabase.
2. El servidor resuelve **estudio**, rol de administrador y producto permitido. Invitados NO contratan por su cuenta.
3. Catálogo y Price IDs solo en servidor. Checkout Sessions **subscription**, Stripe-hosted, cantidad 1 por estudio; idempotencia por intento. Nunca confiar en un Price ID o importe del navegador.
4. Vinculación Customer Stripe ↔ estudio con identificadores de servidor, separados del usuario y de los espacios/marcas internos.
5. Webhooks firmados y duraderos: checkout.session.completed, checkout.session.async_payment_succeeded, customer.subscription.created/updated/deleted, invoice.paid, invoice.payment_failed y señales de reembolsos, disputas y fraude. Consultar estado actual de Stripe; tolerar duplicados, desorden y reintentos.
6. Acceso y límites comerciales solo tras confirmación de servidor, nunca tras la URL de éxito. Conservar datos al cancelar o bajar a Free.
7. Customer Portal restringido a administradores; permitir cambio de método de pago, facturas, cancelación fin de periodo y modificaciones de plan cuando los derechos y la política de prorrateo estén definidos.
8. Email automático de facturas/recibos y PDFs de suscripción: configurar branding, identidad legal, pie, numeración, impuestos, idioma, datos fiscales y enlace de descarga. Confirmar envío con prueba end-to-end.
9. Smart Retries y email de actualización de tarjeta, con período de gracia definido y probado. No borrar archivos por impago.
10. Prueba Estudio 14 días sin tarjeta: gestionar acceso temporal en servidor; no iniciar cobro al vencer sin que cliente inicie Checkout y acepte términos.

## Impuestos y fiscalidad

- Revisar identidad fiscal del titular real del Stripe merchant, país, dirección, NIF y política de número de factura. No inferir el titular por el nombre comercial.
- Categoría fiscal correcta para SaaS; Prices con tax_behavior según estrategia tributaria aprobada.
- **No activar automatic_tax** hasta confirmar Stripe Tax Registrations efectivas y jurisdicciones, así como tratamiento de IVA España/UE y B2B intracomunitario, inversión del sujeto pasivo, exenciones y otros territorios aplicables.
- Antes de emitir facturas reales, revisión de requisitos españoles y tratamiento de facturas simplificadas/rectificativas, facturación electrónica y cualquier normativa vigente aplicable.

## Seguridad y pruebas

- Sandbox Stripe aislado de live; Moderno Prueba para Auth/BD, usuarios ficticios y correo de prueba.
- Secretos Stripe solo en almacén seguro del servidor: API key restringida, webhook signing secret; no guardar secretos en GitHub ni en frontend.
- Probar doble clic, intentos simultáneos, pago rechazado, autenticación 3DS, cancelación Checkout, éxito tardío, renovación, impago, reintento, downgrade, upgrade, eventos duplicados/desordenados, customer incorrecto, permisos y RLS de otros estudios.
- No modificar ni cargar datos reales; no habilitar precios live ni ejecutar cobros.
- Consultar [SUSCRIPCIONES-CONTRATO-PREPARACION.md](SUSCRIPCIONES-CONTRATO-PREPARACION.md), [PLAN-PRODUCTO.md](PLAN-PRODUCTO.md) y [BLOQUEO-PRELANZAMIENTO-ESCALA.md](BLOQUEO-PRELANZAMIENTO-ESCALA.md).
- Aunque una prueba pase, los bloqueos técnicos previos a comercialización siguen vigentes.

## Integración de la rama de prueba

Checkout y Portal verifican la sesión Supabase y la administración del estudio. Los precios se resuelven en el servidor a partir de los seis Prices de planes aprobados. Checkout comprueba la cuenta Sandbox, EUR, el importe, la recurrencia, el IVA exclusivo y una inscripción activa de Stripe Tax para España. Free y la prueba Estudio consultan sus derechos en Moderno y prescinden de llamadas a Stripe mientras carezcan de un Customer. La URL de retorno indica qué recorrido ha terminado. Los derechos dependen del webhook y de la factura pagada. [GitHub #339](https://github.com/estudiomoderno/moderno.app/issues/339) · [Catálogo Sandbox aprobado](https://github.com/estudiomoderno/moderno.app/blob/chore/stripe-sandbox-catalog-2026-12-13/docs/stripe-sandbox-catalog-2026-12-13.md)

Los secretos y valores de despliegue pertenecen exclusivamente a Moderno Prueba:

- `STRIPE_SANDBOX_SECRET_KEY` para la clave restringida del Sandbox y `STRIPE_SANDBOX_WEBHOOK_SECRET` para las firmas del destino de webhook de este proyecto.
- `BILLING_SANDBOX_APP_ORIGIN` y `BILLING_SANDBOX_RETURN_URL` para el origen HTTPS y el enlace directo a Facturación del entorno de prueba. Configurar el retorno con `section=facturacion` cuando se utilice `/es/ajustes`. Las solicitudes del navegador solo se admiten desde ese origen.
- `BILLING_SANDBOX_ENABLE_NEXT_CYCLE_CHANGES=true` habilita expresamente la política de cambio al próximo vencimiento. El valor predeterminado mantiene la operación deshabilitada.

La configuración dedicada de Portal permanece con actualización de planes deshabilitada y cancelación al cierre del periodo. Si se habilita el cambio desde Moderno, el administrador puede pedir un único plan y periodo nuevo para el próximo vencimiento de una suscripción activa y pagada. Stripe conserva el producto, importe y derechos actuales durante la fase vigente. La operación programa el siguiente periodo con `proration_behavior=none` y tiene su propio registro persistente. El plan nuevo se aplica únicamente al confirmar el pago de ese periodo. Los cambios incompatibles, cancelaciones pendientes y programaciones ajenas requieren revisión. Una programación confirmada mantiene la exclusividad hasta que Stripe la libere.

Las pruebas locales cubren Checkout y Portal simulados, cambio al vencimiento, aislamiento entre estudios, persistencia de intentos y conservación del plan pagado. Sigue pendiente ejecutar el ciclo real de extremo a extremo con tarjeta ficticia, renovación, factura y portal en el Sandbox. La fiscalidad y las condiciones comerciales de producción requieren validación independiente.

# Stripe Billing — plan de configuración de Moderno.app

**Fecha:** 2026-12-13  
**Estado:** Arquitectura y catálogo preparados documentalmente; **NO creado en Stripe**, **NO activado en producción**, **NO probado de extremo a extremo**.  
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

## Próxima acción operativa

Habilitar la conexión a Stripe Sandbox/test en el conector. Volver a consultar cuentas disponibles; **no asumir que la cuenta live puede operar en modo test**. Cuando aparezca contexto livemode=false, comprobar si ya existen los productos en ese sandbox (evitar duplicados) y crear exactamente el catálogo aprobado. Después implementar con Codex en rama de trabajo y probar contra Moderno Prueba.

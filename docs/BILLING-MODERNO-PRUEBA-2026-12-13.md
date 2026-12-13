# Registro Free y facturación en Moderno Prueba

El registro conserva los recorridos de correo, Google e invitaciones. Un disparador registra el plan Free al crear un estudio. Los estudios que ya existían conservan el estado de piloto y sus accesos. La prueba voluntaria de Estudio usa un reloj del servidor y una sola fecha de inicio por estudio. Dura 336 horas y su vencimiento devuelve el plan a Free sin cambiar los datos del estudio.

La tabla de propietarios asocia un UUID de Supabase Auth verificado a un estudio en el que la persona ya es administradora. Solo una operación de servicio puede conceder o revocar ese privilegio. Ambas acciones dejan constancia de la cuenta, el operador y el motivo. El privilegio afecta a la capa comercial. Los permisos, el aislamiento de estudios y los límites técnicos siguen en sus mecanismos actuales.

El modelo incluye derechos comerciales separados de la identidad y los roles. La incorporación de miembros en nuevos estudios respeta las plazas del plan. La comprobación de reservas de plaza para invitaciones se instala si el entorno ya dispone de ese módulo. Una bajada de plan conserva las plazas y datos existentes y bloquea nuevas incorporaciones que superen el límite. Las metas sobre almacenamiento, informes, portal e IA siguen siendo derechos del catálogo y requieren conectar sus puntos de autorización antes de abrir la comercialización.

Facturación utiliza Profile 8 de ReUI Pro en Base Nova. La interfaz consulta el estado de Supabase, conserva el aviso de pago pendiente durante el retorno de Checkout y ofrece acciones según la autorización y la disponibilidad verificadas. El cambio de plan en el sandbox se programa al final del periodo vigente, sin un cargo ni prorrateo inmediatos, cuando está habilitada la política de prueba. La renovación confirmada activa el plan nuevo.

## Verificación y límites

- Moderno Prueba tiene aplicadas las migraciones `20261213120522` y `20261213120557`. Checkout, Portal y Webhook están desplegados allí. La falta de la configuración segura del sandbox mantiene cerradas las operaciones de Stripe.
- PostgreSQL en Moderno Prueba verificó Free, prueba, vencimiento, plazas, separación entre estudios, propietario verificado, auditoría, piloto, deduplicación, pago simulado y cambio programado. Los registros ficticios se crearon dentro de transacciones revertidas.
- Las pruebas de navegador y del proveedor Auth local cubren el registro sin llamadas de facturación y el retorno de Google con una sesión simulada. Moderno Prueba alojado aún carece de `alta-directa` y de sus dependencias de invitaciones y registro protegido. La prueba externa con Google y correo requiere preparar ese entorno.
- El catálogo, los precios y la inscripción fiscal de España fueron comprobados por lectura en el Stripe Sandbox aprobado. Los ensayos locales usan respuestas conocidas de Stripe y su SDK para firmar y verificar webhooks. El ciclo que carga una tarjeta de prueba, recibe el webhook real y visualiza la factura y la cancelación en Stripe sigue pendiente.
- La identidad real del propietario todavía no figura verificada en Supabase de pruebas. Puede enrolarse allí después de verificar el UUID autenticado y su pertenencia administrativa mediante `billing.set_owner`. Esa operación es privada y exige un motivo de auditoría. La identidad ficticia de la prueba se revierte al terminar.

## Configuración de la prueba en Stripe

Usar solo Supabase `chsilowzrtumbcofspwv` y Stripe `acct_1UDKmfDMoeLRgGbP` con `livemode=false`. Configurar el origen HTTPS privado de la vista previa y la ruta completa `/es/ajustes/facturacion` en `BILLING_SANDBOX_APP_ORIGIN` y `BILLING_SANDBOX_RETURN_URL`. Registrar el mismo origen permitido en Supabase Auth si se va a probar inicio de sesión desde el navegador.

Guardar la clave restringida del sandbox en `STRIPE_SANDBOX_SECRET_KEY` y el secreto de firma del destino propio de Moderno Prueba en `STRIPE_SANDBOX_WEBHOOK_SECRET`, solo en los secretos de las Edge Functions de ese proyecto. Mantener el destino de webhook que pertenece al proyecto anterior. El cambio al siguiente ciclo requiere `BILLING_SANDBOX_ENABLE_NEXT_CYCLE_CHANGES=true`. La prueba de 14 días funciona con las funciones de Supabase aunque Checkout no esté configurado.

Iniciar la app con el servidor oficial y `MODERNO_BILLING_SANDBOX=true node scripts/dev-server.mjs --preview`, con la URL y la clave pública de Moderno Prueba en el entorno. El servidor rechaza la prueba de Facturación fuera de ese proyecto. Cloud necesita un portal HTTPS para que el navegador externo pueda abrir la vista previa.

Los costes técnicos globales, datos del piloto, configuración live y `main` quedan fuera de esta prueba. Si se retira la interfaz, las tablas privadas conservan el historial de prueba y de pagos recibidos. [Encargo de integración](https://github.com/estudiomoderno/moderno.app/issues/339) · [Catálogo aprobado](https://github.com/estudiomoderno/moderno.app/blob/chore/stripe-sandbox-catalog-2026-12-13/docs/stripe-sandbox-catalog-2026-12-13.md)

# Stripe Sandbox — catálogo Moderno.app, 13-12-2026

**Solo pruebas.** Esta ficha contiene identificadores no secretos de Stripe, creados y verificados con `livemode=false` en la cuenta de prueba de Moderno.app. Está guardada en una **rama de GitHub que no debe fusionarse con main sin revisión**. No usar estos Price IDs en Checkout de producción.

**Fuente comercial:** [PLANES-COMERCIALES-2026-12-13.md](PLANES-COMERCIALES-2026-12-13.md). **Contrato técnico:** [STRIPE-PLAN-CONFIGURACION-2026-12-13.md](STRIPE-PLAN-CONFIGURACION-2026-12-13.md).

## Entorno

- Stripe sandbox/test context: `acct_1UDKmfDMoeLRgGbP`; **livemode: false**.
- Cuenta real separada: `acct_1UDKmXDh440mlJpT`; **no se ha alterado**.
- Catálogo de prueba: versión `2026-12-13`.
- Currency: `eur`. Todos los Prices nuevos tienen `tax_behavior=exclusive` (IVA al margen del precio base).
- Cada plan se contrata por estudio, cantidad=1; plazas de usuario se determinan en los **entitlements del backend**, no en la quantity de Stripe.
- Los dos productos antiguos de prueba **Moderno.app Pro (22 €, IVA incluido)** y **Moderno.app Team (38 € por asiento, IVA incluido)** no se han modificado. No mapearlos a los nuevos planes.

## Actualización comercial — 20-12-2026: se retira Agencia

**Decisión del propietario:** el escaparate de Moderno.app tiene cuatro planes: **Free (0 €), Profesional (19 €/mes o 192 €/año), Estudio (59 €/mes o 588 €/año), Enterprise (precio a medida)**. No ofrecer Agencia.

**Aplicado y comprobado en Stripe sandbox** `acct_1UDKmfDMoeLRgGbP`, `livemode=false`:
- Producto Agencia `prod_VnmXDeRAwBaonc`: **archivado** (`active=false`, `metadata.catalog_state=retired`).
- Precio Agencia mensual `price_1UmAydDMoeLRgGbPLyjyYzDk`: **archivado** (`active=false`).
- Precio Agencia anual `price_1UmAyeDMoeLRgGbPqwGoWGb6`: **archivado** (`active=false`).
- Antes de archivar se comprobó que no había suscripciones de prueba vinculadas a esos precios. No se canceló ninguna suscripción.
- **No borrar historial ni reutilizar esos Price IDs**. La tabla histórica inferior refleja los productos originales creados y NO es la oferta comercial vigente. Free y Enterprise no requieren precio fijo de Stripe. Complementos existentes no modificados.
- Actualizar los selectores y la interfaz de precios en Moderno Prueba para excluir Agencia; este cambio de catálogo **no supone que la interfaz ya esté desplegada**.
- Cuenta Stripe real `acct_1UDKmXDh440mlJpT` y producción: sin cambios.

## Catálogo creado, verificado por lectura

| Tipo | Slug comercial | Stripe Product ID | Precio mensual Stripe Price ID | Base €/mes | Precio anual Stripe Price ID | Base €/año |
|---|---|---|---|---:|---|---:|
| Plan | `profesional` | `prod_VnmXgsLlQsUS6w` | `price_1UmAyWDMoeLRgGbPDGUG0qwo` | 19 | `price_1UmAyXDMoeLRgGbPLy23TVrz` | 192 |
| Plan | `estudio` | `prod_VnmX4oKcuSB1AF` | `price_1UmAyZDMoeLRgGbPjcdYF32g` | 59 | `price_1UmAybDMoeLRgGbPPPxS8lnx` | 588 |
| Plan | `agencia` | `prod_VnmXDeRAwBaonc` | `price_1UmAydDMoeLRgGbPLyjyYzDk` | 149 | `price_1UmAyeDMoeLRgGbPqwGoWGb6` | 1488 |
| Complemento | `marca_blanca` | `prod_VnmX9mTTAN5sZn` | `price_1UmAygDMoeLRgGbPc71uxD6V` | 19 | No aprobado | — |
| Complemento | `almacenamiento_50gb` | `prod_VnmXIyWtwbB4Xi` | `price_1UmAyiDMoeLRgGbPFEK9IBGM` | 9 | No aprobado | — |
| Complemento | `almacenamiento_200gb` | `prod_VnmXFrpsminUBy` | `price_1UmAyjDMoeLRgGbPJ0M6KgnN` | 29 | No aprobado | — |

Todos los precios se verificaron con `livemode=false`, `active=true`, divisa EUR e intervalos `month` o `year`. Se asignó a cada producto su tarifa **mensual como `default_price`**. Los nuevos Price IDs llevan `lookup_key=moderno_<slug>_<month|year>_v20261213`, para poder resolverlos en un entorno de pruebas de forma legible.

**No se crearon:** facturación real, suscripciones, clientes, Checkout Sessions, Payment Links ni facturas reales. Tampoco se creó precio de IA Extra porque las unidades exactas/créditos siguen sin definirse; Enterprise es a medida; Free/Education no necesitan un producto de Stripe.

## Fiscalidad de prueba y validación

- Stripe Tax Settings en sandbox: `status=active`; comportamiento por defecto `exclusive`.
- Hay **una inscripción activa para España en el sandbox**; no se ha creado ni editado.
- Código fiscal replicado de los productos SaaS anteriores del sandbox y consultado en el catálogo oficial: `txcd_10103001`, *Software as a service (SaaS) — business use*. Se ha aplicado como clasificación **provisional** a los seis productos nuevos de prueba. **Revisar con asesoría** el código exacto, especialmente almacenamiento y complementos, y la tributación por jurisdicción antes de habilitar modo live.
- Verificación de Stripe Tax por simulación efímera, cliente de prueba de Madrid (España), Profesional base 19,00 €, sin impuestos incluidos: 
  - `taxcalc_1UmAyxDMoeLRgGbPIBZDr32L`, `livemode=false`.
  - `taxability_reason = standard_rated`.
  - IVA 21 %: 3,99 €. Total calculado: 22,99 €.
  - Este resultado no demuestra por sí solo el cumplimiento tributario de todas las ventas nacionales o internacionales. Los cobros reales requieren revisión de jurisdicciones e identificación fiscal de la empresa.
- Guía oficial para el código fiscal: https://docs.stripe.com/tax/tax-codes .

## Portal de facturación — estado observado

Configuración predeterminada existente de sandbox: `bpc_1UF9gDDMoeLRgGbPcmqsLAl0`:
- `invoice_history.enabled = true`.
- `payment_method_update.enabled = true`.
- `customer_update.enabled = true`.
- `subscription_cancel.enabled = true` y `mode=at_period_end`.
- `subscription_update.enabled = false` (por ahora correcto: **faltan entitlements, prorrateos y reglas de actualización en Moderno Prueba**).
- **No modificada** en esta operación.
- **No se ha verificado el envío automático de facturas por email** ni la configuración de identidad fiscal, logo, numeración, términos y condiciones; no confundir la emisión automática de facturas en Billing con los correos automáticos de Stripe.

## Portal propio creado y verificado (fase 2, 13-12-2026)

- **Nueva configuración dedicada de sandbox**: `bpc_1UmB11DMoeLRgGbPUaxpA4ry`.
- Nombre: `Moderno.app - Portal suscripciones prueba 2026`, `livemode=false`, `active=true`, `is_default=false`.
- `invoice_history.enabled=true`, `payment_method_update.enabled=true`, actualización de nombre/correo/dirección/teléfono/identificación fiscal habilitada.
- `subscription_cancel.enabled=true`, cancelación **al final del periodo** y sin prorrateo; recopilar razón de baja.
- `subscription_update.enabled=false`, porque el backend de derechos y la lógica de cambio de plan todavía no están implementados. Activar solo después de probar sincronización.
- No se ha modificado la configuración predeterminada `bpc_1UF9gDDMoeLRgGbPcmqsLAl0`. La URL de retorno, privacidad y términos deben fijarse para el **dominio de Moderno Prueba** validado; no introducir la URL de producción por error.
- El conector de Stripe no expone en este contexto una API para leer/escribir la configuración general del envío de emails de facturas o Smart Retries. **Estos ajustes siguen pendientes de comprobación y pruebas**; no afirmar que están activados ni que se envían correos.

## Diagnóstico de base de datos de pruebas

- Proyecto de Supabase **solo pruebas**: `moderno-pruebas` (`chsilowzrtumbcofspwv`). Consultas **solo lectura**.
- `public.estudios`: `id uuid`, `nombre text`, `created_at timestamptz`.
- `public.miembros`: `user_id uuid`, `estudio_id uuid`, `rol text`, `created_at timestamptz`.
- **No se detectaron tablas de suscripción/pagos Stripe** en `public` ni `billing`. Revisar migraciones y RLS antes de crear tablas nuevas; no deducir permisos de `rol` sin leer las políticas existentes.
- **Tarea GitHub #339**: https://github.com/estudiomoderno/moderno.app/issues/339 — integración y tests en Moderno Prueba con Codex, sin cambios de producción.

## Branding de factura y Checkout (fase 3, 13-12-2026)

- **Configuración aplicada y verificada por lectura** con Stripe API en el **sandbox** `acct_1UDKmfDMoeLRgGbP`, `livemode=false`: `primary_color=#20201e`, `secondary_color=#181818`, `checkout_background_color=#f6f4eb`, `checkout_button_color=#181818`, `checkout_font_family=Inter`, `checkout_border_style=default`, contraste `#1d1d1b`, fuente blanca para botón. `checkout_use_brand_colors=false` para fondo crema con botón oscuro.
- Colores verificados contra la identidad UI real en `app/brand/app-identity.css`. Se sustituyeron los colores iniciales genéricos azul/gris de Stripe.
- Archivos oficiales hallados en repo principal: `app/brand/modernoapp-grafito.svg` (logotipo horizontal vectorizado `moderno.app`, `#323338`) y `app/brand/icono-m-grafito.svg` (isotipo vectorizado). Alternativa `app/brand/favicon.svg`.
- **Logotipo todavía no aplicado.** Al intentar asignar la URL pública GitHub al conector `UpdateBrandSettings`, Stripe devolvió `No such file: 'provided file'`. Confirmado luego por lectura: `logo=null`, `icon=""`. El conector disponible no ofrece operación de subida de imágenes de marca; requiere cargar un archivo válido mediante UI autorizada o la API de Files con credenciales de sandbox dentro de una herramienta apropiada. **No afirmar que logo ya esté puesto; no reintentar URLs arbitrarias.**
- **Pendiente** (no deducir/poner información falsa): razón social exacta emisora, NIF, domicilio fiscal, condiciones legales, numeración/serie y pie de factura; revisión con gestoría. No configurar falsos datos ni editar el perfil de la cuenta live.
- **Pendiente verificar** configuración de envío automático por email, PDF de factura y remitente. El conector no permite modificar la configuración general de plantillas de correo/Invoice Rendering en esta sesión. El portal dedicado de pruebas sí permite consultar facturas existentes.
- La configuración de marca de Stripe puede afectar a Checkout, enlaces de pago, recibos y correos del mismo **sandbox**; se aplicó únicamente al entorno de pruebas.

## Siguientes tareas para Moderno Prueba

1. Crear tablas, relaciones y RLS de suscripciones/derechos/capacidad por estudio en **Supabase Prueba**; auditoría de permisos e idempotencia.
2. Integrar Stripe SDK servidor, claves de sandbox almacenadas solo como secretos y `price IDs` con mapping backend; Checkout y portal cliente.
3. Verificar webhooks firmados y reintentos, cancelación, prorrateos, eventos duplicados/desordenados y cancelación al cierre del periodo.
4. Implementar prueba de 14 días sin tarjeta gestionada por Moderno antes del Checkout (si el usuario contrata, solo empezar cobro tras aceptación explícita).
5. Revisar Tax, perfil de empresa, facturación PDF, correos automáticos y registros fiscales con la entidad vendedora confirmada; pruebas de factura B2B nacional e intracomunitaria.
6. No fusionar a `main`, no tocar cuentas reales ni activar suscripciones hasta revisión y autorización específica.

**Advertencia:** Stripe emite facturas de las cuotas que Moderno.app cobra a sus usuarios. No sustituye a la facturación de proyectos emitida por los estudios de interiorismo dentro de Moderno.app.

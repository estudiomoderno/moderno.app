# Moderno.app — Planes comerciales y programa educativo

**Fecha de aprobación estratégica:** 13 de diciembre de 2026  
**Estado:** Aprobado por el propietario para conservar como referencia comercial. **No implementado, no publicado, no activado en Stripe ni convertido aún en permisos de aplicación.**  
**Ámbito:** Producto SaaS Moderno.app. Este documento recoge la estrategia y los importes acordados en el Cerebro de Moderno.app. No autoriza cambios de producción, cobros reales o levantamiento de los bloqueos de lanzamiento.

## 1. Modelo de negocio

- Freemium auténtico: profesionales pueden gestionar proyectos sin pagar; no cobrar por proyecto o presupuesto creado.
- Monetización principal por estudio/espacio de trabajo mediante capacidades profesionales, trabajo en equipo, IA, marca y recursos.
- Precios mostrados sin IVA. Pago mensual o anual por adelantado. Los importes son los **precios propuestos y aprobados como estrategia de partida**, sujetos a validación de costes, fiscalidad y condiciones antes de publicarse.
- Los complementos generan ingresos adicionales y no deben obligar a cambiar de plan.
- Una prueba de pago debe volver a Free sin borrar datos cuando termine.

## 2. Catálogo de planes

| Plan | Precio mensual sin IVA | Pago anual total sin IVA | Equivalente mensual con anual | Usuarios incluidos | Almacenamiento | IA incluida / mes | Posicionamiento |
|---|---:|---:|---:|---:|---:|---:|---|
| Free | 0 € | 0 € | 0 € | 1 | 1 GB | 0 | Interiorista que empieza o trabaja individualmente. |
| Profesional | 19 € | 192 € | 16 € | 1 | 10 GB | 50 consultas | Autónomos que gestionan su negocio y clientes. |
| Estudio | 59 € | 588 € | 49 € | 3 | 60 GB | 250 consultas compartidas | Estudios con varios diseñadores. Plan comercial principal. |
| Agencia | 149 € | 1.488 € | 124 € | 10 | 250 GB | 1.000 consultas compartidas | Empresas con equipos grandes y control directivo. |
| Enterprise | A medida | A medida | A medida | Acordado | Acordado | Acordado | Cadenas, franquicias y grandes organizaciones; contrato particular. |

Las cuotas de IA son objetivos comerciales, **no capacidad actual garantizada**. El piloto del Secretario tiene restricciones adicionales a nivel de servidor, allowlist y presupuesto global; no escalar sin pruebas y aprobación.

## 3. Asignación comercial de funcionalidades

| Capacidad | Free | Profesional | Estudio | Agencia | Enterprise |
|---|---|---|---|---|---|
| Proyectos ilimitados, carpetas, mapa, vistas y filtros | Sí | Sí | Sí | Sí | Sí |
| Tareas, calendario, notas y seguimiento básico | Sí | Sí | Sí | Sí | Sí |
| Planos, documentos y anotaciones (según formatos soportados) | Sí | Sí | Sí | Sí | Sí |
| Compras, listas, productos, capturador por URL | Sí | Sí | Sí | Sí | Sí |
| Presupuestos y facturas básicas | Sí | Sí | Sí | Sí | Sí |
| Finanzas e informes avanzados | No | Sí | Sí | Sí | Sí |
| Portal del cliente | No | Sí | Sí | Sí | Sí |
| Marca propia básica en portal/documentos compatibles | No | Sí | Sí | Sí | Sí |
| Secretario IA | No | Sí, con cuota | Sí, cuota compartida | Sí, cuota compartida | Según contrato |
| Colaboración multiusuario | No | No | Sí | Sí | Sí |
| Roles y permisos de equipo | No | No | Sí | Sí | Sí |
| Informes de dirección y control multiusuario | No | No | Básicos | Avanzados | A medida |
| Soporte prioritario | No | No | No | Sí | Contractual |

**Importante:** es una **matriz de producto objetivo**. No constituye una auditoría de disponibilidad: varias funciones avanzadas, módulos empresariales y capacidades multiusuario todavía precisan desarrollo, revisión de permisos y pruebas. No anunciar como disponible algo que siga en piloto, demostración o desarrollo. Los límites de importador, almacenamiento, ficheros y otras funciones técnicas deben especificarse y medirse.

## 4. Complementos

| Complemento | Precio propuesto sin IVA | Alcance |
|---|---:|---|
| Marca Blanca | 19 €/mes | Retirar marca Moderno.app de documentos y superficies compatibles, distinta de añadir logotipo propio básico. |
| Secretario IA Extra | Desde 9 €/mes | Bolsa adicional de consultas/créditos, detalle y economía por definir. |
| Almacenamiento Extra | 9 €/mes | +50 GB por estudio. |
| Almacenamiento Plus | 29 €/mes | +200 GB por estudio. |

API pública, integraciones avanzadas, Google Calendar, dominio propio y firma electrónica quedan **fuera del catálogo facturable por ahora**: no hay precio ni compromiso funcional aprobado hasta terminar desarrollo y evaluar costes. Precio de usuarios adicionales, reglas de acumulación de cuotas, impuestos por jurisdicción y soporte Enterprise pendientes de decisión.

## 5. Moderno Education y Moderno Campus

**Decisión aprobada:** Mantener Free y añadir un **programa educativo separado**, no un sexto plan comercial. La finalidad es adquisición de futuros profesionales y adopción académica.

| Programa | Usuarios | Precio |
|---|---|---|
| Moderno Education | Estudiantes acreditados de interiorismo, arquitectura y diseño | Gratis mientras estudien, con renovación anual de acreditación |
| Moderno Docentes | Profesorado acreditado | Gratis, con condiciones educativas |
| Moderno Campus | Centros y aulas con gestión académica | Piloto gratuito; condiciones posteriores pendientes |

### Education — condiciones propuestas

- Equivalente funcional a Profesional para **uso formativo no comercial**, sin administración empresarial.
- Un usuario; proyectos ilimitados; 10 GB de almacenamiento.
- 25 consultas de Secretario IA al mes, sujetas a capacidad y control de coste.
- Plantillas de clases y trabajos finales.
- Verificación de condición de estudiante y renovación anual.
- Al acabar los estudios: conservación de archivos y proyectos y transición a Free; ofrecer seis meses de Profesional al 50 % para facilitar conversión laboral, sujeto a definición de condiciones.

### Docentes y Campus

- Acceso de profesores y pilotos con escuelas/universidades.
- Gestión de clases, alumnos, ejercicios y permisos académicos **requiere desarrollo**; no afirmar disponibilidad presente.
- Política de uso educativo y controles contra uso comercial gratuito.

## 6. Conversión, captación y retención

- Free proporciona valor completo individual; Profesional atrae al autónomo que necesita gestión y presentación profesional.
- Estudio es el plan de conversión principal: 3 usuarios por 59 €/mes; no 59 €/persona.
- Agencia se justifica por tamaño del equipo, coordinación y controles.
- Prueba de 14 días de Estudio sin tarjeta, con cuota de IA controlada. Definir finalización sin pérdida de datos.
- Ofrecer opciones de ampliación al detectar necesidades reales (equipo, portal, marca blanca, cuota IA o almacenamiento), evitando interrupciones.
- Medir activación, conversión Free→pago, ARPA, retención, costes de IA/Storage/capturador, soporte y carga antes de lanzamiento.
- No basar previsiones comerciales únicamente en registros; distinguir usuarios de estudios de pago.

## 7. Requisitos de implantación y límites obligatorios

1. **No modificar producción ni datos reales:** implementación y verificaciones solo en Moderno Prueba, GitHub en ramas de trabajo y Stripe test.
2. Mantener el piloto actual y los derechos preexistentes; ningún cambio de planes destruye proyectos, facturas, archivos o pertenencias.
3. Separar roles de aplicación, membresía, suscripción por estudio, derechos (entitlements) y límites de consumo. La autorización del servidor decide siempre.
4. Definir reglas de transición Free/pago, ampliación, prorrateo, renovación, impago, gracia, cancelación, downgrade y exportación/consulta.
5. Stripe Checkout, Customer Portal, webhooks firmados, idempotencia, reconciliación y prueba de eventos desordenados, siempre primero en modo test.
6. No anunciar SSO, multiestudio, API, automatizaciones o prestaciones aún inexistentes como incluidas.
7. Revisar **docs/SUSCRIPCIONES-CONTRATO-PREPARACION.md**, **docs/PLAN-PRODUCTO.md** y **docs/BLOQUEO-PRELANZAMIENTO-ESCALA.md** antes de desarrollar o comercializar.
8. No abrir el lanzamiento público hasta resolver los bloqueos de capacidad, fiabilidad de guardado, aislamiento, copias, recuperación, observabilidad y seguridad.

## 8. Próxima fase

Elaborar la matriz de **permisos por acción/pantalla**, la ficha oficial de condiciones comerciales y el catálogo de productos/precios de **Stripe test**, contrastando el estado real del código y los costes de infraestructura. Requerir autorización específica antes de activar cobros reales o aplicar límites a los usuarios actuales.

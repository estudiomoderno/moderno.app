# Centro de control de Moderno.app

Panel del equipo para https://admin.moderno.app/ y directorio de alojamiento /admin/. Solo usa Moderno Prueba. El flujo de la aplicación de clientes no lo despliega.

## Construcción

Desde la raíz, con Node 24, ejecuta `npm ci --prefix ui/team-profile`, `node --test admin/tests/model.test.mjs`, `node admin/build.mjs` y `node admin/tests/api.mjs`. El paquete estático sale en admin/dist. El flujo Admin comprueba cada vista en Chrome. Se comprueba el acceso en escritorio y móvil con datos ficticios. Las capturas son opcionales y solo se generan con ADMIN_CAPTURE=1. Solo deben subirse los archivos compilados del ZIP moderno-admin, nunca el código SQL, las pruebas o el repositorio completo.

Se reutilizan el producto compilado ReUI Pro App Shell 2 de Moderno.app, los componentes de ReUI Base Nova, la composición de c-chart-2 del resumen económico, los recursos de marca oficiales y Manrope local. El código privado de los bloques Pro y las credenciales de registro quedan fuera del panel.

## Primer acceso del equipo

En Moderno Prueba se debe permitir exactamente `https://admin.moderno.app/` en Authentication → URL Configuration → Redirect URLs. Se mantiene la configuración general que usan los demás clientes. La función solicita siempre ese destino fijo al dar de alta a un miembro. El panel limpia el enlace al regresar y pide iniciar sesión. No concede acceso con los datos del enlace.

Tras confirmar el correo, abre el panel e inicia sesión. Si es la primera vez, escanea el QR con tu autenticador o pulsa «Configurar sin escanear» para introducir la clave manualmente como cuenta basada en el tiempo. Escribe el código de seis cifras de la aplicación. En los accesos siguientes solo se pide el código. Nunca envíes el QR, la clave ni el código al equipo de soporte.

## Datos y acceso

La migración pruebas.sql crea un esquema separado, con RLS sin acceso directo de los clientes. El único intermediario es la función moderno-admin de Moderno Prueba. Se despliega desde index.ts y model.mjs. Comprueba el token con Auth, el segundo factor, la cuenta interna, la vigencia de la sesión y los permisos de servidor. No copies la función al proyecto de producción. La prueba tests/access.sql se ejecuta en una transacción con reversión sobre la base de pruebas.

La primera alta en moderno_admin.entries debe hacerla el responsable de la base de pruebas con un correo confirmado por el propietario. El registro es de tipo team, con los campos title, email, status «Activo» y role «Superadministrador». El alta de Auth por sí sola no concede ningún permiso. El empleado activa su correo desde Primer acceso y vincula su aplicación de autenticación. Las siguientes altas, cambios de permisos y suspensiones se realizan desde Equipo.

## Alcance

Los estudios, clientes, altas, suscripciones, uso de IA, promociones y catálogos son registros de prueba independientes. El panel calcula indicadores, alertas, renovaciones, comisiones y distribución por país y ciudad. Las reglas de alerta se editan en Configuración. El panel no lee proyectos privados, no automatiza ventas ni modifica usuarios de la aplicación de clientes. Las comunicaciones internas se ven en el panel. Las campañas externas, guías e incidencias se preparan aquí y se pueden vincular con GitBook y GitHub, sin envíos ni publicaciones automáticas. Los estados de integraciones y de infraestructura, salvo la última respuesta de la API, son revisiones manuales.

La conciliación y la devolución completa requieren MODERNO_ADMIN_STRIPE_TEST en los secretos de la función. Solo se admiten claves de prueba y pagos de prueba en euros cuyo importe coincida. La devolución exige confirmación y usa una clave de idempotencia. No se crean cobros en vivo.

## Publicación y reversión

Comprueba en DonDominio el directorio /admin/ y el SSL del subdominio. Conserva una copia privada de la entrada anterior y de los recursos que coincidan. Sube los recursos antes de reemplazar index.html. Revisa la etiqueta moderno-staff, la entrada y el bloqueo sin sesión. Para revertir, restaura la copia de la entrada anterior y sus recursos. La reversión web no elimina el esquema ni el registro de actividad. La cuenta de GitHub para /app/ no sirve para este subdominio.

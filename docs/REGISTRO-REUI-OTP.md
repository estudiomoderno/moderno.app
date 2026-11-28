# Registro y verificación por correo en Versión 2

El botón de enlace «Regístrate Gratis» abre el registro en la misma plantilla `@reui/auth-1`. Iniciar sesión, Registro y Verificación de código usan siempre el tema claro y el símbolo negro, con la misma portada y fondo animado. Registro pide nombre, correo y contraseña, o continúa con Google. El alta por correo abre el ejemplo `@reui/c-input-otp-6` de Base Nova dentro de la plantilla. El registro con Google usa el OAuth existente y sigue su retorno habitual.

Supabase Auth genera, envía y comprueba el código de seis cifras. La aplicación solicita el reenvío con `resend({type: 'signup'})` y espera una sesión válida después de `verifyOtp({type: 'email'})`. El entorno local captura los correos con Mailpit. El navegador conserva solo el correo pendiente en la sesión de esa pestaña para reanudar una confirmación al volver a intentar el acceso. La verificación, y por tanto la creación del estudio mediante el flujo existente, depende de Supabase.

## Publicación del registro y activación del envío de códigos

El registro puede publicarse con la plantilla actual de Supabase. Si el correo contiene un enlace, el usuario puede abrirlo para confirmar y volver a la aplicación. La pantalla también acepta el código de seis dígitos. La comprobación pública de Auth solo consulta la configuración y exige que el proyecto permita el registro por correo y Google y que la confirmación de correo siga siendo obligatoria.

Para activar el **envío de códigos**, actualizar **Confirm signup** en el proyecto Moderno App (`cgqtylvaapwbuwqvpjtb`). Guardar la plantilla y el asunto actuales, comprobar la longitud OTP de seis cifras, revisar el SMTP existente y verificar las copias de la base y Storage. Estas comprobaciones se realizan con acceso administrativo al proyecto. Supabase genera la longitud desde la configuración de Auth.

Usar la primera rama de [confirm-signup.html](../supabase/templates/confirm-signup.html) para `moderno_auth_flow: signup-otp`. En el `else`, pegar el cuerpo íntegro de la plantilla que esté en producción, conservando sus enlaces, textos y diseño. Mantener el asunto existente. Así, el alta desde la pantalla nueva envía el código y las invitaciones y las altas antiguas siguen recibiendo su enlace de confirmación. La marca en metadatos solo elige la plantilla, sin conceder acceso ni permisos.

Comprobar la plantilla renderizada y la entrega con una identidad ficticia en un entorno aislado antes de modificar la plantilla real. El workflow FTPS publica el frontend y verifica los archivos públicos. La plantilla se aplica por separado en Supabase. Esta revisión usa `v2.0.2`.

Para revertir, volver a publicar la revisión anterior. Conservar durante la vigencia del código la rama de confirmación por OTP para altas que sigan pendientes y prever una vía para confirmar esas cuentas. Restaurar la plantilla guardada cuando termine esa ventana. Mantener las sesiones existentes durante el cambio.

## Comprobaciones aisladas

- GoTrue, PostgreSQL y Mailpit en una red Docker interna. El mensaje de alta incluyó seis cifras y la plantilla conservó el enlace para el flujo anterior. El acceso con contraseña antes de confirmar, el código incorrecto y la reutilización del código se rechazaron. Reenviar y verificar un código nuevo devolvió una sesión confirmada.
- Chromium comprueba el formulario, el OTP de seis casillas, el error y el reintento, la ruta de Google y la no exposición del registro público dentro de las invitaciones. Usa identidades ficticias y bloquea las peticiones a servidores externos.

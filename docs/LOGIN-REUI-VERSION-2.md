# Login de Moderno.app · Versión 2

El propietario aprueba adaptar la pantalla existente con `@reui/auth-1` y publicarla por el circuito habitual. Esta entrega inicia la etapa **Versión 2** (`v2.0.0`), sin sustituir la aplicación, su almacenamiento ni sus usuarios.

## Presentación

Se conserva la composición original de [auth-1](https://reui.io/preview/base/auth-1): formulario a la izquierda, panel fotográfico a la derecha desde 1024 px y formulario centrado en pantallas menores. Logotipo oficial, fotografía local ya existente, textos iniciales en español, tema Base Nova/neutral y tipografía Geist servida localmente. Se mantienen los idiomas que ya ofrecía el Login. Hay selector claro/oscuro, preferencia local independiente y adaptación inicial al sistema. La cuadrícula decorativa es estática; no se añaden animaciones de entrada.

Los campos, acciones e identificadores de acceso continúan usando los manejadores existentes. Entrada por correo, Google, recuperación por enlace y cambio de contraseña, acceso a Crear cuenta e invitaciones conservan su contrato. Apple permanece oculto, como antes. La pantalla de Crear cuenta se diseñará en la siguiente entrega; ahora se conserva su acción existente.

## Implementación y licencia

`ui/login/build.mjs` convierte el bloque React instalado en HTML durante la compilación y aplica los textos, activos e identificadores de Moderno.app. Así, los controles siguen en el DOM de la aplicación existente y no se añade React al arranque ni se reemplaza su autenticación. El CSS se genera desde los componentes y tokens originales y se limita a `#loginScreen`; no cambia el sistema visual de otras pantallas.

La [licencia de ReUI](https://reui.io/legal/license) permite adaptar productos finales, pero prohíbe publicar los fuentes premium en repositorios públicos. Por ello `ui/login/vendor/` está excluido de Git. Se versionan únicamente el adaptador, su configuración y dependencias bloqueadas, y los recursos finales de esta aplicación. No se guardan credenciales ni archivos fuente premium independientes en `app/`.

Para recompilar, desde `ui/login/`: `npm ci`, `npm run install:block` con la licencia existente en el entorno, y `npm run build`. `components.json` conserva una referencia de entorno, nunca el valor. El estilo es `base-nova`; `shadcn` queda fijado en 4.23.1. `npx tsc --noEmit` comprueba tipos. Las reglas de compatibilidad están en `shell.css`; no editar directamente el CSS ni el HTML generado del Login.

## Verificación

- Compilación y TypeScript correctos. Sintaxis JavaScript y `git diff --check` correctos.
- 998 pruebas Node correctas, incluidas las guardas de autenticación, invitaciones y publicación.
- Chromium, sin capturas: 1440×1000, 1024×768, 900×500, 800×900, 390×844 y 320×568. Sin desbordamiento horizontal; campos etiquetados, tipografía, logotipo, imagen local, temas claro/oscuro, cambio de idioma, mostrar/ocultar contraseña y acción con Enter.
- Con cliente de autenticación ficticio: entrada incorrecta y correcta, carga del estudio ficticio con rol comprobado, alta existente, solicitud de recuperación, callback `PASSWORD_RECOVERY`, actualización de contraseña, Google y cierre de sesión. Ninguna petición externa de las pruebas puede salir a producción.
- Invitaciones válidas e inválidas en escritorio y móvil: correo bloqueado, confirmación de contraseña, rechazo de discrepancias, modo de cuenta existente, destino de retorno y `login_hint` de Google conservados.
- Comparación de los scripts inline respecto a `91d4293`: idénticos salvo `MODERNO_VER`. `team-invitation.js`, Supabase, sesiones, permisos y datos sin cambios.
- Auditoría ReUI: componentes y variantes leídos en los archivos instalados; `validate_usage` correcto; revisión de accesibilidad, temas, estructura y movimientos. Se mantienen las clases originales de los componentes. El selector nativo de idioma y los modales de recuperación existentes se conservan por compatibilidad con la aplicación.

PHP no está instalado en este Cloud; sus comprobaciones se ejecutan mediante el workflow habitual antes de la publicación. No se prueban credenciales de personas reales, no se envían correos reales ni se ejecutan cobros. La revisión de navegador utiliza DOM, geometría y estilos computados; no se crean capturas, imágenes ni renders gráficos.

## Publicación y reversión

Rama `codex/rediseno-reui-pro` → PR revisado → controles de CI → integración en `main` → workflow FTPS existente → comprobación de HTML, CSS, JavaScript y fuente servidos. La verificación de publicación incluye los nuevos archivos de Geist. Hasta completar esos pasos, este documento describe un candidato, no una versión publicada.

Reversión: revertir el commit visual y publicar por el mismo procedimiento. No requiere restaurar datos ni cambiar usuarios, permisos, políticas o servicios. No forzar recargas de sesiones con borradores.

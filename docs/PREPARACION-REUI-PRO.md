# Preparación de ReUI Pro en el Taller

La configuración de Codex de esta rama utiliza el servidor oficial de ReUI y obtiene su credencial de `REUI_MCP_TOKEN`. La licencia del registro se recibe por separado en `REUI_LICENSE_KEY`. Ambas variables se vinculan a sus referencias existentes en Vault. [Configuración de Codex y ReUI](https://reui.io/docs/codex) · [Verificación de V2](https://github.com/estudiomoderno/moderno-app-v2/blob/d9ff6dfe139210737fa8ebbde16823b790e06754/docs/reui.md)

La comprobación conectada requiere buscar en el catálogo con la cuenta Pro y recuperar el Agent Skill oficial con `get_agent_skill`, como en V2. La instalación de prueba de `@reui/auth-1` se hace en un directorio temporal con la configuración del registro de V2. El fragmento de registro usa `https://reui.io/r/{style}/{name}.json` y `Authorization: Bearer ${REUI_LICENSE_KEY}`. [Registro de V2](https://github.com/estudiomoderno/moderno-app-v2/blob/7660802e20f8ac4ce5d6b90ccb424e1b2c626b23/components.json) · [Agent Skill](https://reui.io/docs/agent-skills)

## Instalación aislada completada — 28/11/2026

Continuación comprobada sobre `91d4293753bcf4e6c9a6311ad43279a21f679a4e`, en la rama `codex/rediseno-reui-pro`, con checkout separado en `/workspace/moderno-reui-pro`. **El bloqueo de red anterior está resuelto y `@reui/auth-1` se instala y compila correctamente fuera de la aplicación.**

### Configuración recibida

- Configuración de origen: `cecfg_6aca0fc40f1481a4b2e709b675a59a98`.
- Nueva versión: `cecfgver_6b0af289fab481a484a99c1ec123315a`.
- Revisión deseada y observada: `1`; `observations_current: true`.
- Política `restricted`, estado `enforced`, preset `package_managers` y hosts personalizados `mcp.reui.io`, `reui.io`, **`ui.shadcn.com`**. Los tres aparecen también en la lista efectiva.
- La dependencia que bloqueó el ensayo anterior, `https://ui.shadcn.com/r/styles/base-nova/button.json`, responde **HTTP 200** desde esta ejecución.

### Evidencia de instalación

| Comprobación | Resultado |
| --- | --- |
| Credenciales existentes | `REUI_MCP_TOKEN` y `REUI_LICENSE_KEY` presentes, no vacías y en estado `ready`; sin solicitar ni sustituir credenciales. |
| MCP oficial | `initialize`, `tools/list` y consultas HTTP 200; servidor ReUI 1.1.0, protocolo 2025-06-18. `get_project_context` y `search` confirman `plan: pro`. |
| Guía y catálogo | `get_agent_skill` y referencia `cli`, versión `68f0e6fa91`; `get_block` y `get_install_command` verifican `auth-1` como bloque Pro. |
| Registro premium | GET autenticado de `https://reui.io/r/base-nova/auth-1.json`: HTTP 200 y diez archivos. |
| Instalador | `npx --yes shadcn@latest add @reui/auth-1 --yes`, shadcn **4.23.1**, termina con código **0**: crea 18 archivos y conserva el Button ya instalado. Los diez archivos del bloque están presentes. |
| Tipos y compilación | `npm run build` (`tsc -b && vite build`) termina con código **0** e incluye el bloque importado desde el punto de entrada aislado. |
| Análisis estático | `npm run lint` (`oxlint`) termina con código **0**, sin errores y con tres avisos en código original instalado: dos de Fast Refresh (`button.tsx`, `data.tsx`) y uno de estado dentro de un efecto (`auth-grid-background.tsx`). No se altera el componente para silenciarlos. |
| Aislamiento | Sin cambios en `app/`, `mailer/` ni workflows respecto a `91d4293`; sin conexión a datos, Auth o servicios de Moderno.app. |

El ensayo está en `/workspace/scratch/reui-pro-validation`, fuera de ambos checkouts Git. Contiene un proyecto privado Vite/React/TypeScript con Tailwind 4, estilo **`base-nova`**, dependencias instaladas y `package-lock.json`. Se inicializó con `shadcn init --template vite --base base --preset nova --yes --no-monorepo`; `components.json` usa el registro autenticado documentado arriba. La licencia se hereda del entorno: el archivo conserva literalmente `${REUI_LICENSE_KEY}`, sin `.env.local` ni valores de credenciales guardados. Se comprobó que los valores de ambos secretos ReUI no aparecen en los archivos del ensayo, las evidencias ni el checkout revisado, excluyendo dependencias y metadatos Git.

La compilación es únicamente local. **No se modifica el Login, no se publica ni se generan capturas; no se activan servicios de pago.** No se ejecutan pruebas visuales ni de autenticación integrada: el bloque conserva su formulario de demostración, sin backend, y las imágenes remotas de ejemplo no se solicitan en este ensayo. Los avisos de análisis estático quedan pendientes de evaluación cuando se encargue su adaptación.

La siguiente fase acordada es rediseñar la **Moderno.app actual, pantalla por pantalla, con ReUI Pro**, conservando funciones y datos. Cada cambio visual aprobado seguirá el procedimiento habitual de pruebas y publicación. Esta instalación no inicia esa fase ni autoriza sustituir la arquitectura de la aplicación.

Reversión: retirar el directorio de ensayo y esta actualización documental. No hay cambios funcionales ni datos que revertir. Las evidencias locales están en `/workspace/scratch/reui-evidence`; el código premium permanece fuera del repositorio público.

## Verificación anterior y bloqueo histórico — 28/11/2026

El bloqueo descrito a continuación corresponde a la versión anterior de Cloud y queda resuelto por la verificación de instalación anterior.

Base comprobada: `55cb73f430c6c9e244efb0e7190cbf9225740984`, rama remota `codex/rediseno-reui-pro` (sin la segunda «i» de `redisenio`).

| Comprobación | Resultado |
| --- | --- |
| `REUI_MCP_TOKEN` y `REUI_LICENSE_KEY` en el proceso | Ambas presentes y no vacías; comprobadas sin imprimir valores. Codex Cloud las informa como variables de ejecución obligatorias en estado `ready`. |
| MCP oficial, mediante `REUI_MCP_TOKEN` | `initialize`, `tools/list` y consultas `tools/call`: HTTP 200. Servidor ReUI 1.1.0, protocolo 2025-06-18. |
| Cuenta y catálogo premium | `get_project_context` y `search` confirman `plan: pro`; la búsqueda devuelve bloques `free: false`, `requiredPlan: pro`. |
| Guía y componente de prueba | `get_agent_skill` recuperado, versión `68f0e6fa91`. `get_block` y `get_install_command` confirman `auth-1` como bloque Pro. |
| Licencia del registro | GET autenticado de `https://reui.io/r/base-nova/auth-1.json`: HTTP 200, bloque `auth-1`, diez archivos. La credencial se lee del entorno y se envía únicamente al registro oficial. |
| Instalación completa con shadcn | **Bloqueada por la política de red de Codex Cloud**, no por las credenciales. El instalador termina con código 1 al solicitar `https://ui.shadcn.com/r/styles/base-nova/button.json`. |

El ensayo se ejecutó en `/workspace/scratch/reui-pro-validation`, fuera del repositorio y sin conexión a datos de Moderno.app, con `npx --yes shadcn@latest add @reui/auth-1 --yes`. `components.json` conserva únicamente la referencia `${REUI_LICENSE_KEY}`; no se escribió ningún secreto en archivos. La descarga autenticada acredita acceso al bloque premium, **no una instalación completa ni una interfaz integrada**. [Vista oficial de auth-1](https://reui.io/preview/base/auth-1).

### Bloqueo exacto de instalación

La configuración publicada de origen es `cecfg_6aca0fc40f1481a4b2e709b675a59a98`, versión `cecfgver_6b0aea1dd10c81a4adb047e9aa504c7d`. La instancia informa `observations_current: true`, revisión aplicada `1`, política HTTP `restricted` y `enforced`, hosts personalizados `mcp.reui.io` y `reui.io`, y preset `package_managers`. **`ui.shadcn.com` no está en la lista efectiva**. La petición a la dependencia exacta recibe `Tunnel connection failed: 403 Forbidden` del proxy.

Se intentó añadir únicamente `ui.shadcn.com` mediante `cloud_environment.request_changes`, conservando los hosts y el preset existentes. Codex Cloud rechazó la ampliación con `INVALID_ARGUMENT`: **“The published configuration does not allow this network access.”** No se aplicó ningún cambio de configuración.

El ajuste pendiente está en **Settings → Codex Cloud → Environments**, en la política de acceso HTTP de la configuración reutilizable de origen: permitir `ui.shadcn.com` y publicar la versión que incluya ese permiso. La configuración publicada actual no permite concederlo desde esta ejecución. No hace falta reemplazar ni volver a comprobar los tokens. Se detienen los intentos de instalación mientras persista ese bloqueo.

Esta verificación no modifica `app/`, producción, bases de datos ni autenticación, no genera capturas y no activa servicios de pago. No se ejecutan pruebas visuales, de compilación o de integración porque la instalación no llegó a completarse. Reversión: retirar esta anotación documental y el directorio temporal; no hay cambios funcionales que revertir.

## Moderno Prueba

El modo de vista previa del servidor oficial admite únicamente `chsilowzrtumbcofspwv.supabase.co`. Para abrirlo desde el navegador, Codex Cloud necesita una vista previa HTTP privada para el puerto `3000` y el proceso debe recibir la URL y la clave publicable de ese proyecto. El comando usa las variables vinculadas en Vault.

```sh
PORT=3000 node scripts/dev-server.mjs --preview
```

## Pruebas en Chromium

Secretario y Proyectos ejecutan sus pruebas habituales en los PR. Si un fallo requiere información visual, sus ejecuciones manuales ofrecen `diagnostico_visual`. Al activarlo, se puede guardar una sola captura del navegador abierto cuando falla la prueba. El artefacto dura un día.

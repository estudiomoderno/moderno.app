# Preparación de ReUI Pro en el Taller

La configuración de Codex de esta rama utiliza el servidor oficial de ReUI y obtiene su credencial de `REUI_MCP_TOKEN`. La licencia del registro se recibe por separado en `REUI_LICENSE_KEY`. Ambas variables se vinculan a sus referencias existentes en Vault. [Configuración de Codex y ReUI](https://reui.io/docs/codex) · [Verificación de V2](https://github.com/estudiomoderno/moderno-app-v2/blob/d9ff6dfe139210737fa8ebbde16823b790e06754/docs/reui.md)

La comprobación conectada requiere buscar en el catálogo con la cuenta Pro y recuperar el Agent Skill oficial con `get_agent_skill`, como en V2. La instalación de prueba de `@reui/auth-1` se hace en un directorio temporal con la configuración del registro de V2. El fragmento de registro usa `https://reui.io/r/{style}/{name}.json` y `Authorization: Bearer ${REUI_LICENSE_KEY}`. [Registro de V2](https://github.com/estudiomoderno/moderno-app-v2/blob/7660802e20f8ac4ce5d6b90ccb424e1b2c626b23/components.json) · [Agent Skill](https://reui.io/docs/agent-skills)

## Moderno Prueba

El modo de vista previa del servidor oficial admite únicamente `chsilowzrtumbcofspwv.supabase.co`. Para abrirlo desde el navegador, Codex Cloud necesita una vista previa HTTP privada para el puerto `3000` y el proceso debe recibir la URL y la clave publicable de ese proyecto. El comando usa las variables vinculadas en Vault.

```sh
PORT=3000 node scripts/dev-server.mjs --preview
```

## Pruebas en Chromium

Secretario y Proyectos ejecutan sus pruebas habituales en los PR. Si un fallo requiere información visual, sus ejecuciones manuales ofrecen `diagnostico_visual`. Al activarlo, se puede guardar una sola captura del navegador abierto cuando falla la prueba. El artefacto dura un día.

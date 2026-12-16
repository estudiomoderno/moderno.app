# Integraciones de planos en Moderno.app

## Referencias de Rayon en Recursos

En Proyecto → Planos → Recursos, «Vincular plano de Rayon» abre el panel lateral Sheet 8. El formulario acepta el enlace HTTPS de Compartir `www.rayon.design/app/model/<id>` y las rutas `/model/`, `/view/`, `/share/` y `/model/…/view/…` en `app.rayon.design`. Un enlace guardado muestra su nombre y origen, y abre en otra pestaña con los permisos que aplique Rayon. Dentro del mismo proyecto se detectan las referencias duplicadas. También se puede editar el enlace o desvincularlo. Para ver una lámina en el lienzo, se mantiene la subida de su PDF. [ReUI Sheet 8](https://reui.io/blocks/application/sheet/sheet-8) · [ReUI Input Group 4](https://reui.io/components/input-group/c-input-group-4)

La ficha de Catálogo → Rayon Design identifica la modalidad «Vincular enlace» y dirige al listado de Proyectos. Los enlaces se consultan en Recursos de Planos. «Mis conexiones» queda reservado a cuentas y servicios autorizados.

El recurso guarda el enlace y su nombre como metadatos internos del bloque del proyecto. Reutiliza el guardado versionado y la proyección existente del colaborador. La galería de archivos y el portal no usan esa referencia como documento. Desvincular quita la referencia de Moderno.app y conserva el modelo en Rayon. [Compartir modelos y permisos](https://academy.rayon.design/video/how-to-share-and-collaborate-on-models-in-rayon)

### Verificación de apertura e incrustación

La prueba en Chromium a 1440, 820 y 390 px comprueba la apertura en otra pestaña y simula cuatro respuestas del proveedor: enlace público, privado autorizado, privado sin acceso y revocado. Comprueba también el rechazo de un enlace ajeno a Rayon, la edición y la persistencia tras recargar, tanto al vincular como al desvincular. Las únicas llamadas a Rayon son aperturas de lectura iniciadas por el usuario. Quedan pendientes el contraste de las rutas aceptadas con enlaces copiados de modelos reales y la confirmación de un visor autorizado para webs de terceros. La visualización del conector para chats es una capacidad independiente. [Documentación de Rayon](https://docs.rayon.design/core-concepts/rayon-documentation) · [Conector oficial](https://www.rayon.design/features/rayon-mcp)

## Alcance de la primera fase de diseño

Planos muestra las opciones de Rayon Design y AutoCAD debajo de la subida cuando el proyecto está vacío y en el diálogo «Añadir plano» cuando ya existen archivos. Se conserva el bloque ReUI `c-empty-6` y la selección de PDF y DWG. Las fichas reutilizan el patrón oficial `c-item-11`, variante Base Nova. La opción de AutoCAD permanece deshabilitada. [ReUI Empty](https://reui.io/components/empty/c-empty-6) · [ReUI Item](https://reui.io/r/base-nova/c-item-11.json)

La ficha de Rayon utiliza el AVIF entregado. La ficha de AutoCAD queda sin logotipo porque la imagen facilitada llegó como vista previa en el chat y el archivo original no estaba disponible en el Taller.

## Rayon Design

- **API y autenticación.** El inventario independiente consultado no identifica una API pública de desarrolladores, un SDK ni webhooks. El Taller no pudo consultar directamente la documentación oficial. Quedan por confirmar con una fuente oficial los mecanismos de autorización para terceros y sus condiciones. [Inventario independiente](https://github.com/api-evangelist/rayon) · [Documentación oficial](https://docs.rayon.design/core-concepts/rayon-documentation)
- **Visualización, enlaces privados y actualizaciones.** Queda por verificar si Rayon admite un visor incrustable con permisos privados, entrega autorizada del PDF o DWG y consulta de revisiones. Un enlace que permita abrir el plano en Rayon por sí solo no acredita que Moderno pueda leerlo, sincronizarlo u obtener las coordenadas del visor.
- **Capas y costes.** Para superponer tareas, productos u observaciones, Moderno necesita un documento que pueda renderizar o una API de visor con coordenadas de página, revisión y transformaciones documentadas. La tarifa y las condiciones actuales de exportación e integración de Rayon no pudieron comprobarse desde el Taller. [Planes de Rayon](https://rayon.design/pricing)
- **Alternativa.** Exportar el PDF o DWG con las capacidades disponibles en la cuenta del usuario, subirlo por el flujo actual y cargar las actualizaciones como nuevas versiones. El visor de Moderno procesa esos archivos en el navegador, sin un servicio adicional de conversión. [Visor actual de Moderno](PLANOS-VISOR-PDF-CAD-202.md)

## AutoCAD

- **API y autenticación.** Autodesk Platform Services (APS) documenta OAuth de aplicación y OAuth con consentimiento de usuario. Para archivos privados alojados en Autodesk, la aplicación necesitaría acceso autorizado al producto y sus recursos. La API de gestión de datos distingue proyectos, carpetas, elementos y versiones. Un enlace compartido no equivale a ese acceso. [Autenticación de APS](https://github.com/autodesk-platform-services/aps-sdk-openapi/tree/main/authentication) · [API de gestión de datos](https://github.com/autodesk-platform-services/aps-sdk-openapi/tree/main/datamanagement) · [Ejemplo oficial de acceso a proyectos](https://github.com/autodesk-platform-services/aps-hubs-browser-nodejs)
- **Visualización y actualizaciones.** El ejemplo oficial de APS integra un visor que consume derivados generados en Autodesk. El listado de versiones y los eventos de APS permiten plantear una sincronización para archivos compatibles y accesibles. Cada versión se tendría que validar antes de reproyectar referencias. La integración con archivos privados queda sin probar. [APS Viewer](https://github.com/autodesk-platform-services/aps-simple-viewer-nodejs) · [Webhooks de APS](https://github.com/autodesk-platform-services/aps-sdk-openapi/tree/main/webhooks)
- **Capas.** Autodesk dispone de un ejemplo de marcadores situados sobre modelos. Usar ese visor con nuestras capas requeriría distinguir coordenadas de la revisión original y transformaciones del visor. Las referencias seguirían guardadas en Moderno, separadas del archivo del proveedor. [Ejemplo oficial de referencias sobre el visor](https://github.com/autodesk-platform-services/aps-acc-issues-tutorial-nodejs-placement)
- **Costes.** Autodesk documenta que la traducción mediante Model Derivative tiene coste. La tarifa vigente no pudo verificarse desde el Taller. Este flujo no ofrece la garantía de 0 € adicionales que exige el encargo para cualquier volumen de uso. [Tutorial oficial de traducción](https://github.com/autodesk-platform-services/aps-tutorials-website/blob/23ee2f70abf8684f0bb9ed7c610d9686646f1745/docs/03-tutorials/01-simple-viewer/03-data.mdx#L46-L56) · [Tarifas de APS](https://aps.autodesk.com/pricing)
- **Alternativa.** Utilizar el DWG original o un PDF exportado por el usuario y el visor local existente. Si Autodesk documenta un acceso autorizado a archivos originales que cumpla el requisito económico, ese acceso podría recuperar el archivo para renderizarlo en Moderno sin contratar la conversión de APS.

## Condiciones para habilitar la vinculación

La conexión se podrá habilitar cuando el proveedor documente el acceso autorizado a planos privados, la consulta de versiones y un flujo sin cuotas adicionales por usuario, plano, visualización o procesamiento. Debe conservarse la identidad del documento, página y revisión para mantener las referencias al ampliar y desplazar el plano. Si cambia una revisión y no se puede garantizar la posición, la ubicación quedará pendiente de comprobación.

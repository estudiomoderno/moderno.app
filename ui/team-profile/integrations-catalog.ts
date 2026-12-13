export type Integration = {
  id: string;
  name: string;
  description: string;
  detail: string;
  module: string;
  scope: string;
  keywords?: string;
  logo: string;
};

type Category = { id: string; label: string; entries: Integration[] };

export const categories: Category[] = [
  { id: 'archivos', label: 'Archivos y almacenamiento', entries: [
    { id: 'drive', name: 'Google Drive', description: 'Selecciona archivos autorizados de Mi unidad y de unidades compartidas.', detail: 'Pendiente de configurar Google Picker, la autorización de archivos seleccionados y una unidad compartida de prueba.', module: 'Documentos del proyecto', scope: 'Personal', keywords: 'google documentos carpetas archivos', logo: '/brand/integraciones/google-drive.svg' },
    { id: 'dropbox', name: 'Dropbox', description: 'Vincula archivos de tu cuenta de Dropbox al proyecto.', detail: 'Pendiente de registrar la aplicación y verificar que una referencia conserva los permisos originales.', module: 'Documentos del proyecto', scope: 'Personal', logo: '/brand/integraciones/dropbox.svg' },
    { id: 'onedrive', name: 'Microsoft OneDrive', description: 'Vincula documentos de trabajo de OneDrive o SharePoint.', detail: 'Pendiente de registrar la aplicación de Microsoft Entra y verificar el selector con acceso delegado.', module: 'Documentos del proyecto', scope: 'Personal', logo: '/brand/integraciones/onedrive.svg' },
  ] },
  { id: 'correo', label: 'Correo', entries: [
    { id: 'gmail', name: 'Gmail', description: 'Consulta, organiza y envía correo desde tu buzón personal.', detail: 'Mail tiene un flujo de autorización propio. En Moderno Prueba falta verificar el consentimiento de Google y las operaciones del buzón con una cuenta ficticia.', module: 'Mail', scope: 'Personal · administradores', keywords: 'google email buzón', logo: '/brand/mail-icons/gmail.svg' },
  ] },
  { id: 'calendarios', label: 'Calendarios', entries: [
    { id: 'google-calendar', name: 'Google Calendar', description: 'Asocia un calendario y elige qué citas se sincronizan.', detail: 'Pendiente de habilitar la autorización, seleccionar el calendario y verificar la dirección de la sincronización.', module: 'Calendario', scope: 'Personal', keywords: 'google agenda visitas reuniones', logo: '/brand/integraciones/google-calendar.svg' },
    { id: 'apple-calendar', name: 'Apple Calendar', description: 'Consulta el calendario de Moderno en Apple Calendar.', detail: 'Las citas se editan en Moderno. La suscripción, cuando está disponible, es de solo lectura y puede revocarse. También puedes exportar un archivo .ics.', module: 'Calendario', scope: 'Personal', keywords: 'ical ics webcal agenda ios', logo: '/brand/integraciones/apple.svg' },
  ] },
  { id: 'comunicacion', label: 'Comunicación', entries: [
    { id: 'zoom', name: 'Zoom', description: 'Asocia una reunión de Zoom a una cita del calendario.', detail: 'Pendiente de autorizar una cuenta de prueba y guardar el enlace de reunión en la cita.', module: 'Calendario', scope: 'Personal', logo: '/brand/integraciones/zoom.svg' },
    { id: 'whatsapp', name: 'WhatsApp', description: 'Abre WhatsApp con el teléfono de un contacto desde Agenda.', detail: 'En las acciones de un contacto con teléfono válido, selecciona «Abrir conversación en WhatsApp». La autorización de cuentas de WhatsApp Business sigue planificada.', module: 'Oficina → Agenda', scope: 'Contacto · apertura de conversación', logo: '/brand/integraciones/whatsapp.svg' },
  ] },
  { id: 'planos', label: 'Planos, 3D y BIM', entries: [
    { id: 'autodesk', name: 'AutoCAD / Autodesk', description: 'Consulta DWG o DXF locales y, cuando se habilite, vincula dibujos de Autodesk.', detail: 'Planos admite la subida local. La autorización de Autodesk y la detección de revisiones están pendientes. Un cambio de escala, origen o vista requiere revisar los marcadores.', module: 'Proyectos → Planos', scope: 'Proyecto · archivo local', keywords: 'autocad aps dwg dxf revisiones', logo: '/brand/integraciones/autocad.svg' },
    { id: 'rayon', name: 'Rayon Design', description: 'Guarda el enlace compartido de un modelo y ábrelo desde Planos.', detail: 'Pega el enlace de Compartir de Rayon en Proyectos → Planos. Rayon aplica sus permisos al abrir el enlace. Puedes quitar la referencia sin borrar el modelo. El visor integrado y la conexión MCP están pendientes.', module: 'Proyectos → Planos', scope: 'Proyecto · referencia de enlace', keywords: 'modelo dibujo cad vincular', logo: '/brand/planos/integraciones/rayon.avif' },
    { id: 'sketchup', name: 'SketchUp', description: 'Asocia un modelo 3D de SketchUp a un proyecto.', detail: 'Pendiente de definir una modalidad de archivo o enlace y validar qué visor puede utilizarse.', module: 'Proyectos → Documentos y Planos', scope: 'Proyecto', keywords: '3d modelo skp trimble', logo: '/brand/integraciones/sketchup.svg' },
    { id: 'revit', name: 'Revit', description: 'Asocia un modelo BIM y conserva la referencia a su revisión.', detail: 'Pendiente de reutilizar la autorización de Autodesk y comprobar qué revisiones se pueden consultar.', module: 'Proyectos → Planos', scope: 'Proyecto', keywords: 'bim rvt aps autodesk', logo: '/brand/integraciones/revit.svg' },
  ] },
  { id: 'ia', label: 'Inteligencia artificial', entries: [
    { id: 'openai', name: 'OpenAI / ChatGPT', description: 'Utiliza las funciones autorizadas del Secretario.', detail: 'El Taller configura el servicio. El acceso depende de la función habilitada y de los permisos del estudio y del módulo. En esta versión de pruebas no se ha verificado el servicio remoto.', module: 'Secretario', scope: 'Servicio administrado', keywords: 'chat gpt ia asistente secretario', logo: '/brand/integraciones/openai.svg' },
    { id: 'anthropic', name: 'Anthropic / Claude', description: 'Proveedor previsto para el Secretario.', detail: 'Pendiente de habilitar Claude para el Secretario y documentar los datos enviados y el permiso requerido en cada acción.', module: 'Secretario', scope: 'Servicio administrado', keywords: 'claude ia asistente', logo: '/brand/integraciones/anthropic.svg' },
  ] },
  { id: 'automatizaciones', label: 'Automatización y API', entries: [
    { id: 'make', name: 'Make', description: 'Usa eventos verificados de Moderno en escenarios de Make.', detail: 'Pendiente de publicar y probar eventos de proyecto para escenarios autorizados.', module: 'Automatizaciones', scope: 'Estudio', keywords: 'integromat automatización webhooks', logo: '/brand/integraciones/make.svg' },
    { id: 'zapier', name: 'Zapier', description: 'Combina desencadenantes y acciones de Moderno con otras aplicaciones.', detail: 'Pendiente de publicar y verificar el catálogo de desencadenantes y acciones.', module: 'Automatizaciones', scope: 'Estudio', logo: '/brand/integraciones/zapier.svg' },
    { id: 'webhooks', name: 'Webhooks / API de Moderno', description: 'Envía eventos como «Tarea completada» o «Visita registrada» a un destino autorizado.', detail: 'Pendiente de configurar destinos por estudio, firmar eventos y comprobar entregas de prueba.', module: 'Automatizaciones · Tareas y Diario de obra', scope: 'Estudio', keywords: 'api webhooks tareas visita eventos', logo: '/brand/moderno_app_simbolo_negro.svg' },
  ] },
  { id: 'captura', label: 'Extensiones', entries: [
    { id: 'clipper', name: 'Chrome Product Clipper', description: 'Revisa una captura de producto y elige Biblioteca o una lista de compra como destino.', detail: 'La importación web desde URL está desarrollada. Moderno Prueba requiere preparar su almacenamiento y su pasarela. La extensión Chrome y su instalación siguen planificadas.', module: 'Oficina → Productos y Proyectos → Compras', scope: 'Estudio · destino autorizado', keywords: 'chrome extensión productos proveedor fotografía biblioteca url', logo: '/brand/integraciones/chrome.svg' },
  ] },
];

export const integrations = categories.flatMap(category => category.entries);

function normalized(value: string) {
  return value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLocaleLowerCase('es');
}

export function filterIntegrations(query: string, type: string) {
  const terms = normalized(query).trim().split(/\s+/).filter(Boolean);
  return categories.filter(category => type === 'all' || type === category.id).flatMap(category => {
    const entries = category.entries.filter(entry => {
      const text = normalized([entry.name, entry.description, entry.module, entry.keywords].filter(Boolean).join(' '));
      return terms.every(term => text.includes(term));
    });
    return entries.length ? [{ ...category, entries }] : [];
  });
}

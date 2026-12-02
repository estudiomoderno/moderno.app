import type { JSONContent } from '@tiptap/core';
import { blankContent, type Contact, type Context, type Project } from './types';

export type Template = {
  id: string;
  name: string;
  kind: string;
  description: string;
  legal?: boolean;
  sections: [string, string][];
};

export const templates: Template[] = [
  { id: 'interiorismo', name: 'Contrato de servicios de interiorismo', kind: 'Contrato', description: 'Define el alcance, las entregas y los honorarios de un encargo de interiorismo.', legal: true, sections: [
    ['Objeto del encargo', 'El estudio y el cliente desean definir los servicios de interiorismo para {{proyecto}} en {{direccion_proyecto}}. Describir estancias, alcance y exclusiones.'],
    ['Entregas y revisiones', 'Detallar las fases, entregables, plazos estimados y revisiones incluidas.'],
    ['Honorarios y conformidad', 'Completar importes, impuestos, pagos, cambios de alcance y conformidad de las partes.'],
  ] },
  { id: 'arquitectura', name: 'Contrato de servicios de arquitectura o diseño', kind: 'Contrato', description: 'Organiza las fases, responsabilidades y condiciones de un servicio de arquitectura o diseño.', legal: true, sections: [
    ['Identificación del encargo', 'Definir los servicios acordados para {{proyecto}} y los intervinientes.'],
    ['Alcance y documentación', 'Indicar fases y documentación a entregar. Identificar responsabilidades, autorizaciones y exclusiones.'],
    ['Calendario y condiciones', 'Completar fechas, honorarios, revisiones y procedimiento para aprobar cambios.'],
  ] },
  { id: 'encargo', name: 'Hoja de encargo profesional', kind: 'Hoja de encargo', description: 'Recoge los servicios encargados, los honorarios y la conformidad del cliente.', legal: true, sections: [
    ['Identificación del encargo', '{{estudio}} · {{cliente}} · {{proyecto}}. Identificar a las partes y describir el objeto.'],
    ['Servicios y honorarios', 'Detallar el alcance, los entregables, el calendario y las condiciones económicas.'],
    ['Conformidad', 'Completar la fecha y las condiciones de aceptación de las partes.'],
  ] },
  { id: 'propuesta', name: 'Propuesta comercial', kind: 'Propuesta', description: 'Presenta los objetivos, el alcance, la inversión y los próximos pasos del proyecto.', sections: [
    ['Objetivos', 'Describir los objetivos de {{proyecto}} y las necesidades de {{cliente}}.'],
    ['Alcance y plan de trabajo', 'Detallar fases, prestaciones, entregables y plazos previstos.'],
    ['Inversión y próximos pasos', 'Indicar importe, impuestos, validez, condiciones y pasos para aceptar la propuesta.'],
  ] },
  { id: 'reunion', name: 'Acta de reunión', kind: 'Acta', description: 'Registra asistentes, puntos tratados, acuerdos y fechas de seguimiento.', sections: [
    ['Fecha y asistentes', '{{fecha}} · {{proyecto}}. Añadir asistentes y lugar.'],
    ['Puntos tratados', 'Registrar los puntos revisados y la documentación utilizada.'],
    ['Acuerdos y seguimiento', 'Anotar acuerdos, responsables y fechas de seguimiento.'],
  ] },
  { id: 'visita', name: 'Acta de visita de obra', kind: 'Acta', description: 'Documenta las comprobaciones, incidencias y acciones acordadas durante una visita de obra.', sections: [
    ['Visita', '{{fecha}} · {{proyecto}} · {{direccion_proyecto}}. Indicar asistentes y motivo.'],
    ['Comprobaciones e incidencias', 'Registrar el estado observado, las incidencias y las referencias de los archivos adjuntos.'],
    ['Acciones acordadas', 'Identificar responsables, plazos y próxima visita.'],
  ] },
  { id: 'autorizacion', name: 'Autorización de trabajos', kind: 'Autorización', description: 'Recoge el alcance, los responsables y la vigencia de una autorización de trabajos.', legal: true, sections: [
    ['Trabajos sujetos a autorización', 'Identificar los trabajos, la localización, el alcance y las condiciones de {{proyecto}}.'],
    ['Vigencia y conformidad', 'Completar fecha, límites, responsables y conformidad expresa de las partes.'],
  ] },
  { id: 'proveedores', name: 'Acuerdo con proveedores', kind: 'Acuerdo', description: 'Detalla suministros o servicios, entregas y condiciones acordadas con un proveedor.', legal: true, sections: [
    ['Suministro o prestación', 'Detallar proveedor, pedido, especificaciones y entregas acordadas.'],
    ['Condiciones', 'Completar precios, impuestos, plazos, recepción, incidencias y conformidad.'],
  ] },
  { id: 'carta', name: 'Carta profesional', kind: 'Carta', description: 'Prepara una comunicación formal con destinatario, asunto y referencia.', sections: [
    ['Destinatario', '{{cliente}} · {{direccion_cliente}} · {{correo_cliente}}'],
    ['Asunto', 'Indicar el motivo de la comunicación y la referencia {{referencia}}.'],
    ['Comunicación', 'Redactar el mensaje y el cierre. {{estudio}} · {{fecha}}.'],
  ] },
  { id: 'blanco', name: 'Documento en blanco', kind: 'Documento', description: 'Empieza con una página en blanco.', sections: [] },
];

export const legalNotice = 'Borrador pendiente de revisión profesional';
export function fieldValues(context: Context, contact?: Contact, project?: Project) {
  return {
    estudio: context.study.name, nif_estudio: context.study.taxId, direccion_estudio: context.study.address, correo_estudio: context.study.email,
    cliente: contact?.name, nif_cliente: contact?.taxId, direccion_cliente: contact?.address, correo_cliente: contact?.email,
    proyecto: project?.name, direccion_proyecto: project?.address, referencia: project?.reference,
    fecha: new Intl.DateTimeFormat('es-ES').format(new Date()),
  };
}

export function mergeFields(node: JSONContent, values: ReturnType<typeof fieldValues>): JSONContent {
  const text = node.text?.replace(/\{\{([a-z_]+)\}\}/g, (original, key) => values[key as keyof typeof values] || original);
  return { ...node, ...(text !== undefined ? { text } : {}), ...(node.content ? { content: node.content.map(child => mergeFields(child, values)) } : {}) };
}

export function templateContent(template: Template): JSONContent {
  if (template.id === 'blanco') return blankContent;
  const paragraph = (text: string): JSONContent => ({ type: 'paragraph', content: [{ type: 'text', text }] });
  const title = (text: string, level: number): JSONContent => ({ ...paragraph(text), type: 'heading', attrs: { level } });
  return { type: 'doc', content: [
    title(template.name, 1),
    ...(template.legal ? [paragraph(legalNotice)] : []),
    paragraph('{{estudio}} · {{fecha}}'),
    ...template.sections.flatMap(([label, text]) => [title(label, 2), paragraph(text)]),
  ] };
}

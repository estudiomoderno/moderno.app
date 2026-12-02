import { recoveryStore } from './recovery';
import { documentStore, DocumentConflict } from './store';
import { snapshot, type Context, type DocumentContent, type Folder, type OfficeDocument, type Version } from './types';

type EncodedOriginal = { name: string; data: string; warnings: string[] };
type CloudRecord = Omit<OfficeDocument, 'original'> & { original?: EncodedOriginal | null };
export type DocumentSummary = Omit<OfficeDocument, 'content' | 'layout' | 'original'> & { heading?: string; hasOriginal: boolean };

export function summarize(record: OfficeDocument): DocumentSummary {
  const { content, layout: _layout, original, ...metadata } = record;
  const first = content.content?.[0];
  return { ...metadata, hasOriginal: !!original, heading: first?.type === 'heading' ? first.content?.[0]?.text : undefined };
}

async function encodeOriginal(original: NonNullable<OfficeDocument['original']>): Promise<EncodedOriginal> {
  const data = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',', 2)[1] || '');
    reader.onerror = () => reject(Error('No se pudo leer el DOCX original.'));
    reader.readAsDataURL(original.file);
  });
  return { name: original.name, data, warnings: original.warnings };
}

function decodeRecord(record: CloudRecord): OfficeDocument {
  const { original, ...document } = record;
  if (!original) return document;
  const file = new Blob([Uint8Array.from(atob(original.data), byte => byte.charCodeAt(0))],
    { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
  return { ...document, original: { name: original.name, warnings: original.warnings, file } };
}

export function repositoryFor(context: Context) {
  if (!context.cloud) {
    const local = documentStore(context.owner, context.valid);
    return { ...local, recovery: null, list: async () => {
      const rows = await local.list();
      return { ...rows, documents: rows.documents.map(summarize) };
    } };
  }
  const { cloud, valid, owner } = context;
  const assertValid = () => { if (!valid()) throw Error('Ha cambiado la sesión de Documentos.'); };
  async function call<T>(procedure: string, parameters: Record<string, unknown> = {}) {
    assertValid();
    const { data, error } = await cloud.call(procedure, { p_estudio: cloud.study, ...parameters });
    assertValid();
    if (error?.code === '40001') throw new DocumentConflict();
    if (error?.code === '42501') throw Error('Tu cuenta ya no puede acceder a este documento o proyecto.');
    if (error?.code === '23505') throw Error('Ya existe una carpeta con ese nombre.');
    if (error?.code === '23514' || error?.code === '413') throw Error('El documento supera el tamaño permitido. Conserva una copia antes de reducir su tamaño.');
    if (error) throw Error('No se pudo conectar con Documentos en Moderno Prueba.');
    return data as T;
  }
  return {
    recovery: recoveryStore(owner, valid),
    list: () => call<{ documents: DocumentSummary[]; folders: Folder[] }>('office_documents_list'),
    async read(id: string) {
      const data = await call<CloudRecord | null>('office_document_read', { p_id: id });
      if (!data) throw Error('El documento ya no está disponible.');
      return decodeRecord(data);
    },
    versions: (id: string) => call<Version[]>('office_document_versions', { p_id: id }),
    async createFolder(folder: Folder) {
      await call('office_document_folder', { p_id: folder.id, p_name: folder.name });
    },
    async save(record: OfficeDocument, manual = false) {
      const body: DocumentContent = { ...snapshot(record), name: record.name.trim() || 'Documento sin título' };
      if (new Blob([JSON.stringify(body)]).size > 24 * 1024 * 1024) throw Error('El documento supera el tamaño permitido.');
      const original = record.revision === 0 && record.original ? await encodeOriginal(record.original) : null;
      const metadata = await call<Pick<OfficeDocument, 'revision' | 'updated' | 'checkpoint'>>('office_document_save', {
        p_id: record.id, p_revision: record.revision, p_body: body, p_original: original, p_checkpoint: manual,
      });
      return { ...record, ...body, ...metadata };
    },
  };
}

import { snapshot, type Folder, type OfficeDocument, type Version } from './types';

const name = 'moderno-office-documents';
const interval = 3 * 60_000;
type Store = 'documents' | 'folders' | 'versions';
type Keyed<T> = T & { key: [string, string | number]; owner: string; recordId?: string };

function connect() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(name, 1);
    request.onupgradeneeded = () => {
      for (const table of ['documents', 'folders', 'versions']) {
        const store = request.result.createObjectStore(table, { keyPath: 'key' });
        store.createIndex('owner', 'owner');
        if (table === 'versions') store.createIndex('document', ['owner', 'recordId']);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(new Error('El almacenamiento de documentos no está disponible en este navegador.'));
    request.onblocked = () => reject(new Error('Cierra otras pestañas de Moderno.app para abrir Documentos.'));
  });
}

function result<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

function completed(transaction: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onabort = () => reject(transaction.error ?? new Error('No se pudo guardar el documento.'));
  });
}

function unpack<T>({ key: _key, owner: _owner, recordId: _recordId, ...value }: Keyed<T>): T {
  return value as T;
}

export class DocumentConflict extends Error {
  constructor() {
    super('Otra pestaña ha guardado una versión más reciente. Guarda tu edición como copia o vuelve a abrir el documento.');
  }
}

export function documentStore(owner: string, valid: () => boolean) {
  async function transaction<T>(tables: Store[], mode: IDBTransactionMode, work: (tx: IDBTransaction) => Promise<T>) {
    if (!valid()) throw Error('Vuelve a entrar en tu estudio para abrir Documentos.');
    const db = await connect();
    try {
      if (!valid()) throw Error('Ha cambiado la sesión de Documentos.');
      const tx = db.transaction(tables, mode);
      const done = completed(tx);
      done.catch(() => {});
      try {
        const value = await work(tx);
        await done;
        if (!valid()) throw Error('Ha cambiado la sesión de Documentos.');
        return value;
      } catch (error) {
        try { tx.abort(); } catch {}
        throw error;
      }
    } finally { db.close(); }
  }

  return {
    list: () => transaction(['documents', 'folders'], 'readonly', async tx => {
      const [documents, folders] = await Promise.all([
        result<Keyed<OfficeDocument>[]>(tx.objectStore('documents').index('owner').getAll(owner)),
        result<Keyed<Folder>[]>(tx.objectStore('folders').index('owner').getAll(owner)),
      ]);
      return { documents: documents.map(unpack).sort((a, b) => b.updated - a.updated), folders: folders.map(unpack) };
    }),
    read: (id: string) => transaction(['documents'], 'readonly', async tx => {
      const row = await result<Keyed<OfficeDocument> | undefined>(tx.objectStore('documents').get([owner, id]));
      if (!row) throw Error('El documento ya no está disponible.');
      return unpack(row);
    }),
    versions: (id: string) => transaction(['versions'], 'readonly', async tx => {
      const rows = await result<Keyed<Version>[]>(tx.objectStore('versions').index('document').getAll([owner, id]));
      return rows.map(unpack).sort((a, b) => b.revision - a.revision);
    }),
    createFolder: (folder: Folder) => transaction(['folders'], 'readwrite', async tx => {
      await result(tx.objectStore('folders').add({ ...folder, owner, key: [owner, folder.id] }));
    }),
    save: (record: OfficeDocument, manual = false) => transaction(['documents', 'versions'], 'readwrite', async tx => {
      const docs = tx.objectStore('documents');
      const key = [owner, record.id];
      const current: Keyed<OfficeDocument> | undefined = await result(docs.get(key));
      if ((current?.revision ?? 0) !== record.revision) throw new DocumentConflict();
      if (!valid()) throw Error('Ha cambiado la sesión de Documentos.');
      const updated = Date.now();
      const checkpoint = manual || !current || updated - current.checkpoint >= interval;
      const next = { ...record, name: record.name.trim() || 'Documento sin título', updated,
        revision: record.revision + 1, checkpoint: checkpoint ? updated : current.checkpoint };
      await result(docs.put({ ...next, key, owner }));
      if (checkpoint) {
        await result(tx.objectStore('versions').add({ key: [owner, record.id, next.revision], owner,
          recordId: record.id, revision: next.revision, saved: updated, snapshot: snapshot(next) }));
      }
      return next;
    }),
  };
}

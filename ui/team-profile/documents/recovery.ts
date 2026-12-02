import type { OfficeDocument } from './types';

export type Recovery = { key: string; record: OfficeDocument };

// A separate IndexedDB holds only edits still awaiting cloud acknowledgement.
export function recoveryStore(owner: string, valid: () => boolean) {
  function transact<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>) {
    return new Promise<T>((resolve, reject) => {
      if (!valid()) { reject(Error('Ha cambiado la sesión de Documentos.')); return; }
      const open = indexedDB.open('moderno-office-recovery-prueba', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('drafts', { keyPath: ['owner', 'key'] }).createIndex('owner', 'owner');
      open.onblocked = () => reject(Error('Cierra otras pestañas para conservar la recuperación local.'));
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        if (!valid()) { db.close(); reject(Error('Ha cambiado la sesión de Documentos.')); return; }
        const transaction = db.transaction('drafts', mode);
        transaction.onabort = () => { db.close(); reject(transaction.error ?? Error('No se pudo conservar la recuperación local.')); };
        try {
          const request = work(transaction.objectStore('drafts'));
          transaction.oncomplete = () => {
            db.close();
            if (valid()) resolve(request.result);
            else reject(Error('Ha cambiado la sesión de Documentos.'));
          };
        } catch (error) {
          transaction.abort();
          db.close();
          reject(error);
        }
      };
    });
  }
  return {
    list: () => transact<Recovery[]>('readonly', store => store.index('owner').getAll(owner)),
    write: (key: string, record: OfficeDocument) => transact('readwrite', store => store.put({ owner, key, record })),
    clear: (key: string) => transact('readwrite', store => store.delete([owner, key])),
  };
}

export type Anchor = { documentId: string; page: number; x: number; y: number }
export type Plan = { id: string; name: string; floor: string; revision: string; format: 'PDF' | 'DXF'; file?: Blob }
export type Purchase = { id: string; name: string; room: string; quantity: number; unit: string; status: string; owner: string; date: string; anchor?: Anchor }
export type Visit = { id: string; name: string; date: string; documentId: string; page: number }
export type Observation = { id: string; visitId: string; name: string; text: string; room: string; status: string; owner: string; date: string; purchaseId: string; taskId: string; anchor?: Anchor; photo?: { name: string; file: Blob } }
export type Annotation = { id: string; name: string; text: string; anchor: Anchor }
export type Layer = 'purchases' | 'visits' | 'annotations'
export type Trial = { documents: Plan[]; documentId: string; page: number; layers: Record<Layer, boolean>; purchases: Purchase[]; visits: Visit[]; observations: Observation[]; annotations: Annotation[] }
export const floors = ['Planta baja', 'Planta primera']
export const rooms = ['Vestíbulo', 'Salón', 'Cocina', 'Dormitorio', 'Baño', 'Estudio']
export const purchaseStatuses = ['Pendiente', 'Pedido', 'Recibido']
export const observationStatuses = ['Abierta', 'En revisión', 'Resuelta']
export const units = ['ud', 'm²', 'ml']
export const tasks = [{ id: 'medir', name: 'Comprobar medidas en obra' }, { id: 'acabados', name: 'Revisar acabados' }]
export const today = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid' }).format(new Date())
const exampleId = 'casa-lirio'
function anchor(x: number, y: number, page = 1): Anchor {
  return { documentId: exampleId, page, x, y }
}
export function example(): Trial {
  return {
    documents: [{ id: exampleId, name: 'Plano de distribución.pdf', floor: '', revision: 'R02', format: 'PDF' }],
    documentId: exampleId,
    page: 1,
    layers: { purchases: true, visits: true, annotations: true },
    purchases: [
      { id: 'sofa', name: 'Sofá modular', room: 'Salón', quantity: 1, unit: 'ud', status: 'Pedido', owner: 'Lucía Vega', date: '2026-12-01', anchor: anchor(.35, .39) },
      { id: 'lampara', name: 'Lámpara colgante', room: 'Cocina', quantity: 2, unit: 'ud', status: 'Pendiente', owner: 'Daniel Ruiz', date: '2026-12-03', anchor: anchor(.68, .38) },
      { id: 'mueble', name: 'Mueble de lavabo', room: 'Baño', quantity: 1, unit: 'ud', status: 'Recibido', owner: 'Lucía Vega', date: '2026-12-02', anchor: anchor(.69, .36, 2) },
      { id: 'alfombra', name: 'Alfombra de entrada', room: 'Vestíbulo', quantity: 1, unit: 'ud', status: 'Pendiente', owner: 'Daniel Ruiz', date: '2026-12-04' },
    ],
    visits: [{ id: 'visita-inicial', name: 'Replanteo de instalaciones', date: '2026-12-01', documentId: exampleId, page: 1 }],
    observations: [{
      id: 'paso', visitId: 'visita-inicial', name: 'Comprobar paso junto al sofá',
      text: 'Medir el paso entre el sofá y la puerta antes de aprobar la colocación.',
      room: 'Salón', status: 'Abierta', owner: 'Lucía Vega', date: '2026-12-01',
      purchaseId: 'sofa', taskId: 'medir', anchor: anchor(.44, .54),
    }],
    annotations: [{ id: 'nota', name: 'Acceso de obra', text: 'Mantener libre el acceso principal durante la visita.', anchor: anchor(.48, .77) }],
  }
}

let database: Promise<IDBDatabase> | undefined
function trialDatabase() {
  return database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open('moderno-prueba-vista-proyecto', 1)
    request.onupgradeneeded = () => request.result.createObjectStore('trial')
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    request.onblocked = () => reject(new Error('Cierra las otras pestañas de la prueba y vuelve a abrirla.'))
  })
}

export async function recoverTrial(scope: string): Promise<Trial> {
  const db = await trialDatabase()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('trial')
    const request = transaction.objectStore('trial').get(scope)
    request.onsuccess = () => resolve(request.result ?? example())
    request.onerror = () => reject(request.error)
  })
}

export async function saveTrial(scope: string, update: (current: Trial) => Trial): Promise<Trial> {
  const db = await trialDatabase()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('trial', 'readwrite')
    const store = transaction.objectStore('trial')
    const request = store.get(scope)
    let next: Trial
    request.onsuccess = () => {
      try {
        next = update(request.result ?? example())
        store.put(next, scope)
      } catch (error) {
        reject(error)
        transaction.abort()
      }
    }
    transaction.oncomplete = () => resolve(next)
    transaction.onabort = () => reject(transaction.error ?? new Error('El guardado se ha interrumpido.'))
    transaction.onerror = () => reject(transaction.error)
  })
}

export function formattedDate(date: string) {
  return date ? new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(date + 'T12:00:00Z')) : 'Sin fecha'
}

export type Anchor = { documentId: string; page: number; x: number; y: number }
export type Reference = Anchor & { id: string }
export type Area = { x: number; y: number; width: number; height: number }
export const fullArea: Area = { x: 0, y: 0, width: 1, height: 1 }
export const exampleArea: Area = { x: .175, y: .205, width: .66, height: .61 }
export type Plan = { id: string; name: string; floor: string; revision: string; format: 'PDF' | 'DXF'; file?: Blob }
export type Purchase = { id: string; name: string; room: string; quantity: number; unit: string; status: string; owner: string; date: string; anchor?: Anchor; references?: Reference[]; roomId?: number; sectionId?: string; item?: NativeItem }
export type Visit = { id: string; name: string; date: string; documentId: string; page: number }
export type Observation = { id: string; visitId: string; name: string; text: string; room: string; status: string; owner: string; date: string; purchaseId: string; taskId: string; anchor?: Anchor; photo?: { name: string; file: Blob } }
export type Annotation = { id: string; name: string; text: string; anchor: Anchor }
export type Layer = 'base' | 'purchases' | 'tasks' | 'visits' | 'annotations'
export type NativeItem = { id: string | number; name: string; qty?: number | string; price?: number; unit?: string; status?: string; img?: string; [key: string]: unknown }
type NativeSection = { id: string; name: string; items: NativeItem[]; [key: string]: unknown }
export type NativeRoom = { id: number; name: string; sections: NativeSection[]; [key: string]: unknown }
export type NativeTask = { id: string | number; title: string; col: string; [key: string]: unknown }
export type NativeProject = { id: number; name: string; rooms: NativeRoom[]; tasks: NativeTask[]; [key: string]: unknown }
export type NativeSnapshot = { project: NativeProject; entries: unknown[]; quotes: unknown[]; invoices: unknown[]; library: unknown[] }
export const nativeProjectId = 9002
export const references = (item: Purchase): Reference[] => item.references ?? (item.anchor ? [{ ...item.anchor, id: 'principal' }] : [])
export const frameKey = (documentId: string, page: number) => documentId + ':' + page
export const layerDefaults = { base: true, purchases: true, tasks: true, visits: true, annotations: true }
export const initialLocks = { base: true, purchases: false, tasks: false, visits: false, annotations: false }

export type Trial = { documents: Plan[]; documentId: string; page: number; layers: Record<Layer, boolean>; purchases: Purchase[]; visits: Visit[]; observations: Observation[]; annotations: Annotation[]; locked?: Record<Layer, boolean>; grid?: boolean; crops?: Record<string, { area: Area; full: boolean }>; cadHidden?: Record<string, string[]>; native?: NativeSnapshot; taskAnchors?: Record<string, Anchor> }
export const floors = ['Planta baja', 'Planta primera']
export const rooms = ['Vestíbulo', 'Salón', 'Cocina', 'Dormitorio', 'Baño', 'Estudio']
export const purchaseStatuses = ['Pendiente', 'Propuesto', 'Aprobado', 'Comprado', 'En Tránsito', 'Instalado', 'Pedido', 'Recibido']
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
    layers: layerDefaults,
    locked: initialLocks,
    taskAnchors: { medir: anchor(.54, .62), acabados: anchor(.63, .51, 2) },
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

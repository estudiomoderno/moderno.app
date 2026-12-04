export type Anchor = { documentId: string; page: number; x: number; y: number }
export type Reference = Anchor & { id: string }
export type Area = { x: number; y: number; width: number; height: number }
export const fullArea: Area = { x: 0, y: 0, width: 1, height: 1 }
export const exampleArea: Area = { x: .175, y: .205, width: .66, height: .61 }
export type Plan = { id: string; name: string; floor: string; revision: string; series?: string; format: 'PDF' | 'DXF'; file?: Blob }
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
export const demoProjects = [
  { id: exampleId, nativeId: 9002, code: 'PR-0001', name: 'Casa Lirio', document: 'Plano de distribución.pdf', revision: 'R02', purchase: 'Sofá modular', price: 980, room: 'Salón' },
  { id: 'estudio-alamo', nativeId: 9003, code: 'PR-0002', name: 'Estudio Álamo', document: 'Plano del estudio.pdf', revision: 'R01', purchase: 'Mesa de trabajo', price: 480, room: 'Estudio' },
  { id: 'casa-mirador', nativeId: 9004, code: 'PR-0003', name: 'Reforma de la Casa del Mirador', document: 'Plano de accesos.pdf', revision: 'R03', purchase: 'Banco de entrada', price: 260, room: 'Vestíbulo' },
  { id: 'vivienda-jacaranda', nativeId: 9005, code: 'PR-0004', name: 'Vivienda Jacaranda', document: 'Plano de mobiliario.pdf', revision: 'R02', purchase: 'Mesa de comedor', price: 620, room: 'Salón' },
  { id: 'local-olivo', nativeId: 9006, code: 'PR-0005', name: 'Local comercial Plaza del Olivo', document: 'Plano del local.pdf', revision: 'R01', purchase: 'Estantería de exposición', price: 310, room: 'Salón' },
  { id: 'apartamento-patio', nativeId: 9007, code: 'PR-0006', name: 'Apartamento Luz de Patio', document: 'Plano de iluminación.pdf', revision: 'R04', purchase: 'Lámpara de sobremesa', price: 95, room: 'Dormitorio' },
]
export type DemoProject = typeof demoProjects[number]

export function projectScope(scope: string, project: DemoProject) {
  // Keep the existing Casa Lirio trial available after upgrading.
  return project.id === exampleId ? scope : JSON.stringify([scope, project.id])
}

function anchor(x: number, y: number, page = 1): Anchor {
  return { documentId: exampleId, page, x, y }
}
export function example(project = demoProjects[0]): Trial {
  if (project.id !== exampleId) {
    const point = (x: number, y: number): Anchor => ({ documentId: project.id, page: 1, x, y })
    const documents: Plan[] = [{ id: project.id, name: project.document, floor: '', revision: project.revision, format: 'PDF' }]
    if (project.id === 'estudio-alamo') {
      documents[0].series = project.id
      documents.push({ ...documents[0], id: project.id + '-r00', revision: 'R00' })
    }
    return {
      documents, documentId: project.id, page: 1, layers: layerDefaults, locked: initialLocks,
      purchases: [{
        id: project.id + '-compra', name: project.purchase, room: project.room, quantity: 2, unit: 'ud', status: 'Pendiente',
        owner: 'Daniel Ruiz', date: '2026-12-02', anchor: point(.47, .44),
        item: { id: project.id + '-compra', name: project.purchase, price: project.price },
      }],
      visits: [{ id: 'visita-inicial', name: 'Visita de replanteo', date: '2026-12-02', documentId: project.id, page: 1 }],
      observations: [], annotations: [], taskAnchors: { medir: point(.54, .62) },
    }
  }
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

export async function recoverTrial(scope: string, project: DemoProject): Promise<Trial> {
  const db = await trialDatabase()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('trial')
    const request = transaction.objectStore('trial').get(scope)
    request.onsuccess = () => resolve(request.result ?? example(project))
    request.onerror = () => reject(request.error)
  })
}

export async function saveTrial(scope: string, project: DemoProject, update: (current: Trial) => Trial): Promise<Trial> {
  const db = await trialDatabase()
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('trial', 'readwrite')
    const store = transaction.objectStore('trial')
    const request = store.get(scope)
    let next: Trial
    request.onsuccess = () => {
      try {
        next = update(request.result ?? example(project))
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

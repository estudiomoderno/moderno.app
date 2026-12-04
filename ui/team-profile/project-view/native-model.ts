import { rooms, tasks, type DemoProject, type NativeRoom, type NativeSnapshot, type Purchase, type Trial } from './model'

const statuses: Record<string, string> = { Pedido: 'Comprado', Recibido: 'Instalado' }
const prices: Record<string, number> = { sofa: 980, lampara: 120, mueble: 392, alfombra: 86 }
const people = ['Lucía Vega', 'Daniel Ruiz']

function baseRooms(): NativeRoom[] {
  return rooms.map((name, index) => ({
    id: 9200 + index, name, kind: 'estancia', created: '2026-12-01',
    sections: [{ id: 'general-' + index, name: 'General', items: [] }],
  }))
}

export function nativeSnapshot(trial: Trial, project: DemoProject): NativeSnapshot {
  const clean: NativeSnapshot = trial.native ? structuredClone(trial.native) : {
    project: {
      id: project.nativeId, name: project.name, num: project.code, brand: 'cm', client: 'Cliente ficticio', status: 'En progreso',
      rooms: baseRooms(), files: [], pres: [], events: [], links: { drive: '', rayon: '' },
      tasks: tasks.map((task, index) => ({ id: task.id, title: task.name, col: index ? 'prog' : 'pend', type: 'Diseño', who: [people[index]], subs: [], comments: [], files: [] })),
    },
    entries: [], quotes: [], invoices: [], library: [],
  }
  for (const room of clean.project.rooms) for (const section of room.sections) section.items = []
  for (const purchase of trial.purchases) {
    let room = clean.project.rooms.find(row => (purchase.roomId == null || row.id === purchase.roomId) && row.name === purchase.room)
      ?? clean.project.rooms.find(row => row.name === purchase.room)
    if (!room) {
      room = { id: Date.now() + clean.project.rooms.length, name: purchase.room, kind: 'estancia', sections: [] }
      clean.project.rooms.push(room)
    }
    const section = room.sections.find(row => row.id === purchase.sectionId) ?? room.sections[0]
      ?? { id: 'general-' + room.id, name: 'General', items: [] }
    if (!room.sections.includes(section)) room.sections.push(section)
    section.items.push({
      price: prices[purchase.id] ?? 0, sku: '', supplier: 'Proveedor ficticio', ...purchase.item,
      id: purchase.id, name: purchase.name, qty: purchase.quantity, unit: purchase.unit,
      status: statuses[purchase.status] ?? purchase.status,
    })
  }
  return clean
}

export function mergeNative(trial: Trial, snapshot: NativeSnapshot): Trial {
  const previous = new Map(trial.purchases.map(purchase => [purchase.id, purchase]))
  const purchases = snapshot.project.rooms.flatMap(room => room.sections.flatMap(section => section.items.map(item => {
    const id = String(item.id)
    const old = previous.get(id)
    const purchase: Purchase = {
      ...old, id, name: item.name, room: room.name, quantity: Number(item.qty ?? 1), unit: item.unit || 'ud',
      status: item.status || 'Pendiente', owner: old?.owner || '', date: old?.date || '',
      roomId: room.id, sectionId: section.id, item,
    }
    return purchase
  })))
  // Keep the native list structure and project tools. Purchase rows live only in purchases.
  const native = structuredClone(snapshot)
  for (const room of native.project.rooms) for (const section of room.sections) section.items = []
  return { ...trial, purchases, native }
}

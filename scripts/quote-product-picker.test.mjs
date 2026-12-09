import { readFileSync } from 'node:fs'
import { runInNewContext } from 'node:vm'
import test from 'node:test'
import assert from 'node:assert/strict'
import ModernoSpec from '../app/specifications.js'
import ModernoCatalog from '../app/catalog-core.js'

const source = [ '../app/project-quotes.js', '../app/quote-product-picker.js' ].map(file => readFileSync(new URL(file, import.meta.url), 'utf8')).join('\n')
const plain = value => JSON.parse(JSON.stringify(value))

function fixture() {
  const task = { id: 'item', name: 'Puertas dobles', sku: 'REF-001', qty: 2, unit: 'ud', price: 121, cost: 59,
    material: 'Roble', finish: 'Mate', color: 'Arena', note: 'Privada', img: '/brand/illustrations/nuevo-producto.webp' }
  const another = { ...task, id: 'capture', name: 'Lámpara', sku: 'REF-002', qty: 1, price: 60.5,
    capture: { fields: { price: { value: '60.50' }, currency: { value: 'EUR' } }, variant: { verified: true }, tax: { status: 'included' } },
    review: { useSourcePrice: true } }
  const project = { id: 8, name: 'Proyecto ficticio', num: 'PR-8', brand: 'cm', rooms: [
    { id: 'obra-1', name: 'Dormitorio', sections: [{ name: 'General', items: [task, { ...task, id: 'hidden', hidden: true }] }] },
    { id: 'obra-2', name: 'Salón', sections: [{ name: 'General', items: [another, { ...task, id: 'alternative', alt: true }] }] },
  ] }
  const libraryProduct = { id: 'lib', name: 'Sofá ficticio', qty: 3, price: 242, cost: 110, unit: 'ud', cat: 'Mobiliario' }
  const catalogService = { id: -2, name: 'Instalación ficticia', code: 'SER-2', tipo: 'Servicio', cat: 'Instalaciones', price: 75, unit: 'm', brand: 'cm' }
  const draft = { kind: 'presupuesto', brand: 'cm', projectId: null, lines: [], legend: 'Datos del borrador', iva: { on: true, pct: 21 } }
  const state = { draft, view: 'presupuestos', qView: 'nuevo', brandFilter: 'all', sessionUser: { id: 'user' },
    account: { taxName: 'IVA', vat: 21, currency: 'EUR' }, projects: [project, { ...project, id: 9, status: 'Archivado' }, { ...project, id: 16, brand: 'privada' }],
    library: [libraryProduct, { ...libraryProduct, id: 'foreign', brand: 'privada', name: 'No autorizada' }], catalog: [catalogService] }
  let props, listener, restored = 0
  const messages = []
  const sandbox = { state, ESTUDIO_ID: 'test-study', ModernoSpec, ModernoCatalog, _accessRole: 'admin', _accessLoading: false, _accessAttempt: 1,
    queueMicrotask: callback => callback(), canView: () => true, draftEditing: () => state.qView === 'nuevo', wsVisible: brand => brand === 'cm', byBrand: records => records,
    unitLabel: unit => unit, taxNames: () => ['IVA'], fmt: amount => `${amount} €`, APP_LOCALE: () => 'es-ES',
    toast: message => messages.push(message), ModernoDocumentEditor: { refresh: () => restored++ },
    document: {
      addEventListener: (_, action) => { listener = action }, querySelector: () => ({}), activeElement: null,
      createElement: () => ({ dataset: {}, isConnected: false, remove() { this.isConnected = false } }),
      body: { append: element => { element.isConnected = true } },
    }, window: { ModernoProfileComponent: { mountQuoteProductPicker: () => ({ update(data) { props = data }, unmount() { props = null } }) } },
  }
  runInNewContext(source, sandbox)
  return { sandbox, task, another, project, libraryProduct, draft, messages, state, notify: () => listener(), refreshed: () => restored,
    open: mode => sandbox.ModernoQuoteProducts.open(mode), props: () => props }
}

test('project chooser stays inside the same draft, preserves private costs and copies source prices with VAT separated once', async () => {
  const f = fixture()
  f.open('project')
  assert.deepEqual(plain(f.props().projects.map(project => project.id)), ['8'])
  assert.throws(() => f.props().onProject('9'), /no está disponible/)
  assert.equal(f.draft.projectId, null)
  f.props().onProject('8')
  assert.equal(f.draft.projectId, 8)
  assert.equal(f.draft.legend, 'Datos del borrador')
  const props = f.props(), rows = plain(props.rows)
  assert.deepEqual(rows.map(row => [row.name, row.group, row.qty, row.unit, row.price, row.mode]), [
    ['Puertas dobles', 'Dormitorio', '2', 'ud', '121 €', null], ['Lámpara', 'Salón', '1', 'ud', '60.5 €', 'included'],
  ])
  assert.ok(rows.every(row => !Object.hasOwn(row, 'cost') && !JSON.stringify(row).includes('Privada')))
  await assert.rejects(props.onAdd(rows.map(row => row.id), null), /incluyen el impuesto/)
  assert.equal(f.draft.lines.length, 0)
  await props.onAdd(rows.map(row => row.id), 'included')
  assert.equal(f.props(), null)
  assert.equal(f.refreshed(), 2)
  assert.deepEqual(plain(f.draft.lines.map(line => [line.qty, line.unit, line.price, line.source.tax.mode])), [[2, 'ud', 100, 'included'], [1, 'ud', 50, 'included']])
  assert.equal(f.draft.lines[0].source.snapshot.finish, 'Mate')
  assert.equal(f.draft.lines[0].source.snapshot.price, 121)
  assert.equal(f.draft.lines[0].cost, 59)
  assert.equal(f.draft.lines[0].source.snapshot.cost, undefined)
  f.task.finish = 'Brillo'
  f.task.price = 242
  assert.equal(f.draft.lines[0].source.snapshot.finish, 'Mate')
  assert.equal(f.draft.lines[0].source.snapshot.price, 121)
  f.open('project')
  assert.ok(f.props().rows.every(row => row.disabled === 'Ya añadida'))
  await assert.rejects(f.props().onAdd([f.props().rows[0].id], 'included'), /ya está/)
  assert.equal(f.draft.lines.length, 2)
})

test('the same sheet shows authorized products and services, with catalog net prices and untouched source records', async () => {
  const f = fixture()
  const before = JSON.stringify([f.state.library, f.state.catalog])
  f.open('library')
  const props = f.props()
  assert.equal(props.title, 'Añadir desde biblioteca')
  assert.deepEqual(plain(props.rows.map(row => [row.name, row.group, row.mode])), [
    ['Sofá ficticio', 'Mobiliario', null], ['Instalación ficticia', 'Instalaciones', 'excluded'],
  ])
  await assert.rejects(props.onAdd([props.rows[0].id, props.rows[0].id], 'included'), /selección/)
  await props.onAdd(props.rows.map(row => row.id), 'included')
  assert.equal(JSON.stringify([f.state.library, f.state.catalog]), before)
  assert.deepEqual(plain(f.draft.lines.map(line => [line.qty, line.price, line.productSource?.tax.mode || line.catalogSource.tax.mode])), [[3, 200, 'included'], [1, 75, 'excluded']])
  assert.equal(f.draft.lines[0].productSource.snapshot.price, 242)
})

test('changed rows, role, project and study cannot add an old selection', async () => {
  const f = fixture()
  f.open('library')
  const { rows, onAdd } = f.props()
  f.libraryProduct.price = 1
  await assert.rejects(onAdd([rows[0].id], 'excluded'), /cambió/)
  f.sandbox.ESTUDIO_ID = 'other-test-study'
  f.notify()
  assert.equal(f.props(), null)
  await assert.rejects(onAdd([rows[1].id], null), /estudio ha cambiado/)
  f.sandbox._accessRole = 'colaborador'
  f.open('library')
  assert.equal(f.props(), null)
  assert.equal(f.draft.lines.length, 0)
  assert.equal(f.messages.at(-1), 'Necesitas permiso para añadir partidas al presupuesto.')
})

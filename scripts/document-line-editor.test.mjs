import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import { runInNewContext } from 'node:vm'
import ModernoCatalog from '../app/catalog-core.js'

const source = [ '../app/catalog-ui.js', '../app/document-line-editor.js' ]
  .map(file => readFileSync(new URL(file, import.meta.url), 'utf8')).join('\n')
const fields = {
  name: 'Instalación ficticia', cap: 'Instalaciones', desc: 'Acabado mate', qty: '2', unit: 'm',
  price: '75,50', cost: '38', provider: 'Industrial ficticio',
}

function fixture({ kind = 'factura', lines = [], views = ['facturas', 'presupuestos', 'biblioteca'] } = {}) {
  const view = kind === 'factura' ? 'facturas' : 'presupuestos'
  const draft = { kind, brand: 'cm', num: 23, lines }
  const state = { draft, view, fView: 'nuevo', qView: 'nuevo', portalAnon: null, clients: [], catalog: [], library: [] }
  const calls = { persist: 0, refresh: 0, copy: 0, sync: 0 }
  let props, host
  const sandbox = {
    state, ESTUDIO_ID: 'estudio-ficticio', _accessRole: 'admin', _accessLoading: false,
    canView: current => views.includes(current), wsVisible: brand => brand === 'cm', byBrand: records => records,
    draftEditing: () => (draft.kind === 'factura' && state.view === 'facturas' && state.fView === 'nuevo')
      || (draft.kind === 'presupuesto' && state.view === 'presupuestos' && state.qView === 'nuevo'),
    fileViewIdentity: () => `${sandbox.ESTUDIO_ID}:${sandbox._accessRole}:${state.portalAnon || ''}`,
    CAP_OTROS: 'Otros capítulos', UNITS: [['ud', 'ud'], ['m', 'm']], unitLabel: unit => unit,
    catCats: () => [], capGroups: () => [], lineCap: line => line?.cap || 'Otros capítulos', lineDesc: line => line?.desc || '',
    fmt: number => `${number} €`, ModernoCatalog, ModernoDaily: { escape: String },
    persistSoon: () => { calls.persist++ }, persistEditorCopy: async () => { calls.copy++ }, cloudDirty: () => { calls.sync++ },
    ModernoDocumentEditor: { refresh: () => { calls.refresh++ } }, toast() {}, _rtFlushRerender() {},
    addDocumentLineToLibrary(line) {
      const item = { id: 'producto-ficticio', name: line.name, cost: line.cost }
      state.library.push(item)
      return item
    },
    queueMicrotask: callback => callback(), setTimeout: callback => callback(),
    document: {
      querySelector: () => ({}), activeElement: null,
      createElement: () => ({ dataset: {}, isConnected: false, remove() { this.isConnected = false } }),
      body: { append: element => { host = element; element.isConnected = true } },
    },
    ModernoProfileComponent: {
      mountDocumentLineSheet: () => ({ update(data) { props = data }, unmount() { props = null } }),
    },
  }
  sandbox.window = sandbox
  runInNewContext(source, sandbox)
  return { api: sandbox.ModernoDocumentLine, sandbox, state, draft, calls,
    current: () => props, mounted: () => Boolean(host?.isConnected) }
}

test('requires permission for the active invoice or estimate editor and passes its reference to the sheet', () => {
  for (const [kind, view, otherView, reference] of [
    ['factura', 'facturas', 'presupuestos', 'FC-0023'], ['presupuesto', 'presupuestos', 'facturas', 'PS-0023'],
  ]) {
    const permitted = fixture({ kind, views: [view] })
    assert.equal(permitted.api.open(), true)
    assert.equal(permitted.current().kind, kind)
    assert.equal(permitted.current().reference, '')
    assert.equal(permitted.current().canSaveLibrary, false)
    permitted.api.close()
    permitted.draft.editRef = reference
    assert.equal(permitted.api.open(), true)
    assert.equal(permitted.current().reference, reference)
    assert.equal(fixture({ kind, views: [otherView] }).api.open(), false)
  }
})

test('preview, read-only roles, anonymous portals, and inaccessible brands cannot open a sheet', () => {
  const f = fixture()
  f.state.fView = 'preview'
  assert.equal(f.api.open(), false)
  f.state.fView = 'nuevo'
  for (const role of ['gestoria', 'contratista', 'cliente']) {
    f.sandbox._accessRole = role
    assert.equal(f.api.open(), false, role)
  }
  f.sandbox._accessRole = 'admin'
  f.state.portalAnon = 'portal-ficticio'
  assert.equal(f.api.open(), false)
  f.state.portalAnon = null
  f.draft.brand = 'otro-espacio'
  assert.equal(f.api.open(), false)
  assert.equal(f.mounted(), false)
  assert.equal(f.calls.persist, 0)
})

test('opening and cancelling add no placeholders, and confirming adds one line to the same draft', () => {
  const f = fixture()
  assert.equal(f.api.open(), true)
  assert.equal(f.current().editing, false)
  assert.equal(f.draft.lines.length, 0)
  f.current().onClose()
  assert.equal(f.mounted(), false)
  assert.equal(f.draft.lines.length, 0)
  assert.equal(f.calls.persist, 0)

  assert.equal(f.api.open(), true)
  const { onSave } = f.current()
  assert.throws(() => onSave({ ...fields, qty: '-1' }), /válidos/i)
  assert.equal(f.draft.lines.length, 0)
  onSave(fields)
  assert.equal(f.state.draft, f.draft)
  assert.equal(f.draft.lines.length, 1)
  assert.equal(f.draft.lines[0].price, 75.5)
  assert.equal(f.draft.lines[0].cost, 38)
  assert.equal(f.draft.lines[0].provider, fields.provider)
  assert.throws(() => onSave(fields))
  assert.equal(f.calls.persist, 1)
  assert.equal(f.calls.refresh, 1)
  assert.equal(f.mounted(), false)
})

test('edits only the selected line and rejects a stale edit after the line changes', () => {
  const unaffected = { name: 'Sin cambios', price: 10 }
  const original = { name: 'Instalación anterior', qty: 1, unit: 'm', price: 75.5, cost: 38, hidden: true, libId: 'original' }
  const f = fixture({ lines: [unaffected, original] })
  assert.equal(f.api.open(1), true)
  assert.equal(f.current().editing, true)
  f.current().onSave(fields)
  assert.equal(f.draft.lines.length, 2)
  assert.equal(f.draft.lines[0], unaffected)
  assert.equal(f.draft.lines[1].name, fields.name)
  assert.equal(f.draft.lines[1].libId, original.libId)
  assert.equal(f.draft.lines[1].hidden, true)

  f.api.open(1)
  const stale = f.current().onSave
  f.draft.lines[1].name = 'Edición posterior'
  assert.throws(() => stale(fields))
  f.api.validate()
  assert.equal(f.mounted(), false)
  assert.equal(f.draft.lines[1].name, 'Edición posterior')
  assert.equal(f.calls.persist, 1)
})

test('saving to the library copies the current fields and does not add a line to the invoice', async () => {
  const f = fixture()
  f.api.open()
  await f.current().onSaveLibrary(fields)
  assert.equal(f.draft.lines.length, 0)
  assert.equal(f.state.library.length, 1)
  assert.equal(f.state.library[0].name, fields.name)
  assert.equal(f.state.library[0].cost, 38)
  assert.equal(f.calls.copy, 1)
  assert.equal(f.calls.sync, 1)
  f.current().onClose()
  assert.equal(f.state.library.length, 1)
  assert.equal(f.draft.lines.length, 0)

  const restricted = fixture({ views: ['facturas'] })
  restricted.api.open()
  assert.equal(restricted.current().canSaveLibrary, false)
  await assert.rejects(restricted.current().onSaveLibrary(fields), /biblioteca/i)
  assert.equal(restricted.state.library.length, 0)
})

test('catalog price changes remain optional in new invoices and unavailable on issued invoices', () => {
  const item = { id: 8, name: fields.name, price: 64, unit: fields.unit, tipo: 'Partida', cat: fields.cap }
  for (const scope of ['document', 'catalog']) {
    const f = fixture({ lines: [ModernoCatalog.line(item)] })
    f.state.catalog.push(item)
    f.api.open(0)
    const { onSave } = f.current()
    assert.equal(onSave(fields).canUpdateCatalog, true)
    assert.equal(f.calls.persist, 0)
    assert.equal(f.draft.lines[0].price, 64)
    onSave(fields, scope)
    assert.equal(f.draft.lines[0].price, 75.5)
    assert.equal(f.draft.lines[0].catalogPriceIntent?.afterPrice, scope === 'catalog' ? 75.5 : undefined)
    assert.equal(f.state.catalog[0].price, 64)
    assert.equal(f.calls.persist, 1)
  }
  const issued = fixture({ lines: [ModernoCatalog.line(item)] })
  issued.state.catalog.push(item)
  issued.draft.editRef = 'FC-0008'
  issued.api.open(0)
  assert.equal(issued.current().onSave(fields), null)
  assert.equal(issued.draft.lines[0].price, 75.5)
  assert.equal(issued.draft.lines[0].catalogPriceIntent, undefined)
  assert.equal(issued.state.catalog[0].price, 64)
})

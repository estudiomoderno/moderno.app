import { useCallback, useMemo, useState } from 'react'
import { useTable, type ColumnDef } from '@tanstack/react-table'
import { CheckCircleIcon, InfoIcon, MapPinIcon, SearchIcon, XIcon } from 'lucide-react'
import { DataGrid, DataGridContainer, dataGridFeatures } from '../vendor/reui/data-grid/data-grid'
import { DataGridTable } from '../vendor/reui/data-grid/data-grid-table'
import { DataGridScrollArea } from '../vendor/reui/data-grid/data-grid-scroll-area'
import { Frame, FramePanel, FrameFooter } from '../vendor/reui/frame'
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupButton } from '../vendor/reui/input-group'
import { Input } from '../vendor/reui/input'
import { Button } from '../vendor/reui/button'
import { Badge } from '../vendor/reui/badge'
import { EditableTrigger, NumberCellEditor, SelectCellEditor, TextCellEditor } from './purchase-cells'
import { Choice, choices, IconButton } from './controls'
import { purchaseStatuses, rooms, units, type Purchase } from './model'

type Row = Omit<Purchase, 'quantity'> & { quantity: string }
type Edits = Partial<Pick<Row, 'name' | 'room' | 'quantity' | 'unit' | 'status'>>
type CellField = keyof Edits
type Cell = { id: string; field: CellField }
const cellLabels: Record<CellField, string> = { name: 'Producto', room: 'Estancia', quantity: 'Cantidad', unit: 'Unidad', status: 'Estado' }
const selectOptions = { room: rooms, unit: units, status: purchaseStatuses }
const validateQuantity = (value: string) => Number.isFinite(Number(value)) && Number(value) > 0 ? null : 'La cantidad debe ser mayor que cero.'
const validateName = (value: string) => value.trim() ? null : 'Escribe un nombre.'
const allStatuses = [{ value: '', label: 'Todos los estados' }, ...choices(purchaseStatuses)]

// ReUI Pro data-grid-editing-2 · Frame, toolbar, editable grid, and the Save/Discard footer.
export function PurchasesGrid({ purchases, onOpen, onSave }: {
  purchases: Purchase[]; onOpen: (id: string) => void; onSave: (patch: Record<string, Edits>) => Promise<boolean>
}) {
  const [searchQuery, setSearchQuery] = useState('')
  const [status, setStatus] = useState('')
  const [patch, setPatch] = useState<Record<string, Edits>>({})
  const [editing, setEditing] = useState<Cell>()
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const rows = useMemo(() => purchases.map(purchase => ({
    ...purchase, quantity: String(purchase.quantity), ...patch[purchase.id],
  })), [purchases, patch])
  const filteredRows = useMemo(() => rows.filter(row =>
    (row.name + ' ' + row.room).toLocaleLowerCase('es').includes(searchQuery.trim().toLocaleLowerCase('es'))
    && (!status || row.status === status)), [rows, searchQuery, status])

  const edit = useCallback((row: Row, field: keyof Edits, value: string) => {
    setError('')
    setPatch(current => ({ ...current, [row.id]: { ...current[row.id], [field]: value } }))
  }, [])
  async function save() {
    if (saving) return
    const invalid = rows.find(row => !row.name.trim() || !Number.isFinite(Number(row.quantity)) || Number(row.quantity) <= 0)
    if (invalid) {
      setError('Escribe un nombre y una cantidad mayor que cero para cada producto.')
      return
    }
    setSaving(true)
    if (await onSave(patch)) setPatch({})
    setSaving(false)
  }

  const columns = useMemo<ColumnDef<Row>[]>(() => {
    const sizes: Record<CellField, number> = { name: 162, room: 112, quantity: 75, unit: 69, status: 110 }
    const fields = (Object.keys(sizes) as CellField[]).map(field => ({
      accessorKey: field, header: cellLabels[field], size: sizes[field],
      cell: ({ row, table }) => <PurchaseCell row={row.original} field={field} meta={table.options.meta as EditMeta} />,
    } satisfies ColumnDef<Row>))
    return [...fields, { id: 'open', header: '', size: 38, cell: ({ row, table }) =>
      <IconButton label={'Abrir ' + row.original.name} onClick={() => (table.options.meta as EditMeta).open(row.original.id)}><MapPinIcon /></IconButton> }]
  }, [])
  const meta: EditMeta = { editing, start: setEditing, cancel: () => setEditing(undefined), open: onOpen,
    commit: (row, field, value) => { if (row[field] !== value) edit(row, field, value); setEditing(undefined) } }
  const table = useTable({
    features: dataGridFeatures, data: filteredRows, columns, meta, getRowId: row => row.id, manualPagination: true,
  })
  const count = Object.keys(patch).length
  return (
    <DataGrid table={table} recordCount={filteredRows.length} emptyMessage="No hay compras que coincidan."
      tableLayout={{ dense: false, rowBorder: true, columnsVisibility: false, columnsResizable: false, columnsMovable: false, width: 'fixed' }}
      tableClassNames={{ bodyRow: '[&>td]:h-12', edgeCell: 'first:ps-3 last:pe-3 lg:first:ps-4 lg:last:pe-4' }}>
      <Frame>
        <FramePanel className="bg-card p-0! shadow-none!">
          <div className="flex flex-col gap-3 border-b px-3 py-3 lg:flex-row lg:items-center lg:justify-between lg:px-4">
            <InputGroup className="w-full min-w-0 lg:max-w-xs">
              <InputGroupAddon align="inline-start"><SearchIcon className="text-muted-foreground size-4" /></InputGroupAddon>
              <InputGroupInput value={searchQuery} onChange={event => setSearchQuery(event.target.value)} placeholder="Buscar compras…" aria-label="Buscar compras" />
              {searchQuery && <InputGroupAddon align="inline-end">
                <InputGroupButton size="icon-xs" aria-label="Limpiar búsqueda" onClick={() => setSearchQuery('')}><XIcon /></InputGroupButton>
              </InputGroupAddon>}
            </InputGroup>
            <Choice label="Filtrar por estado" value={status} options={allStatuses} onChange={setStatus} />
          </div>
          <div className="pv-desktop-grid">
            <DataGridContainer><DataGridScrollArea><DataGridTable /></DataGridScrollArea></DataGridContainer>
          </div>
          <ul className="pv-purchase-cards divide-y">
            {filteredRows.map(row => <li key={row.id} className="grid gap-2 p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-medium">{row.name || 'Compra sin nombre'}</span>
                <IconButton label={'Abrir ' + row.name} onClick={() => onOpen(row.id)}><MapPinIcon /></IconButton>
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <label className="grid gap-1">Cantidad<Input aria-label={'Cantidad de ' + row.name} type="number" min={0.01} step="any" value={row.quantity} onChange={event => edit(row, 'quantity', event.target.value)} /></label>
                <div className="grid gap-1">Unidad<Choice label={'Unidad de ' + row.name} value={row.unit} options={choices(units)} onChange={value => edit(row, 'unit', value)} /></div>
                <div className="grid gap-1">Estancia<Choice label={'Estancia de ' + row.name} value={row.room} options={choices(rooms)} onChange={value => edit(row, 'room', value)} /></div>
                <div className="grid gap-1">Estado<Choice label={'Estado de ' + row.name} value={row.status} options={choices(purchaseStatuses)} onChange={value => edit(row, 'status', value)} /></div>
              </div>
            </li>)}
            {!filteredRows.length && <li className="text-muted-foreground p-4 text-sm">No hay compras que coincidan.</li>}
          </ul>
        </FramePanel>
        {error && <p role="alert" className="text-destructive px-3 pt-2 text-xs">{error}</p>}
        <FrameFooter className="flex-row flex-wrap items-center justify-between gap-3">
          {count ? <span className="text-foreground flex items-center gap-1.5 text-xs font-medium"><InfoIcon className="size-4" /> {count} {count === 1 ? 'compra editada' : 'compras editadas'}</span>
            : <span className="text-muted-foreground flex items-center gap-1.5 text-xs"><CheckCircleIcon className="size-4" /> Sin cambios pendientes</span>}
          <div className="flex items-center gap-2">
            <Button type="button" variant="outline" size="sm" onClick={() => { setPatch({}); setError('') }} disabled={!count || saving}>Descartar</Button>
            <Button type="button" size="sm" onClick={save} disabled={!count || saving}>Guardar cambios</Button>
          </div>
        </FrameFooter>
      </Frame>
    </DataGrid>
  )
}


type EditMeta = {
  editing?: Cell; start: (cell: Cell) => void; cancel: () => void; open: (id: string) => void
  commit: (row: Row, field: CellField, value: string) => void
}
function PurchaseCell({ row, field, meta }: { row: Row; field: CellField; meta: EditMeta }) {
  const name = cellLabels[field] + ' de ' + row.name
  const value = row[field]
  const onCommit = (next: string) => meta.commit(row, field, next)
  if (meta.editing?.id === row.id && meta.editing.field === field) {
    if (field === 'name') return <TextCellEditor initial={value} ariaLabel="Nombre del producto" onCommit={onCommit} onCancel={meta.cancel} validate={validateName} />
    if (field === 'quantity') return <NumberCellEditor initial={value} ariaLabel={name} onCommit={next => onCommit(String(next))} onCancel={meta.cancel} validate={validateQuantity} />
    return <SelectCellEditor value={value} options={selectOptions[field]} ariaLabel={name} onCommit={onCommit} onCancel={meta.cancel} />
  }

  return <EditableTrigger ariaLabel={'Editar ' + name} onStart={() => meta.start({ id: row.id, field })}
    className={field === 'quantity' ? 'justify-end tabular-nums' : undefined}>
    {field === 'status' ? <Badge variant="outline">{value}</Badge> : <span className="truncate">{value}</span>}
  </EditableTrigger>
}

import { useMemo, useRef, useState } from 'react'
import { format, parseISO } from 'date-fns'
import { es } from 'date-fns/locale'
import { ArrowLeftIcon, CalendarIcon, EllipsisIcon, FileTextIcon, PencilIcon, PlusIcon, SlidersHorizontalIcon, Trash2Icon, WalletIcon } from 'lucide-react'
import { useTable, type ColumnDef } from '@tanstack/react-table'
import { Alert, AlertDescription } from '../vendor/reui/alert'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogMedia, AlertDialogTitle } from '../vendor/reui/alert-dialog'
import { Badge } from '../vendor/reui/badge'
import { Button } from '../vendor/reui/button'
import { Calendar } from '../vendor/reui/calendar'
import { Checkbox } from '../vendor/reui/checkbox'
import { DataGrid, DataGridContainer, dataGridFeatures, type DataGridFeatures } from '../vendor/reui/data-grid/data-grid'
import { DataGridTable } from '../vendor/reui/data-grid/data-grid-table'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../vendor/reui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '../vendor/reui/dropdown-menu'
import { Field, FieldGroup, FieldLabel } from '../vendor/reui/field'
import { Frame, FramePanel } from '../vendor/reui/frame'
import { Input } from '../vendor/reui/input'
import { Popover, PopoverContent, PopoverTrigger } from '../vendor/reui/popover'
import { formatPostedDate, type FinanceSession, type Milestone, type PaymentPlan, type PlanChange } from './data'

type Selection = { kind: 'value' } | { kind: 'edit'; row?: Milestone } | { kind: 'remove'; row: Milestone }
const options = { Previsto: 'secondary', Facturado: 'info-light', 'Cobrado parcialmente': 'warning-light', Cobrado: 'success-light' } as const

function DatePicker({ value, onChange, id }: {value: string; onChange: (value: string) => void; id: string}) {
  const [open, setOpen] = useState(false)
  const date = value ? parseISO(value) : undefined
  return <Popover open={open} onOpenChange={setOpen}>
    <PopoverTrigger render={<Button type="button" id={id} variant="outline" className="w-full justify-start" />}>
      <CalendarIcon />{value ? formatPostedDate(value) : 'Elegir fecha'}
    </PopoverTrigger>
    <PopoverContent className="w-auto p-0" align="start">
      <Calendar mode="single" locale={es} weekStartsOn={1} selected={date} defaultMonth={date}
        onSelect={next => {onChange(next ? format(next, 'yyyy-MM-dd') : '');setOpen(false)}} />
      {value && <div className="border-t p-2"><Button size="sm" variant="ghost" onClick={() => {onChange('');setOpen(false)}}>Quitar fecha</Button></div>}
    </PopoverContent>
  </Popover>
}

function MilestoneDialog({selection, initial, session, close}: {selection: Selection; initial: PaymentPlan; session: FinanceSession; close: () => void}) {
  const row = 'row' in selection ? selection.row : undefined
  const edit = selection.kind === 'edit'
  const [concept, setConcept] = useState(row?.concept || '')
  const [amount, setAmount] = useState(edit ? String(row?.amount ?? '') : String(initial.budget ?? ''))
  const [date, setDate] = useState(edit ? row?.date || '' : initial.items.find(item => !item.locked)?.date || initial.date)
  const [count, setCount] = useState(String(Math.max(1, initial.items.length || 3)))
  const [split, setSplit] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const pending = useRef(false)
  const title = edit ? row ? 'Editar hito' : 'Añadir hito' : 'Valor y reparto'
  const difference = Number(amount) - initial.items.reduce((total, item) => total + Number(item.amount || 0), 0)

  async function submit() {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    const version = initial.version
    const change: PlanChange = selection.kind === 'remove' ? {type: 'remove', id: selection.row.id, version} :
      edit ? {type: 'edit', id: row?.id, concept, amount, date, version} : {type: 'distribute', amount, date, count, split, version}
    try { await session.updatePlan(change); close() }
    catch (error) {setError(error instanceof Error ? error.message : 'No se pudo guardar el plan.')}
    finally {pending.current = false;setBusy(false)}
  }
  if (selection.kind === 'remove') return <AlertDialog open onOpenChange={open => {if (!open && !busy) close()}}>
    <AlertDialogContent size="sm">
      <AlertDialogHeader>
        <AlertDialogMedia className="bg-destructive/10 text-destructive dark:bg-destructive/20"><Trash2Icon /></AlertDialogMedia>
        <AlertDialogTitle>Eliminar hito</AlertDialogTitle>
        <AlertDialogDescription>
          Se quitará «{selection.row.concept}» ({session.currency(selection.row.amount)}) del plan. {selection.row.locked ? 'La factura vinculada, sus cobros y sus movimientos contables se conservan.' : 'Se eliminará únicamente la previsión de este hito.'}
        </AlertDialogDescription>
      </AlertDialogHeader>
      {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      <AlertDialogFooter><AlertDialogCancel variant="ghost" disabled={busy}>Cancelar</AlertDialogCancel>
        <AlertDialogAction variant="destructive" disabled={busy} onClick={() => void submit()}>Eliminar hito</AlertDialogAction></AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
  return <Dialog open onOpenChange={open => {if (!open && !busy) close()}}>
    <DialogContent showCloseButton={!busy}>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{edit ? 'Configura la previsión de cobro del contrato.' : 'Edita el importe del contrato o distribuye los hitos que aún no estén facturados.'}</DialogDescription>
      </DialogHeader>
      <form id="finance-milestone" className="-mx-4 px-4 no-scrollbar max-h-[70vh] overflow-y-auto" onSubmit={event => {event.preventDefault();void submit()}}>
        <FieldGroup className="gap-4">
          {edit && <Field><FieldLabel htmlFor="finance-milestone-concept">Concepto</FieldLabel>
            <Input required id="finance-milestone-concept" value={concept} maxLength={200} onChange={event => setConcept(event.target.value)} readOnly={busy} /></Field>}
          <Field><FieldLabel htmlFor="finance-milestone-amount">{edit ? 'Importe previsto sin IVA' : 'Importe del contrato sin IVA'}</FieldLabel>
            <Input required type="number" id="finance-milestone-amount" min={edit ? '0.01' : '0'} step="0.01" value={amount} onChange={event => setAmount(event.target.value)} readOnly={busy} /></Field>
          {!edit && <>
            <p className="text-muted-foreground text-sm">Diferencia con los hitos actuales <strong className="whitespace-nowrap tabular-nums">{session.currency(difference)}</strong></p>
            <Field orientation="horizontal"><Checkbox id="finance-milestone-split" checked={split} disabled={busy} onCheckedChange={next => setSplit(next === true)} />
              <FieldLabel htmlFor="finance-milestone-split">Volver a repartir los hitos sin facturar</FieldLabel></Field>
            {split && <Field><FieldLabel htmlFor="finance-milestone-count">Número total de hitos</FieldLabel>
              <Input required type="number" id="finance-milestone-count" min="1" max="24" step="1" value={count} onChange={event => setCount(event.target.value)} readOnly={busy} /></Field>}
          </>}
          {(edit || split) && <Field><FieldLabel htmlFor="finance-milestone-date">{edit ? 'Fecha prevista' : 'Primer cobro previsto'}</FieldLabel>
            <DatePicker id="finance-milestone-date" value={date} onChange={setDate} /></Field>}
          {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
        </FieldGroup>
      </form>
      <DialogFooter>
        <DialogClose render={<Button type="button" variant="outline" disabled={busy} />}>Cancelar</DialogClose>
        <Button type="submit" form="finance-milestone" disabled={busy}>{busy ? 'Guardando…' : edit ? 'Guardar hito' : 'Guardar plan'}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
}

export function PaymentPlanScreen({session, back}: {session: FinanceSession; back: () => void}) {
  const plan = session.paymentPlan()
  const [editor, setEditor] = useState<{selection: Selection; initial: PaymentPlan}>()
  const edit = (selection: Selection) => setEditor({selection, initial: plan})
  const columns = useMemo<ColumnDef<DataGridFeatures, Milestone>[]>(() => {
    const money = (id: 'amount' | 'received' | 'pending', header: string) => ({ id, header, size: 130,
      cell: ({row}: {row: {original: Milestone}}) => <span className="whitespace-nowrap tabular-nums">{row.original[id] == null ? '—' : session.currency(row.original[id])}</span> })
    return [
      { id: 'concept', accessorKey: 'concept', header: 'Concepto', size: 160 },
      money('amount', 'Importe previsto'),
      { id: 'date', header: 'Fecha prevista', size: 114, cell: ({row}) => formatPostedDate(row.original.date) },
      { id: 'status', header: 'Estado', size: 156, cell: ({row}) => <div className="flex flex-wrap gap-1"><Badge variant={options[row.original.status]}>{row.original.status}</Badge>{row.original.late && <Badge variant="warning-light">Vencido</Badge>}</div> },
      { id: 'invoice', header: 'Factura vinculada', size: 140, cell: ({row}) => row.original.hasDocument ? <Button variant="link" size="xs" className="p-0" onClick={() => session.milestone(row.original.id, 'view')}>{row.original.invoice}</Button> : row.original.invoice || '—' },
      money('received', 'Importe cobrado'),
      money('pending', 'Importe pendiente'),
      { id: 'actions', header: 'Acciones', size: 70, cell: ({row}) => {
        const item = row.original
        return <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label={`Acciones de ${item.concept}`} />}><EllipsisIcon /></DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {item.locked ? <>
              {item.hasDocument && <DropdownMenuItem onClick={() => session.milestone(item.id, 'view')}><FileTextIcon />Ver factura</DropdownMenuItem>}
              {item.entry && <DropdownMenuItem onClick={() => session.milestone(item.id, 'receipt')}><WalletIcon />Historial de cobros</DropdownMenuItem>}
            </> : <>
              <DropdownMenuItem onClick={() => edit({kind: 'edit', row: item})}><PencilIcon />Editar hito</DropdownMenuItem>
              <DropdownMenuItem onClick={() => session.milestone(item.id, 'issue')}><FileTextIcon />Emitir factura</DropdownMenuItem>
            </>}
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" onClick={() => edit({kind: 'remove', row: item})}><Trash2Icon />Eliminar hito</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      } },
    ]
  }, [plan, session])
  const table = useTable({features: dataGridFeatures, manualPagination: true, enableSorting: false, data: plan.items, columns, getRowId: row => row.id})
  const diff = (plan.budget ?? 0) - plan.items.reduce((total, item) => total + Number(item.amount || 0), 0)
  return <main className="flex w-full min-w-0 flex-col gap-5 p-3 sm:p-4 lg:p-6" aria-labelledby="finance-plan-title">
    <header className="flex flex-col gap-4">
      <Button type="button" size="sm" variant="outline" className="self-start" onClick={back}><ArrowLeftIcon />Volver al resumen</Button>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 id="finance-plan-title" className="text-2xl font-semibold">Plan de pagos</h1>
          <p className="text-muted-foreground text-sm">Importe del contrato <strong className="whitespace-nowrap tabular-nums">{plan.budget == null ? '—' : session.currency(plan.budget)}</strong></p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" onClick={() => edit({kind: 'value'})}><SlidersHorizontalIcon />Valor y reparto</Button>
          <Button type="button" onClick={() => edit({kind: 'edit'})}><PlusIcon />Añadir hito</Button>
        </div>
      </div>
    </header>
    <Frame>
      <FramePanel className="min-w-0 p-0">
        {plan.items.length ? <DataGrid table={table} recordCount={plan.items.length} tableLayout={{rowBorder: true, headerBorder: true, width: 'fixed'}}>
          <DataGridContainer className="overflow-x-auto"><div className="min-w-[900px]"><DataGridTable /></div></DataGridContainer>
        </DataGrid> : <p className="text-muted-foreground px-4 py-8 text-center text-sm">Todavía no hay hitos en el plan de pagos.</p>}
      </FramePanel>
    </Frame>
    {plan.budget != null && <p className="text-muted-foreground text-sm">Diferencia entre el contrato y los hitos <strong className="whitespace-nowrap tabular-nums">{session.currency(diff)}</strong></p>}
    {editor && <MilestoneDialog {...editor} session={session} close={() => setEditor(undefined)} />}
  </main>
}

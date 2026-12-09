import { useId, useRef, useState } from 'react'
import { DownloadIcon, PaperclipIcon, Undo2Icon } from 'lucide-react'
import { RelaySheet, RelaySheetRow, RelaySheetSectionLabel } from '../licensed/relay-sheet'
import { Alert, AlertDescription } from '../vendor/reui/alert'
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogMedia, AlertDialogTitle } from '../vendor/reui/alert-dialog'
import { Badge } from '../vendor/reui/badge'
import { Button } from '../vendor/reui/button'
import { Field, FieldLabel } from '../vendor/reui/field'
import { Input } from '../vendor/reui/input'
import { Progress } from '../vendor/reui/progress'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../vendor/reui/select'
import { Textarea } from '../vendor/reui/textarea'
import { formatPostedDate } from './data'

export type Settlement = {
  direction: 'in' | 'out'; label: string; version: string; date: string; total: number;
  settled: number; pending: number; historical: boolean; withholding: number; methods: string[];
  rows: { index: number; date: string; amount: number; method: string; note: string; file: string;
    author: string; createdAt: string; annulledAt: string; annulledBy: string; reason: string }[];
}
export type SettlementChange = ({type: 'add'; id: string; amount: string; date: string; method: string; note: string} |
  {type: 'annul'; index: number; reason: string}) & {version: string}
export type SettlementSession = { currency: (value: number) => string; close: () => void;
 commit: (draft: SettlementChange, file?: File) => Promise<Settlement>; receipt: (index: number) => Promise<void> }

export function SettlementSheet({ initial, mode, session }: { initial: Settlement; mode: string; session: SettlementSession }) {
  const [detail, setDetail] = useState(initial)
  const [editing, setEditing] = useState(mode !== 'history')
  const [amount, setAmount] = useState(mode === 'partial' ? '' : initial.pending.toFixed(2))
  const [date, setDate] = useState(initial.date)
  const [method, setMethod] = useState('')
  const [note, setNote] = useState('')
  const [file, setFile] = useState<File>()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [confirmation, setConfirmation] = useState<Settlement['rows'][number]>()
  const [reason, setReason] = useState('')
  const pending = useRef(false)
  const fileInput = useRef<HTMLInputElement>(null)
  const movementId = useRef(crypto.randomUUID())
  const formId = useId()
  const income = detail.direction === 'in', movement = income ? 'cobro' : 'pago'
  const title = `${income ? 'Cobros' : 'Pagos'} de ${detail.label}`
  const format = session.currency
  async function commit(change: SettlementChange, attachment?: File) {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    try {
      const next = await session.commit(change, attachment)
      setDetail(next)
      setAmount(next.pending.toFixed(2))
      setMethod('')
      setNote('')
      setFile(undefined)
      setConfirmation(undefined)
      setEditing(false)
      movementId.current = crypto.randomUUID()
    } catch (error) {
      setError(error instanceof Error ? error.message : 'No se pudo guardar el movimiento.')
    } finally {
      pending.current = false
      setBusy(false)
    }
  }
  const formVisible = editing && detail.pending > 0
  return <>
    <RelaySheet title={title} formId={formId} onClose={session.close} busy={busy} fullScreenMobile
      onSubmit={() => void commit({type: 'add', id: movementId.current, version: detail.version, amount, date, method, note}, file)}
      submitLabel={`Registrar ${movement}`} disabled={!method || !amount || Number(amount) > detail.pending}
      footer={formVisible ? undefined : <Button type="button" variant="outline" disabled={busy} className="col-span-2" onClick={session.close}>Cerrar</Button>}>
      <section aria-label="Saldos del documento" className="flex flex-col gap-3">
        <p className="text-muted-foreground text-sm">El registro refleja una operación realizada por tu equipo.</p>
        <dl className="grid grid-cols-3 gap-3 text-xs">
          {[['Importe exigible', detail.total], [income ? 'Cobrado' : 'Pagado', detail.settled], ['Pendiente', detail.pending]].map(([label, total]) =>
            <div key={label} className="flex min-w-0 flex-col gap-1"><dt className="text-muted-foreground">{label}</dt><dd className="whitespace-nowrap text-sm font-semibold tabular-nums">{format(Number(total))}</dd></div>)}
        </dl>
        <Progress aria-label={income ? 'Progreso de cobro' : 'Progreso de pago'} value={detail.total > 0 ? Math.max(0, Math.min(100, 100 * detail.settled / detail.total)) : 0} />
        {detail.withholding > 0 && <p className="text-muted-foreground text-xs">El importe exigible descuenta la retención del {detail.withholding} %.</p>}
        {detail.historical && <p className="text-muted-foreground text-xs">Documento marcado como {income ? 'cobrado' : 'pagado'} antes del registro detallado de movimientos.</p>}
      </section>
      {error && !confirmation && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
      {formVisible ? <section aria-labelledby="settlement-form-label">
        <RelaySheetSectionLabel id="settlement-form-label">{income ? 'Nuevo cobro' : 'Nuevo pago'}</RelaySheetSectionLabel>
        <RelaySheetRow title="Importe" htmlFor="settlement-amount">
          <div className="flex flex-wrap items-center gap-2">
            <Input required type="number" id="settlement-amount" min="0.01" max={detail.pending} step="0.01" value={amount} onChange={event => setAmount(event.target.value)} />
            <Button type="button" size="xs" variant="outline" onClick={() => setAmount(detail.pending.toFixed(2))}>Todo lo pendiente</Button>
          </div>
        </RelaySheetRow>
        <RelaySheetRow title="Fecha" htmlFor="settlement-date">
          <Input required type="date" id="settlement-date" value={date} onChange={event => setDate(event.target.value)} />
        </RelaySheetRow>
        <RelaySheetRow title="Forma de pago" htmlFor="settlement-method">
          <Select value={method} items={detail.methods.map(value => ({value, label: value}))} onValueChange={value => setMethod(value || '')}>
            <SelectTrigger id="settlement-method"><SelectValue placeholder="Seleccionar" /></SelectTrigger>
            <SelectContent alignItemWithTrigger={false}>{detail.methods.map(value => <SelectItem key={value} value={value}>{value}</SelectItem>)}</SelectContent>
          </Select>
        </RelaySheetRow>
        <RelaySheetRow title="Observaciones" htmlFor="settlement-note" align="start">
          <Textarea id="settlement-note" value={note} maxLength={3000} onChange={event => setNote(event.target.value)} />
        </RelaySheetRow>
        <RelaySheetRow title="Justificante" hint="Opcional. Acepta PDF e imágenes." htmlFor="settlement-file" align="start">
          <Input ref={fileInput} key={movementId.current} id="settlement-file" type="file" tabIndex={-1} className="sr-only" accept="application/pdf,image/*" onChange={event => setFile(event.target.files?.[0])} />
          <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => fileInput.current?.click()}><PaperclipIcon />{file ? 'Cambiar archivo' : 'Seleccionar archivo'}</Button>
          {file && <p className="text-muted-foreground mt-1.5 wrap-anywhere text-xs">{file.name}</p>}
        </RelaySheetRow>
      </section> : detail.pending > 0 && <Button type="button" variant="outline" onClick={() => setEditing(true)}>Registrar {movement}</Button>}
      <section aria-labelledby="settlement-history-label" className="flex flex-col gap-3">
        <RelaySheetSectionLabel id="settlement-history-label">{income ? 'Historial de cobros' : 'Historial de pagos'}</RelaySheetSectionLabel>
        {detail.rows.length ? <ul className="divide-y rounded-md border">{[...detail.rows].reverse().map(row => <li key={row.index} className="flex flex-col gap-1.5 px-3 py-2.5 text-sm">
          <div className="flex flex-wrap items-center gap-2"><strong className="tabular-nums">{format(row.amount)}</strong><span>{formatPostedDate(row.date)}</span>
            {row.annulledAt && <Badge variant="outline">Anulado</Badge>}</div>
          {row.method && <span className="text-muted-foreground">{row.method}</span>}
          {row.note && <p className="wrap-anywhere">{row.note}</p>}
          {row.author && <small className="text-muted-foreground">Registrado por {row.author}{row.createdAt ? ` · ${new Date(row.createdAt).toLocaleString('es-ES')}` : ''}</small>}
          {row.reason && <small className="text-muted-foreground">{row.annulledBy ? `Anulado por ${row.annulledBy} · ` : ''}{row.annulledAt ? `${new Date(row.annulledAt).toLocaleString('es-ES')} · ` : ''}{row.reason}</small>}
          <div className="flex flex-wrap gap-1.5">
            {row.file && <Button type="button" size="xs" variant="outline" onClick={() => void session.receipt(row.index).catch(error => setError(error.message))}><DownloadIcon />Justificante</Button>}
            {!row.annulledAt && !detail.historical && <Button type="button" size="xs" variant="ghost" onClick={() => {setConfirmation(row);setReason('');setError('')}}><Undo2Icon />Anular {movement}</Button>}
          </div>
        </li>)}</ul> : <p className="text-muted-foreground text-sm">No hay movimientos registrados.</p>}
      </section>
    </RelaySheet>
    {confirmation && <AlertDialog open onOpenChange={open => {if (!open && !busy) setConfirmation(undefined)}}>
      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogMedia className="bg-destructive/10 text-destructive dark:bg-destructive/20"><Undo2Icon /></AlertDialogMedia>
          <AlertDialogTitle>Anular {movement}</AlertDialogTitle>
          <AlertDialogDescription>Se corregirá el saldo y se conservará en el historial el movimiento de {format(confirmation.amount)} y el motivo de la anulación.</AlertDialogDescription>
        </AlertDialogHeader>
        <Field><FieldLabel htmlFor="settlement-reason">Motivo</FieldLabel><Textarea id="settlement-reason" value={reason} onChange={event => setReason(event.target.value)} maxLength={3000} /></Field>
        {error && <Alert variant="destructive"><AlertDescription>{error}</AlertDescription></Alert>}
        <AlertDialogFooter>
          <AlertDialogCancel variant="ghost" disabled={busy}>Cancelar</AlertDialogCancel>
          <AlertDialogAction variant="destructive" disabled={busy || !reason.trim()}
            onClick={() => void commit({type: 'annul', index: confirmation.index, reason, version: detail.version})}>Anular {movement}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>}
  </>
}

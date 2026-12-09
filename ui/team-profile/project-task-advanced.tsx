import { useState, type ComponentProps } from "react"
import { ChevronDownIcon, PlusIcon, XIcon } from "lucide-react"
import { EditableDetailRow } from "./licensed/project-task-detail/editable-detail-row"
import { DetailValue, SelectEditor } from "./licensed/project-task-detail/ticket-details-sheet"
import { TASK_TYPES, type TicketDetailsValue } from "./project-task-detail-data"
import { Button } from "./vendor/reui/button"
import { Checkbox } from "./vendor/reui/checkbox"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "./vendor/reui/collapsible"
import { Field, FieldLabel } from "./vendor/reui/field"
import { Input } from "./vendor/reui/input"

export type TaskDependency = { id: string; title: string; disabled: boolean }
type Field = keyof TicketDetailsValue
type RowActions = Pick<ComponentProps<typeof EditableDetailRow>, "editing" | "actionsDisabled" | "saving" | "onEdit" | "onCancel" | "onSave">

function SubtaskList({ items, disabled, update }: { items: TicketDetailsValue['subtasks']; disabled: boolean; update: (items: TicketDetailsValue['subtasks']) => void }) {
  const [name, setName] = useState("")
  const add = () => { if (name.trim()) { update([...items, { txt: name.trim(), done: false }]); setName("") } }
  return <div className="w-full space-y-2 py-1">
    {items.map((item, index) => <div key={index} className="flex min-w-0 items-center gap-2">
      <Checkbox checked={item.done} disabled={disabled} aria-label={`Subtarea completada ${index + 1}`} onCheckedChange={done => update(items.map((entry, pos) => pos === index ? { ...entry, done: Boolean(done) } : entry))} />
      <Input value={item.txt} maxLength={240} disabled={disabled} aria-label={`Nombre de la subtarea ${index + 1}`} onChange={event => update(items.map((entry, pos) => pos === index ? { ...entry, txt: event.target.value } : entry))} />
      <Button type="button" size="icon-sm" variant="ghost" disabled={disabled} aria-label={`Quitar subtarea ${index + 1}`} onClick={() => update(items.filter((_, pos) => pos !== index))}><XIcon /></Button>
    </div>)}
    <div className="flex gap-2">
      <Input placeholder="Nueva subtarea" aria-label="Nueva subtarea" value={name} maxLength={240} disabled={disabled} onChange={event => setName(event.target.value)} onKeyDown={event => { if (event.key === "Enter") { event.preventDefault(); add() } }} />
      <Button type="button" size="icon-sm" variant="outline" disabled={disabled || !name.trim()} aria-label="Añadir subtarea" onClick={add}><PlusIcon /></Button>
    </div>
  </div>
}

export function ProjectTaskAdvanced({ container, details, draft, dependencies, finance, row, update, onCalendar }: {
  container: HTMLElement; details: TicketDetailsValue; draft: TicketDetailsValue; dependencies: TaskDependency[]; finance: boolean;
  row: (key: Field) => RowActions; update: <K extends Field>(key: K, value: TicketDetailsValue[K]) => void; onCalendar: () => void;
}) {
  const types = [...new Set([...TASK_TYPES, details.type])].filter(Boolean).map(type => ({ value: type, label: type }))
  return <Collapsible className="mx-4 mt-4 border-t pt-2">
    <CollapsibleTrigger render={<Button type="button" variant="ghost" className="w-full justify-between px-0" />}>
      Datos adicionales <ChevronDownIcon aria-hidden="true" />
    </CollapsibleTrigger>
    <CollapsibleContent>
      <EditableDetailRow label="Tipo" {...row("type")} display={<DetailValue>{details.type}</DetailValue>}
        renderEdit={active => <SelectEditor id="sheet-9-task-type" value={draft.type} options={types} disabled={!active} onValueChange={value => update("type", value)} container={container} />} />
      <EditableDetailRow label="Subtareas" align="start" {...row("subtasks")}
        display={details.subtasks.length ? <ul className="list-inside list-disc break-all text-sm">{details.subtasks.map((item, index) => <li key={index} className={item.done ? "line-through" : undefined}>{item.txt}</li>)}</ul> : <DetailValue>Sin subtareas</DetailValue>}
        renderEdit={active => <SubtaskList items={draft.subtasks} disabled={!active} update={items => update("subtasks", items)} />} />
      {dependencies.length > 0 && <EditableDetailRow label="Depende de" align="start" {...row("dependencies")}
        display={<DetailValue>{dependencies.filter(item => details.dependencies.includes(item.id)).map(item => item.title).join(", ") || "Sin dependencias"}</DetailValue>}
        renderEdit={active => <div className="w-full space-y-1 py-1">{dependencies.map(item => <Field orientation="horizontal" key={item.id}>
          <Checkbox id={`task-dependency-${item.id}`} checked={draft.dependencies.includes(item.id)} disabled={!active || item.disabled && !draft.dependencies.includes(item.id)}
            onCheckedChange={checked => update("dependencies", checked ? [...draft.dependencies, item.id] : draft.dependencies.filter(id => id !== item.id))} />
          <FieldLabel htmlFor={`task-dependency-${item.id}`} className="text-sm font-normal">{item.title}</FieldLabel>
        </Field>)}</div>} />}
      {finance && <>
        <EditableDetailRow label="Presupuestado (€)" {...row("amount")} display={<DetailValue>{details.amount ? `${details.amount} €` : "Sin importe"}</DetailValue>}
          renderEdit={active => <Input type="number" min="0" step="0.01" disabled={!active} aria-label="Presupuestado (€)" value={draft.amount} onChange={event => update("amount", event.target.value)} />} />
        <EditableDetailRow label="Crear entrada contable" {...row("createEntry")} display={<DetailValue>{details.createEntry ? "Activado" : "Desactivado"}</DetailValue>}
          renderEdit={active => <Checkbox checked={draft.createEntry} disabled={!active} aria-label="Generar entrada en Contabilidad" onCheckedChange={checked => update("createEntry", Boolean(checked))} />} />
      </>}
      {details.dueDate && <Button type="button" variant="outline" size="sm" className="my-2" onClick={onCalendar}>Añadir a mi calendario</Button>}
    </CollapsibleContent>
  </Collapsible>
}

import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const license = process.env.REUI_LICENSE_KEY;
if (!license) throw Error('La compilación necesita la licencia ReUI del entorno.');
const origin = 'https://reui.io';
const options = { headers: { Authorization: 'Bearer ' + license }, redirect: 'manual' };
async function getBlock(name) {
  let url = new URL('/r/base-nova/' + name + '.json', origin);
  let response = await fetch(url, options);
  for (let redirects = 0; [301, 302, 303, 307, 308].includes(response.status) && redirects < 4; redirects++) {
    url = new URL(response.headers.get('location'), url);
    if (url.origin !== origin) throw Error('Redirección inesperada del registro ReUI.');
    response = await fetch(url, options);
  }
  if (!response.ok) throw Error('Registro ReUI ' + name + ': HTTP ' + response.status);
  const block = await response.json();
  if (block.name !== name) throw Error('El registro no devolvió ' + name + '.');
  return block;
}
const [block, alert] = await Promise.all(['sheet-9', 'c-alert-dialog-5'].map(getBlock));

function original(path, expectedHash, resource = block) {
  const source = resource.files?.find(file => file.path === path)?.content;
  if (!source || createHash('sha256').update(source).digest('hex') !== expectedHash) {
    throw Error('Cambió la fuente de ReUI ' + path + '. Revisa la adaptación antes de compilar.');
  }
  return source;
}

const directory = new URL('./licensed/project-task-detail/', import.meta.url);
await mkdir(directory, { recursive: true, mode: 0o700 });
const save = (path, source) => writeFile(new URL(path, directory), source, { mode: 0o600 });
const aliases = source => source
  .replaceAll('from "@/components/reui/', 'from "../../vendor/reui/')
  .replaceAll('from "@/components/ui/', 'from "../../vendor/reui/')
  .replace('from "@/app/(create)/components/icon-placeholder"', 'from "../../icon-placeholder"');

const warning = original('c-alert-dialog-5.tsx', '3b07bd7feec0cedd21315e24c1153808843571d92b454d54d4f7604d45d420b1', alert);
await save('delete-task.tsx', aliases(warning)
  .replace('import { useState } from "react"','')
  .replace('  AlertDialogTrigger,\n','').replace('import { Button } from "@/components/ui/button"\n','').replace('import { Button } from "../../vendor/reui/button"\n','')
  .replace(/export function Pattern\(\) \{[\s\S]*?(?=  return)/,`export function DeleteTask({open, onOpenChange, name, onDelete, deleting, error, container}: {
  open: boolean; onOpenChange: (open: boolean) => void; name: string; onDelete: () => void;
  deleting: boolean; error: string; container: HTMLElement;
}) {\n`)
  .replace('onOpenChange={setOpen}', 'onOpenChange={next => { if (!deleting) onOpenChange(next) }}')
  .replace(/      <AlertDialogTrigger[\s\S]*?\/>\n/, '')
  .replace('<AlertDialogContent size="sm">','<AlertDialogContent size="sm" container={container}>')
  .replace('Delete chat?', 'Eliminar tarea')
  .replace(/<AlertDialogDescription>[\s\S]*?<\/AlertDialogDescription>/, '<AlertDialogDescription>Se eliminará «{name}» del proyecto y se quitarán sus vínculos en Planos, Diario de obra y Calendario. Se conservarán los archivos originales.</AlertDialogDescription>')
  .replace('        <AlertDialogFooter>', '        {error && <p role="alert" className="text-destructive text-sm">{error}</p>}\n        <AlertDialogFooter>')
  .replace('<AlertDialogCancel variant="ghost">Cancel', '<AlertDialogCancel variant="ghost" disabled={deleting}>Cancelar')
  .replace('onClick={() => setOpen(false)}', 'disabled={deleting}\n            onClick={onDelete}')
  .replace('            Delete\n', '            {deleting ? "Eliminando…" : "Eliminar tarea"}\n'));

const row = original('editable-detail-row.tsx', '90d25ed5c487b64f12713094eb1d337346c358be476d8b5021e0467a67faef41');
await save('editable-detail-row.tsx', aliases(row)
  .replaceAll('Edit ${label}', 'Editar ${label}').replaceAll('Discard ${label}', 'Cancelar ${label}')
  .replace('aria-label={saving ? `Saving ${label}` : `Save ${label}`}', 'aria-label={`Guardar ${label}`}')
  .replace(/\{saving \? \(\s*<Spinner[^>]+\/>\s*\) : \(\s*(<IconPlaceholder[\s\S]*?\/>)\s*\)\}/, '$1')
  .replace('import { Spinner } from "../../vendor/reui/spinner"\n', ''));

const sheet = original('ticket-details-sheet.tsx', 'ac0b3b8cf8e7f3ff918900cb85b0a86aca842555ed72e8bd438d4bc8a7b9793b');
const between = (start, end) => sheet.slice(sheet.indexOf(start), sheet.indexOf(end, sheet.indexOf(start)));
const shell = sheet.slice(sheet.indexOf('  return (\n    <TooltipProvider delay={180}>'), sheet.lastIndexOf('\n}'))
  .replace('onOpenChange={setSheetOpen}', 'onOpenChange={onOpenChange} onOpenChangeComplete={onOpenChangeComplete}')
  .replace(/        <SheetTrigger[\s\S]*?        \/>\n/, '')
  .replace('          side="right"', '          side="right"\n          container={container}\n          finalFocus={finalFocus}')
  .replace('                Ticket details', '                {title}')
  .replace('              <div className="flex shrink-0 items-center gap-1">', '              <div className="flex shrink-0 items-center gap-1">\n                {headerActions}')
  .replace('Close sheet', 'Cerrar detalle').replace('Review and edit ticket details.', 'Consulta y edita los datos de la tarea.')
  .replace(/(<div className="flex min-h-full flex-col px-2 pt-2 pb-6">)[\s\S]*?(\n              <\/div>\n            <\/ScrollArea>)/, '$1{children}$2')
  .replace('disabled={!hasEditingRows || isSaving}', 'disabled={!canSave || isSaving}')
  .replace('{isSaving ? <Spinner className="size-4" /> : null}', '')
  .replace('{isSaving ? "Saving" : "Save changes"}', '{saveLabel}')
  .replace('                      Close', '                      Cerrar');

const controls = [
  between('function getOptionLabel', 'function getRequestFormLabel'),
  between('function formatDueDate', 'function getCollaborators')
    .replace('function formatDueDate(value: string)', 'function formatDueDate(value: string, locale = "es-ES")')
    .replace('DateTimeFormat("en"', 'DateTimeFormat(locale')
    .replace('month: "short",\n    day: "numeric"', 'month: "2-digit",\n    day: "2-digit"'),
  between('function DetailValue', 'function SourceValue'),
  between('function SelectEditor', 'function RequestFormCombobox')
    .replaceAll('  onValueChange,\n}: {', '  onValueChange,\n  container,\n}: {\n  container: HTMLElement')
    .replace('<SelectContent className=', '<SelectContent container={container} className=')
    .replace('        align="start"', '        container={container}\n        align="start"')
    .replace('function DatePickerEditor({', 'function DatePickerEditor({\n  locale,')
    .replace('  value: string\n  disabled:', '  locale: string\n  value: string\n  disabled:')
    .replace('  const selectedDate = parseDateValue(value)', '  const { calendarLocale, labels, text } = taskDateLocale(locale)\n  const selectedDate = parseDateValue(value)')
    .replace('formatDueDate(value) : "Select due date"', 'formatDueDate(value, locale) : text.select')
    .replace('          mode="single"', '          mode="single"\n          locale={calendarLocale}\n          labels={labels}')
    .replace(/            if \(date\) \{\n              onValueChange\(formatDateValue\(date\)\)\n              setOpen\(false\)\n            \}/, '            onValueChange(date ? formatDateValue(date) : "")\n            setOpen(false)')
    .replace('        />\n      </PopoverContent>', '        />\n        {value ? <Button type="button" variant="ghost" size="sm" onClick={() => { onValueChange(""); setOpen(false) }}>{text.remove}</Button> : null}\n      </PopoverContent>'),
  between('function CollaboratorsCombobox', 'function TagList')
    .replace('  selectedMemberIds,', '  selectedMemberIds,\n  members,\n  container,')
    .replace('  selectedMemberIds: string[]', '  selectedMemberIds: string[]\n  container: HTMLElement\n  members: SupportMember[]')
    .replace('getCollaborators(selectedMemberIds)', 'selectedMemberIds.map(id => members.find(member => member.id === id)).filter((member): member is SupportMember => Boolean(member))')
    .replace('items={COLLABORATORS}', 'items={members}')
    .replace('        anchor={anchor}', '        container={container}\n        anchor={anchor}')
    .replace('No members found.', 'No se encontraron responsables.'),
  between('function CollaboratorList', 'function SlaBadge'),
  between('function StatusBadge', 'function UpdatesValue')
    .replace('status === "resolved"', 'status === "listo"').replace('        Resolved', '        {label}')
    .replace('status === "waiting"', 'status === "rev"').replace('        Waiting', '        {label}')
    .replace('      Open', '      {label}')
    .replace('  if (status === "listo")', '  const label = getOptionLabel(STATUS_OPTIONS, status)\n  if (status === "listo")'),
];

await save('ticket-details-sheet.tsx', aliases(`import { Fragment, useState, type FormEvent, type ReactNode } from "react"
import { Badge, badgeVariants } from "@/components/reui/badge"
import { cn } from "cn"
import { taskDateLocale } from "../../project-task-date-locale"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import { Button } from "@/components/ui/button"
import { Calendar } from "@/components/ui/calendar"
import { Combobox, ComboboxChip, ComboboxChips, ComboboxChipsInput, ComboboxContent, ComboboxEmpty, ComboboxItem, ComboboxList, ComboboxValue, useComboboxAnchor } from "@/components/ui/combobox"
import { Item, ItemContent, ItemDescription, ItemTitle } from "@/components/ui/item"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { TooltipProvider } from "@/components/ui/tooltip"
import { IconPlaceholder } from "@/app/(create)/components/icon-placeholder"
import { PRIORITY_OPTIONS, STATUS_OPTIONS, type TicketDetailsValue, type SupportMember, type TicketSelectOption } from "../../project-task-detail-data"
const FORM_ID = "sheet-9-ticket-details"
const mutedIconButtonClassName = "text-muted-foreground hover:text-foreground"
${controls.join('\n')}
export { DetailValue, PriorityValue, StatusBadge, SelectEditor, DatePickerEditor, CollaboratorsCombobox, CollaboratorList, formatDueDate }
export function TicketDetailsSheet({ sheetOpen, onOpenChange, onOpenChangeComplete, finalFocus, canSave, isSaving, saveLabel, title, handleSubmit, container, children, headerActions }: {
  sheetOpen: boolean; onOpenChange: (open: boolean) => void; onOpenChangeComplete: (open: boolean) => void;
  finalFocus: () => HTMLElement | null; canSave: boolean; isSaving: boolean; saveLabel: string; title: string;
  handleSubmit: (event: FormEvent<HTMLFormElement>) => void; container: HTMLElement; children: ReactNode; headerActions?: ReactNode;
}) {
${shell}
}
`));

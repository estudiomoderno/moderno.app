import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const license = process.env.REUI_LICENSE_KEY;
if (!license) throw Error('Se necesita la licencia ReUI Pro del entorno.');
const origin = 'https://reui.io';
const headers = { Authorization: 'Bearer ' + license };
let url = new URL('/r/base-nova/sheet-8.json', origin), response;
for (let attempt = 0; attempt < 4; attempt++) {
  response = await fetch(url, { headers, redirect: 'manual' });
  if (![301, 302, 307, 308].includes(response.status)) break;
  url = new URL(response.headers.get('location'), url);
  if (url.origin !== origin) throw Error('Redirección inesperada del registro ReUI.');
}
if (!response?.ok) throw Error(`Registro ReUI Sheet 8: HTTP ${response?.status}`);
const block = await response.json();
if (block.name !== 'sheet-8') throw Error('El registro no devolvió Sheet 8.');
function original(path, expected) {
  const code = block.files?.find(file => file.path === path)?.content;
  if (!code || createHash('sha256').update(code).digest('hex') !== expected) throw Error('Cambió el original de Sheet 8: ' + path);
  return code;
}
original('page.tsx', 'e62b67812d8d4c44729035a3c780763cf8ad34703a6c699277e9d3a00352db5d');
original('data.ts', '90af4e641e744bd5d9f2982b56257cb74b3eb31b666ba738dcca54d7f9ffc91f');
const source = original('quick-settings-sheet.tsx','81ddd3add31f9a62ed50672f50ef6773b478deaf5a25ed7f64aad0ac18493fbf');
function between(start, end) {
  const from = source.indexOf(start), to = source.indexOf(end, from + start.length);
  if (from < 0 || to < 0) throw Error('Cambió la composición original de Sheet 8: ' + start);
  return source.slice(from, to);
}
const rows = between('function FormRow(', '\nexport function QuickSettingsSheet()')
  .replace('function FormRow(', 'export function RelaySheetRow(')
  .replace('function SectionLabel(', 'export function RelaySheetSectionLabel(')
  .replace('`${title} hint`','`Ayuda sobre ${title}`');
const top = between('        <SheetContent','                <FieldSet className="gap-5">')
  .replace('showCloseButton={false}', 'showCloseButton={false}\n          container={container}\n          finalFocus={finalFocus}')
  .replace(/className="(inset-y-4[^"]+)"/, (_, classes) => `className={cn("${classes.replace('100svh', '100dvh')}", fullScreenMobile && "max-sm:inset-0 max-sm:h-dvh max-sm:w-full max-sm:rounded-none", className)}`)
  .replace('Notification Relay', '{title}')
  .replace('              <SheetClose','              {headerActions}\n              <SheetClose')
  .replace('aria-label="Close sheet"', 'aria-label="Cerrar panel"\n                    disabled={busy}')
  .replace('          </SheetHeader>', '            {description && <SheetDescription className="px-4 pt-4">{description}</SheetDescription>}\n          </SheetHeader>')
  .replace('id={FORM_ID}', 'id={formId}');
const end = source.slice(source.indexOf('              </form>'))
  .replace(/(<SheetFooter[^>]+>)[\s\S]*?(<\/SheetFooter>)/, `{footer !== false && $1
            {footer ?? <>
              <Button type="button" variant="outline" className="w-full" disabled={busy} onClick={onClose}>{cancelLabel}</Button>
              <Button type="submit" form={formId} className="w-full" disabled={busy || disabled}>{busy ? "Guardando…" : submitLabel}</Button>
            </>}
          $2}`);
const dir = new URL('./licensed/', import.meta.url);
await mkdir(dir, {recursive:true, mode:0o700});
await writeFile(new URL('relay-sheet.tsx',dir),`// ReUI Pro Sheet 8 · Base Nova · licensed Moderno.app end product.
import type { ComponentProps, FormEvent, ReactNode } from "react"
import { cn } from "cn"
import { Button } from "../vendor/reui/button"
import { Field, FieldContent, FieldLabel, FieldLegend, FieldSet } from "../vendor/reui/field"
import { ScrollArea } from "../vendor/reui/scroll-area"
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "../vendor/reui/sheet"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../vendor/reui/tooltip"
import { IconPlaceholder } from "../icon-placeholder"

${rows}
export function RelaySheet({ container, title, formId, onClose, onSubmit, children, footer, headerActions, description, busy = false, disabled = false,
  cancelLabel = "Cancelar", submitLabel = "Guardar cambios", fullScreenMobile = false, className, finalFocus }: {
  container?: HTMLElement; title: string; formId: string; onClose: () => void; onSubmit?: (event: FormEvent<HTMLFormElement>) => void;
  children: ReactNode; footer?: ReactNode; headerActions?: ReactNode; description?: ReactNode; busy?: boolean; disabled?: boolean; cancelLabel?: string;
  submitLabel?: string; fullScreenMobile?: boolean; className?: string; finalFocus?: ComponentProps<typeof SheetContent>["finalFocus"];
}) {
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!busy && !disabled) onSubmit?.(event)
  }
  return (
    <TooltipProvider>
      <Sheet open onOpenChange={(open, details) => {
        if (open) return
        details.cancel()
        if (!busy) onClose()
      }}>
${top}
                <FieldSet className="gap-5">
                  <FieldLegend className="sr-only">{title}</FieldLegend>
                  {children}
                </FieldSet>
${end}
`,{mode:0o600});

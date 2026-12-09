import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const license = process.env.REUI_LICENSE_KEY;
if (!license) throw Error('La compilación necesita la licencia ReUI del entorno.');
const origin = 'https://reui.io';
let url = new URL('/r/base-nova/timeline-4.json', origin);
const options = { headers: { Authorization: 'Bearer ' + license }, redirect: 'manual' };
let response = await fetch(url, options);
for (let redirects = 0; [301, 302, 303, 307, 308].includes(response.status) && redirects < 4; redirects++) {
  url = new URL(response.headers.get('location'), url);
  if (url.origin !== origin) throw Error('Redirección inesperada del registro ReUI.');
  response = await fetch(url, options);
}
if (!response.ok) throw Error('Registro ReUI Timeline 4: HTTP ' + response.status);
const block = await response.json();
if (block.name !== 'timeline-4') throw Error('El registro no devolvió Timeline 4.');
function original(path, expected) {
  const code = block.files?.find(file => file.path === path)?.content;
  if (!code || createHash('sha256').update(code).digest('hex') !== expected) {
    throw Error('Cambió el código original de Timeline 4: ' + path + '.');
  }
  return code;
}
original('page.tsx', '769b0e9e05c21f6425129c0ca2b7bea348160c13110df11c46eb2ec67ba690e6');
original('data.tsx', 'e0b6eaef54ff72977e029419d3a443f6c001ab312f4dadd0af9593c4e96e0f24');
const source = original('activity-timeline.tsx', '3a2704b9281bc6b6ad3982a083d482aaae742186f1c5f512ded6631e59d57981');
function between(start, end) {
  const first = source.indexOf(start), last = source.indexOf(end, first + start.length);
  if (first < 0 || last < 0) throw Error('No se encontró la composición esperada de Timeline 4.');
  return source.slice(first, last);
}

const participants = between('function getInitials(', '\nfunction MetaBadge(')
  .replace(/        <span className="text-muted-foreground">\(\{attachment\.size\}\)<\/span>\n/, '')
  .replace('function AttachmentButtonGroup({\n  attachment,','function AttachmentButtonGroup({\n  attachment,\n  container,')
  .replace('  attachment: ActivityAttachment','  attachment: DiaryAttachment\n  container: HTMLElement')
  .replace('className="min-w-0 shrink justify-start gap-2 px-2.5"', 'className="min-w-0 shrink justify-start gap-2 px-2.5"\n        onClick={attachment.onOpen}')
  .replace(/      <Button\n        type="button"\n        variant="outline"\n        size="sm"\n        className="px-2"[\s\S]+?      <\/Button>/, `      {attachment.onTask && <DropdownMenu>
        <DropdownMenuTrigger render={<Button type="button" variant="outline" size="sm" className="px-2"
          aria-label={"Acciones de la foto " + attachment.name} />}>
          <EllipsisVerticalIcon className="size-3.5" aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent container={container} align="end" sideOffset={6} className="w-48">
          <DropdownMenuItem onClick={attachment.onTask}>
            <ListChecksIcon aria-hidden="true" />{attachment.taskName ? "Abrir tarea" : "Crear tarea"}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>}`)
  .replace('  extra = [],','  extra = [],\n  container,')
  .replace('  extra?: ActivityParticipant[]','  extra?: ActivityParticipant[]\n  container: HTMLElement')
  .replace('more: ${extra.map', 'asistentes más: ${extra.map')
  .replace('<PopoverContent align=', '<PopoverContent container={container} align=')
  .replace('                  Participants','                  Asistentes')
  .replace('<Avatar key={participant.name} className="size-5">','<Avatar key={participant.name} title={participant.name} aria-label={participant.name} className="size-5">');

const actions = between('function ActivityActionMenu(', '\nexport function ActivityTimeline(')
  .replace(/function ActivityActionMenu[\s\S]*?  return \(/, 'function ActivityActionMenu({ item, container }: { item: DiaryActivity; container: HTMLElement }) {\n  return (')
  .replace('Open actions for ${item.target}', 'Acciones de ${item.target}')
  .replace('<DropdownMenuContent align=', '<DropdownMenuContent container={container} align=')
  .replace(/        <DropdownMenuGroup>[\s\S]+?      <\/DropdownMenuContent>/, `        <DropdownMenuGroup>
          <DropdownMenuItem onClick={item.onEdit}><PencilIcon aria-hidden="true" />Editar visita</DropdownMenuItem>
        </DropdownMenuGroup>
      </DropdownMenuContent>`);

const timeline = source.slice(source.indexOf('export function ActivityTimeline('))
  .replace('ActivityTimeline()', 'ActivityTimeline({ items, header, empty, container }: { items: DiaryActivity[]; header: ReactNode; empty: ReactNode; container: HTMLElement })')
  .replace(/      <h1[\s\S]+?<\/h1>/, '      {header}')
  .replace('<Timeline defaultValue={0}>', '{items.length ? <Timeline defaultValue={0}>')
  .replace('activityItems.map((item)', 'items.map((item, index)')
  .replace('step={item.id}', 'step={index + 1}')
  .replace('<TimelineTitle className="min-w-0 text-sm leading-5">', '<TimelineTitle className="min-w-0 text-sm leading-5 wrap-anywhere">')
  .replace('<ActivityActionMenu item={item} />', '<ActivityActionMenu item={item} container={container} />')
  .replace('item.detail && !item.ctaLabel', 'item.detail')
  .replace('max-w-[60ch] text-sm leading-5">', 'max-w-[60ch] text-sm leading-5 whitespace-pre-wrap wrap-anywhere" data-slot="visit-notes">')
  .replace('extra={item.extraParticipants}', 'extra={item.extraParticipants}\n                  container={container}')
  .replace(/              \{item\.detail && item\.ctaLabel[\s\S]+?(?=              \{item\.attachments)/, '')
  .replace('              {item.attachments ? (','              {item.relatedTasks}\n              {item.attachments ? (')
  .replace('<AttachmentButtonGroup\n                      key={attachment.name}\n                      attachment={attachment}\n                    />', `
                    <div className="flex min-w-0 max-w-full flex-col items-start gap-1.5" key={attachment.key}>
                      {attachment.preview}
                      <AttachmentButtonGroup attachment={attachment} container={container} />
                      {attachment.taskName && <Button type="button" size="sm" variant="ghost" onClick={attachment.onTask}
                        className="max-w-full justify-start gap-1.5 px-0" title={attachment.taskName}>
                        <ListChecksIcon aria-hidden="true" /><span className="truncate">{attachment.taskName}</span>
                      </Button>}
                    </div>`)
  .replace('                {item.meta ? <MetaBadge {...item.meta} /> : null}\n', '')
  .replace(/\n              \{item\.rating[\s\S]*? : null\}/, '')
  .replace('      </Timeline>', '      </Timeline> : empty}');

const directory = new URL('./licensed/', import.meta.url);
await mkdir(directory, { recursive: true });
await writeFile(new URL('project-diary-activity.tsx', directory), `// ReUI Pro Timeline 4 · licensed Moderno.app end product.
import type { ReactNode } from "react"
import { EllipsisVerticalIcon, ListChecksIcon, PaperclipIcon, PencilIcon } from "lucide-react"
import { cn } from "cn"
import { Avatar, AvatarFallback, AvatarGroup, AvatarGroupCount, AvatarImage } from "../vendor/reui/avatar"
import { Button } from "../vendor/reui/button"
import { ButtonGroup } from "../vendor/reui/button-group"
import { DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuTrigger } from "../vendor/reui/dropdown-menu"
import { Popover, PopoverContent, PopoverTrigger } from "../vendor/reui/popover"
import { Timeline, TimelineContent, TimelineDate, TimelineHeader, TimelineIndicator, TimelineItem, TimelineSeparator, TimelineTitle } from "../vendor/reui/timeline"
import { IconPlaceholder } from "../icon-placeholder"
import type { DiaryActivity, DiaryAttachment, ActivityParticipant } from "../project-diary"

${participants.replace(/<IconPlaceholder\s+lucide="PaperclipIcon"\s+tabler="IconPaperclip"\s+hugeicons="Attachment02Icon"\s+phosphor="PaperclipIcon"\s+remixicon="RiAttachment2"/, '<PaperclipIcon')}
${actions}
${timeline}
`, {mode:0o600});

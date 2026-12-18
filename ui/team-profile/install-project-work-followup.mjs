import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const origin = 'https://reui.io';
const license = process.env.REUI_LICENSE_KEY;
if (!license) throw Error('Se necesita la licencia ReUI Pro del entorno.');
async function registry(name) {
  const headers = { Authorization: 'Bearer ' + license };
  let url = new URL('/r/base-nova/' + name + '.json', origin);
  for (let attempt = 0; attempt < 4; attempt++) {
    const response = await fetch(url, { headers, redirect: 'manual' });
    if ([301, 302, 307, 308].includes(response.status)) {
      url = new URL(response.headers.get('location'), url);
      if (url.origin !== origin) throw Error('Redirección inesperada del registro ReUI.');
      continue;
    }
    if (!response.ok) throw Error(name + ': HTTP ' + response.status);
    const block = await response.json();
    if (block.name !== name) throw Error('El registro no devolvió ' + name + '.');
    return block;
  }
  throw Error('Demasiadas redirecciones en el registro ReUI.');
}
function source(block, path, sha) {
  const content = block.files?.find(file => file.path === path)?.content;
  if (!content || createHash('sha256').update(content).digest('hex') !== sha) throw Error('Cambió el original: ' + path + '.');
  return content;
}
function between(code, start, end) {
  const from = code.indexOf(start), to = code.indexOf(end, from + start.length);
  if (from < 0 || to < 0) throw Error('Cambió la composición original: ' + start);
  return code.slice(from, to);
}
const [block, example] = await Promise.all([registry('data-grid-grouping-7'), registry('c-toggle-group-8')]);
source(block,'page.tsx','e134251824e7a3d05125e566b1a115410d8c1ab2251f5764df9d9cb1113db0e2');
source(block,'data.tsx','feda28656cf3b2797b8522c4d6ff7bf98ca6bf16cfb5248e401b99eccb004055');
const columns = source(block, 'columns.tsx', '20e7feff59202b0207decd40a9c77f0d91c5200f7fb80d4dc4a75a87d981c756');
const board = source(block, 'data-grid-view.tsx', '07f3e4f5a29d420c61422e5125a4a838740744fca3eb73f2df2a36e026c13a0c');
const group = source(block, 'group-section.tsx', '43e980c5e0ad8f7bccfddef7e138a6f006ab740d95593581b084f7ec44178853');
const toggle = source(example,'c-toggle-group-8.tsx','121c00e6b62f7f1c1970c6c342e8398e9f7cd529c7b5729221fc5022d4d3287f');
const progress = between(columns,'type ProgressTone','function ClientCell')
  .replace('bg-emerald-500', 'bg-(--moderno-success-text)')
  .replace('bg-amber-500', 'bg-(--moderno-warning-text)')
  .replace('bg-sky-500', 'bg-(--moderno-info-text)')
  + between(columns,'function CompletionCell','function CrewCell')
  .replace('function CompletionCell({ row }: { row: DeliveryRow })', 'export function CompletionCell({ completion }: { completion: number | null })')
  .replaceAll('row.completion','completion').replace('% complete','% de ejecución').replace('aria-label={`${completion}% de ejecución`}', 'role="progressbar" aria-label="Avance de ejecución" aria-valuenow={completion}');
const metric = between(board,'function BoardMetric','export function DeliveryBoardDataGridView').replace('function BoardMetric','export function BoardMetric');
const header = between(board,'<FrameHeader className=', '\n          <div className="flex min-w-0 flex-col">');
const panel = between(board,'<FramePanel className=', '\n          {/* Toolbar.')
  .replace('className="', 'className="flex min-h-0 flex-col ');
const toolbar = between(board,'<div className="flex flex-col gap-3 px-3 py-3 lg:flex-row', '\n            <InputGroup className=')
  .replace('className="flex', 'className="flex shrink-0');
const search = between(board,'<InputGroup className=', '\n\n            {/* View controls */')
  .replace('Search engagements...','Buscar trabajos…').replace('Search engagements','Buscar trabajos').replace('Clear search','Limpiar búsqueda');
const band = between(group,'<div className="bg-muted/50', '\n        <span id={headingId}');
const toggleGroup = between(toggle,'<ToggleGroup defaultValue=', '\n        <ToggleGroupItem');
const dir = new URL('./licensed/project-work-followup/',import.meta.url);
await mkdir(dir,{recursive:true,mode:0o700});
await writeFile(new URL('layout.tsx',dir),`import type { ComponentProps, ReactNode } from "react"
import { cn } from "cn"
import { CalendarRangeIcon, ListIcon } from "lucide-react"
import { Badge } from "../../vendor/reui/badge"
import { Frame, FrameDescription, FrameHeader, FramePanel, FrameTitle } from "../../vendor/reui/frame"
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "../../vendor/reui/input-group"
import { ToggleGroup, ToggleGroupItem } from "../../vendor/reui/toggle-group"
import { IconPlaceholder } from "../../icon-placeholder"

${progress}
${metric}
export function ObraFollowupFrame({ toolbarContent, metrics, children }: { toolbarContent: ReactNode; metrics: ReactNode; children: ReactNode }) {
  return <section className="flex w-full min-h-0 min-w-0 flex-1 flex-col" aria-label="Seguimiento de obra">
    <Frame className="min-h-0 flex-1" data-obra-followup-frame>
      ${header}
        <div className="flex min-w-0 flex-col"><FrameTitle>Seguimiento de obra</FrameTitle>
          <FrameDescription>Capítulos y trabajos de ejecución</FrameDescription></div>
        <div className="flex min-w-0 flex-wrap items-center gap-3">{metrics}</div>
      </FrameHeader>
      ${panel}
        {toolbarContent}
        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto pb-[var(--studio-tool-clearance,0px)]" data-obra-followup-body>
          {children}
        </div>
      </FramePanel>
    </Frame>
  </section>
}
export function ObraFollowupToolbar({ searchQuery, setSearchQuery, children }: { searchQuery: string; setSearchQuery: (query: string) => void; children: ReactNode }) {
  return ${toolbar}
    ${search}
    <div className="flex min-w-0 flex-wrap items-center gap-1.5 lg:justify-end">{children}</div>
  </div>
}
export function ObraChapterBand({ headingId, title, tint, count, average, controls }: { headingId: string; title: string; tint: string; count: number; average: number | null; controls: ReactNode }) {
  return ${band}
    <span className="size-2.5 shrink-0 rounded-full" style={{backgroundColor:tint}} aria-hidden="true" />
    <span id={headingId} className="min-w-0 truncate text-sm font-semibold" title={title}>{title}</span>
    <Badge variant="outline" size="sm" className="tabular-nums">{count}</Badge>
    {average !== null ? <span className="text-muted-foreground ms-auto text-xs tabular-nums" aria-label={\`Avance del capítulo \${average}%\`}>{average}%</span> : <span className="ms-auto" />}
    {controls}
  </div>
}
export type WorkView = "timeline" | "followup"
export function WorkViewSelector({ value, onChange }: { value: WorkView; onChange: (view: WorkView) => void }) {
  return <div className="flex items-center justify-center">
    ${toggleGroup.replace('defaultValue={["list"]}', 'value={[value]} onValueChange={values => { const next = values[0]; if (next === "timeline" || next === "followup") onChange(next) }} aria-label="Vista de Obra"')}
      <ToggleGroupItem value="followup" aria-label="Seguimiento"><ListIcon aria-hidden="true" /> Seguimiento</ToggleGroupItem>
      <ToggleGroupItem value="timeline" aria-label="Cronograma"><CalendarRangeIcon aria-hidden="true" /> Cronograma</ToggleGroupItem>
    </ToggleGroup>
  </div>
}
`,{mode:0o600});

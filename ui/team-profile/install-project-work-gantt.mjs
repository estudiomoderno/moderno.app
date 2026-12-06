import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const license = process.env.REUI_LICENSE_KEY;
if (!license) throw Error('Se necesita la licencia ReUI Pro del entorno.');
const origin = 'https://reui.io';
let url = new URL('/r/base-nova/gantt-1.json', origin);
const options = { headers: { Authorization: 'Bearer ' + license }, redirect: 'manual' };
let response = await fetch(url, options);
for (let count = 0; count < 4 && [301, 302, 303, 307, 308].includes(response.status); count++) {
  url = new URL(response.headers.get('location'), url);
  if (url.origin !== origin) throw Error('Redirección inesperada del registro ReUI.');
  response = await fetch(url, options);
}
if (!response.ok) throw Error('ReUI Gantt 1: HTTP ' + response.status);
const resource = await response.json();
if (resource.name !== 'gantt-1') throw Error('El registro no devolvió Gantt 1.');
function original(path, expected) {
  const code = resource.files?.find(file => file.path === path)?.content;
  if (!code || createHash('sha256').update(code).digest('hex') !== expected) {
    throw Error('Cambió el código original de Gantt 1: ' + path + '.');
  }
  return code;
}
original('page.tsx', 'b8c86c0f7fc1ccc4b2f9c785fd950dbc1505cf2e47ca35447f645a480815c855');
original('data.ts', '4131c3da74a09da1384816191dd5d58bedb8a17c581e4ac43176ef08baaf1982');
const demo = original('demo.tsx', '7074ed7d0a59acd28850ec3ea00cc5f4af17fdf8e2dde1c2a56c3f7254b86ec3');
function between(start, end) {
  const first = demo.indexOf(start), last = demo.indexOf(end, first + start.length);
  if (first < 0 || last < 0) throw Error('No se encontró la composición esperada del Gantt.');
  return demo.slice(first, last);
}

// Retain the block's main card, navigation, splitter, labels and progress.
// Demo-only task forms, settings and fictional data are outside this screen.
const card = between('    <div className="bg-background flex h-svh', '\n      <Dialog\n')
  .replace('<div className="bg-background flex h-svh w-full flex-col p-4">', '<section aria-label="Cronograma de obra" className="obra-timeline bg-background flex h-svh w-full flex-col p-4">')
  .replace(/        <Gantt[\s\S]*?          className="min-h-0 flex-1"\n        >/, '        <Gantt {...props} className="min-h-0 flex-1">')
  .replace(/              <GanttToolbar>[\s\S]*?              <\/GanttToolbar>\n/, '')
  .replace('          <GanttView />', '          {children ?? <GanttView />}')
  + '\n    </section>';
const labels = between('      // Progress reads as a compact ring', '\n    },\n    [taskMeta, rollupByParent]')
  .replaceAll('% complete', '% completado')
  .replace('                    role="img"', '                    role="img"\n                    tabIndex={0}')
  .replace('if (depth === 0)', 'if (chapter)')
  .replace(/      const status = taskMeta[\s\S]*?(?=      return \()/, '')
  .replace('STATUS_META[status].dot', 'done ? "bg-emerald-500" : "border-muted-foreground/40 border-2 bg-transparent"')
  .replace(/          \{locked && \([\s\S]*?          \)\}\n/, '');
const progress = between('function ProgressRing(', '\n/**\n * Assignee column cell:');
const directory = new URL('./licensed/project-work-gantt/', import.meta.url);
await mkdir(directory, { recursive: true, mode: 0o700 });
await writeFile(new URL('layout.tsx', directory), `import type { ComponentProps, ReactNode } from "react"
import { cn } from "cn"
import { IconPlaceholder } from "../../icon-placeholder"
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "../../calendar-ui/tooltip"
import { Card } from "../../vendor/reui/card"
import { Gantt } from "../../vendor/reui/gantt/gantt"
import { GanttNav, GanttNavToday, GanttScaleSwitcher, GanttNavPrev, GanttNavNext, GanttTitle } from "../../vendor/reui/gantt/gantt-nav"
import { GanttView } from "../../vendor/reui/gantt/gantt-view"

export function ProjectTimeline({ children, ...props }: ComponentProps<typeof Gantt> & { children?: ReactNode }) {
  return (
${card}
  )
}
export function WorkResourceLabel({ title, chapter, done, rollup }: {
  title: string; chapter: boolean; done: boolean; rollup: number | null
}) {
${labels.replaceAll('resource.title', 'title').replaceAll('<span className="truncate">{title}</span>', '<span className="truncate" title={title}>{title}</span>')}
}

${progress}
`, { mode: 0o600 });

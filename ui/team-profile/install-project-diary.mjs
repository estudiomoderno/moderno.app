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
const source = block.files?.find(file => file.path === 'activity-timeline.tsx')?.content;
const expected = '3a2704b9281bc6b6ad3982a083d482aaae742186f1c5f512ded6631e59d57981';
if (block.name !== 'timeline-4' || !source || createHash('sha256').update(source).digest('hex') !== expected) {
  throw Error('Cambió la fuente de ReUI Timeline 4. Revisa la adaptación antes de compilar.');
}
const timeline = source.slice(source.indexOf('export function ActivityTimeline()'));
const classes = Object.fromEntries([
  ['section', '<section'], ['item', '<TimelineItem'], ['header', '<TimelineHeader'],
  ['separator', '<TimelineSeparator'], ['title', '<TimelineTitle'], ['content', '<TimelineContent'],
  ['date', '<TimelineDate'],
].map(([key, tag]) => [key, timeline.slice(timeline.indexOf(tag)).match(/className="([^"]+)"/)?.[1]]));
classes.indicator = timeline.match(/<TimelineIndicator[\s\S]*?className=\{cn\(\s*"([^"]+)"/)?.[1];
if (Object.values(classes).some(value => !value)) throw Error('Faltan estilos originales de Timeline 4.');
const directory = new URL('./licensed/', import.meta.url);
await mkdir(directory, { recursive: true });
await writeFile(new URL('project-diary-timeline.ts', directory),
  '// ReUI Pro Timeline 4 · licensed Moderno.app end product.\nexport const timelineStyles = ' + JSON.stringify(classes, null, 2) + ';\n');

import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const license = process.env.REUI_LICENSE_KEY;
if (!license) throw Error('La compilación necesita la licencia ReUI del entorno.');

const origin = 'https://reui.io';
let url = new URL('/r/base-nova/card-21.json', origin);
const options = {
  headers: { Authorization: 'Bearer ' + license },
  redirect: 'manual',
};
let response = await fetch(url, options);
for(let redirects=0;[301,302,303,307,308].includes(response.status)&&redirects<4;redirects++){
  url=new URL(response.headers.get('location'),url);
  if(url.origin!==origin)throw Error('Redirección inesperada del registro ReUI.');
  response=await fetch(url,options);
}
if (!response.ok) throw Error('Registro ReUI card-21: HTTP ' + response.status);

const block = await response.json();
const source = block.files?.find(file => file.path === 'card-item.tsx')?.content;
const expected = 'e6b705a688c98713c20e8ec422cd825cd036c2271103f0c5ebc4349a1182ee6d';
if (block.name !== 'card-21' || !source || createHash('sha256').update(source).digest('hex') !== expected) {
  throw Error('Cambió la fuente de ReUI card-21. Revisa la adaptación antes de compilar.');
}

// Retain the block's icon tile and typography in the denser Moderno Item.
const classes = [...source.matchAll(/className="([^"]+)"/g)].map(([, value]) => value);
const styles = {
  icon: source.match(/"(border-background flex size-10[^"]+)"/)[1],
  title: classes.find(value => value.startsWith('text-foreground hover:text-primary')),
  details: classes.find(value => value.startsWith('flex items-center gap-1.5')),
  client: classes.find(value => value.startsWith('text-foreground text-xs leading-relaxed')),
  separator: classes.find(value => value.startsWith('bg-muted-foreground/40')),
  due: classes.find(value => value.startsWith('text-muted-foreground text-xs leading-relaxed')),
};
const folder = new URL('./licensed/', import.meta.url);
await mkdir(folder, { recursive: true, mode: 0o700 });
await writeFile(new URL('project-deadline-styles.ts', folder),
  '// ReUI Pro Card 21 · licensed Moderno.app end product.\nexport const deadlineCard = ' + JSON.stringify(styles, null, 2) + ';\n',
  { mode: 0o600 });

import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const license = process.env.REUI_LICENSE_KEY;
if (!license) throw Error('La compilación necesita la licencia ReUI del entorno.');
const origin = 'https://reui.io';
let url = new URL('/r/base-nova/app-shell-16.json', origin);
const options = { headers: { Authorization: 'Bearer ' + license }, redirect: 'manual' };
let response = await fetch(url, options);
for (let redirects = 0; [301, 302, 303, 307, 308].includes(response.status) && redirects < 4; redirects++) {
  url = new URL(response.headers.get('location'), url);
  if (url.origin !== origin) throw Error('Redirección inesperada del registro ReUI.');
  response = await fetch(url, options);
}
if (!response.ok) throw Error('Registro ReUI app-shell-16: HTTP ' + response.status);
const block = await response.json();
if (block.name !== 'app-shell-16') throw Error('El registro no devolvió app-shell-16.');

function original(path, expectedHash) {
  const source = block.files?.find(file => file.path === path)?.content;
  if (!source || createHash('sha256').update(source).digest('hex') !== expectedHash) {
    throw Error('Cambió la fuente de ReUI ' + path + '. Revisa la adaptación antes de compilar.');
  }
  return source;
}

const sidebar = original('inner-sidebar.tsx', '4304b2d492e43fdad0df8b8d6d320cf9695209904fe43b36933fc7c109971388');
const nav = original('inner-sidebar-nav.tsx', 'eddcc31861f1702bcd6063b4484755bd1d1f5fbd0cdd4f43ea0d352a8d181df6');
const row = nav.slice(nav.indexOf('export function InnerNavButton'), nav.indexOf('function SectionAction'));

const folder = new URL('./licensed/', import.meta.url);
await mkdir(folder, { recursive: true, mode: 0o700 });
await writeFile(new URL('project-plan-sidebar.tsx', folder), [
  '// ReUI Pro App Shell 16 · licensed Moderno.app end product.',
  sidebar,
  'import { Button } from "../vendor/reui/button"',
  'import { Badge, type BadgeProps } from "../vendor/reui/badge"',
  'import { cn } from "cn"',
  'type InnerNavItem = { label: string; icon: ReactNode; iconClassName?: string; badge?: ReactNode; badgeVariant?: BadgeProps["variant"] }',
  row,
].join('\n'), { mode: 0o600 });

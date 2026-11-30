import { mkdir, writeFile } from 'node:fs/promises';

const license = process.env.REUI_LICENSE_KEY;
if (!license) throw Error('La compilación necesita la licencia ReUI del entorno.');
const origin = 'https://reui.io';
let url = new URL('/r/base-nova/form-3.json', origin);
const options = { headers: { Authorization: 'Bearer ' + license }, redirect: 'manual' };
let response = await fetch(url, options);
for (let redirects = 0; [301, 302, 303, 307, 308].includes(response.status) && redirects < 4; redirects++) {
  url = new URL(response.headers.get('location'), url);
  if (url.origin !== origin) throw Error('Redirección inesperada del registro ReUI.');
  response = await fetch(url, options);
}
if (!response.ok) throw Error('Registro ReUI form-3: HTTP ' + response.status);
const block = await response.json();
const section = block.files?.find(file => file.path === 'invoice-section.tsx');
if (block.name !== 'form-3' || !section?.content) throw Error('El registro no devolvió la sección de form-3.');
const folder = new URL('./licensed/', import.meta.url);
await mkdir(folder, { recursive: true, mode: 0o700 });
await writeFile(new URL('invoice-section.tsx', folder),
  section.content.replace('@/components/reui/badge', '../vendor/reui/badge'), { mode: 0o600 });

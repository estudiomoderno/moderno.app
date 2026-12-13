import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const origin = 'https://reui.io';
const resource = 'c-field-7';
const expected = '6c8a842e0d071ca030de93f5be9e583652cbb9e7fff52cfca605ebfacceb171c';
let url = new URL(`/r/base-nova/${resource}.json`, origin);
let response;
for (let redirects = 0; redirects < 5; redirects++) {
  response = await fetch(url, { redirect: 'manual' });
  if (![301, 302, 303, 307, 308].includes(response.status)) break;
  url = new URL(response.headers.get('location'), url);
  if (url.origin !== origin) throw Error(`Redirección inesperada del registro ReUI ${resource}`);
}
if (!response?.ok) throw Error(`Registro ReUI ${resource}: HTTP ${response?.status}`);
const block = await response.json();
const source = block.files?.find(file => file.path === `${resource}.tsx`)?.content;
if (block.name !== resource || !source || createHash('sha256').update(source).digest('hex') !== expected) {
  throw Error(`Cambió el original de ReUI Base Nova ${resource}`);
}

const row = source.match(/<Field orientation="horizontal">\s*<FieldContent>\s*<FieldTitle>Email Notifications<\/FieldTitle>[\s\S]*?<\/Field>/)?.[0];
if (!row) throw Error(`Falta la fila original con Switch de ${resource}`);
const retention = row
  .replace('<FieldTitle>Email Notifications</FieldTitle>', '<FieldTitle id={id + "-label"}>{title}</FieldTitle>')
  .replace('Receive emails about account activity.', '{description}')
  .replace('<FieldDescription>', '<FieldDescription id={id + "-description"}>')
  .replace('<Switch id="settings-email-notif" defaultChecked />', '<Switch id={id} aria-labelledby={id + "-label"} aria-describedby={id + "-description"} defaultChecked={checked} disabled={disabled} onCheckedChange={onChange} />');

const folder = new URL('./licensed/', import.meta.url);
await mkdir(folder, { recursive: true, mode: 0o700 });
await writeFile(new URL('tax-field-7.tsx', folder), `// ReUI Base Nova ${resource}, MIT. https://reui.io/components/field/c-field-7\n// SHA-256: ${expected}\nimport { Field, FieldContent, FieldDescription, FieldTitle } from "../vendor/reui/field";\nimport { Switch } from "../vendor/reui/switch";\n\nexport function TaxFieldSwitch({ id, title, description, checked, disabled, onChange }: { id: string; title: string; description: string; checked: boolean; disabled: boolean; onChange: (value: boolean) => void; }) {\n  return (\n    ${retention}\n  );\n}\n`, { mode: 0o600 });

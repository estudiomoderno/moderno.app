import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const license = process.env.REUI_LICENSE_KEY;
if (!license) throw Error('Se necesita la licencia de ReUI Pro');
const origin = 'https://reui.io';
async function load(id) {
  let url = new URL('/r/base-nova/' + id + '.json', origin);
  let response;
  for (let redirects = 0; redirects < 5; redirects++) {
    response = await fetch(url, {headers: {Authorization: 'Bearer ' + license}, redirect: 'manual'});
    if (![301, 302, 303, 307, 308].includes(response.status)) break;
    url = new URL(response.headers.get('location'), url);
    if (url.origin !== origin) throw Error('Redirección inesperada del registro ReUI');
  }
  if (!response?.ok) throw Error('Registro ReUI ' + id + ': HTTP ' + response?.status);
  const block = await response.json();
  if (block.name !== id) throw Error('Falta el recurso original ' + id);
  return block.files;
}

const [profile, billing, settings] = await Promise.all(['profile-3', 'profile-8', 'settings-3'].map(load));
const sourceHashes = {};
function original(files, path, hash, id) {
  const code = files.find(file => file.path === path)?.content;
  if (!code || createHash('sha256').update(code).digest('hex') !== hash) {
    throw Error('Cambió el original de ' + id + ': ' + path);
  }
  sourceHashes[id + '/' + path] = hash;
  return code;
}
function styles(code, selectors) {
  const classes = Array.from(code.matchAll(/className="([^"]+)"/g), match => match[1]);
  return Object.fromEntries(Object.entries(selectors).map(([key,index]) => [key, classes[index]]));
}
const layouts = {
  profile: styles(original(profile, 'profile.tsx', '6beafa4f50b0443184ee15272a7ea2313b5ab3b5502fbbfa5550ba6826a4fc03', 'profile-3'), {
    page: 0, heading: 1, title: 2, description: 3, card: 4, body: 5, avatar: 6, divider: 7,
    section: 8, grid: 9, field: 10, footer: 28, footerRow: 29, footerActions: 31, sectionHeading: 32,
    sectionTitle: 33, sectionDescription: 34,
  }),
  photo: styles(original(profile, 'image-upload-field.tsx', '12743984422e90a2b1700a942d2a17f0ceff15247954ab0a5767ac0a1828051a', 'profile-3'), {
    row: 0, media: 1, avatar: 2, fallback: 3, icon: 4, content: 6, heading: 7, title: 8, actions: 9, input: 11,
  }),
  billing: styles(original(billing, 'profile.tsx', '0f32dd14d7ed5695702a84d22741dfec7fd748daceb860cc10eb7f4e9956e97a', 'profile-8'), {
    page: 0, header: 1, heading: 2, title: 3, description: 4, back: 5, cards: 6,
  }),
  plan: styles(original(billing, 'plan-summary-card.tsx', 'f4a06e8c25d2f8d81e0fcb6b4234effb96c0898a4d4f5862c1e1806271e153e2', 'profile-8'), {
    card: 0, body: 1, identity: 3, copy: 4, label: 7, description: 9,
  }),
  invoices: styles(original(billing, 'invoice-history-card.tsx', '5190fbb44d791c484aae8d626656d77da7e0e1aa75c67f397c1ca83c4fb1d3a6', 'profile-8'), {
    card: 0, body: 1, scroll: 2,
  }),
  settings: styles(original(settings, 'general-settings.tsx', 'b524758587dac5022cd56afc928578153795ba52c8c0f12cc7118e740fd88f7e', 'settings-3'), {
    frame: 0, heading: 1, panel: 2, fields: 3, footer: 13,
  }),
};

const settingField = original(settings, 'setting-field.tsx', 'fc4503b7aa383490f7e3d3ffc80ba88b65af05594ec5fc715a31bdcbc90f007c', 'settings-3')
  .replace('@/components/reui/badge', '../vendor/reui/badge')
  .replace('@/components/ui/field', '../vendor/reui/field');
const billingSection = original(billing, 'settings-section.tsx', '46806443cea3aafa636bfdc049534e569daffa83c9e51b0680a95b491dbb9b69', 'profile-8');
const folder = new URL('./licensed/', import.meta.url);
await mkdir(folder, {recursive: true, mode: 0o700});
const header = '// ReUI Pro, Base Nova, licensed end product. https://reui.io/legal/license\n';
await Promise.all([
  writeFile(new URL('account-settings-layouts.ts', folder), header + 'export const layouts = ' + JSON.stringify(layouts, null, 2) + ' as const;\nexport const accountSourceHashes = ' + JSON.stringify(sourceHashes, null, 2) + ' as const;\n', {mode: 0o600}),
  writeFile(new URL('account-setting-field.tsx', folder), header + settingField, {mode: 0o600}),
  writeFile(new URL('account-billing-section.tsx', folder), header + billingSection, {mode: 0o600}),
]);

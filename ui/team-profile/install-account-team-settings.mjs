import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const resource = 'profile-1';
const license = process.env.REUI_LICENSE_KEY;
if (!license) throw Error('Se necesita la licencia de ReUI Pro');
const origin = 'https://reui.io';
let url = new URL('/r/base-nova/' + resource + '.json', origin);
let response;
for (let redirects = 0; redirects < 5; redirects++) {
  response = await fetch(url, {headers: {Authorization: 'Bearer ' + license}, redirect: 'manual'});
  if (![301, 302, 303, 307, 308].includes(response.status)) break;
  url = new URL(response.headers.get('location'), url);
  if (url.origin !== origin) throw Error('Redirección inesperada del registro ReUI');
}
if (!response?.ok) throw Error('Registro ReUI ' + resource + ': HTTP ' + response?.status);
const block = await response.json();
if (block.name !== resource || !Array.isArray(block.files)) throw Error('Falta el recurso original ' + resource);

const hashes = {
  'page.tsx': '99fccca42a1e6af05b15fb0ea09839068e70fd90b108053f43f563e8a29948fd',
  'access-review-alert.tsx': '9e42b4da4addb648e97e74105acded572820c4095871f449d247cd8870e989a7',
  'billing-seat-selection-cards.tsx': 'ed28864343ee8bad533c2703f4216d85daf7ed22be51de453bdd2252c7d67f34',
  'billing-tab.tsx': 'c17ba005ec728575bdc40df7e4158dd5b177967d2aac587277783c5e64542682',
  'brand-accent-picker.tsx': '5355f13f0037d7ac356bebbadce822ae9e7f29db8bfb2207996fffb975ab012d',
  'data.ts': 'e91b3968f0b7e2cafbecdc2608c882c97f395493be999dfaef3f6a370a252343',
  'image-upload-field.tsx': 'c316c7357ee1740bee262c0732a342942dd83edad17432caf3dd286c6344b420',
  'profile-form-fields.tsx': 'bc8e84e59b583cd88bc1cf25c162ff4d5a5c6c353a562bd8d58cdb8ade486303',
  'profile-summary-frames.tsx': '160a3e5d57ca44eccb627eb5c62b77c26d4721863b5475337372cd4f2bce5ecd',
  'profile-tab.tsx': '8eba82e6280d235744a25fc2a8a22aa408823ef0ebe13471f2b9c7036ebf53b2',
  'profile.tsx': 'c50bcd8656cf7b3684430d2676d8b21e649172c5f181927409d6a1cba814d9dc',
  'setting-row.tsx': 'e6af0734c91b75a8572518c37222b293a080ccd2e5d4a77da3e140457a635b74',
  'team-columns.tsx': 'f482e5ef1fdaa190bdfd74cb5bf735477e783f80bbe3d26f7372e77ebe248e86',
  'team-data-grid.tsx': 'cb9a872b3eea94ccb9f52d6af21b69ac1ad2f95c179de91e703e260a8845e700',
  'team-tab.tsx': '99865f8b8ed2c643349f68d1610a59011515310e3ca014305d65e88a3e47d5d6',
  'workspace-tab.tsx': 'e0d471f98755646083e09dcec767525f2473c431927d55052f9e3bf0a73b3de0',
};
const sources = Object.fromEntries(Object.entries(hashes).map(([name, hash]) => {
  const file = block.files.find(file => file.path === name);
  if (typeof file?.content !== 'string' || createHash('sha256').update(file.content).digest('hex') !== hash) {
    throw Error('Cambió el original de ' + resource + ': ' + name);
  }
  return [name, file.content];
}));

function layout(name, positions) {
  const classes = Array.from(sources[name].matchAll(/className="([^"]+)"/g), match => match[1]);
  return Object.fromEntries(Object.entries(positions).map(([key, index]) => {
    const value = classes[index];
    if (!value) throw Error('Clase oficial ausente en ' + name + ': ' + key);
    return [key, value];
  }));
}

const shell = {
  page: layout('page.tsx', {page: 0}).page,
  ...layout('profile.tsx', {
    root: 0, heading: 1, title: 2, description: 3, tabs: 4, content: 5, panel: 6,
    mobileScroll: 7, mobileList: 8, label: 9, desktopList: 10,
  }),
  rail: 'min-w-0',
  desktopRail: 'w-40 shrink-0',
  mobileRail: 'w-full',
  trigger: 'w-full justify-start gap-3 px-3 py-1.5 shadow-none',
  active: 'bg-muted!',
  inactive: 'bg-transparent',
};
for (const key of ['rail', 'desktopRail', 'mobileRail', 'trigger', 'active', 'inactive']) {
  if (!sources['profile.tsx'].includes('"' + shell[key] + '"')) throw Error('Clase condicional ausente: ' + key);
}
const layouts = {
  shell,
  workspace: layout('workspace-tab.tsx', {wrapper: 0, title: 1, panel: 2, fields: 3, inputGroup: 4, footer: 5}),
  team: layout('team-data-grid.tsx', {
    toolbar: 0, inputGroup: 1, filterPopover: 2, filterLabel: 3, filterRow: 4, filterOption: 5, filterCount: 6,
    clear: 7, frame: 8, header: 9, headerText: 10, title: 11, description: 12, panel: 13, toolbarWrapper: 14,
  }),
  teamColumns: layout('team-columns.tsx', {
    identity: 0, avatarBox: 1, avatar: 2, nameGroup: 3, nameRow: 4, name: 5, email: 6, actionIcon: 7,
    actionMenu: 8, activity: 9, roleGroup: 10, role: 11, roleDescription: 12,
  }),
  image: layout('image-upload-field.tsx', {row: 0, avatarWrap: 1, fallbackIcon: 2, remove: 4, actions: 5, input: 6}),
};

const folder = new URL('./licensed/', import.meta.url);
const archive = new URL('account-team-source/', folder);
await mkdir(archive, {recursive: true, mode: 0o700});
const header = '// ReUI Pro Profile 1, Base Nova, licensed end product. https://reui.io/legal/license\n';
await Promise.all([
  ...Object.entries(sources).map(([name, code]) => writeFile(new URL(name, archive), code, {mode: 0o600})),
  writeFile(new URL('account-team-layouts.ts', folder), header +
    'export const accountTeamLayouts = ' + JSON.stringify(layouts, null, 2) + ' as const;\n' +
    'export const accountTeamSourceHashes = ' + JSON.stringify(hashes, null, 2) + ' as const;\n', {mode: 0o600}),
  writeFile(new URL('account-team-setting-row.tsx', folder), header +
    sources['setting-row.tsx'].replace('@/components/ui/field', '../vendor/reui/field'), {mode: 0o600}),
]);

import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';

const license = process.env.REUI_LICENSE_KEY;
if (!license || /[\r\n"\\]/.test(license)) throw Error('Se necesita la licencia de ReUI Pro del entorno');

const resources = {
  'settings-13': {
    'integrations-gallery.tsx': 'fa501d5ca6c651e39d001996cae5ac93000533f7e425256969f0a77947ee0ef9',
  },
  'c-tabs-7': {
    'c-tabs-7.tsx': '0f79aa8c13378c53c19b58047f33e9988361236fb35d91109750f3385669660f',
  },
  'c-badge-4': {
    'c-badge-4.tsx': 'a40b66348705bb9e2ef96fb80ee316d5ca1ddb700df721dd88a1e19ada1456aa',
  },
  'c-input-group-4': {
    'c-input-group-4.tsx': 'd4e7736061664c9c48d0f125793d91a84ad627ce34e8dd8fb32776b1bfb9efcf',
  },
};

const folder = new URL('./licensed/integrations-source/', import.meta.url);
await mkdir(folder, { recursive: true, mode: 0o700 });
const sources = {};
for (const [resource, hashes] of Object.entries(resources)) {
  const block = JSON.parse(execFileSync('curl', [
    '--config', '-', '--location', '--proto-redir', '=https', '--fail', '--silent', '--show-error',
    '--max-time', '30', 'https://reui.io/r/base-nova/' + resource + '.json',
  ], { input: 'header = "Authorization: Bearer ' + license + '"\n', encoding: 'utf8' }));
  if (block.name !== resource) throw Error('El registro no devolvió ' + resource);
  for (const [name, hash] of Object.entries(hashes)) {
    const source = block.files?.find(file => file.path === name)?.content;
    if (!source || createHash('sha256').update(source).digest('hex') !== hash) {
      throw Error('Cambió el original de ' + resource + ': ' + name);
    }
    sources[name] = source;
    await writeFile(new URL(name, folder), source, { mode: 0o600 });
  }
}

function original(file, pattern) {
  const fragment = sources[file].match(pattern)?.[0];
  if (!fragment) throw Error('No se encontró la composición original en ' + file);
  return fragment;
}

const gallery = 'integrations-gallery.tsx';
const card = original(gallery, /<Frame>[\s\S]*?<\/Frame>/)
  .replace('<Frame>', '<Frame data-integration={id}>')
  .replace('{app.logo}', '{logo}')
  .replace(/<Button variant="ghost"[\s\S]*?<\/Button>/, `<div className="min-w-0 flex-1">
            <FrameTitle>{name}</FrameTitle>
            <FrameDescription>{category}</FrameDescription>
          </div>`)
  .replace('{app.description}', '{description}')
  .replace('variant={connected ? "outline" : "default"}', 'variant={canConnect ? "default" : "outline"}')
  .replace('aria-pressed={connected}', 'aria-label={`${label} · ${name}`}')
  .replace('onClick={() => setConnected((c) => !c)}', 'onClick={onOpen}')
  .replace(/\{!connected \? \([\s\S]*?\{connected \? "Disconnect" : "Connect"\}/, '{canConnect && <PlugZapIcon aria-hidden="true" />}\n          {label}')
  .replace('<Switch checked={connected} onCheckedChange={setConnected} />', '{connected && <ConnectedBadge />}');

const galleryStart = original(gallery, /<div className="w-full max-w-4xl[\s\S]*?\n      <\/div>/)
  .replace('<div className="w-full max-w-4xl space-y-4">', '<section className="@container mx-auto w-full max-w-6xl min-w-0 space-y-4" aria-labelledby="integrations-heading" data-integrations-center>')
  .replace('<div className="flex flex-col gap-4">', '<header className="flex flex-col gap-4">')
  .replace(/\n      <\/div>$/, '\n      </header>')
  .replace('<h1 className=', '<h1 id="integrations-heading" className=')
  .replace('>Integrations</h1>', '>Integraciones</h1>')
  .replace(/Enhance your workspace[\s\S]*?automation\./, 'Vincula herramientas externas y administra los accesos que has autorizado.');

const grid = original(gallery, /<div className="grid grid-cols-1[^\n]*>/)
  .replace('sm:grid-cols-2 md:grid-cols-3', '@min-[30rem]:grid-cols-2 @min-[46rem]:grid-cols-3 @min-[62rem]:grid-cols-4')
  .replace('">', '" data-integrations-grid>');

const tabs = 'c-tabs-7.tsx';
const tabsList = original(tabs, /<TabsList [^\n]*>/)
  .replace('w-full', 'w-full min-w-max justify-start')
  .replace('>', ' aria-label="Tipo de integración">');
const tab = original(tabs, /<TabsTrigger value="inbox"[\s\S]*?<\/TabsTrigger>/)
  .replace('value="inbox"', 'key={category.id} value={category.id} data-integration-filter={category.id} aria-label={category.label} aria-description={describeCount(category.count)}')
  .replace('Inbox', '{category.label}')
  .replace('variant="primary-light"', 'variant={category.id === "all" ? "primary-light" : "info-light"}')
  .replace('12', '{category.count}');

const badge = original('c-badge-4.tsx', /<Badge variant="success">Badge<\/Badge>/)
  .replace('variant="success"', 'variant="success-light"')
  .replace('>Badge', ' data-integration-connected>Conectada');

await writeFile(new URL('../integrations-gallery.tsx', folder), `// ReUI Base Nova, licensed end product. https://reui.io/legal/license
import type { MouseEventHandler, ReactNode } from "react"
import { PlugZapIcon } from "lucide-react"
import { Badge } from "../vendor/reui/badge"
import { Button } from "../vendor/reui/button"
import { Frame, FrameDescription, FrameFooter, FramePanel, FrameTitle } from "../vendor/reui/frame"
import { Item, ItemMedia } from "../vendor/reui/item"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "../vendor/reui/tabs"

function ConnectedBadge() {
  return ${badge}
}

type CardProps = {
  id: string; name: string; category: string; description: string; logo: ReactNode;
  label: string; connected: boolean; canConnect: boolean; onOpen: MouseEventHandler<HTMLButtonElement>;
}

export function IntegrationCard({ id, name, category, description, logo, label, connected, canConnect, onOpen }: CardProps) {
  return (
    ${card}
  )
}

export function IntegrationGallery({ children }: { children: ReactNode }) {
  return (
    ${galleryStart}
      {children}
    </section>
  )
}

export function IntegrationGrid({ children }: { children: ReactNode }) {
  return ${grid}{children}</div>
}

type TabsProps = {
  categories: { id: string; label: string; count: number }[];
  value: string; onChange: (value: string) => void; children: ReactNode;
}

function describeCount(count: number) {
  return count === 1 ? "1 integración" : count + " integraciones"
}

export function IntegrationTypeTabs({ categories, value, onChange, children }: TabsProps) {
  return (
    <Tabs value={value} onValueChange={onChange} className="min-w-0">
      <div className="w-full min-w-0 overflow-x-auto overscroll-x-contain" data-integration-filters>
        ${tabsList}
          {categories.map(category => (
            ${tab}
          ))}
        </TabsList>
      </div>
      <TabsContent value={value} className="min-w-0 space-y-4">{children}</TabsContent>
    </Tabs>
  )
}
`, { mode: 0o600 });

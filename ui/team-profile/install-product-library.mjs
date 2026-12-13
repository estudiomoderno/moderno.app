import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const license = process.env.REUI_LICENSE_KEY;
if (!license) throw Error('Se necesita la licencia de ReUI Pro del entorno.');
const origin = 'https://reui.io';
const block = 'product-grid-2';
let url = new URL('/r/base-nova/' + block + '.json', origin);
const options = { headers: { Authorization: 'Bearer ' + license }, redirect: 'manual' };
let response = await fetch(url, options);
for (let count = 0; count < 4 && [301, 302, 303, 307, 308].includes(response.status); count++) {
  url = new URL(response.headers.get('location'), url);
  if (url.origin !== origin) throw Error('Redirección inesperada del registro ReUI.');
  response = await fetch(url, options);
}
if (!response.ok) throw Error('ReUI ' + block + ': HTTP ' + response.status);
const resource = await response.json();

function original(file, hash) {
  const content = resource.files?.find(entry => entry.path === file)?.content;
  if (resource.name !== block || !content || createHash('sha256').update(content).digest('hex') !== hash) {
    throw Error('Cambió el código original de ' + block + '/' + file);
  }
  return content;
}

function between(content, start, end) {
  const beginning = content.indexOf(start);
  const ending = content.indexOf(end, beginning + start.length);
  if (beginning < 0 || ending < 0) throw Error('No se encontró la composición esperada de ReUI.');
  return content.slice(beginning, ending);
}

const card = original('product-card.tsx', 'da064a51782f7ef6b7e999525f981b928ebd95d65f075707544805d93b10ab5c');
const grid = original('product-grid.tsx', 'a8fb8b731f4faf537d940611bb86b97726c3e9ea1ba4992ac13cde340ecc643a');
const cardFrame = between(card, '    <Frame\n', '        {/* Discount or New badge').replace('className="group/card"', 'className="group/card" {...props}')
  .replace('<a\n          href={product.href}\n          aria-label={`View ${product.name}`}', '<Button type="button" variant="ghost" aria-label={photoLabel} onClick={onOpen}')
  .replace('absolute inset-0 block outline-none', 'absolute inset-0 block h-full w-full rounded-none p-0 outline-none')
  .replace(/          <img[\s\S]*?\/>\n        <\/a>/, '          {image}\n        </Button>');
const titleAndReference = between(card, '        <div className="flex min-w-0 flex-col gap-1">', '        {/* Price row.')
  .replace(/            <a[\s\S]*?<\/a>/, '            {title}')
  .replace('{product.description}', '{reference}');
const price = between(card, '        <div className="mt-auto', '      </FramePanel>\n    </Frame>')
  .replace('{product.price}', '{price}')
  .replace(/          \{product.compareAtPrice[\s\S]*?\) : null\}/, '          {unit}');
const gridLayout = between(grid, '    <section\n', '        {PRODUCTS.map')
  .replace('aria-label="Featured bags"', 'aria-label="Productos"')
  .replace('max-w-6xl px-4 py-8 md:px-6 md:py-12', 'py-1')
  .replace('grid-cols-1 gap-6 sm:grid-cols-2 lg:gap-8', 'grid-cols-[repeat(auto-fill,minmax(min(100%,13rem),1fr))] gap-4');
const directory = new URL('./licensed/product-library/', import.meta.url);
await mkdir(directory, { recursive: true, mode: 0o700 });
await writeFile(new URL('layout.tsx', directory), `import type { ComponentProps, ReactNode } from "react"
import { Button } from "../../vendor/reui/button"
import { Frame, FramePanel } from "../../vendor/reui/frame"

export function LibraryProductGrid({ children }: { children: ReactNode }) {
  return (
${gridLayout}        {children}
      </div>
    </section>
  )
}

type Props = Omit<ComponentProps<typeof Frame>, "children" | "title"> & {
  brand: ReactNode; title: ReactNode; reference: ReactNode;
  price: ReactNode; unit: ReactNode; image: ReactNode; mediaActions?: ReactNode; photoLabel: string; onOpen: () => void;
}

export function LibraryProductCard({ brand, title, reference, price, unit, image, mediaActions, photoLabel, onOpen, ...props }: Props) {
  return (
${cardFrame}        {mediaActions}
      </FramePanel>
      <FramePanel className="flex min-w-0 flex-col gap-3">
        {brand}
${titleAndReference}${price}      </FramePanel>
    </Frame>
  )
}
`, { mode: 0o600 });

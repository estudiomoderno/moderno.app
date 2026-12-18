import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const license = process.env.REUI_LICENSE_KEY;
if (!license) throw Error('La compilación necesita la licencia ReUI del entorno.');
const origin = 'https://reui.io';
let url = new URL('/r/base-nova/card-35.json', origin);
let response;
for (let redirects = 0; redirects < 5; redirects++) {
  response = await fetch(url, {redirect:'manual', headers:{Authorization:'Bearer ' + license}});
  if (![301, 302, 303, 307, 308].includes(response.status)) break;
  url = new URL(response.headers.get('location'), url);
  if (url.origin !== origin) throw Error('Redirección inesperada del registro ReUI.');
}
if (!response?.ok) throw Error('Registro ReUI card-35: HTTP ' + response?.status);
const block = await response.json();
if (block.name !== 'card-35') throw Error('El registro no devolvió card-35.');

function original(path, expected) {
  const content = block.files?.find(file => file.path === path)?.content;
  if (!content || createHash('sha256').update(content).digest('hex') !== expected) {
    throw Error('No coincide la fuente original de card-35: ' + path);
  }
  return content;
}

const grid = original('card-grid.tsx', 'b8c6968e3aa151874e0e3e3758f598996578b54ff8bdc7d5eb663f4ac54f6692')
  .replace('import { CARDS } from "./data"', 'import type { InvoiceTile } from "./card-item"')
  .replace('function CardGrid()', 'function InvoiceTiles({cards}: {cards: InvoiceTile[]})')
  .replace('className="@container w-full"', 'data-finance-overview data-finance-invoice-tiles className="@container w-full shrink-0"')
  .replace('grid gap-1 @2xl:grid-cols-2 @4xl:grid-cols-4', 'grid grid-cols-2 gap-1 @min-[26rem]:grid-cols-[minmax(0,1.25fr)_repeat(2,minmax(0,1fr))] @min-[44rem]:grid-cols-3 @max-[26rem]:[&>:first-child]:col-span-2')
  .replace('CARDS.map', 'cards.map');

const item = original('card-item.tsx', '0681de108e29c1b9c3e681b8cc589cbf8985dab3553caf07ac3778fb53f2391b')
  .replace('import { ICard } from "./data"', `export type InvoiceTile = {
  title: string; total: string; note: string; count?: string; tone?: "due" | "paid"; overdue?: boolean
}`)
  .replace('card: ICard', 'card: InvoiceTile')
  .replace('<FramePanel className="relative isolate flex flex-col gap-3">', '<FramePanel role="region" aria-label={card.title} className="relative isolate flex min-w-0 flex-col gap-3">')
  .replace('<div className="relative z-10 flex flex-col gap-3">', '<div className="relative z-10 flex min-w-0 flex-col gap-1">')
  .replace('<span className="text-muted-foreground text-relaxed text-sm">\n          {card.title}\n        </span>', `<div className="flex items-start justify-between gap-1 @min-[26rem]:min-h-10 @min-[44rem]:min-h-5">
          <span data-finance-invoice-tile-label data-tone={card.tone} className="text-muted-foreground text-relaxed text-sm">{card.title}</span>
          {card.count && <span aria-label={card.count + " documentos"} className="text-muted-foreground shrink-0 text-xs tabular-nums">{card.count}</span>}
        </div>`)
  .replace('className="text-foreground text-xl leading-tight font-semibold"', 'data-finance-invoice-tile-amount data-tone={card.tone} className="invoice-tile-amount text-foreground text-xl leading-tight font-semibold wrap-anywhere tabular-nums"')
  .replace('{card.total}\n        </span>', '{card.total}\n        </span>\n        <span data-finance-overdue-note={card.overdue || undefined} className="text-muted-foreground text-xs">{card.note}</span>');

const local = code => code.replace('@/components/reui/frame', '../../vendor/reui/frame');
const folder = new URL('./licensed/finance-invoice-tiles/', import.meta.url);
await mkdir(folder, {recursive:true, mode:0o700});
await writeFile(new URL('card-grid.tsx', folder), local(grid), {mode:0o600});
await writeFile(new URL('card-item.tsx', folder), local(item), {mode:0o600});

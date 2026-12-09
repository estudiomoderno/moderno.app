import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const license = process.env.REUI_LICENSE_KEY;
if (!license) throw Error('Se necesita la licencia de ReUI Pro del entorno.');
const origin = 'https://reui.io';
async function original(block, file, hash) {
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
  const code = resource.files?.find(entry => entry.path === file)?.content;
  if (resource.name !== block || !code || createHash('sha256').update(code).digest('hex') !== hash) {
    throw Error('Cambió el código original de ' + block + '/' + file);
  }
  return code;
}

const [wishlist, row, card, grid, accordion] = await Promise.all([
  original('wishlist-5', 'wishlist.tsx', '56b2287cf4c878d3ea432baaeb038704b9df9e92d72ecc31b2bdb9dd6d1d66e2'),
  original('wishlist-1', 'wishlist-row.tsx', 'cdc4e8b1125b9d4d015fd418dc88b50bd0048b6d1467e1fff2999ec952f01068'),
  original('product-grid-3', 'product-card.tsx', '6d9b2a0ead7f401707f8498a1bfc1c31ef8d5309cc9798ad9116c3bf733c178b'),
  original('product-grid-3', 'product-grid.tsx', '4d7380988d348ddb2f10d4ce4447beb335b0c072c2f9c901f20b21e59c492d6f'),
  original('c-accordion-6', 'c-accordion-6.tsx', '2a3ecc34f42c9d4162fe5e43b220125d365832d348fdd2b119ab01f64a6109a4'),
]);

function between(source, start, end) {
  const beginning = source.indexOf(start);
  const ending = source.indexOf(end, beginning + start.length);
  if (beginning < 0 || ending < 0) throw Error('No se encontró la composición esperada de ReUI.');
  return source.slice(beginning, ending);
}

// Keep the original grouping, row and frameless tile structure. The slots
// connect the same project list to both presentations.
const layout = between(wishlist, '    <section\n      aria-labelledby="wishlist-title"', '      {/* Groups */}')
  .replace('max-w-3xl ', '')
  .replace('px-5 py-6 sm:px-8 sm:py-10', 'px-4 pt-3 pb-6 sm:px-6 sm:pt-4 sm:pb-8')
  .replace('aria-labelledby="wishlist-title"', 'aria-label="Lista de compra"')
  .replace(/        <p[\s\S]*?(?=        <div className="flex flex-wrap items-end)/, '')
  .replace(/            <h1[\s\S]*?(?=\n          <\/div>)/, '            {title}\n            {summary}')
  .replace(/          \{hasItems \? \(\n            <div[\s\S]*?\) : null\}/, '          {actions}');
const groups = between(wishlist, '        <div className="flex flex-col gap-8 sm:gap-10">', '          {WISHLIST_GROUPS')
  + '{children}</div>';
const rowLayout = between(row, '    <div\n      className={cn(', '      {/* Content */}')
  .replace('className={cn(', 'className={cn("shopping-product-card shopping-product-row",')
  .replace('selected && "bg-muted/30"', 'props.className')
  .replace('className={cn("shopping-product-card shopping-product-row",', '{...props}\n      className={cn("shopping-product-card shopping-product-row",')
  .replace(/        <Checkbox[\s\S]*?(?=        <a)/, '')
  .replace(/<a\n          href="#"[\s\S]*?className=/, '<button\n          type="button" aria-label={photoLabel} onClick={onPhoto}\n          className=')
  .replace(/            <img[\s\S]*?\/>/, '            {image}')
  .replace('</a>', '</button>');
const rowContent = between(row, '      <div className="flex min-w-0 flex-col gap-1">', '      {/* Price + actions */}')
  .replace(/        <a[\s\S]*?(?=        <h3)/, '        {brand}\n')
  .replace(/          <a[\s\S]*?(?=        <\/h3>)/, '          {title}\n')
  .replace(/        <p[\s\S]*?(?=      <\/div>\s*$)/, '        {content}\n');
const rowActions = between(row, '      <div className="col-span-2', '          {isAvailable')
  .replace(/            \{hasDiscount[\s\S]*?(?=            <span className="text-foreground)/, '')
  .replace('{formatCurrency.format(item.price)}', '{price}');
const cardLayout = between(card, '    <article className=', '        {/* Optional badge')
  .replace('<article className="group/card', '<article {...props} className="shopping-product-card group/card')
  .replace(/<a\n          href=\{product.href\}\n          aria-label=\{`View \$\{product.name\}`\}/, '<button\n          type="button" aria-label={photoLabel} onClick={onPhoto}')
  .replace(/          <img[\s\S]*?\/>/, '          {image}')
  .replace('</a>', '</button>');
const cardContent = between(card, '      <div className="flex min-w-0 flex-col gap-2">', '        {/* Add to Cart')
  .replace(/        \{\/\* Categories[\s\S]*?(?=        \{\/\* Title)/, '        {brand}\n')
  .replace(/          <a[\s\S]*?(?=        <\/h3>)/, '          {title}\n')
  .replace(/        \{\/\* Rating[\s\S]*?(?=        \{\/\* Price)/, '')
  .replace(/\{product.price\}[\s\S]*?(?=        <\/div>)/, '{price}</span>\n          {content}\n');
const gridLayout = between(grid, '      <div className="grid ', '        {PRODUCTS.map')
  .replace('className="grid ', 'className="shopping-product-grid grid ') + '{children}</div>';
const sectionLayout = between(accordion, '          <AccordionItem', '        ))}')
  .replace('key={item.value}', 'id={id}')
  .replace('value={item.value}', 'value={id}')
  .replace('{item.icon}', '{icon}')
  .replace('flex items-center gap-3', 'flex min-w-0 flex-wrap items-center gap-2 sm:gap-3')
  .replace('bg-muted rounded-lg flex size-8', 'bg-muted rounded-lg hidden size-8 shrink-0 sm:flex')
  .replace('<span>{item.trigger}</span>', '<span className="min-w-0 break-words">{name}</span>')
  .replace(/\{item.badge && \([\s\S]*?\)\}/, '<Badge variant="outline" className="tabular-nums">{count}</Badge>')
  .replace('            </AccordionTrigger>', '              <span className="ml-auto shrink-0 px-1 text-right tabular-nums">{total}</span>\n            </AccordionTrigger>')
  .replace('<div className="pl-11">{item.content}</div>', '{description && <p className="pl-11">{description}</p>}\n              {children}');

const directory = new URL('./licensed/project-shopping/', import.meta.url);
await mkdir(directory, { recursive: true, mode: 0o700 });
await writeFile(new URL('layout.tsx', directory), `import type { ComponentProps, ReactNode } from "react"
import { cn } from "cn"
import { Badge } from "../../vendor/reui/badge"
import { Item } from "../../vendor/reui/item"
import { AccordionContent, AccordionItem, AccordionTrigger } from "../../vendor/reui/accordion"

export function WishlistLayout({ title, summary, actions, children }: Record<"title" | "summary" | "actions" | "children", ReactNode>) {
 return (
${layout}
  {children}
 </section>
 )
}
export function WishlistGroups({ children }: { children: ReactNode }) {
 return (${groups})
}
export function WishlistSection({ id, name, count, total, icon, description, children }: {
 id: string; name: string; count: string; total: string; icon: ReactNode; description: string; children: ReactNode
}) {
 return (${sectionLayout})
}
export function ProductGrid({ children }: { children: ReactNode }) {
 return (${gridLayout})
}
type ProductSlots = { brand: ReactNode; title: ReactNode; content: ReactNode; price: string; actions: ReactNode;
 image: ReactNode; photoLabel: string; onPhoto: () => void }
export function WishlistProduct({ brand, title, content, price, actions, image, photoLabel, onPhoto, ...props }: ProductSlots & ComponentProps<"div">) {
 return (
${rowLayout}
${rowContent}
${rowActions}
   {actions}
  </div>
 </div>
 </div>
 )
}
export function GridProduct({ brand, title, content, price, actions, image, photoLabel, onPhoto, ...props }: ProductSlots & ComponentProps<"article">) {
 return (
${cardLayout}
  {actions}
 </Item>
${cardContent}
 </div>
 </article>
 )
}
`, { mode: 0o600 });

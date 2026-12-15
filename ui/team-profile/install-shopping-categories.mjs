import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const license = process.env.REUI_LICENSE_KEY;
if (!license) throw Error('Se necesita la licencia ReUI Pro del entorno.');

const origin = 'https://reui.io';
let url = new URL('/r/base-nova/category-card-1.json', origin);
const options = {headers: {Authorization: 'Bearer ' + license}, redirect: 'manual'};
let response = await fetch(url, options);
for (let redirects = 0; [301,302,303,307,308].includes(response.status) && redirects < 4; redirects++) {
  url = new URL(response.headers.get('location'), url);
  if (url.origin !== origin) throw Error('Redirección inesperada del registro ReUI.');
  response = await fetch(url, options);
}
if (!response.ok) throw Error(`Registro ReUI category-card-1: HTTP ${response.status}`);

const block = await response.json();
const list = block.files?.find(file => file.path === 'category-list.tsx')?.content;
const expected = '0a2285305514e409bd02c3e635df66f24c09522783292849bf7ed11ae52dbb8c';
if (block.name !== 'category-card-1' || !list || createHash('sha256').update(list).digest('hex') !== expected) {
  throw Error('Cambió el original de Category Browse Grid.');
}

// Reuse the official grid, image surface, transitions and card typography.
// The shopping list data and activation button replace the store links.
const fragment = (start, end) => list.slice(list.indexOf(start), list.indexOf(end));
const tile = fragment('    <article ', '        <img')
  .replace('<article className="group/tile min-w-0">','<article className="group/tile dl-card relative min-w-0" data-shopping-room-index={index}>')
  + '        {cover}\n      </div>\n\n'
  + fragment('      <div className="mt-3', '        <p className="text-muted-foreground line-clamp-2 text-sm">')
    .replace('className="mt-3', 'className="dl-cfoot mt-3')
    .replace('<h3 className="min-w-0 truncate', '<h3 title={name} className="dl-name min-w-0 line-clamp-2 [overflow-wrap:anywhere]')
    .replace(/            <a[\s\S]+?<\/a>/, '            {name}')
    .replace('{category.itemCount}', '{count}')
  + '      </div>\n      {actions}\n    </article>';
const grid = fragment('    <nav', '      {categories.map')
  .replace('className="grid','className="dl-grid grid')
  .replace('sm:grid-cols-2 lg:grid-cols-4','@min-[26rem]:grid-cols-2 @min-[42rem]:grid-cols-3 @min-[58rem]:grid-cols-4')
  .replace('aria-label="Featured shopping categories"','aria-label={label}');
const image = list.match(/className="(absolute inset-0 h-full w-full object-cover[^\"]+)"/)?.[1];
if (!image) throw Error('Falta el estilo original de imagen de Category Browse Grid.');

const folder = new URL('./licensed/shopping-categories/', import.meta.url);
await mkdir(folder, {recursive:true, mode:0o700});
await writeFile(new URL('layout.tsx', folder), `// ReUI Pro Base Nova category-card-1 · licensed Moderno.app end product.
import type { ReactNode } from 'react';

export const categoryImage = ${JSON.stringify(image)};

export function ShoppingCategoryTile({name,count,index,cover,actions}:{name:string;count:string;index:number;cover:ReactNode;actions:ReactNode}){
 return (
${tile}
 );
}

export function ShoppingCategoryGrid({label,children}:{label:string;children:ReactNode}){
 return (
${grid}      {children}
    </nav>
 );
}
`, {mode:0o600});

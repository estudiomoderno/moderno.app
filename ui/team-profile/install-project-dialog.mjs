import { mkdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'

const license = process.env.REUI_LICENSE_KEY
if (!license) throw Error('Se necesita la licencia de ReUI Pro')
const origin = 'https://reui.io'
let url = new URL('/r/base-nova/dialog-9.json', origin)
let response
for (let redirects = 0; redirects < 5; redirects++) {
  response = await fetch(url, {headers:{Authorization:'Bearer '+license}, redirect:'manual'})
  if (![301,302,303,307,308].includes(response.status)) break
  url = new URL(response.headers.get('location'), url)
  if (url.origin !== origin) throw Error('Redirección inesperada del registro ReUI')
}
if (!response?.ok) throw Error('Registro ReUI Dialog 9: HTTP '+response?.status)
const block = await response.json()
const source = block.files?.find(file => file.path === 'add-project-dialog.tsx')?.content
if (block.name !== 'dialog-9' || !source) throw Error('Falta el recurso original Dialog 9')

const part = source.slice(source.indexOf('export function AddProjectDialog()'))
const popup = part.match(/<DialogContent\s+className="([^"]+)"[\s\S]*?className="(absolute end-8 top-8[^"]+)"[\s\S]*?<ScrollArea className="([^"]+)"[\s\S]*?<form\s+id="dialog-9-project-form"\s+className="([^"]+)"[\s\S]*?<DialogFooter className="([^"]+)"/)
const group = part.match(/<FieldGroup className="([^"]+)"/)
if (!popup || !group) throw Error('Cambió la composición original de Dialog 9')
const [, content, close, scroll, form, footer] = popup
const folder = new URL('./licensed/', import.meta.url)
await mkdir(folder,{recursive:true,mode:0o700})
await writeFile(new URL('project-dialog-9.ts',folder), '/* ReUI Pro Dialog 9, Base Nova. https://reui.io/legal/license */\nexport const dialog9 = '+JSON.stringify({
  sourceHash:createHash('sha256').update(source).digest('hex'),
  content, close, scroll, form, footer, fields:group[1],
},null,2)+' as const\n',{mode:0o600})

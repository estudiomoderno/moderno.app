import { createHash } from 'node:crypto'
import { mkdir, writeFile } from 'node:fs/promises'

const origin = 'https://reui.io'
const base = 'https://ui.shadcn.com'
const license = process.env.REUI_LICENSE_KEY
if (!license) throw Error('Se necesita la licencia de ReUI Pro del entorno.')
async function source(registry, slug, file, hash) {
  const isReui = registry === origin
  let url = new URL(`${isReui ? '/r/base-nova/' : '/r/styles/base-nova/'}${slug}.json`, registry)
  const headers = isReui ? { Authorization: 'Bearer ' + license } : {}
  let response
  for (let attempt = 0; attempt < 5; attempt++) {
    response = await fetch(url, { headers, redirect: 'manual' })
    if (![301, 302, 303, 307, 308].includes(response.status)) break
    url = new URL(response.headers.get('location'), url)
    if (url.origin !== registry) throw Error('Redirección inesperada del registro')
  }
  if (!response.ok) throw Error(`Registro ${slug}: HTTP ${response.status}`)
  const block = await response.json()
  const code = block.files?.find(entry => entry.path === file)?.content
  if (block.name !== slug || !code || createHash('sha256').update(code).digest('hex') !== hash) {
    throw Error('Cambió el código original de ' + slug + '/' + file)
  }
  return code
}
const [details, capture, destructive, form, carouselExample, carousel] = await Promise.all([
  source(origin, 'c-dialog-2', 'c-dialog-2.tsx', '7175610af3937589a1286e9c1ffc0e9615c2ff78141c6f548684d2b3415aafea'),
  source(origin, 'c-dialog-3', 'c-dialog-3.tsx', '11d4c5ca3a9241a9e11be3f1b2c3a801b970cef2c0e2926cc8bd31969e1ba57a'),
  source(origin, 'c-alert-dialog-5', 'c-alert-dialog-5.tsx', '3b07bd7feec0cedd21315e24c1153808843571d92b454d54d4f7604d45d420b1'),
  source(origin, 'form-12', 'product-create-form.tsx', '158b9522e8f82497aca7eb71bd0ee7ac6839ca8035ea958b9b3f6dbf54a39c34'),
  source(origin, 'c-carousel-1', 'c-carousel-1.tsx', '91110c9bf903aa5530bcca213b47bf282ea6042c447782678ee59eb0b39627c9'),
  source(base, 'carousel', 'registry/base-nova/ui/carousel.tsx', '64df310fc76336a5b1307bb736d5457fa3767393d4c5ff884851ccee568c8b6c'),
])
function between(code, first, last) {
  const start = code.indexOf(first), end = code.indexOf(last, start + first.length)
  if (start < 0 || end < 0) throw Error('Cambió la composición original de ReUI')
  return code.slice(start, end)
}
const body = code => code.match(/className="([^"\n]*no-scrollbar[^"\n]*)"/)?.[1]
const galleryLayout = carouselExample.match(/<Carousel\s+className="([^"]+)"/)?.[1]
if (!body(details) || !body(capture)) throw Error('Falta el cuerpo desplazable de Dialog')
const rows = between(form, 'const dashedSeparatorClassName', 'function getOptionLabel')
  + between(form, 'function DashedSeparator()', 'function OptionSelect').replace('function InsetSeparator', 'export function InsetSeparator').replace('function ProductRow', 'export function ProductRow').replace('`${title} details`', '`Información de ${title}`').replace(/ md:grid-cols-\[[^\]]+\]/, '').replace('align === "start" ? "md:items-start" : "md:items-center"', 'align === "start" ? "items-start" : "items-center"').replace('md:pt-0.5', '')
const upload = between(form, 'interface ProductThumbnailUploadProps', 'function ProductSettingSwitch')
  .replace('function ProductThumbnailUpload', 'export function ProductThumbnailUpload')
  .replace('initialFiles = PRODUCT_THUMBNAIL_FILES', 'initialFiles = []')
  .replace(/\{\.\.\.getInputProps\(\{[\s\S]*?\}\)\}/, '{...getInputProps()} id={inputId} aria-label="Seleccionar fotografías del producto"')
  .replace('Add Files', 'Subir imagen')
  .replace('Drop product photos here or click to browse.', 'Suelta la imagen aquí o selecciónala.')
  .replace('aria-label={`Remove ${fileItem.file.name}`}', 'aria-label={`Quitar ${fileItem.file.name}`}')
  .replace('File upload error', 'No se pudo añadir la imagen')
  .replace('<IconPlaceholder\n                        lucide="FileIcon"\n                        tabler="IconFile"\n                        hugeicons="FileEmpty02Icon"\n                        phosphor="FileIcon"\n                        remixicon="RiFileLine"', '<FileIcon')
  .replace('lucide="AlertCircleIcon"', 'lucide="CircleAlertIcon"')
const destructiveMedia = destructive.match(/<AlertDialogMedia className="([^"]+)"/)?.[1]
const dir = new URL('./licensed/project-shopping-form/', import.meta.url)
await mkdir(dir, { recursive: true, mode: 0o700 })
await writeFile(new URL('layout.tsx', dir), `/* ReUI Base Nova Dialog 2, Dialog 3, Alert Dialog 5, Carousel 1 and ReUI Pro Form 12. */
import type { ReactNode } from 'react'
import { cn } from 'cn'
import { FileIcon } from 'lucide-react'
import { formatBytes, useFileUpload, type FileMetadata, type FileWithPreview } from '../../hooks/use-file-upload'
import { Alert, AlertDescription, AlertTitle } from '../../vendor/reui/alert'
import { Button } from '../../vendor/reui/button'
import { Field, FieldContent, FieldDescription, FieldLabel, FieldTitle } from '../../vendor/reui/field'
import { Item, ItemMedia } from '../../vendor/reui/item'
import { Separator } from '../../vendor/reui/separator'
import { Tooltip, TooltipContent, TooltipTrigger } from '../../vendor/reui/tooltip'
import { IconPlaceholder } from '../../icon-placeholder'
export const productDialog2Body = ${JSON.stringify(body(details))}
export const productDialog3Body = ${JSON.stringify(body(capture))}
export const productAlert5Media = ${JSON.stringify(destructiveMedia)}
export const productCarouselLayout = ${JSON.stringify(galleryLayout || '')}
${rows}
${upload}
`, { mode: 0o600 })
await writeFile(new URL('carousel.tsx', dir), carousel
  .replaceAll('@/registry/base-nova/ui/button', '../../vendor/reui/button')
  .replaceAll('@/components/ui/button', '../../vendor/reui/button')
  .replaceAll('@/lib/utils', 'cn'), { mode: 0o600 })

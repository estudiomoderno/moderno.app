import { createHash } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';

const origin = 'https://reui.io';
let url = new URL('/r/base-nova/c-file-upload-4.json', origin), response;
for (let attempt = 0; attempt < 4; attempt++) {
  response = await fetch(url, {redirect:'manual'});
  if (![301, 302, 307, 308].includes(response.status)) break;
  url = new URL(response.headers.get('location'), url);
  if (url.origin !== origin) throw Error('Redirección inesperada del registro ReUI.');
}
if (!response?.ok) throw Error(`Registro ReUI Gallery File Upload: HTTP ${response?.status}`);
const block = await response.json();
const original = block.files?.find(file => file.path === 'c-file-upload-4.tsx')?.content;
if (block.name !== 'c-file-upload-4' || !original || createHash('sha256').update(original).digest('hex') !== 'dfc9dd34b78dfadd0a3a0cb58ba1eef313c17f676d61498457c2d751a1b788d3') {
  throw Error('Cambió el código original de Gallery File Upload.');
}
const source = original
  .replace('import { useState } from "react"','import { useEffect, useRef, useState } from "react"\nimport { CameraIcon, EllipsisIcon, ImageIcon, ListChecksIcon, TriangleAlertIcon, UploadIcon, ZoomInIcon } from "lucide-react"\nimport { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "../vendor/reui/dropdown-menu"')
  .replaceAll('"@/components/ui/','"../vendor/reui/').replace('"@/components/reui/alert"','"../vendor/reui/alert"')
  .replace('"@/hooks/use-file-upload"','"../hooks/use-file-upload"')
  .replace('"@/app/(create)/components/icon-placeholder"','"../icon-placeholder"')
  .replace(/<IconPlaceholder\s+lucide="(ImageIcon|UploadIcon|ZoomInIcon)"\s+tabler="[^"]+"\s+hugeicons="[^"]+"\s+phosphor="[^"]+"\s+remixicon="[^"]+"/g,'<$1')
  .replace('  onFilesChange?: (files: FileWithPreview[]) => void', `  onFilesChange?: (files: FileWithPreview[]) => void
  initialFiles: FileWithPreview[]
  container: HTMLElement
  disabled?: boolean
  resolvePreview: (id: string) => Promise<string | null>
  onTask: (fileId: string, type: "tarea" | "incidencia") => void`)
  .replace('export function Pattern(', 'export function DiaryGallery(')
  .replace('  onFilesChange,\n}: GalleryUploadProps)', '  onFilesChange, initialFiles, container, disabled = false, resolvePreview, onTask,\n}: GalleryUploadProps)')
  .replace(/  \/\/ Create default images[\s\S]*?(?=  const \[\n    \{ files,)/, `  const camera = useRef<HTMLInputElement>(null)
  const [previews, setPreviews] = useState<Record<string, string>>({})
  useEffect(() => {
    let mounted = true
    for (const { id, file, preview } of initialFiles) {
      if (file instanceof File || preview) continue
      void resolvePreview(id).then(source => {
        if (mounted && source) setPreviews(previous => ({...previous, [id]: source}))
      }).catch(() => {})
    }
    return () => { mounted = false }
  }, [initialFiles, resolvePreview])
`)
  .replace('      removeFile,','      addFiles,\n      removeFile,')
  .replace('    initialFiles: defaultImages,','    initialFiles,\n    validateFile(file) { return ["image/jpeg", "image/png", "image/webp"].includes(file.type) ? undefined : `${file.name}: selecciona una imagen JPG, PNG o WebP.` },')
  .replace('onDrop={handleDrop}','onDrop={disabled ? event => event.preventDefault() : handleDrop}')
  .replace('<input {...getInputProps()} className="sr-only" />', `<input {...getInputProps()} name="photos" aria-label="Galería o archivos" disabled={disabled} className="sr-only" />
        <input ref={camera} name="camera" type="file" accept="image/*" capture="environment" aria-label="Cámara"
          disabled={disabled} className="sr-only" onChange={event => {
            addFiles(Array.from(event.currentTarget.files ?? []))
            event.currentTarget.value = ""
          }} />`)
  .replace('Upload images to gallery', 'Añadir fotografías')
  .replace('Drag and drop images here or click to browse','Arrastra fotos o selecciona imágenes del dispositivo')
  .replace(/              PNG, JPG, GIF up to [\s\S]*?              files\)/,'              JPG, PNG y WebP de hasta {formatBytes(maxSize)} por foto. Hasta {maxFiles} fotos.')
  .replace('          <Button onClick={openFileDialog}>','          <div className="flex flex-wrap justify-center gap-2">\n          <Button type="button" disabled={disabled} onClick={openFileDialog}>')
  .replace('            Select images\n          </Button>',`            Seleccionar fotos
          </Button>
          <Button type="button" variant="outline" disabled={disabled} onClick={() => camera.current?.click()}><CameraIcon aria-hidden="true" />Cámara</Button>
          </div>`)
  .replace('Gallery ({files.length}/{maxFiles})', 'Fotografías ({files.length}/{maxFiles})')
  .replace('<Button onClick={clearFiles} variant="outline" size="sm">','<Button type="button" disabled={disabled} onClick={clearFiles} variant="outline" size="sm">')
  .replace('Clear all','Quitar todas')
  .replace('files.map((fileItem) => (','files.map(item => ({...item, preview: item.preview ?? previews[item.id]})).map((fileItem) => (')
  .replace('                    onLoad={() =>','                    onError={() => setLoadingImages(previous => ({...previous, [fileItem.id]: false}))}\n                    onLoad={() =>')
  .replace('group-hover/item:opacity-100">','group-hover/item:opacity-100 group-focus-within/item:opacity-100 pointer-coarse:opacity-100">')
  .replace('                    onClick={() => {\n                      setSelectedImage','                    type="button"\n                    aria-label={`Abrir foto ${fileItem.file.name}`}\n                    onClick={() => {\n                      setSelectedImage')
  .replace('                  onClick={() => removeFile(fileItem.id)}','                  type="button"\n                  aria-label={`Quitar foto ${fileItem.file.name}`}\n                  disabled={disabled}\n                  onClick={() => removeFile(fileItem.id)}')
  .replace(/(              <\/div>\n\n              \{\/\* File Info \*\/\})/, `                <DropdownMenu>
                  <DropdownMenuTrigger render={<Button type="button" variant="secondary" size="icon" className="size-7"
                    disabled={disabled} aria-label={"Acciones de la foto " + fileItem.file.name} />}>
                    <EllipsisIcon aria-hidden="true" />
                  </DropdownMenuTrigger>
                  <DropdownMenuContent container={container} align="end">
                    <DropdownMenuItem onClick={() => onTask(fileItem.id, "incidencia")}><TriangleAlertIcon />Crear incidencia</DropdownMenuItem>
                    <DropdownMenuItem onClick={() => onTask(fileItem.id, "tarea")}><ListChecksIcon />Crear tarea</DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>
$1`)
  .replace('File upload error(s)','No se han podido añadir las fotos')
  .replace('<DialogContent className=', '<DialogContent container={container} className=')
  .replace('[&_[data-slot=dialog-close]]:-end-7 [&_[data-slot=dialog-close]]:-top-7', '[&_[data-slot=dialog-close]]:end-2 [&_[data-slot=dialog-close]]:top-2 sm:[&_[data-slot=dialog-close]]:-end-7 sm:[&_[data-slot=dialog-close]]:-top-7')
  .replace('h-full w-auto rounded-lg object-contain', 'h-auto max-h-[calc(100dvh-5rem)] w-auto max-w-full rounded-lg object-contain')
  .replace('<DialogTitle>Image Preview</DialogTitle>','<DialogTitle>Foto de la visita</DialogTitle>').replace('alt="Preview"','alt="Foto de la visita"')
  .replace('                  onLoad={() => setIsPreviewLoading(false)}','                  onLoad={() => setIsPreviewLoading(false)}\n                  onError={() => setIsPreviewLoading(false)}');
for (const marker of ['initialFiles, container', 'name="camera"', 'Crear incidencia', 'container={container}', 'validateFile(file)']) {
  if (!source.includes(marker)) throw Error('Cambió la composición original de Gallery File Upload: '+marker);
}
const directory = new URL('./licensed/', import.meta.url);
await mkdir(directory, { recursive:true, mode:0o700 });
await writeFile(new URL('diary-gallery.tsx',directory), source,{mode:0o600});

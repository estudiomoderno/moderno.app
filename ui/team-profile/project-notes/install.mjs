import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

const license=process.env.REUI_LICENSE_KEY;
if(!license)throw Error('La compilación necesita la licencia ReUI del entorno.');
const expected=JSON.parse(await readFile(new URL('./sources.json',import.meta.url),'utf8'));
const output=new URL('../licensed/project-notes/',import.meta.url);
const baseDependencies=new Set(['sidebar','use-mobile']);
const icons=new Set();
const hash=code=>createHash('sha256').update(code).digest('hex');
async function registry(name){
 const base=baseDependencies.has(name),origin=base?'https://ui.shadcn.com':'https://reui.io';
 let url=new URL((base?'/r/styles/base-nova/':'/r/base-nova/')+name+'.json',origin);
 for(let retry=0;retry<5;retry++){
  const response=await fetch(url,{headers:base?{}:{Authorization:'Bearer '+license},redirect:'manual'});
  if([301,302,303,307,308].includes(response.status)){
   url=new URL(response.headers.get('location'),url);
   if(url.origin!==origin)throw Error('Redirección inesperada de '+name);
   continue;
  }
  if(!response.ok)throw Error(name+' · HTTP '+response.status);
  const block=await response.json();
  if(block.name!==name||block.files?.length!==Object.keys(expected[name]).length||block.files.some(file=>expected[name][file.path]!==hash(file.content)))throw Error('Cambió el código original de '+name);
  return Object.fromEntries(block.files.map(file=>[file.path.split('/').at(-1),file.content]));
 }
 throw Error('Demasiadas redirecciones en '+name);
}
async function write(path,source){
 for(const match of source.matchAll(/lucide="([A-Za-z0-9]+Icon)"/g))icons.add(match[1]);
 await mkdir(new URL('./',new URL(path,output)),{recursive:true});
 await writeFile(new URL(path,output),source,{mode:0o600});
}
const [block,rich,board,sidebar,mobile,colorPicker]=await Promise.all(Object.keys(expected).map(registry));
await write('sidebar/sidebar.tsx',sidebar['sidebar.tsx']);
await write('sidebar/use-mobile.ts',mobile['use-mobile.ts']);
await write('color-picker.tsx',colorPicker['color-picker.tsx']);
let navigation=block['c-sidebar-3.tsx'];
navigation=navigation.replace(/const SECTIONS: DocSection\[\] = \[[\s\S]*?\n\]/,'')
 .replace('import { useState } from "react"','import { useEffect, useState } from "react"')
 .replace(/\/\/ The ReUI mark[\s\S]*?\/\/ The chevron turns/,'// The chevron turns')
 .replace('  isActive?: boolean\n  children?', '  isActive?: boolean\n  color?: string\n  children?')
 .replace('  color?: string\n  children?', '  color?: string\n  type?: "document" | "canvas"\n  children?')
 .replace('  isActive?: boolean\n}', '  isActive?: boolean\n  type?: "document" | "canvas"\n}')
 .replace('  items: DocItem[]','  items: DocItem[]\n  color?: string')
 .replace('  forceOpen,\n}: {','  forceOpen,\n  select,\n  pageActions,\n}: {')
 .replace('  forceOpen: boolean','  forceOpen: boolean\n  select: (id: string) => void\n  pageActions: (id: string) => React.ReactNode')
 .replace('<SidebarMenuButton render={<a href="#" />} isActive={item.isActive}>','<SidebarMenuButton render={<button type="button" onClick={() => select(item.id)} />} isActive={item.isActive}>')
 .replace('      <SidebarMenuItem>\n        <SidebarMenuButton render=', '      <SidebarMenuItem className="flex items-center">\n        <SidebarMenuButton render=')
 .replace('          <span>{item.label}</span>\n        </SidebarMenuButton>', '          <IconPlaceholder lucide={item.type === "canvas" ? "PenToolIcon" : "FileTextIcon"} aria-hidden="true" /><span>{item.label}</span>\n        </SidebarMenuButton>\n        {pageActions(item.id)}')
 .replace('render={<a href="#" />}','render={<button type="button" onClick={() => select(child.id)} />}')
 .replace('<span>{child.label}</span>', '<IconPlaceholder lucide={child.type === "canvas" ? "PenToolIcon" : "FileTextIcon"} aria-hidden="true" /><span>{child.label}</span>')
 .replace('<SidebarMenuSubItem key={child.id}>','<SidebarMenuSubItem key={child.id} className="flex items-center">')
 .replace('</SidebarMenuSubButton>\n            </SidebarMenuSubItem>','</SidebarMenuSubButton>\n              {pageActions(child.id)}\n            </SidebarMenuSubItem>')
 .replace('  filtering,\n}: {','  filtering,\n  actions,\n  select,\n  pageActions,\n}: {')
 .replace('  filtering: boolean','  filtering: boolean\n  actions: React.ReactNode\n  select: (id: string) => void\n  pageActions: (id: string) => React.ReactNode')
 .replace(/^  const \[open, setOpen\] = useState\(\(\) =>\n    section\.items\.some\([\s\S]*?\n  \)/m,'  const active = section.items.some((item) => item.isActive || item.children?.some((child) => child.isActive))\n  const [open, setOpen] = useState(active)\n  useEffect(() => { if (active) setOpen(true) }, [active])')
 .replace('        <SidebarGroupLabel','        <div className="flex items-center">\n        <SidebarGroupLabel')
 .replace('          <span className="min-w-0 flex-1 truncate text-start">','          {section.color && <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: section.color }} aria-hidden="true" />}\n          <span className="min-w-0 flex-1 truncate text-start">')
 .replace('        </SidebarGroupLabel>','        </SidebarGroupLabel>\n        {actions}\n        </div>')
 .replace('forceOpen={filtering} />','forceOpen={filtering} select={select} pageActions={pageActions} />')
 .replace('export function Pattern() {',`export function NotesSidebar({ sections, children, header, legacy, open, onSelect, bookActions, pageActions }: {
 sections: DocSection[]; children: React.ReactNode; header: React.ReactNode; legacy: React.ReactNode; open: boolean;
 onSelect: (id: string) => void; bookActions: (id: string) => React.ReactNode; pageActions: (id: string) => React.ReactNode;
}) {`)
 .replace('const visible = SECTIONS.map','const visible = sections.map')
 .replace('items: filterItems(section.items, needle),','items: matches(section.label, needle) ? section.items : filterItems(section.items, needle),')
 .replace('.filter((entry) => entry.items.length > 0)','.filter((entry) => !needle || matches(entry.section.label, needle) || entry.items.length > 0)')
 .replace('<Sidebar collapsible="none">','<Sidebar collapsible="none" className={open ? "flex w-full md:w-(--sidebar-width) md:border-e" : "hidden md:flex md:border-e"}>')
 .replace(/          <div className="flex items-center gap-2">\n            <BrandMark[\s\S]*?          <label/, '          {header}\n          <label')
 .replace('Search the documentation','Buscar cuadernos o páginas').replace('Search docs','Buscar cuadernos o páginas')
 .replace('aria-label="Documentation"','aria-label="Cuadernos y páginas"')
 .replace('          {visible.map','          {legacy}\n          {visible.map')
 .replace('              filtering={needle !== ""}','              filtering={needle !== ""}\n              actions={bookActions(entry.section.id)}\n              select={onSelect}\n              pageActions={pageActions}')
 .replace('No pages match','No hay páginas que coincidan con')
 .replace(/<SidebarInset className="min-w-0 overflow-auto">[\s\S]*?<\/SidebarInset>/,'<SidebarInset className={cn("min-h-0 min-w-0 overflow-hidden", open && "hidden md:flex")}>{children}</SidebarInset>');
await write('sidebar/pattern.tsx',navigation);
for(const [file,original] of Object.entries(rich)){
 if(['page.tsx','data.ts'].includes(file))continue;
 let code=original;
 if(file==='rich-text-editor.tsx'){
  code=code.replace('useEffect, useRef, useState','useMemo, useRef, useState')
   .replace('import { DOCUMENT, DOCUMENT_META } from "./data"','import { Image } from "@tiptap/extension-image"\nimport { Button } from "@/components/ui/button"\nimport { ImagePlusIcon } from "lucide-react"')
   .replace(/const EDITOR_PROPS = \{[\s\S]*?const SAVE_DELAY_MS = 900/, '')
   .replace('  onSave?: (content: JSONContent) => void',`  onSave?: (content: JSONContent) => void
  title: string
  status: SaveState
  readOnly: boolean
  save: () => void
  upload: (file: File) => Promise<string>
  load: (source: string) => Promise<string>`)
   .replace('  content = DOCUMENT,\n  onSave,','  content, onSave, title, status, readOnly, save, upload, load,')
   .replace('  const [saveState, setSaveState] = useState<SaveState>("saved")\n','')
   .replace('  const saveTimer = useRef<number | undefined>(undefined)',`  const picker = useRef<HTMLInputElement>(null)
  const active = useRef(false)
  const [imageError, setImageError] = useState("")
  const extensions = useMemo(() => [...EXTENSIONS, Image.extend({
    addNodeView() { return ({ node }) => {
      const image = document.createElement("img")
      image.alt = String(node.attrs.alt || "Imagen de la nota")
      image.className = "max-w-full rounded-md"
      let mounted = true
      load(String(node.attrs.src || "")).then(src => { if (mounted) image.src = src }, () => { if (mounted) image.alt += " · No disponible" })
      return { dom: image, destroy() { mounted = false } }
    } }
  })], [load])`)
   .replace('    extensions: EXTENSIONS,','    extensions,\n    editable: !readOnly,')
   .replace('    editorProps: EDITOR_PROPS,','    editorProps: { attributes: { "aria-label": "Contenido de la nota", "aria-multiline": "true" } },')
   .replace(/      setSaveState\("saving"\)[\s\S]*?      \}, SAVE_DELAY_MS\)/,'      onSave?.(current.getJSON())')
   .replace('  useEffect(() => () => window.clearTimeout(saveTimer.current), [])','')
   .replace('          saveState={saveState}','          title={title}\n          saveState={status}\n          save={save}\n          readOnly={readOnly}')
   .replace('          <div className="supports-',`          <div className="flex flex-wrap items-center gap-2 px-4 pb-2">
            <Button type="button" size="sm" variant="outline" disabled={!editor || !editable || readOnly}
              onClick={() => picker.current?.click()}><ImagePlusIcon aria-hidden="true" />Imagen</Button>
            <input ref={picker} type="file" accept="image/png,image/jpeg,image/webp,image/gif" aria-label="Elegir imagen de la nota" hidden
              onChange={async event => {
                const file = event.currentTarget.files?.[0]
                event.currentTarget.value = ""
                if (!file || active.current) return
                active.current = true
                setImageError("")
                try {
                  const src = await upload(file)
                  if (editor && !editor.isDestroyed) editor.chain().focus().setImage({ src, alt: file.name }).run()
                } catch (reason) { setImageError(reason instanceof Error ? reason.message : "No se pudo añadir la imagen.") }
                finally { active.current = false }
              }} />
            {imageError && <p role="alert" className="text-destructive text-xs">{imageError}</p>}
          </div>
          <div className="supports-`);
 }
 if(file==='document-header.tsx'){
  code=code.replace('import { COLLABORATORS, DOCUMENT_META } from "./data"','import { Button } from "@/components/ui/button"')
   .replace(/\/\/ Local midnight[\s\S]*?\/\*\* The house dot/, '/** The house dot')
   .replace('export type SaveState = "saved" | "saving"','export type SaveState = "saved" | "saving" | "pending" | "error"')
   .replace('  editor: Editor | null','  editor: Editor | null\n  title: string\n  save: () => void\n  readOnly: boolean')
   .replace('  editor,\n  editable,','  editor, title, save, readOnly,\n  editable,')
   .replace('{DOCUMENT_META.title}','{title}').replace('{DOCUMENT_META.kind}','Documento')
   .replace('{edited ? "just now" : EDITED_ON}','{edited ? "en esta sesión" : "anteriormente"}').replace('Edited {edited','Editado {edited')
   .replace('{saveState === "saving" ? "Saving…" : "Saved"}','{{saving:"Guardando…",saved:"Guardado",pending:"Cambios pendientes",error:"Error de guardado"}[saveState]}')
   .replace(/            <span className="inline-flex items-center gap-1\.5">\n              <Dot \/>\n              <span aria-live="polite">[\s\S]*?\n            <\/span>/,'')
   .replace(/      \{\/\* One reveal[\s\S]*?      <DocumentActions/, '      <DocumentActions')
   .replace('        onEditableChange={onEditableChange}','        onEditableChange={next => { if (!readOnly) onEditableChange(next) }}')
   .replace('View only','Solo lectura');
 }
 if(file==='document-actions.tsx')code=code.replace('import { DOCUMENT_META } from "./data"','').replace('`${DOCUMENT_META.title} ${DOCUMENT_META.kind.toLowerCase()}`','"esta nota"');
 await write('rich/'+file,code);
}
for(const file of ['whiteboard.tsx','whiteboard-canvas.tsx','whiteboard-controls.tsx','whiteboard-shortcuts.tsx','whiteboard-theme.ts','export-dialog.tsx']){
 let code=board[file];
 if(file==='whiteboard-controls.tsx')for(const [original,label] of Object.entries({Hand:'Desplazar',Selection:'Selección',Rectangle:'Rectángulo',Diamond:'Rombo',Ellipse:'Elipse',Arrow:'Flecha',Line:'Línea',Draw:'Dibujar',Text:'Texto',Image:'Imagen',Eraser:'Borrador',Frame:'Marco','Laser Pointer':'Puntero láser'}))code=code.replace(`label: "${original}"`,`label: "${label}"`);
 if(file==='export-dialog.tsx')code=code.replace('${BOARD.fileName}', '${slug(controller.api.getName()) || BOARD.fileName}');
 await write('board/'+file,code);
}
const toast=board['data.tsx'].match(/export const TOAST_SUCCESS_ICON[\s\S]*?(?=\nexport (?:type|const) (?!TOAST_ERROR_ICON)|$)/)?.[0];
if(!toast||!toast.includes('TOAST_ERROR_ICON'))throw Error('Faltan los iconos de exportación del bloque original.');
await write('board/data.tsx',`import { IconPlaceholder } from "@/app/(create)/components/icon-placeholder"\nexport const BOARD={title:"Lienzo",fileName:"lienzo"}\n${toast}\n`);
for(const icon of ['PenToolIcon','FileTextIcon','PlusIcon','MinusIcon','ChevronDownIcon'])icons.add(icon);
const names=[...icons].sort();
await write('icons.tsx',`import { ${names.join(', ')} } from "lucide-react"\nimport type { ComponentProps } from "react"\nconst icons={${names.join(', ')}}\nexport function IconPlaceholder({lucide,tabler,hugeicons,phosphor,remixicon,...props}:ComponentProps<typeof FileTextIcon>&{lucide:string;tabler?:string;hugeicons?:string;phosphor?:string;remixicon?:string}){const Icon=icons[lucide as keyof typeof icons];return Icon?<Icon {...props}/>:null;}\n`);

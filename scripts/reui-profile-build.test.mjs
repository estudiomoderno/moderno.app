import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import vm from 'node:vm';
const root=new URL('../',import.meta.url),base=new URL('ui/team-profile/',root);
test('the original ReUI components retain their upstream source identity',async()=>{
 const source=JSON.parse(await readFile(new URL('vendor/reui/SOURCE.json',base),'utf8'));
 assert.equal(source.repository,'https://github.com/keenthemes/reui');
 const orientationFlags='      data-horizontal={orientation === "horizontal" ? "" : undefined}\n      data-vertical={orientation === "vertical" ? "" : undefined}\n';
 for(const [name,info] of Object.entries(source.files)){
  let text=await readFile(new URL('vendor/reui/'+name,base),'utf8');
  if(name==='tabs.tsx'||name==='separator.tsx'){
   assert.ok(text.includes(orientationFlags),name+' must expose the orientation flags used by Base Nova');
   text=text.replace(orientationFlags,'');
  }
  if(name==='tabs.tsx'){
   const orientationProp='      orientation={orientation}\n';
   assert.ok(text.includes(orientationProp),name+' must pass the orientation to Base UI for keyboard navigation');
   text=text.replace(orientationProp,'');
  }
  if(name==='dropdown-menu.tsx'){
   assert.match(text,/w-max max-w-\(--available-width\)/);
   assert.ok(text.includes('has-[>svg]:whitespace-nowrap'));
   text=text.replace('  className,\n  container,\n  ...props\n}: MenuPrimitive.Popup.Props & {container?: HTMLElement}','  className,\n  ...props\n}: MenuPrimitive.Popup.Props')
    .replace('<MenuPrimitive.Portal container={container}>','<MenuPrimitive.Portal>')
    .replace('w-max max-w-(--available-width)','w-(--anchor-width)')
    .replace('overflow-x-auto overflow-y-auto','overflow-x-hidden overflow-y-auto')
    .replaceAll(' has-[>svg]:whitespace-nowrap','');
  }
  if(name==='sheet.tsx')text=text.replace('  showCloseButton = true,\n  container,','  showCloseButton = true,').replace('  container?: HTMLElement\n','').replace('<SheetPortal container={container}>','<SheetPortal>');
  if(name==='alert-dialog.tsx')text=text.replace('  size = \"default\",\n  container,\n  ...props','  size = \"default\",\n  ...props').replace('  container?: HTMLElement\n','').replace('<AlertDialogPortal container={container}>','<AlertDialogPortal>');
  if(name==='autocomplete.tsx')text=text.replace('  showBackdrop?: boolean\n  container?: HTMLElement\n','  showBackdrop?: boolean\n').replace('  anchor,\n  container,\n  ...props','  anchor,\n  ...props').replace('<AutocompletePortal container={container}>','<AutocompletePortal>');
  if(['popover.tsx','tooltip.tsx','select.tsx'].includes(name)){const primitive=name.split('.')[0].replace(/^./,c=>c.toUpperCase())+'Primitive';text=text.replace('  className,\n  container,','  className,').replace('  > & {container?: HTMLElement}) {','  >) {').replace('<'+primitive+'.Portal container={container}>','<'+primitive+'.Portal>');}
  if(name==='event-calendar/event-calendar-dnd.tsx')for(const el of ['carryEl','hintEl'])text=text.replace(';((origin.getRootNode() as ShadowRoot).querySelector?.(".reui-portals") ?? document.body).appendChild('+el+')','document.body.appendChild('+el+')');
  if(name==='kanban.tsx')text=text.replace('  container?: HTMLElement\n','').replace('children, className, container, ...props','children, className, ...props').replace('container ?? document.body','document.body');
  if(name==='context-menu.tsx')text=text.replace('  sideOffset = 0,\n  container,','  sideOffset = 0,').replace('ContextMenuPrimitive.Popup.Props & {container?: HTMLElement} &','ContextMenuPrimitive.Popup.Props &').replace('<ContextMenuPrimitive.Portal container={container}>','<ContextMenuPrimitive.Portal>');
  if(name==='event-calendar/event-calendar-month-view.tsx')text=text.replace('  const instance = useEventCalendar() // Moderno: overflow reservation\n','').replace(/  \/\/ Moderno: reserve a row[\s\S]*?  \/\/ Moderno: end overflow reservation.\n/,'').replace('const visibleBars = bars.filter((b) => (b.lane ?? 0) < barCap)','const visibleBars = bars.filter((b) => (b.lane ?? 0) < cap)').replace('.filter((b) => (b.lane ?? 0) >= barCap && covers(b, offsets[col]))','.filter((b) => (b.lane ?? 0) >= cap && covers(b, offsets[col]))');
  const bytes=Buffer.from(text),blob=createHash('sha1').update(Buffer.from('blob '+bytes.length+'\0')).update(bytes).digest('hex');
  assert.equal(blob,info.git_blob,name+' differs from the original source beyond the declared adaptations');
 }
});
test('project notes publishes every local editor chunk and pins the Base Nova registry blocks',async()=>{
 const src=new URL('project-notes/',base),out=new URL('app/brand/project-notes/',root);
 const manifest=JSON.parse(await readFile(new URL('build-manifest.json',src),'utf8'));
 const files=(await readdir(out,{recursive:true,withFileTypes:true})).filter(file=>file.isFile());
 assert.equal(Object.keys(manifest).length,files.length);
 await Promise.all(Object.entries(manifest).map(async([name,expected])=>{
  assert.ok(!name.includes('..')&&!name.startsWith('/'));
  assert.equal(createHash('sha256').update(await readFile(new URL(name,out))).digest('hex'),expected,name+' needs rebuilding');
 }));
 const original=JSON.parse(await readFile(new URL('sources.json',src),'utf8'));
 for(const name of ['c-sidebar-3','rich-text-editor-1','whiteboard-1']){
  assert.ok(Object.keys(original[name]).length);
  for(const hash of Object.values(original[name]))assert.match(hash,/^[0-9a-f]{64}$/);
 }
 const html=await readFile(new URL('frame.html',out),'utf8');
 assert.match(html,/default-src 'none'/);assert.match(html,/connect-src 'self'/);
 const app=await readFile(new URL('app/index.html',root),'utf8');
 assert.ok(app.includes('/project-notes.js?')&&app.indexOf('/project-notes.js?')<app.indexOf('/project-studio.js?'));
});
test('the complete licensed Drive Explorer publishes a self-contained frame',async()=>{
 const src=new URL('project-drive/',base),out=new URL('app/brand/project-drive/',root);
 const pinned=JSON.parse(await readFile(new URL('sources.json',src),'utf8'));
 assert.equal(Object.keys(pinned).length,17);
 const hook=JSON.parse(await readFile(new URL('hook-source.json',src),'utf8'));
 assert.equal(hook.name,'use-file-upload');assert.match(hook.sha256,/^[0-9a-f]{64}$/);
 for(const name of ['drive-explorer.tsx','folder-tree.tsx','columns.tsx','file-card-grid.tsx','upload-panel.tsx'])assert.match(pinned[name],/^[0-9a-f]{64}$/);
 const manifest=JSON.parse(await readFile(new URL('build-manifest.json',src),'utf8'));
 const files=(await readdir(out,{recursive:true,withFileTypes:true})).filter(file=>file.isFile());
 assert.equal(files.length,Object.keys(manifest).length);
 await Promise.all(Object.entries(manifest).map(async([name,digest])=>{
  assert.ok(!name.includes('..')&&!name.startsWith('/'));
  assert.equal(createHash('sha256').update(await readFile(new URL(name,out))).digest('hex'),digest,name+' needs rebuilding');
 }));
 const code=await readFile(new URL('index.js',out),'utf8');
 assert.doesNotMatch(code,/rivermark\.studio|Nora Vale|Get More Storage/);
});

test('project finance and chat pin the original registry resources and publish the complete frame',async()=>{
 const src=new URL('project-finance-chat/',base),out=new URL('app/brand/project-finance-chat/',root);
 const sources=JSON.parse(await readFile(new URL('sources.json',src),'utf8'));
 assert.equal(Object.keys(sources['dashboard-8']).length,9);
 assert.deepEqual(Object.keys(sources).sort(),['attachment','bubble','c-message-2','chart','dashboard-8','message','message-scroller']);
 for(const files of Object.values(sources))for(const hash of Object.values(files))assert.match(hash,/^[0-9a-f]{64}$/);
 const manifest=JSON.parse(await readFile(new URL('build-manifest.json',src),'utf8'));
 const files=(await readdir(out,{recursive:true,withFileTypes:true})).filter(file=>file.isFile());
 assert.equal(files.length,Object.keys(manifest).length);
 await Promise.all(Object.entries(manifest).map(async([name,digest])=>{
  assert.ok(!name.includes('..')&&!name.startsWith('/'));
  assert.equal(createHash('sha256').update(await readFile(new URL(name,out))).digest('hex'),digest,name+' needs rebuilding');
 }));
});
test('the published profile artifacts match the checked-in sources and local font',async()=>{
 const manifest=JSON.parse(await readFile(new URL('build-manifest.json',base),'utf8'));
 for(const [name,expected] of Object.entries(manifest)){
  assert.ok(!name.includes('..')&&!name.includes('node_modules'));
  assert.equal(createHash('sha256').update(await readFile(new URL(name,root))).digest('hex'),expected,name+' needs rebuilding');
 }
 for(const name of ['app/calendar-component.js','app/profile-component.js','app/project-work-gantt.js','app/brand/reui/team-profile.css','app/brand/reui/font.css','app/brand/reui/manrope-variable.woff2','app/brand/reui/LICENSE-Manrope.txt','ui/team-profile/font.css','ui/team-profile/package-lock.json'])assert.ok(manifest[name]);
 for(const name of ['app/profile-component.js','app/calendar-component.js'])new vm.Script(await readFile(new URL(name,root),'utf8'));
 const html=await readFile(new URL('app/index.html',root),'utf8');
 const profile=html.indexOf('/profile-component.js?');assert.ok(profile>=0&&profile<html.indexOf('/header-actions.js?'));
 const mailDelete=await readFile(new URL('mail-delete.tsx',base),'utf8');
 assert.match(mailDelete,/AlertDialogContent size="sm"/);assert.match(mailDelete,/variant="ghost"/);assert.match(mailDelete,/variant="destructive"/);assert.match(mailDelete,/Trash2Icon/);assert.match(mailDelete,/bg-destructive\/10 text-destructive dark:bg-destructive\/20 dark:text-destructive/);
 const mailEmoji=await readFile(new URL('mail-emoji.tsx',base),'utf8');assert.match(mailEmoji,/useState<string \| null>\(null\)/);assert.match(mailEmoji,/EmojiPicker value=\{value\}/);assert.match(mailEmoji,/EmojiPickerPanel/);assert.match(mailEmoji,/Card className="w-fit py-0"/);
 const mailPicker=await readFile(new URL('mail-project-picker.tsx',base),'utf8');assert.match(mailPicker,/BoardIllustration/);assert.match(mailPicker,/No hay archivos/);assert.match(mailPicker,/Recientes/);assert.match(mailPicker,/Ver todos/);assert.match(mailPicker,/Todos los proyectos activos/);assert.match(mailPicker,/Archivados/);assert.match(mailPicker,/Proyectos archivados/);assert.match(mailPicker,/archive-light\.svg/);assert.match(mailPicker,/Buscar proyecto/);assert.doesNotMatch(mailPicker,/Crear proyecto/);assert.match(mailPicker,/toggleProjectView/);assert.match(mailPicker,/project\.status !== "Archivado"/);assert.match(mailPicker,/project\.status === "Archivado"/);assert.match(mailPicker,/data-slot="data-grid-table"/);assert.match(mailPicker,/variant="outline"/);for(const column of ['Nombre','Tipo','Tamaño','Modificado'])assert.match(mailPicker,new RegExp(column));assert.doesNotMatch(mailPicker,/Propietario/);
 const mailSettings=await readFile(new URL('mail-settings.tsx',base),'utf8');assert.match(mailSettings,/DropdownMenuTrigger/);assert.match(mailSettings,/className="mail-settings-trigger"/);assert.match(mailSettings,/Diseñar\/Editar firma/);assert.match(mailSettings,/onEditSignature/);assert.match(mailSettings,/DropdownMenuItem variant="destructive"/);assert.match(mailSettings,/AlertDialogContent size="sm"/);assert.match(mailSettings,/¿Desconectar esta cuenta\?/);
 const mailSignature=await readFile(new URL('mail-signature.tsx',base),'utf8');assert.match(mailSignature,/backdrop-blur-sm/);assert.match(mailSignature,/h-\[min\(720px,calc\(100dvh-48px\)\)\]/);assert.match(mailSignature,/aria-label="Texto de la firma"/);assert.match(mailSignature,/contentEditable/);for(const format of ['Toggle bold','Toggle italic','Toggle underline'])assert.match(mailSignature,new RegExp(format));assert.match(mailSignature,/FileUploadCompact/);assert.match(mailSignature,/accept="image\/\*"/);assert.match(mailSignature,/buttonLabel="Añadir imagen"/);assert.match(mailSignature,/showCount=\{false\}/);assert.match(mailSignature,/Slider/);assert.match(mailSignature,/defaultValue=\{50\}/);assert.match(mailSignature,/max=\{100\}/);assert.match(mailSignature,/step=\{1\}/);assert.match(mailSignature,/aria-label="Tamaño de la imagen"/);assert.match(mailSignature,/MAX_IMAGE_WIDTH = 600/);assert.match(mailSignature,/width: `\$\{imageWidth\}px`/);assert.match(mailSignature,/Guardar firma/);assert.doesNotMatch(mailSignature,/La firma se añadirá automáticamente/);
 const compactUpload=await readFile(new URL('file-upload-compact.tsx',base),'utf8');assert.match(compactUpload,/useFileUpload/);assert.match(compactUpload,/Add files/);assert.match(compactUpload,/Drop files here or click to browse/);assert.match(compactUpload,/File upload error\(s\)/);assert.match(compactUpload,/isDragging && "animate-bounce"/);
 const profileBundle=await readFile(new URL('app/profile-component.js',root),'utf8');assert.match(profileBundle,/mountMailDelete/);assert.match(profileBundle,/mountMailEmoji/);assert.match(profileBundle,/mountMailProjectPicker/);assert.match(profileBundle,/mountMailSettings/);assert.match(profileBundle,/mountMailSignature/);assert.match(profileBundle,/mountFinanceToolbar/);assert.match(profileBundle,/mountFinanceGrid/);
 assert.match(profileBundle,/mountProjectFinanceGrid/);
 assert.match(profileBundle,/mountAgenda/);
 assert.match(html,/profile-component\.js\?v=2122/);assert.match(profileBundle,/team-profile\.css\?v=2122/);
 assert.match(html,/finance-grid\.js\?v=2122/);
});

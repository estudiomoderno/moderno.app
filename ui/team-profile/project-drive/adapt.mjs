// Adapt the licensed Base Nova block at the boundaries of its data and actions.
function replaceBetween(source, before, after, replacement='') {
  const start=source.indexOf(before),end=source.indexOf(after,start+before.length);
  if(start<0||end<0)throw Error('No se encuentra el fragmento original: '+before);
  return source.slice(0,start)+replacement+source.slice(end);
}
const labels={
  'All types':'Todos los formatos','Filter by type':'Filtrar por formato','Search files':'Buscar archivos',
  'Browse view':'Vista del explorador','List view':'Vista de lista','Grid view':'Vista de cuadrícula',
  'Open navigation':'Abrir carpetas','New Folder':'Nueva carpeta','New folder':'Nueva carpeta',
  'Rivermark Drive':'Documentos','ReUI Drive':'Documentos','My Drive':'Todos los documentos',
  'Shared studio files and folders':'Archivos vinculados al proyecto','Suggested Files':'Archivos del proyecto','Suggested Folders':'Carpetas',
  'Pick a folder or a saved view':'Selecciona una carpeta o una vista','Drop files to upload':'Suelta los archivos para subirlos',
  'They land in':'Se guardarán en','this folder':'esta carpeta','Folder':'Carpeta','Folders':'Carpetas','Documents':'Documentos',
  'Images':'Imágenes','Archives':'Comprimidos','Code':'Código','Other':'Otros','Upload':'Subir archivos',
  'Download':'Descargar','Rename':'Renombrar','Move':'Mover','Share':'Compartir','Star':'Destacar','Unstar':'Quitar destacado',
  'Remove':'Retirar','Move To Trash':'Mover a la papelera','Clear':'Limpiar','Recent':'Recientes','Starred':'Destacados',
  'Restore':'Restaurar','Cancel':'Cancelar','Create':'Crear','Save':'Guardar',
  'Name':'Nombre','Owner':'Autor','Type':'Formato','Size':'Tamaño','Modified':'Modificado',
  'View settings':'Ajustes de vista','Sort by':'Ordenar por','Edit view':'Configurar vista',
  'No files here yet':'Aún no hay archivos','Clear filters':'Limpiar filtros','No matches':'Sin resultados',
  'No files found':'Sin resultados','Upload files':'Subir archivos','Nothing here yet':'Aún no hay archivos',
  'No Matches':'Sin resultados','Folder Is Empty':'La carpeta está vacía','Clear Filters':'Limpiar filtros','Upload Files':'Subir archivos',
  'Try a different name or clear the type filter.':'Prueba con otro nombre o limpia el filtro de formato.',
  'Upload files or move them here from another folder.':'Sube archivos o muévelos desde otra carpeta.',
  'Upload failed':'Error de subida','Not uploaded':'Pendiente de subir','Uploading':'Subiendo','Uploads':'Subidas',
  'View':'Vista','Layout':'Distribución','Density':'Densidad','Row density':'Densidad de filas',
  'Comfortable':'Cómoda','Compact':'Compacta','Custom':'Personalizado','Display properties':'Columnas visibles',
  'Name A to Z':'Nombre de A a Z','Name Z to A':'Nombre de Z a A','Largest First':'Mayor tamaño primero',
  'Recently Modified':'Modificados recientemente','Search folders':'Buscar carpetas','Search Locations':'Buscar ubicaciones',
  'Suggested':'Sugeridas','All Locations':'Todas las ubicaciones','Close search':'Cerrar búsqueda',
  'Type a folder name to jump straight to it.':'Escribe el nombre de una carpeta para encontrarla.',
  'Cannot move into itself':'La carpeta no se puede mover dentro de sí misma','No folders yet.':'Todavía no hay carpetas.',
  'Star a folder to see it here.':'Destaca una carpeta para verla aquí.','Choose a new name for this item.':'Elige un nombre nuevo.',
  'Untitled folder':'Carpeta sin título','This item':'Este elemento','Close':'Cerrar','Retry':'Reintentar',
  'Expand uploads':'Desplegar subidas','Collapse uploads':'Contraer subidas','Close uploads':'Cerrar subidas',
};
function translate(source){
  for(const [from,to] of Object.entries(labels)){
    source=source.replaceAll('"'+from+'"','"'+to+'"').replaceAll('>'+from+'<','>'+to+'<');
    source=source.replaceAll(new RegExp('^(\\s*)'+from+'(\\s*)$','gm'),'$1'+to+'$2');
  }
  return source.replaceAll('Actions for ${','Acciones de ${').replaceAll('Select ${','Seleccionar ${')
    .replaceAll('Unstar ${','Quitar destacado de ${').replaceAll('Star ${','Destacar ${')
    .replaceAll('} items','} elementos').replaceAll('} selected','} seleccionados')
    .replaceAll('Creates a folder inside ${','Se creará una carpeta en ${')
    .replace(' and everything inside it moves to trash. You can\n            restore it for 30 days.', ' se moverá a la papelera junto con su contenido.');
}

function adaptData(code) {
  code=replaceBetween(code,'/** Demo time','// Static icon nodes', 'export const DRIVE_NAME = "Documentos"\nexport const DRIVE_ROOT_ID = "my-drive"\n\n');
  code=replaceBetween(code,'// ── Cast','// ── Derivation');
  code=code.replace('export const DRIVE_ROWS = buildDriveRows(DRIVE_TREE)','');
  code=replaceBetween(code,'// ── Mutations','export function findNode(');
  code=code.slice(0,code.indexOf('/** Detach then re-insert'));
  return code.replace('  starred: boolean','  starred: boolean\n  mutable?: boolean\n  downloadable?: boolean\n  origin?: boolean\n  planTools?: boolean\n  folder?: string\n  clientVisible?: boolean')
    .replace('toLocaleString("en-US")','toLocaleString("es-ES")');
}

export function projectFolderControls(code) {
  code=code.replace(/import \{\n  Breadcrumb,[\s\S]*?from "@\/components\/ui\/breadcrumb"\n/,
    'import { ArrowUpIcon } from "lucide-react"\n');
  code=replaceBetween(code,'  const breadcrumb = useMemo(', '  const usedBytes', `  const folderTitle = selection.type === "scope" ? SCOPE_LABELS[selection.id] : labelFor(selection.id)
  const upFolder = selection.type === "scope" ? DRIVE_ROOT_ID : parentOf(selection.id)

`);
  code=replaceBetween(code,'                  <Breadcrumb className=', '\n                </div>\n\n                {/* Controls */}', `                  {(selection.type === "scope" || selection.id !== DRIVE_ROOT_ID) && (
                    <Button type="button" variant="outline" size="icon" aria-label="Subir un nivel" title="Subir un nivel"
                      onClick={() => goTo({ type: "folder", id: upFolder })}><ArrowUpIcon aria-hidden="true" /></Button>
                  )}
                  <span data-current-folder className="truncate text-sm font-medium">{folderTitle}</span>`);
  return code.replace('breadcrumb[breadcrumb.length - 1]?.label','folderTitle');
}

function adaptExplorer(code) {
  code=code.replace('import { HistorySheet } from "./history-sheet"','import { DrivePreview, downloadRows, type DriveSession, type Preview } from "../../project-drive/services"')
    .replace('import { ShareSheet } from "./share-sheet"','')
    .replace(/  (CAST|CURRENT_USER|DRIVE_TREE|defaultPrincipals|insertChild|makeFolder|makeUploadedFile|moveNode|removeNodes|renameNode|SHARE_TEAMS|STORAGE_PLAN_BYTES|toggleStarred|totalSize|versionsFor|type FileVersion|type LinkAccess|type SharePrincipal|type ShareRole|type ShareTeam),\n/g,'');
  code=replaceBetween(code,'interface TrashedEntry','function useIsNarrow()',`interface UploadRecord {
  name: string
  sizeBytes: number
  progress: number
  status: "uploading" | "error" | "done"
  file: File
  folder: string
}
\n`);
  code=code.replace('export function DriveExplorer() {','export function DriveExplorer({ tree, session, writable, searchVersion }: { tree: DriveNode[]; session: DriveSession; writable: boolean; searchVersion: number }) {')
    .replace('<Card className="relative h-full min-h-0 w-full','<Card data-project-drive-explorer className="relative h-full min-h-0 w-full')
    .replace('<aside className="border-border hidden w-64 shrink-0 border-e lg:flex lg:flex-col">','<aside data-project-drive-rail className="border-sidebar-border bg-sidebar text-sidebar-foreground hidden min-h-0 w-64 shrink-0 self-stretch border-e lg:flex lg:flex-col">')
    .replace('            <div className="flex min-h-0 min-w-0 flex-1 flex-col">','            <div data-project-drive-browse className="flex min-h-0 min-w-0 flex-1 flex-col">')
    .replace('<SheetContent side="left" className="w-72 p-0">','<SheetContent side="left" data-project-drive-folder-sheet className="bg-sidebar text-sidebar-foreground flex w-72 min-h-0 flex-col overflow-hidden p-0">')
    .replace('<ScrollArea className="min-h-0 flex-1">','<ScrollArea data-project-drive-files className="min-h-0 flex-1">')
    .replace('  const [tree, setTree] = useState<DriveNode[]>(DRIVE_TREE)','  const [preview, setPreview] = useState<(Preview & {row: DriveRow}) | null>(null)\n  const [busy, setBusy] = useState(false)')
    .replace('useState<DriveViewMode>("list")','useState<DriveViewMode>(session.settings.view ?? "list")')
    .replace('useState<FileKind | "all">("all")','useState(session.settings.format ?? "all")')
    .replace('    "fld-client",\n','');
  code=replaceBetween(code,'  const [shareTarget','  const [selection');
  code=replaceBetween(code,'  // Rows for the active scope','  const query =',`  const allFiles = useMemo(() => [...new Map(collectFiles(driveRows).map(row => [row.id, row])).values()], [driveRows])
  const scopeRows = useMemo(() => {
    if (selection.type === "folder") {
      return selection.id === DRIVE_ROOT_ID ? [...driveRows, ...allFiles] : listFolder(driveRows, selection.id)
    }
    return selection.id === "recent"
      ? [...allFiles].filter(row => row.node.modifiedAt).sort((a,b) => b.node.modifiedAt.localeCompare(a.node.modifiedAt)).slice(0,RECENT_LIMIT)
      : allFiles.filter(row => row.node.starred)
  }, [selection, driveRows, allFiles])

  useEffect(() => {
    if (selection.type === "folder" && selection.id !== DRIVE_ROOT_ID && !findRow(driveRows, selection.id)) {
      setSelection({ type: "folder", id: DRIVE_ROOT_ID })
      setRowSelection({})
    }
  }, [selection, driveRows])

`);
  code=code.replace('  const query = search.trim().toLowerCase()',`  const formats = [...new Set(allFiles.map(row => row.node.typeLabel).filter(label => label !== "Archivo"))].sort()
  useEffect(() => { Object.assign(session.settings,{view:viewMode,format:kindFilter}) }, [session,viewMode,kindFilter])
  useEffect(() => { setSearch("") }, [selection.type, selection.id, searchVersion])
  const query = search.trim().toLowerCase()`)
    .replace('row.node.kind === kindFilter','row.node.kind === kindFilter || row.node.typeLabel === kindFilter')
    .replace('...FILE_KIND_OPTIONS,','...FILE_KIND_OPTIONS,\n                      ...formats.map(value => ({ value, label: value })),');
  code=replaceBetween(code,'  const handleOpen =','  // The hook owns only',`  function report(error: unknown) {
    toast.error(error instanceof Error ? error.message : "La operación no se pudo completar.")
  }

  async function run(action: () => Promise<unknown>) {
    if (busy) return
    setBusy(true)
    try { await action() }
    catch (error) { report(error) }
    finally { setBusy(false) }
  }

  function handleOpen(row: DriveRow) {
    if (row.node.kind === "folder") {
      goTo({ type: "folder", id: row.id })
    } else {
      void run(async () => { const result = await session.preview(row.id); if (result) setPreview({...result,row}) })
    }
  }
  function handleToggleStar(row: DriveRow) {
    if (row.node.mutable && writable) void run(() => session.mutate("star", row.id))
  }
  function handleRowAction(action: string, row: DriveRow) {
    if (action === "open") return handleOpen(row)
    if (action === "origin") return void run(async () => { await session.origin(row.id) })
    if (action === "download") return void run(() => downloadRows(session, [row]))
    if (!row.node.mutable || !writable) return
    if (action === "annotate" || action === "toPlans") return void run(() => session.mutate(action, row.id))
    if (action === "star") return handleToggleStar(row)
    if (action === "rename") return setNamePrompt({ mode: "rename", targetId: row.id, currentName: row.node.name })
    if (action === "remove") return setDeleteTarget(row)
    if (action === "move") {
      setMoveDestId(DRIVE_ROOT_ID)
      setMoveParentId(row.node.folder || parentOf(row.id))
      setMoveTarget(row)
    }
  }

  const [uploads, setUploads] = useState<Record<string, UploadRecord>>({})
  const ingestedUploadIds = useRef(new Set<string>())
  function transfer(id: string, record: UploadRecord) {
    setUploads(current => ({ ...current, [id]: { ...record, status: "uploading", progress: 0 } }))
    void session.upload(record.file, record.folder).then(
      () => setUploads(current => ({ ...current, [id]: { ...record, status: "done", progress: 100 } })),
      error => {
        report(error)
        setUploads(current => ({ ...current, [id]: { ...record, status: "error", progress: 0 } }))
      }
    )
  }
  function retryUpload(id: string) {
    const record = uploads[id]
    if (record?.status === "error") transfer(id, record)
  }
  function cancelUpload(id: string) {
    if (id.startsWith("rejected-")) { clearUploadErrors(); return }
    setUploads(current => {
      if (current[id]?.status === "uploading") return current
      const { [id]: removed, ...rest } = current
      return removed ? rest : current
    })
  }
\n`);
  code=replaceBetween(code,'      const uploaded =','    },\n  })',`      if (!canWriteHere) { toast.error("Selecciona Todos los documentos o una carpeta propia."); return }
      for (const entry of fresh) {
        const file = entry.file
        if (!(file instanceof File)) continue
        transfer(entry.id, { file, name: file.name, sizeBytes: file.size, progress: 0, status: "uploading", folder: currentFolderId })
      }
      revealFolder(currentFolderId)
`);
  code=code.replace('    openFileDialog()','    if (canWriteHere) openFileDialog()');
  code=replaceBetween(code,'  const columns = useMemo(','  // No pager:',`  const columns = createDriveColumns({ onOpen: handleOpen, onAction: handleRowAction, onToggleStar: handleToggleStar })
\n`);
  code=replaceBetween(code,'  const selectionSummary =','  const breadcrumb =',`  const picked = pageRows.filter(row => selectedIds.has(row.id))
  const selectionSummary = { count: picked.length, bytes: picked.reduce((sum,row) => sum + row.sizeBytes,0) }
\n`);
  code=code.replace('  const usedBytes = totalSize(driveRows)','  const usedBytes = allFiles.reduce((sum,row) => sum + row.sizeBytes, 0)');
  code=code.replace('selection.type === "folder" ? selection.id : DRIVE_ROOT_ID\n','selection.type === "folder" ? selection.id : DRIVE_ROOT_ID\n  const canWriteHere = writable && !currentFolderId.startsWith("category:")\n');
  code=replaceBetween(code,'  function handleFolderAction','  const rail =',`  function handleFolderAction(action: FolderAction, folderId: string) {
    if (!writable && action !== "download") return
    if (action === "new") {
      if (!folderId.startsWith("category:")) setNamePrompt({ mode: "create", parentId: folderId, parentLabel: labelFor(folderId) })
      return
    }
    const row = findRow(driveRows, folderId)
    if (row) handleRowAction(action === "delete" ? "remove" : action, row)
  }

  function submitName(name: string) {
    if (!namePrompt) return
    void run(async () => {
      if (namePrompt.mode === "create") {
        await session.mutate("create", namePrompt.parentId, name)
        setExpandedFolderIds(current => [...new Set([...current, namePrompt.parentId])])
        revealFolder(namePrompt.parentId)
      } else {
        await session.mutate("rename", namePrompt.targetId, name)
        setRowSelection({})
      }
      setNamePrompt(null)
      toast.success("Cambios guardados")
    })
  }

  function confirmDelete() {
    if (!deleteTarget) return
    void run(async () => {
      await session.mutate("remove", deleteTarget.id)
      if (selection.type === "folder" && selection.id === deleteTarget.id) goTo({ type: "folder", id: DRIVE_ROOT_ID })
      setDeleteTarget(null)
      setRowSelection({})
      toast.success(deleteTarget.node.kind === "folder" ? "Carpeta eliminada" : "Archivo movido a la papelera")
    })
  }

  const moveBlocked = new Set(collectAllRows(driveRows).filter(row =>
    row.id.startsWith("category:") || !!moveTarget && (row.id === moveTarget.id || isDescendant(tree,moveTarget.id,row.id))
  ).map(row => row.id))
  function confirmMove() {
    if (!moveTarget || moveBlocked.has(moveDestId)) return
    void run(async () => {
      await session.mutate("move", moveTarget.id, moveDestId)
      setMoveTarget(null)
      setRowSelection({})
      toast.success("Elemento movido")
    })
  }

`);
  code=code.replace('      planBytes={STORAGE_PLAN_BYTES}\n','      fileCount={allFiles.length}\n')
    .replace('      onGetStorage={() => toast.info("Storage plans open here")}','      onGetStorage={session.library}\n      writable={writable}')
    .replace('onClick={() => handleFolderAction("new", currentFolderId)}','disabled={!canWriteHere}\n                onClick={() => handleFolderAction("new", currentFolderId)}')
    .replace('type="button" onClick={handleUpload}','type="button" disabled={!canWriteHere} onClick={handleUpload}')
    .replace('onDrop={handleDrop}','onDrop={event => { if (canWriteHere) handleDrop(event); else event.preventDefault() }}')
    .replace('onUpload={handleUpload}','onUpload={canWriteHere ? handleUpload : undefined}')
    .replace('getInputProps()} className="sr-only"','getInputProps()} aria-label="Elegir archivos" className="sr-only"')
    .replace('onToggleStar={handleToggleStar}\n                            />','onToggleStar={handleToggleStar}\n                              onAction={handleRowAction}\n                            />');
  code=replaceBetween(code,'                  onDownload={() =>','                  onClear=',`                  onDownload={() => void run(() => downloadRows(session,picked))}
                  disabled={busy || !picked.some(row => row.node.downloadable || row.node.kind === "folder")}
`);
  code=replaceBetween(code,'      <HistorySheet','      <DeleteDialog',`      <DrivePreview value={preview} close={() => setPreview(null)}
        download={preview?.row.node.downloadable ? () => void run(() => downloadRows(session,[preview.row])) : undefined} />
`);
  return projectFolderControls(code.replace(/^  (shared|bin):.*\n/gm,''));
}

function adaptColumns(code) {
  code=code.replace('import { Button } from "@/components/ui/button"','import { Button } from "@/components/ui/button"\nimport { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuSeparator, ContextMenuTrigger } from "@/components/ui/context-menu"');
  code=code.replace('function DriveActionsCell(','export function DriveActionsCell(');
  code=replaceBetween(code,'  {\n    id: "share"','  {\n    id: "rename"',`  { id: "open", label: "Vista previa", icon: <IconPlaceholder lucide="EyeIcon" aria-hidden="true" /> },
  { id: "origin", label: "Abrir origen", icon: <IconPlaceholder lucide="ExternalLinkIcon" aria-hidden="true" /> },
  { id: "annotate", label: "Ver y anotar", icon: <IconPlaceholder lucide="PencilIcon" aria-hidden="true" /> },
  { id: "toPlans", label: "Mover a Planos", icon: <IconPlaceholder lucide="MapIcon" aria-hidden="true" /> },
`);
  code=replaceBetween(code,'  {\n    id: "history"','  {\n    id: "download"');
  code=code.replace('ROW_ACTIONS.map((action) => (',`ROW_ACTIONS.filter(action => {
          if (action.id === "open") return row.node.kind !== "folder"
          if (action.id === "origin") return row.node.origin
          if (action.id === "download") return row.node.downloadable || row.node.kind === "folder"
          if (action.id === "annotate" || action.id === "toPlans") return row.node.planTools
          if (action.id === "star" && row.node.kind === "folder") return false
          return row.node.mutable
        }).map((action) => (`);
  const menuStart=code.indexOf('        {ROW_ACTIONS.filter(');
  const menuEnd=code.indexOf('\n      </DropdownMenuContent>',menuStart);
  if(menuStart<0||menuEnd<0)throw Error('No se encuentra el menú original de archivos.');
  const entries=code.slice(menuStart,menuEnd).replaceAll('DropdownMenuItem','MenuItem').replaceAll('DropdownMenuSeparator','MenuSeparator');
  const shared=`function DriveMenuItems({row,onAction,context=false}: {row: DriveRow; onAction:(action:string,row:DriveRow)=>void; context?:boolean}) {
  const MenuItem=context?ContextMenuItem:DropdownMenuItem
  const MenuSeparator=context?ContextMenuSeparator:DropdownMenuSeparator
  return <>
${entries}
  </>
}
export function DriveRowContext({row,onAction,children}: {row:DriveRow;onAction:(action:string,row:DriveRow)=>void;children:ReactNode}) {
  return <ContextMenu>
    <ContextMenuTrigger className="min-w-0">{children}</ContextMenuTrigger>
    <ContextMenuContent className="w-48"><DriveMenuItems row={row} onAction={onAction} context/></ContextMenuContent>
  </ContextMenu>
}

`;
  code=(code.slice(0,menuStart)+'        <DriveMenuItems row={row} onAction={onAction}/>'+code.slice(menuEnd))
    .replace('export function DriveActionsCell(',shared+'export function DriveActionsCell(')
    .replace('        <DriveNameCell\n','        <DriveRowContext row={row.original} onAction={onAction}>\n        <DriveNameCell\n')
    .replace('          upload={uploads?.[row.original.node.id]}\n        />','          upload={uploads?.[row.original.node.id]}\n        />\n        </DriveRowContext>');
  code=code.replace('      <Button\n        type="button"\n        variant="ghost"\n        size="icon-sm"\n        aria-pressed={node.starred}','      {node.mutable && !isFolder && <Button\n        type="button"\n        variant="ghost"\n        size="icon-sm"\n        aria-pressed={node.starred}')
    .replace('      </Button>\n    </div>\n  )\n}\n\nfunction DriveOwnerCell','      </Button>}\n      {node.clientVisible !== undefined && <Badge variant="outline" className="max-sm:hidden">{node.clientVisible ? "Visible al cliente" : "Oculto al cliente"}</Badge>}\n    </div>\n  )\n}\n\nfunction DriveOwnerCell');
  return code;
}

export function adapt(name, source) {
  let code=source;
  if(name==='data.tsx')code=adaptData(code);
  if(name==='drive-explorer.tsx')code=adaptExplorer(code);
  if(name==='columns.tsx')code=adaptColumns(code);
  if(name==='folder-tree.tsx'){
    code=code.replace('usedBytes,\n  planBytes,','usedBytes,\n  fileCount,\n  writable,')
      .replace('<ScrollArea className="min-h-0 flex-1">','<ScrollArea data-project-drive-folders className="min-h-0 flex-1 overflow-hidden">')
      .replace('<div className="flex shrink-0 flex-col gap-2 p-3">','<div data-project-drive-storage className="flex shrink-0 flex-col gap-2 p-3">')
      .replace('planBytes: number','fileCount: number\n  writable: boolean')
      .replace('onGetStorage: () => void','onGetStorage?: () => void')
      .replace('"recent" | "starred" | "shared" | "bin"','"recent" | "starred"')
      .replace(/^  \{ id: "(shared|bin)".*\n/gm,'')
      .replace(/^  \{ id: "history".*\n/gm,'')
      .replace('  "new" | "rename" | "delete" | "move" | "history" | "download"','  "new" | "rename" | "delete" | "move" | "download"');
    code=replaceBetween(code,'  const usedPercent','  return (');
    code=replaceBetween(code,'{(item.getId() === DRIVE_ROOT_ID','                  ).map((action)',`{(item.getId() === DRIVE_ROOT_ID
                    ? FOLDER_ACTIONS.filter(action => writable && action.id === "new")
                    : FOLDER_ACTIONS.filter(action => action.id === "download" || writable && !item.getId().startsWith("category:"))
`);
    code=replaceBetween(code,'        <div className="flex items-center justify-between gap-2">','      </div>\n    </div>',`        <div className="flex items-center justify-between gap-2">
          <span className="text-foreground text-xs font-medium">{fileCount} archivos del proyecto</span>
        </div>
        <p className="text-muted-foreground text-xs tabular-nums">{formatBytes(usedBytes)} en archivos con tamaño registrado</p>
        {onGetStorage && <Button type="button" variant="outline" size="sm" className="mt-1 w-full" onClick={onGetStorage}>Documentos de Oficina</Button>}
`);
  }
  if(name==='file-card-grid.tsx'){
    code=code.replace('import { type DriveProperty }','import { DriveActionsCell, DriveRowContext } from "./columns"\nimport { type DriveProperty }');
    code=code.replaceAll('  onToggleStar,\n','  onToggleStar,\n  onAction,\n').replaceAll('  onToggleStar: (row: DriveRow) => void','  onToggleStar: (row: DriveRow) => void\n  onAction: (action: string, row: DriveRow) => void').replace('          onToggleStar={onToggleStar}','          onToggleStar={onToggleStar}\n          onAction={onAction}');
    code=code.replace('        <IconTile variant="elevated"','        <span className="absolute end-2 top-2"><DriveActionsCell row={row} onAction={onAction} /></span>\n        <IconTile variant="elevated"');
    code=code.replace('          <button\n            type="button"','          <DriveRowContext row={row} onAction={onAction}>\n          <button\n            type="button"').replace('          </button>\n          {/* Rides','          </button>\n          </DriveRowContext>\n          {/* Rides');
    code=code.replace('          <Button\n            type="button"\n            variant="ghost"','          {node.mutable && !isFolder && <Button\n            type="button"\n            variant="ghost"');
    code=code.replace(/(onClick=\{\(\) => onToggleStar\(row\)\}[\s\S]*?<\/Button>)/,'$1}');
  }
  if(name==='selection-bar.tsx'){
    code=code.replace('  onShare,\n  onRemove,','  disabled,').replace('  onShare: () => void\n  onRemove: () => void','  disabled?: boolean');
    code=replaceBetween(code,'        <Button type="button" size="sm" variant="outline" onClick={onShare}>','        <Button type="button" size="sm" variant="ghost"');
    code=code.replace('variant="outline" onClick={onDownload}','variant="outline" disabled={disabled} onClick={onDownload}');
  }
  if(name==='empty-state.tsx')code=code.replace('onUpload: () => void','onUpload?: () => void')
    .replace('          ) : (\n            <Button type="button" onClick={onUpload}>','          ) : onUpload ? (\n            <Button type="button" onClick={onUpload}>')
    .replace('          )}\n        </EmptyContent>','          ) : null}\n        </EmptyContent>');
  if(name==='upload-panel.tsx')code=code
    .replace('className="bg-popover text-popover-foreground absolute end-4 bottom-4','data-project-drive-uploads className="bg-popover text-popover-foreground absolute end-4 bottom-4')
    .replace('{entry.status === "done" ? null : (','{(entry.status === "done" || entry.status === "uploading") ? null : (')
    .replace('entry.status === "uploading"\n                ? `Cancel upload of ${entry.name}`\n                : `Dismiss ${entry.name}`','`Cerrar ${entry.name}`')
    .replace('`${Math.round(entry.progress)}% of ${formatBytes(entry.sizeBytes)}`','`Subiendo · ${formatBytes(entry.sizeBytes)}`');
  return translate(code);
}

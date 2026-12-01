import { lazy, Suspense, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { ArchiveIcon, FilePlus2Icon, FolderPlusIcon, SearchIcon, UploadIcon } from 'lucide-react';
import { Button } from '../vendor/reui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../vendor/reui/dialog';
import { Frame, FrameDescription, FrameHeader, FramePanel, FrameTitle } from '../vendor/reui/frame';
import { Input } from '../vendor/reui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../vendor/reui/tabs';
import { FileCardGrid } from './files/file-card-grid';
import { FolderBand } from './files/folder-band';
import { Choice } from './selection';
import { documentStore } from './store';
import { createDocument, snapshot, type Context, type Folder, type OfficeDocument } from './types';
import { fieldValues, legalNotice, mergeFields, templateContent, templates, type Template } from './templates';

const OfficeEditor = lazy(async () => ({ default: (await import('./editor/office-editor')).OfficeEditor }));
const date = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium' });
const normalized = (name: string) => name.toLocaleLowerCase('es-ES').normalize('NFD').replace(/\p{Diacritic}/gu, '');

type NewDocument = { form: OfficeDocument; createdFromContent: boolean };
type FormDialog = { kind: 'folder' } | { kind: 'move' | 'rename'; record: OfficeDocument } |
  { kind: 'new'; template?: Template; custom?: OfficeDocument; asTemplate?: boolean };

export function DocumentLibrary({ context, container }: { context: Context; container: HTMLElement }) {
  const repository = useMemo(() => documentStore(context.owner, context.valid), [context.owner]);
  const [documents, setDocuments] = useState<OfficeDocument[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState('documents');
  const [folder, setFolder] = useState('');
  const [archived, setArchived] = useState(false);
  const [editing, setEditing] = useState<NewDocument | null>(null);
  const [dialog, setDialog] = useState<FormDialog | null>(null);
  const [name, setName] = useState('');
  const [projectId, setProjectId] = useState('');
  const [contactId, setContactId] = useState('');
  const [folderId, setFolderId] = useState('');
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let current = true;
    repository.list().then(data => {
      if (!current) return;
      setDocuments(data.documents);
      setFolders(data.folders);
    }).catch(err => { if (current) setError(err.message); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [repository]);

  function visible(record: OfficeDocument) {
    return !record.projectId || context.projects.some(item => item.id === record.projectId);
  }
  function open(form: OfficeDocument, createdFromContent = false) {
    if (context.valid() && visible(form)) setEditing({ form, createdFromContent });
  }
  function onSave(item: OfficeDocument) {
    setDocuments(current => [item, ...current.filter(row => row.id !== item.id)]);
  }
  async function perform(action: () => Promise<void>) {
    if (busy) return;
    setError('');
    setBusy(true);
    try { await action(); }
    catch (err) { if (context.valid()) setError(err instanceof Error ? err.message : 'La operación no se pudo completar.'); }
    finally { setBusy(false); }
  }
  function start(next: FormDialog) {
    setError('');
    setName('record' in next ? next.record.name : next.kind === 'new' ? next.template?.name || next.custom?.name || '' : '');
    setFolderId('record' in next ? next.record.folderId : folder);
    setProjectId(context.projectId ?? '');
    setContactId('');
    setDialog(next);
  }
  async function submit() {
    if (!dialog || !context.valid()) return;
    if (dialog.kind === 'new') {
      const project = context.projects.find(item => item.id === projectId);
      const contact = context.contacts.find(item => item.id === contactId);
      const source = dialog.template && templateContent(dialog.template) || dialog.custom?.content;
      const content = source && (dialog.asTemplate ? source : mergeFields(source, fieldValues(context, contact, project)));
      open(createDocument({
        name: name.trim() || 'Documento sin título',
        folderId: dialog.asTemplate ? '' : folderId,
        projectId: dialog.asTemplate ? '' : project?.id || '',
        template: !!dialog.asTemplate,
        legal: !!(dialog.template?.legal || dialog.custom?.legal),
        ...(content ? { content } : {}),
        ...(dialog.custom ? { layout: dialog.custom.layout } : {}),
      }), !!source && dialog.template?.id !== 'blanco');
    } else if (dialog.kind === 'folder') {
      const label = name.trim();
      if (!label || folders.some(item => normalized(item.name) === normalized(label))) throw Error('Escribe un nombre de carpeta nuevo.');
      const next = { id: crypto.randomUUID(), name: label };
      await repository.createFolder(next);
      setFolders(current => [...current, next].sort((a, b) => a.name.localeCompare(b.name, 'es')));
      setFolder(next.id);
    } else {
      const next = await repository.save(dialog.kind === 'rename'
        ? { ...dialog.record, name: name.trim() || 'Documento sin título' }
        : { ...dialog.record, folderId }, true);
      onSave(next);
    }
    setDialog(null);
  }
  function importFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    perform(async () => {
      const { importWord } = await import('./word-import');
      const result = await importWord(file);
      open(createDocument({ name: file.name.replace(/\.docx$/i, '').slice(0, 180), content: result.content,
        folderId: folder, projectId: context.projectId || '', original: { name: file.name, file, warnings: result.warnings } }), true);
    });
  }

  if (editing) return (
    <Suspense fallback={<p role="status" className="p-4 text-sm">Cargando editor…</p>}>
      <OfficeEditor key={editing.form.id} initial={editing.form} context={context} container={container}
        newFromTemplate={editing.createdFromContent}
        onClose={() => setEditing(null)} onSave={onSave} />
    </Suspense>
  );

  const project = context.projects.find(item => item.id === context.projectId);
  const inProject = (id: string) => !project || project.id === id;
  const matches = (value: string) => normalized(value).includes(normalized(query.trim()));
  const activeDocs = documents.filter(item => visible(item) && !item.template && item.archived === archived && inProject(item.projectId));
  const counts = new Map<string, number>();
  for (const item of activeDocs) counts.set(item.folderId, (counts.get(item.folderId) ?? 0) + 1);
  const rows = activeDocs.filter(item => (!folder || folder === item.folderId) && matches(item.name)).map(item => ({
    id: item.id, name: item.name, kind: item.original ? 'DOCX' : 'Documento',
    note: item.legal ? legalNotice : context.projects.find(p => p.id === item.projectId)?.name,
    date: date.format(item.updated), open: () => open(item),
    actions: [
      { label: 'Renombrar', run: () => start({ kind: 'rename', record: item }) },
      { label: 'Mover a carpeta', run: () => start({ kind: 'move', record: item }) },
      { label: 'Duplicar', run: () => perform(async () => {
        const copy = await repository.save(createDocument({ ...snapshot(item), name: item.name + ' · copia', original: item.original }), true);
        onSave(copy);
      }) },
      { label: item.archived ? 'Restaurar del archivo' : 'Archivar', run: () => perform(async () => {
        onSave(await repository.save({ ...item, archived: !item.archived }, true));
      }) },
    ],
  }));
  const old = !archived && !folder ? context.documents.filter(item => !item.template && inProject(item.projectId) && matches(item.name)) : [];
  const attached = !archived && !folder ? context.attachments.filter(item => inProject(item.projectId) && matches(item.name)) : [];
  const folderName = folders.find(item => item.id === folder)?.name;
  const templateRows = [
    ...templates.filter(item => matches(item.name)).map(item => ({
      id: item.id, name: item.name, kind: 'Plantilla inicial',
      note: item.legal ? legalNotice : undefined, open: () => start({ kind: 'new', template: item }),
    })),
    ...documents.filter(item => item.template && visible(item) && matches(item.name)).map(item => ({
      id: item.id, name: item.name, kind: 'Mi plantilla', note: item.legal ? legalNotice : undefined, date: date.format(item.updated),
      open: () => start({ kind: 'new', custom: item }),
      actions: [{ label: 'Editar plantilla', run: () => open(item) }, { label: 'Renombrar', run: () => start({ kind: 'rename', record: item }) }],
    })),
    ...context.documents.filter(item => item.template && matches(item.name)).map(item => ({
      id: item.id, name: item.name, kind: 'Plantilla del generador', open: item.open,
    })),
  ];
  return (
    <Frame dense spacing="default" className="w-full min-w-0">
      <FrameHeader className="flex-row flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <FrameTitle>Documentos</FrameTitle>
          <FrameDescription>Los borradores del editor se guardan en este navegador.</FrameDescription>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={busy || loading} onClick={() => fileInput.current?.click()}><UploadIcon /> Importar DOCX</Button>
          <input ref={fileInput} type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden onChange={importFile} />
          <Button size="sm" disabled={loading} onClick={() => start({ kind: 'new' })}><FilePlus2Icon /> Nuevo documento</Button>
        </div>
      </FrameHeader>
      <FramePanel className="min-w-0 p-0!">
        <Tabs value={tab} onValueChange={value => { setTab(String(value)); setQuery(''); }}>
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-2 border-b px-4 py-2">
            <TabsList variant="line" aria-label="Secciones de Documentos">
              <TabsTrigger value="documents">Mis documentos</TabsTrigger>
              <TabsTrigger value="templates">Plantillas</TabsTrigger>
            </TabsList>
            <div className="relative min-w-0 max-sm:w-full">
              <SearchIcon className="text-muted-foreground pointer-events-none absolute start-2.5 top-2.5 size-4" aria-hidden="true" />
              <Input type="search" aria-label="Buscar documentos" placeholder="Buscar por nombre…" className="ps-8" value={query} onChange={event => setQuery(event.target.value)} />
            </div>
          </div>
          {error && !dialog && <p role="alert" className="text-destructive px-4 py-2 text-sm">{error}</p>}
          {loading && <p role="status" className="p-4 text-sm">Cargando documentos…</p>}
          <TabsContent value="documents" className="flex min-w-0 flex-col gap-3 py-3">
            <div className="flex flex-wrap items-center gap-2 px-4">
              {project ? <Button variant="outline" size="sm" onClick={context.closeProject}>Proyecto: {project.name} · Quitar filtro</Button>
                : <Choice label="Filtrar por proyecto" value="" options={[{ value: '', label: 'Todos los proyectos' }, ...context.projects.map(item => ({ value: item.id, label: item.name }))]}
                  container={container} onChange={context.selectProject} />}
              <Button variant="outline" size="sm" aria-pressed={archived} onClick={() => { setArchived(value => !value); setFolder(''); }}><ArchiveIcon /> {archived ? 'Ver activos' : 'Archivados'}</Button>
              {!archived && <Button variant="outline" size="sm" disabled={loading} onClick={() => start({ kind: 'folder' })}><FolderPlusIcon /> Nueva carpeta</Button>}
              {folderName && <Button variant="outline" size="sm" onClick={() => setFolder('')}>Carpeta: {folderName} · Ver todos</Button>}
            </div>
            {!folder && !archived && !project && !query && <FolderBand folders={folders} counts={counts} onOpen={setFolder} />}
            <FileCardGrid container={container} rows={[
              ...rows,
              ...old.map(item => ({ id: item.id, name: item.name, kind: 'Generador de documentos', open: item.open })),
              ...attached.map(item => ({ id: item.id, name: item.name, kind: 'Archivo de proyecto', open: item.open, note: context.projects.find(p => p.id === item.projectId)?.name })),
            ]} />
            {!loading && !rows.length && !old.length && !attached.length && <p className="text-muted-foreground p-4 text-sm">
              {query ? 'No hay documentos con ese nombre.' : archived ? 'No hay documentos archivados.' : 'Todavía no hay documentos en esta vista.'}
            </p>}
          </TabsContent>
          <TabsContent value="templates" className="flex flex-col gap-3 py-3">
            <div className="px-4"><Button variant="outline" size="sm" onClick={() => start({ kind: 'new', asTemplate: true })}><FilePlus2Icon /> Crear plantilla</Button></div>
            <FileCardGrid container={container} rows={templateRows} />
            {templateRows.length === 0 && <p className="text-muted-foreground px-4 text-sm">No hay plantillas con ese nombre.</p>}
          </TabsContent>
        </Tabs>
      </FramePanel>
      <Dialog open={!!dialog} onOpenChange={open => { if (!open && !busy) setDialog(null); }}>
        {dialog && <DialogContent container={container} className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-auto">
          <DialogHeader>
            <DialogTitle>{dialog.kind === 'folder' ? 'Nueva carpeta' : dialog.kind === 'rename' ? 'Renombrar' : dialog.kind === 'move' ? 'Mover a carpeta' : dialog.kind === 'new' && dialog.asTemplate ? 'Nueva plantilla' : 'Nuevo documento'}</DialogTitle>
            <DialogDescription>{dialog.kind === 'new'
              ? dialog.template?.legal || dialog.custom?.legal ? legalNotice : 'Puedes asociar el documento a un proyecto.'
              : 'Los cambios se guardan en este navegador.'}</DialogDescription>
          </DialogHeader>
          <form className="flex flex-col gap-3" onSubmit={event => { event.preventDefault(); perform(submit); }}>
            {dialog.kind === 'new' && !dialog.asTemplate && <Choice label="Plantilla" value={dialog.custom?.id || dialog.template?.id || 'blanco'}
              options={[...templates.map(item => ({ value: item.id, label: item.name })), ...documents.filter(item => item.template && visible(item)).map(item => ({ value: item.id, label: item.name }))]}
              onChange={value => {
                const template = templates.find(item => item.id === value);
                const custom = documents.find(item => item.id === value && item.template && visible(item));
                setDialog({ kind: 'new', template, custom });
                setName(template?.id === 'blanco' ? '' : template?.name || custom?.name || '');
              }} container={container} />}
            {dialog.kind !== 'move' && <label className="flex flex-col gap-1 text-sm">Nombre<Input value={name} onChange={event => setName(event.target.value)} maxLength={180} /></label>}
            {(dialog.kind === 'move' || dialog.kind === 'new' && !dialog.asTemplate) && <Choice label="Carpeta" value={folderId}
              options={[{ value: '', label: 'Sin carpeta' }, ...folders.map(item => ({ value: item.id, label: item.name }))]} onChange={setFolderId} container={container} />}
            {dialog.kind === 'new' && !dialog.asTemplate && <>
              <Choice label="Proyecto" value={projectId} options={[{ value: '', label: 'Sin proyecto' }, ...context.projects.map(item => ({ value: item.id, label: item.name }))]} onChange={setProjectId} container={container} />
              <Choice label="Cliente o contacto" value={contactId} options={[{ value: '', label: 'Sin contacto' }, ...context.contacts.map(item => ({ value: item.id, label: item.name }))]} onChange={setContactId} container={container} />
            </>}
            {error && <p role="alert" className="text-destructive text-sm">{error}</p>}
            <DialogFooter><Button type="button" variant="outline" disabled={busy} onClick={() => setDialog(null)}>Cancelar</Button>
              <Button type="submit" disabled={busy}>{dialog.kind === 'new' ? 'Abrir editor' : 'Guardar'}</Button></DialogFooter>
          </form>
        </DialogContent>}
      </Dialog>
    </Frame>
  );
}

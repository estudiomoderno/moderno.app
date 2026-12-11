import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { ArchiveIcon, FilePlus2Icon, FolderOpenIcon, FolderPlusIcon, LayoutGridIcon, ListIcon, SearchIcon, UploadIcon } from 'lucide-react';
import { Button } from '../vendor/reui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../vendor/reui/dialog';
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from '../vendor/reui/empty';
import { IconStack } from '../vendor/reui/icon-stack';
import { Field, FieldError, FieldLabel } from '../vendor/reui/field';
import { Frame, FrameHeader, FramePanel, FrameTitle } from '../vendor/reui/frame';
import { Input } from '../vendor/reui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '../vendor/reui/tabs';
import { FileCardGrid, type LibraryEntry } from './files/file-card-grid';
import { FolderBand } from './files/folder-band';
import { ProjectChoice } from './project-choice';
import { Choice } from './selection';
import { documentStore } from './store';
import { createDocument, snapshot, type Context, type Folder, type OfficeDocument } from './types';
import { fieldValues, legalNotice, mergeFields, templateContent, templates, type Template } from './templates';

const OfficeEditor = lazy(async () => ({ default: (await import('./editor/office-editor')).OfficeEditor }));
const blankTemplateId = 'blanco';
const date = new Intl.DateTimeFormat('es-ES', { dateStyle: 'medium' });
const normalized = (name: string) => name.toLocaleLowerCase('es-ES').normalize('NFD').replace(/\p{Diacritic}/gu, '');

type NewDocument = { form: OfficeDocument; createdFromContent: boolean };
type FormDialog = { kind: 'folder' } | { kind: 'move' | 'rename'; record: OfficeDocument } |
  { kind: 'new'; templateId?: string; asTemplate?: boolean };

export function DocumentLibrary({ context, container }: { context: Context; container: HTMLElement }) {
  const repository = useMemo(() => documentStore(context.owner, context.valid), [context.owner]);
  const [documents, setDocuments] = useState<OfficeDocument[]>([]);
  const [folders, setFolders] = useState<Folder[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState('documents');
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [kind, setKind] = useState('');
  const [order, setOrder] = useState('recent');
  const [folder, setFolder] = useState('');
  const [archived, setArchived] = useState(false);
  const [editing, setEditing] = useState<NewDocument | null>(null);
  const [dialog, setDialog] = useState<FormDialog | null>(null);
  const [name, setName] = useState('');
  const [nameEdited, setNameEdited] = useState(false);
  const [nameError, setNameError] = useState(false);
  const [dialogElement, setDialogElement] = useState<HTMLDivElement | null>(null);
  const [projectId, setProjectId] = useState('');
  const [contactId, setContactId] = useState('');
  const [folderId, setFolderId] = useState('');
  const [busy, setBusy] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);
  const nameInput = useRef<HTMLInputElement>(null);
  const formId = useId();
  const legacyTemplates = context.documents.filter(item => item.template).map(item => ({
    open: item.open,
    model: {
      id: item.id, name: item.name, kind: item.kind,
      legal: /contrato|encargo|acuerdo|autorizaci[oó]n/i.test(item.kind + ' ' + item.name),
      description: 'Plantilla reutilizable del generador de documentos.', sections: item.sections,
    } satisfies Template,
  }));
  const models = [...templates, ...legacyTemplates.map(item => item.model)];
  const personalTemplates = documents.filter(item => item.template && visible(item) && !item.archived);
  const templateOptions = [...models, ...personalTemplates].map(item => ({ value: item.id, label: item.name }));
  const selectedTemplateId = dialog?.kind === 'new' && !dialog.asTemplate ? dialog.templateId ?? blankTemplateId : undefined;
  const model = models.find(item => item.id === selectedTemplateId);
  const custom = personalTemplates.find(item => item.id === selectedTemplateId);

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

  useEffect(() => { setQuery(''); }, [context.projectId, folder, archived, editing?.form.id]);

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
    setName('record' in next ? next.record.name : next.kind === 'new' ? suggestedName(next.templateId) : '');
    setNameEdited(false);
    setNameError(false);
    setFolderId('record' in next ? next.record.folderId : folder);
    setProjectId(context.activeProjects.find(item => item.id === context.projectId)?.id ?? '');
    setContactId('');
    setDialog(next);
  }
  function suggestedName(templateId?: string) {
    if (!templateId || templateId === blankTemplateId) return '';
    return templateOptions.find(option => option.value === templateId)?.label ?? '';
  }
  async function submit() {
    if (!dialog || !context.valid()) return;
    if (dialog.kind === 'new') {
      if (!name.trim()) {
        setNameError(true);
        nameInput.current?.focus();
        return;
      }
      if (selectedTemplateId && !model && !custom) throw Error('Esta plantilla ya no está disponible. Elige otra opción.');
      const project = context.activeProjects.find(item => item.id === projectId);
      if (projectId && !project) throw Error('Elige un proyecto activo o selecciona «Sin proyecto».');
      const contact = context.contacts.find(item => item.id === contactId);
      const source = model && model.id !== blankTemplateId ? templateContent(model) : custom?.content;
      const content = source && (dialog.asTemplate ? source : mergeFields(source, fieldValues(context, contact, project)));
      open(createDocument({
        name,
        folderId: dialog.asTemplate ? '' : folderId,
        projectId: dialog.asTemplate ? '' : project?.id || '',
        template: !!dialog.asTemplate,
        legal: !!(model?.legal || custom?.legal),
        ...(selectedTemplateId !== undefined ? { sourceTemplateId: selectedTemplateId } : {}),
        ...(content ? { content } : {}),
        ...(custom ? { layout: custom.layout } : {}),
      }), !!source);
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
  const filtered = !!(query.trim() || kind);
  const activeDocs = documents.filter(item => visible(item) && !item.template && item.archived === archived && inProject(item.projectId));
  const counts = new Map<string, number>();
  for (const item of activeDocs) counts.set(item.folderId, (counts.get(item.folderId) ?? 0) + 1);
  function pdfAction(item: OfficeDocument, action: 'download' | 'share') {
    setError('');
    if (!context.preview({ source: item, title: item.name, action, valid: () => context.valid() && visible(item),
      generate: async () => (await import('./pdf')).makePdf(item) })) setError('No se pudo abrir el visualizador PDF.');
  }
  const rows: LibraryEntry[] = activeDocs.filter(item => !folder || folder === item.folderId).map(item => {
    const linked = context.projects.find(project => project.id === item.projectId);
    const heading = item.content.content?.[0];
    const sourceModel = models.find(template => template.id === item.sourceTemplateId) ||
      templates.find(template => heading?.type === 'heading' && template.name === heading.content?.[0]?.text);
    return {
      id: item.id, name: item.name, kind: sourceModel?.kind || (item.legal ? 'Documento jurídico' : item.original ? 'Documento DOCX' : 'Documento'),
      client: linked?.client, project: linked?.name, status: 'Borrador', note: item.legal ? legalNotice : undefined,
      date: date.format(item.updated), updated: item.updated, open: () => open(item),
      actions: [
        { label: 'Abrir y editar', run: () => open(item) },
        { label: 'Renombrar', run: () => start({ kind: 'rename', record: item }) },
        { label: 'Mover a carpeta', run: () => start({ kind: 'move', record: item }) },
        { label: 'Duplicar', run: () => perform(async () => {
          const copy = await repository.save(createDocument({ ...snapshot(item), name: item.name + ' · copia', original: item.original }), true);
          onSave(copy);
        }) },
        { label: 'Descargar PDF', run: () => pdfAction(item, 'download') },
        { label: 'Compartir PDF', run: () => pdfAction(item, 'share') },
        { label: item.archived ? 'Restaurar del archivo' : 'Archivar', run: () => perform(async () => {
          onSave(await repository.save({ ...item, archived: !item.archived }, true));
        }) },
      ],
    };
  });
  if (!archived && !folder) for (const item of context.documents) {
    if (item.template || !inProject(item.projectId)) continue;
    const linked = context.projects.find(project => project.id === item.projectId);
    const [day, month, year] = item.date.split('/').map(Number);
    rows.push({ id: item.id, name: item.name, kind: item.kind, status: item.status,
      client: item.client, project: linked?.name, date: item.date, updated: day && month && year ? new Date(year, month - 1, day).getTime() : undefined,
      open: item.open, actions: [{ label: 'Abrir y editar', run: item.open }] });
  }
  const folderName = folders.find(item => item.id === folder)?.name;
  const templateRows: LibraryEntry[] = [
    ...templates.map(item => ({
      id: item.id, name: item.name, kind: item.kind, description: item.description, template: true,
      note: item.legal ? legalNotice : 'Modelo de partida', open: () => start({ kind: 'new', templateId: item.id }),
    })),
    ...personalTemplates.map(item => ({
      id: item.id, name: item.name, kind: 'Mi plantilla', description: 'Plantilla reutilizable del estudio.', template: true,
      note: item.legal ? legalNotice : undefined, date: date.format(item.updated), updated: item.updated,
      open: () => start({ kind: 'new', templateId: item.id }),
      actions: [{ label: 'Editar plantilla', run: () => open(item) }, { label: 'Renombrar', run: () => start({ kind: 'rename', record: item }) }],
    })),
    ...legacyTemplates.map(({ model, open }) => ({
      id: model.id, name: model.name, kind: model.kind, description: model.description, template: true,
      note: model.legal ? legalNotice : undefined,
      open: () => start({ kind: 'new', templateId: model.id }),
      actions: [{ label: 'Abrir en el generador', run: open }],
    })),
  ];
  const isTemplates = tab === 'templates';
  const entries = isTemplates ? templateRows : rows;
  const types = [...new Set(entries.map(row => row.kind))].sort((a, b) => a.localeCompare(b, 'es'));
  const search = normalized(query.trim());
  const results = entries.filter(row => (!kind || row.kind === kind) &&
    normalized([row.name, row.kind, row.client, row.project, row.description].filter(Boolean).join(' ')).includes(search));
  if (order === 'name') results.sort((a, b) => a.name.localeCompare(b.name, 'es'));
  else results.sort((a, b) => (b.updated ?? 0) - (a.updated ?? 0));
  const clearFilters = () => { setKind(''); setQuery(''); };
  const newDocument = () => start({ kind: 'new' });
  return (
    <Frame dense spacing="default" className="office-library w-full min-w-0">
      <FrameHeader className="flex-row flex-wrap items-center justify-between gap-3">
        <FrameTitle>Documentos</FrameTitle>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" disabled={busy || loading} onClick={() => fileInput.current?.click()}><UploadIcon /> Importar DOCX</Button>
          <input ref={fileInput} type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden onChange={importFile} />
          <Button size="sm" disabled={loading} onClick={newDocument}><FilePlus2Icon /> Nuevo documento</Button>
        </div>
      </FrameHeader>
      <FramePanel className="min-w-0 p-0!">
        <Tabs value={tab} onValueChange={value => { setTab(String(value)); clearFilters(); }} className="w-full min-w-0 flex-col">
          <div className="border-b px-4 py-1">
            <TabsList variant="line" aria-label="Secciones de Documentos">
              <TabsTrigger value="documents">Mis documentos</TabsTrigger>
              <TabsTrigger value="templates">Plantillas</TabsTrigger>
            </TabsList>
          </div>
          {error && !dialog && <p role="alert" className="text-destructive px-4 py-2 text-sm">{error}</p>}
          {loading && <p role="status" className="p-4 text-sm">Cargando documentos…</p>}
          <TabsContent value={tab} className="flex w-full min-w-0 flex-col gap-3 px-4 py-3">
            <div className="flex min-w-0 flex-wrap items-center gap-2" role="group" aria-label="Filtros y vista">
              <div className="office-library-search relative">
                <SearchIcon className="text-muted-foreground pointer-events-none absolute start-2.5 top-1/2 size-4 -translate-y-1/2" aria-hidden="true" />
                <Input type="search" aria-label={isTemplates ? 'Buscar plantillas' : 'Buscar documentos'}
                  placeholder={isTemplates ? 'Buscar plantillas…' : 'Nombre, cliente o proyecto…'} className="h-8 ps-8"
                  value={query} onChange={event => setQuery(event.target.value)} />
              </div>
              <Choice label="Tipo de documento" value={kind} options={[{ value: '', label: 'Todos los tipos' }, ...types.map(label => ({ value: label, label }))]}
                container={container} onChange={setKind} />
              {!isTemplates && !project && context.projects.length > 0 && <Choice label="Filtrar por proyecto" value=""
                options={[{ value: '', label: 'Todos los proyectos' }, ...context.projects.map(item => ({ value: item.id, label: item.name }))]}
                container={container} onChange={value => { context.selectProject(value); setKind(''); }} />}
              <Choice label="Ordenar por" value={order} options={[{ value: 'recent', label: 'Más recientes' }, { value: 'name', label: 'Nombre A–Z' }]}
                container={container} onChange={setOrder} />
              <div role="group" aria-label="Vista de la biblioteca" className="ms-auto flex shrink-0 gap-1">
                <Button aria-label="Vista cuadrícula" aria-pressed={view === 'grid'} size="icon-sm" variant={view === 'grid' ? 'secondary' : 'ghost'} onClick={() => setView('grid')}><LayoutGridIcon /></Button>
                <Button aria-label="Vista lista" aria-pressed={view === 'list'} size="icon-sm" variant={view === 'list' ? 'secondary' : 'ghost'} onClick={() => setView('list')}><ListIcon /></Button>
              </div>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {isTemplates ? <Button variant="outline" size="sm" onClick={() => start({ kind: 'new', asTemplate: true })}><FilePlus2Icon /> Crear plantilla</Button> : <>
                {project && <Button variant="outline" size="sm" className="h-auto max-w-full whitespace-normal wrap-anywhere" onClick={() => { context.closeProject(); setKind(''); }}>Proyecto: {project.name} · Quitar filtro</Button>}
                <Button variant="outline" size="sm" aria-pressed={archived} onClick={() => { setArchived(value => !value); setFolder(''); setKind(''); }}><ArchiveIcon /> {archived ? 'Ver activos' : 'Archivados'}</Button>
                {!archived && <Button variant="outline" size="sm" disabled={loading} onClick={() => start({ kind: 'folder' })}><FolderPlusIcon /> Nueva carpeta</Button>}
                {folderName && <Button variant="outline" size="sm" className="h-auto max-w-full whitespace-normal wrap-anywhere" onClick={() => { setFolder(''); setKind(''); }}>Carpeta: {folderName} · Ver todos</Button>}
              </>}
              {filtered && <Button variant="ghost" size="sm" onClick={clearFilters}>Limpiar filtros</Button>}
            </div>
            {!isTemplates && !folder && !archived && !project && !filtered &&
              <FolderBand folders={folders} counts={counts} onOpen={setFolder} />}
            {results.length > 0 && <FileCardGrid container={container} rows={results} view={view} />}
            {!loading && !results.length && <Empty className="min-w-0 gap-6 py-10">
              <EmptyHeader className="gap-3">
                <EmptyMedia className="mb-0"><IconStack aria-hidden="true">{filtered ? <SearchIcon size={16} /> : <FolderOpenIcon size={16} />}</IconStack></EmptyMedia>
                <EmptyTitle>{filtered ? 'Sin coincidencias' : archived && !isTemplates ? 'Sin documentos archivados' : 'Todavía no hay documentos'}</EmptyTitle>
                <EmptyDescription className="max-w-80">{filtered ? 'Prueba otra búsqueda o cambia el filtro de tipo.' : archived && !isTemplates
                  ? 'Aquí aparecerán los documentos que archives.' : 'Crea o importa contratos, actas y otros documentos del estudio.'}</EmptyDescription>
              </EmptyHeader>
              {filtered ? <Button type="button" variant="outline" onClick={clearFilters}>Limpiar filtros</Button> : !archived &&
                <Button type="button" onClick={newDocument}><FilePlus2Icon /> Crear mi primer documento</Button>}
            </Empty>}
          </TabsContent>
        </Tabs>
      </FramePanel>
      <Dialog open={!!dialog} onOpenChange={open => { if (!open && !busy) setDialog(null); }}>
        {dialog && <DialogContent ref={setDialogElement} container={container} className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-auto">
          <DialogHeader>
            <DialogTitle>{dialog.kind === 'folder' ? 'Nueva carpeta' : dialog.kind === 'rename' ? 'Renombrar' : dialog.kind === 'move' ? 'Mover a carpeta' : dialog.kind === 'new' && dialog.asTemplate ? 'Nueva plantilla' : 'Nuevo documento'}</DialogTitle>
            <DialogDescription>{dialog.kind === 'new'
              ? model?.legal || custom?.legal ? legalNotice : 'Puedes asociar el documento a un proyecto.'
              : 'Los cambios se guardan en este navegador.'}</DialogDescription>
          </DialogHeader>
          <form noValidate className="flex min-w-0 flex-col gap-3" onSubmit={event => { event.preventDefault(); perform(submit); }}>
            {selectedTemplateId !== undefined && <Field>
              <FieldLabel htmlFor={formId + '-type'}>Tipo de documento</FieldLabel>
              <Choice id={formId + '-type'} label="Tipo de documento" value={selectedTemplateId} options={templateOptions}
                onChange={templateId => {
                  setDialog({ kind: 'new', templateId });
                  if (!nameEdited || !name.trim()) setName(suggestedName(templateId));
                  setNameError(false);
                }} container={container} />
            </Field>}
            {dialog.kind !== 'move' && <Field data-invalid={nameError || undefined}>
              <FieldLabel htmlFor={formId + '-name'}>Nombre</FieldLabel>
              <Input ref={nameInput} id={formId + '-name'} value={name} onChange={event => {
                setName(event.target.value);
                setNameEdited(true);
                setNameError(false);
              }} maxLength={180} required={dialog.kind === 'new'} aria-invalid={nameError || undefined}
                aria-describedby={nameError ? formId + '-name-error' : undefined} />
              {nameError && <FieldError id={formId + '-name-error'}>Escribe el nombre del documento.</FieldError>}
            </Field>}
            {(dialog.kind === 'move' || dialog.kind === 'new' && !dialog.asTemplate) && <Field>
              <FieldLabel htmlFor={formId + '-folder'}>Carpeta</FieldLabel>
              <Choice id={formId + '-folder'} label="Carpeta" value={folderId}
                options={[{ value: '', label: 'Sin carpeta' }, ...folders.map(item => ({ value: item.id, label: item.name }))]}
                onChange={setFolderId} container={container} />
            </Field>}
            {selectedTemplateId !== undefined && <>
              <ProjectChoice projects={context.activeProjects} value={projectId} onChange={setProjectId}
                container={dialogElement ?? container} />
              <Field>
                <FieldLabel htmlFor={formId + '-contact'}>Cliente o contacto</FieldLabel>
                <Choice id={formId + '-contact'} label="Cliente o contacto" value={contactId}
                  options={[{ value: '', label: 'Sin contacto' }, ...context.contacts.map(item => ({ value: item.id, label: item.name }))]}
                  onChange={setContactId} container={container} />
              </Field>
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

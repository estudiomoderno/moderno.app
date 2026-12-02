import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useEditor, type Editor, type JSONContent } from '@tiptap/react';
import {
  ArrowDownToLineIcon, ArrowLeftIcon, EyeIcon, FileTextIcon, ImageIcon, ListTreeIcon, PrinterIcon,
  PencilLineIcon,
  SaveIcon, Settings2Icon, Share2Icon, TableIcon,
} from 'lucide-react';
import { Badge } from '../../vendor/reui/badge';
import { Button } from '../../vendor/reui/button';
import { Checkbox } from '../../vendor/reui/checkbox';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '../../vendor/reui/dialog';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '../../vendor/reui/dropdown-menu';
import { Frame, FrameDescription, FrameFooter, FrameHeader, FramePanel } from '../../vendor/reui/frame';
import { Input } from '../../vendor/reui/input';
import { TooltipProvider } from '../../vendor/reui/tooltip';
import { Choice } from '../selection';
import { DocumentConflict } from '../store';
import { repositoryFor } from '../repository';
import { createDocument, snapshot, type Context, type Layout, type OfficeDocument, type Version } from '../types';
import { fieldValues, legalNotice, templates } from '../templates';
import { FormattingToolbar } from './formatting-toolbar';
import { extensions, fontChoices, readImage } from './extensions';
import { EditorPortals } from './portals';
import { PageLayout } from './page-layout';
import { Review } from './review';
import { RICH_TEXT_CHANGES_PROSE, RICH_TEXT_MARKUP_VIEW, useRichTextChangesPosition } from './rich-text-changes';
import { RichTextContent } from './rich-text-content';
import { RichTextLinkBubble } from './rich-text-link';
import { RichTextOutlineList, scrollToRichTextHeading, useRichTextOutline } from './rich-text-outline';
import { RICH_TEXT_TABLE_PROSE, RichTextTableBubble } from './rich-text-table';
import { useRichTextSelector } from './rich-text-state';

const delay = 1600;
const sizes = [8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 32, 36, 48, 60, 72];
const align = (value: string) => ({ value, label: value });
const pages = { portrait: 'Vertical', landscape: 'Horizontal' };
const sheetMarginLabels = ['Izquierdo', 'Superior', 'Derecho', 'Inferior'];
const marks = (editor: Editor | null, attribute: string, value: string) => {
  if (editor) editor.chain().focus().setMark('textStyle', { [attribute]: value }).run();
};

function paragraph(editor: Editor | null, attributes: Record<string, number>) {
  if (!editor) return;
  const { from, to } = editor.state.selection;
  const changed: { pos: number; attrs: Record<string, unknown> }[] = [];
  editor.state.doc.nodesBetween(from, to, (node, pos) => {
    if (['paragraph', 'heading'].includes(node.type.name)) changed.push({ pos, attrs: { ...node.attrs, ...attributes } });
  });
  const tr = editor.state.tr;
  for (const { pos, attrs } of changed) tr.setNodeMarkup(pos, undefined, attrs);
  if (tr.docChanged) editor.view.dispatch(tr);
  editor.commands.focus();
}

function signature(record: OfficeDocument) { return JSON.stringify(snapshot(record)); }

export function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function filename(name: string) { return name.replace(/[\\/:*?"<>|]+/g, '-').trim() || 'Documento'; }

type Props = {
  initial: OfficeDocument;
  context: Context;
  container: HTMLElement;
  newFromTemplate: boolean;
  recoveryKey?: string;
  onClose: () => void;
  onSave: (item: OfficeDocument) => void;
};

export function OfficeEditor({ initial, context, container, newFromTemplate, recoveryKey, onClose, onSave }: Props) {
  const repository = useMemo(() => repositoryFor(context), [context.owner, context.cloud?.study]);
  const savedLabel = context.cloud ? 'Guardado en la nube' : 'Guardado en este navegador';
  const [record, setRecord] = useState(initial);
  const importWarnings = initial.original?.warnings ?? [];
  const [status, setStatus] = useState(recoveryKey ? 'Borrador recuperado' : initial.revision ? savedLabel : 'Borrador nuevo');
  const [error, setError] = useState('');
  const [conflict, setConflict] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [tracking, setTracking] = useState(false);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [deleteTable, setDeleteTable] = useState(false);
  const [versions, setVersions] = useState<Version[]>([]);
  const [versionsOpen, setVersionsOpen] = useState(false);
  const [version, setVersion] = useState<Version | null>(null);
  const [zoom, setZoom] = useState('fit');
  const [contactId, setContactId] = useState(() => {
    const matching = initial.clientName ? context.contacts.filter(contact => contact.name === initial.clientName) : [];
    return matching.length === 1 ? matching[0].id : '';
  });
  const [busy, setBusy] = useState(false);
  const image = useRef<HTMLInputElement>(null);
  const alive = useRef(true);
  const latest = useRef(initial);
  const saved = useRef(newFromTemplate ? '' : signature(initial));
  const pending = useRef<Promise<boolean> | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recoveryId = useRef(recoveryKey || crypto.randomUUID());
  const recoveryTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recoveryQueue = useRef<Promise<void>>(Promise.resolve());
  const callbacks = useRef({ onSave, onClose });
  callbacks.current = { onSave, onClose };
  const editor = useEditor({
    content: initial.content,
    extensions,
    immediatelyRender: false,
    injectCSS: false,
    editorProps: { attributes: { 'aria-label': 'Contenido del documento', 'aria-multiline': 'true', role: 'textbox' } },
    onUpdate({ editor: current, transaction }) {
      if (transaction.docChanged) change({ content: current.getJSON() });
    },
  });
  const outline = useRichTextOutline(editor);
  const suggestions = useRichTextChangesPosition(editor);
  useEffect(() => {
    if (!editor) return;
    editor.storage.richTextChanges.tracking = tracking;
    editor.storage.richTextChanges.author = context.author;
  }, [editor, tracking, context.author]);
  const text = useRichTextSelector(editor, current => current?.storage.characterCount?.words() ?? 0);
  const dirty = () => signature(latest.current) !== saved.current;

  function retainRecovery(record: OfficeDocument | null) {
    if (recoveryTimer.current) clearTimeout(recoveryTimer.current);
    const storage = repository.recovery;
    if (!storage) return Promise.resolve();
    const key = recoveryId.current;
    recoveryQueue.current = recoveryQueue.current.catch(() => {}).then(async () => {
      if (record) await storage.write(key, record);
      else await storage.clear(key);
    });
    recoveryQueue.current.catch(() => {});
    return recoveryQueue.current;
  }

  function scheduleRecovery() {
    if (!repository.recovery) return;
    if (recoveryTimer.current) clearTimeout(recoveryTimer.current);
    recoveryTimer.current = setTimeout(() => { retainRecovery(dirty() ? latest.current : null); }, 250);
  }

  function scheduleAutosave() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      if (!alive.current || !context.valid() || !dirty()) return;
      if (!context.canAutosave()) { scheduleAutosave(); return; }
      persist(false).catch(() => {});
    }, delay);
  }

  function change(patch: Partial<OfficeDocument>) {
    latest.current = { ...latest.current, ...patch };
    setRecord(latest.current);
    setStatus(dirty() ? 'Cambios pendientes' : savedLabel);
    if (timer.current) clearTimeout(timer.current);
    scheduleRecovery();
    if (dirty()) scheduleAutosave();
  }

  async function persist(manual: boolean, checkpoint = false): Promise<boolean> {
    if (timer.current) clearTimeout(timer.current);
    while (pending.current) {
      await pending.current;
      if (!dirty() && !checkpoint) return true;
    }
    const current = latest.current;
    if (!checkpoint && !dirty() && (!manual || current.revision > 0)) return true;
    const recovery = retainRecovery(current).then(() => true, () => false);
    setStatus('Guardando…');
    setError('');
    const task = repository.save(current, manual).then(async next => {
      if (!alive.current || !context.valid()) return false;
      latest.current = latest.current === current ? next : { ...latest.current, revision: next.revision, checkpoint: next.checkpoint, updated: next.updated };
      saved.current = signature(next);
      setRecord(latest.current);
      await retainRecovery(dirty() ? latest.current : null).catch(() => {});
      if (!alive.current || !context.valid()) return false;
      setStatus(dirty() ? 'Cambios pendientes' : savedLabel);
      setConflict(false);
      callbacks.current.onSave(next);
      return true;
    }).catch(async err => {
      const available = await recovery;
      if (alive.current) {
        setStatus('Error de guardado');
        setConflict(err instanceof DocumentConflict);
        setError((err.message || 'El borrador sigue en el editor. Reintenta el guardado.') + (repository.recovery && !available ? ' La copia de recuperación local tampoco se pudo guardar.' : ''));
      }
      throw err;
    }).finally(() => { if (pending.current === task) pending.current = null; });
    pending.current = task;
    return task;
  }

  function leave(next: () => void) {
    if (!dirty() && !pending.current) return false;
    return context.confirm({
      valid: () => alive.current && context.valid(),
      save: async () => {
        await persist(true);
        if (dirty()) await persist(true);
        return !dirty();
      },
      leave: () => {
        if (timer.current) clearTimeout(timer.current);
        if (recoveryTimer.current) clearTimeout(recoveryTimer.current);
        const finish = () => { callbacks.current.onClose(); next(); };
        if (!repository.recovery) { finish(); return; }
        Promise.resolve(pending.current).catch(() => {}).then(() => retainRecovery(null)).then(finish)
          .catch(() => setError('No se pudo descartar la copia local. Vuelve a intentarlo.'));
      },
    });
  }

  useEffect(() => {
    alive.current = true;
    context.register({ dirty: () => dirty() || !!pending.current, leave });
    if (newFromTemplate && !recoveryKey) {
      setStatus('Cambios pendientes');
      scheduleRecovery();
      scheduleAutosave();
    }
    const protect = () => {
      if (document.visibilityState === 'hidden' && dirty()) retainRecovery(latest.current);
    };
    if (repository.recovery) document.addEventListener('visibilitychange', protect);
    return () => {
      alive.current = false;
      if (timer.current) clearTimeout(timer.current);
      if (recoveryTimer.current) clearTimeout(recoveryTimer.current);
      document.removeEventListener('visibilitychange', protect);
      context.register(null);
    };
  }, [context.owner]);

  const openLink = () => setLinkOpen(Boolean(editor?.can().toggleBold()));
  const formatting = useRichTextSelector(editor, current => current ? {
    family: current.getAttributes('textStyle').fontFamily || 'Arial',
    size: current.getAttributes('textStyle').fontSize || '11pt',
    color: current.getAttributes('textStyle').color || '#171717',
    inTable: current.isActive('table'),
  } : { family: 'Arial', size: '11pt', color: '#171717', inTable: false });

  async function guarded(action: () => Promise<void>) {
    try { setError(''); await action(); }
    catch (err) { if (alive.current) setError(err instanceof Error ? err.message : 'La operación no se pudo completar.'); }
  }

  function updateLayout(patch: Partial<Layout>) { change({ layout: { ...latest.current.layout, ...patch } }); }
  function preview(action?: 'print' | 'share' | 'download') {
    const current = latest.current;
    const valid = () => alive.current && context.valid();
    if (!context.preview({
      source: current, title: current.name.trim() || 'Documento sin título', valid, action,
      generate: async () => (await import('../pdf')).makePdf(current),
    })) setError('No se pudo abrir el visor. Vuelve a pulsar Vista previa.');
  }

  async function exportWord() {
    setBusy(true);
    try {
      const current = latest.current;
      const blob = await (await import('../word-export')).exportWord(current);
      if (alive.current && context.valid()) download(blob, filename(current.name) + '.docx');
    } finally { if (alive.current) setBusy(false); }
  }
  async function showVersions() {
    const versions = await repository.versions(record.id);
    if (!alive.current) return;
    setVersions(versions);
    setVersion(null);
    setVersionsOpen(true);
  }
  async function restoreVersion() {
    if (!version || !editor) return;
    await persist(true, true);
    change(version.snapshot);
    editor.commands.setContent(version.snapshot.content, { emitUpdate: false, errorOnInvalidContent: true });
    await persist(true);
    setVersionsOpen(false);
  }
  async function saveCopy() {
    if (timer.current) clearTimeout(timer.current);
    const copy = createDocument({ ...snapshot(latest.current), name: (latest.current.name + ' · copia').slice(0, 180), original: latest.current.original });
    await guarded(async () => {
      const next = await repository.save(copy, true);
      await retainRecovery(null).catch(() => {});
      if (alive.current) {
        callbacks.current.onSave(next);
        callbacks.current.onClose();
      }
    });
  }
  function insertImage(source: string, alt: string) {
    if (alive.current && context.valid()) editor?.chain().focus().setImage({ src: source, alt }).run();
  }
  const project = context.projects.find(item => item.id === record.projectId);
  const fields = fieldValues(context, context.contacts.find(item => item.id === contactId), project);
  const categories = [...new Set(templates.map(item => item.kind))];
  function selectContact(value: string) {
    setContactId(value);
    if (context.cloud) change({ clientName: context.contacts.find(contact => contact.id === value)?.name || '' });
  }
  const changeImage = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) guarded(async () => insertImage(await readImage(file), filename(file.name)));
  };
  const updateMargin = (index: number, value: string) => {
    const margins = [...record.layout.margins] as Layout['margins'];
    margins[index] = Math.max(12, Math.min(42, Number(value) || 12));
    updateLayout({ margins });
  };

  return (
    <EditorPortals.Provider value={container}>
      <TooltipProvider delay={300}>
        <Frame dense spacing="default" className="w-full min-w-0">
          <FrameHeader className="flex-row flex-wrap items-center gap-3">
            <Button type="button" size="icon-sm" variant="ghost" aria-label="Cerrar documento"
              onClick={() => { if (!leave(() => {})) onClose(); }}><ArrowLeftIcon /></Button>
            <div className="flex min-w-36 flex-1 flex-col gap-1">
              <Input aria-label="Nombre del documento" maxLength={180} value={record.name} onChange={event => change({ name: event.target.value })} />
              <FrameDescription role="status" className="text-xs">{status}</FrameDescription>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <Button size="sm" onClick={() => guarded(async () => { await persist(true); })}><SaveIcon /> Guardar</Button>
              <Button size="sm" variant="outline" onClick={() => preview()}><EyeIcon /> Vista previa</Button>
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button size="sm" variant="outline"><ArrowDownToLineIcon /> Archivo</Button>} />
                <DropdownMenuContent container={container} className="w-56">
                  <DropdownMenuItem onClick={() => preview('download')}><ArrowDownToLineIcon /> Descargar PDF</DropdownMenuItem>
                  <DropdownMenuItem disabled={busy} onClick={() => guarded(exportWord)}><FileTextIcon /> Descargar DOCX</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => preview('print')}><PrinterIcon /> Imprimir</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => preview('share')}><Share2Icon /> Compartir PDF</DropdownMenuItem>
                  {record.original && <DropdownMenuItem onClick={() => download(record.original!.file, record.original!.name)}>Descargar DOCX original</DropdownMenuItem>}
                  <DropdownMenuItem onClick={() => guarded(showVersions)}>Historial de versiones</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </FrameHeader>
          <FramePanel className="flex min-w-0 flex-col p-0!">
            {record.legal && <div className="border-b px-4 py-2"><Badge variant="outline">{legalNotice}</Badge></div>}
            {error && <div role="alert" className="text-destructive flex flex-wrap items-center gap-2 border-b px-4 py-2 text-sm">
              <span>{error}</span>{conflict && <Button size="sm" variant="outline" onClick={saveCopy}>Guardar como copia</Button>}
            </div>}
            {!!importWarnings.length && <details className="border-b px-4 py-2 text-xs">
              <summary>Compatibilidad de la importación DOCX</summary>
              <ul className="mt-1 list-disc ps-4">{importWarnings.map(warning => <li key={warning}>{warning}</li>)}</ul>
            </details>}
            <FormattingToolbar editor={editor} linkOpen={linkOpen} onLinkOpenChange={setLinkOpen} />
            <div className="flex min-w-0 flex-wrap items-center gap-1.5 border-b px-3 py-2">
              <Choice label="Fuente" value={formatting.family} options={fontChoices.map(align)} onChange={value => marks(editor, 'fontFamily', value)} container={container} />
              <Choice label="Tamaño de letra" value={formatting.size}
                options={sizes.map(size => ({ value: size + 'pt', label: size + ' pt' }))} onChange={value => marks(editor, 'fontSize', value)} container={container} />
              <label className="flex items-center gap-1 text-xs">Color
                <Input type="color" aria-label="Color de texto" className="h-7 w-9 p-1" value={formatting.color}
                  onChange={event => marks(editor, 'color', event.target.value)} />
              </label>
              <Button size="sm" variant="ghost" disabled={!editor || formatting.inTable} onClick={() => editor?.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}>
                <TableIcon /> Tabla
              </Button>
              <Button size="sm" variant="ghost" disabled={!editor} onClick={() => image.current?.click()}><ImageIcon /> Imagen</Button>
              <input ref={image} type="file" accept="image/png,image/jpeg" hidden onChange={changeImage} />
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button size="sm" variant="ghost">Insertar</Button>} />
                <DropdownMenuContent container={container} className="w-52">
                  <DropdownMenuItem disabled={formatting.inTable} onClick={() => editor?.chain().focus().insertContent([{ type: 'pageBreak' }, { type: 'paragraph' }]).run()}>Salto de página</DropdownMenuItem>
                  <DropdownMenuItem onClick={() => guarded(async () => {
                    const logo = await context.loadLogo();
                    if (!logo) throw Error('Este estudio todavía no tiene un logotipo PNG o JPEG disponible.');
                    insertImage(logo, context.study.name);
                  })}>Logotipo del estudio</DropdownMenuItem>
                  {Object.entries(fields).filter(([, value]) => !!value).map(([field, value]) => (
                    <DropdownMenuItem key={field} onClick={() => editor?.chain().focus().insertContent({ type: 'text', text: value }).run()}>
                      {field.replaceAll('_', ' ')}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>
              <DropdownMenu>
                <DropdownMenuTrigger render={<Button size="sm" variant="ghost">Párrafo</Button>} />
                <DropdownMenuContent container={container} className="w-52">
                  {[1, 1.15, 1.5, 2].map(leading => <DropdownMenuItem key={leading} onClick={() => paragraph(editor, { leading })}>Interlineado {leading}</DropdownMenuItem>)}
                  {[0, 6, 12, 18].map(spacing => <DropdownMenuItem key={spacing} onClick={() => paragraph(editor, { spacing })}>Espacio posterior {spacing} pt</DropdownMenuItem>)}
                  {[0, 18, 36, 54].map(indent => <DropdownMenuItem key={indent} onClick={() => paragraph(editor, { indent })}>Sangría {indent} pt</DropdownMenuItem>)}
                </DropdownMenuContent>
              </DropdownMenu>
              <Button size="sm" variant="ghost" aria-pressed={outlineOpen} onClick={() => setOutlineOpen(open => !open)}><ListTreeIcon /> Índice</Button>
              <Button size="sm" variant="ghost" aria-pressed={tracking} onClick={() => setTracking(value => !value)}><PencilLineIcon /> Sugerir cambios</Button>
              <Button size="sm" variant="ghost" onClick={() => setOptionsOpen(true)}><Settings2Icon /> Página</Button>
            </div>
            {(tracking || suggestions.total > 0) && <Review editor={editor} author={context.author} />}
            {outlineOpen && <div className="border-b px-4 py-2" aria-label="Índice del documento">
              {outline.length && editor ? <RichTextOutlineList outline={outline} activeIndex={0} onSelect={index => scrollToRichTextHeading(editor, index)} className="max-h-52 overflow-auto" />
                : <p className="text-muted-foreground text-sm">Añade títulos para construir el índice.</p>}
            </div>}
            <PageLayout layout={record.layout} zoom={zoom}>
              <RichTextContent editor={editor} onLinkShortcut={openLink} className={['office-editable', RICH_TEXT_TABLE_PROSE, RICH_TEXT_CHANGES_PROSE, RICH_TEXT_MARKUP_VIEW.all].join(' ')} />
              {editor && <>
                <RichTextLinkBubble editor={editor} onEdit={openLink} />
                <RichTextTableBubble editor={editor} onDeleteTable={() => setDeleteTable(true)} />
              </>}
            </PageLayout>
          </FramePanel>
          <FrameFooter className="flex-row flex-wrap items-center justify-between gap-2">
            <span className="text-muted-foreground text-xs">{text} palabras · A4 {pages[record.layout.orientation].toLowerCase()}</span>
            <Choice label="Zoom del documento" value={zoom}
              options={[{ value: 'fit', label: 'Ajustar al ancho' }, ...['75', '100', '125'].map(value => ({ value, label: value + ' %' }))]}
              onChange={setZoom} container={container} />
          </FrameFooter>
        </Frame>
        <Dialog open={optionsOpen} onOpenChange={setOptionsOpen}>
          <DialogContent container={container} className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-auto">
            <DialogHeader><DialogTitle>Configurar página</DialogTitle><DialogDescription>A4 · Márgenes en milímetros</DialogDescription></DialogHeader>
            <Choice label="Orientación" value={record.layout.orientation}
              options={Object.entries(pages).map(([value, label]) => ({ value, label }))}
              onChange={value => updateLayout({ orientation: value as Layout['orientation'] })} container={container} />
            <div className="grid grid-cols-2 gap-3">{record.layout.margins.map((value, index) => (
              <label key={index} className="flex flex-col gap-1 text-sm">{sheetMarginLabels[index]}
                <Input type="number" min={12} max={42} defaultValue={value} onBlur={event => {
                  updateMargin(index, event.target.value);
                  event.target.value = String(latest.current.layout.margins[index]);
                }} />
              </label>
            ))}</div>
            <label className="flex flex-col gap-1 text-sm">Encabezado
              <Input maxLength={100} value={record.layout.header} onChange={event => updateLayout({ header: event.target.value })} />
            </label>
            <label className="flex flex-col gap-1 text-sm">Pie de página
              <Input maxLength={100} value={record.layout.footer} onChange={event => updateLayout({ footer: event.target.value })} />
            </label>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={record.layout.pageNumbers} onCheckedChange={pageNumbers => updateLayout({ pageNumbers })} /> Numerar páginas
            </label>
            {context.cloud && <>
              <Choice label="Tipo de documento" value={record.category || 'Documento'} options={categories.map(align)}
                onChange={category => change({ category, legal: record.legal || templates.some(model => model.kind === category && model.legal) })} container={container} />
              {record.template ? <label className="flex flex-col gap-1 text-sm">Descripción breve
                <Input value={record.description || ''} maxLength={240} onChange={event => change({ description: event.target.value })} />
              </label> : <Choice label="Estado del documento" value={record.status || 'Borrador'}
                options={['Borrador', 'Finalizado'].map(align)}
                onChange={status => change({ status: status === 'Finalizado' ? 'Finalizado' : 'Borrador' })} container={container} />}
            </>}
            {!record.template && <>
              <Choice label="Proyecto asociado" value={record.projectId}
                options={[{ value: '', label: 'Sin proyecto' }, ...context.projects.map(item => ({ value: item.id, label: item.name }))]}
                onChange={projectId => change({ projectId })} container={container} />
              <Choice label={context.cloud ? 'Cliente asociado' : 'Contacto para campos inteligentes'} value={contactId}
                options={[{ value: '', label: 'Sin contacto' }, ...context.contacts.map(item => ({ value: item.id, label: item.name }))]}
                onChange={selectContact} container={container} />
            </>}
            <DialogFooter><Button onClick={() => setOptionsOpen(false)}>Aceptar</Button></DialogFooter>
          </DialogContent>
        </Dialog>
        <Dialog open={versionsOpen} onOpenChange={setVersionsOpen}>
          <DialogContent container={container} className="max-h-[90dvh] w-[calc(100%-2rem)] overflow-auto">
            <DialogHeader><DialogTitle>Historial de versiones</DialogTitle>
              <DialogDescription>Recuperar una versión conserva las revisiones anteriores.</DialogDescription></DialogHeader>
            {versions.length ? <Choice label="Versión" value={String(version?.revision ?? '')}
              options={[{ value: '', label: 'Elige una versión' }, ...versions.map(item => ({
                value: String(item.revision),
                label: 'Versión ' + item.revision + ' · ' + new Date(item.saved).toLocaleString('es-ES'),
              }))]} container={container} onChange={value => setVersion(versions.find(item => String(item.revision) === value) ?? null)} />
              : <p className="text-muted-foreground text-sm">Todavía no hay versiones guardadas.</p>}
            {version && <p className="font-medium">{version.snapshot.name}</p>}
            <DialogFooter>
              <Button variant="outline" onClick={() => setVersionsOpen(false)}>Cerrar</Button>
              <Button disabled={!version || busy} onClick={() => {
                setBusy(true);
                guarded(restoreVersion).finally(() => { if (alive.current) setBusy(false); });
              }}>Recuperar versión</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
        <Dialog open={deleteTable} onOpenChange={setDeleteTable}>
          <DialogContent container={container}>
            <DialogHeader><DialogTitle>¿Eliminar la tabla?</DialogTitle><DialogDescription>Se eliminarán todas sus filas y columnas del documento.</DialogDescription></DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setDeleteTable(false)}>Cancelar</Button>
              <Button onClick={() => { setDeleteTable(false); editor?.chain().focus().deleteTable().run(); }}>Eliminar tabla</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </TooltipProvider>
    </EditorPortals.Provider>
  );
}

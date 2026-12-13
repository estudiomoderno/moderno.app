/* Project file index. Source records remain in their owning tools. */
var ModernoProjectDrive = (() => {
  const root = 'my-drive';
  const prefix = 'moderno-drive/1\n';
  const maxBytes = 50 * 1024 * 1024;
  const categoryNames = {
    planos: 'Planos', presupuestos: 'Presupuestos', facturas: 'Facturas', gastos: 'Gastos y justificantes',
    contratos: 'Contratos', diario: 'Diario de obra', tareas: 'Archivos de tareas', otros: 'Otros documentos',
  };
  const roles = new Set(['admin', 'miembro', 'colaborador']);
  const folderId = id => typeof id === 'string' && /^folder-[a-f0-9-]{36}$/.test(id);
  const object = file => typeof file === 'string' ? { name: file } : file || {};
  const reference = file => file.url || file.data || '';
  const rowKey = (prefix, row, index) => prefix + ':' + String(row.id ?? index);
  const contract = (...text) => /contrato|hoja de encargo|acuerdo|autorizaci[oó]n/i.test(text.join(' '));
  const signature = file => JSON.stringify([file.name, file.type, reference(file), file.body]);
  const categoryId = group => 'category:' + group;
  function purchaseArtwork(file) {
    // Product attachments are independent from files explicitly added to Documents.
    if (folderId(file.folder) || /^(plano|ficha[- ]t[eé]cnica|documento[- ]t[eé]cnico)$/i.test(file.cat || '')) return false;
    return /^(photo|foto|cover|portada|gallery|galer[ií]a|thumbnail|miniatura)$/i.test(file.cat || file.kind || '') ||
      /^image\//i.test(file.type || '') || /^data:image\//i.test(reference(file)) ||
      [file.name, reference(file)].some(value => /\.(avif|gif|heic|heif|jpe?g|png|svg|tiff?|webp)(?:[?#].*)?$/i.test(value || ''));
  }

  function readFolders(raw) {
    if (typeof raw !== 'string' || !raw.startsWith(prefix)) return { folders: [], previous: raw };
    try {
      const value = JSON.parse(raw.slice(prefix.length));
      if (!Array.isArray(value.folders)) throw Error('Carpetas no válidas');
      if (value.starred !== undefined && (!Array.isArray(value.starred) || value.starred.some(id => typeof id !== 'string'))) throw Error('Destacados no válidos');
      const ids = new Set();
      for (const folder of value.folders) {
        if (!folderId(folder.id) || ids.has(folder.id) || typeof folder.name !== 'string' ||
          (folder.parent !== root && !folderId(folder.parent))) throw Error('Carpeta no válida');
        ids.add(folder.id);
      }
      return value;
    } catch { return { folders: [], invalid: true }; }
  }

  function folderTarget(id, folders) {
    return id === root || folders.some(folder => folder.id === id);
  }

  function dateInfo(value) {
    const text = String(value || '');
    const spanish = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    const date = spanish ? new Date(+spanish[3], +spanish[2] - 1, +spanish[1]) :
      /^\d{4}-\d{2}-\d{2}/.test(text) ? new Date(text) : null;
    return date && !Number.isNaN(date.valueOf())
      ? { modifiedAt: date.toISOString(), modifiedLabel: date.toLocaleDateString('es-ES') }
      : { modifiedAt: '', modifiedLabel: text || '—' };
  }

  function folderNode(id, name, children, folder = null) {
    return { id, name, kind: 'folder', typeLabel: 'Carpeta', sizeBytes: 0, owner: { name: folder?.author || '—' },
      ...dateInfo(folder?.date), starred: false, mutable: !!folder, children };
  }

  function fileNode(record) {
    const { file, id, type, folder, manual, origin } = record;
    const name = String(file.name || 'Archivo');
    const extension = name.match(/\.([a-z0-9]+)$/i)?.[1]?.toUpperCase() || '';
    const mime = file.type || '';
    const kind = mime.startsWith('image/') || /^(JPG|JPEG|PNG|WEBP|GIF|AVIF|HEIC|SVG)$/.test(extension) ? 'image' :
      mime.startsWith('video/') || /^(MP4|MOV|WEBM)$/.test(extension) ? 'video' :
      /^(ZIP|RAR|7Z|GZ)$/.test(extension) ? 'archive' : /^(JS|CSS|JSON|PY|HTML)$/.test(extension) ? 'code' :
      type === 'finance' || file.body || /^(PDF|DWG|DXF|TXT|DOC|DOCX|XLS|XLSX|ODT|PPTX)$/.test(extension) ? 'document' : 'file';
    return { id, name, kind, typeLabel: extension || 'Archivo', sizeBytes: Math.max(0, Number(file.size) || 0),
      owner: { name: file.createdBy || '—' }, ...dateInfo(file.planUpdatedAt || file.when || file.date || file.createdAt),
      starred: Boolean(record.starred), mutable: !!manual, downloadable: !!(reference(file) || file.body != null || type === 'finance'),
      planTools: !!manual && Boolean(reference(file)) && /\.(pdf|dwg|dxf|png|jpe?g|webp)$/i.test(name),
      clientVisible: manual && typeof file.cli === 'boolean' ? file.cli : undefined, origin: Boolean(origin), folder };
  }

  function catalogue(p, sources) {
    const records = new Map(), aliases = new Map();
    function add(item, category, key = item.id) {
      const source = reference(item.file);
      const identity = item.type === 'finance' ? 'financial:' + item.kind + ':' + item.document.ref :
        typeof source === 'string' && /^https?:/.test(source) ? 'file:' + source : key;
      const previous = aliases.get(identity);
      if (previous) {
        previous.groups.add(category);
        return;
      }
      item.groups = new Set([category]);
      records.set(item.id, item);
      aliases.set(identity, item);
    }
    const finance = sources.finance ? sources : { invoices: [], quotes: [], entries: [] };
    const attachments = p.files || [];
    const linked = (doc, kind) => String(doc.projectId ?? doc.pid ?? '') === String(p.id) ||
      attachments.some(file => file?.docRef === doc.ref && (file.docKind || 'factura') === kind) ||
      kind === 'factura' && !!doc.ref && (p.payPlan || []).some(row => row.invRef === doc.ref);
    for (const [kind, documents, category] of [['factura', finance.invoices, 'facturas'], ['presupuesto', finance.quotes, 'presupuestos']]) {
      documents.forEach((doc, index) => {
        if (!doc?.ref || !sources.visible(doc) || !linked(doc, kind)) return;
        const id = rowKey(kind, doc, index);
        add({ id, type: 'finance', kind, document: doc, origin: 'finance',
          file: { name: doc.ref + (doc.client ? ' — ' + doc.client : '') + '.pdf', date: doc.date, type: 'application/pdf' } }, category);
      });
    }
    finance.entries.forEach((entry, index) => {
      if (!entry || !sources.visible(entry)) return;
      const id = rowKey('entry', entry, index), category = entry.kind === 'out' ? 'gastos' : 'facturas';
      if (entry.file) {
        const file = { ...object(entry.file), date: entry.date };
        add({ id, type: 'attachment', origin: 'entry', entry, file }, category);
      }
      (entry.kind === 'out' ? entry.pagos : entry.cobros || [])?.forEach((movement, i) => {
        if (!movement?.file) return;
        const file = { ...object(movement.file), date: movement.date, createdBy: movement.author?.name };
        add({ id: rowKey(id + ':receipt', movement, i), type: 'attachment', origin: 'settlement', entry, file }, category);
      });
    });
    for (const collection of ['files', 'obraPlanos']) (p[collection] || []).forEach((raw, index) => {
      if (!raw) return;
      const file = object(raw);
      if (file.docRef || file.docKind || file.subiendo) return;
      if (collection === 'obraPlanos' || file.cat === 'plano') {
        add({ id: rowKey(collection, file, index), type: 'attachment', origin: 'plan', collection, index, raw, file }, 'planos');
      }
    });
    (sources.visits || []).forEach(visit => (visit.files || []).forEach((raw, index) => {
      if (!raw || raw.subiendo) return;
      const file = { ...object(raw), date: visit.date, createdBy: visit.createdBy };
      const id = rowKey('visit:' + visit.id, file, index);
      add({ id, type: 'attachment', origin: 'diary', visit, index, file }, 'diario', sources.photoRef?.(visit, raw, index) || id);
    }));
    (p.tasks || []).forEach((task, ti) => (task.files || []).forEach((raw, index) => {
      if (!raw || raw.subiendo) return;
      const file = sources.taskFile(raw);
      const id = rowKey(rowKey('task', task, ti), file, index);
      add({ id, type: 'attachment', origin: 'task', task, file }, 'tareas',
        typeof raw.src === 'string' && raw.src.startsWith('diario-obra:') ? raw.src : id);
    }));
    for (const [chapter, phase] of (p.obraF || []).entries()) (phase.items || []).forEach((item, index) => {
      if (item.file && !item.file.subiendo) add({ id: 'work:' + chapter + ':' + index, type: 'attachment', origin: 'work',
        file: object(item.file) }, 'otros');
    });
    for (const file of typeof ModernoProjectNotes==='undefined'?[]:ModernoProjectNotes.documents(p)) {
      add({ id: 'notes:' + file.id, type: 'attachment', origin: 'notes', file }, 'otros');
    }
    (p.rooms || []).forEach((room, ri) => (room.sections || []).forEach((section, si) => (section.items || []).forEach((item, ii) => {
      (item.files || []).forEach((raw, index) => {
        if (!raw || raw.subiendo) return;
        const file = object(raw);
        if (purchaseArtwork(file)) return;
        add({ id: rowKey('purchase:' + [ri, si, ii].join(':'), file, index), type: 'attachment', origin: 'purchase', room, file }, 'otros');
      });
    })));
    (sources.documents || []).forEach((doc, index) => {
      if (!doc.generator || doc.generator.template || String(doc.generator.projectId) !== String(p.id) || !sources.visible(doc)) return;
      add({ id: rowKey('office', doc, index), type: 'text', origin: 'office', document: doc,
        file: { name: doc.name, body: doc.body || '', date: doc.updated, type: 'text/plain' } },
        contract(doc.kind, doc.name, doc.generator.documentType) ? 'contratos' : 'otros');
    });
    const starred = new Set(readFolders(p.folder).starred || []);
    attachments.forEach((raw, index) => {
      if (!raw) return;
      const file = object(raw);
      if (file.docRef || file.docKind || ['plano','notas','rayon-link','google-drive-link'].includes(file.cat) || file.subiendo) return;
      const group = contract(file.cat, file.name) ? 'contratos' : 'otros';
      const id = rowKey('files', file, index);
      add({ id, starred: starred.has(id), type: file.body != null ? 'text' : 'attachment',
        manual: true, collection: 'files', raw, index, file, folder: folderId(file.folder) ? file.folder : root }, group);
    });
    return records;
  }

  function tree(p, records, sources) {
    const { folders } = readFolders(p.folder);
    const manual = new Map();
    for (const folder of folders) manual.set(folder.id, folderNode(folder.id, folder.name, [], folder));
    const nested = [];
    function reachesRoot(id) {
      const seen = new Set();
      while (id !== root) {
        if (seen.has(id)) return false;
        seen.add(id);
        id = folders.find(folder => folder.id === id)?.parent || root;
      }
      return true;
    }
    for (const folder of folders) {
      if (!reachesRoot(folder.id)) continue;
      const node = manual.get(folder.id);
      const parent = manual.get(folder.parent);
      (parent?.children || nested).push(node);
    }
    const groups = Object.entries(categoryNames)
      .filter(([id]) => sources.finance && (!sources.financialSections || sources.financialSections.has(id)) || !['presupuestos', 'facturas', 'gastos'].includes(id))
      .map(([id, name]) => folderNode(categoryId(id), name, []));
    for (const record of records.values()) {
      const node = fileNode(record);
      for (const group of groups) if (record.groups.has(group.id.slice(9))) group.children.push(node);
      const parent = manual.get(record.folder);
      if (parent && reachesRoot(parent.id)) parent.children.push(node);
    }
    return [...groups, ...nested];
  }

  function projectSources(p) {
    const finance = _accessRole !== 'colaborador' && myAccessLevel() !== 'colab';
    const financialSections = new Set(finance ? [['presupuestos','presupuestos'], ['facturas','facturas'], ['gastos','contabilidad']]
      .filter(([,view]) => canView(view)).map(([section]) => section) : []);
    const visible = record => !record.brand || record.brand === 'both' || wsVisible(record.brand);
    return {
      finance, visible, financialSections,
      invoices: financialSections.has('facturas') ? state.invoices || [] : [],
      quotes: financialSections.has('presupuestos') ? state.quotes || [] : [],
      entries: financialSections.size ? projectFinanceEntries(p).filter(entry => financialSections.has(entry.kind === 'out' ? 'gastos' : 'facturas')) : [],
      visits: projectDiaryAccess() ? projectDiaryRecords(p) : [],
      documents: canView('documentos') ? state.docs || [] : [],
      taskFile: file => tkFileObj(file, p), photoRef: projectDiaryPhotoRef,
    };
  }

  function download(name, blob) {
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  let active;
  function stop() {
    if (!active) return;
    const entry = active;
    active = null;
    entry.abort.abort();
    entry.resize.disconnect();
    entry.theme.disconnect();
    entry.frame.remove();
  }
  function suspend() {
    if (!active?.anchor) return;
    active.frame.hidden = true;
    active.anchor = null;
    active.api?.clearSearch?.();
  }
  function connect(entry) {
    if (!entry.loaded || !valid(entry) || entry.api) return;
    const mount = entry.frame.contentWindow?.ModernoDriveFrame?.connect;
    if (!mount) { stop(); entry.config.error(); return; }
    entry.api = mount(session(entry));
    entry.api.theme(document.body.classList.contains('dark'));
  }
  function show(anchor, config) {
    if (active && active.config.key !== config.key) stop();
    if (active) {
      active.anchor = anchor;
      active.config = config;
      active.frame.hidden = false;
      const entry = active;
      position(entry);
      connect(entry);
      publish(entry);
      return;
    }
    const frame = document.createElement('iframe');
    frame.className = 'project-drive-frame';
    frame.title = 'Explorador de documentos del proyecto';
    frame.referrerPolicy = 'no-referrer';
    const entry = { frame, anchor, config, abort: new AbortController(), queue: Promise.resolve() };
    active = entry;
    entry.resize = new ResizeObserver(() => position(entry));
    entry.resize.observe(document.querySelector('.main') || document.body);
    const theme = () => entry.api?.theme(document.body.classList.contains('dark'));
    entry.theme = new MutationObserver(theme);
    entry.theme.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    const options = { signal: entry.abort.signal };
    window.addEventListener('resize', () => position(entry), options);
    window.addEventListener('scroll', () => position(entry), { ...options, capture: true });
    window.visualViewport?.addEventListener('resize', () => position(entry), options);
    document.addEventListener('moderno:sync-feedback', () => position(entry), options);
    frame.addEventListener('load', () => {
      entry.loaded = true;
      connect(entry);
      publish(entry);
    }, { ...options, once: true });
    frame.src = '/brand/project-drive/frame.html?v=5';
    document.body.append(frame);
    position(entry);
  }

  function position(entry) {
    if (!entry.anchor?.isConnected) return;
    const box = entry.anchor.getBoundingClientRect();
    const area = entry.anchor.closest('.main')?.getBoundingClientRect();
    const top = Math.max(box.top, area?.top || 0);
    const bottom = Math.min(innerHeight, area?.bottom ?? innerHeight);
    const end = window.ModernoProjectStudio?.toolContentBottom?.(bottom) ?? bottom;
    const height = Math.max(0, end - top);
    Object.assign(entry.frame.style, { top: top + 'px', left: box.left + 'px', width: box.width + 'px', height: height + 'px' });
    entry.anchor.style.minHeight = height + 'px';
  }
  const valid = entry => active === entry && entry.anchor?.isConnected === true && entry.config.valid() && !entry.abort.signal.aborted;
  function current(entry) {
    const project = valid(entry) && entry.config.project();
    if (!project || !roles.has(_accessRole)) throw Error('El proyecto o la sesión han cambiado.');
    return project;
  }
  function publish(entry) {
    if (!valid(entry) || !entry.api) return;
    const project = current(entry), sources = projectSources(project);
    entry.api.update(tree(project, catalogue(project, sources), sources), !readFolders(project.folder).invalid);
  }
  function record(entry, id) {
    const project = current(entry);
    const item = catalogue(project, projectSources(project)).get(id);
    if (!item) throw Error('El documento ya no está disponible en este proyecto.');
    return item;
  }
  function recordIsCurrent(entry, item) {
    try {
      const now = record(entry, item.id);
      return now.document === item.document && now.raw === item.raw && signature(now.file) === signature(item.file);
    } catch { return false; }
  }

  async function getBlob(entry, item) {
    const stillCurrent = () => recordIsCurrent(entry, item);
    if (!stillCurrent()) throw Error('El archivo ya no está disponible.');
    if (item.type === 'finance') return ModernoDocumentEditor.buildSavedPdf(item.kind, item.document, stillCurrent);
    if (item.file.body != null) return new Blob([item.file.body], { type: 'text/plain' });
    const url = await fileResolveForView(item.file);
    if (!url || !stillCurrent()) throw Error('El archivo original no está disponible.');
    if (url.startsWith('data:')) {
      const embedded = _dataUrlBlob(url);
      if (!embedded) throw Error('No se pudo leer el archivo guardado en el navegador.');
      return embedded;
    }
    const response = await fetch(url, { signal: entry.abort.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!response.ok || !stillCurrent()) throw Error('No se pudo leer el archivo original.');
    const blob = await response.blob();
    if (!stillCurrent()) throw Error('El archivo ha cambiado.');
    return blob;
  }
  async function preview(entry, id) {
    const item = record(entry, id);
    const stillCurrent = () => recordIsCurrent(entry, item);
    if (item.type === 'finance') {
      if (!ModernoDocumentEditor.openPreview(item.kind, item.document, { valid: stillCurrent, readOnly: true })) throw Error('No se pudo abrir el PDF.');
      return null;
    }
    if (item.origin === 'plan' && ['application/dxf','application/vnd.dwg'].includes(ModernoProjectDocuments.type(item.file))) {
      origin(entry, id);
      return null;
    }
    if (item.file.body != null) return { text: String(item.file.body), name: item.file.name };
    if (/^text\/(plain|csv)(?:;|$)/i.test(item.file.type || '') || /\.(txt|csv)$/i.test(item.file.name)) {
      const blob = await getBlob(entry, item);
      if (blob.size > 1024 * 1024) return { name: item.file.name, text: 'Descarga el archivo para consultar todo su contenido.' };
      return { name: item.file.name, text: await blob.text() };
    }
    if (item.file.type === 'application/pdf' || /\.pdf$/i.test(item.file.name)) {
      const url = await fileResolveForView(item.file);
      if (!url || !stillCurrent() || !ModernoDocumentEditor.openAttachment({
        url, valid: stillCurrent, filename: item.file.name, title: item.file.name,
      })) throw Error('No se pudo abrir el PDF.');
      return null;
    }
    if (/^image\/(png|jpe?g|gif|webp|avif)$/i.test(item.file.type || '') || /\.(png|jpe?g|gif|webp|avif)$/i.test(item.file.name)) {
      const blob = await getBlob(entry, item);
      if (!/^image\/(png|jpe?g|gif|webp|avif)$/i.test(blob.type)) throw Error('La imagen no es compatible.');
      return { blob, name: item.file.name };
    }
    return { name: item.file.name, text: reference(item.file) ? 'Descarga el archivo para abrirlo en una aplicación compatible.' : 'El registro conserva únicamente el nombre.' };
  }

  function origin(entry, id) {
    const item = record(entry, id), project = current(entry);
    if (item.origin === 'plan') return entry.config.plan(item.collection + ':' + String(item.file.id ?? item.index));
    if (item.origin === 'task') return entry.config.task(item.task);
    if (item.origin === 'diary') {
      projTab('diario');
      if (state.currentProject === project.id && projectTabKey(state.projTab) === 'diario') return projectDiaryOpen(project.id, item.visit.id);
    }
    if (item.origin === 'work') return projTab('obra');
    if (item.origin === 'notes') { ModernoProjectStudio.context().notePage=item.file.page;return projTab('notas'); }
    if (item.origin === 'purchase') return openRoom(project.id, item.room.id);
    if (item.origin === 'office') return dgLoad(state.docs.indexOf(item.document));
    if (item.origin === 'finance') return loadDoc((item.kind === 'factura' ? state.invoices : state.quotes).indexOf(item.document), item.kind);
    if (item.origin === 'settlement') {
      projTab('fin');
      if (state.currentProject === project.id && projectTabKey(state.projTab) === 'fin') return ModernoProjectFinanceChat.openSettlement(item.entry.id, 'history');
    }
    if (item.origin === 'entry') {
      projTab('fin');
      if (state.currentProject === project.id && projectTabKey(state.projTab) === 'fin') return gastoFile(item.entry.id);
    }
  }

  function serialize(entry, run) {
    const pending = entry.queue.then(run);
    entry.queue = pending.catch(() => {});
    return pending;
  }
  async function commit(entry, undo) {
    try { await persistEditorCopy(); }
    catch (error) { undo(); throw error; }
    cloudDirty();
    publish(entry);
  }
  function changeFolders(entry, change) {
    return serialize(entry, async () => {
      const project = current(entry), previous = project.folder;
      const data = readFolders(previous);
      if (data.invalid) throw Error('El formato guardado de las carpetas no admite cambios.');
      change(data.folders, project);
      const next = prefix + JSON.stringify(data);
      project.folder = next;
      await commit(entry, () => { if (project.folder === next) project.folder = previous; });
    });
  }
  function mutate(entry, action, id, value) {
    if (action === 'create' || folderId(id)) return changeFolders(entry, (folders, project) => {
      const folder = folders.find(folder => folder.id === id);
      if (action === 'create' && folderTarget(id, folders)) {
        const name = String(value || '').trim().slice(0, 160);
        if (!name) throw Error('Escribe un nombre para la carpeta.');
        folders.push({ id: 'folder-' + crypto.randomUUID(), name, parent: id, date: new Date().toISOString(), author: meName() });
      } else if (action === 'rename' && folder && String(value || '').trim()) {
        folder.name = String(value).trim().slice(0, 160);
      } else if (action === 'move' && folder && folderTarget(value, folders)) {
        for (let cursor = value, seen = new Set(); cursor !== root; cursor = folders.find(f => f.id === cursor)?.parent || root) {
          if (cursor === id || seen.has(cursor)) throw Error('La carpeta no puede moverse dentro de sí misma.');
          seen.add(cursor);
        }
        folder.parent = value;
      } else if (action === 'remove' && folder) {
        if (folders.some(f => f.parent === id) || (project.files || []).some(file => file?.folder === id)) throw Error('Mueve los documentos y subcarpetas antes de eliminar esta carpeta.');
        folders.splice(folders.indexOf(folder), 1);
      } else throw Error('La carpeta no está disponible para esta operación.');
    });
    return serialize(entry, async () => {
      const project = current(entry), item = record(entry, id);
      if (!item.manual) throw Error('Gestiona este documento desde su herramienta de origen.');
      const { raw, index, file } = item;
      if (action === 'annotate') return projectPlanOpen(project.id, index, 'files');
      if (action === 'toPlans') return projectFileMove(project.id, index);
      if (action === 'remove') {
        const trashed = { kind: 'Archivo', name: file.name, data: { pid: project.id, f: raw }, when: hoyEs() };
        state.trash.unshift(trashed);
        project.files.splice(index, 1);
        return commit(entry, () => {
          if (!project.files.includes(raw)) project.files.splice(index, 0, raw);
          state.trash = state.trash.filter(record => record !== trashed);
        });
      }
      if (action === 'star') {
        const previous = project.folder, data = readFolders(previous);
        if (data.invalid) throw Error('El formato guardado de las carpetas no admite cambios.');
        const stars = new Set(data.starred || []);
        if (stars.has(id)) stars.delete(id); else stars.add(id);
        const next = prefix + JSON.stringify({ ...data, starred: [...stars] });
        project.folder = next;
        return commit(entry, () => { if (project.folder === next) project.folder = previous; });
      }
      const next = { ...file, id: file.id || crypto.randomUUID() };
      if (action === 'rename' && String(value || '').trim()) next.name = String(value).trim().slice(0, 180);
      else if (action === 'move' && folderTarget(value, readFolders(project.folder).folders)) next.folder = value;
      else throw Error('Esta operación no está disponible.');
      project.files[index] = next;
      await commit(entry, () => { if (project.files[index] === next) project.files[index] = raw; });
    });
  }
  async function upload(entry, file, folder) {
    const project = current(entry);
    const owner = fileViewIdentity();
    if (!folderTarget(folder, readFolders(project.folder).folders) || file.size > maxBytes || !file.size) throw Error('Elige un archivo de hasta 50 MB y una carpeta editable.');
    const source = await fileUp(file);
    if (!source || (sb && !source.startsWith('https:'))) throw Error('No se pudo guardar el archivo en la nube.');
    return serialize(entry, async () => {
      if (owner !== fileViewIdentity() || !byBrand(state.projects || []).includes(project) || !canView('proyecto') ||
        !folderTarget(folder, readFolders(project.folder).folders)) throw Error('La carpeta o el proyecto han cambiado.');
      const fileRecord = { id: crypto.randomUUID(), name: file.name, type: file.type || '', size: file.size, data: source,
        when: hoyEs(), cat: 'documento', cli: false, folder, createdBy: meName() };
      (project.files ||= []).push(fileRecord);
      await commit(entry, () => { project.files = project.files.filter(file => file !== fileRecord); });
    });
  }

  function showGoogleLinks(container) {
    const entry = active;
    if (!entry || !valid(entry)) return;
    const project = current(entry), drive = window.ModernoGoogleDrive;
    const links = () => (project.files || []).filter(file => file?.cat === 'google-drive-link' && drive.link(file.googleDrive?.url));
    if (!drive.enabled() && !links().length) return;
    const E = ModernoDaily.escape;
    function draw(message = '', focus = false) {
      if (!valid(entry) || !container.isConnected || current(entry) !== project) return;
      const connected = drive.status()?.status === 'connected';
      const action = drive.enabled()
        ? `<button type="button" class="btn btn-ghost" data-drive-action="${connected ? 'pick' : 'connect'}">${connected
          ? 'Vincular desde Google Drive' : 'Conectar Google Drive en Integraciones'}</button>`
        : '';
      const records = links();
      container.innerHTML = '<div class="project-google-drive-header"><h3>Google Drive</h3>' + action + '</div>' +
        (records.length ? '<ul>' + records.map(file =>
          '<li><a href="' + E(drive.link(file.googleDrive.url)) + '" target="_blank" rel="noopener noreferrer">' + E(file.name) + '</a>' +
          '<button type="button" class="btn btn-ghost" data-drive-action="remove" data-reference="' + E(file.id) +
          '" aria-label="Desvincular ' + E(file.name) + '">Desvincular</button></li>').join('') + '</ul>' : '') +
        '<p role="status">' + E(message) + '</p>';
      if (focus) container.querySelector('button')?.focus();
      position(entry);
    }
    const usable = () => valid(entry) && container.isConnected && current(entry) === project;
    async function apply(remove, selected) {
      await serialize(entry, async () => {
        if (!usable()) throw Error('El proyecto ha cambiado.');
        const files = project.files ||= [];
        if (remove) {
          const index = files.indexOf(selected);
          if (index < 0) throw Error('El enlace ya no está disponible.');
          files.splice(index, 1);
          await commit(entry, () => { if (!files.includes(selected)) files.splice(index, 0, selected); });
        } else {
          if (links().some(file => file.googleDrive.fileId === selected.fileId)) throw Error('El documento ya está vinculado a este proyecto.');
          const { name, ...reference } = selected;
          const file = { id: crypto.randomUUID(), name, cli: false, cat: 'google-drive-link', googleDrive: reference };
          files.push(file);
          await commit(entry, () => { const index = files.indexOf(file); if (index >= 0) files.splice(index, 1); });
        }
      });
      draw(remove ? 'Documento desvinculado. El original sigue en Drive.' : 'Documento vinculado al proyecto.', true);
    }
    container.onclick = async event => {
      const button = event.target.closest('button[data-drive-action]');
      if (!button || !usable()) return;
      if (button.dataset.driveAction === 'connect') {
        SettingsUI.open('integraciones');
        return;
      }
      if (button.dataset.driveAction === 'remove') {
        const selected = links().find(file => file.id === button.dataset.reference);
        if (!selected) return;
        askConfirm('¿Desvincular el documento del proyecto? El original seguirá en Google Drive.', 'Desvincular', () => {
          void apply(true, selected).catch(error => draw(error.message, true));
        });
        return;
      }
      button.disabled = true;
      try {
        const selected = await drive.pick(usable);
        if (selected) await apply(false, selected);
      } catch (error) { draw(error.message, true); }
      finally { button.disabled = false; if (button.isConnected) button.focus(); }
    };
    draw();
  }

  function session(entry) {
    return {
      preview: id => preview(entry, id),
      get: async id => { const item = record(entry, id); return { name: item.file.name, blob: await getBlob(entry, item) }; },
      download: (name, blob) => { if (valid(entry)) download(name, blob); },
      upload: (file, folder) => upload(entry, file, folder),
      mutate: (action, id, value) => mutate(entry, action, id, value),
      origin: id => origin(entry, id),
      library: canView('documentos') ? () => { if (valid(entry) && canView('documentos')) ModernoOfficeDocuments.project(String(current(entry).id)); } : undefined,
      owner: canView('documentos') ? JSON.stringify([ESTUDIO_ID, state.sessionUser?.id]) : '',
      projectId: String(current(entry).id),
      settings: entry.config.settings,
      valid: () => valid(entry),
      localPreview: (name, generate) => ModernoDocumentEditor.openLocalPdf({ title: name, generate, valid: () => valid(entry) }),
    };
  }

  return { catalogue, tree, readFolders, projectSources, show, showGoogleLinks, suspend, stop };
})();
if (typeof module !== 'undefined') module.exports = ModernoProjectDrive;

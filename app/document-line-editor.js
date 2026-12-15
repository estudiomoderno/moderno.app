/* Edit a document line separately from the draft until it is confirmed. */
window.ModernoDocumentLine = (() => {
  let active = null;

  function allowed(draft) {
    const view = draft?.kind === 'factura' ? 'facturas' : draft?.kind === 'presupuesto' ? 'presupuestos' : null;
    return view && state.draft === draft && draftEditing() && Array.isArray(draft.lines)
      && !state.portalAnon && !_accessLoading && !['gestoria', 'contratista', 'cliente'].includes(_accessRole)
      && canView(view) && wsVisible(draft.brand);
  }

  function valid(entry) {
    const { draft, kind, brand, lines, line, index, baseline, owner } = entry;
    return active === entry && owner === fileViewIdentity() && allowed(draft)
      && draft.kind === kind && draft.brand === brand && draft.lines === lines
      && (!line || lines[index] === line && JSON.stringify(line) === baseline);
  }

  function close(restoreFocus = true) {
    if (!active) return;
    const { host, trigger, component } = active;
    active = null;
    host.remove();
    queueMicrotask(() => {
      component?.unmount();
      if (restoreFocus && trigger?.isConnected) trigger.focus({ preventScroll: true });
    });
    setTimeout(() => _rtFlushRerender(), 60);
  }

  function requireActive(entry) {
    if (!valid(entry)) throw Error('El documento o la sesión ha cambiado. Vuelve a abrir la línea.');
  }

  function refresh() {
    if (document.querySelector('#view [data-document-editor]')) ModernoDocumentEditor.refresh();
    else render();
  }

  function finish() {
    persistSoon();
    close();
    queueMicrotask(refresh);
  }

  function save(entry, fields, scope) {
    requireActive(entry);
    const line = CatalogUI.lineFromFields(entry.line, fields);
    const choice = CatalogUI.priceChoice(entry.draft, entry.line, line);
    if (choice && scope === undefined) {
      const { name, current, next, error, intent } = choice;
      return { name, current, next, error, canUpdateCatalog: Boolean(intent) };
    }
    if (scope === 'catalog') {
      if (!choice?.intent) throw Error(choice?.error || 'El precio del catálogo ha cambiado. Revisa la línea.');
      line.catalogPriceIntent = choice.intent;
    }
    if (entry.libraryId) line.libId = entry.libraryId;
    if (entry.line) entry.draft.lines[entry.index] = line;
    else entry.draft.lines.push(line);
    finish();
    return null;
  }

  async function saveLibrary(entry, fields) {
    requireActive(entry);
    if (!canView('biblioteca')) throw Error('La Biblioteca no está disponible para esta cuenta.');
    const line = CatalogUI.lineFromFields(entry.line, fields);
    const item = addDocumentLineToLibrary(line);
    const library = state.library;
    try { await persistEditorCopy(); }
    catch (error) {
      const index = library.indexOf(item);
      if (index >= 0) library.splice(index, 1);
      throw error;
    }
    if (entry.owner === fileViewIdentity()) cloudDirty();
    requireActive(entry);
    entry.libraryId = item.id;
  }

  function open(index) {
    if (active) {
      if (valid(active)) return true;
      close(false);
    }
    const draft = state.draft;
    if (!allowed(draft)) return false;
    if (index != null && (!Number.isInteger(index) || index < 0 || !draft.lines[index])) return false;
    const mount = window.ModernoProfileComponent?.mountDocumentLineSheet;
    if (!mount) {
      toast('No se pudo abrir la línea. Vuelve a intentarlo.');
      return false;
    }
    const line = index == null ? null : draft.lines[index];
    const host = document.createElement('div');
    host.className = 'document-action-sheet-host';
    host.dataset.documentLineEditor = '';
    let trigger = document.activeElement;
    while (trigger?.shadowRoot?.activeElement) trigger = trigger.shadowRoot.activeElement;
    const entry = {
      host, trigger, draft, kind: draft.kind, brand: draft.brand, lines: draft.lines, line, index,
      owner: fileViewIdentity(), baseline: JSON.stringify(line),
    };
    active = entry;
    document.body.append(host);
    const fail = () => queueMicrotask(() => {
      if (active !== entry) return;
      close();
      toast('No se pudo abrir la línea. Vuelve a intentarlo.');
    });
    const chapter = lineCap(line);
    const unit = line?.unit || 'ud';
    const chapters = [...new Set(catCats().concat(capGroups(draft.lines).map(group => group.cap)))].filter(name => name !== CAP_OTROS);
    const suppliers = [...new Set(byBrand(state.clients).filter(contact => ['Proveedor', 'Contratista', 'Técnico', 'Team'].includes(contact.type)).map(contact => contact.name))];
    try {
      entry.component = mount(host, fail);
      entry.component.update({
        kind: draft.kind, reference: draft.editRef || '', editing: !!line,
        chapters, suppliers, format: fmt, canSaveLibrary: canView('biblioteca'),
        units: UNITS.some(item => item[0] === unit) ? UNITS : [...UNITS, [unit, unitLabel(unit)]],
        initial: {
          name: line?.name || '', cap: chapter === CAP_OTROS ? '' : chapter, desc: lineDesc(line),
          qty: String(line?.qty ?? 1), unit, price: String(line ? line.price ?? '' : 0),
          cost: String(line?.cost ?? ''), provider: line?.provider || '',
        },
        onClose: () => { if (active === entry) close(); },
        onSave: (fields, scope) => save(entry, fields, scope),
        onSaveLibrary: fields => saveLibrary(entry, fields),
        onRemove: () => {
          requireActive(entry);
          if (!line) return;
          draft.lines.splice(index, 1);
          finish();
        },
      });
    } catch { fail(); }
    return true;
  }

  return { open, close, validate: () => { if (active && !valid(active)) close(false); } };
})();

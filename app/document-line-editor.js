/* Edit a budget line separately from the document until it is confirmed. */
window.ModernoDocumentLine = (() => {
  let active = null;

  function allowed(draft) {
    return draft?.kind === 'presupuesto' && state.draft === draft && draftEditing()
      && !_accessLoading && !['gestoria', 'contratista', 'cliente'].includes(_accessRole)
      && canView('presupuestos') && wsVisible(draft.brand);
  }

  function valid(entry) {
    return active === entry && entry.owner === fileViewIdentity() && allowed(entry.draft)
      && (!entry.line || entry.draft.lines[entry.index] === entry.line && JSON.stringify(entry.line) === entry.baseline);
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
    if (!valid(entry)) throw Error('Ha cambiado el presupuesto o la sesión. Vuelve a abrir la línea.');
  }

  function refresh() {
    if (document.querySelector('#view [data-document-editor]')) ModernoDocumentEditor.refresh();
    else render();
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
    close();
    queueMicrotask(refresh);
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
    entry.libraryId = item.id;
    if (entry.owner === fileViewIdentity()) cloudDirty();
  }

  function open(index) {
    if (active) return true;
    const draft = state.draft;
    const mount = window.ModernoProfileComponent?.mountDocumentLineSheet;
    if (!mount || !allowed(draft)) return false;
    const line = index == null ? null : draft.lines[index];
    if (index != null && !line) return false;
    const host = document.createElement('div');
    host.className = 'document-action-sheet-host';
    host.dataset.documentLineEditor = '';
    let trigger = document.activeElement;
    while (trigger?.shadowRoot?.activeElement) trigger = trigger.shadowRoot.activeElement;
    const entry = { host, trigger, draft, line, index, owner: fileViewIdentity(), baseline: JSON.stringify(line) };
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
        editing: !!line, chapters, suppliers, format: fmt, canSaveLibrary: canView('biblioteca'),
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
          close();
          queueMicrotask(refresh);
        },
      });
    } catch { fail(); }
    return true;
  }

  return { open, close, validate: () => { if (active && !valid(active)) close(false); } };
})();

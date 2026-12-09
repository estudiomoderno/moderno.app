/* One selector for the study's saved products/services and a quote project's purchase lists. */
var ModernoQuoteProducts = (() => {
  'use strict';
  const scope = () => JSON.stringify([ESTUDIO_ID, state.sessionUser?.id || state.sessionUser?.mail || state.sessionUser?.email, _accessRole, _accessAttempt, state.brandFilter]);
  const editable = draft => draft?.kind === 'presupuesto' && state.view === 'presupuestos' && draftEditing()
    && !_accessLoading && _accessRole === 'admin' && !state.portalAnon && canView('presupuestos') && wsVisible(draft.brand);
  const amount = value => value == null || String(value).trim() === '' || !Number.isFinite(Number(value)) ? null : Number(value);
  const codeOf = item => String(item.sku || item.code || '').trim();
  const nameOf = item => String(item.name || 'Partida sin nombre');
  const text = value => typeof value === 'string' ? value.trim() : '';
  const finishOf = item => text(item.finish) || text(item.capture?.fields?.finish?.value);
  const detailOf = item => [finishOf(item), text(item.material), text(item.color), text(item.dims), text(item.desc)]
    .filter((value, index, list) => value && list.indexOf(value) === index).join(' · ');
  const sourceProfile = () => ProjectQuotes.taxProfile(state.account, taxNames(state.account?.country || 'España')[0]);
  const titles = { library: 'Añadir desde biblioteca', project: 'Añadir fichas del proyecto' };
  let active = null;

  function projectChoices() {
    if (!canView('proyecto')) return [];
    const counts = new Map();
    for (const project of state.projects) {
      const id = String(project.id);
      counts.set(id, (counts.get(id) || 0) + 1);
    }
    return byBrand(state.projects.filter(p => !p.tpl && p.status !== 'Archivado' && wsVisible(p.brand)))
      .filter(p => p.id != null && counts.get(String(p.id)) === 1);
  }
  function linkedProject(draft) {
    if (draft.projectId == null || draft.projectId === '' || !canView('proyecto')) return null;
    const matches = state.projects.filter(p => String(p.id) === String(draft.projectId));
    return matches.length === 1 && !matches[0].tpl && wsVisible(matches[0].brand) ? matches[0] : null;
  }
  function libraryItems(draft) {
    if (!canView('biblioteca')) return [];
    const products = (state.library || []).filter(item => item && !item.archived && !item.hidden && !item.alt
      && (!item.brand || item.brand === 'both' || (item.brand === draft.brand && wsVisible(item.brand))));
    const services = canView('catalogo') ? ModernoCatalog.search(state.catalog, { brand: draft.brand }) : [];
    return [...products.map(item => ({ kind: 'product', item })), ...services.map(item => ({ kind: 'service', item }))];
  }
  function sourceMode(entry, currency) {
    if (entry.kind === 'service') return 'excluded';
    const { item } = entry, capture = item.capture;
    const mode = capture?.tax?.status;
    return item.review?.useSourcePrice && capture?.variant?.verified && capture.fields?.currency?.value === currency
      && amount(item.price) != null && amount(item.price) === amount(capture.fields?.price?.value)
      && ['included', 'excluded'].includes(mode) ? mode : null;
  }
  function inheritedTax(draft, project) {
    if (!project) return null;
    const lines = draft.lines.filter(line => line.source?.study === ESTUDIO_ID && line.source?.project === project.id);
    try { return ProjectQuotes.importPolicy({ lines }); } catch { return null; }
  }
  function dataEntry(kind, item, row, index, currency) {
    const qty = amount(kind === 'project' ? item.qty : item.qty ?? 1);
    const price = kind === 'service' ? ModernoCatalog.saleOf(item) : amount(item.price);
    const id = JSON.stringify([kind, item.id == null ? 'position' : 'id', String(item.id ?? index)]);
    return { kind, item, row, id, qty, price, mode: sourceMode({ kind, item }, currency) };
  }
  function entriesFor(ctx) {
    if (ctx.source === 'library') return libraryItems(ctx.draft).map(({ kind, item }, index) => dataEntry(kind, item, null, index, ctx.profile.currency));
    if (!ctx.project) return [];
    return ModernoSpec.rows(ctx.project).filter(row => !row.item.hidden && !row.item.alt)
      .map((row, index) => dataEntry('project', row.item, row, index, ctx.profile.currency));
  }
  function alreadyAdded(entry, draft, study, project) {
    if (entry.item.id == null) return false;
    const same = id => id != null && String(id) === String(entry.item.id);
    return draft.lines.some(line => {
      if (entry.kind === 'project') return line.source?.study === study && line.source?.project === project?.id && same(line.source?.item);
      if (entry.kind === 'product') return same(line.productSource?.id ?? line.libId);
      return !line.catalogSource?.variantCode && same(line.catalogSource?.id ?? line.catId);
    });
  }
  function publicEntry(entry, ctx, repeated) {
    const { kind, item, row, id, qty, price, mode } = entry;
    const disabled = repeated ? 'Identificador repetido' : alreadyAdded(entry, ctx.draft, ctx.study, ctx.project) ? 'Ya añadida'
      : kind !== 'project' && item.id == null ? 'Sin identificador'
      : qty == null || qty <= 0 ? 'Cantidad por revisar'
      : price == null || price < 0 ? 'Precio por revisar' : '';
    return {
      id, name: nameOf(item), reference: codeOf(item), description: detailOf(item), image: text(item.img),
      group: kind === 'project' ? String(row.room.name || 'Lista sin nombre') : String(item.cat || (kind === 'service' ? 'Servicios' : 'Productos')),
      groupId: kind === 'project' ? String(ctx.project.rooms.indexOf(row.room)) : '', qty: qty == null ? '—' : new Intl.NumberFormat(APP_LOCALE(), { maximumFractionDigits: 12 }).format(qty),
      unit: unitLabel(item.unit || 'ud'), price: price == null || price < 0 ? '—' : fmt(price), mode, disabled,
    };
  }
  function stamp(entry, includeId = true) {
    const { item, row } = entry;
    return JSON.stringify([entry.qty, entry.price, entry.mode, includeId ? item.id : null, nameOf(item), codeOf(item), detailOf(item), item.unit,
      item.cost, item.cat, item.img, item.url, item.plazo, item.supplier, row?.room.id, row?.room.name]);
  }
  function effectiveTax(entry, profile, fallback, inherited) {
    if (entry.mode) return ProjectQuotes.taxPolicy(profile, entry.mode);
    if (inherited) return inherited;
    if (!['included', 'excluded'].includes(fallback)) throw Error('Indica si los precios de origen incluyen el impuesto.');
    return ProjectQuotes.taxPolicy(profile, fallback);
  }
  function lineFor(entry, study, project, policy) {
    const { item, kind, row, qty, price } = entry;
    if (item.id == null || qty == null || qty <= 0 || price == null || price < 0) throw Error(`Revisa la identidad, cantidad y precio de ${nameOf(item)}.`);
    if (item.cost != null && item.cost !== '' && (amount(item.cost) == null || Number(item.cost) < 0)) throw Error(`Revisa el coste de ${nameOf(item)}.`);
    const description = detailOf(item), reference = codeOf(item);
    const snapshot = {
      name: nameOf(item), sku: reference, qty, unit: item.unit || 'ud', price, finish: finishOf(item),
      material: text(item.material), color: text(item.color), dims: text(item.dims), description: text(item.desc),
    };
    if (kind === 'project') {
      const line = ProjectQuotes.line(row, study, project.id, policy);
      return { ...line, desc: [reference, description].filter(Boolean).join(' · '), provider: text(item.supplier),
        source: { ...line.source, snapshot: { ...line.source.snapshot, finish: snapshot.finish, description: snapshot.description } } };
    }
    if (kind === 'service') {
      const line = ModernoCatalog.line(item, { unitPrice: price });
      return { ...line, qty, desc: description, catalogSource: { ...line.catalogSource, snapshot, tax: policy } };
    }
    return {
      name: snapshot.name, desc: [reference, description].filter(Boolean).join(' · '), cap: item.cat || 'Productos',
      qty, unit: snapshot.unit, price: ProjectQuotes.basePrice(price, policy), cost: amount(item.cost), provider: text(item.supplier),
      libId: item.id, productSource: { study, id: item.id, snapshot, tax: policy },
    };
  }
  function loadImage(element, source) {
    const parsed = document.createElement('template');
    parsed.innerHTML = '<img ' + fileImageAttrs(source) + '>';
    const image = parsed.content.firstElementChild;
    for (const attr of ['src', 'data-private-file']) if (image?.hasAttribute(attr)) element.setAttribute(attr, image.getAttribute(attr));
    return fileLoadImage(element);
  }
  function valid(ctx) {
    return active === ctx && ctx.host.isConnected && scope() === ctx.scope && state.draft === ctx.draft && editable(ctx.draft)
      && (ctx.source === 'library' || ctx.project === linkedProject(ctx.draft));
  }
  function cleanup(ctx, focus = true) {
    if (active !== ctx) return;
    active = null;
    queueMicrotask(() => {
      ctx.component?.unmount();
      ctx.host.remove();
      if (focus && !active && ctx.origin?.isConnected) ctx.origin.focus({ preventScroll: true });
    });
  }
  function refreshDraft() {
    if (document.querySelector('#view [data-document-editor]')) ModernoDocumentEditor.refresh();
    else render();
  }
  function chooseProject(ctx, id) {
    if (!valid(ctx) || ctx.source !== 'project' || ctx.project) throw Error('El presupuesto o el proyecto ha cambiado.');
    const project = projectChoices().find(item => String(item.id) === id);
    if (!project) throw Error('El proyecto ya no está disponible.');
    ctx.draft.projectId = project.id;
    ctx.project = project;
    refreshDraft();
    draw(ctx);
  }
  function draw(ctx) {
    const items = entriesFor(ctx), counts = new Map();
    for (const entry of items) counts.set(entry.id, (counts.get(entry.id) || 0) + 1);
    ctx.entries = new Map(items.filter(entry => counts.get(entry.id) === 1).map(entry => [entry.id, { entry, fingerprint: stamp(entry) }]));
    const projects = ctx.source === 'project' && !ctx.project ? projectChoices().map(item => ({ id: String(item.id), name: `${item.num || ''} ${item.name || ''}`.trim() })) : [];
    ctx.component.update({
      title: titles[ctx.source], source: ctx.source, project: ctx.project ? `${ctx.project.num || ''} ${ctx.project.name || ''}`.trim() : '', projects,
      rows: items.map(entry => publicEntry(entry, ctx, counts.get(entry.id) > 1)), taxName: ctx.profile.name, taxRate: ctx.profile.rate,
      inheritedMode: inheritedTax(ctx.draft, ctx.project)?.mode || null,
      onClose: () => { if (!ctx.busy) cleanup(ctx); }, loadImage,
      onProject: id => chooseProject(ctx, id), onAdd: (ids, mode) => add(ctx, ids, mode),
    });
  }
  async function add(ctx, ids, mode) {
    if (ctx.busy) return;
    if (!valid(ctx)) throw Error('El presupuesto o el estudio ha cambiado.');
    if (!Array.isArray(ids) || !ids.length || new Set(ids).size !== ids.length) throw Error('Revisa la selección de partidas.');
    if (JSON.stringify(ctx.profile) !== JSON.stringify(sourceProfile())) throw Error('La configuración fiscal ha cambiado. Vuelve a abrir la selección.');
    ctx.busy = true;
    try {
      const currentItems = entriesFor(ctx), selected = ids.map(id => {
        const previous = ctx.entries.get(id), matches = currentItems.filter(entry => entry.id === id);
        if (!previous || matches.length !== 1 || matches[0].item !== previous.entry.item || stamp(matches[0]) !== previous.fingerprint) {
          throw Error('Alguna partida cambió. Vuelve a abrir el selector para revisar sus datos.');
        }
        if (alreadyAdded(matches[0], ctx.draft, ctx.study, ctx.project)) throw Error('Una partida seleccionada ya está en el presupuesto.');
        return matches[0];
      });
      const inherited = inheritedTax(ctx.draft, ctx.project);
      const policies = selected.map(entry => effectiveTax(entry, ctx.profile, mode, inherited));
      const missingIdentity = selected.some(entry => entry.kind === 'project' && entry.item.id == null);
      if (missingIdentity) {
        const snapshots = selected.map(entry => stamp(entry, false));
        // Existing preparation assigns stable IDs only to legacy records that did not have one.
        specPrepare(ctx.project);
        persistNow();
        await cloudFlush();
        if (!valid(ctx) || sb && (_cloudBusy || _saveErr || _cloudHash.proyectos !== canon(CLOUD_BLOCKS.proyectos.get()))) {
          throw Error('Guarda los cambios del proyecto y vuelve a abrir el selector.');
        }
        const current = entriesFor(ctx);
        if (selected.some((entry, index) => !current.some(item => item.item === entry.item && item.row.room === entry.row.room
          && stamp(item, false) === snapshots[index]))) throw Error('Las fichas han cambiado.');
      }
      if (!valid(ctx) || JSON.stringify(ctx.profile) !== JSON.stringify(sourceProfile())
        || selected.some(entry => alreadyAdded(entry, ctx.draft, ctx.study, ctx.project))) throw Error('El presupuesto ha cambiado.');
      const lines = selected.map((entry, index) => lineFor(entry, ctx.study, ctx.project, policies[index]));
      ctx.draft.lines.push(...lines);
      cleanup(ctx);
      refreshDraft();
    } finally { ctx.busy = false; }
  }
  function open(source) {
    if (!Object.hasOwn(titles, source) || active) return;
    const draft = state.draft, mount = window.ModernoProfileComponent?.mountQuoteProductPicker;
    if (!editable(draft) || source === 'project' && !canView('proyecto') || source === 'library' && !canView('biblioteca')) return toast('Necesitas permiso para añadir partidas al presupuesto.');
    if (!mount) return toast('No se pudo abrir la selección de partidas. Vuelve a intentarlo.');
    const host = document.createElement('div'), focused = document.activeElement;
    host.dataset.quoteProductPicker = '';
    host.className = 'document-action-sheet-host';
    try {
      const ctx = { host, source, draft, study: ESTUDIO_ID, scope: scope(), project: source === 'project' ? linkedProject(draft) : null,
        origin: focused?.shadowRoot?.activeElement || focused, profile: sourceProfile(), busy: false };
      if (source === 'project' && draft.projectId != null && draft.projectId !== '' && !ctx.project) throw Error('El proyecto vinculado al presupuesto ya no está disponible.');
      document.body.append(host);
      active = ctx;
      ctx.component = mount(host, () => { cleanup(ctx); toast('No se pudo abrir la selección de partidas. Vuelve a intentarlo.'); });
      draw(ctx);
    } catch (error) {
      if (active?.host === host) cleanup(active);
      toast(error.message || 'No se pudo abrir la selección de partidas.');
    }
  }
  if (typeof document !== 'undefined') document.addEventListener('moderno:app-shell', () => { if (active && !valid(active)) cleanup(active, false); });
  return { open };
})();

/* Connect form-3 to the existing document state, actions and print permissions. */
window.ModernoDocumentEditor = (() => {
  let editor = null;
  let preview = null;
  let failed = false;
  const choices = new WeakMap();
  const text = value => String(value ?? '');
  const accessible = kind => !_accessLoading && !['gestoria', 'contratista', 'cliente'].includes(_accessRole)
    && canView(kind === 'factura' ? 'facturas' : 'presupuestos');
  const dateText = value => text(value).split('-').reverse().join('/');

  function measures(draft, saved = false) {
    let values = documentAmounts(draft);
    if (saved && Number.isFinite(draft.total) && Math.abs(values.total - draft.total) >= .005) {
      const alternate = documentAmounts(draft, !state.irpf);
      if (Math.abs(alternate.total - draft.total) < .005) values = alternate;
    }
    const invoice = draft.kind === 'factura';
    const rows = [{ label: 'Subtotal', amount: fmt(values.sub) }];
    if (draft.disc?.on) {
      rows.push({ label: 'Descuento (−' + draft.disc.pct + '%)', amount: '−' + fmt(values.discount) });
      rows.push({ label: 'Base', amount: fmt(values.base) });
    }
    if (draft.iva?.on) rows.push({ label: (state.account.taxName || 'IVA') + ' (' + draft.iva.pct + '%)', amount: fmt(values.iva) });
    if (values.withholdingOn) rows.push({ label: retLabel() + ' (−' + draft.irpf.pct + '%)', amount: '−' + fmt(values.irpf) });
    rows.push({ label: invoice ? 'Total' : 'Total estimado', amount: fmt(saved && Number.isFinite(draft.total) ? draft.total : values.total) });
    return rows;
  }

  function groups(draft) {
    const grouped = capGroups(draft.lines);
    const heading = grouped.some(group => group.cap !== CAP_OTROS);
    return grouped.map(group => ({
      label: group.cap, heading, closed: !!draft._capClosed?.[group.cap],
      hidden: group.idx.every(index => !lineOn(draft.lines[index])),
      subtotal: fmt(linesSum(group.idx.map(index => draft.lines[index]))),
      items: group.idx.map(index => {
        const line = draft.lines[index];
        return {
          index, name: text(line.name), detail: lineDesc(line), quantity: line.qty ?? 0,
          unit: unitLabel(line.unit), price: line.price ?? '', total: fmt((+line.qty || 0) * (+line.price || 0)),
          hidden: !lineOn(line), internal: [line.cost != null ? 'Coste ' + fmt(line.cost) + '/ud' : '', line.provider].filter(Boolean).join(' · '),
        };
      }),
    }));
  }

  function costs(draft) {
    const all = draft.lines.filter(lineOn);
    if (!all.some(line => line.cost != null)) return [];
    function summary(label, lines, total) {
      const withCost = lines.filter(line => line.cost != null);
      const sales = linesSum(lines);
      const matchedSales = linesSum(withCost);
      const cost = withCost.reduce((sum, line) => sum + line.qty * (+line.cost || 0), 0);
      const gain = matchedSales - cost;
      return {
        label, sales: fmt(sales), cost: total || cost ? fmt(cost) : '—',
        gain: total || cost ? fmt(gain) : '—',
        margin: matchedSales && (total || cost) ? Math.round(gain / matchedSales * 100) + ' %' : '—',
        missing: lines.length - withCost.length,
      };
    }
    return [...capGroups(draft.lines).map(group => summary(group.cap, group.idx.map(index => draft.lines[index]).filter(lineOn))),
      summary('Total', all, true)];
  }

  function formOptions(draft) {
    const invoice = draft.kind === 'factura';
    const customer = state.clients[draft.clientIdx];
    const customers = state.clients.flatMap((contact, index) =>
      contact === customer || contact.type === 'Cliente' && [draft.brand, 'both'].includes(contact.brand) || invoice && contact.type === 'Proveedor'
        ? [{ value: String(index), label: contact.name, detail: [contact.num, contact.city].filter(Boolean).join(' · ') }] : []);
    const projects = byBrand(state.projects.filter(item => !item.tpl && item.status !== 'Archivado'))
      .sort((a, b) => Number(b.client === customer?.name) - Number(a.client === customer?.name));
    const selected = state.projects.find(project => project.id === draft.projectId && wsVisible(project.brand));
    if (selected && !projects.includes(selected)) projects.unshift(selected);
    return {
      brands: wsOrder.filter(key => key === draft.brand || wsVisible(key)).map(key => ({ value: key, label: text(BRAND[key]?.name) })),
      customers,
      projects: projects.map(project => ({ value: String(project.id), label: project.num + ' ' + project.name, detail: project.client })),
    };
  }

  function updateField(draft, field, value) {
    if (field === 'brand') {
      if (value === draft.brand || !wsVisible(value)) return;
      draft.brand = value;
      draft.clientIdx = -1;
      draft.lines = [];
    } else if (field === 'customer') {
      if (!value) draft.clientIdx = -1;
      else {
        const index = Number(value);
        const contact = state.clients[index];
        if (!formOptions(draft).customers.some(option => option.value === value) || !contact) return;
        draft.clientIdx = index;
        if (!draft.projectId) {
          const projects = state.projects.filter(project => !project.tpl && project.status !== 'Archivado'
            && wsVisible(project.brand) && project.client === contact.name);
          if (projects.length === 1) draft.projectId = projects[0].id;
        }
      }
    } else if (field === 'project') {
      if (!value) draft.projectId = null;
      else {
        const project = byBrand(state.projects).find(item => String(item.id) === value && !item.tpl && item.status !== 'Archivado' && wsVisible(item.brand));
        if (!project) return;
        draft.projectId = project.id;
        if (draft.clientIdx < 0 && project.client) {
          const index = state.clients.findIndex(contact => contact.name === project.client);
          if (index >= 0) draft.clientIdx = index;
        }
      }
    } else if (field === 'number') draft.num = Math.max(1, Math.floor(value));
    else if (field === 'date') draft.date = value;
    else if (field === 'end') draft[draft.kind === 'factura' ? 'due' : 'validUntil'] = value;
    else if (field === 'legend' || field === 'capSummary') draft[field] = value;
    else {
      const [operation, key] = field.split(':');
      if (['iva', 'irpf', 'disc'].includes(key) && draft[key]) {
        if (operation === 'toggle') draft[key].on = value;
        if (operation === 'percent') draft[key].pct = value;
      } else if (['price', 'qty'].includes(operation) && draft.lines[key]) {
        const line = draft.lines[key];
        if (line[operation] === value || line[operation] !== '' && line[operation] != null && +line[operation] === value) return;
        line[operation] = value;
        if (operation === 'price') delete line.catalogPriceIntent;
      }
    }
    refresh();
  }

  function saveActiveDraft(draft) {
    const template = choices.get(draft) || window.ModernoDocumentPdf?.templates[0].value || 'minimalista';
    const saved = saveDoc();
    if (saved) choices.set(saved, template);
  }

  function documentAction(draft, action, value) {
    if (action === 'back') {
      const view = draft.kind === 'factura' ? 'facturas' : 'presupuestos';
      const leave = () => { state.fView = state.qView = null; state.draft = null; render(); };
      if (draftDirty()) draftExitModal(view, null, leave);
      else leave();
      return;
    }
    if (action === 'preview') return openPreview(draft.kind);
    if (action === 'save') return saveActiveDraft(draft);
    if (action === 'draft') {
      draft._draftId = draftSave();
      draftTrack(draft);
      toast('Guardado como borrador');
      return refresh();
    }
    if (action === 'due30') {
      const date = new Date(draft.date);
      date.setDate(date.getDate() + 30);
      return updateField(draft, 'end', date.toISOString().slice(0, 10));
    }
    if (action === 'addLine') {
      draft.lines.push({ name: '', qty: 1, unit: 'ud', price: 0 });
      return lineEditModal(draft.lines.length - 1, true);
    }
    if (action === 'removeLine' && draft.lines[value]) { draft.lines.splice(value, 1); return refresh(); }
    const actions = {
      catalog: catPickModal, library: libPickModal, projectItems: ProjectQuotes.open, editCustomer: draftEditClient,
      createCustomer: () => { state.afterClient = 'draft'; clientModal(-1, 'Cliente'); },
      collaborators: provSummaryModal, hideLine: lineToggleHidden, editLine: lineEditModal,
      toggleChapter: capToggle, hideChapter: capToggleHidden,
      openChapters: () => capToggleAll(true), closeChapters: () => capToggleAll(false),
    };
    if (Object.hasOwn(actions, action)) actions[action](value);
  }

  function refresh() {
    const slot = document.querySelector('#view [data-document-editor]');
    if (!slot || failed || !state.draft || !accessible(state.draft.kind)) {
      if (editor) editor.component.unmount();
      editor = null;
      return;
    }
    const draft = state.draft;
    if (editor?.draft !== draft) {
      if (editor) editor.component.unmount();
      const host = document.createElement('div');
      host.className = 'document-editor-host';
      slot.append(host);
      editor = { host, draft, component: ModernoProfileComponent.mountDocumentForm(host, () => {
        failed = true;
        queueMicrotask(render);
      }) };
    } else if (editor.host.parentElement !== slot) slot.append(editor.host);
    const brand = BRAND[draft.brand];
    const invoice = draft.kind === 'factura';
    const saved = draft.editRef && (invoice ? state.invoices : state.quotes).find(doc => doc.ref === draft.editRef && doc.brand === draft.brand);
    const status = !saved ? 'Borrador' : invoice ? 'Guardada' : QST[saved.status || 'pend']?.[0] || 'Pendiente';
    const usable = () => state.draft === draft && accessible(draft.kind) && editor?.host.isConnected;
    editor.component.update({
      invoice, status, reference: documentReference(draft), title: draft.editRef ? 'Editando ' + draft.editRef : invoice ? 'Nueva factura' : 'Nuevo presupuesto',
      series: serie(invoice), brand: draft.brand, issuer: state.emitter.name || state.account.name,
      emitterTaxId: state.emitter.nif, payment: ModernoSettingsCore.paymentIban(state.account, state.emitter, draft),
      customer: draft.clientIdx >= 0 ? String(draft.clientIdx) : '', project: text(draft.projectId),
      number: draft.num, date: draft.date, endDate: text(invoice ? draft.due : draft.validUntil),
      legend: text(draft.legend), chapterSummary: !!draft.capSummary,
      chapters: groups(draft), summary: measures(draft), costs: costs(draft),
      adjustments: [['disc', 'Descuento'], ['iva', state.account.taxName || 'IVA'], ...(state.irpf ? [['irpf', retLabel()]] : [])]
        .map(([id, label]) => ({ id, label, on: !!draft[id]?.on, percent: draft[id]?.pct ?? 0 })),
      ...formOptions(draft),
      onField: (field, value) => { if (usable()) updateField(draft, field, value); },
      onAction: (action, value) => { if (usable()) documentAction(draft, action, value); },
      onDropLine: (source, destination) => { if (usable()) moveDocumentLine(source, destination); },
    });
    slot.setAttribute('aria-label', brand?.name || (invoice ? 'Factura' : 'Presupuesto'));
  }

  function pdfModel(source, kind, saved) {
    const doc = { ...source, kind, lines: (source.lines || []).map(line => ({
      name: line.name ?? line.c ?? line.concept ?? '', qty: line.qty ?? line.q, price: line.price ?? line.p,
      desc: line.desc ?? line.d, cap: line.cap, unit: line.unit, catId: line.catId, hidden: line.hidden,
    })) };
    const invoice = kind === 'factura';
    const account = state.emitter;
    const indexed = state.clients[source.clientIdx];
    const client = (!saved || indexed?.name === source.client ? indexed : null)
      || state.clients.find(contact => contact.name === source.client && [source.brand, 'both'].includes(contact.brand));
    const asParty = (record, name) => ({
      name, details: [record?.addr, [record?.cp, record?.city, record?.country].filter(Boolean).join(' · '), record?.nif && 'NIF/CIF ' + record.nif],
    });
    return {
      kind: invoice ? 'Factura' : 'Presupuesto',
      reference: saved ? source.ref : documentReference(doc),
      brand: BRAND[doc.brand]?.name || account.name || state.account.name || 'Estudio',
      issuer: asParty(account, account.name || state.account.name),
      recipient: asParty(client, client?.fiscal || client?.name || source.client || 'Sin destinatario'),
      dates: [{ label: 'Emisión', value: dateText(doc.date) }, { label: invoice ? 'Vencimiento' : 'Válido hasta', value: dateText(invoice ? doc.due : doc.validUntil) }],
      chapters: groups(doc).map(chapter => ({
        ...chapter, items: chapter.items.filter(item => !item.hidden).map(item => ({
          ...item, price: fmt(item.price), quantity: item.quantity + ' ' + item.unit,
        })),
      })).filter(chapter => chapter.items.length),
      chapterSummary: doc.capSummary, summary: measures(doc, saved),
      payment: ModernoSettingsCore.paymentIban(state.account, account, doc), legend: text(doc.legend), phone: text(account.phone),
    };
  }

  async function buildLogo(source) {
    const logo = state.logos?.[source.brand];
    if (!logo) return null;
    const container = document.createElement('div');
    container.innerHTML = '<img ' + documentBrandImageAttrs(logo, source.brand, 44) + '>';
    const image = container.firstElementChild;
    try {
      await Promise.race([
        fileLoadImage(image, true),
        new Promise((_, reject) => setTimeout(reject, 10000)),
      ]);
      return image;
    } catch { return null; }
  }

  function closePreview() {
    const previous = preview;
    preview = null;
    if (!previous) return;
    previous.resize.disconnect();
    mb.removeEventListener('keydown', previous.onKey);
    previous.controls.unmount();
  }

  function updateControls(ctx, busy) {
    ctx.controls.update({
      options: ctx.options, template: ctx.template, busy,
      onChange: value => {
        if (preview !== ctx || !ctx.options.some(option => option.value === value)) return;
        ctx.template = value;
        choices.set(ctx.source, value);
        preparePreview(ctx);
      },
      onClose: () => {
        closeModal();
        if (ctx.trigger?.isConnected) ctx.trigger.focus({ preventScroll: true });
      },
      saveLabel: ctx.kind === 'factura' ? 'Guardar factura' : 'Guardar presupuesto',
      onSave: ctx.saved ? undefined : () => {
        if (preview !== ctx || !ctx.valid() || !ctx.ready || ctx.printing) return;
        closeModal();
        saveActiveDraft(ctx.source);
      },
      onDownload: async () => {
        if (preview !== ctx || !ctx.valid() || !ctx.ready || ctx.printing) return;
        ctx.printing = true;
        updateControls(ctx, true);
        const zone = document.getElementById('printZone');
        zone.replaceChildren(...Array.from(ctx.pages.children, frame => {
          const copy = frame.firstElementChild.cloneNode(true);
          copy.style.removeProperty('transform');
          return copy;
        }));
        try { await printAs(ctx.title); }
        finally {
          ctx.printing = false;
          if (preview === ctx) updateControls(ctx, false);
        }
      },
    });
  }

  async function preparePreview(ctx) {
    const revision = ++ctx.revision;
    const variant = ctx.template;
    ctx.ready = false;
    ctx.pages.hidden = true;
    ctx.status.textContent = 'Preparando el documento…';
    updateControls(ctx, true);
    try {
      await document.fonts?.ready;
      const logo = variant === 'anterior' ? null : await ctx.logo;
      if (preview !== ctx || revision !== ctx.revision || !ctx.valid()) return;
      const sheetContents = document.createElement('template');
      if (variant === 'anterior') sheetContents.innerHTML = legacySavedDocumentPages(ctx.source, ctx.kind);
      else sheetContents.content.append(ModernoDocumentPdf.render(pdfModel(ctx.source, ctx.kind, ctx.saved), variant, logo));
      const sheets = Array.from(sheetContents.content.children).map(sheet => {
        const frame = document.createElement('div');
        frame.className = 'document-preview-sheet';
        frame.append(sheet);
        return frame;
      });
      if (!sheets.length) throw Error('Documento no disponible');
      ctx.pages.replaceChildren(...sheets);
      ctx.pages.hidden = false;
      ctx.fit();
      ctx.status.textContent = '';
      ctx.ready = true;
      updateControls(ctx, false);
    } catch {
      if (preview === ctx && revision === ctx.revision) ctx.status.textContent = 'No se pudo preparar la vista previa. Prueba otro diseño o vuelve a abrir el documento.';
    }
  }

  function openPreview(kind, savedDocument = null) {
    const source = savedDocument || state.draft;
    if (!source || !accessible(kind) || savedDocument && !wsVisible(source.brand)) return;
    const available = typeof window.ModernoProfileComponent?.mountDocumentPreview === 'function';
    if (!available || !window.ModernoDocumentPdf) return savedDocument
      ? printLegacySavedDocument(source, kind) : printDoc();
    const trigger = document.activeElement?.shadowRoot?.activeElement || document.activeElement;
    const options = [...ModernoDocumentPdf.templates];
    if (savedDocument) options.unshift({ value: 'anterior', label: 'Diseño anterior' });
    const identity = fileViewIdentity();
    const valid = () => identity === fileViewIdentity() && accessible(kind)
      && (savedDocument ? (kind === 'factura' ? state.invoices : state.quotes).includes(source) && wsVisible(source.brand) : state.draft === source);
    const title = (kind === 'factura' ? 'Factura ' : 'Presupuesto ') + (savedDocument ? source.ref : documentReference(source));
    modal('<section class="document-preview"><header><h3>Vista previa · ' + ModernoDaily.escape(title) + '</h3>'
      + '<div class="document-preview-controls"></div></header><div class="document-preview-scroll">'
      + '<p class="document-preview-status" role="status"></p><div class="document-preview-pages" hidden></div></div></section>');
    const scroll = mb.querySelector('.document-preview-scroll');
    const controlHost = mb.querySelector('.document-preview-controls');
    const onKey = event => {
      if (event.key !== 'Tab') return;
      event.stopPropagation();
      const root = controlHost.shadowRoot;
      const controls = Array.from(root?.querySelectorAll('button:not([disabled])') || [])
        .filter(button => button.getClientRects().length && button.tabIndex >= 0);
      if (!controls.length) { event.preventDefault(); return; }
      const active = root.activeElement;
      const first = controls[0];
      const last = controls.at(-1);
      if (event.shiftKey ? !active || active === first : !active || active === last) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    };
    mb.addEventListener('keydown', onKey);
    const pages = mb.querySelector('.document-preview-pages');
    const fit = () => {
      const available = scroll.clientWidth - 2 * (parseFloat(getComputedStyle(scroll).paddingInlineStart) || 0);
      for (const frame of pages.children) {
        const sheet = frame.firstElementChild;
        const scale = sheet.offsetWidth ? Math.min(1, Math.max(0.1, available / sheet.offsetWidth)) : 1;
        frame.style.width = Math.floor(sheet.offsetWidth * scale) + 'px';
        frame.style.height = Math.ceil(sheet.offsetHeight * scale) + 'px';
        sheet.style.transform = 'scale(' + scale + ')';
      }
    };
    const resize = new ResizeObserver(fit);
    resize.observe(scroll);
    const ctx = {
      source, kind, title, valid, options, saved: !!savedDocument, pages, fit, resize, onKey, trigger,
      template: choices.get(source) || options[0].value, logo: buildLogo(source), revision: 0,
      status: mb.querySelector('.document-preview-status'),
      controls: ModernoProfileComponent.mountDocumentPreview(controlHost, () => {
        if (preview === ctx) ctx.status.textContent = 'No se pudo cargar el selector de diseños.';
      }),
    };
    preview = ctx;
    preparePreview(ctx);
  }

  return {
    available: () => !failed && typeof window.ModernoProfileComponent?.mountDocumentForm === 'function',
    refresh, openPreview, closePreview,
  };
})();
if (document.querySelector('#view .finance-document-editor')) render();

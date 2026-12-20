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
      templates: window.ModernoDocumentPdf?.templates || [],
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
    persistSoon();
    refresh();
  }

  function saveActiveDraft(draft) {
    const template = choices.get(draft) || window.ModernoDocumentPdf?.templates[0].value || 'minimalista';
    const saved = saveDoc();
    if (saved) choices.set(saved, template);
  }

  function documentAction(draft, action, value) {
    if (action === 'template') {
      if (!window.ModernoDocumentPdf?.templates.some(option => option.value === value)) return;
      choices.set(draft, value);
      return refresh();
    }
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
      return refresh();
    }
    if (action === 'due30') {
      const date = new Date(draft.date);
      date.setDate(date.getDate() + 30);
      return updateField(draft, 'end', date.toISOString().slice(0, 10));
    }
    if (action === 'addLine') return addManualDocumentLine();
    if (action === 'removeLine' && draft.lines[value]) { draft.lines.splice(value, 1); return refresh(); }
    if (draft.kind === 'presupuesto' && (action === 'library' || action === 'projectItems')) {
      return ModernoQuoteProducts.open(action === 'library' ? 'library' : 'project');
    }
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
    window.ModernoDocumentLine?.validate();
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
      number: draft.num, date: text(draft.date), endDate: text(invoice ? draft.due : draft.validUntil),
      ...budgetDateErrors(draft),
      legend: text(draft.legend), chapterSummary: !!draft.capSummary,
      chapters: groups(draft), summary: measures(draft), costs: costs(draft),
      adjustments: [['disc', 'Descuento'], ['iva', state.account.taxName || 'IVA'], ...(state.irpf ? [['irpf', retLabel()]] : [])]
        .map(([id, label]) => ({ id, label, on: !!draft[id]?.on, percent: draft[id]?.pct ?? 0 })),
      ...formOptions(draft),
      template: choices.get(draft) || window.ModernoDocumentPdf?.templates[0].value || 'minimalista',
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
    const project = state.projects.find(item => String(item.id) === String(doc.projectId ?? doc.pid) && wsVisible(item.brand));
    return {
      project: project?.name,
      kind: invoice ? 'Factura' : 'Presupuesto',
      reference: saved ? source.ref : documentReference(doc),
      brand: BRAND[doc.brand]?.name || account.name || state.account.name || 'Estudio',
      issuer: asParty(account, account.name || state.account.name),
      recipient: asParty(client, client?.fiscal || client?.name || source.client || 'Sin destinatario'),
      dates: [{ label: invoice ? 'Emisión' : 'Fecha de emisión', value: dateText(doc.date) }, { label: invoice ? 'Vencimiento' : 'Válido hasta', value: dateText(invoice ? doc.due : doc.validUntil) }],
      chapters: groups(doc).map(chapter => ({
        ...chapter, items: chapter.items.filter(item => !item.hidden).map(item => {
          const content = { name: item.name, detail: item.detail };
          if (descriptiveQuoteLine(kind, doc.lines[item.index])) return content;
          return { ...content, price: fmt(item.price), quantity: item.quantity + ' ' + item.unit, total: item.total };
        }),
      })).filter(chapter => chapter.items.length),
      chapterSummary: doc.capSummary, summary: measures(doc, saved),
      payment: ModernoSettingsCore.paymentIban(state.account, account, doc), legend: text(doc.legend), phone: text(account.phone),
    };
  }

  async function loadPdfImage(image) {
    try {
      const src = image.getAttribute('src');
      if (image.dataset.privateFile || src && new URL(src, location.href).origin !== location.origin && !src.startsWith('data:')) {
        image.crossOrigin = 'anonymous';
      }
      let timeout;
      try {
        await Promise.race([
          fileLoadImage(image),
          new Promise((_, reject) => { timeout = setTimeout(() => reject(Error('Imagen no disponible')), 12000); }),
        ]);
      } finally { clearTimeout(timeout); }
    } catch (error) {
      if (image.hasAttribute('data-document-brand')) documentBrandFallback(image);
      else throw error;
    }
  }

  async function buildLogo(source) {
    const logo = state.logos?.[source.brand];
    if (!logo) return null;
    const container = document.createElement('div');
    container.className = 'document-pdf-probe';
    container.innerHTML = '<img ' + documentBrandImageAttrs(logo, source.brand, 44) + '>';
    document.body.append(container);
    try {
      const image = container.firstElementChild;
      await loadPdfImage(image);
      if (!image.naturalWidth) return null;
      image.removeAttribute('data-private-file');
      return image;
    } finally { container.remove(); }
  }

  function release(artifact) {
    if (!artifact) return;
    URL.revokeObjectURL(artifact.url);
    artifact.task.destroy().catch(() => {});
  }

  function closePreview(restoreFocus = true) {
    const ctx = preview;
    preview = null;
    if (!ctx) return;
    ctx.attempt?.controller.abort();
    ctx.attempt?.task?.destroy().catch(() => {});
    ctx.host.remove();
    queueMicrotask(() => {
      ctx.component.unmount();
      release(ctx.artifact);
      if (restoreFocus && ctx.trigger?.isConnected && !document.querySelector('.overlay.open')) {
        ctx.trigger.focus({ preventScroll: true });
      }
      setTimeout(() => { try { _rtFlushRerender(); } catch {} }, 60);
    });
  }

  function viewerAllowed(ctx, artifact = ctx.artifact) {
    return preview === ctx && ctx.valid() && !!artifact && ctx.artifact === artifact;
  }

  function downloadPdf(ctx) {
    if (!viewerAllowed(ctx)) return;
    const link = document.createElement('a');
    link.href = ctx.artifact.url;
    link.download = ctx.artifact.file.name;
    document.body.append(link);
    link.click();
    link.remove();
  }

  async function sharePdf(ctx) {
    if (!viewerAllowed(ctx)) return false;
    try {
      await navigator.share({ files: [ctx.artifact.file], title: ctx.title });
      return true;
    } catch (error) { return error.name === 'AbortError'; }
  }

  async function printPdf(ctx) {
    const artifact = ctx.artifact;
    if (!viewerAllowed(ctx, artifact) || ctx.printing) return false;
    ctx.printing = true;
    const zone = document.getElementById('printZone');
    const pages = [];
    const urls = [];
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    try {
      for (let i = 1; i <= artifact.pdf.numPages; i++) {
        const page = await artifact.pdf.getPage(i);
        if (!viewerAllowed(ctx, artifact)) return false;
        const viewport = page.getViewport({ scale: 2.5 });
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await page.render({ canvas, canvasContext: context, viewport, background: '#fff' }).promise;
        const image = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'));
        if (!image || !viewerAllowed(ctx, artifact)) return false;
        const url = URL.createObjectURL(image);
        urls.push(url);
        const sheet = document.createElement('img');
        sheet.alt = 'Página ' + i;
        sheet.className = 'document-pdf-print-page';
        if (ctx.local && viewport.width > viewport.height) sheet.classList.add('document-pdf-print-landscape');
        sheet.src = url;
        pages.push(sheet);
      }
      if (!viewerAllowed(ctx, artifact)) return false;
      zone.replaceChildren(...pages);
      return await printAs(ctx.title);
    } finally {
      canvas.width = canvas.height = 0;
      for (const page of pages) page.remove();
      for (const url of urls) URL.revokeObjectURL(url);
      ctx.printing = false;
    }
  }

  function editInViewer(ctx) {
    if (preview !== ctx || !ctx.valid() || ctx.printing) return;
    closePreview();
    const edit = () => {
      if (!ctx.valid()) return;
      const documents = ctx.kind === 'factura' ? state.invoices : state.quotes;
      loadDoc(documents.indexOf(ctx.source), ctx.kind);
    };
    if (draftEditing() && draftDirty()) draftExitModal(state.view, undefined, edit);
    else edit();
  }

  function updateViewer(ctx) {
    const { artifact } = ctx;
    let canShare = false;
    try {
      canShare = !!artifact && typeof navigator.share === 'function' && !!navigator.canShare?.({ files: [artifact.file] });
    } catch { /* The browser rejected file sharing. */ }
    ctx.component.update({
      title: ctx.title, artifact, loading: !artifact && !ctx.error,
      status: ctx.notice, error: ctx.error,
      onRetry: ctx.error ? () => {
        if (ctx.attempt || !ctx.valid()) return;
        ctx.retry = '&retry=' + Date.now();
        preparePreview(ctx);
      } : undefined,
      onClose: () => closePreview(),
      onEdit: ctx.local ? () => closePreview() : ctx.editable ? () => editInViewer(ctx) : undefined,
      onDownload: () => downloadPdf(ctx),
      onPrint: () => printPdf(ctx),
      onShare: canShare ? () => sharePdf(ctx) : undefined,
      onRemove: ctx.onRemove && (() => {
        if (preview !== ctx || !ctx.valid() || ctx.printing) return;
        closePreview();
        ctx.onRemove();
      }),
      onFallback: ctx.fallback && ctx.error ? () => {
        if (preview !== ctx || !ctx.valid()) return;
        closePreview(false);
        queueMicrotask(() => { if (ctx.valid()) ctx.fallback(); });
      } : undefined,
    });
  }

  async function preparePreview(ctx) {
    if (preview !== ctx || !ctx.valid() || ctx.attempt) return;
    const attempt = { controller: new AbortController(), task: null };
    ctx.attempt = attempt;
    const signal = attempt.controller.signal;
    const active = () => preview === ctx && ctx.attempt === attempt && ctx.valid() && !signal.aborted;
    const variant = ctx.template;
    const retry = ctx.retry || '';
    ctx.error = '';
    updateViewer(ctx);

    async function prepare() {
      const [reader, blob] = await Promise.all([
        import('/brand/document-pdf/pdf.js?v=6.5.438' + retry),
        ctx.build(active, variant, signal, retry),
      ]);
      if (!active() || !blob) return null;
      const data = new Uint8Array(await blob.arrayBuffer());
      if (!active()) return null;

      reader.GlobalWorkerOptions.workerSrc = '/brand/document-pdf/pdf.worker.js?v=6.5.438' + retry;
      attempt.task = reader.getDocument({
        data, isEvalSupported: false, enableXfa: false,
        useSystemFonts: !!ctx.attachment,
        ...ctx.attachment && { standardFontDataUrl: '/brand/document-pdf/standard_fonts/', cMapUrl: '/brand/document-pdf/cmaps/',
          cMapPacked: true, wasmUrl: '/brand/document-pdf/wasm/', iccUrl: '/brand/document-pdf/iccs/' },
      });
      const pdf = await attempt.task.promise;
      if (!active()) return null;
      const size = (await pdf.getPage(1)).getViewport({ scale: 1 });
      const pageSizes = ctx.attachment
        ? await Promise.all(Array.from({ length: pdf.numPages }, (_, index) =>
          pdf.getPage(index + 1).then(page => page.getViewport({ scale: 1 })))) : null;
      const file = new File([blob], ctx.filename || ctx.title.replace(/[\\/:*?"<>|]+/g, '-') + '.pdf', { type: blob.type });
      return { pdf, size, pageSizes, file, task: attempt.task, TextLayer: reader.TextLayer };
    }

    let timer;
    let retryWithMinimalista = false;
    try {
      const artifact = await Promise.race([
        prepare(),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(Error('Tiempo de preparación agotado')), 60000);
        }),
      ]);
      if (!active() || !artifact) return;
      ctx.artifact = { ...artifact, url: URL.createObjectURL(artifact.file) };
      attempt.task = null;
      if (ctx.source) choices.set(ctx.source, variant);
      updateViewer(ctx);
      if (ctx.initialAction) {
        const action = ctx.initialAction;
        ctx.initialAction = null;
        if (action === 'download') downloadPdf(ctx);
        if (action === 'print') printPdf(ctx).catch(() => toast('No se pudo imprimir el PDF.'));
      }
    } catch (error) {
      if (!active()) return;
      if (variant === 'anterior' && error.name === 'LegacyPageOverflow') {
        ctx.template = 'minimalista';
        ctx.notice = 'El diseño anterior supera el área imprimible. Se ha aplicado Minimalista para conservar todo el contenido.';
        retryWithMinimalista = true;
      } else {
        ctx.error = 'No se pudo preparar el PDF.';
        updateViewer(ctx);
      }
    } finally {
      clearTimeout(timer);
      attempt.controller.abort();
      attempt.task?.destroy().catch(() => {});
      if (ctx.attempt === attempt) ctx.attempt = null;
    }
    if (retryWithMinimalista) preparePreview(ctx);
  }

  function viewerAvailable() {
    return typeof window.ModernoProfileComponent?.mountDocumentPdfViewer === 'function';
  }

  function showViewer(spec) {
    if (spec.source && preview?.source === spec.source && preview.valid()) return;
    const trigger = document.activeElement?.shadowRoot?.activeElement || document.activeElement;
    if (ov.classList.contains('open')) closeModal();
    else closePreview(false);
    const host = document.createElement('div');
    host.dataset.documentPdfViewer = '';
    document.body.append(host);
    const ctx = { ...spec, host, trigger };
    ctx.component = ModernoProfileComponent.mountDocumentPdfViewer(host, () => {
      if (preview !== ctx) return;
      closePreview();
      toast('No se pudo abrir el visor PDF');
    });
    preview = ctx;
    preparePreview(ctx);
  }

  function documentBuilder(source, kind, savedDocument, title) {
    let brandImage;
    async function build(active, variant, _signal, retry) {
      const [writer] = await Promise.all([import('/brand/document-pdf/writer.js?v=20261201' + retry), document.fonts?.ready]);
      if (!active()) return null;
      const sheets = document.createElement('template');
      if (variant === 'anterior') {
        const paper = savedDocument ? null : document.querySelector('#view #paper');
        sheets.innerHTML = savedDocument ? legacySavedDocumentPages(source, kind)
          : paper ? paginatePaper(paper, ModernoDaily.escape(title), source.brand) : '';
      } else {
        const logo = await (brandImage ??= buildLogo(source));
        if (!active()) return null;
        sheets.content.append(ModernoDocumentPdf.render(pdfModel(source, kind, !!savedDocument), variant, logo));
      }
      if (!sheets.content.children.length) throw Error('Documento no disponible');
      return writer.makeDocumentPdf([...sheets.content.children], title, loadPdfImage, active);
    }
    return build;
  }

  async function buildSavedPdf(kind, source, current) {
    const identity = fileViewIdentity();
    const active = () => current() && identity === fileViewIdentity() && accessible(kind) &&
      wsVisible(source.brand) && (kind === 'factura' ? state.invoices : state.quotes).includes(source);
    if (!active()) throw Error('El documento ya no está disponible.');
    const title = (kind === 'factura' ? 'Factura ' : 'Presupuesto ') + source.ref;
    const build = documentBuilder(source, kind, source, title);
    const variant = choices.get(source) || 'anterior';
    try { return await build(active, variant, undefined, ''); }
    catch (error) {
      if (variant !== 'anterior' || error.name !== 'LegacyPageOverflow') throw error;
      return build(active, 'minimalista', undefined, '');
    }
  }

  function openPreview(kind, savedDocument = null, context = {}) {
    const source = savedDocument || state.draft;
    if (!source || !accessible(kind) || savedDocument && !wsVisible(source.brand) || !savedDocument && source.kind !== kind) return false;
    if (!savedDocument) {
      const { dateError, endDateError } = budgetDateErrors(source);
      if (dateError || endDateError) {
        toast(dateError || endDateError);
        return true;
      }
    }
    const identity = fileViewIdentity();
    const valid = () => identity === fileViewIdentity() && accessible(kind) && (!context.valid || context.valid())
      && (savedDocument ? (kind === 'factura' ? state.invoices : state.quotes).includes(source) && wsVisible(source.brand) : state.draft === source);
    if (!valid()) return false;
    if (!viewerAvailable()) {
      if (!context.readOnly) toast('No se pudo abrir el visor PDF. Vuelve a pulsar Vista previa.');
      return false;
    }
    const template = choices.get(source) || (savedDocument || document.querySelector('#view #paper') ? 'anterior' : 'minimalista');
    const title = (kind === 'factura' ? 'Factura ' : 'Presupuesto ') + (savedDocument ? source.ref : documentReference(source));
    const build = documentBuilder(source, kind, savedDocument, title);
    showViewer({ source, kind, title, valid, build, template, editable: !!savedDocument && !context.readOnly });
    return true;
  }

  function openAttachment({ url, title, filename, valid: stillCurrent, onRemove, fallback }) {
    if (!viewerAvailable() || !stillCurrent()) return false;
    const identity = fileViewIdentity();
    const valid = () => identity === fileViewIdentity() && stillCurrent();
    async function build(active, _variant, signal) {
      let blob;
      const inline = url.match(/^data:application\/(?:pdf|octet-stream);base64,([a-z0-9+/=\r\n]+)$/i);
      if (inline) blob = new Blob([Uint8Array.from(atob(inline[1]), character => character.charCodeAt(0))], { type: 'application/pdf' });
      else {
        const source = new URL(url, location.origin);
        if (source.origin !== location.origin && source.protocol !== 'https:') throw Error('Archivo no disponible');
        const response = await fetch(source.href, { credentials: 'omit', cache: 'no-store', referrerPolicy: 'no-referrer', signal });
        if (!response.ok) throw Error('Archivo no disponible');
        blob = (await response.blob()).slice(0, undefined, 'application/pdf');
      }
      return active() ? blob : null;
    }
    showViewer({ title, filename, valid, build, attachment: true, onRemove, fallback });
    return true;
  }

  function openLocalPdf({ source, title, valid: stillCurrent, generate, action }) {
    if (!viewerAvailable() || !stillCurrent()) return false;
    const identity = fileViewIdentity();
    const valid = () => identity === fileViewIdentity() && stillCurrent();
    showViewer({
      source, title, valid, local: true, attachment: true, initialAction: action,
      notice: action === 'share' ? 'Puedes compartir el archivo desde la barra del visor si el dispositivo lo admite.' : undefined,
      build: async active => {
        const blob = await generate();
        return active() ? blob : null;
      },
    });
    return true;
  }

  return {
    available: () => !failed && typeof window.ModernoProfileComponent?.mountDocumentForm === 'function',
    refresh, openPreview, openAttachment, openLocalPdf, closePreview, buildSavedPdf,
    validatePreview() { if (preview && !preview.valid()) closePreview(false); },
  };
})();
if (document.querySelector('#view .finance-document-editor')) render();

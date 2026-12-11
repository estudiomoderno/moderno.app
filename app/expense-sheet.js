/* New expenses use the existing accounting rows and confirmed save path. */
var ModernoExpenseSheet = (() => {
  'use strict';
  const maxBytes = 50 * 1024 * 1024;
  let active = null;

  function allowed() {
    return !_accessLoading && !state.portalAnon && ['admin', 'miembro'].includes(_accessRole) && canView('contabilidad');
  }
  function valid(panel) {
    return active === panel && panel.owner === fileViewIdentity() && allowed() && state.view === panel.view;
  }
  const projects = () => sortProjects(state.projects.filter(p => !p.tpl && (!p.brand || p.brand === 'both' || wsVisible(p.brand))))
    .sort((a, b) => Number(a.status === 'Archivado') - Number(b.status === 'Archivado'));
  const supplierNames = () => [...new Set(state.clients.filter(contact => ['Proveedor', 'Contratista', 'Técnico'].includes(contact.type) &&
    (!contact.brand || contact.brand === 'both' || wsVisible(contact.brand))).map(contact => contact.name).filter(Boolean))];
  const decimal = value => String(value).trim() ? Number(String(value).replace(',', '.')) : 0;
  const retention = values => state.irpf && values.withRetention ? decimal(values.retention) : 0;
  function breakdown(values) {
    const amount = decimal(values.amount), vat = decimal(values.vat), percent = retention(values);
    if (!(amount > 0) || !Number.isFinite(amount) || !Number.isFinite(vat) || vat < 0 || !Number.isFinite(percent) || percent < 0) return null;
    const base = Math.round(amount / (1 + vat / 100) * 100) / 100;
    const vatAmount = Math.round((amount - base) * 100) / 100;
    const retentionAmount = Math.round(base * percent) / 100;
    return { base, vatAmount, retentionAmount, total: Math.round((amount - retentionAmount) * 100) / 100 };
  }
  function validateFile(file) {
    if (!file || !(/^image\//.test(file.type) || file.type === 'application/pdf' || /\.(pdf|png|jpe?g|webp|heic)$/i.test(file.name))) return 'Selecciona un PDF o una imagen.';
    if (file.size === 0 || file.size > maxBytes) return 'El justificante debe ocupar entre 1 byte y 50 MB.';
  }
  async function readFile(file) {
    const hints = expenseInvoiceFilename(file);
    const proposal = { ...(hints.total && { amount: hints.total.toFixed(2) }), ...(hints.words && { concept: hints.words }) };
    const inferredSupplier = matchSupplier(hints.words)?.name;
    if (inferredSupplier && supplierNames().includes(inferredSupplier)) proposal.supplier = inferredSupplier;
    if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) return { fields: proposal, message: 'Fotografía adjunta. Revisa y completa los datos del gasto.' };
    let reading;
    try { reading = await readInvoicePdf(file); }
    catch { return { fields: proposal, message: 'No se pudo leer el texto del PDF. El archivo sigue adjunto. Revisa y completa los datos.' }; }
    const suppliers = supplierNames();
    const supplier = reading.supplier?.name;
    if (supplier && suppliers.includes(supplier)) proposal.supplier = supplier;
    if (reading.total) proposal.amount = reading.total.toFixed(2);
    if (reading.vat != null) proposal.vat = String(reading.vat);
    if (accountingISODate(reading.date)) proposal.date = reading.date;
    if (reading.num) proposal.concept = 'Factura ' + reading.num + (proposal.supplier ? ' · ' + proposal.supplier : '');
    return { fields: proposal, message: Object.keys(proposal).length ? 'Datos leídos del PDF. Revísalos antes de guardar.' : 'Completa los datos del gasto.' };
  }
  function entryId() {
    let id;
    do {
      const [high, low] = crypto.getRandomValues(new Uint32Array(2));
      id = (high & 0x1fffff) * 0x100000000 + low;
    } while (!id || state.entries.some(entry => entry.id === id) || state.entriesDel?.[id]);
    return id;
  }
  function confirmed(row) {
    if (typeof _cloudHash.facturas !== 'string') return false;
    try { return canon(JSON.parse(_cloudHash.facturas).entries.find(entry => entry.id === row.id)) === canon(row); }
    catch { return false; }
  }
  async function upload(panel, file) {
    if (panel.attachment?.source === file) return panel.attachment.value;
    if (!file) return null;
    const error = validateFile(file);
    if (error) throw Error(error);
    const meta = { name: file.name, size: file.size, type: file.type || (/\.pdf$/i.test(file.name) ? 'application/pdf' : '') };
    if (!sb) {
      const data = await _readDataURL(file);
      if (!data) throw Error('No se pudo leer el justificante. Vuelve a intentarlo.');
      return { ...meta, data };
    }
    // One random path per selection, reused after a lost response. Keep it private
    // through the existing bucket policies and file authorization path.
    if (panel.upload?.source !== file) panel.upload = { source: file,
      path: panel.study + '/gastos/' + crypto.randomUUID() + '-' + file.name.replace(/[^\w.\-]+/g, '_').slice(-60) };
    const bucket = sb.storage.from('archivos');
    const { error: failure } = await bucket.upload(panel.upload.path, file, { contentType: meta.type || undefined, cacheControl: '31536000', upsert: false });
    if (failure && String(failure.statusCode || failure.status) !== '409') throw Error('No se pudo subir el justificante. El archivo sigue seleccionado. Vuelve a intentarlo.');
    const url = bucket.getPublicUrl(panel.upload.path).data?.publicUrl;
    if (!url) throw Error('No se pudo obtener la referencia del justificante. Vuelve a intentarlo.');
    const value = { ...meta, url };
    panel.attachment = { source: file, value };
    return value;
  }
  async function save(panel, fields, file) {
    if (!valid(panel) || panel.writing) throw Error('La sesión ha cambiado o el guardado ya está en curso.');
    const requireValid = () => { if (!valid(panel)) throw Error('La sesión ha cambiado.'); };
    panel.writing = true;
    try {
      if (sb && (!panel.study || !navigator.onLine || _syncReview)) throw Error('No hay conexión con el estudio o hay cambios pendientes de revisión. Vuelve a intentarlo.');
      if (!panel.pending) {
        const amount = decimal(fields.amount), vat = decimal(fields.vat), irpf = state.irpf ? retention(fields) : null;
        const date = accountingISODate(fields.date || hoyEs());
        if (!Number.isFinite(amount) || !Number.isFinite(vat) || vat < 0 || irpf !== null && (!Number.isFinite(irpf) || irpf < 0)) throw Error('Revisa el importe y los porcentajes.');
        if (!date) throw Error('Revisa la fecha del gasto.');
        if (!wsVisible(fields.brand)) throw Error('Selecciona una marca a la que tengas acceso.');
        const project = fields.project === 'none' ? null : projects().find(p => String(p.id) === fields.project);
        if (fields.project !== 'none' && !project) throw Error('Elige un proyecto disponible.');
        if (!['pend', 'cobr'].includes(fields.status) || !['none', 'mensual', 'anual'].includes(fields.recurrence)) throw Error('Revisa el estado y la recurrencia.');
        const totals = breakdown(fields);
        const attachment = await upload(panel, file);
        requireValid();
        const row = { id: panel.id, kind: 'out', link: null, concept: fields.concept.trim() || 'Entrada',
          sup: fields.supplier.trim() || null, pid: project?.id ?? null, brand: fields.brand, amount, base: totals?.base ?? null,
          iva: totals?.vatAmount ?? null, date: isoToEs(date), vat, irpf, rec: fields.recurrence === 'none' ? null : fields.recurrence,
          status: fields.status, file: attachment };
        state.entries.push(row);
        try { await persistEditorCopy(); }
        catch (error) {
          if (panel.owner === fileViewIdentity()) state.entries = state.entries.filter(entry => entry !== row);
          throw error;
        }
        panel.pending = row;
      }
      if (sb && !confirmed(panel.pending)) {
        const deadline = Date.now() + 15000;
        while (_cloudBusy && valid(panel) && Date.now() < deadline) await new Promise(resolve => setTimeout(resolve, 100));
        requireValid();
        if (!_cloudBusy && !confirmed(panel.pending)) await cloudFlush();
        requireValid();
        if (!confirmed(panel.pending)) {
          cloudDirty();
          throw Error('Todavía no se ha confirmado el gasto. Reintenta con los mismos datos y justificante. Si cierras el panel, el gasto seguirá pendiente de sincronización.');
        }
      }
      requireValid();
      state.accTab = 'out';
      close(panel);
      if (state.view === 'contabilidad') render();
      else { go('contabilidad'); state.accTab = 'out'; render(); }
    } catch (error) {
      if (panel.pending) error.queued = true;
      throw error;
    } finally { panel.writing = false; }
  }
  function close(panel, restoreFocus = true) {
    if (panel !== active) return;
    active = null;
    panel.host.remove();
    if (state.afterClient === 'expense-sheet') state.afterClient = null;
    queueMicrotask(() => {
      panel.component?.unmount();
      if (restoreFocus && panel.origin?.isConnected) panel.origin.focus({ preventScroll: true });
      _rtFlushRerender();
    });
  }
  function present(panel) {
    panel.component.update({ ...panel.props, visible: !panel.selectSupplier, suppliers: supplierNames(),
      projects: [{ value: 'none', label: 'Sin proyecto' }, ...projects().map(p => ({ value: String(p.id), label: `${p.num} · ${p.name}${p.status === 'Archivado' ? ' · archivado' : ''}` }))],
      brands: visibleWsOrder().map(brand => ({ value: brand, label: BRAND[brand].name })),
    });
  }
  function resume(supplier) {
    const panel = active;
    if (!panel?.selectSupplier) return;
    if (!valid(panel)) { close(panel, false); return; }
    if (supplier) panel.selectSupplier(supplier);
    panel.selectSupplier = null;
    present(panel);
  }
  function addSupplier(panel, select) {
    if (!valid(panel) || panel.writing || !canView('agenda')) return;
    panel.selectSupplier = select;
    present(panel);
    state.afterClient = 'expense-sheet';
    clientModal(-1, 'Proveedor');
    const cancel = () => { state.afterClient = null; closeModal(); resume(); };
    mb.querySelector('.modal-foot .btn-ghost').onclick = cancel;
    mb.querySelector('.product-editor-close').onclick = cancel;
  }
  function open({ besideSecretary = false } = {}) {
    if (!allowed()) return false;
    if (active) return true;
    const mount = window.ModernoProfileComponent?.mountExpenseSheet;
    if (!mount) { toast('No se pudo abrir Nuevo gasto. Vuelve a intentarlo.'); return false; }
    const host = document.createElement('div');
    host.className = 'document-action-sheet-host';
    host.dataset.expenseSheet = '';
    const origin = document.activeElement?.shadowRoot?.activeElement || document.activeElement;
    const panel = { host, origin, id: entryId(), owner: fileViewIdentity(), study: ESTUDIO_ID, view: state.view };
    const brand = wsVisible(state.brandFilter) ? state.brandFilter : visibleWsOrder()[0];
    panel.props = { initial: { concept: '', supplier: '', amount: '', vat: String(state.account.vat ?? 21), date: esToIso(hoyEs()),
      retention: String(retPct()), withRetention: false, project: 'none', brand, recurrence: 'none', status: 'pend' },
      format: fmt, breakdown, retentionLabel: state.irpf ? retLabel() : '', currency: projectCurrencySymbol(),
      attachmentMax: maxBytes, canCreateSupplier: canView('agenda'), validateFile, readFile, finalFocus: origin, besideSecretary,
      onClose: () => { if (!panel.writing) close(panel); }, onNewSupplier: select => queueMicrotask(() => addSupplier(panel, select)),
      onSave: (fields, file) => save(panel, fields, file),
    };
    active = panel;
    document.body.append(host);
    panel.component = mount(host, () => queueMicrotask(() => { close(panel); toast('No se pudo abrir Nuevo gasto. Vuelve a intentarlo.'); }));
    present(panel);
    return true;
  }
  function validate() { if (active && !valid(active)) close(active, false); }
  return { allowed, open, resume, validate };
})();

/* Expense creation and editing share the accounting row and confirmed save path. */
var ModernoExpenseSheet = (() => {
  'use strict';
  let active = null, preview = null;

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
    if (file.size === 0) return 'El justificante está vacío. Elige otro archivo.';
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
  function confirmed({ row, changes }) {
    if (typeof _cloudHash.facturas !== 'string') return false;
    try {
      const saved = JSON.parse(_cloudHash.facturas).entries.find(entry => entry.id === row.id && entry.kind === 'out');
      return !!saved && (changes ? Object.keys(changes).every(key => canon(saved[key]) === canon(changes[key])) : canon(saved) === canon(row));
    }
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
  const hasManualPayments = row => ModernoProjectFinance.history(row).some(p => p && !p.annulledAt && p.source !== 'expense-status');
  const withStatus = (entry, status) => ModernoProjectFinance.expenseStatusChange(entry, status,
    { id: state.sessionUser?.id, name: meName() }, new Date().toISOString(), esToIso(hoyEs()));
  function changeStatus(entry, status) {
    if (entry?.kind !== 'out' || !['cobr', 'pend'].includes(status)) return;
    const owner = fileViewIdentity(), baseline = canon(entry);
    const current = () => allowed() && owner === fileViewIdentity() && state.view === 'contabilidad' &&
      byBrand(state.entries).includes(entry) && (!entry.brand || entry.brand === 'both' || wsVisible(entry.brand)) &&
      canon(entry) === baseline;
    if (!current()) return;
    async function apply() {
      if (!current() || _syncReview) return toast('El gasto ha cambiado o está pendiente de revisión. Revisa su estado.');
      let updated;
      try {
        updated = withStatus(entry, status);
        if (updated === entry) return;
        state.entries[state.entries.indexOf(entry)] = updated;
        await persistEditorCopy();
      } catch {
        if (owner !== fileViewIdentity()) return;
        const index = state.entries.indexOf(updated);
        if (index >= 0) state.entries[index] = entry;
        toast('No se pudo cambiar el estado del gasto. Vuelve a intentarlo.');
        return;
      }
      if (owner !== fileViewIdentity()) return;
      cloudDirty();
      if (state.view === 'contabilidad') render();
    }
    if (status === 'pend' && hasManualPayments(entry)) {
      return askConfirm('Marcar este gasto como pendiente anulará sus pagos registrados. Se conservarán el historial y los justificantes.',
        'Anular pagos y marcar pendiente', apply);
    }
    return apply();
  }
  async function save(panel, fields, file) {
    if (!valid(panel) || panel.writing) throw Error('La sesión ha cambiado o el guardado ya está en curso.');
    const requireValid = () => { if (!valid(panel)) throw Error('La sesión ha cambiado.'); };
    panel.writing = true;
    try {
      if (sb && (!panel.study || !navigator.onLine || _syncReview)) throw Error('No hay conexión con el estudio o hay cambios pendientes de revisión. Vuelve a intentarlo.');
      if (!panel.pending) {
        const previous = panel.editing ? state.entries.find(entry => entry.id === panel.id && entry.kind === 'out') : null;
        const requireCurrent = () => {
          if (panel.editing && (!previous || !state.entries.includes(previous) || canon(previous) !== panel.baseline)) {
            throw Error('El gasto ha cambiado. Cierra el panel y vuelve a abrirlo para revisar los datos actuales.');
          }
        };
        requireCurrent();
        const initial = panel.props.initial;
        const amount = decimal(fields.amount), vat = decimal(fields.vat), irpf = state.irpf ? retention(fields) : previous?.irpf ?? null;
        const date = accountingISODate(fields.date || hoyEs());
        if (!Number.isFinite(amount) || !Number.isFinite(vat) || vat < 0 || irpf !== null && (!Number.isFinite(irpf) || irpf < 0)) throw Error('Revisa el importe y los porcentajes.');
        if (!date) throw Error('Revisa la fecha del gasto.');
        const keepBrand = previous && fields.brand === initial.brand;
        if (previous && !keepBrand && !wsVisible(fields.brand)) throw Error('Selecciona una marca a la que tengas acceso.');
        const keepProject = previous && fields.project === initial.project;
        const project = fields.project === 'none' ? null : projects().find(p => String(p.id) === fields.project);
        if (!keepProject && fields.project !== 'none' && !project) throw Error('Elige un proyecto disponible.');
        const brand = previous ? (keepBrand ? previous.brand : fields.brand) :
          [state.brandFilter, project?.brand].find(wsVisible) ?? visibleWsOrder()[0];
        if (!previous && !brand) throw Error('No hay un espacio disponible para registrar el gasto.');
        if (!['pend', 'cobr'].includes(fields.status) || !['none', 'mensual', 'anual'].includes(fields.recurrence)) throw Error('Revisa el estado y la recurrencia.');
        const totals = breakdown(fields);
        const keepTotals = previous && fields.amount === initial.amount && fields.vat === initial.vat;
        const changes = { concept: fields.concept.trim() || 'Entrada', sup: fields.supplier.trim() || null,
          pid: keepProject ? previous.pid : project?.id ?? null, brand, amount,
          base: keepTotals ? previous.base : totals?.base ?? null, iva: keepTotals ? previous.iva : totals?.vatAmount ?? null,
          date: isoToEs(date), vat: keepTotals ? previous.vat : vat, irpf, rec: fields.recurrence === 'none' ? null : fields.recurrence,
          status: fields.status };
        if (previous && ModernoProjectFinance.history(previous).length) {
          const revised = { ...previous, ...changes, status: previous.status };
          if (fields.status !== previous.status) {
            if (fields.status === 'pend' && hasManualPayments(previous)) throw Error('Usa el botón de estado del listado para confirmar la anulación de los pagos registrados.');
            changes.pagos = withStatus(revised, fields.status).pagos;
          }
          const balance = ModernoProjectFinance.balance({ ...previous, ...changes });
          if (balance.total < balance.recorded) throw Error('El importe no puede ser menor que los movimientos ya registrados.');
        }
        const attachment = file ? await upload(panel, file) : previous ? previous.file : null;
        requireValid();
        requireCurrent();
        changes.file = attachment;
        const row = previous ? { ...previous, ...changes } : { id: panel.id, kind: 'out', link: null, ...changes };
        if (previous) state.entries[state.entries.indexOf(previous)] = row;
        else state.entries.push(row);
        try { await persistEditorCopy(); }
        catch (error) {
          if (panel.owner === fileViewIdentity()) {
            const index = state.entries.indexOf(row);
            if (index >= 0) {
              if (previous) state.entries[index] = previous;
              else state.entries.splice(index, 1);
            }
          }
          throw error;
        }
        panel.pending = { row, changes: previous && changes };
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
    const projectOptions = [{ value: 'none', label: 'Sin proyecto' }, ...projects().map(p => ({ value: String(p.id), label: `${p.num} · ${p.name}${p.status === 'Archivado' ? ' · archivado' : ''}` }))];
    const brands = panel.editing ? visibleWsOrder().map(brand => ({ value: brand, label: BRAND[brand].name })) : [];
    if (panel.editing && !projectOptions.some(option => option.value === panel.props.initial.project)) projectOptions.push({ value: panel.props.initial.project, label: 'Proyecto anterior' });
    if (panel.editing && !brands.some(option => option.value === panel.props.initial.brand)) brands.push({ value: panel.props.initial.brand, label: 'Marca anterior' });
    panel.component.update({ ...panel.props, visible: !panel.selectSupplier, suppliers: supplierNames(), projects: projectOptions, brands });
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
  function open({ besideSecretary = false, entry = null } = {}) {
    if (!allowed()) return false;
    if (entry && (entry.kind !== 'out' || !state.entries.includes(entry) || (entry.brand && entry.brand !== 'both' && !wsVisible(entry.brand)))) return false;
    if (active) return true;
    const title = entry ? 'Editar gasto' : 'Nuevo gasto';
    const mount = window.ModernoProfileComponent?.mountExpenseSheet;
    if (!mount) { toast(`No se pudo abrir ${title.toLowerCase()}. Vuelve a intentarlo.`); return false; }
    const host = document.createElement('div');
    host.className = 'document-action-sheet-host';
    host.dataset.expenseSheet = '';
    const origin = document.activeElement?.shadowRoot?.activeElement || document.activeElement;
    const panel = { host, origin, id: entry?.id ?? entryId(), editing: !!entry, baseline: entry && canon(entry),
      owner: fileViewIdentity(), study: ESTUDIO_ID, view: state.view };
    const brand = entry ? entry.brand || 'previous' : '';
    const existingAttachment = entry?.file ? {
      name: typeof entry.file === 'string' ? entry.file : entry.file.name || 'Justificante adjunto', size: entry.file.size,
    } : null;
    panel.props = { title, existingAttachment,
      initial: { concept: entry?.concept ?? '', supplier: entry?.sup ?? '', amount: String(entry?.amount ?? ''), vat: String(entry?.vat ?? state.account.vat ?? 21),
        date: esToIso(entry?.date || hoyEs()), retention: String(entry?.irpf > 0 ? entry.irpf : retPct()), withRetention: entry?.irpf > 0,
        project: entry?.pid == null ? 'none' : String(entry.pid), brand, recurrence: entry?.rec ?? 'none', status: entry?.status ?? 'pend' },
      format: fmt, breakdown, retentionLabel: state.irpf ? retLabel() : '', currency: projectCurrencySymbol(),
      canCreateSupplier: canView('agenda'), validateFile, readFile, finalFocus: origin, besideSecretary,
      onClose: () => { if (!panel.writing) close(panel); }, onNewSupplier: select => queueMicrotask(() => addSupplier(panel, select)),
      onSave: (fields, file) => save(panel, fields, file),
    };
    active = panel;
    document.body.append(host);
    panel.component = mount(host, () => queueMicrotask(() => { close(panel); toast(`No se pudo abrir ${title.toLowerCase()}. Vuelve a intentarlo.`); }));
    present(panel);
    return true;
  }
  function closePreview(panel, restoreFocus = true) {
    if (preview !== panel) return;
    preview = null;
    panel.host.remove();
    queueMicrotask(() => {
      panel.component?.unmount();
      if (restoreFocus && panel.origin?.isConnected) panel.origin.focus({ preventScroll: true });
      _rtFlushRerender();
    });
  }
  function previewImage({ title, name, source, summary, stillCurrent, onExpand, onDownload, onRemove, fallback }) {
    const mount = window.ModernoProfileComponent?.mountExpenseSheet;
    if (!mount || !stillCurrent()) return false;
    if (preview) closePreview(preview, false);
    const host = document.createElement('div');
    host.className = 'document-action-sheet-host';
    host.dataset.expenseSheet = 'image';
    const origin = document.activeElement?.shadowRoot?.activeElement || document.activeElement;
    const view = state.view;
    const panel = { host, origin, valid: () => preview === panel && state.view === view && stillCurrent() };
    preview = panel;
    document.body.append(host);
    const recover = () => queueMicrotask(() => {
      if (preview !== panel) return;
      const current = panel.valid();
      closePreview(panel, false);
      if (current) fallback();
    });
    try {
      panel.component = mount(host, recover);
      panel.component.update({ imagePreview: true, title, name, source, summary, finalFocus: origin,
        onClose: () => closePreview(panel), onExpand: () => { if (panel.valid()) onExpand(); },
        onDownload: () => { if (panel.valid()) onDownload(); },
        onRemove: () => { if (panel.valid()) { closePreview(panel); onRemove(); } },
      });
    } catch { recover(); }
    return true;
  }
  function validate() {
    if (active && !valid(active)) close(active, false);
    if (preview && !preview.valid()) closePreview(preview, false);
  }
  return { allowed, open, resume, validate, previewImage, changeStatus };
})();

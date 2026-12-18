/* Project Finance and internal conversation share the project's existing persistence. */
var ModernoProjectFinanceChat = (() => {
  const changeKey = 'internalChat';
  const transferable = /\.(pdf|docx?|xlsx?|pptx?|odt|ods|txt|csv|jpe?g|png|webp|gif|avif|heic|heif)$/i;
  const maxBytes = 50 * 1024 * 1024;
  const identity = () => JSON.stringify([ESTUDIO_ID, state.sessionUser?.id, meMail(), _accessRole]);
  const project = id => byBrand(state.projects || []).find(p => !p.tpl && String(p.id) === String(id));
  const canChat = () => (_accessRole === 'admin' || _accessRole === 'miembro') && !_accessLoading && !state.portalAnon && canView('conversaciones');
  const canFinance = () => (_accessRole === 'admin' || _accessRole === 'miembro') && !_accessLoading && !state.portalAnon && canView('contabilidad');
  const hasCloud = () => Boolean(sb && ESTUDIO_ID && (_cloudLoadedStudy === ESTUDIO_ID || _cloudSeen.proyectos));
  const avatarFor = id => state.sessionUser?.id === id ? state.sessionUser.avatar : (state.users || []).find(user => user.id === id)?.avatar;
  const name = p => [p.num, p.name].filter(Boolean).join(' · ');
  const readKey = p => 'moderno-project-conversation-read:' + JSON.stringify([identity(), p.id]);
  let active;
  let settlement, requestedPlan;
  const frames = new Map();
  const drafts = new Map();

  function savedReadIds(p) {
    try { return new Set(JSON.parse(localStorage.getItem(readKey(p)) || '[]')); }
    catch { return new Set(); }
  }

  function unread(p) {
    if (!canChat()) return 0;
    const seen = savedReadIds(p), user = state.sessionUser?.id;
    return (p[changeKey] || []).filter(message => message.authorId !== user && !seen.has(message.id)).length;
  }

  function suspend() {
    if (!active) return;
    active.frame.hidden = true;
    if (active.section === 'fin') {
      active.snapshot = null;
      active.api?.clearSearch?.();
    }
    active = null;
  }
  function dispose(entry) {
    entry.abort.abort();
    entry.resize.disconnect();
    entry.observer.disconnect();
    entry.frame.remove();
    frames.delete(entry.key);
    if (active === entry) active = null;
  }
  function stopped() {
    for (const entry of frames.values()) dispose(entry);
  }
  function attach(entry) {
    if (!entry.loaded || !current(entry) || entry.api) return;
    const mount = entry.frame.contentWindow?.ModernoProjectFinanceChatFrame?.connect;
    if (!mount) { dispose(entry); entry.failure(); return; }
    entry.api = mount(entry.section, connect(entry));
    entry.api.theme(document.body.classList.contains('dark'));
  }

  function position(entry) {
    if (active !== entry || !entry.anchor.isConnected) return;
    const box = entry.anchor.getBoundingClientRect();
    const area = entry.anchor.closest('.main')?.getBoundingClientRect();
    const top = Math.max(box.top, area?.top || 0);
    const keyboard = visualViewport && visualViewport.height + 80 < innerHeight;
    const visibleBottom = visualViewport ? visualViewport.offsetTop + visualViewport.height : innerHeight;
    const bottom = Math.min(visibleBottom, area?.bottom ?? innerHeight);
    const reserve = keyboard || entry.section === 'fin' ? 8 : innerWidth <= 480 ? 148 : 69;
    const end = window.ModernoProjectStudio?.toolContentBottom?.(bottom) ?? bottom;
    const height = Math.max(0, Math.min(end, bottom - reserve) - top);
    Object.assign(entry.frame.style, { top: top + 'px', left: box.left + 'px', width: box.width + 'px', height: height + 'px' });
    entry.anchor.style.minHeight = height + 'px';
  }

  function current(entry) {
    if (active !== entry || !entry.anchor.isConnected || identity() !== entry.owner ||
        state.view !== 'proyecto' || String(state.currentProject) !== entry.pid ||
        projectTabKey(state.projTab) !== entry.section ||
        !(entry.section === 'fin' ? canFinance() : canChat())) return null;
    return project(entry.pid);
  }

  function requireCurrent(entry) {
    const p = current(entry);
    if (!p) throw Error('Ha cambiado el proyecto o la sesión.');
    return p;
  }

  function finance(p) {
    const sources = ModernoProjectDrive.projectSources(p);
    const catalog = ModernoProjectDrive.catalogue(p, sources);
    const invoices = [...catalog.values()].filter(item => item.kind === 'factura').map(({ document }) => document);
    const entries = sources.entries.filter(sources.visible);
    const invoiceFor = row => row.kind === 'in' ? invoices.find(invoice => invoice.ref === row.link) : null;
    // A linked document and its accounting entry represent the same operation.
    // The invoice total is calculated independently from the ledger balances.
    const financeRows = entries.map(e => {
      const invoice = invoiceFor(e), saldo = ModernoProjectFinance.balance(e);
      const overdue = saldo.pending > 0 && financeChartDate(e.due) && financeChartDate(e.due) < today();
      return {
      id: String(e.id), channel: e.kind, amount: e.amount, base: e.base,
      reference: e.link || '', title: e.concept || 'Movimiento',
      counterparty: e.sup || e.client || '', postedAt: financeChartDate(e.date),
      status: e.status === 'cobr' ? (e.kind === 'in' ? 'Cobrado' : 'Pagado') : saldo.recorded > 0 ? 'Parcial' :
        overdue ? 'Vencido' : invoice || e.status === 'env' ? 'Facturado' : 'Pendiente',
      pendingRecognition: e.kind === 'in' && e.status === 'pend' && !invoice,
      received: saldo.settled, outstanding: saldo.pending, overdue: Boolean(overdue),
      receipts: ModernoProjectFinance.history(e).filter(c => c && !c.annulledAt).map(c => ({ date: financeChartDate(c.date), amount: c.amount })).filter(c => c.date),
      document: Boolean(invoice), attachment: Boolean(e.file && fileOk(e.file)),
      canIssue: e.kind === 'in' && !invoice && e.status === 'pend' && !/^Factura /i.test(e.concept || ''),
    }});
    return {
      name: name(p), budget: p.total ?? null, forecast: planPrevisto(p), entries: financeRows,
      invoices: invoices.map(invoice => {
        const row = entries.find(e => invoiceFor(e) === invoice);
        const base = row?.base ?? (Number.isFinite(invoice.sub) ? invoice.sub * (1 - (invoice.disc?.on ? invoice.disc.pct / 100 : 0)) : null);
        const gross = Number.isFinite(base) && Number.isFinite(row?.iva) ? base + row.iva :
          Number.isFinite(base) && invoice.iva ? base * (1 + (invoice.iva.on ? invoice.iva.pct / 100 : 0)) : null;
        const rate = row?.irpf ?? (invoice.irpf?.on ? invoice.irpf.pct : 0);
        return { ref: invoice.ref, date: financeChartDate(invoice.date), base,
          amount: Number.isFinite(gross) ? gross : rate > 0 && Number.isFinite(base) ? invoice.total + base * rate / 100 : invoice.total };
      }),
    };
  }

  function today() { return financeChartDate(hoyEs()); }
  const planVersion = p => JSON.stringify([p.total, p.payPlan || []]);
  function paymentPlan(p) {
    const sources = ModernoProjectDrive.projectSources(p), moves = sources.entries.filter(row => row.kind === 'in' && sources.visible(row));
    const documents = [...ModernoProjectDrive.catalogue(p, sources).values()].filter(record => record.kind === 'factura').map(record => record.document);
    return { budget: p.total ?? null, version: planVersion(p), date: today(), items: (p.payPlan || []).map(h => {
      const move = moves.find(row => h.invRef ? row.link === h.invRef : h.legacyId != null && row.id === h.legacyId);
      const document = documents.find(invoice => invoice.ref === h.invRef), status = hitoStatus(h);
      const balance = move && ModernoProjectFinance.balance(move);
      const due = move?.due || document?.due || h.due;
      return { id: String(h.id), concept: h.concept, amount: h.amount, date: financeChartDate(h.due),
        invoice: h.invRef || move?.link || '', hasDocument: Boolean(document), entry: move ? String(move.id) : '',
        status: status === 'cobrado' ? 'Cobrado' : status === 'previsto' ? 'Previsto' : balance?.recorded > 0 ? 'Cobrado parcialmente' : 'Facturado',
        received: balance?.settled ?? null, pending: balance?.pending ?? null,
        late: status !== 'cobrado' && !!financeChartDate(due) && financeChartDate(due) < today(), locked: status !== 'previsto' || Boolean(h.invRef),
      };
    }) };
  }

  async function mutatePlan(getProject, change) {
    const p = getProject();
    if (p.status === 'Archivado' || planVersion(p) !== change.version) throw Error('El plan ha cambiado. Vuelve a abrir la operación.');
    const before = { budget: p.total, rows: p.payPlan, files: p.files };
    const usedIds = new Set((before.rows || []).map(row => row.id));
    let id = Date.now() * 2048 + crypto.getRandomValues(new Uint32Array(1))[0] % 2048;
    const next = ModernoProjectFinance.changePlan(before.rows, before.budget, change,
      h => !!h.invRef || hitoStatus(h) !== 'previsto', () => { do { id++; } while (usedIds.has(id)); return id; });
    p.total = next.budget;
    p.payPlan = next.rows;
    if (change.type === 'remove') {
      const removed = (before.rows || []).find(row => String(row.id) === change.id);
      const invoice = removed?.invRef && hitoInvoice(removed);
      // Some old invoices are linked to a project only through the milestone.
      // Preserve their project document reference without editing the invoice.
      if (invoice && String(invoice.projectId ?? invoice.pid ?? '') !== String(p.id) &&
          !(p.files || []).some(file => file?.docRef === invoice.ref && (!file.docKind || file.docKind === 'factura'))) {
        p.files = [...(p.files || []), { name: invoice.ref + '.pdf', docRef: invoice.ref, docKind: 'factura' }];
      }
    }
    const files = p.files;
    try { await persistEditorCopy(); }
    catch (error) {
      if (p.total === next.budget && p.payPlan === next.rows) { p.total = before.budget; p.payPlan = before.rows; }
      if (files !== before.files && p.files === files) p.files = before.files;
      throw error;
    }
    cloudDirty();
    return getProject() === p ? paymentPlan(p) : null;
  }

  function settlementAccess(row) {
    return canFinance() && !state.portalAnon && byBrand(state.entries || []).includes(row) &&
      (row.kind === 'out' || row.kind === 'in' && canView('facturas'));
  }
  function settlementView(row) {
    const money = ModernoProjectFinance.balance(row);
    return { ...money, direction: row.kind, label: row.link || row.concept, date: today(),
      version: settlementVersion(row), methods: ModernoProjectFinance.methods,
      withholding: Number(row.irpf) || 0,
      rows: ModernoProjectFinance.history(row).flatMap((item, index) => item ? [{ index, date: financeChartDate(item.date),
        amount: item.amount, method: item.method || '', note: item.note || '', file: item.file?.name || '',
        author: item.author?.name || '', createdAt: item.createdAt || '', annulledAt: item.annulledAt || '',
        annulledBy: item.annulledBy?.name || '', reason: item.annulmentReason || '',
      }] : []),
    };
  }
  const settlementVersion = row => JSON.stringify([row.kind, row.amount, row.base, row.irpf, row.status, ModernoProjectFinance.history(row)]);
  async function receiptUpload(file, study, linkId) {
    if (!Number.isSafeInteger(file.size) || file.size <= 0 || file.size > maxBytes ||
      !/\.(pdf|png|jpe?g|webp|heic|gif|avif)$/i.test(file.name || '') ||
      typeof file.arrayBuffer !== 'function') throw Error('Selecciona un PDF o una imagen de hasta 50 MB.');
    if (!sb) {
      const data = await _readDataURL(file);
      if (!data) throw Error('No se pudo leer el justificante.');
      return { file: { name: file.name, size: file.size, type: file.type, data } };
    }
    if (!hasCloud() || _syncReview || !navigator.onLine) throw Error('El justificante requiere conexión con el estudio.');
    const bucket = sb.storage.from('archivos');
    const fingerprint = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer())), byte => byte.toString(16).padStart(2, '0')).join('');
    const path = study + '/movimiento-' + linkId + '-' + fingerprint + '.' + file.name.split('.').at(-1).toLowerCase();
    const result = await bucket.upload(path, file, { contentType: file.type || undefined, upsert: false });
    if (result.error && String(result.error.statusCode || result.error.status) !== '409') throw Error('No se pudo subir el justificante.');
    const url = bucket.getPublicUrl(path).data.publicUrl;
    return { file: { name: file.name, size: file.size, type: file.type, url }, clean: result.error ? undefined : () => bucket.remove([path]) };
  }

  function openSettlement(id, mode = 'register', validContext = () => true) {
    const row = (state.entries || []).find(item => String(item.id) === String(id));
    if (!row || !settlementAccess(row) || !validContext() || settlement) return false;
    const owner = identity(), sourceView = state.view, sourceTab = state.projTab, study = ESTUDIO_ID;
    const valid = () => settlement?.frame === frame && identity() === owner && state.view === sourceView &&
      (sourceView !== 'proyecto' || state.projTab === sourceTab) && validContext();
    const get = () => {
      const item = valid() && (state.entries || []).find(record => String(record.id) === String(id));
      if (!item || !settlementAccess(item)) throw Error('El movimiento o la sesión han cambiado.');
      return item;
    };
    const frame = Object.assign(document.createElement('iframe'), { title: row.kind === 'in' ? 'Cobros' : 'Pagos',
      className: 'project-settlement-frame', referrerPolicy: 'no-referrer' });
    frame.dataset.financeSettlement = '';
    Object.assign(frame.style, { position: 'fixed', inset: '0', width: '100%', height: '100%', border: '0', zIndex: '2147483000' });
    const origin = document.activeElement;
    let writing = false;
    const observer = new MutationObserver(() => {
      if (!valid()) { close(); return; }
      frame.contentWindow?.ModernoProjectFinanceChatFrame?.theme?.(document.body.classList.contains('dark'));
    });
    function close() {
      observer.disconnect();
      frame.remove();
      if (settlement?.frame === frame) settlement = null;
      if (origin?.isConnected) origin.focus({ preventScroll: true });
    }
    settlement = { frame, close };
    observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    frame.addEventListener('load', () => {
      if (!valid()) { close(); return; }
      const api = frame.contentWindow?.ModernoProjectFinanceChatFrame;
      if (!api?.settlement) { close(); toast('No se pudo abrir la ventana de movimientos.'); return; }
      api.theme(document.body.classList.contains('dark'));
      api.settlement(settlementView(get()), mode, {
        currency: fmt, close,
        receipt: async index => {
          const item = get(), file = ModernoProjectFinance.history(item)[index]?.file;
          if (!file) throw Error('El justificante ya no está disponible.');
          const validFile = () => { try { return get() === item && ModernoProjectFinance.history(item)[index]?.file === file; } catch { return false; } };
          const url = await fileResolveForView(file);
          if (!url || !validFile()) throw Error('No se pudo abrir el justificante.');
          const response = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
          if (!response.ok) throw Error('No se pudo leer el justificante.');
          const blob = await response.blob();
          if (validFile()) download(file.name, blob);
        },
        commit: async (change, file) => {
          const item = get();
          if (writing) throw Error('Espera a que termine el guardado.');
          const author = { id: state.sessionUser?.id, name: meName() }, stamp = new Date().toISOString();
          const next = ModernoProjectFinance.movementChange(item, change, author, stamp);
          if (next === item) return settlementView(item);
          if (change.version !== settlementVersion(item) || _syncReview) throw Error('El saldo ha cambiado o está pendiente de revisión. Cierra y vuelve a abrir el movimiento.');
          writing = true;
          let upload, committed = false;
          try {
            upload = file && change.type === 'add' ? await receiptUpload(file, study, change.id) : null;
            if (item !== get() || change.version !== settlementVersion(item) || _syncReview) throw Error('El saldo ha cambiado. Revisa el movimiento antes de registrarlo.');
            if (upload) ModernoProjectFinance.history(next).at(-1).file = upload.file;
            const key = item.kind === 'in' ? 'cobros' : 'pagos', previous = item[key], status = item.status;
            const invoice = item.kind === 'in' && item.link ? state.invoices.find(invoice => invoice.ref === item.link && (!invoice.brand || wsVisible(invoice.brand))) : null;
            const invoiceStatus = invoice?.status;
            item[key] = next[key]; item.status = next.status;
            if (invoice) syncEntryToInvoice(item);
            try { await persistEditorCopy(); }
            catch (error) {
              if (item[key] === next[key]) {
                if (previous === undefined) delete item[key]; else item[key] = previous;
                item.status = status;
                if (invoice) invoice.status = invoiceStatus;
              }
              throw error;
            }
            committed = true;
            cloudDirty();
            render();
            return settlementView(item);
          } finally {
            if (!committed) await upload?.clean?.().catch(() => {});
            writing = false;
          }
        },
      });
      frame.focus();
    }, { once: true });
    frame.src = '/brand/project-finance-chat/frame.html?v=2112';
    document.body.append(frame);
    return true;
  }

  function sentIds(entry, p) {
    if (entry.savedHash !== _cloudHash.proyectos) {
      entry.savedHash = _cloudHash.proyectos;
      try {
        entry.savedIds = new Set((JSON.parse(entry.savedHash).find(row => String(row.id) === String(p.id))?.[changeKey] || []).map(row => row.id));
      } catch { entry.savedIds = new Set(); }
    }
    return entry.savedIds || new Set();
  }

  function chat(entry, p) {
    const saved = sentIds(entry, p), seen = savedReadIds(p), user = state.sessionUser;
    const messages = (p[changeKey] || []).slice().sort((a, b) => a.ts - b.ts || a.id.localeCompare(b.id));
    const people = new Map([[user.id, { id: user.id, name: meName() }]]);
    for (const message of messages) {
      if (!people.has(message.authorId)) people.set(message.authorId, { id: message.authorId, name: message.who });
    }
    const rows = messages.map(message => ({
      id: message.id, authorId: message.authorId, body: message.txt, name: message.who, time: message.ts,
      own: message.authorId === user.id, unread: message.authorId !== user.id && !seen.has(message.id),
      pending: !saved.has(message.id),
      files: (message.files || []).map(({ id, name, size, type }) => ({ id, name, size, type })),
    }));
    const history = (p.chat || []).map((message, index) => ({
      id: 'legacy-' + index, body: message.txt || message.t || '', name: message.who || 'Equipo',
      time: message.ts, label: message.when || message.d, own: false, files: [],
    })).filter(message => message.body);
    return { name: name(p), messages: [...history, ...rows], people: [...people.values()].map(person => ({ ...person, photo: Boolean(avatarFor(person.id)) })), ready: hasCloud(),
      saveIssue: _syncReview || _syncPhase === 'retry' || (typeof _syncNotice !== 'undefined' && Boolean(_syncNotice)), draft: drafts.get(entry.key) || '' };
  }

  function publish(entry) {
    const p = current(entry);
    if (!p || !entry.api) return;
    const value = entry.section === 'fin' ? finance(p) : chat(entry, p);
    const serialized = JSON.stringify(value);
    if (serialized === entry.snapshot) return;
    entry.snapshot = serialized;
    entry.api.update(value);
  }

  function download(filename, blob) {
    const url = URL.createObjectURL(blob);
    const anchor = Object.assign(document.createElement('a'), { href: url, download: filename });
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function send(entry, id, body, files) {
    const p = requireCurrent(entry);
    if (!hasCloud() || _syncReview || !navigator.onLine) throw Error('La conexión con la nube no permite enviar ahora.');
    const clean = typeof body === 'string' ? body.trim() : '';
    if (!/^[\da-f-]{36}$/i.test(id) || clean.length > 20000 || !Array.isArray(files) || files.length > 5 || (!clean && !files.length)) {
      throw Error('Revisa el mensaje y los adjuntos.');
    }
    if (p[changeKey]?.some(row => row.id === id)) return;
    for (const file of files) {
      if (!file || typeof file.name !== 'string' || typeof file.arrayBuffer !== 'function' ||
        !transferable.test(file.name) || file.size <= 0 || file.size > maxBytes) {
        throw Error('Adjunta hasta cinco fotografías o documentos de 50 MB por archivo.');
      }
    }
    const attachments = [];
    for (const [index, file] of files.entries()) {
      requireCurrent(entry);
      const key = ESTUDIO_ID + '/' + id + '-' + index + '.' + file.name.split('.').at(-1).toLowerCase();
      const bucket = sb.storage.from('archivos');
      const { error } = await bucket.upload(key, file, { contentType: file.type || 'application/octet-stream', upsert: false });
      if (error && String(error.statusCode || error.status) !== '409') throw Error('No se pudo subir «' + file.name + '». Puedes reintentar el envío.');
      requireCurrent(entry);
      attachments.push({ id: String(index), name: file.name, size: file.size, type: file.type, url: bucket.getPublicUrl(key).data.publicUrl });
    }
    const target = requireCurrent(entry);
    if (target[changeKey]?.some(row => row.id === id)) return;
    (target[changeKey] ||= []).push({ id, authorId: state.sessionUser.id, who: meName(), ts: Date.now(), txt: clean, files: attachments });
    drafts.delete(entry.key);
    persistNow();
    publish(entry);
    void cloudFlush();
  }

  async function attachment(entry, messageId, fileId, preview) {
    const find = () => requireCurrent(entry)[changeKey]?.find(message => message.id === messageId)?.files?.find(file => file.id === fileId);
    const file = find();
    if (!file || !file.url) throw Error('El adjunto ya no está disponible.');
    const same = () => current(entry) && find()?.url === file.url;
    const url = await fileResolveForView(file);
    if (!url || !same()) throw Error('No se pudo abrir el adjunto.');
    if (preview && file.type === 'application/pdf') {
      if (!ModernoDocumentEditor.openAttachment({ url, valid: same, filename: file.name, title: file.name })) throw Error('No se pudo abrir el PDF.');
      return null;
    }
    const response = await fetch(url, { signal: entry.abort.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!response.ok || !same()) throw Error('No se pudo abrir el adjunto.');
    const blob = await response.blob();
    if (!same()) throw Error('El adjunto ha cambiado.');
    return { name: file.name, blob };
  }

  function connect(entry) {
    let planCache, planCacheKey;
    const requireFinance = () => {
      if (entry.section !== 'fin' || !canFinance()) throw Error('Finanzas no está disponible.');
      return requireCurrent(entry);
    };
    return {
      calculate: (from, to) => {
        const p = entry.section === 'fin' && current(entry);
        // A lazy dashboard can finish rendering after its frame has been hidden.
        return ModernoProjectFinance.calculate(p ? finance(p) : { entries: [], invoices: [], budget: null, forecast: null }, from, to);
      },
      currency: value => fmt(value),
      paymentPlan: () => {
        const next = paymentPlan(requireFinance()), key = JSON.stringify(next);
        if (key !== planCacheKey) { planCache = next; planCacheKey = key; }
        return planCache;
      },
      updatePlan: change => mutatePlan(requireFinance, change),
      consumePlan: () => {
        const p = current(entry);
        if (p && requestedPlan === String(p.id)) { requestedPlan = null; return true; }
        return false;
      },
      milestone: (id, action) => {
        const p = requireFinance(), data = paymentPlan(p).items.find(row => row.id === id);
        const row = (p.payPlan || []).find(item => String(item.id) === id);
        if (!data || !row) return;
        if (action === 'issue' && !data.locked) return hitoInvoiceDraft(p.id, row.id);
        if (action === 'receipt' && data.entry) return openSettlement(data.entry, 'history', () => Boolean(current(entry)));
        if (action === 'view' && data.hasDocument) {
          const sources = ModernoProjectDrive.projectSources(p);
          const item = [...ModernoProjectDrive.catalogue(p, sources).values()].find(record => record.kind === 'factura' && record.document.ref === data.invoice);
          if (item) return openSavedDocument('factura', item.document);
        }
      },
      export: (from, to) => {
        const p = requireFinance(), { moves } = ModernoProjectFinance.calculate(finance(p), from, to);
        if (moves.length) download((p.num || 'proyecto') + '-movimientos.csv', new Blob([ModernoProjectFinance.csv(moves)], { type: 'text/csv;charset=utf-8' }));
      },
      documents: () => { requireFinance(); projTab('archivos'); },
      movement: (id, action) => {
        const p = requireFinance();
        const { entries, visible } = ModernoProjectDrive.projectSources(p);
        const row = entries.find(e => String(e.id) === id && visible(e));
        if (!row) return;
        if (['register', 'partial', 'full', 'history'].includes(action)) return openSettlement(id, action, () => Boolean(current(entry)));
        const document = ModernoProjectDrive.catalogue(p, ModernoProjectDrive.projectSources(p));
        const invoice = [...document.values()].find(record => record.kind === 'factura' && record.document.ref === row.link);
        if (action === 'issue' && row.kind === 'in' && !invoice && row.status === 'pend' && !/^Factura /i.test(row.concept || '')) return payToInvoice(row.id, p.id);
        if (action === 'receipt' && row.file && fileOk(row.file)) return gastoFile(row.id);
        if (action === 'view' && invoice) return openSavedDocument('factura', invoice.document);
        if (action === 'view' && row.file && fileOk(row.file)) return gastoFile(row.id);
      },
      send: (id, body, files) => entry.section === 'conversaciones' ? send(entry, id, body, files) : Promise.reject(Error('Conversación no disponible.')),
      attachment: (id, file, preview) => entry.section === 'conversaciones' ?
        attachment(entry, id, file, preview) : Promise.reject(Error('Conversación no disponible.')),
      photo: async id => {
        if (entry.section !== 'conversaciones') return null;
        const p = requireCurrent(entry);
        if (id !== state.sessionUser?.id && !(p[changeKey] || []).some(row => row.authorId === id)) return null;
        const avatar = avatarFor(id);
        if (!avatar) return null;
        const url = await fileResolveForView(typeof avatar === 'string' ? { url: avatar } : avatar);
        if (!url || !current(entry)) return null;
        const response = await fetch(url, { signal: entry.abort.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
        return response.ok && current(entry) ? response.blob() : null;
      },
      download: (name, blob) => { requireCurrent(entry); download(name, blob); },
      retry: () => { requireCurrent(entry); return syncRetrySave(); },
      draft: value => { if (entry.section === 'conversaciones' && current(entry)) drafts.set(entry.key, value.slice(0, 20000)); },
      read: ids => {
        if (entry.section !== 'conversaciones' || document.hidden || !Array.isArray(ids)) return;
        const p = current(entry);
        if (!p) return;
        const read = savedReadIds(p), known = new Set((p[changeKey] || []).map(row => row.id));
        const size = read.size;
        for (const id of ids) if (known.has(id)) read.add(id);
        if (read.size === size) return;
        try { localStorage.setItem(readKey(p), JSON.stringify([...read])); } catch { return; }
        publish(entry);
        entry.read();
      },
    };
  }

  function show(anchor, p, section, options) {
    const pid = String(p.id), owner = identity(), key = JSON.stringify([owner, pid, section]);
    if (active?.key !== key) suspend();
    const cached = frames.get(key);
    if (cached) {
      Object.assign(cached, options, { anchor });
      active = cached;
      cached.frame.hidden = false;
      position(cached);
      attach(cached);
      publish(cached);
      return;
    }
    const frame = Object.assign(document.createElement('iframe'), {
      className: 'project-finance-chat-frame', title: section === 'fin' ? 'Finanzas del proyecto' : 'Conversaciones del proyecto',
      referrerPolicy: 'no-referrer',
    });
    const abort = new AbortController(), entry = { ...options, anchor, frame, pid, owner, key, section, abort };
    active = entry;
    frames.set(key, entry);
    entry.resize = new ResizeObserver(() => position(entry));
    entry.resize.observe(anchor.closest('.main') || document.body);
    const theme = () => entry.api?.theme(document.body.classList.contains('dark'));
    entry.observer = new MutationObserver(() => { theme(); if (entry.section === 'conversaciones') publish(entry); });
    entry.observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    const listeners = { signal: abort.signal };
    if (section === 'conversaciones') document.addEventListener('moderno:sync-state', () => publish(entry), listeners);
    window.addEventListener('resize', () => position(entry), listeners);
    window.visualViewport?.addEventListener('resize', () => position(entry), listeners);
    window.addEventListener('scroll', () => position(entry), { ...listeners, capture: true });
    frame.addEventListener('load', () => {
      entry.loaded = true;
      attach(entry);
      publish(entry);
    }, { ...listeners, once: true });
    frame.src = '/brand/project-finance-chat/frame.html?v=2112';
    document.body.append(frame);
    position(entry);
  }

  function openPlan(id) {
    const p = canFinance() && project(id);
    if (!p) return false;
    requestedPlan = String(p.id);
    go('proyecto', p.id);
    projTab('fin');
    active?.api?.openPlan?.();
    return true;
  }
  return { canFinance, canChat, show, suspend, stop: stopped, unread, openSettlement, openPlan,
    reset() { stopped(); settlement?.close(); requestedPlan = null; drafts.clear(); } };
})();

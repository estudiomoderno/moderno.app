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
    if (active.section === 'fin') active.snapshot = null;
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
    const reserve = keyboard ? 12 : entry.section === 'conversaciones' && innerWidth <= 480 ? 148 : 69;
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
    // A linked document and its accounting entry represent the same operation.
    // The invoice total is calculated independently from the ledger balances.
    const financeRows = entries.map(e => ({
      id: String(e.id), channel: e.kind, amount: e.amount, base: e.base,
      reference: e.link || '', title: e.concept || 'Movimiento',
      counterparty: e.sup || e.client || '', postedAt: financeChartDate(e.date),
      status: e.kind === 'in' ? (e.status === 'cobr' ? 'Cobrado' : cobrado(e) > 0 ? 'Parcial' : e.status === 'env' ? 'Facturado' : 'Pendiente') :
        e.status === 'cobr' ? 'Pagado' : e.status === 'pend' ? 'Pendiente' : 'Registrado',
      pendingRecognition: e.kind === 'in' && e.status === 'pend' && !invoices.some(invoice => invoice.ref === e.link),
      received: e.kind === 'in' ? (e.status === 'cobr' ? aCobrar(e) : cobrado(e)) : 0,
      outstanding: e.kind === 'in' ? pendienteCobro(e) : 0,
      receipts: e.kind === 'in' ? (e.cobros || []).map(c => ({ date: financeChartDate(c.date), amount: c.amount })).filter(c => c.date) : [],
      document: invoices.some(invoice => invoice.ref === e.link), attachment: Boolean(e.file && fileOk(e.file)),
    }));
    return {
      name: name(p), budget: p.total || null, forecast: planPrevisto(p), entries: financeRows,
      invoices: invoices.map(invoice => ({ ref: invoice.ref, date: financeChartDate(invoice.date), amount: invoice.total })),
    };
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
      saveIssue: _syncReview || _syncPhase === 'retry', draft: drafts.get(entry.key) || '' };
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
      export: (from, to) => {
        const p = requireFinance(), { moves } = ModernoProjectFinance.calculate(finance(p), from, to);
        if (moves.length) download((p.num || 'proyecto') + '-movimientos.csv', new Blob([ModernoProjectFinance.csv(moves)], { type: 'text/csv;charset=utf-8' }));
      },
      manage: () => { requireFinance(); entry.details(); },
      documents: () => { requireFinance(); projTab('archivos'); },
      movement: (id, action) => {
        const p = requireFinance();
        const { entries, visible } = ModernoProjectDrive.projectSources(p);
        const row = entries.find(e => String(e.id) === id && visible(e));
        if (!row) return;
        const document = ModernoProjectDrive.catalogue(p, ModernoProjectDrive.projectSources(p));
        const invoice = [...document.values()].find(record => record.kind === 'factura' && record.document.ref === row.link);
        if (action === 'receipt' && row.file && fileOk(row.file)) return gastoFile(row.id);
        if (action === 'view' && invoice) return openSavedDocument('factura', invoice.document);
        if (action === 'view' && row.file && fileOk(row.file)) return gastoFile(row.id);
        if (action === 'view') editEntry(row.id);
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
    const status = document.getElementById('syncTag');
    if (status && section === 'conversaciones') entry.observer.observe(status, { attributes: true, childList: true, subtree: true, characterData: true });
    const listeners = { signal: abort.signal };
    window.addEventListener('resize', () => position(entry), listeners);
    window.visualViewport?.addEventListener('resize', () => position(entry), listeners);
    window.addEventListener('scroll', () => position(entry), { ...listeners, capture: true });
    frame.addEventListener('load', () => {
      entry.loaded = true;
      attach(entry);
      publish(entry);
    }, { ...listeners, once: true });
    frame.src = '/brand/project-finance-chat/frame.html?v=1';
    document.body.append(frame);
    position(entry);
  }

  return { canFinance, canChat, show, suspend, stop: stopped, unread, reset() { stopped(); drafts.clear(); } };
})();

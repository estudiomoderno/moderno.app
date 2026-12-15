/* The center reads the records already visible to this session. Only read state is stored separately. */
(function (root) {
  'use strict';

  const array = value => Array.isArray(value) ? value : [];
  const keyOf = (kind, ...parts) => kind + ':' + JSON.stringify(parts);
  const legacyKey = row => keyOf('legacy', row.id || [row.txt, row.when, row.view, row.arg]);
  const norm = value => String(value || '').trim().toLocaleLowerCase();
  const timestamp = value => typeof value === 'number' ? value : Date.parse(value);
  const recent = (value, now) => Number.isFinite(timestamp(value)) && now - timestamp(value) < 60 * 86400000;
  const titleOf = (value, fallback) => String(value || fallback).slice(0, 170);
  const done = task => task.done === true || task.col === 'listo';

  function dateOf(value) {
    const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
    const es = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(value || '');
    const date = iso?.[0] || (es && [es[3], es[2].padStart(2, '0'), es[1].padStart(2, '0')].join('-'));
    if (!date) return '';
    const utc = new Date(date + 'T12:00:00Z');
    return Number.isFinite(utc.getTime()) && utc.toISOString().slice(0, 10) === date ? date : '';
  }

  function nextMonthPeriod(date) {
    if (!date) return '';
    const value = new Date(date + 'T12:00:00Z');
    value.setUTCDate(value.getUTCDate() + 30);
    return value.toISOString().slice(0, 10);
  }

  const projectNote = p => [p.num, p.name].filter(Boolean).join(' · ');
  const dateLabel = day => day && day.split('-').reverse().join('/');

  function projectRows(projects, { today, now, member, canChat, work }) {
    const rows = [];
    const myNames = new Set([member.name, member.mail, member.email].map(norm).filter(Boolean));
    const isOther = item => item.authorId ? String(item.authorId) !== String(member.id) : !myNames.has(norm(item.who));
    for (const project of projects) {
      const p = project.id;
      const summary = projectNote(project);
      for (const [taskIndex, task] of array(project.tasks).entries()) {
        const taskKey = task.id ?? [taskIndex, task.title];
        const taskDate = dateOf(task.due);
        const overdue = Boolean(taskDate && taskDate < today);
        const issue = task.type === 'Incidencia';
        rows.push({
          key: keyOf('task', p, taskKey), type: 'task', project: p, id: task.id, taskIndex, active: !done(task),
          signal: `${issue}-${overdue}`, revision: taskDate, category: issue ? (overdue ? 'Incidencia vencida' : 'Incidencia') : (overdue ? 'Tarea vencida' : 'Tarea pendiente'),
          title: titleOf(task.title, 'Tarea'), detail: [summary, dateLabel(taskDate)].filter(Boolean).join(' · '),
        });
        for (const comment of array(task.comments)) {
          if (!isOther(comment) || !recent(comment.ts, now)) continue;
          rows.push({ key: keyOf('comment', p, taskKey, comment.cid || comment.ts, comment.who), type: 'task', project: p, id: task.id, taskIndex,
            active: true, category: 'Comentario de colaborador', title: titleOf(task.title, 'Tarea'),
            detail: titleOf([comment.who, comment.txt].filter(Boolean).join(' · '), 'Comentario'), time: timestamp(comment.ts) });
        }
      }
      for (const chapter of work(project, today)) {
        const late = chapter.works.filter(task => task.late);
        const behind = Boolean(dateOf(chapter.end) && chapter.end < today && chapter.works.some(task => !task.done));
        rows.push({ key: keyOf('chapter', p, chapter.key), type: 'project', section: 'obra', project: p,
          active: behind || late.length > 0, signal: String(chapter.end || ''), category: 'Retraso de obra',
          title: titleOf(chapter.title, 'Capítulo'), detail: [summary, behind ? dateLabel(chapter.end) : '',
            late.length ? `${late.length} ${late.length === 1 ? 'trabajo vencido' : 'trabajos vencidos'}` : ''].filter(Boolean).join(' · ') });
      }
      for (const item of array(project.comments)) {
        if (!String(item.cid || '').startsWith('project-change-') || !isOther(item) || !recent(item.ts, now)) continue;
        rows.push({ key: keyOf('activity', p, item.cid), type: 'project', project: p, active: true,
          category: 'Actividad de colaboradores', title: summary, detail: titleOf(item.txt, item.who || 'Equipo'), time: timestamp(item.ts) });
      }
      if (!canChat) continue;
      for (const message of array(project.internalChat)) {
        if (!message.id || !isOther(message) || !recent(message.ts, now)) continue;
        rows.push({ key: keyOf('message', p, message.id), type: 'project', project: p, section: 'conversaciones',
          active: true, category: 'Conversación del equipo', title: summary, detail: titleOf(message.txt, 'Archivo adjunto'), time: timestamp(message.ts) });
      }
    }
    return rows;
  }

  function accountingRows(entries, { today, canFinance, canBrand, visibleProjects, pending, format }) {
    if (!canFinance) return [];
    const rows = [];
    for (const entry of entries) {
      const projectId = entry.pid || entry.projectId;
      if (entry.id == null || !canBrand(entry) || (projectId && !visibleProjects.has(String(projectId)))) continue;
      if (!['in', 'out'].includes(entry.kind)) continue;
      const incoming = entry.kind === 'in';
      const deadline = dateOf(entry.due) || (incoming ? nextMonthPeriod(dateOf(entry.date)) : '');
      const isLate = Boolean(deadline && deadline < today);
      const balance = Number(pending(entry));
      const active = Number.isFinite(balance) && balance > 0 && (incoming || isLate);
      const category = incoming ? (isLate && entry.link ? 'Factura vencida' : 'Cobro pendiente') : 'Pago vencido';
      rows.push({ key: keyOf('accounting', entry.id), type: 'accounting', id: entry.id, active, category, signal: category, revision: deadline,
        title: titleOf(entry.link || entry.concept, incoming ? 'Ingreso' : 'Gasto'),
        detail: [active ? format(balance) : '', dateLabel(deadline)].filter(Boolean).join(' · '),
      });
    }
    return rows;
  }

  function calendarRows(events, { today, canCalendar, canBrand }) {
    if (!canCalendar) return [];
    return events.flatMap(({ id, date, title, startTime, ...event }) => {
      const day = dateOf(date);
      if (!day || !canBrand(event)) return [];
      const moment = dateOf(event.reminderDate) || day;
      return [{ key: keyOf('calendar', id ?? [day, title, startTime]), type: 'calendar', date: day, active: moment === today, revision: moment,
        category: 'Recordatorio', title: titleOf(title, 'Cita de calendario'), detail: [dateLabel(day), startTime].filter(Boolean).join(' · ') }];
    });
  }

  function collect(state, options) {
    const projects = options.canProjects ? array(state.projects).filter(p => !p.tpl && p.status !== 'Archivado' && options.canBrand(p)) : [];
    const visibleProjects = new Set(projects.map(p => String(p.id)));
    const saved = array(state.notifs).filter(n => n.txt && options.canLegacy(n, visibleProjects));
    const history = saved.map(n => ({ key: legacyKey(n), templateRead: n.read === true, type: 'legacy',
      active: true, category: 'Actividad', title: titleOf(n.txt, 'Notificación'), detail: String(n.when || ''), route: n.view, arg: n.arg,
      time: timestamp(n.ts) }));
    return [...new Map([
      ...projectRows(projects, options),
      ...accountingRows(array(state.entries), { ...options, visibleProjects }),
      ...calendarRows(array(state.cal?.events), options),
      ...history,
    ].map(row => [row.key, row])).values()];
  }

  // The key describes the source record. Its signal distinguishes a new
  // reminder date or a transition such as pending to overdue.
  const receiptKey = row => JSON.stringify([row.key, row.signal || '', row.revision || '']);

  function reconcile(rows, ledger, now) {
    const next = Object.assign(Object.create(null), Object.fromEntries(
      Object.entries(ledger).filter(([, state]) => now - state.time < 60 * 86400000).slice(-6000)
    ));
    const entries = [];
    for (const row of rows) {
      const previous = ledger[row.key];
      if (!row.active && !previous) continue;
      const signal = row.signal || '';
      const changed = !previous || row.active && (!previous.active || previous.signal !== signal ||
        previous.revision !== undefined && previous.revision !== row.revision);
      const state = { active: row.active, read: row.active ? (changed ? row.templateRead === true : previous.read) : true,
        time: changed ? (Number.isFinite(row.time) ? row.time : now) : previous.time, signal,
        revision: row.revision,
        cleared: !changed && previous.cleared === true };
      next[row.key] = state;
      if (!state.cleared) entries.push({ ...row, read: state.read, time: state.time });
    }
    return { ledger: next, entries: entries.sort((a, b) => Number(a.read) - Number(b.read) || b.time - a.time) };
  }

  const model = { collect, reconcile, receiptKey, legacyKey };
  if (typeof module !== 'undefined') { module.exports = model; return; }
  root.ModernoNotificationRecords = model;
})(globalThis);

if (typeof document !== 'undefined') window.ModernoNotificationCenter = (() => {
  'use strict';

  let center, sync, notificationsHost, statusHost, toaster, owner = '', cached = '', queue = false;
  let latest = '', ledger = {}, receipts, checkAgain = false, feedback = null, feedbackQueued = false, retrying = false;
  let saveContext = null;
  const narrow = window.matchMedia('(max-width:767px)');
  const signedIn = () => Boolean(state.sessionUser && document.getElementById('loginScreen')?.style.display !== 'grid' &&
    !state.portalAnon && !['portalcli', 'portalobra'].includes(state.view));
  const available = () => signedIn() && !_accessLoading && ['admin', 'miembro', 'colaborador'].includes(_accessRole);
  const scope = () => JSON.stringify([LS_KEY, ESTUDIO_ID, state.sessionUser?.id || meMail()]);
  const saveArea = () => JSON.stringify([state.view, state.brandFilter,
    state.view === 'estancia' || state.view === 'proyecto' ? state.currentProject : null,
    state.view === 'estancia' ? state.currentRoom : state.view === 'proyecto' ? state.projTab : null]);
  const saveAnchors = {
    facturas: '[data-document-editor], [data-finance-grid-book]',
    presupuestos: '[data-document-editor], [data-finance-grid-book]',
    contabilidad: '[data-finance-grid-book]',
    agenda: '[data-agenda-grid]',
    biblioteca: '[data-product-library]',
    documentos: '#office-documents',
    estancia: '.shopping-room-view',
    proyecto: '#project-tab-panel',
  };
  const storageKey = id => 'moderno-notification-read:' + id;
  const brandVisible = value => !value.brand || value.brand === 'both' ||
    wsVisible(value.brand) && (!state.brandFilter || ['all', value.brand].includes(state.brandFilter));
  const financial = () => _accessRole === 'admin' && canView('contabilidad');
  const rawPending = entry => window.ModernoProjectFinance?.balance?.(entry)?.pending ??
    (entry.kind === 'in' ? pendienteCobro(entry) : entry.status === 'cobr' ? 0 : aCobrar(entry));

  function legacyVisible(row, projects) {
    if (row.owner && (row.owner !== (state.sessionUser?.id || meMail()) || row.study !== ESTUDIO_ID)) return false;
    if (!brandVisible(row)) return false;
    if (!row.view) return true;
    if (row.view === 'proyecto') return projects.has(String(row.arg));
    if (row.view === 'contabilidad' || row.view === 'facturas') return financial();
    return ['home', 'calendario', 'workspace', 'ajustes', 'oficina'].includes(row.view) && canView(row.view);
  }

  function write() {
    const value = JSON.stringify(ledger);
    if (cached === value) return;
    cached = value;
    try { localStorage.setItem(storageKey(owner), value); } catch {}
  }

  function stored(id) {
    let value = '';
    try {
      value = localStorage.getItem(storageKey(id)) || '{}';
      const object = JSON.parse(value);
      if (object && !Array.isArray(object) && typeof object === 'object') {
        cached = value;
        return Object.fromEntries(Object.entries(object).filter(([, entry]) => entry && typeof entry.read === 'boolean' &&
          typeof entry.active === 'boolean' && typeof entry.signal === 'string' && Number.isFinite(entry.time)));
      }
    } catch {}
    cached = '';
    return {};
  }

  function snapshot() {
    const identity = scope();
    // The local-only mode is used by the app's isolated fixtures. A signed-in
    // Supabase session always uses the same durable receipts on each device.
    const api = ESTUDIO_ID && state.sessionUser?.id && typeof sb?.rpc === 'function' ? sb : null;
    if (identity !== owner || receipts?.api !== api) {
      owner = identity;
      ledger = stored(owner);
      receipts = { identity, api, study: ESTUDIO_ID, user: state.sessionUser?.id, read: new Set(), checked: new Set(),
        digests: new Map(), pending: new Set(), lookup: false, lookupFailed: false, failed: null, marking: false };
    }
    const now = Date.now();
    const options = { now, today: ModernoDaily.today(), member: state.sessionUser, canProjects: canView('proyecto'),
      canChat: window.ModernoProjectFinanceChat?.canChat() === true, canFinance: financial(), canBrand: brandVisible,
      work: (p, day) => window.ModernoProjectWork?.rows(p.obraF, day) || [],
      canCalendar: canView('calendario'), canLegacy: legacyVisible, pending: rawPending, format: fmt };
    const received = ModernoNotificationRecords.reconcile(ModernoNotificationRecords.collect(state, options), ledger, now);
    ledger = received.ledger;
    write();
    return received.entries.filter(row => row.active).map(row => ({ ...row, receipt: ModernoNotificationRecords.receiptKey(row) }));
  }

  const sameSession = context => Boolean(context && context === receipts && context.identity === scope() && available());
  const isPending = (context, row) => !row.read && !context.read.has(row.receipt) && !context.pending.has(row.receipt);

  function rememberReads(rows) {
    for (const row of rows) {
      const saved = ledger[row.key];
      if (saved?.active && ModernoNotificationRecords.receiptKey({ key: row.key, ...saved }) === row.receipt) saved.read = true;
    }
    write();
  }

  async function requestReceipts(context, rows, mark = false) {
    const hashes = await Promise.all(rows.map(({ receipt }) => {
      if (!context.digests.has(receipt)) {
        const digest = crypto.subtle.digest('SHA-256', new TextEncoder().encode(receipt))
          .then(bytes => Array.from(new Uint8Array(bytes), value => value.toString(16).padStart(2, '0')).join(''));
        context.digests.set(receipt, digest);
      }
      return context.digests.get(receipt);
    }));
    if (!sameSession(context)) throw Error('La sesión ha cambiado');
    let timer;
    const controller = new AbortController();
    try {
      const request = context.api.rpc('app_avisos_leidos', {
        p_estudio: context.study, p_usuario: context.user, p_huellas: hashes, p_marcar: mark,
      });
      const { data, error } = await Promise.race([
        request.abortSignal?.(controller.signal) || request,
        new Promise((_, reject) => {
          timer = setTimeout(() => { controller.abort(); reject(Error('Tiempo de conexión agotado')); }, 15000);
        }),
      ]);
      if (error || !Array.isArray(data)) throw Error('No se pudo confirmar la lectura');
      const confirmed = new Set(data);
      if (mark && hashes.some(hash => !confirmed.has(hash))) throw Error('Confirmación de lectura incompleta');
      return rows.filter((_, index) => confirmed.has(hashes[index]));
    } finally { clearTimeout(timer); }
  }

  async function checkReceipts(context, rows, force) {
    if (!context.api || context.lookup || context.lookupFailed && !force) return;
    const pending = rows.filter(row => !context.read.has(row.receipt) && (force || !context.checked.has(row.receipt)));
    if (!pending.length) return;
    context.lookup = true;
    try {
      const oldReads = pending.filter(row => row.read);
      const confirmed = oldReads.length ? await requestReceipts(context, oldReads, true) : [];
      if (!sameSession(context)) return;
      const unread = pending.filter(row => !row.read);
      if (unread.length) confirmed.push(...await requestReceipts(context, unread));
      if (!sameSession(context)) return;
      context.lookupFailed = false;
      for (const row of pending) context.checked.add(row.receipt);
      for (const row of confirmed) context.read.add(row.receipt);
      if (context.failed?.every(row => context.read.has(row.receipt))) context.failed = null;
      rememberReads(confirmed);
    } catch { if (sameSession(context)) context.lookupFailed = true; }
    finally { context.lookup = false; if (sameSession(context)) refresh(); }
  }

  async function markRows(context, rows) {
    if (!rows.length || context.marking) return;
    if (!context.api) { rememberReads(rows); refresh(); return; }
    context.marking = true;
    context.failed = null;
    for (const row of rows) context.pending.add(row.receipt);
    refresh();
    try {
      const confirmed = await requestReceipts(context, rows, true);
      if (!sameSession(context)) return;
      for (const row of confirmed) {
        context.read.add(row.receipt);
        context.checked.add(row.receipt);
      }
      rememberReads(confirmed);
    } catch { if (sameSession(context)) context.failed = rows; }
    finally {
      context.marking = false;
      for (const row of rows) context.pending.delete(row.receipt);
      if (sameSession(context)) refresh();
    }
  }

  function mark(key) {
    if (!available()) return;
    const current = snapshot();
    const selected = current.filter(row => (key === null || row.key === key) && isPending(receipts, row));
    markRows(receipts, selected);
    return selected[0];
  }

  function retryRead() {
    if (!sameSession(receipts)) return;
    if (receipts.failed) markRows(receipts, receipts.failed);
    if (receipts.lookupFailed) refresh(true);
  }

  function legacyRead(record) {
    return owner === scope() && ledger[ModernoNotificationRecords.legacyKey(record)]?.read === true;
  }

  function jump(key) {
    if (!available() || scope() !== owner || _modalAbierto()) return;
    const row = mark(key);
    if (!row) return;
    if (row.type === 'legacy') { if (row.route) go(row.route, row.arg); return; }
    if (row.type === 'calendar') {
      go('calendario');
      if (state.view === 'calendario') WorkflowPolish.eventInfo(row.date);
      return;
    }
    if (row.type === 'accounting') {
      const record = state.entries.find(entry => entry.id === row.id);
      if (record?.kind === 'in') cobrosModal(record.id);
      if (record?.kind === 'out') editEntry(record.id);
      return;
    }
    const p = state.projects.find(project => project.id === row.project && brandVisible(project));
    if (!p) return;
    if (state.brandFilter !== 'all' && p.brand && ![p.brand, 'both'].includes(state.brandFilter)) {
      projectChangeSpace(p.brand);
      if (state.brandFilter !== p.brand) return;
    }
    if (row.type === 'task') {
      const position = row.id == null ? row.taskIndex : p.tasks.findIndex(task => task.id === row.id);
      if (position >= 0) taskModal(p.id, position);
      return;
    }
    projectOpen(p.id);
    if (state.view === 'proyecto' && state.currentProject === p.id && row.section) projTab(row.section);
  }

  function location() {
    const shell = document.getElementById('moderno-reui-shell');
    return shell ? (narrow.matches ? document.getElementById('desktop-header') : shell.querySelector('[data-slot=sidebar-header]')) :
      (narrow.matches ? document.getElementById('mHeader') : document.querySelector('.topbar'));
  }

  function paint() {
    queue = false;
    const component = window.ModernoProfileComponent;
    const place = available() && location();
    if (!place || !component) {
      center?.unmount();
      notificationsHost?.remove();
      center = notificationsHost = null;
      latest = '';
      if (!available()) receipts = null;
      feedbackPaint();
      return;
    }
    if (!notificationsHost) {
      notificationsHost = document.createElement('span');
      notificationsHost.id = 'moderno-notifications';
      notificationsHost.className = 'moderno-notification-trigger';
      center = component.mountNotifications(notificationsHost, () => notificationsHost?.remove());
      latest = '';
    }
    if (notificationsHost.parentNode !== place) place.append(notificationsHost);
    const rows = snapshot();
    const force = checkAgain;
    checkAgain = false;
    checkReceipts(receipts, rows, force);
    const entries = rows.filter(row => isPending(receipts, row) &&
      (!receipts.api || receipts.checked.has(row.receipt) || receipts.lookupFailed));
    const badge = document.getElementById('nBadge');
    if (badge) badge.textContent = entries.length ? String(entries.length) : '';
    const error = receipts.failed ? 'No se ha podido confirmar la lectura' :
      receipts.lookupFailed ? 'No se han podido consultar los avisos nuevos' : '';
    const props = { entries, error, marking: receipts.marking,
      loading: receipts.lookup && !receipts.lookupFailed && !entries.length };
    const signature = JSON.stringify(props);
    if (latest !== signature) {
      latest = signature;
      center.update({ ...props, onReadAll: () => mark(null), onOpen: jump, onRetry: retryRead, onShow: () => refresh(true) });
    }
    feedbackPaint();
  }

  function refresh(force = false) {
    if (force === true) checkAgain = true;
    if (!queue) { queue = true; queueMicrotask(paint); }
  }
  function open() {
    refresh();
    requestAnimationFrame(() => notificationsHost?.shadowRoot?.querySelector('[data-notification-trigger]')?.click());
  }

  async function retry() {
    if (retrying) return;
    const identity = scope();
    retrying = true;
    feedbackPaint();
    try { await (_accessError ? cloudLoad() : syncRetrySave()); }
    catch (error) { if (scope() === identity) syncTag('err', error.message || 'El guardado sigue pendiente.'); }
    finally { retrying = false; feedbackPaint(); }
  }

  function rememberSaveContext({ ref = '' } = {}) {
    if (!signedIn()) return;
    const identity = scope(), area = saveArea();
    const reference = String(ref).slice(0, 100);
    if (saveContext?.identity !== identity) {
      saveContext = { identity, area, reference };
    } else if (saveContext.area !== area) {
      saveContext = { identity, area: null, reference: '' };
    } else if (saveContext.reference !== reference) {
      saveContext.reference = '';
    }
  }

  function feedbackPaint() {
    feedbackQueued = false;
    const next = signedIn() && _accessRole !== 'gestoria' && feedback?.identity === scope() ? feedback : null;
    if (!next || next.mode === 'hidden') {
      if (statusHost) {
        sync?.unmount(); statusHost.remove(); sync = statusHost = null;
        document.dispatchEvent(new Event('moderno:sync-feedback'));
      }
      return;
    }
    if (!statusHost) {
      statusHost = document.createElement('div');
      statusHost.id = 'moderno-sync-feedback';
      sync = ModernoProfileComponent.mountSyncFeedback(statusHost);
    }
    const view = document.getElementById('view');
    const inArea = saveContext?.identity === next.identity && saveContext.area === saveArea();
    const anchor = (inArea && saveAnchors[state.view] && view?.querySelector(saveAnchors[state.view])) || view;
    if (anchor && statusHost.nextElementSibling !== anchor) anchor.before(statusHost);
    const detail = inArea && saveContext.reference ? `${saveContext.reference}. ${next.detail}` : next.detail;
    sync.update({ ...next, detail, retry, retrying, details: syncDetails });
    document.dispatchEvent(new Event('moderno:sync-feedback'));
  }

  function showSync(next) {
    const mode = next.mode === 'err' || Boolean(_syncNotice) ? 'err' : 'hidden';
    const detail = mode === 'err' ? (_saveErr ? next.detail : _syncNotice || next.detail) : '';
    const identity = scope();
    if (saveContext?.identity !== identity || next.mode === 'ok' && mode === 'hidden') saveContext = null;
    if (feedback?.identity === identity && feedback.mode === mode && feedback.detail === detail) return;
    feedback = { mode, detail, identity };
    if (!feedbackQueued) { feedbackQueued = true; queueMicrotask(feedbackPaint); }
  }

  function action(msg) {
    if (!window.ModernoProfileComponent) return;
    if (!toaster) {
      const host = document.createElement('div');
      host.id = 'moderno-action-toasts';
      document.body.append(host);
      toaster = ModernoProfileComponent.mountActionToasts(host);
      toaster.update({});
    }
    ModernoProfileComponent.actionToast(msg);
  }

  narrow.addEventListener('change', refresh);
  document.addEventListener('moderno:app-shell', refresh);
  document.addEventListener('moderno:notification-count', refresh);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(true); });
  window.addEventListener('online', () => refresh(true));
  window.addEventListener('storage', event => { if (event.key === storageKey(owner)) { ledger = stored(owner); refresh(); } });
  const previousRender = render;
  render = function (...args) { try { return previousRender.apply(this, args); } finally { refresh(); } };
  setInterval(() => { if (!document.hidden && available()) refresh(true); }, 60000);
  refresh();
  if (state.sessionUser) syncRefresh();
  return { refresh, open, action, showSync, rememberSaveContext, legacyRead };
})();

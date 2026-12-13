window.IntegrationsUI = (() => {
  const driveConnector = window.ModernoGoogleDrive;
  const defaults = () => ({tab: 'catalog', query: '', category: 'all'});
  const identity = () => {
    const user = state.sessionUser;
    return user && ESTUDIO_ID && !_accessLoading ? [ESTUDIO_ID, user.id || user.mail, _accessRole].join('|') : '';
  };
  const isAdmin = () => _accessRole === 'admin';
  const isProduction = () => /^https:\/\/auth\.moderno\.app\/?$/.test(SUPABASE_URL);
  const isModernoPrueba = () => /^https:\/\/chsilowzrtumbcofspwv\.supabase\.co\/?$/.test(SUPABASE_URL);
  const canOpenMail = () => isProduction() && isAdmin() && canView('mail') && Boolean(window.ModernoMail?.open);
  const mailFailure = 'No se han podido consultar las cuentas de Mail de este espacio.';
  const disconnectFailure = 'No se ha podido desconectar esta cuenta. Vuelve a intentarlo.';
  let controls = defaults(), list = [], loadedFor = '', mailError = '', appleAvailable = false, calendar;
  let entry, pending, revision = 0;

  function render() {
    return '<div id="reui-integrations"><h1>Integraciones</h1><p role="status">Cargando el catálogo…</p></div>';
  }

  function show() {
    if (!entry?.host.isConnected || !entry.component) return;
    const hasStudy = Boolean(loadedFor);
    const drive = hasStudy ? driveConnector.status() : undefined;
    entry.component.update({
      controls, connections: drive ? [...list, drive] : list, appleAvailable, mailError, loading: Boolean(pending),
      production: isProduction(),
      canOpen: {
        projects: hasStudy && canView('proyectos'), contacts: hasStudy && canView('agenda'), calendar: hasStudy && canView('calendario'),
        drive: hasStudy && driveConnector.enabled(), mail: hasStudy && canOpenMail(), products: hasStudy && isProduction() && canView('biblioteca'),
      },
      onChange: next => { controls = next; queueMicrotask(show); }, onAction: act, onRetry: () => void load(),
    });
  }

  function reset() {
    pending = null;
    revision++;
    loadedFor = '';
    list = [];
    mailError = '';
    calendar = undefined;
    appleAvailable = false;
    controls = defaults();
  }

  function release() {
    if (!entry) return;
    const component = entry.component;
    entry = undefined;
    queueMicrotask(() => component?.unmount());
  }

  function leave() {
    if (!entry && !loadedFor) return;
    reset();
    release();
  }

  async function mailAccounts(studyId) {
    if (!isAdmin()) return [];
    const {data, error} = await sb.rpc('mail_connection_status', {p_estudio: studyId});
    if (error || !Array.isArray(data)) throw Error(mailFailure);
    // Status comes from the current actor's Vault-backed connections, without reading messages.
    return data.filter(row => row.provider === 'gmail' && typeof row.email === 'string' && typeof row.id === 'string')
      .map(row => ({
        id: row.id, provider: 'gmail', account: row.email,
        scope: 'Personal', status: row.status === 'connected' && row.lastCheckedAt ? 'connected' : 'review',
      }));
  }

  function load() {
    if (pending) return pending;
    const actor = identity(), studyId = ESTUDIO_ID;
    if (!actor || !sb) return Promise.resolve();
    const generation = revision;
    loadedFor = actor;
    const readCalendar = async () => {
      if (!isModernoPrueba() || !canView('calendario') || !window.ModernoCalendarSubscriptions) return undefined;
      calendar ||= window.ModernoCalendarSubscriptions.create({
        rpc: (name, args) => sb.rpc(name, args), backend: SUPABASE_URL, identity, study: () => ESTUDIO_ID,
      });
      return calendar.status();
    };
    const request = Promise.allSettled([mailAccounts(studyId), readCalendar()]).then(([mail, feed]) => {
      if (revision !== generation || actor !== identity()) return;
      list = mail.status === 'fulfilled' ? mail.value : [];
      mailError = mail.status === 'rejected' ? mailFailure : '';
      appleAvailable = feed.status === 'fulfilled' && Boolean(feed.value);
      if (feed.status === 'fulfilled' && feed.value?.issued) {
        list.push({id: 'calendario-personal', provider: 'apple-calendar', account: 'Calendario de Moderno', scope: 'Personal', status: 'issued'});
      }
    }).finally(() => {
      if (pending !== request) return;
      pending = null;
      show();
    });
    pending = request;
    show();
    return request;
  }

  async function act(action, id) {
    const actor = identity(), generation = revision;
    if (!actor || actor !== loadedFor) throw Error('Vuelve a abrir Integraciones para continuar.');
    function checkSession() {
      if (actor !== identity() || revision !== generation) throw Error('Tu sesión ha cambiado. Vuelve a abrir la integración.');
    }
    if (action === 'driveConnect' && driveConnector.enabled()) {
      await driveConnector.connect();
      checkSession();
      return;
    }
    if (action === 'driveDisconnect' && id === driveConnector.status()?.id) {
      await driveConnector.disconnect();
      checkSession();
      return;
    }
    if (action === 'projects' && canView('proyectos')) { go('proyectos'); return; }
    if (action === 'contacts' && canView('agenda')) { go('agenda'); return; }
    if (action === 'products' && isProduction() && canView('biblioteca')) { go('biblioteca'); return; }
    if (action === 'calendar' && canView('calendario')) { go('calendario'); return; }
    if (action === 'calendarExport' && canView('calendario')) { calIcsAll(); return; }
    if ((action === 'mail' || action === 'gmailConnect') && canOpenMail()) {
      go('mail');
      if (action === 'gmailConnect' && state.view === 'mail') window.ModernoMail.open('gmail', 'mail');
      return;
    }
    if (action === 'mailDisconnect' && isAdmin() && list.some(row => row.id === id && row.provider === 'gmail')) {
      const {data, error} = await sb.rpc('mail_connection_delete', {p_estudio: ESTUDIO_ID, p_connection: id});
      checkSession();
      if (error || data !== true) throw Error(disconnectFailure);
      await load();
      return;
    }
    if (isModernoPrueba() && appleAvailable && calendar && canView('calendario')) {
      if (action === 'appleRevoke') {
        await calendar.revoke();
        checkSession();
        await load();
        return;
      }
      if (action === 'appleOpen' || action === 'appleRotate') {
        const link = await (action === 'appleRotate' ? calendar.regenerate() : calendar.open());
        checkSession();
        await load();
        checkSession();
        return link;
      }
    }
    throw Error('La acción no está disponible en este espacio.');
  }

  function mount() {
    driveConnector.resetIfChanged();
    const host = document.getElementById('reui-integrations');
    const mountComponent = window.ModernoProfileComponent?.mountIntegrations;
    const actor = sb ? identity() : '';
    if (!host || !mountComponent || !state.sessionUser) { leave(); return; }
    if (loadedFor && loadedFor !== actor) { reset(); release(); }
    if (entry?.host !== host) {
      driveConnector.prepare();
      release();
      // A host can remain in the DOM during an access refresh. Use a fresh node for its Shadow Root.
      const target = host.shadowRoot ? host.cloneNode(false) : host;
      if (target !== host) host.replaceWith(target);
      const fallback = () => {
        const notice = target.cloneNode(false);
        notice.style.visibility = '';
        notice.innerHTML = '<h1>Integraciones</h1><p role="alert">No se ha podido cargar el catálogo. Vuelve a abrir la página.</p>';
        target.replaceWith(notice);
      };
      target.innerHTML = '';
      entry = {host: target, component: mountComponent(target, fallback)};
    }
    if (actor && loadedFor !== actor) void load();
    else show();
  }

  document.addEventListener('moderno:drive-connection', () => queueMicrotask(show));
  return {render, mount, leave};
})();

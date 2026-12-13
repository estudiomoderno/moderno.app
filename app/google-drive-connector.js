/* OAuth and Picker use a dedicated Google test application. Tokens stay in memory. */
window.ModernoGoogleDrive = (() => {
  const scope = 'https://www.googleapis.com/auth/drive.file';
  const config = window.MODERNO_GOOGLE_DRIVE_CONFIG;
  const hosts = new Set(['drive.google.com', 'docs.google.com']);
  const enabled = () => Boolean(config && SUPABASE_URL === 'https://chsilowzrtumbcofspwv.supabase.co');
  const actor = () => state.sessionUser?.id && ESTUDIO_ID && !_accessLoading
    ? JSON.stringify([state.sessionUser.id, ESTUDIO_ID]) : '';
  let account, credential, expiry, authorization, pickerRequest, gis, pickerModule;
  let observedActor = '', generation = 0, closePicker;
  const changed = () => document.dispatchEvent(new Event('moderno:drive-connection'));

  function clearToken() {
    clearTimeout(expiry);
    credential = undefined;
    changed();
  }
  function status() {
    if (!account || !actor() || account.owner !== actor()) return undefined;
    return {
      id: 'personal-drive', provider: 'drive', account: account.email, scope: 'Personal',
      permissions: 'Archivos seleccionados en la unidad compartida autorizada',
      status: credential && credential.expires > Date.now() ? 'connected' : 'review',
    };
  }
  function resetIfChanged() {
    const current = actor();
    if (observedActor === current) return;
    observedActor = current;
    generation++;
    closePicker?.();
    if (account && account.owner !== current) {
      account = undefined;
      clearToken();
    }
  }

  function script(url) {
    return new Promise((resolve, reject) => {
      const tag = document.createElement('script');
      tag.src = url;
      tag.async = true;
      const timer = setTimeout(fail, 15000);
      function fail() {
        clearTimeout(timer);
        tag.remove();
        reject(Error('Google no está disponible en este navegador. Vuelve a intentarlo.'));
      }
      tag.addEventListener('load', () => { clearTimeout(timer); resolve(); }, { once: true });
      tag.addEventListener('error', fail, { once: true });
      document.head.append(tag);
    });
  }
  function loadIdentity() {
    gis ||= script('https://accounts.google.com/gsi/client').catch(error => { gis = undefined; throw error; });
    return gis;
  }
  function loadPicker() {
    pickerModule ||= script('https://apis.google.com/js/api.js').then(() => new Promise((resolve, reject) => {
      gapi.load('picker', { callback: resolve, timeout: 10000, ontimeout: reject, onerror: reject });
    })).catch(() => { pickerModule = undefined; throw Error('No se pudo cargar el selector de Google Drive.'); });
    return pickerModule;
  }
  function prepare() {
    if (enabled()) void loadIdentity().catch(() => {});
  }

  async function get(path, fields, token) {
    const url = new URL('https://www.googleapis.com/drive/v3/' + path);
    url.searchParams.set('fields', fields);
    if (path.startsWith('files/')) url.searchParams.set('supportsAllDrives', 'true');
    const response = await fetch(url, {
      headers: { Authorization: 'Bearer ' + token.value },
      credentials: 'omit', signal: AbortSignal.timeout(15000),
    });
    if (response.status === 401 && credential === token) clearToken();
    if (!response.ok) throw Error('Google Drive no confirmó el acceso. Revisa la autorización y vuelve a intentarlo.');
    return response.json();
  }

  async function connect() {
    resetIfChanged();
    const owner = actor(), attempt = generation;
    if (!enabled() || !owner) throw Error('Google Drive no está configurado en este espacio.');
    if (authorization) throw Error('Ya hay una autorización de Google Drive en curso.');
    authorization = true;
    try {
      if (!window.google?.accounts?.oauth2) await loadIdentity();
      if (actor() !== owner || attempt !== generation) throw Error('La sesión ha cambiado.');
      const oauth = window.google.accounts.oauth2;
      const result = await new Promise((resolve, reject) => {
        oauth.initTokenClient({
          client_id: config.clientId,
          scope,
          include_granted_scopes: false,
          callback: resolve,
          error_callback: () => reject(Error('Se cerró la autorización de Google o el navegador bloqueó la ventana.')),
        }).requestAccessToken({ prompt: 'select_account' });
      });
      const seconds = Number(result.expires_in);
      if (result.error || !result.access_token || !Number.isFinite(seconds) || seconds <= 0 ||
          !oauth.hasGrantedAllScopes(result, scope)) throw Error('Google no concedió el permiso para los archivos seleccionados.');
      const token = { value: result.access_token, expires: Date.now() + seconds * 1000 };
      const { user } = await get('about', 'user(emailAddress)', token);
      if (actor() !== owner || attempt !== generation || Date.now() >= token.expires) throw Error('La sesión ha cambiado o la autorización ha caducado.');
      if (!user?.emailAddress) throw Error('Google Drive no ha podido verificar la cuenta.');
      clearTimeout(expiry);
      account = { owner, email: user.emailAddress };
      credential = token;
      expiry = setTimeout(clearToken, Math.min(2147483647, token.expires - Date.now()));
      changed();
    } finally { authorization = undefined; }
  }

  async function disconnect() {
    if (!status()) return;
    const token = credential;
    if (token) {
      const result = await new Promise(resolve => {
        const timer = setTimeout(resolve, 15000);
        window.google.accounts.oauth2.revoke(token.value, response => { clearTimeout(timer); resolve(response); });
      });
      if (!result?.successful) throw Error('Google no confirmó la desconexión. Vuelve a intentarlo.');
    }
    if (credential === token) {
      account = undefined;
      clearToken();
    }
  }

  function link(value) {
    try {
      const url = new URL(value);
      if (url.protocol === 'https:' && !url.port && !url.username && !url.password && hosts.has(url.hostname)) return url.href;
    } catch {}
    return '';
  }

  async function pick(valid) {
    if (status()?.status !== 'connected') throw Error('Conecta Google Drive desde Integraciones.');
    if (pickerRequest) throw Error('Ya hay un selector abierto.');
    const token = credential, owner = actor();
    const available = () => owner === actor() && token === credential && status()?.status === 'connected' && valid();
    pickerRequest = true;
    try {
      await loadPicker();
      if (!available()) throw Error('El proyecto o la autorización han cambiado.');
      const picker = window.google.picker;
      const fileId = await new Promise((resolve, reject) => {
        const view = new picker.DocsView(picker.ViewId.DOCS)
          .setEnableDrives(true).setIncludeFolders(true).setSelectFolderEnabled(false).setParent(config.driveId);
        const dialog = new picker.PickerBuilder()
          .setAppId(config.appId).setDeveloperKey(config.apiKey).setOAuthToken(token.value)
          .setOrigin(location.origin).addView(view)
          .setCallback(data => {
            if (data.action === picker.Action.CANCEL) resolve(undefined);
            if (data.action === picker.Action.PICKED) resolve(data.docs?.[0]?.id);
            if (data.action === 'error') reject(Error('Google Picker no pudo seleccionar el archivo.'));
          }).build();
        closePicker = () => { resolve(undefined); dialog.setVisible(false); };
        dialog.setVisible(true);
      });
      if (!fileId) return undefined;
      if (!available() || !/^[\w-]{1,200}$/.test(fileId)) throw Error('La selección ya no está disponible.');
      const file = await get('files/' + fileId, 'id,name,driveId,webViewLink,mimeType,trashed', token);
      if (!available()) throw Error('El proyecto o la autorización han cambiado.');
      const url = link(file.webViewLink);
      if (file.id !== fileId || file.driveId !== config.driveId || !url || !file.name || file.trashed ||
          ['application/vnd.google-apps.folder', 'application/vnd.google-apps.shortcut'].includes(file.mimeType)) {
        throw Error('Elige un documento de la unidad compartida autorizada.');
      }
      return { fileId, name: String(file.name).slice(0, 250), url };
    } finally { closePicker = undefined; pickerRequest = undefined; }
  }

  return { enabled, status, prepare, connect, disconnect, pick, link, resetIfChanged };
})();

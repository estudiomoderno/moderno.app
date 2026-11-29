/* The app displays an unverified contact separately from the Auth identity. */
window.ModernoPasswordAccess = (() => {
  const suffix = '@acceso.moderno.invalid';
  const direct = user => user?.app_metadata?.moderno_direct_signup === true && user.email?.endsWith(suffix);
  const email = user => direct(user) ? user.app_metadata.moderno_contact_email : user?.email;
  let recovery = new URLSearchParams(location.search).get('recuperar') === 'registro';
  let takingRecovery = false;
  let recoveryDevice;

  function device() {
    if (recoveryDevice) return recoveryDevice;
    const key = 'moderno.password.recovery-device';
    try { recoveryDevice = localStorage.getItem(key); } catch {}
    if (!/^[a-f0-9]{64}$/.test(recoveryDevice || '')) {
      recoveryDevice = Array.from(crypto.getRandomValues(new Uint8Array(32)), value=>value.toString(16).padStart(2,'0')).join('');
      try { localStorage.setItem(key,recoveryDevice); } catch {}
    }
    return recoveryDevice;
  }

  function endpoint() {
    const backend = new URL(SUPABASE_URL);
    return new URL('/functions/v1/alta-directa',
      backend.origin === 'https://auth.moderno.app' ? 'https://cgqtylvaapwbuwqvpjtb.supabase.co' : backend.origin);
  }

  async function call(action, fields, token) {
    try {
      const response = await fetch(endpoint(), {
        method: 'POST', credentials: 'omit', cache: 'no-store', redirect: 'error',
        signal: AbortSignal.timeout(20_000),
        headers: {'Content-Type':'application/json', ...(token ? {Authorization:'Bearer '+token} : {})},
        body: JSON.stringify({action, device:device(), ...fields}),
      });
      const data = await response.json();
      if (response.ok) return {data};
      return {error: {status: response.status, code: data.error}};
    } catch {
      return {error: {status: 503, code:'unavailable'}};
    }
  }

  async function openSession(action, fields) {
    const {data, error} = await call(action, fields);
    if (error) return {error};
    if (!data?.access_token || !data?.refresh_token) return {error:{code:'unavailable'}};
    return sb.auth.setSession({access_token: data.access_token, refresh_token: data.refresh_token});
  }

  async function login({email, password}, {allowDirect = true} = {}) {
    const legacyEmail = email.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const legacy = await sb.auth.signInWithPassword({email:legacyEmail, password});
    const error = legacy.error;
    if (!allowDirect || !error || (!['invalid_credentials', 'email_not_confirmed'].includes(error.code)
      && !/invalid.*(credentials|login)/i.test(error.message))) return legacy;
    const registered = await openSession('login', {email, password});
    return registered.error ? legacy : registered;
  }

  async function signup(values) {
    const created = await openSession('signup', values);
    if (created.error?.code !== 'signup_unavailable') return created;
    // An existing account or an interrupted signup can resume with its own password.
    const existing = await login(values);
    if (!existing.error || existing.error.status === 429 || existing.error.status >= 500) return existing;
    return created;
  }

  function finishRecovery() {
    recovery = false;
    const url = new URL(location.href);
    url.searchParams.delete('recuperar');
    history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  }

  function handleRecovery(session) {
    if (!recovery) return false;
    if (takingRecovery) return true;
    if (!session) {
      finishRecovery();
      toast('El enlace ya no está disponible. Solicita uno nuevo.');
      return false;
    }
    takingRecovery = true;
    // Supabase forbids calling Auth again from inside its event callback.
    setTimeout(async () => {
      try {
        const {data, error} = await call('recover', {}, session.access_token);
        if (error || !data?.token_hash) throw Error('La recuperación no está disponible.');
        const result = await sb.auth.verifyOtp({type:'recovery', token_hash:data.token_hash});
        if (result.error || !result.data?.session || !direct(result.data.session.user)) throw Error('La recuperación no está disponible.');
        finishRecovery();
        ModernoOnboarding.enter(result.data.session.user, false, sbEnter);
        setTimeout(passResetModal, 400);
      } catch {
        await sb.auth.signOut({scope:'local'}).catch(() => {});
        finishRecovery();
        showLogin(true);
        toast('No se pudo abrir la recuperación. Solicita un enlace nuevo.');
      }
    }, 0);
    return true;
  }

  return {
    direct, email, handleRecovery,
    beginRecovery: email => call('reset', {email}),
    signup, login,
  };
})();

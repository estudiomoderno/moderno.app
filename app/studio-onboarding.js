/* The registration wizard uses the app's existing verified identity and studio APIs. */
window.ModernoOnboarding = (() => {
  const prefix = 'moderno:studio-registration:';
  const googleKey = prefix + 'google';
  const types = ['interiorismo', 'arquitectura', 'construccion'];
  const sizes = ['solo', 'small', 'team', 'department', 'midmarket', 'company', 'enterprise', 'global'];
  let active;
  let module;
  let retryPassword;

  function stored(key) {
    try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; }
  }

  function remember(key, value) {
    try {
      if (value == null) sessionStorage.removeItem(key);
      else sessionStorage.setItem(key, JSON.stringify(value));
    } catch {}
  }

  function canStart(user) {
    const googleTime = stored(googleKey);
    return user.user_metadata?.moderno_studio_setup === 'pending' || Boolean(stored(prefix + user.id))
      || (user.app_metadata?.provider === 'google' && typeof googleTime === 'number' && Date.now() - googleTime < 20 * 60_000);
  }

  function reset() {
    const setup = active;
    active = null;
    if (setup?.unmount) setup.unmount();
    const host = document.getElementById('studio-onboarding');
    if (host) host.hidden = true;
  }

  function assertActive(setup) {
    if (setup !== active) throw Error('Tu sesión ha cambiado. Vuelve a entrar para continuar.');
  }

  async function verifiedUser(setup) {
    const {data, error} = await sb.auth.getUser();
    assertActive(setup);
    if (error || data?.user?.id !== setup.user.id || !data.user.email_confirmed_at) {
      throw Error('No se pudo verificar tu sesión. Vuelve a entrar y comprueba tu correo.');
    }
    return data.user;
  }

  async function membership(user) {
    const {data, error} = await sb.from('miembros').select('estudio_id,rol').eq('user_id', user.id).limit(1).maybeSingle();
    if (error) throw Error('No se pudo comprobar tu acceso a un estudio.');
    return data;
  }

  function open(setup, user) {
    if (setup !== active) return;
    remember(googleKey, null);
    remember(setup.key, null);
    reset();
    setup.enter(user, setup.greet);
  }

  function initialDraft(fullName = '', preferredTimezone) {
    const timezone = preferredTimezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
    return {
      step: 1, fullName, timezone: Intl.supportedValuesOf('timeZone').includes(timezone) ? timezone : 'UTC',
      role: '', discoverySource: '', discoveryOther: '', workspaceName: '', teamSize: '',
    };
  }

  function saveDraft(setup) {
    if (setup.key) remember(setup.key, {draft: setup.draft, createdStudy: setup.createdStudy});
  }

  function takeGoogleReturn() {
    const url = new URL(location.href);
    const state = url.searchParams.get('registro_google');
    if (!state) return;
    const saved = stored(googleKey);
    remember(googleKey, null);
    url.searchParams.delete('registro_google');
    history.replaceState(history.state, '', url.pathname + url.search + url.hash);
    if (saved?.state === state && Date.now() - saved.startedAt < 20 * 60_000) return saved.draft;
  }

  async function continueWithGoogle(draft) {
    const state = crypto.randomUUID();
    const redirect = new URL(routeAuthRedirect());
    redirect.searchParams.set('registro_google', state);
    remember(googleKey, {state, startedAt: Date.now(), draft});
    if (stored(googleKey)?.state !== state) throw Error('Permite que el navegador guarde el progreso para continuar con Google.');
    try {
      const {data, error} = await sb.auth.signInWithOAuth({
        provider: 'google', options: {redirectTo: redirect.href, queryParams: {prompt: 'select_account'}},
      });
      if (error || !data?.url) throw Error('No se pudo abrir Google. Vuelve a intentarlo.');
    } catch {
      remember(googleKey, null);
      throw Error('No se pudo abrir Google. Vuelve a intentarlo.');
    }
  }

  async function registerPassword(setup) {
    const credentials = setup.credentials;
    setup.acquiringSession = true;
    try {
      const {data, error} = await ModernoPasswordAccess.signup({...credentials, name: setup.draft.fullName.trim()});
      assertActive(setup);
      if (error?.code === 'weak_password' || error?.code === 'signup_unavailable') {
        retryPassword = {email: credentials.email, draft: setup.draft};
        reset();
        showLogin(true);
        document.getElementById('lgEmail').value = credentials.email;
        window.ModernoRegistration.showError(error.code === 'weak_password' ? 'Elige una contraseña más segura.'
          : 'Usa la contraseña de tu cuenta o recupera el acceso desde «Iniciar sesión».');
        return false;
      }
      if (error?.status === 429) throw Error('Hay demasiados intentos. Espera un momento.');
      if (error || !data?.user?.id) throw Error('No se pudo completar el registro. Vuelve a intentarlo.');
      setup.user = data.user;
      setup.credentials = null;
      setup.key = prefix + setup.user.id;
      setup.enter = sbEnter;
      saveDraft(setup);
      return true;
    } finally {
      setup.acquiringSession = false;
    }
  }

  async function create(setup, draft) {
    const fullName = draft.fullName.trim();
    const workspaceName = draft.workspaceName.trim();
    if (!fullName || fullName.length > 120 || !workspaceName || workspaceName.length > 120
      || !types.includes(draft.role) || !sizes.includes(draft.teamSize)
      || !(draft.timezone === 'UTC' || Intl.supportedValuesOf('timeZone').includes(draft.timezone))) {
      throw Error('Revisa el nombre, la zona horaria, el tipo de estudio y el tamaño del equipo.');
    }

    if (setup.google) return continueWithGoogle(draft);
    if (setup.credentials && !await registerPassword(setup)) return;
    const user = await verifiedUser(setup);
    const current = await membership(user);
    assertActive(setup);
    let study = setup.createdStudy;
    if (current && current.estudio_id !== study) {
      open(setup, user);
      return;
    }
    if (!current) {
      const {data, error} = await sb.rpc('unirse_al_estudio');
      assertActive(setup);
      if (error || !data?.estudio_id) throw Error('No se pudo crear el estudio. Vuelve a intentarlo.');
      // A generic registration can also match an invitation already on the server.
      if (data.nuevo !== true) {
        open(setup, user);
        return;
      }
      study = setup.createdStudy = data.estudio_id;
      saveDraft(setup);
    }

    const {data: role, error: roleError} = await sb.rpc('app_rol', {p_estudio: study});
    assertActive(setup);
    if (roleError || role !== 'admin') throw Error('No se pudo verificar la administración del estudio.');
    const renamed = await sb.from('estudios').update({nombre: workspaceName}).eq('id', study).select('id').single();
    assertActive(setup);
    if (renamed.error || renamed.data?.id !== study) throw Error('No se pudo guardar el nombre del estudio. Vuelve a intentarlo.');

    const [given_name, ...lastName] = fullName.split(/\s+/);
    const profile = await sb.auth.updateUser({data: {
      full_name: fullName, given_name, family_name: lastName.join(' '), timezone: draft.timezone,
      moderno_studio_setup: 'complete',
      moderno_studio_onboarding: {
        study, type: draft.role, teamSize: draft.teamSize, discovery: draft.discoverySource || null,
        discoveryOther: draft.discoverySource === 'other' ? draft.discoveryOther.trim() || null : null,
      },
    }});
    assertActive(setup);
    if (profile.error || profile.data?.user?.id !== user.id) throw Error('No se pudo guardar tu perfil. Vuelve a intentarlo.');

    open(setup, profile.data.user);
  }

  function loadView() {
    module ??= import('/reui-onboarding.js?v=2021').catch(error => { module = null; throw error; });
    return module;
  }

  async function mount(setup) {
    const host = document.getElementById('studio-onboarding');
    const {mountOnboarding} = await loadView();
    assertActive(setup);
    const unmount = await mountOnboarding(host, {
      initial: setup.draft,
      autoCreate: setup.autoCreate,
      onDraft(next) {
        host.scrollTop = 0;
        setup.draft = next;
        saveDraft(setup);
      },
      onCreate: next => create(setup, next),
      onCancel() {
        reset();
        if (setup.user) void sbLogout();
        else {
          showLogin(true);
          window.ModernoRegistration.showError('');
        }
      },
    });
    if (setup !== active) { unmount(); return; }
    const app = document.querySelector('body > .app');
    const previousInert = app?.inert;
    if (app) app.inert = true;
    setup.unmount = () => {
      if (app) app.inert = previousInert;
      unmount();
    };
    host.hidden = false;
    showLogin(false);
    globalThis.ModernoAppLoading?.refresh();
  }

  async function start(setup) {
    reset();
    active = setup;
    try { await mount(setup); }
    catch (error) {
      if (setup === active) reset();
      throw error;
    }
  }

  async function prepare(setup) {
    try {
      const user = await verifiedUser(setup);
      const current = await membership(user);
      assertActive(setup);
      const saved = stored(setup.key);
      setup.createdStudy = saved?.createdStudy;
      if ((current && current.estudio_id !== setup.createdStudy)
        || user.user_metadata?.moderno_studio_setup === 'complete') {
        open(setup, user);
        return;
      }

      setup.draft ??= saved?.draft ?? initialDraft(user.user_metadata?.full_name || user.user_metadata?.name, user.user_metadata?.timezone);
      saveDraft(setup);
      remember(googleKey, null);
      await mount(setup);
    } catch {
      if (setup !== active) return;
      reset();
      showLogin(true);
      globalThis.ModernoAppLoading?.refresh();
      window.ModernoRegistration?.showError('No se pudo abrir la configuración del estudio. Recarga la página para continuar.');
    }
  }

  return {
    startPassword({email, password, name}) {
      const draft = retryPassword?.email === email ? retryPassword.draft : initialDraft(name);
      retryPassword = null;
      return start({credentials:{email, password}, draft});
    },
    startGoogle: name => start({google:true, draft:initialDraft(name)}),
    resumeGoogle() {
      const draft = takeGoogleReturn();
      if (!draft) return false;
      void start({google:true, draft}).catch(() => window.ModernoRegistration?.showError('No se pudo continuar con Google. Vuelve a intentarlo.'));
      return true;
    },
    cancelGoogle: () => remember(googleKey, null),
    reset,
    async mountStart(host, onBack) {
      const {mountRegistrationProgress} = await loadView();
      return mountRegistrationProgress(host, onBack);
    },
    enter(user, greet, enter) {
      if (active?.user?.id === user.id || active?.acquiringSession) return;
      if (active) reset();
      const returned = takeGoogleReturn();
      const draft = user.app_metadata?.provider === 'google' ? returned : undefined;
      if (window.ModernoInvitations?.context() || (!draft && !canStart(user))) {
        remember(googleKey, null);
        enter(user, greet);
        return;
      }
      const setup = active = {user, greet, enter, key: prefix + user.id, draft, autoCreate:Boolean(draft)};
      // Auth callbacks must return before making any further calls to Supabase.
      setTimeout(() => { if (setup === active) void prepare(setup); }, 0);
    },
  };
})();

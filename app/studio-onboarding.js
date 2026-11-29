/* The registration wizard uses the app's existing verified identity and studio APIs. */
window.ModernoOnboarding = (() => {
  const prefix = 'moderno:studio-registration:';
  const googleKey = prefix + 'google';
  const types = ['interiorismo', 'arquitectura', 'construccion'];
  const sizes = ['solo', 'small', 'team', 'department', 'midmarket', 'company', 'enterprise', 'global'];
  let active;
  let module;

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
      || (user.app_metadata?.provider === 'google' && googleTime && Date.now() - googleTime < 20 * 60_000);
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

  function invitationsToSend(rows, user) {
    const invitations = rows.filter(row => row.email.trim()).map(row => ({
      email: row.email.trim().toLowerCase(),
      role: row.role,
    }));
    const emails = new Set();
    for (const {email, role} of invitations) {
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !['member', 'admin'].includes(role)) {
        throw Error('Revisa el correo y el rol de cada invitación.');
      }
      if (email === window.ModernoPasswordAccess.email(user)?.toLowerCase() || emails.has(email)) {
        throw Error('Usa un correo diferente para cada persona invitada y excluye el tuyo.');
      }
      emails.add(email);
    }
    return invitations;
  }

  async function sendInvitations(setup, study, invitations) {
    if (!invitations.length) return;
    let team;
    try { team = await sb.rpc('app_equipo', {p_estudio: study}); }
    catch { team = {error: true}; }
    assertActive(setup);
    const collaborator = team.data?.roles?.find(role => role.perfil === 'colaborador')?.id;
    let pending = 0;
    for (const {email, role} of invitations) {
      assertActive(setup);
      const admin = role === 'admin';
      try {
        if (team.error || (!admin && !collaborator)) throw Error('Rol no disponible');
        const {error} = await sb.rpc('app_equipo_invitar', {
          p_estudio: study, p_email: email, p_role_id: admin ? null : collaborator, p_admin: admin,
        });
        assertActive(setup);
        if (error) throw error;
        const session = await sb.auth.getSession();
        assertActive(setup);
        if (session.error || session.data?.session?.user?.id !== setup.user.id) throw Error('Sesión no disponible');
        await sendTeamInvitationMail(session.data.session, email, study);
      } catch {
        pending++;
      }
    }
    assertActive(setup);
    return pending ? 'No se confirmó el envío de ' + pending + (pending === 1 ? ' invitación. ' : ' invitaciones. ')
      + 'Puedes revisarlo en Ajustes → Equipo.' : undefined;
  }

  async function create(setup, draft, rows) {
    const fullName = draft.fullName.trim();
    const workspaceName = draft.workspaceName.trim();
    if (!fullName || fullName.length > 120 || !workspaceName || workspaceName.length > 120
      || !types.includes(draft.role) || !sizes.includes(draft.teamSize)
      || !(draft.timezone === 'UTC' || Intl.supportedValuesOf('timeZone').includes(draft.timezone))) {
      throw Error('Revisa el nombre, la zona horaria, el tipo de estudio y el tamaño del equipo.');
    }

    const user = await verifiedUser(setup);
    const invitations = invitationsToSend(rows, user);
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
      remember(setup.key, {draft: setup.draft, createdStudy: study});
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

    setup.user = profile.data.user;
    return sendInvitations(setup, study, invitations);
  }

  function loadView() {
    module ??= import('/reui-onboarding.js?v=2020').catch(error => { module = null; throw error; });
    return module;
  }

  async function prepare(setup) {
    const host = document.getElementById('studio-onboarding');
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

      const timezones = Intl.supportedValuesOf('timeZone');
      const timezone = user.user_metadata?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone;
      const draft = setup.draft = saved?.draft ?? {
        step: 1,
        fullName: user.user_metadata?.full_name || user.user_metadata?.name || '',
        timezone: timezones.includes(timezone) ? timezone : 'UTC',
        role: '', discoverySource: '', discoveryOther: '', workspaceName: '', teamSize: '',
      };
      remember(setup.key, {draft, createdStudy: setup.createdStudy});
      remember(googleKey, null);
      const {mountOnboarding} = await loadView();
      assertActive(setup);
      const unmount = await mountOnboarding(host, {
        initial: draft,
        onDraft(next) {
          host.scrollTop = 0;
          setup.draft = next;
          remember(setup.key, {draft: next, createdStudy: setup.createdStudy});
        },
        onCreate: (next, rows) => create(setup, next, rows),
        onOpen: () => open(setup, setup.user),
        onCancel() {
          reset();
          void sbLogout();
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
    } catch {
      if (setup !== active) return;
      reset();
      showLogin(true);
      globalThis.ModernoAppLoading?.refresh();
      window.ModernoRegistration?.showError('No se pudo abrir la configuración del estudio. Recarga la página para continuar.');
    }
  }

  return {
    beginGoogle: () => remember(googleKey, Date.now()),
    cancelGoogle: () => remember(googleKey, null),
    reset,
    async mountStart(host, onBack) {
      const {mountRegistrationProgress} = await loadView();
      return mountRegistrationProgress(host, onBack);
    },
    enter(user, greet, enter) {
      if (active?.user.id === user.id) return;
      if (active) reset();
      if (window.ModernoInvitations?.context() || !canStart(user)) {
        remember(googleKey, null);
        enter(user, greet);
        return;
      }
      const setup = active = {user, greet, enter, key: prefix + user.id};
      // Auth callbacks must return before making any further calls to Supabase.
      setTimeout(() => { if (setup === active) void prepare(setup); }, 0);
    },
  };
})();

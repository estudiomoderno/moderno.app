/* Presentation of the existing login. Authentication stays in index.html. */
(() => {
  function boot() {
    const screen = document.getElementById('loginScreen');
    const form = document.getElementById('lgAlt');
    const submit = document.getElementById('lg-mail');
    const password = document.getElementById('lgPass');
    const toggle = document.getElementById('login-password-toggle');
    const feedback = document.getElementById('login-feedback');
    const toast = document.getElementById('toast');
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let gridModule;
    let gridLoading;

    function loadReui() {
      gridLoading ??= import('/studio-login-grid.js?v=2015').catch(error => {
        gridLoading = undefined;
        throw error;
      });
      return gridLoading;
    }

    function syncGrid() {
      const active = screen.style.display !== 'none' && !document.hidden && !reducedMotion.matches;
      if (gridModule) {
        gridModule.setGridActive(active);
      } else if (active && !gridLoading) {
        loadReui().then(module => {
          gridModule = module;
          syncGrid();
        }).catch(error => console.warn('No se pudo cargar la animación del acceso.', error));
      }
    }

    function syncSubmit() {
      form.setAttribute('aria-busy', String(submit.disabled));
      // The legacy handler replaces the label during authentication.
      if (!submit.disabled && !submit.querySelector('[data-login-copy]')) {
        const label = document.createElement('span');
        label.dataset.loginCopy = 'enter';
        label.textContent = 'Entrar';
        submit.replaceChildren(label);
      }
    }

    function revealPassword(password, toggle) {
      const visible = password.type === 'password';
      password.type = visible ? 'text' : 'password';
      toggle.setAttribute('aria-pressed', String(visible));
      toggle.setAttribute('aria-label', visible ? 'Ocultar contraseña' : 'Mostrar contraseña');
      for (const icon of toggle.querySelectorAll('[data-login-password-icon]')) {
        icon.toggleAttribute('hidden', icon.dataset.loginPasswordIcon !== (visible ? 'visible' : 'masked'));
      }
    }
    toggle.addEventListener('click', () => revealPassword(password, toggle));

    const login = document.getElementById('login-step');
    const registration = document.getElementById('register-step');
    const verification = document.getElementById('register-verify-step');
    const register = document.getElementById('register-form');
    const registerButton = document.getElementById('register-submit');
    const registerGoogle = document.getElementById('register-google');
    const message = document.getElementById('register-status');
    const progress = document.getElementById('registration-progress');
    const pendingKey = `${LS_KEY}:signup-otp`;
    let sending = false;
    let openingVerification = false;
    let loadingProgress;
    let progressReady = false;

    function registrationBack() {
      if (sending) return;
      const target = verification.hidden ? 'register-open' : 'lgEmail';
      showStep(login, document.getElementById(target));
    }

    function syncRegistrationProgress() {
      if (!progress) return;
      const active = !registration.hidden || !verification.hidden;
      if (active && !loadingProgress && window.ModernoOnboarding?.mountStart) {
        loadingProgress = window.ModernoOnboarding.mountStart(progress, registrationBack).then(() => {
          progressReady = true;
          syncRegistrationProgress();
        }).catch(() => { loadingProgress = undefined; });
      }
      progress.hidden = !active || !progressReady;
      screen.classList.toggle('studio-registration-flow', !progress.hidden);
    }

    function showStep(step, focus) {
      login.hidden = step !== login;
      registration.hidden = step !== registration;
      verification.hidden = step !== verification;
      if (step !== verification) gridModule?.hideVerification();
      syncRegistrationProgress();
      screen.scrollTop = 0;
      focus?.focus();
    }

    function registrationMessage(text) {
      message.textContent = text;
      message.hidden = !text;
    }

    async function verifyEmail(email, resendAfter = 0) {
      if (openingVerification || !sb || window.ModernoInvitations?.context()) return false;
      openingVerification = true;
      try {
        const reui = await loadReui();
        gridModule = reui;
        syncGrid();
        if (screen.style.display === 'none') return false;
        showStep(verification);
        reui.showVerification(document.getElementById('register-verify-content'), {
          email,
          resendAfter,
          goBack: () => showStep(login, document.getElementById('lgEmail')),
          async verify(token) {
            try {
              const {data, error} = await sb.auth.verifyOtp({email, token, type: 'email'});
              if (error?.status === 429) return 'Hay demasiados intentos. Espera un momento.';
              if (error || !data?.session) return 'El código no es válido o ha caducado. Revisa el correo o solicita uno nuevo.';
              try { sessionStorage.removeItem(pendingKey); } catch {}
            } catch {
              return 'No se pudo verificar el código. Comprueba la conexión y vuelve a intentarlo.';
            }
          },
          async resend() {
            try {
              const {error} = await sb.auth.resend({type: 'signup', email, options: {emailRedirectTo: routeAuthRedirect()}});
              if (error?.status === 429) return 'Espera un momento antes de volver a pedir un código.';
              if (error) return 'No se pudo reenviar el código. Vuelve a intentarlo.';
            } catch {
              return 'No se pudo reenviar el código. Comprueba la conexión.';
            }
          },
        });
        return true;
      } catch {
        return false;
      } finally {
        openingVerification = false;
      }
    }

    document.getElementById('register-open').addEventListener('click', () => {
      if (window.ModernoInvitations?.context()) return;
      registrationMessage('');
      showStep(registration, document.getElementById('register-name'));
    });
    document.getElementById('register-back').addEventListener('click', registrationBack);
    const registerPassword = document.getElementById('register-password');
    const registerToggle = document.getElementById('register-password-toggle');
    registerToggle.addEventListener('click', () => revealPassword(registerPassword, registerToggle));

    register.addEventListener('submit', async event => {
      event.preventDefault();
      if (sending || window.ModernoInvitations?.context()) return;
      if (!sb) return registrationMessage('El registro no está disponible en este momento.');
      const fields = new FormData(register);
      const name = String(fields.get('name') || '').trim();
      const email = String(fields.get('email') || '').trim().toLowerCase();
      const pass = String(fields.get('password') || '');
      if (!name || !email || pass.length < 8) return registrationMessage('Completa los campos y usa al menos ocho caracteres en la contraseña.');
      sending = true;
      registerButton.disabled = registerGoogle.disabled = true;
      register.setAttribute('aria-busy', 'true');
      registrationMessage('');
      try {
        // Load the verification step before issuing a request that sends email.
        await loadReui();
        const {data, error} = await sb.auth.signUp({
          email,
          password: pass,
          options: {emailRedirectTo: routeAuthRedirect(), data: {full_name: name, moderno_auth_flow: 'signup-otp', moderno_studio_setup: 'pending'}},
        });
        if (error?.status === 429) return registrationMessage('Hay demasiados intentos. Espera un momento.');
        if (error?.code === 'weak_password') return registrationMessage('Elige una contraseña más segura.');
        if (error || data?.session) return registrationMessage('No se pudo iniciar el registro. Si ya tienes cuenta, inicia sesión.');
        try { sessionStorage.setItem(pendingKey, email); } catch {}
        registerPassword.value = '';
        if (!await verifyEmail(email, Date.now() + 60_000)) registrationMessage('No se pudo abrir la verificación. Vuelve a intentarlo.');
      } catch {
        registrationMessage('No se pudo iniciar el registro. Comprueba la conexión.');
      } finally {
        sending = false;
        registerButton.disabled = registerGoogle.disabled = false;
        register.removeAttribute('aria-busy');
      }
    });

    registerGoogle.addEventListener('click', async () => {
      if (sending || window.ModernoInvitations?.context()) return;
      if (!sb) return registrationMessage('El registro con Google no está disponible en este momento.');
      sending = true;
      registerButton.disabled = registerGoogle.disabled = true;
      registrationMessage('');
      let redirecting = false;
      try {
        window.ModernoOnboarding.beginGoogle();
        const {data, error} = await sb.auth.signInWithOAuth({provider: 'google', options: {redirectTo: routeAuthRedirect()}});
        redirecting = !error && Boolean(data?.url);
        if (!redirecting) registrationMessage('No se pudo abrir Google. Vuelve a intentarlo.');
      } catch {
        registrationMessage('No se pudo abrir Google. Comprueba la conexión.');
      } finally {
        if (!redirecting) {
          window.ModernoOnboarding.cancelGoogle();
          sending = false;
          registerButton.disabled = registerGoogle.disabled = false;
        }
      }
    });

    window.ModernoRegistration = {
      showError(text) {
        registrationMessage(text);
        showStep(registration);
      },
      resume(email) {
        // Older signups still confirm through the link in their own email.
        try {
          if (sessionStorage.getItem(pendingKey) === email) return verifyEmail(email);
        } catch {}
        return false;
      },
    };

    reducedMotion.addEventListener('change', syncGrid);
    document.addEventListener('visibilitychange', syncGrid);
    new MutationObserver(() => {
      syncGrid();
      if (screen.style.display === 'none') showStep(login);
    }).observe(screen, {attributeFilter: ['style']});
    new MutationObserver(syncSubmit).observe(submit, {childList: true, attributeFilter: ['disabled']});
    new MutationObserver(() => {
      if (screen.style.display !== 'none' && feedback.textContent !== toast.textContent) {
        feedback.textContent = toast.textContent;
      }
    }).observe(toast, {childList: true, characterData: true, subtree: true});
    syncGrid();
    syncSubmit();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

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
    const systemTheme = matchMedia('(prefers-color-scheme: dark)');
    const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
    let gridModule;
    let gridLoading;

    function syncTheme() {
      let preference;
      try { preference = localStorage.getItem('moderno.settings.theme'); } catch {}
      const dark = preference === 'dark' || (preference !== 'light' && (
        document.body.classList.contains('dark') || systemTheme.matches
      ));
      screen.classList.toggle('dark', dark);
    }

    function syncGrid() {
      const active = screen.style.display !== 'none' && !document.hidden && !reducedMotion.matches;
      if (gridModule) {
        gridModule.setGridActive(active);
      } else if (active && !gridLoading) {
        gridLoading = import('/studio-login-grid.js?v=201').then(module => {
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

    toggle.addEventListener('click', () => {
      const visible = password.type === 'password';
      password.type = visible ? 'text' : 'password';
      toggle.setAttribute('aria-pressed', String(visible));
      toggle.setAttribute('aria-label', visible ? 'Ocultar contraseña' : 'Mostrar contraseña');
      for (const icon of toggle.querySelectorAll('[data-login-password-icon]')) {
        icon.toggleAttribute('hidden', icon.dataset.loginPasswordIcon !== (visible ? 'visible' : 'masked'));
      }
    });

    systemTheme.addEventListener('change', syncTheme);
    window.addEventListener('storage', syncTheme);
    new MutationObserver(syncTheme).observe(document.body, {attributeFilter: ['class']});
    reducedMotion.addEventListener('change', syncGrid);
    document.addEventListener('visibilitychange', syncGrid);
    new MutationObserver(syncGrid).observe(screen, {attributeFilter: ['style']});
    new MutationObserver(syncSubmit).observe(submit, {childList: true, attributeFilter: ['disabled']});
    new MutationObserver(() => {
      if (screen.style.display !== 'none' && feedback.textContent !== toast.textContent) {
        feedback.textContent = toast.textContent;
      }
    }).observe(toast, {childList: true, characterData: true, subtree: true});
    syncTheme();
    syncGrid();
    syncSubmit();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();

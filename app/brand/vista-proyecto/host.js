(() => {
  'use strict';
  const view = document.getElementById('view');
  const desktop = matchMedia('(min-width:768px)');
  const trigger = () => document.querySelector('#moderno-reui-shell [data-sidebar="trigger"]');
  let inTrial = false;
  let previousOpen;
  let pending;

  function update() {
    const mounted = Boolean(view.querySelector('#project-trial-preview'));
    if (mounted === inTrial) return;
    inTrial = mounted;
    if (pending) cancelAnimationFrame(pending);
    if (mounted) {
      pending = requestAnimationFrame(() => {
        if (!desktop.matches) return;
        const toggle = trigger();
        if (!toggle?.hasAttribute('aria-expanded')) return;
        previousOpen = toggle.getAttribute('aria-expanded') === 'true';
        if (previousOpen) toggle.click();
      });
      return;
    }
    const toggle = trigger();
    if (previousOpen !== undefined && desktop.matches && toggle?.hasAttribute('aria-expanded') &&
      (toggle.getAttribute('aria-expanded') === 'true') !== previousOpen) toggle.click();
    previousOpen = undefined;
  }

  window.ModernoTrialShell = {
    toggleMenu() { (trigger() || document.querySelector('.sb-toggle'))?.click(); },
  };
  if (!view) return;
  new MutationObserver(update).observe(view, {childList:true});
  update();
})();

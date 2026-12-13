/* Shared confirmation. Editors supply their own validation, save and exit actions. */
window.ModernoUnsavedChanges = (() => {
  let current = null;

  // The confirmation owns Escape even when the editor is itself a ReUI dialog.
  window.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !current) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    stay(current);
  }, true);

  function close(entry, restoreFocus = true) {
    if (current !== entry) return;
    current = null;
    entry.host.remove();
    queueMicrotask(() => {
      entry.component?.unmount();
      if (restoreFocus && entry.trigger?.isConnected) entry.trigger.focus({ preventScroll: true });
    });
  }

  function stay(entry) {
    if (entry.busy || current !== entry) return;
    close(entry);
    if (entry.valid()) entry.onContinue?.();
  }

  function show({ valid, save, discard, leave, onContinue, primaryLabel = 'Guardar como borrador', discardLabel = 'Salir sin guardar' }) {
    if (current) return true;
    if (!valid()) return false;
    const mount = window.ModernoProfileComponent?.mountUnsavedChanges;
    if (!mount) {
      toast('No se pudo abrir la confirmación. Tus cambios siguen en el editor.');
      return true;
    }
    const host = document.createElement('div');
    host.dataset.unsavedChangesHost = '';
    // Keep the alert above existing drawers. The editor stays mounted.
    host.style.cssText = 'position:relative;z-index:10001';
    const trigger = document.activeElement?.shadowRoot?.activeElement || document.activeElement;
    document.body.append(host);
    const entry = { host, trigger, valid, onContinue, busy: false, error: '', saveFailed: false };
    current = entry;

    function update() {
      if (current !== entry) return;
      entry.component.update({
        primaryLabel, discardLabel, busy: entry.busy, error: entry.error, saveFailed: entry.saveFailed,
        onContinue: () => stay(entry),
        onSave: () => act(save),
        onDiscard: () => act(discard),
      });
    }

    async function act(action) {
      if (current !== entry || entry.busy) return;
      if (!valid()) { close(entry, false); return; }
      entry.busy = true;
      entry.error = '';
      update();
      try {
        if (await action?.() === false) throw Error('No se pudo completar la acción. Tus cambios siguen en el editor.');
      } catch (error) {
        if (current !== entry || !valid()) { close(entry, false); return; }
        entry.busy = false;
        entry.saveFailed = action === save;
        entry.error = error?.message || 'No se pudieron guardar los cambios. Vuelve a intentarlo.';
        update();
        return;
      }
      if (current !== entry) return;
      close(entry, false);
      leave?.();
    }

    const failed = () => {
      if (current !== entry) return;
      stay(entry);
      toast('No se pudo abrir la confirmación. Tus cambios siguen en el editor.');
    };
    try { entry.component = mount(host, failed, update); }
    catch { failed(); }
    return true;
  }

  return {
    show,
    active: () => !!current,
    validate() { if (current && !current.busy && !current.valid()) close(current, false); },
  };
})();

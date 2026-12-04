// Remove only the local data created by the retired Vista proyecto demo.
(() => {
  const demoNames = ['moderno_lienzo_ficticio_shell', 'moderno_lienzo_ficticio_native'];
  for (const storageName of ['localStorage', 'sessionStorage']) {
    try {
      const storage = window[storageName];
      for (let index = storage.length - 1; index >= 0; index--) {
        const key = storage.key(index);
        if (key && demoNames.some(name => key === name || key.startsWith(name + '_'))) {
          storage.removeItem(key);
        }
      }
    } catch { /* Storage can be disabled or unavailable in this browser. */ }
  }
  try { window.indexedDB?.deleteDatabase('moderno-prueba-vista-proyecto'); }
  catch { /* Keep the application available when IndexedDB is unavailable. */ }
})();

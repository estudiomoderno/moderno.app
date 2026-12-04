/* The native demo gets disposable preferences. Its data is saved by the canvas. */
(() => {
  'use strict';
  function memoryStorage() {
    const records = new Map();
    return {
      get length() { return records.size; },
      key(index) { return [...records.keys()][index] ?? null; },
      getItem(key) { return records.get(String(key)) ?? null; },
      setItem(key, value) { records.set(String(key), String(value)); },
      removeItem(key) { records.delete(String(key)); },
      clear() { records.clear(); },
    };
  }
  Object.defineProperties(window, {
    localStorage: {value: memoryStorage()},
    sessionStorage: {value: memoryStorage()},
    indexedDB: {value: undefined},
  });
})();

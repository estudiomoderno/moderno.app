(function (global) {
  'use strict';

  function create({rpc, backend, study, identity = () => null, fetch: fetchFeed = global.fetch.bind(global)}) {
    const base = new URL(backend);
    const local = ['127.0.0.1', 'localhost', '[::1]'].includes(base.hostname);
    if (base.username || base.password || (base.protocol !== 'https:' && !(local && base.protocol === 'http:'))) {
      throw Error('El calendario necesita una dirección segura de Moderno.app.');
    }
    const endpoint = new URL('/functions/v1/calendario-ics', base);
    const unavailable = () => Error('La suscripción por enlace no está disponible. Puedes descargar el calendario como archivo ICS.');
    function access() {
      const currentStudy = study();
      if (!currentStudy) throw unavailable();
      return {actor: identity(), currentStudy};
    }

    function checkIdentity({actor, currentStudy}) {
      if (identity() !== actor || study() !== currentStudy) throw Error('Tu sesión o estudio ha cambiado. Vuelve a abrir la integración.');
    }

    async function read(name, args) {
      try {
        const {data, error} = await rpc(name, args);
        if (!error) return data;
      } catch {}
      throw unavailable();
    }

    async function request(url, method) {
      try {
        return await fetchFeed(url, {method, credentials: 'omit', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(8000)});
      } catch {
        throw unavailable();
      }
    }

    async function status() {
      const context = access();
      const issued = await read('app_calendario_suscripcion', {p_estudio: context.currentStudy});
      checkIdentity(context);
      if (typeof issued !== 'boolean') throw unavailable();
      const response = await request(endpoint, 'HEAD');
      checkIdentity(context);
      if (response.status !== 204) throw unavailable();
      return {issued};
    }

    async function link(regenerate) {
      const context = access();
      const token = await read('calendario_token', {p_estudio: context.currentStudy, p_regenerar: regenerate});
      checkIdentity(context);
      if (typeof token !== 'string' || !/^[a-f0-9]{48}$/.test(token)) throw unavailable();
      const url = new URL(endpoint);
      url.searchParams.set('t', token);
      const response = await request(url, 'GET');
      if (!response.ok || !response.headers.get('Content-Type')?.startsWith('text/calendar') ||
        !(await response.text()).startsWith('BEGIN:VCALENDAR\r\n')) throw unavailable();
      checkIdentity(context);
      const scheme = url.protocol === 'https:' ? 'webcals://' : 'webcal://';
      const webcal = scheme + url.host + url.pathname + url.search;
      return {url: url.href, webcal};
    }

    async function revoke() {
      const context = access();
      const revoked = await read('app_calendario_revocar', {p_estudio: context.currentStudy});
      checkIdentity(context);
      if (typeof revoked !== 'boolean') throw unavailable();
      return revoked;
    }

    return {status, open: () => link(false), regenerate: () => link(true), revoke};
  }

  global.ModernoCalendarSubscriptions = {create};
})(globalThis);

const UUID = /^[a-f\d]{8}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{4}-[a-f\d]{12}$/i;
const NON_SANDBOX_HOSTS = new Set(['moderno.app', 'www.moderno.app', 'app.moderno.app', 'demo.moderno.app', 'admin.moderno.app', 'brands.moderno.app']);

export class BillingError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function billingConflict(code, message) {
  return new BillingError(409, code, message);
}

export function requireBillingConfig(appOrigin, returnUrl) {
  const origin = new URL(appOrigin);
  const target = new URL(returnUrl);
  if (origin.protocol !== 'https:' || origin.username || origin.password || origin.port || origin.pathname !== '/' ||
    origin.search || origin.hash || NON_SANDBOX_HOSTS.has(origin.hostname.replace(/\.$/, '')) || target.origin !== origin.origin ||
    target.username || target.password || target.hash) {
    throw new Error('Stripe return must resolve to the configured test application');
  }
  return { appOrigin: origin.origin, returnUrl: target.href };
}

export function returnTarget(config, action) {
  const url = new URL(config.returnUrl);
  url.searchParams.set('billing', action);
  return url.href;
}

export function hostedStripeUrl(value, host) {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && url.hostname === host && !url.port && !url.username && !url.password) return url.href;
  } catch { /* malformed URL */ }
  return null;
}

export function stripeId(resource) {
  return typeof resource === 'string' ? resource : resource?.id;
}

function send(body, status, headers) {
  return Response.json(body, { status, headers });
}

export function billingHandler(dependencies, allowedKeys, action) {
  return async request => {
    const headers = { 'Cache-Control': 'no-store', Vary: 'Origin' };
    const origin = request.headers.get('Origin');
    if (origin && origin !== dependencies.config.appOrigin) {
      return send({ code: 'origin_forbidden', error: 'Origen de prueba no autorizado.' }, 403, headers);
    }
    if (origin) headers['Access-Control-Allow-Origin'] = origin;
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        status: 204,
        headers: {
          ...headers,
          'Access-Control-Allow-Headers': 'authorization, apikey, x-client-info, content-type',
          'Access-Control-Allow-Methods': 'POST, OPTIONS',
        },
      });
    }
    if (request.method !== 'POST') {
      return send({ code: 'method_not_allowed', error: 'Usa POST.' }, 405, { ...headers, Allow: 'POST, OPTIONS' });
    }
    try {
      const bearer = request.headers.get('Authorization')?.match(/^Bearer ([A-Za-z0-9._-]+)$/i)?.[1];
      if (!bearer) throw new BillingError(401, 'unauthenticated', 'Inicia sesión para consultar Facturación.');
      const raw = await request.text();
      let payload;
      try { if (raw.length <= 2048) payload = JSON.parse(raw); } catch { /* invalid JSON */ }
      if (!payload || typeof payload !== 'object' || Array.isArray(payload) || typeof payload.studioId !== 'string' ||
        !UUID.test(payload.studioId) || Object.keys(payload).some(key => !allowedKeys.includes(key))) {
        throw new BillingError(400, 'invalid_request', 'Solicitud de facturación incorrecta.');
      }
      const user = await dependencies.authenticate(bearer);
      if (!user || typeof user.id !== 'string' || !UUID.test(user.id)) {
        throw new BillingError(401, 'unauthenticated', 'Inicia sesión para consultar Facturación.');
      }
      const scope = { p_estudio: payload.studioId.toLowerCase(), p_usuario: user.id.toLowerCase() };
      return send(await action(payload, scope), 200, headers);
    } catch (error) {
      if (error instanceof BillingError) return send({ code: error.code, error: error.message }, error.status, headers);
      return send({ code: 'billing_unavailable', error: 'No se pudo completar la operación de facturación. Inténtalo más tarde.' }, 503, headers);
    }
  };
}

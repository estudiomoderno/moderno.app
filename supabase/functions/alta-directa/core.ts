type Settings = { url: string; publicKey: string; serviceKey: string; appOrigin: string };
type AuthReply = {
  access_token?: string;
  refresh_token?: string;
  email?: string;
  email_confirmed_at?: string;
  hashed_token?: string;
  error_code?: string;
  code?: string;
  user?: { id: string };
};
type Account = {
  login: string | null;
  mailbox_registered: boolean;
  already_verified: boolean;
  legacy_password: boolean;
  mailbox_proof_only: boolean;
  known_device: boolean;
  limited: boolean;
};

const suffix = '@acceso.moderno.invalid';
const mailbox = (input: unknown) => {
  if (typeof input !== 'string') return '';
  const email = input.trim().toLowerCase();
  return email.length <= 254 && /^[^@\s]+@[^@\s]+\.[^@\s]+$/u.test(email) && !email.endsWith(suffix) ? email : '';
};
function hasMailboxProof(token: string) {
  try {
    const segment = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(segment));
    const now = Math.floor(Date.now() / 1000);
    return Array.isArray(claims.amr) && claims.amr.some((entry: {method?: string; timestamp?: number}) =>
      entry.method === 'otp' && Number.isFinite(entry.timestamp) && Math.abs(now - Number(entry.timestamp)) <= 1800);
  } catch { return false; }
}
const passwordAccepted = (input: unknown): input is string =>
  typeof input === 'string' && input.length >= 8 && new TextEncoder().encode(input).length <= 72;

export function createPasswordRegistration(settings: Settings, network = fetch) {
  const headers = {
    'Access-Control-Allow-Origin': settings.appOrigin,
    'Access-Control-Allow-Headers': 'authorization, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Cache-Control': 'no-store',
    'Content-Type': 'application/json',
    'Vary': 'Origin',
  };
  const reply = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers });

  async function api<T>(path: string, payload: object | undefined, key: string, bearer = key) {
    const result = await network(new URL(path, settings.url), {
      method: payload ? 'POST' : 'GET',
      headers: { apikey: key, Authorization: 'Bearer ' + bearer, 'Content-Type': 'application/json' },
      ...(payload ? { body: JSON.stringify(payload) } : {}),
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
    });
    const data: T = result.status === 204 ? undefined as T : await result.json();
    return { status: result.status, ok: result.ok, data };
  }

  function account(email: string, action: string, device: string) {
    return api<Account>('/rest/v1/rpc/app_altas_directas_contexto',
      { p_email: email, p_accion: action, p_dispositivo: device }, settings.serviceKey);
  }

  async function passwordLogin(login: string, password: string, device: string) {
    const result = await api<AuthReply>('/auth/v1/token?grant_type=password', { email:login, password }, settings.publicKey);
    if (result.status === 429) return reply(429, { error: 'rate_limit' });
    if (!result.ok || !result.data.access_token || !result.data.refresh_token || !result.data.user?.id) {
      return reply(401, { error: 'invalid_credentials' });
    }
    const enrolled = await api('/rest/v1/rpc/app_altas_directas_dispositivo',
      {p_usuario:result.data.user.id,p_dispositivo:device},settings.serviceKey);
    if (!enrolled.ok) return reply(503, {error:'unavailable'});
    const { access_token, refresh_token } = result.data;
    return reply(200, { access_token, refresh_token });
  }

  async function recover(request: Request, device: string) {
    const bearer = request.headers.get('Authorization')?.match(/^Bearer ([^\s,]+)$/)?.[1];
    if (!bearer) return reply(401, { error: 'invalid_session' });
    const identity = await api<AuthReply>('/auth/v1/user', undefined, settings.publicKey, bearer);
    const email = mailbox(identity.data.email);
    if (!identity.ok || !email || !identity.data.email_confirmed_at || !hasMailboxProof(bearer)) return reply(403, { error: 'invalid_session' });
    const context = await account(email, 'recovery', device);
    if (context.data.limited) return reply(429, { error: 'rate_limit' });
    if (!context.ok || !context.data.login || !context.data.known_device) return reply(403, { error: 'recovery_unavailable' });
    const link = await api<AuthReply>('/auth/v1/admin/generate_link',
      { type: 'recovery', email: context.data.login }, settings.serviceKey);
    if (!link.ok || !link.data.hashed_token) return reply(503, { error: 'recovery_unavailable' });
    return reply(200, { token_hash: link.data.hashed_token });
  }

  async function sendReset(email: string, context: Account) {
    const target = new URL('/', settings.appOrigin);
    let path = '/auth/v1/recover';
    let payload: { email: string; create_user?: boolean } = { email };
    if (context.login && !context.legacy_password) {
      if (!context.known_device) return reply(200, { accepted: true });
      if (!context.mailbox_registered) {
        const created = await api('/auth/v1/admin/users', {
          email, email_confirm: false, app_metadata: { moderno_mailbox_proof: true },
        }, settings.serviceKey);
        if (!created.ok) return reply(created.status >= 500 ? 503 : 200, { accepted: true });
      } else if (!context.already_verified && !context.mailbox_proof_only) {
        // An OTP could confirm an older signup whose password was chosen by someone else.
        return reply(200, { accepted: true });
      }
      target.searchParams.set('recuperar', 'registro');
      path = '/auth/v1/otp';
      payload = { email, create_user: false };
    }
    const reset = await api<AuthReply>(path + '?redirect_to=' + encodeURIComponent(target.href), payload, settings.publicKey);
    if (reset.status === 429) return reply(429, { error: 'rate_limit' });
    return reply(reset.status >= 500 ? 503 : 200, { accepted: true });
  }

  return async function handler(request: Request) {
    if (request.headers.get('origin') !== settings.appOrigin) return reply(403, { error: 'origin' });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    if (request.method !== 'POST' || !request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) {
      return reply(405, { error: 'method' });
    }
    try {
      if (Number(request.headers.get('content-length')) > 4096) return reply(413, { error: 'length' });
      const raw = await request.text();
      if (raw.length > 4096) return reply(413, { error: 'length' });
      let data;
      try { data = JSON.parse(raw); } catch { return reply(400, { error: 'input' }); }
      if (!data || typeof data !== 'object') return reply(400, { error: 'input' });
      const device = data.device;
      if (typeof device !== 'string' || !/^[a-f0-9]{64}$/.test(device)) return reply(400, { error: 'input' });
      if (data.action === 'recover') return await recover(request, device);

      const email = mailbox(data.email);
      if (!email || !['signup','login','reset'].includes(data.action)) return reply(400, { error: 'input' });
      if (data.action !== 'reset' && !passwordAccepted(data.password)) return reply(400, { error: 'weak_password' });
      const name = typeof data.name === 'string' ? data.name.trim() : '';
      if (data.action === 'signup' && (!name || name.length > 120)) return reply(400, { error: 'input' });

      const context = await account(email, data.action === 'reset' ? 'recovery' : data.action, device);
      if (!context.ok) return reply(503, { error: 'unavailable' });
      if (context.data.limited) return reply(429, { error: 'rate_limit' });
      if (data.action === 'login') {
        if (!context.data.login) return reply(401, { error: 'invalid_credentials' });
        return await passwordLogin(context.data.login, data.password, device);
      }
      if (data.action === 'reset') return await sendReset(email, context.data);

      if (context.data.login || context.data.already_verified) return reply(409, { error: 'signup_unavailable' });
      // The public address is strictly a contact address. The verified database
      // identity has a private, non-deliverable address that cannot link to OAuth.
      const login = crypto.randomUUID() + suffix;
      const created = await api<AuthReply>('/auth/v1/admin/users', {
        email:login, password:data.password, email_confirm:true,
        app_metadata:{moderno_direct_signup:true,moderno_contact_email:email},
        user_metadata:{full_name:name,moderno_studio_setup:'pending'},
      }, settings.serviceKey);
      if (!created.ok) {
        if ((created.data.error_code ?? created.data.code) === 'weak_password') return reply(400, { error: 'weak_password' });
        // Concurrent claims are rejected by the unique contact in the user's transaction.
        return reply(409, { error: 'signup_unavailable' });
      }
      return await passwordLogin(login, data.password, device);
    } catch {
      return reply(503, { error: 'unavailable' });
    }
  };
}

import { requireSandboxSupabaseUrl } from './billing-catalog.mjs';
import { BillingError, requireBillingConfig } from './billing-http.mjs';
import { confirmSandboxAccount, sandboxStripe } from './billing-stripe.ts';

export function sandboxBillingRpc(url: string | undefined, serviceKey: string | undefined) {
  const supabase = requireSandboxSupabaseUrl(url);
  if (!serviceKey) throw new Error('Supabase Sandbox service credentials are missing');
  return async (name: string, args: Record<string, unknown>) => {
    const response = await fetch(`${supabase}/rest/v1/rpc/${name}`, {
      method: 'POST',
      headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args), redirect: 'error', signal: AbortSignal.timeout(10_000),
    });
    if (response.ok) return response.json();
    const error = await response.json().catch(() => null);
    if (error?.code === '42501') throw new BillingError(403, 'admin_required', 'Solo un administrador del estudio puede gestionar la facturación.');
    if (error?.code === '22023') throw new BillingError(400, 'invalid_request', 'Solicitud de facturación incorrecta.');
    if (response.status === 409 || error?.code === '55000') {
      throw new BillingError(409, 'billing_conflict', 'Hay una operación de facturación pendiente o incompatible.');
    }
    throw new Error('Supabase Billing RPC unavailable');
  };
}

export function billingRuntime() {
  const env = Deno.env;
  const config = requireBillingConfig(env.get('BILLING_SANDBOX_APP_ORIGIN') ?? '', env.get('BILLING_SANDBOX_RETURN_URL') ?? '');
  const supabase = requireSandboxSupabaseUrl(env.get('SUPABASE_URL'));
  const publicKey = env.get('SUPABASE_ANON_KEY');
  const serviceKey = env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!publicKey || !serviceKey || serviceKey === publicKey) throw new Error('Supabase Sandbox credentials are missing');
  const stripe = sandboxStripe(env.get('STRIPE_SANDBOX_SECRET_KEY') ?? '');

  return {
    config,
    stripe,
    verifyAccount: () => confirmSandboxAccount(stripe),
    allowScheduledChanges: env.get('BILLING_SANDBOX_ENABLE_NEXT_CYCLE_CHANGES') === 'true',
    async authenticate(bearer: string) {
      if (bearer === publicKey || bearer === serviceKey) return null;
      const response = await fetch(`${supabase}/auth/v1/user`, {
        headers: { apikey: publicKey, Authorization: `Bearer ${bearer}` },
        redirect: 'error', signal: AbortSignal.timeout(10_000),
      });
      if (response.status === 401 || response.status === 403) return null;
      if (!response.ok) throw new Error('Supabase Auth unavailable');
      return response.json();
    },
    rpc: sandboxBillingRpc(supabase, serviceKey),
  };
}

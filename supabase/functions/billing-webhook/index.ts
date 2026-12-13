import Stripe from 'npm:stripe@23.2.0';
import { findApprovedPrice, requireSandboxPrice, SANDBOX_STRIPE_ACCOUNT_ID } from '../_shared/billing-catalog.mjs';
import { sandboxBillingRpc } from '../_shared/billing-runtime.ts';
import { confirmSandboxAccount, sandboxStripe } from '../_shared/billing-stripe.ts';
import { createBillingWebhook, stripeWebhookVerifier } from './core.mjs';

const signingSecret = Deno.env.get('STRIPE_SANDBOX_WEBHOOK_SECRET') ?? '';
if (!/^whsec_[A-Za-z0-9_-]+$/.test(signingSecret)) throw Error('A Stripe Sandbox webhook signing secret is required');

const rpc = sandboxBillingRpc(Deno.env.get('SUPABASE_URL'), Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'));
const stripe = sandboxStripe(Deno.env.get('STRIPE_SANDBOX_SECRET_KEY') ?? '');

Deno.serve(createBillingWebhook({
  stripe,
  sandboxAccount: SANDBOX_STRIPE_ACCOUNT_ID,
  verifyEvent: stripeWebhookVerifier(stripe.webhooks, Stripe.createSubtleCryptoProvider(), signingSecret),
  verifyAccount: () => confirmSandboxAccount(stripe),
  findApprovedPrice,
  requireSandboxPrice,
  begin: (args: Record<string, unknown>) => rpc('app_billing_webhook_begin', args),
  finish: (args: Record<string, unknown>) => rpc('app_billing_webhook_finish', args),
  fail: (args: Record<string, unknown>) => rpc('app_billing_webhook_fail', args),
  warn: (stage: string) => console.warn('billing-webhook: retry', stage),
}));

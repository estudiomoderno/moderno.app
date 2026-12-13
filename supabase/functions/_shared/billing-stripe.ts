import Stripe from 'npm:stripe@23.2.0';
import { SANDBOX_STRIPE_ACCOUNT_ID } from './billing-catalog.mjs';

export function sandboxStripe(key: string) {
  if (!/^[rs]k_test_[a-zA-Z0-9]+$/.test(key)) throw new Error('A Stripe Sandbox key is required');
  return new Stripe(key, {
    apiVersion: '2026-11-18.endive',
    httpClient: Stripe.createFetchHttpClient(),
    timeout: 10_000,
    maxNetworkRetries: 0,
  });
}

export async function confirmSandboxAccount(stripe: Stripe) {
  const account = await stripe.accounts.retrieveCurrent();
  if (account.id !== SANDBOX_STRIPE_ACCOUNT_ID || ('livemode' in account && account.livemode !== false)) {
    throw new Error('Unexpected Stripe account for Sandbox billing');
  }
}

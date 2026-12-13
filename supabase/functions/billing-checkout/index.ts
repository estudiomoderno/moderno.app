import { billingRuntime } from '../_shared/billing-runtime.ts';
import { createBillingCheckout } from './core.mjs';

Deno.serve(createBillingCheckout(billingRuntime()));

import { billingRuntime } from '../_shared/billing-runtime.ts';
import { createBillingPortal } from './core.mjs';

Deno.serve(createBillingPortal(billingRuntime()));

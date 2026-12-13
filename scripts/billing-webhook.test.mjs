import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBillingWebhook } from '../supabase/functions/billing-webhook/core.mjs';
import {
  approvedPrice, findApprovedPrice, requireSandboxPrice, SANDBOX_STRIPE_ACCOUNT_ID,
} from '../supabase/functions/_shared/billing-catalog.mjs';

const START = 1_798_000_000;
const END = START + 31 * 86400;
const TOKEN = '10000000-1000-4000-8000-100000000010';
const OPERATION = '20000000-2000-4000-8000-200000000020';
const PROFESSIONAL = approvedPrice('profesional', 'month');
const STUDIO = approvedPrice('estudio', 'month');
const sandbox = fields => ({ ...fields, livemode: false });
const catalogPrice = plan => sandbox({
  id: plan.priceId, product: plan.productId, active: true, currency: 'eur', type: 'recurring',
  unit_amount: plan.unitAmount, tax_behavior: 'exclusive', billing_scheme: 'per_unit',
  recurring: { interval: plan.interval, interval_count: 1, usage_type: 'licensed' },
});

function fixture({ mapped = true } = {}) {
  const calls = [];
  const records = new Map();
  const warnings = [];
  let hold = null;
  const state = {
    mappedId: mapped ? 'sub_fixture' : null,
    checkout: sandbox({
      id: 'cs_test_fixture', mode: 'subscription', status: 'complete', client_reference_id: OPERATION,
      payment_status: 'paid', customer: 'cus_fixture', subscription: 'sub_fixture',
      line_items: { has_more: false, data: [{ quantity: 1, price: catalogPrice(PROFESSIONAL) }] },
    }),
    invoice: sandbox({
      id: 'in_fixture', status: 'paid', billing_reason: 'subscription_cycle', customer: 'cus_fixture',
      parent: { subscription_details: { subscription: 'sub_fixture' } }, currency: 'eur', amount_remaining: 0,
      amount_paid: 2299, amount_paid_off_stripe: 0,
      lines: { has_more: false, data: [sandbox({
        invoice: 'in_fixture', currency: 'eur', amount: 1900, quantity: 1,
        pricing: { price_details: { price: PROFESSIONAL.priceId, product: PROFESSIONAL.productId } },
        parent: { subscription_item_details: { subscription_item: 'si_fixture', proration: false } },
        period: { start: START, end: END },
      })] },
      payments: { has_more: false, data: [sandbox({
        id: 'inpay_fixture', invoice: 'in_fixture', status: 'paid', amount_paid: 2299, currency: 'eur',
        payment: { type: 'payment_intent', payment_intent: 'pi_fixture' },
      })] },
    }),
    subscription: sandbox({
      id: 'sub_fixture', customer: 'cus_fixture', status: 'active', cancel_at_period_end: false,
      items: { has_more: false, data: [{ id: 'si_fixture', quantity: 1, price: catalogPrice(PROFESSIONAL), current_period_start: START, current_period_end: END }] },
    }),
    charge: sandbox({ id: 'ch_fixture', customer: 'cus_fixture', amount_refunded: 2299 }),
    projection: null,
    review: false,
    stripeFailure: false,
    rpcFailure: false,
    validAccount: true,
  };

  const stripe = {
    checkout: { sessions: { retrieve: async id => { calls.push(['checkout', id]); return state.checkout; } } },
    charges: { retrieve: async id => { calls.push(['charge', id]); return state.charge; } },
    invoices: {
      retrieve: async id => { calls.push(['invoice', id]); return state.invoice; },
      listLineItems: async id => { calls.push(['lines', id]); return state.allLines; },
    },
    invoicePayments: { list: async filter => { calls.push(['payments', filter]); return state.allPayments; } },
    subscriptions: { retrieve: async id => {
      calls.push(['subscription', id]);
      if (hold) await hold;
      if (state.stripeFailure) throw Error('temporary Stripe outage');
      return { ...state.subscription, latest_invoice: state.invoice };
    } },
  };
  const handler = createBillingWebhook({
    stripe, sandboxAccount: SANDBOX_STRIPE_ACCOUNT_ID, findApprovedPrice, requireSandboxPrice,
    verifyEvent: async (bytes, signature) => {
      calls.push(['signature', bytes instanceof Uint8Array]);
      if (signature !== 'test-verifier') throw Error('signature not verified');
      return JSON.parse(new TextDecoder().decode(bytes));
    },
    verifyAccount: async () => { if (!state.validAccount) throw Error('wrong account'); },
    begin: async args => {
      calls.push(['begin', args]);
      if (records.get(args.p_id) === 'processed') return { outcome: 'duplicate' };
      if (records.get(args.p_id) === 'pending' || [...records.values()].includes('pending')) return { outcome: 'busy' };
      if (args.p_customer !== 'cus_fixture') return { outcome: 'unrelated' };
      if (args.p_subscription && args.p_subscription !== state.mappedId && (!args.p_checkout_session || state.mappedId)) {
        return { outcome: 'unmapped' };
      }
      records.set(args.p_id, 'pending');
      return {
        outcome: 'claimed', token: TOKEN, stripe_customer_id: args.p_customer, stripe_subscription_id: state.mappedId,
        ...(args.p_checkout_session ? { checkout_operation_id: OPERATION, checkout_plan: PROFESSIONAL.plan, checkout_interval: PROFESSIONAL.interval } : {}),
      };
    },
    finish: async args => {
      calls.push(['finish', args]);
      assert.equal(records.get(args.p_id), 'pending');
      assert.equal(args.p_token, TOKEN);
      if (state.rpcFailure) throw Error('temporary database outage');
      if (args.p_subscription) {
        state.mappedId = args.p_subscription.stripe_subscription_id;
        state.projection = args.p_subscription;
      }
      if (args.p_review_required) state.review = true;
      records.set(args.p_id, 'processed');
      return { outcome: 'applied' };
    },
    fail: async args => {
      calls.push(['fail', args]);
      if (records.get(args.p_id) === 'pending' && args.p_token === TOKEN) records.delete(args.p_id);
    },
    warn: stage => warnings.push(stage),
  });
  const deliver = (event, signature = 'test-verifier') => handler(new Request('https://fixture.invalid/webhook', {
    method: 'POST', headers: { 'Stripe-Signature': signature }, body: JSON.stringify(event),
  }));
  return { calls, records, state, warnings, handler, deliver, holdStripe: promise => { hold = promise; } };
}

function event(type, fields, id = 'evt_fixture') {
  return sandbox({ id, type, created: START, data: { object: sandbox(fields) } });
}

const subscriptionEvent = (type = 'customer.subscription.updated', id) => event(type, {
  id: 'sub_fixture', customer: 'cus_fixture', status: 'active',
  metadata: { estudio_id: 'external-untrusted-editor', plan: 'agencia' },
}, id);
const checkoutEvent = (type = 'checkout.session.completed', id) => event(type, {
  id: 'cs_test_fixture', customer: 'cus_not_authoritative', subscription: 'sub_not_authoritative', payment_status: 'paid',
}, id);

test('invalid signatures, events from another account, live objects and oversized bodies never access billing', async () => {
  const f = fixture();
  assert.equal((await f.deliver(subscriptionEvent(), 'wrong')).status, 400);
  assert.equal((await f.deliver({ ...subscriptionEvent(), account: 'acct_other' })).status, 400);
  assert.equal((await f.deliver({ ...subscriptionEvent(), livemode: true })).status, 400);
  const liveObject = subscriptionEvent();
  liveObject.data.object.livemode = true;
  assert.equal((await f.deliver(liveObject)).status, 400);
  const oversized = new Request('https://fixture.invalid/webhook', {
    method: 'POST', headers: { 'Stripe-Signature': 'test-verifier' }, body: 'x'.repeat(2 * 1024 * 1024 + 1),
  });
  assert.equal((await f.handler(oversized)).status, 413);
  assert.equal((await f.handler(new Request('https://fixture.invalid/webhook'))).status, 405);
  f.state.validAccount = false;
  assert.equal((await f.deliver(subscriptionEvent())).status, 503);
  assert.deepEqual(f.calls.filter(([name]) => name !== 'signature'), []);
});

test('out-of-order invoice waits for the recorded checkout, then an asynchronous Stripe payment becomes eligible', async () => {
  const f = fixture({ mapped: false });
  const invoicePaid = event('invoice.paid', { id: 'in_fixture', customer: 'cus_not_authoritative' }, 'evt_invoiceFirst');
  assert.equal((await f.deliver(invoicePaid)).status, 503);
  f.state.checkout.payment_status = 'unpaid';
  assert.equal((await f.deliver(checkoutEvent())).status, 200);
  const checkoutBegin = f.calls.filter(([name]) => name === 'begin').at(-1)[1];
  assert.equal(checkoutBegin.p_estudio, null);
  assert.equal(checkoutBegin.p_checkout_session, 'cs_test_fixture');
  assert.equal(checkoutBegin.p_customer, 'cus_fixture');
  assert.equal(f.state.projection.payment_confirmed, false);

  f.state.checkout.payment_status = 'paid';
  assert.equal((await f.deliver(checkoutEvent('checkout.session.async_payment_succeeded', 'evt_async'))).status, 200);
  assert.equal((await f.deliver(invoicePaid)).status, 200);
  assert.equal(f.state.projection.payment_confirmed, true);
  assert.equal(f.state.projection.plan, 'profesional');
  assert.equal(f.state.projection.stripe_invoice_id, 'in_fixture');
  assert.equal(f.state.projection.current_period_end, new Date(END * 1000).toISOString());
  const finishes = f.calls.filter(([name]) => name === 'finish').length;
  assert.deepEqual(await (await f.deliver(invoicePaid)).json(), { state: 'duplicate' });
  assert.equal(f.calls.filter(([name]) => name === 'finish').length, finishes);
});

test('an unrelated Stripe customer is ignored and a mismatched checkout operation releases its lease', async () => {
  const f = fixture({ mapped: false });
  const other = subscriptionEvent();
  other.data.object.customer = 'cus_external';
  assert.deepEqual(await (await f.deliver(other)).json(), { state: 'ignored' });
  f.state.checkout.client_reference_id = '30000000-3000-4000-8000-300000000030';
  assert.equal((await f.deliver(checkoutEvent())).status, 503);
  assert.equal(f.state.projection, null);
  assert.equal(f.records.size, 0);
});

test('late active and payment-failed events reconcile against the current canceled subscription', async () => {
  const f = fixture();
  f.state.subscription.status = 'canceled';
  f.state.subscription.cancel_at_period_end = false;
  assert.equal((await f.deliver(subscriptionEvent('customer.subscription.deleted', 'evt_cancel'))).status, 200);
  assert.equal((await f.deliver(subscriptionEvent('customer.subscription.created', 'evt_old'))).status, 200);
  assert.equal((await f.deliver(event('invoice.payment_failed', { id: 'in_fixture' }, 'evt_lateInvoice'))).status, 200);
  assert.equal(f.state.projection.status, 'canceled');
  assert.equal(f.state.projection.payment_confirmed, false);
});

test('an updated price waits for a successful Stripe payment for a matching line and period', async () => {
  const f = fixture();
  f.state.subscription.items.data[0].price = catalogPrice(STUDIO);
  assert.equal((await f.deliver(subscriptionEvent())).status, 200);
  assert.equal(f.state.projection.plan, 'estudio');
  assert.equal(f.state.projection.payment_confirmed, false);
  const line = f.state.invoice.lines.data[0];
  line.amount = STUDIO.unitAmount;
  line.pricing.price_details = { price: STUDIO.priceId, product: STUDIO.productId };
  f.state.invoice.payments.data[0].payment = { type: 'payment_record', payment_record: 'payrec_manual' };
  assert.equal((await f.deliver(subscriptionEvent('customer.subscription.updated', 'evt_manual'))).status, 200);
  assert.equal(f.state.projection.payment_confirmed, false);
  f.state.invoice.payments.data[0].payment = { type: 'payment_intent', payment_intent: 'pi_automatic' };
  f.state.invoice.amount_paid = 7139;
  assert.equal((await f.deliver(subscriptionEvent('customer.subscription.updated', 'evt_partial'))).status, 200);
  assert.equal(f.state.projection.payment_confirmed, false);
  f.state.invoice.payments.data[0].amount_paid = 7139;
  f.state.allPayments = f.state.invoice.payments;
  f.state.allLines = f.state.invoice.lines;
  f.state.invoice.lines = { has_more: true, data: [] };
  delete f.state.invoice.payments;
  assert.equal((await f.deliver(event('invoice.paid', { id: 'in_fixture' }, 'evt_renewal'))).status, 200);
  assert.equal(f.state.projection.payment_confirmed, true);
  assert.equal((await f.deliver(checkoutEvent('checkout.session.completed', 'evt_lateCheckout'))).status, 200);
  assert.equal(f.state.projection.plan, 'estudio');
  assert.ok(f.calls.some(([name]) => name === 'lines') && f.calls.some(([name]) => name === 'payments'));
});

test('a concurrent event retries, and transient Stripe and database failures make a claim retryable', async () => {
  const f = fixture();
  const latch = Promise.withResolvers();
  f.holdStripe(latch.promise);
  const active = f.deliver(subscriptionEvent());
  while (f.records.get('evt_fixture') !== 'pending') await new Promise(resolve => setImmediate(resolve));
  assert.equal((await f.deliver(subscriptionEvent('customer.subscription.updated', 'evt_next'))).status, 503);
  assert.equal((await f.deliver(subscriptionEvent())).status, 503);
  f.state.stripeFailure = true;
  latch.resolve();
  assert.equal((await active).status, 503);
  f.state.stripeFailure = false;
  f.state.rpcFailure = true;
  assert.equal((await f.deliver(subscriptionEvent())).status, 503);
  assert.equal(f.records.size, 0);
  f.state.rpcFailure = false;
  assert.equal((await f.deliver(subscriptionEvent())).status, 200);
  assert.equal(f.records.get('evt_fixture'), 'processed');
  assert.deepEqual(f.warnings, ['reconciliation', 'commit']);
});

test('refund, dispute and fraud flags are recorded by canonical charge customer without granting a plan', async () => {
  const f = fixture();
  const refund = event('charge.refunded', { id: 'ch_fixture', customer: 'cus_not_authoritative' });
  const dispute = event('charge.dispute.created', { id: 'dp_fixture', charge: 'ch_fixture' }, 'evt_dispute');
  const warning = event('radar.early_fraud_warning.created', { id: 'issfr_fixture', charge: 'ch_fixture' }, 'evt_warning');
  for (const risk of [refund, dispute, warning]) assert.equal((await f.deliver(risk)).status, 200);
  assert.equal(f.state.review, true);
  assert.equal(f.state.projection, null);
  assert.equal(f.calls.filter(([name]) => name === 'charge').length, 3);
  assert.ok(f.calls.filter(([name]) => name === 'finish').every(([, args]) => args.p_subscription === null && args.p_review_required === true));
});

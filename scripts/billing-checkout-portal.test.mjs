import assert from 'node:assert/strict';
import test from 'node:test';
import { approvedPrice, SANDBOX_PORTAL_CONFIGURATION } from '../supabase/functions/_shared/billing-catalog.mjs';
import { BillingError, requireBillingConfig } from '../supabase/functions/_shared/billing-http.mjs';
import { createBillingCheckout } from '../supabase/functions/billing-checkout/core.mjs';
import { createBillingPortal } from '../supabase/functions/billing-portal/core.mjs';

const studioId = 'c35aa5e2-d438-497c-818e-71002ad8423a';
const userId = '41322ef1-1255-44fd-930a-c290ca1f295b';
const operationId = '109dda16-f7f4-4c9f-b4f3-52b540e7480b';
const checkoutId = 'cs_test_checkoutfixture';
const portalId = 'cus_fixture';
const subscriptionId = 'sub_fixture';
const scheduleId = 'sub_sched_fixture';
const catalog = approvedPrice('profesional', 'month');
const config = requireBillingConfig('https://moderno-prueba.example.invalid', 'https://moderno-prueba.example.invalid/es/ajustes?section=facturacion');
const checkoutInput = { studioId, plan: 'profesional', interval: 'month' };
const stripeCustomer = { id: portalId, livemode: false, metadata: { estudio_id: studioId } };
const expires = Math.floor(Date.now() / 1000) + 3600;
const attempt = { operation_id: operationId, plan: catalog.plan, interval: catalog.interval, can_create: true };
const portalContext = { stripe_customer_id: portalId, stripe_subscription_id: subscriptionId, has_subscription: true, portal_available: true, checkout_available: false };

function stripePrice(entry = catalog, extra = {}) {
  return {
    id: entry.priceId, currency: 'eur', type: 'recurring', billing_scheme: 'per_unit', tax_behavior: 'exclusive',
    unit_amount: entry.unitAmount, livemode: false, active: true,
    product: { id: entry.productId, active: true, livemode: false, tax_code: 'txcd_10103001' },
    recurring: { usage_type: 'licensed', interval: entry.interval, interval_count: 1 }, ...extra,
  };
}

function checkoutSession(extra = {}) {
  return {
    id: checkoutId, livemode: false, mode: 'subscription', client_reference_id: operationId, customer: portalId,
    metadata: { estudio_id: studioId, billing_operation_id: operationId, plan: 'profesional', interval: 'month' },
    currency: 'eur', status: 'open', expires_at: expires, url: `https://checkout.stripe.com/c/pay/${checkoutId}`, ...extra,
  };
}

function request(body, { origin = config.appOrigin, bearer = 'auth.test.token', method = 'POST' } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (origin) headers.Origin = origin;
  if (bearer) headers.Authorization = `Bearer ${bearer}`;
  return new Request('https://local-fixture.invalid/billing', { method, headers, body: method === 'POST' ? JSON.stringify(body) : undefined });
}

function fixture() {
  const calls = [];
  const rpc = {
    app_billing_checkout_begin: attempt,
    app_billing_checkout_customer: { stripe_customer_id: portalId },
    app_billing_checkout_finish: { stripe_session_id: checkoutId },
    app_billing_checkout_release: true,
    app_billing_portal_context: portalContext,
  };
  const instrument = (label, action) => async (...args) => { calls.push([label, ...args]); return action(...args); };
  const dependencies = {
    config,
    authenticate: instrument('auth', () => ({ id: userId })),
    verifyAccount: instrument('account', () => undefined),
    rpc: instrument('rpc', (name, args) => typeof rpc[name] === 'function' ? rpc[name](args) : rpc[name]),
    stripe: {
      customers: {
        create: instrument('new-customer', () => stripeCustomer),
        retrieve: instrument('read-customer', () => stripeCustomer),
      },
      checkout: { sessions: {
        create: instrument('new-session', () => checkoutSession()),
        retrieve: instrument('read-session', () => checkoutSession()),
      } },
      prices: { retrieve: instrument('price', () => stripePrice()) },
      tax: {
        settings: { retrieve: instrument('tax-settings', () => ({ status: 'active', livemode: false })) },
        registrations: { list: instrument('tax-registration', () => ({ data: [{ status: 'active', livemode: false, country: 'ES' }] })) },
      },
    },
  };
  return { calls, dependencies, rpc, instrument };
}

test('Checkout uses only the approved EUR plan, a durable operation key, tax and a fixed test return', async () => {
  const { calls, dependencies } = fixture();
  const response = await createBillingCheckout(dependencies)(request(checkoutInput));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { url: checkoutSession().url });
  const [, params, key] = calls.find(([name]) => name === 'new-session');
  assert.deepEqual(params.line_items, [{ price: catalog.priceId, quantity: 1 }]);
  assert.equal(params.mode, 'subscription');
  assert.deepEqual(params.adaptive_pricing, { enabled: false });
  assert.deepEqual(params.automatic_tax, { enabled: true });
  assert.deepEqual(params.tax_id_collection, { enabled: true });
  assert.equal(params.success_url, `${config.returnUrl}&billing=checkout_success`);
  assert.equal(params.cancel_url, `${config.returnUrl}&billing=checkout_cancel`);
  assert.ok(!('payment_method_types' in params));
  assert.equal(params.client_reference_id, operationId);
  assert.equal(params.subscription_data.metadata.estudio_id, studioId);
  assert.equal(key.idempotencyKey, `moderno-sandbox-checkout-v1:${operationId}`);
  assert.equal(calls.find(([name]) => name === 'new-customer')[2].idempotencyKey, `moderno-sandbox-customer-v1:${studioId}`);
  assert.deepEqual(calls.at(-1), ['rpc', 'app_billing_checkout_finish', {
    p_estudio: studioId, p_usuario: userId, p_operation: operationId, p_session: checkoutId,
    p_url: checkoutSession().url, p_expires_at: new Date(expires * 1000).toISOString(),
  }]);
});

test('Checkout fails closed for unauthorized tenants, plans, keys, currencies, VAT settings and redirects', async () => {
  for (const [body, options, mutate, status] of [
    [{ ...checkoutInput, price: 'price_untrusted' }, {}, () => {}, 400],
    [{ ...checkoutInput, returnUrl: 'https://elsewhere.invalid' }, {}, () => {}, 400],
    [{ ...checkoutInput, plan: 'free' }, {}, () => {}, 400],
    [checkoutInput, { origin: 'https://app.moderno.app' }, () => {}, 403],
    [checkoutInput, { bearer: null }, () => {}, 401],
    [checkoutInput, {}, ({ rpc }) => { rpc.app_billing_checkout_begin = () => { throw new BillingError(403, 'admin_required', 'Admin requerido'); }; }, 403],
    [checkoutInput, {}, ({ dependencies }) => { dependencies.verifyAccount = () => { throw new Error('test key for a different account'); }; }, 503],
    [checkoutInput, {}, ({ dependencies }) => { dependencies.stripe.prices.retrieve = () => stripePrice(catalog, { currency: 'usd' }); }, 503],
    [checkoutInput, {}, ({ dependencies }) => { dependencies.stripe.prices.retrieve = () => stripePrice(catalog, { tax_behavior: 'inclusive' }); }, 503],
    [checkoutInput, {}, ({ dependencies }) => { dependencies.stripe.tax.registrations.list = () => ({ data: [] }); }, 503],
  ]) {
    const state = fixture();
    mutate(state);
    assert.equal((await createBillingCheckout(state.dependencies)(request(body, options))).status, status);
    assert.equal(state.calls.filter(([name]) => name === 'new-customer' || name === 'new-session').length, 0);
  }
  assert.throws(() => requireBillingConfig('https://app.moderno.app.', 'https://app.moderno.app./es/ajustes'));
  assert.throws(() => requireBillingConfig(config.appOrigin, 'https://app.moderno.app/es/ajustes'));
});

test('Checkout resumes an existing session for the same selection and never creates a replacement before Stripe expiry', async () => {
  const { dependencies, calls, rpc, instrument } = fixture();
  rpc.app_billing_checkout_begin = { ...attempt, stripe_customer_id: portalId, stripe_session_id: checkoutId, can_create: false };
  const handler = createBillingCheckout(dependencies);
  assert.equal((await handler(request(checkoutInput))).status, 200);
  assert.equal((await handler(request({ ...checkoutInput, interval: 'year' }))).status, 409);
  dependencies.stripe.checkout.sessions.retrieve = instrument('read-session', () => checkoutSession({ status: 'complete' }));
  assert.equal((await handler(request(checkoutInput))).status, 409);
  dependencies.stripe.checkout.sessions.retrieve = instrument('read-session', () => checkoutSession({ status: 'open', expires_at: expires - 7200 }));
  assert.equal((await handler(request(checkoutInput))).status, 409);
  assert.equal(calls.filter(([name, procedure]) => name === 'new-session' || procedure === 'app_billing_checkout_release').length, 0);
});

test('Two Checkout retries get the same Stripe operations and no URL is returned without durable persistence', async () => {
  const { dependencies, calls, rpc } = fixture();
  const handler = createBillingCheckout(dependencies);
  rpc.app_billing_checkout_finish = () => { throw new Error('DB timeout after Stripe created the session'); };
  const failed = await handler(request(checkoutInput));
  assert.equal(failed.status, 503);
  assert.equal((await failed.json()).url, undefined);
  rpc.app_billing_checkout_finish = { stripe_session_id: checkoutId };
  assert.equal((await handler(request(checkoutInput))).status, 200);
  const [first, retry] = calls.filter(([name]) => name === 'new-session');
  assert.deepEqual(first, retry);
});

test('Portal details for a Free or trial study do not call Stripe', async () => {
  const { dependencies, calls, rpc } = fixture();
  rpc.app_billing_portal_context = { stripe_customer_id: null, checkout_available: true };
  const response = await createBillingPortal(dependencies)(request({ studioId, action: 'details' }));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), {
    checkout_available: true, portal_available: false, change_available: false, invoices: [], payment_method: null,
  });
  assert.deepEqual(calls, [['auth', 'auth.test.token'], ['rpc', 'app_billing_portal_context', { p_estudio: studioId, p_usuario: userId }]]);
});

test('Portal rejects a mismatched Customer and uses only the dedicated configuration', async () => {
  const { dependencies, calls, instrument } = fixture();
  const features = {
    subscription_update: { enabled: false }, subscription_cancel: { enabled: true, mode: 'at_period_end', proration_behavior: 'none' },
    invoice_history: { enabled: true }, payment_method_update: { enabled: true }, customer_update: { enabled: true },
  };
  dependencies.stripe.billingPortal = {
    configurations: { retrieve: instrument('portal-configuration', () => ({ id: SANDBOX_PORTAL_CONFIGURATION, livemode: false, active: true, is_default: false, features })) },
    sessions: { create: instrument('portal-session', params => ({ ...params, livemode: false, url: 'https://billing.stripe.com/p/session/fixture' })) },
  };
  const handler = createBillingPortal(dependencies);
  assert.equal((await handler(request({ studioId }))).status, 200);
  assert.deepEqual(calls.find(([name]) => name === 'portal-session')[1], {
    customer: portalId, configuration: SANDBOX_PORTAL_CONFIGURATION, return_url: `${config.returnUrl}&billing=portal`,
  });
  dependencies.stripe.customers.retrieve = () => ({ ...stripeCustomer, metadata: { estudio_id: 'other' } });
  assert.equal((await handler(request({ studioId }))).status, 503);
  assert.equal(calls.filter(([name]) => name === 'portal-session').length, 1);
});

test('Scheduled plan change only applies at the current paid period end, without proration or rights changes', async () => {
  const { dependencies, calls, rpc, instrument } = fixture();
  const target = approvedPrice('estudio', 'year');
  const changeInput = { studioId, action: 'change', plan: target.plan, interval: target.interval };
  const createdAt = Math.floor(Date.now() / 1000);
  const effective = createdAt + 7200;
  const effectiveAt = new Date(effective * 1000).toISOString();
  const currentPhase = { start_date: createdAt, end_date: effective, items: [{ price: catalog.priceId, quantity: 1 }] };
  const subscription = {
    id: subscriptionId, livemode: false, customer: portalId, status: 'active', collection_method: 'charge_automatically',
    automatic_tax: { enabled: true }, items: { data: [{ quantity: 1, price: stripePrice(), current_period_end: effective }] },
    discounts: [], default_tax_rates: [], schedule: null,
  };
  const schedule = {
    id: scheduleId, livemode: false, status: 'active', subscription: subscriptionId, customer: portalId,
    created: createdAt, current_phase: { start_date: createdAt }, metadata: {}, phases: [currentPhase],
  };
  let scheduleAssigned = null;
  let updatedSchedule = schedule;
  rpc.app_billing_change_begin = () => ({
    operation_id: operationId, created_at: new Date(createdAt * 1000).toISOString(), status: 'reserved',
    stripe_customer_id: portalId, stripe_subscription_id: subscriptionId, stripe_schedule_id: scheduleAssigned,
    effective_at: effectiveAt, old_plan: catalog.plan, old_interval: catalog.interval, plan: target.plan, interval: target.interval,
  });
  rpc.app_billing_change_schedule = args => { scheduleAssigned = args.p_schedule; return true; };
  rpc.app_billing_change_finish = true;
  rpc.app_billing_change_context = () => ({ pending_operation_id: operationId, pending_plan: target.plan, pending_interval: target.interval, pending_schedule_id: scheduleAssigned });
  dependencies.stripe.prices.retrieve = () => stripePrice(target);
  dependencies.stripe.subscriptions = { retrieve: () => subscription };
  dependencies.stripe.subscriptionSchedules = {
    retrieve: instrument('read-schedule', () => updatedSchedule),
    create: instrument('new-schedule', () => { subscription.schedule = scheduleId; return schedule; }),
    update: instrument('update-schedule', (_id, params) => { updatedSchedule = { ...schedule, ...params }; return updatedSchedule; }),
  };
  assert.equal((await createBillingPortal(dependencies)(request(changeInput))).status, 409);
  assert.ok(!calls.some(([name]) => name === 'new-schedule'));
  dependencies.allowScheduledChanges = true;
  const handler = createBillingPortal(dependencies);
  const response = await handler(request(changeInput));
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { status: 'scheduled', plan: 'estudio', interval: 'year', effective_at: effectiveAt });
  const [, id, params, key] = calls.find(([name]) => name === 'update-schedule');
  assert.equal(id, scheduleId);
  assert.equal(key.idempotencyKey, `moderno-sandbox-schedule-update-v1:${operationId}`);
  assert.equal(params.proration_behavior, 'none');
  assert.equal(params.phases[0].end_date, effective);
  assert.equal(params.phases[1].start_date, effective);
  assert.equal(params.phases[1].proration_behavior, 'none');
  assert.equal(params.phases[1].billing_cycle_anchor, 'phase_start');
  assert.deepEqual(params.phases[1].duration, { interval: 'year', interval_count: 1 });
  assert.deepEqual(params.phases[0].items, [{ price: catalog.priceId, quantity: 1 }]);
  assert.deepEqual(params.phases[1].items, [{ price: target.priceId, quantity: 1 }]);
  assert.equal((await handler(request(changeInput))).status, 200);
  assert.equal((await handler(request({ ...changeInput, plan: 'agencia' }))).status, 409);
  assert.equal(calls.filter(([name]) => name === 'update-schedule' || name === 'new-schedule').length, 2);
  assert.ok(calls.every(([name, procedure]) => name !== 'rpc' || !procedure.includes('webhook')));
});

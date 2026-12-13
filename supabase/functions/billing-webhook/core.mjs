const MAX_BODY_BYTES = 2 * 1024 * 1024;
const SIGNATURE_TOLERANCE_SECONDS = 300;
const CHECKOUT_EVENTS = new Set(['checkout.session.completed', 'checkout.session.async_payment_succeeded']);
const INVOICE_EVENTS = new Set(['invoice.paid', 'invoice.payment_failed']);
const RISK_EVENTS = new Set(['charge.refunded', 'charge.dispute.created', 'radar.early_fraud_warning.created']);
const SUBSCRIPTION_STATUSES = new Set(['incomplete', 'incomplete_expired', 'trialing', 'active', 'past_due', 'canceled', 'unpaid', 'paused']);
const SUBSCRIPTION_BILLING_REASONS = new Set(['subscription_create', 'subscription_cycle', 'subscription_update']);
const UUID = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;

class WebhookInputError extends Error {
  constructor(status) {
    super('Invalid webhook request');
    this.status = status;
  }
}

function reply(status, state, extra = {}) {
  return new Response(JSON.stringify({ state }), {
    status,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra },
  });
}

async function rawBody(request) {
  if (Number(request.headers.get('content-length')) > MAX_BODY_BYTES) throw new WebhookInputError(413);
  const reader = request.body?.getReader();
  if (!reader) throw new WebhookInputError(400);
  const chunks = [];
  let length = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      length += value.byteLength;
      if (length > MAX_BODY_BYTES) {
        // A sender can continue writing after an oversized chunk. Do not wait for it.
        void reader.cancel().catch(() => {});
        throw new WebhookInputError(413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const body = new Uint8Array(length);
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return body;
}

export function stripeWebhookVerifier(webhooks, cryptoProvider, signingSecret, now = Date.now) {
  return (body, signature) => {
    const receivedAt = now();
    const timestamps = signature.split(',').filter(part => part.startsWith('t='));
    const timestamp = timestamps.length === 1 && /^t=\d+$/.test(timestamps[0]) ? Number(timestamps[0].slice(2)) : NaN;
    if (!Number.isSafeInteger(timestamp) || Math.abs(Math.floor(receivedAt / 1000) - timestamp) > SIGNATURE_TOLERANCE_SECONDS) {
      throw new WebhookInputError(400);
    }
    return webhooks.constructEventAsync(body, signature, signingSecret, SIGNATURE_TOLERANCE_SECONDS, cryptoProvider, receivedAt);
  };
}

function stripeId(value, prefix) {
  const id = typeof value === 'string' ? value : value?.id;
  if (typeof id !== 'string' || id.length <= prefix.length || id.length > 255 || !id.startsWith(prefix) || !/^[a-zA-Z0-9_]+$/.test(id)) return null;
  return id;
}

function incomingId(value, prefix) {
  const id = stripeId(value, prefix);
  if (!id) throw new WebhookInputError(400);
  return id;
}

function invoiceSubscription(invoice) {
  return stripeId(invoice.parent?.subscription_details?.subscription ?? invoice.subscription, 'sub_');
}

function sandboxObject(object, expectedId) {
  if (object?.livemode !== false || object.id !== expectedId) throw Error('Stripe sandbox object mismatch');
  return object;
}

async function eventTarget(event, stripe, findApprovedPrice, requireSandboxPrice) {
  const object = event.data.object;
  if (CHECKOUT_EVENTS.has(event.type)) {
    const id = incomingId(object, 'cs_test_');
    const session = sandboxObject(await stripe.checkout.sessions.retrieve(id, { expand: ['line_items'] }), id);
    if (session.mode !== 'subscription' || session.status !== 'complete' || !UUID.test(session.client_reference_id || '')) return null;
    const items = session.line_items?.data;
    const item = items?.[0];
    const approved = item && findApprovedPrice(stripeId(item.price, 'price_'));
    if (!approved) return null;
    if (session.line_items.has_more || items.length !== 1 || item.quantity !== 1) throw Error('Unexpected checkout item configuration');
    requireSandboxPrice(item.price, approved.plan, approved.interval, { requireActive: false });
    const customer = stripeId(session.customer, 'cus_');
    const subscription = stripeId(session.subscription, 'sub_');
    if (!customer || !subscription) throw Error('Checkout is not yet linked to a Stripe subscription');
    return { customer, subscription, checkout: { id, operation: session.client_reference_id, paid: session.payment_status === 'paid', approved } };
  }
  if (INVOICE_EVENTS.has(event.type)) {
    const id = incomingId(object, 'in_');
    const invoice = sandboxObject(await stripe.invoices.retrieve(id), id);
    const subscription = invoiceSubscription(invoice);
    if (!subscription) return null;
    const customer = stripeId(invoice.customer, 'cus_');
    if (!customer) throw Error('Missing Stripe invoice customer');
    return { customer, subscription };
  }
  if (RISK_EVENTS.has(event.type)) {
    const charge = event.type === 'charge.refunded' ? object : object.charge;
    const id = stripeId(charge, 'ch_') || incomingId(charge, 'py_');
    const current = sandboxObject(await stripe.charges.retrieve(id), id);
    const customer = stripeId(current.customer, 'cus_');
    // Review is sticky for this mapped customer, including charges from an earlier subscription.
    return customer ? { customer, subscription: null, review: true } : null;
  }
  return { customer: incomingId(object.customer, 'cus_'), subscription: incomingId(object, 'sub_') };
}

function matchesInvoiceLine(line, invoiceId, item, price) {
  const details = line.parent?.subscription_item_details;
  return line.livemode === false && line.invoice === invoiceId && line.currency === 'eur' && line.amount > 0 &&
    stripeId(line.pricing?.price_details?.price, 'price_') === price.priceId &&
    line.pricing.price_details.product === price.productId &&
    Number(line.quantity_decimal ?? line.quantity) === 1 && details?.subscription_item === item.id && details.proration === false &&
    line.period?.start === item.current_period_start && line.period?.end === item.current_period_end;
}

function stripePaymentTotal(payments, invoiceId) {
  return (payments ?? []).filter(entry => entry.livemode === false && entry.status === 'paid' && entry.currency === 'eur' &&
    Number.isSafeInteger(entry.amount_paid) && entry.amount_paid > 0 && stripeId(entry.invoice, 'in_') === invoiceId &&
    ((entry.payment?.type === 'payment_intent' && stripeId(entry.payment.payment_intent, 'pi_')) ||
     (entry.payment?.type === 'charge' && (stripeId(entry.payment.charge, 'ch_') || stripeId(entry.payment.charge, 'py_')))))
    .reduce((sum, entry) => sum + entry.amount_paid, 0);
}

async function invoiceConfirmsPayment(stripe, subscription, item, price, customer) {
  const invoiceId = stripeId(subscription.latest_invoice, 'in_');
  if (!invoiceId || subscription.status !== 'active') return false;
  const latest = subscription.latest_invoice;
  const invoice = sandboxObject(typeof latest === 'string' ? await stripe.invoices.retrieve(invoiceId, { expand: ['payments'] }) : latest, invoiceId);
  if (stripeId(invoice.customer, 'cus_') !== customer || invoiceSubscription(invoice) !== subscription.id) {
    throw Error('Latest invoice does not belong to the Stripe subscription');
  }
  if (invoice.status !== 'paid' || invoice.currency !== 'eur' || invoice.amount_remaining !== 0 ||
      !Number.isSafeInteger(invoice.amount_paid) || invoice.amount_paid <= 0 || (invoice.amount_paid_off_stripe ?? 0) > 0 ||
      !SUBSCRIPTION_BILLING_REASONS.has(invoice.billing_reason)) return false;

  const match = line => matchesInvoiceLine(line, invoiceId, item, price);
  if (!invoice.lines?.data?.some(match)) {
    if (invoice.lines && !invoice.lines.has_more) return false;
    const lines = await stripe.invoices.listLineItems(invoiceId, { limit: 100 });
    if (!lines.data.some(match)) return false;
  }
  if (stripePaymentTotal(invoice.payments?.data, invoiceId) >= invoice.amount_paid) return true;
  if (invoice.payments && !invoice.payments.has_more) return false;
  const payments = await stripe.invoicePayments.list({ invoice: invoiceId, status: 'paid', limit: 100 });
  return stripePaymentTotal(payments.data, invoiceId) >= invoice.amount_paid;
}

async function projection(stripe, target, firstBinding, findApprovedPrice, requireSandboxPrice) {
  // Consult the canonical state under the database lease, never the event snapshot.
  const subscription = sandboxObject(await stripe.subscriptions.retrieve(target.subscription, { expand: ['latest_invoice.payments'] }), target.subscription);
  if (stripeId(subscription.customer, 'cus_') !== target.customer || !SUBSCRIPTION_STATUSES.has(subscription.status)) {
    throw Error('Stripe subscription does not match the authorised customer');
  }
  const items = subscription.items?.data;
  const item = items?.[0];
  const approved = item && findApprovedPrice(stripeId(item.price, 'price_'));
  if (!approved || subscription.items.has_more || items.length !== 1 || item.quantity !== 1) throw Error('Subscription contains an unapproved Stripe price');
  requireSandboxPrice(item.price, approved.plan, approved.interval, { requireActive: false });
  if (firstBinding && (approved.priceId !== target.checkout.approved.priceId || approved.productId !== target.checkout.approved.productId)) {
    throw Error('Checkout and current Stripe subscription prices do not match');
  }
  const start = item.current_period_start, end = item.current_period_end;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start <= 0 || end <= start) throw Error('Invalid Stripe subscription period');
  const paymentConfirmed = (!target.checkout || target.checkout.paid) && await invoiceConfirmsPayment(stripe, subscription, item, approved, target.customer);
  return {
    stripe_customer_id: target.customer,
    stripe_subscription_id: subscription.id,
    stripe_price_id: approved.priceId,
    stripe_product_id: approved.productId,
    stripe_invoice_id: stripeId(subscription.latest_invoice, 'in_'),
    plan: approved.plan,
    interval: approved.interval,
    status: subscription.status,
    current_period_start: new Date(start * 1000).toISOString(),
    current_period_end: new Date(end * 1000).toISOString(),
    cancel_at_period_end: subscription.cancel_at_period_end === true,
    payment_confirmed: paymentConfirmed,
  };
}

export function createBillingWebhook({ stripe, sandboxAccount, verifyEvent, verifyAccount, findApprovedPrice, requireSandboxPrice, begin, finish, fail, warn = (_stage) => {} }) {
  return async request => {
    if (request.method !== 'POST') return reply(405, 'method_not_allowed', { Allow: 'POST' });
    const signature = request.headers.get('stripe-signature');
    if (!signature) return reply(400, 'invalid_signature');
    let event;
    try { event = await verifyEvent(await rawBody(request), signature); }
    catch (error) { return error instanceof WebhookInputError && error.status === 413 ? reply(413, 'body_too_large') : reply(400, 'invalid_signature'); }

    if (!stripeId(event, 'evt_') || event.livemode !== false || (event.account != null && event.account !== sandboxAccount) ||
        !Number.isSafeInteger(event.created) || event.created <= 0 || typeof event.type !== 'string') return reply(400, 'invalid_event');
    if (!(CHECKOUT_EVENTS.has(event.type) || INVOICE_EVENTS.has(event.type) || RISK_EVENTS.has(event.type) || event.type.startsWith('customer.subscription.'))) {
      return reply(200, 'ignored');
    }
    if (!event.data?.object || event.data.object.livemode !== false) return reply(400, 'invalid_event');

    let lease = null;
    let step = 'sandbox';
    try {
      await verifyAccount();
      step = 'correlation';
      const target = await eventTarget(event, stripe, findApprovedPrice, requireSandboxPrice);
      if (!target) return reply(200, 'ignored');
      step = 'claim';
      const claim = await begin({
        p_id: event.id, p_type: event.type, p_created: event.created, p_estudio: null,
        p_customer: target.customer, p_subscription: target.subscription, p_checkout_session: target.checkout?.id ?? null,
      });
      if (claim?.outcome === 'duplicate') return reply(200, 'duplicate');
      if (claim?.outcome === 'unrelated') return reply(200, 'ignored');
      if (claim?.outcome === 'busy' || claim?.outcome === 'unmapped') return reply(503, 'retry');
      if (claim?.outcome !== 'claimed' || !UUID.test(claim.token || '')) throw Error('Invalid billing event claim');
      lease = claim.token;
      if (claim.stripe_customer_id !== target.customer ||
          (target.subscription && claim.stripe_subscription_id !== target.subscription && !(target.checkout && claim.stripe_subscription_id == null))) {
        throw Error('Billing mapping mismatch');
      }
      if (target.checkout && (claim.checkout_operation_id !== target.checkout.operation || claim.checkout_plan !== target.checkout.approved.plan ||
          claim.checkout_interval !== target.checkout.approved.interval)) throw Error('Checkout operation does not match its stored intent');

      step = 'reconciliation';
      const firstBinding = Boolean(target.checkout && claim.stripe_subscription_id == null);
      const current = target.review ? null : await projection(stripe, target, firstBinding, findApprovedPrice, requireSandboxPrice);
      step = 'commit';
      const result = await finish({ p_id: event.id, p_token: lease, p_subscription: current, p_review_required: target.review === true });
      if (result?.outcome !== 'applied') throw Error('Billing lease did not apply');
      return reply(200, 'processed');
    } catch (error) {
      if (lease) {
        try { await fail({ p_id: event.id, p_token: lease }); }
        catch { warn('release'); }
      }
      if (error instanceof WebhookInputError) return reply(error.status, 'invalid_event');
      warn(step);
      return reply(503, 'retry');
    }
  };
}

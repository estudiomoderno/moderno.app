import { billingConflict, billingHandler, hostedStripeUrl, returnTarget, stripeId } from '../_shared/billing-http.mjs';
import { fetchSandboxPrice, requireSandboxCustomer, selectedCatalogPrice, verifySandboxTax } from '../_shared/billing-stripe-objects.mjs';

function verifiedSession(session, attempt, customerId) {
  if (session?.livemode !== false || !session.id?.startsWith('cs_test_') || session.mode !== 'subscription' ||
    session.client_reference_id !== attempt.operation_id || stripeId(session.customer) !== customerId ||
    session.metadata?.estudio_id !== attempt.studioId || session.metadata?.billing_operation_id !== attempt.operation_id ||
    session.metadata?.plan !== attempt.plan || session.metadata?.interval !== attempt.interval || session.currency !== 'eur') {
    throw new Error('Stripe Sandbox Checkout session does not match its stored operation');
  }
  return session;
}

async function beforeCheckout(stripe, catalogPrice, customerId) {
  await Promise.all([
    fetchSandboxPrice(stripe, catalogPrice),
    verifySandboxTax(stripe),
    ...(customerId ? [stripe.subscriptions.list({ customer: customerId, status: 'all', limit: 100 }).then(results => {
      if (results.has_more || results.data.some(subscription => subscription.livemode !== false ||
        stripeId(subscription.customer) !== customerId || !['canceled', 'incomplete_expired'].includes(subscription.status))) {
        throw billingConflict('subscription_exists', 'El estudio tiene una suscripción que debe gestionarse desde el portal de facturación.');
      }
    })] : []),
  ]);
}

async function bindCustomer(stripe, rpc, scope, attempt) {
  if (attempt.stripe_customer_id) {
    const customer = await stripe.customers.retrieve(attempt.stripe_customer_id);
    return requireSandboxCustomer(customer, scope.p_estudio, attempt.stripe_customer_id).id;
  }
  const customer = await stripe.customers.create({ metadata: { estudio_id: scope.p_estudio } }, {
    idempotencyKey: `moderno-sandbox-customer-v1:${scope.p_estudio}`,
  });
  const id = requireSandboxCustomer(customer, scope.p_estudio).id;
  const linked = await rpc('app_billing_checkout_customer', { ...scope, p_operation: attempt.operation_id, p_customer: id });
  if (linked.stripe_customer_id !== id) throw new Error('Customer id changed during Checkout');
  return id;
}

export function createBillingCheckout({ config, stripe, rpc, verifyAccount, authenticate }) {
  return billingHandler({ config, authenticate }, ['studioId', 'plan', 'interval'], async (payload, scope) => {
    const catalogPrice = selectedCatalogPrice(payload.plan, payload.interval);
    const beginArgs = { ...scope, p_plan: catalogPrice.plan, p_interval: catalogPrice.interval };
    const begin = () => rpc('app_billing_checkout_begin', beginArgs);
    let attempt = await begin();
    await verifyAccount();

    if (attempt.stripe_session_id) {
      const session = verifiedSession(await stripe.checkout.sessions.retrieve(attempt.stripe_session_id),
        { ...attempt, studioId: scope.p_estudio }, attempt.stripe_customer_id);
      if (session.id !== attempt.stripe_session_id) throw new Error('Unexpected Checkout session id');
      if (session.status === 'open' && session.expires_at * 1000 > Date.now()) {
        if (attempt.plan !== catalogPrice.plan || attempt.interval !== catalogPrice.interval) {
          throw billingConflict('checkout_pending', 'Hay un pago pendiente para otro plan o periodo. Finaliza ese proceso antes de cambiarlo.');
        }
        const url = hostedStripeUrl(session.url, 'checkout.stripe.com');
        if (!url) throw new Error('Missing Stripe-hosted Checkout URL');
        return { url };
      }
      if (session.status !== 'expired') {
        throw billingConflict('checkout_pending', 'Stripe está procesando el pago o conciliando la sesión. Consulta Facturación en unos instantes.');
      }
      const released = await rpc('app_billing_checkout_release', { ...scope, p_operation: attempt.operation_id, p_session: session.id });
      if (!released) throw billingConflict('checkout_pending', 'El estado del pago acaba de cambiar. Vuelve a intentarlo en unos instantes.');
      attempt = await begin();
    }

    if (!attempt.operation_id || !attempt.can_create || attempt.stripe_session_id || attempt.plan !== catalogPrice.plan ||
      attempt.interval !== catalogPrice.interval) {
      throw billingConflict('checkout_pending', 'El estudio tiene un intento de contratación pendiente. Vuelve a intentarlo en unos instantes.');
    }
    await beforeCheckout(stripe, catalogPrice, attempt.stripe_customer_id);
    const customer = await bindCustomer(stripe, rpc, scope, attempt);
    const metadata = { estudio_id: scope.p_estudio, billing_operation_id: attempt.operation_id, plan: catalogPrice.plan, interval: catalogPrice.interval };
    const session = verifiedSession(await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer,
      client_reference_id: attempt.operation_id,
      metadata,
      subscription_data: { metadata },
      integration_identifier: 'moderno-sandbox-dgkwcepz',
      line_items: [{ price: catalogPrice.priceId, quantity: 1 }],
      adaptive_pricing: { enabled: false },
      automatic_tax: { enabled: true },
      billing_address_collection: 'required',
      customer_update: { address: 'auto', name: 'auto' },
      tax_id_collection: { enabled: true },
      success_url: returnTarget(config, 'checkout_success'),
      cancel_url: returnTarget(config, 'checkout_cancel'),
    }, { idempotencyKey: `moderno-sandbox-checkout-v1:${attempt.operation_id}` }), { ...attempt, studioId: scope.p_estudio }, customer);
    const url = session.status === 'open' ? hostedStripeUrl(session.url, 'checkout.stripe.com') : null;
    if (!url || !Number.isSafeInteger(session.expires_at)) throw new Error('Checkout session is not open');
    const linked = await rpc('app_billing_checkout_finish', {
      ...scope, p_operation: attempt.operation_id, p_session: session.id, p_url: url,
      p_expires_at: new Date(session.expires_at * 1000).toISOString(),
    });
    if (linked.stripe_session_id !== session.id) throw new Error('Checkout session id changed during persistence');
    return { url };
  });
}

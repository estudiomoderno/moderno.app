import { SANDBOX_PORTAL_CONFIGURATION } from '../_shared/billing-catalog.mjs';
import { BillingError, billingConflict, billingHandler, hostedStripeUrl, returnTarget, stripeId } from '../_shared/billing-http.mjs';
import { requireSandboxCustomer, selectedCatalogPrice } from '../_shared/billing-stripe-objects.mjs';
import { activeSubscriptionItem, requireStudioSubscription, schedulePlanChange } from './change.mjs';

const invoiceLink = value => hostedStripeUrl(value, 'invoice.stripe.com') ?? hostedStripeUrl(value, 'pay.stripe.com');

function verifiedPortalConfig(config) {
  if (config?.id !== SANDBOX_PORTAL_CONFIGURATION || config.livemode !== false || config.active !== true ||
    config.is_default !== false || config.features?.subscription_update?.enabled !== false ||
    config.features?.subscription_cancel?.enabled !== true || config.features.subscription_cancel.mode !== 'at_period_end' ||
    config.features.subscription_cancel.proration_behavior !== 'none' || config.features?.invoice_history?.enabled !== true ||
    config.features?.payment_method_update?.enabled !== true || config.features?.customer_update?.enabled !== true) {
    throw new Error('Stripe Sandbox portal configuration differs from the dedicated configuration');
  }
}

async function details(dependencies, scope, context) {
  const { stripe, rpc, verifyAccount, allowScheduledChanges } = dependencies;
  const overview = {
    checkout_available: context.checkout_available === true,
    portal_available: false,
    change_available: false,
    invoices: [],
    payment_method: null,
  };
  if (!context.stripe_customer_id) return overview;

  await verifyAccount();
  const [customer, invoices, subscription] = await Promise.all([
    stripe.customers.retrieve(context.stripe_customer_id, { expand: ['invoice_settings.default_payment_method'] }),
    stripe.invoices.list({ customer: context.stripe_customer_id, limit: 12 }),
    context.has_subscription ? stripe.subscriptions.retrieve(context.stripe_subscription_id, { expand: ['default_payment_method'] }) : null,
  ]);
  requireSandboxCustomer(customer, scope.p_estudio, context.stripe_customer_id);
  if (subscription) requireStudioSubscription(subscription, context);
  const payment = subscription?.default_payment_method ?? customer.invoice_settings?.default_payment_method;
  if (payment?.type === 'card' && payment.livemode === false && stripeId(payment.customer) === customer.id) {
    overview.payment_method = {
      type: 'card', brand: payment.card.brand, last4: payment.card.last4,
      exp_month: payment.card.exp_month, exp_year: payment.card.exp_year,
    };
  }
  overview.invoices = invoices.data.map(invoice => {
    if (invoice.livemode !== false || stripeId(invoice.customer) !== customer.id || invoice.currency !== 'eur') {
      throw new Error('Stripe Sandbox invoice does not match the studio');
    }
    return {
      id: invoice.id, number: invoice.number, status: invoice.status, total: invoice.total, currency: invoice.currency,
      created_at: new Date(invoice.created * 1000).toISOString(),
      url: invoiceLink(invoice.hosted_invoice_url), pdf_url: invoiceLink(invoice.invoice_pdf),
    };
  });
  overview.portal_available = context.portal_available === true;
  if (allowScheduledChanges && subscription && context.review_required !== true) {
    const change = await rpc('app_billing_change_context', scope);
    overview.change_available = change.can_change === true && !subscription.schedule && !!activeSubscriptionItem(subscription);
    overview.scheduled_change = change.scheduled_change;
  }
  return overview;
}

export function createBillingPortal(dependencies) {
  const { config, stripe, rpc, verifyAccount, authenticate, allowScheduledChanges } = dependencies;
  return billingHandler({ config, authenticate }, ['studioId', 'action', 'plan', 'interval'], async (payload, scope) => {
    const action = payload.action ?? 'open';
    if (!['details', 'open', 'change'].includes(action) || (action !== 'change' && ('plan' in payload || 'interval' in payload))) {
      throw new BillingError(400, 'invalid_request', 'Acción de facturación incorrecta.');
    }
    const catalogPrice = action === 'change' ? selectedCatalogPrice(payload.plan, payload.interval) : null;
    const context = await rpc('app_billing_portal_context', scope);
    if (action === 'details') return details(dependencies, scope, context);
    if (!context.stripe_customer_id || context.portal_available !== true) {
      throw billingConflict('billing_customer_unavailable', 'El estudio aún no tiene un cliente activo en el portal de facturación.');
    }
    if (action === 'change' && (!allowScheduledChanges || !context.has_subscription || context.review_required)) {
      throw billingConflict('plan_change_unavailable', 'La suscripción no admite un cambio programado de plan.');
    }
    await verifyAccount();
    const customer = requireSandboxCustomer(await stripe.customers.retrieve(context.stripe_customer_id),
      scope.p_estudio, context.stripe_customer_id);
    if (action === 'change') return schedulePlanChange(dependencies, scope, context, catalogPrice);

    verifiedPortalConfig(await stripe.billingPortal.configurations.retrieve(SANDBOX_PORTAL_CONFIGURATION));
    const session = await stripe.billingPortal.sessions.create({
      customer: customer.id, configuration: SANDBOX_PORTAL_CONFIGURATION, return_url: returnTarget(config, 'portal'),
    });
    const url = hostedStripeUrl(session.url, 'billing.stripe.com');
    if (session.livemode !== false || stripeId(session.customer) !== customer.id ||
      stripeId(session.configuration) !== SANDBOX_PORTAL_CONFIGURATION || !url) {
      throw new Error('Stripe Sandbox portal session does not match the studio');
    }
    return { url };
  });
}

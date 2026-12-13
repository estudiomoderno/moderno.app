import { approvedPrice, requireSandboxPrice } from './billing-catalog.mjs';
import { BillingError } from './billing-http.mjs';

export function selectedCatalogPrice(plan, interval) {
  const price = approvedPrice(plan, interval);
  if (!price) throw new BillingError(400, 'plan_unavailable', 'El plan o periodo no está disponible en esta prueba.');
  return price;
}

export function requireSandboxCustomer(customer, studyId, customerId = customer?.id) {
  if (!customerId?.startsWith('cus_') || customer?.id !== customerId || customer.deleted ||
    customer.livemode !== false || customer.metadata?.estudio_id !== studyId) {
    throw new Error('Stripe Sandbox customer does not match the studio');
  }
  return customer;
}

export async function fetchSandboxPrice(stripe, catalogPrice) {
  const price = await stripe.prices.retrieve(catalogPrice.priceId, { expand: ['product'] });
  requireSandboxPrice(price, catalogPrice.plan, catalogPrice.interval);
  return price;
}

export async function verifySandboxTax(stripe) {
  const [settings, registrations] = await Promise.all([
    stripe.tax.settings.retrieve(),
    stripe.tax.registrations.list({ status: 'active', limit: 100 }),
  ]);
  const es = registrations.data.some(item => item.livemode === false && item.country === 'ES' && item.status === 'active');
  if (settings.livemode !== false || settings.status !== 'active' || !es) {
    throw new BillingError(503, 'tax_unavailable', 'La configuración fiscal del entorno de pruebas no está disponible.');
  }
}

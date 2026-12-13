// Server allowlist from the Stripe Sandbox catalog linked in issue #339.
export const SANDBOX_STRIPE_ACCOUNT_ID = 'acct_1UDKmfDMoeLRgGbP';
export const SANDBOX_SUPABASE_HOST = 'chsilowzrtumbcofspwv.supabase.co';
export const SANDBOX_PORTAL_CONFIGURATION = 'bpc_1UmB11DMoeLRgGbPUaxpA4ry';
export const SANDBOX_PRODUCT_TAX_CODE = 'txcd_10103001';

const approvedPrices = [
  ['profesional', 'month', 'prod_VnmXgsLlQsUS6w', 'price_1UmAyWDMoeLRgGbPDGUG0qwo', 1900],
  ['profesional', 'year', 'prod_VnmXgsLlQsUS6w', 'price_1UmAyXDMoeLRgGbPLy23TVrz', 19200],
  ['estudio', 'month', 'prod_VnmX4oKcuSB1AF', 'price_1UmAyZDMoeLRgGbPjcdYF32g', 5900],
  ['estudio', 'year', 'prod_VnmX4oKcuSB1AF', 'price_1UmAybDMoeLRgGbPPPxS8lnx', 58800],
  ['agencia', 'month', 'prod_VnmXDeRAwBaonc', 'price_1UmAydDMoeLRgGbPLyjyYzDk', 14900],
  ['agencia', 'year', 'prod_VnmXDeRAwBaonc', 'price_1UmAyeDMoeLRgGbPqwGoWGb6', 148800],
].map(([plan, interval, productId, priceId, unitAmount]) => Object.freeze({ plan, interval, productId, priceId, unitAmount }));

export const BILLING_PLANS = Object.freeze([...approvedPrices]);

export function approvedPrice(plan, interval) {
  return approvedPrices.find(entry => entry.plan === plan && entry.interval === interval) ?? null;
}

export function findApprovedPrice(priceId) {
  return approvedPrices.find(entry => entry.priceId === priceId) ?? null;
}

export function requireSandboxPrice(price, plan, interval, { requireActive = true } = {}) {
  const expected = approvedPrice(plan, interval);
  const product = price?.product;
  if (!expected || price?.id !== expected.priceId || price.livemode !== false || (requireActive && price.active !== true) ||
    price.currency !== 'eur' || price.unit_amount !== expected.unitAmount || price.type !== 'recurring' ||
    price.tax_behavior !== 'exclusive' || price.billing_scheme !== 'per_unit' ||
    price.recurring?.interval !== interval || price.recurring?.interval_count !== 1 || price.recurring?.usage_type !== 'licensed' ||
    (typeof product === 'string' ? product !== expected.productId : (
      product?.id !== expected.productId || product.livemode !== false || (requireActive && product.active !== true) ||
      (typeof product.tax_code === 'string' ? product.tax_code : product.tax_code?.id) !== SANDBOX_PRODUCT_TAX_CODE
    ))) {
    throw new Error('Stripe Sandbox price does not match server catalog');
  }
  return expected;
}

export function requireSandboxSupabaseUrl(value) {
  if (value !== `https://${SANDBOX_SUPABASE_HOST}` && value !== `https://${SANDBOX_SUPABASE_HOST}/`) {
    throw new Error('Unexpected Supabase project for Sandbox billing');
  }
  return `https://${SANDBOX_SUPABASE_HOST}`;
}

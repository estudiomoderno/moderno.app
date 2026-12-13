import assert from 'node:assert/strict';
import Stripe from 'npm:stripe@23.2.0';
import { stripeWebhookVerifier } from './core.mjs';

const testKey = ['sk', 'test', 'localSignatureFixture'].join('_');
const secret = 'whsec_' + crypto.randomUUID().replaceAll('-', '');
const cryptoProvider = Stripe.createSubtleCryptoProvider();
const stripe = new Stripe(testKey, { apiVersion: '2026-11-18.endive' });
const now = 1_798_000_000;
const encoder = new TextEncoder();
const payload = '{\n  "id": "evt_signedFixture", "object": "event", "livemode": false, "description": "facturación 🧪"\n}\n';
const verifier = stripeWebhookVerifier(stripe.webhooks, cryptoProvider, secret, () => now * 1000);

function signature(timestamp = now, body = payload) {
  return stripe.webhooks.generateTestHeaderStringAsync({ payload: body, secret, timestamp, cryptoProvider });
}

Deno.test('Stripe SDK verifies the original UTF-8 bytes and rejects equivalent reserialization', async () => {
  const signed = await signature();
  const event = await verifier(encoder.encode(payload), signed);
  assert.equal(event.id, 'evt_signedFixture');
  assert.equal(event.livemode, false);
  await assert.rejects(async () => verifier(encoder.encode(JSON.stringify(JSON.parse(payload))), signed));
  await assert.rejects(async () => verifier(encoder.encode(payload.replace('facturación', 'facturacion')), signed));
});

Deno.test('bad signatures and expired or future signing timestamps are rejected', async () => {
  const signed = await signature();
  const wrongSecret = 'whsec_' + crypto.randomUUID().replaceAll('-', '');
  const wrong = await stripe.webhooks.generateTestHeaderStringAsync({ payload, secret: wrongSecret, timestamp: now, cryptoProvider });
  await assert.rejects(async () => verifier(encoder.encode(payload), wrong));
  await assert.rejects(async () => verifier(encoder.encode(payload), await signature(now - 301)));
  await assert.rejects(async () => verifier(encoder.encode(payload), await signature(now + 301)));
  await assert.rejects(async () => verifier(encoder.encode(payload), signed + ',t=' + now));
  const within = await verifier(encoder.encode(payload), await signature(now - 300));
  assert.equal(within.id, 'evt_signedFixture');
});

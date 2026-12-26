import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  normalizePaymentMethods,
  normalizePayment,
  normalizePayosPayment,
  momoPayUrl,
  payosCheckoutUrl,
  momoAmountAllowed,
  payosAmountAllowed,
} from '../src/services/paymentModel.js';
import { checkoutPayload, readCheckoutAttempt, saveCheckoutAttempt, normalizeCheckout } from '../src/services/checkoutModel.js';
import { normalizeAdminOrder, adminStatusPayload } from '../src/services/orderModel.js';

const code = 'ORD-ABC123';
const payment = { orderCode: code, paymentMethod: 'MOMO', amount: '1000000', status: 'PENDING', environment: 'sandbox' };

let serviceCount = 0;
async function loadPaymentService(api) {
  globalThis.__paymentTestApi = api;
  const modelUrl = new URL('../src/services/paymentModel.js', import.meta.url).href;
  const source = (await readFile(new URL('../src/services/paymentService.js', import.meta.url), 'utf8'))
    .replace("import { apiRequest } from './api';", 'const apiRequest = globalThis.__paymentTestApi;')
    .replace("from './paymentModel'", 'from ' + JSON.stringify(modelUrl));
  return (await import('data:text/javascript;base64,' + Buffer.from(source + '\n// ' + (++serviceCount)).toString('base64'))).paymentService;
}

test('MoMo requires explicit sandbox capability; unavailable gateways stay disabled', () => {
  for (const methods of [[], [{ code: 'MOMO', enabled: false, environment: 'sandbox' }], [{ code: 'MOMO', enabled: true, environment: 'production' }]])
    assert.equal(normalizePaymentMethods({ methods }).momoEnabled, false);
  const ready = normalizePaymentMethods({
    methods: [{ code: 'COD', enabled: true }, { code: 'MOMO', enabled: true, environment: 'sandbox', maxAmount: 25000000 }],
  });
  assert.equal(ready.momoEnabled, true);
  assert.equal(ready.codEnabled, true);
  assert.equal(ready.maxAmount, 25000000);
  assert.throws(() => normalizePaymentMethods({}));
});

test('MoMo sandbox amount guard enforces integer VND limits', () => {
  assert.equal(momoAmountAllowed(1000), true);
  assert.equal(momoAmountAllowed(50000000), true);
  assert.equal(momoAmountAllowed(999), false);
  assert.equal(momoAmountAllowed(50000001), false);
  assert.equal(momoAmountAllowed(10000.5), false);
  assert.equal(momoAmountAllowed(20000000, 10000000), false);
});

test('paymentService calls exact endpoints and validates start payUrl', async () => {
  const calls = [];
  const svc = await loadPaymentService(async (path, options = {}) => {
    calls.push({ path, method: options.method || 'GET' });
    if (path === '/payments/methods') return { methods: [{ code: 'MOMO', enabled: true, environment: 'sandbox' }] };
    if (path.endsWith('/cancel')) return { ...payment, status: 'CANCELLED' };
    if (options.method === 'POST' && !path.endsWith('/refresh')) return { ...payment, payUrl: 'https://test-payment.momo.vn/v2/gateway/pay?t=1' };
    return { ...payment, status: 'SUCCESS' };
  });
  assert.equal((await svc.methods()).momoEnabled, true);
  assert.equal((await svc.status(code)).status, 'SUCCESS');
  assert.equal((await svc.start(code)).payUrl, 'https://test-payment.momo.vn/v2/gateway/pay?t=1');
  assert.equal((await svc.refresh(code)).status, 'SUCCESS');
  assert.equal((await svc.cancel(code)).status, 'CANCELLED');
  assert.deepEqual(calls, [
    { path: '/payments/methods', method: 'GET' },
    { path: '/payments/momo/ORD-ABC123', method: 'GET' },
    { path: '/payments/momo/ORD-ABC123', method: 'POST' },
    { path: '/payments/momo/ORD-ABC123/refresh', method: 'POST' },
    { path: '/payments/momo/ORD-ABC123/cancel', method: 'POST' },
  ]);
});
test('checkout retry retains the chosen method and original checkout key', () => {
  const values = new Map();
  const storage = { getItem: key => values.get(key), setItem: (key, value) => values.set(key, value) };
  const payload = checkoutPayload('6d580e69-25d6-4615-a2c9-843a0f94db01', 1000000,
    { fullName: 'Test', phone: '0901234567', province: 'City', district: 'Ward', address: 'Street', notes: '' }, 'MOMO');
  saveCheckoutAttempt(storage, 'A', payload);
  assert.deepEqual(readCheckoutAttempt(storage, 'A'), payload);
  assert.equal(readCheckoutAttempt(storage, 'B'), null);
  assert.throws(() => checkoutPayload(payload.checkoutKey, 1, payload.shippingInfo, 'VNPAY'));
  assert.equal(normalizeCheckout({ id: 1, orderCode: code, paymentMethod: 'MOMO', subtotal: 1000000, shippingFee: 0, total: 1000000,
    items: [{ productId: 1, quantity: 1, priceAtPurchase: 1000000, subtotal: 1000000 }] }).paymentMethod, 'MOMO');
});
test('payment response must match order, amount, provider and environment', () => {
  assert.equal(normalizePayment(payment, code).amount, 1000000);
  for (const changes of [{ orderCode: 'OTHER' }, { status: 'PAID' }, { amount: null }, { amount: 1.1 }, { environment: 'production' }, { paymentMethod: 'COD' }])
    assert.throws(() => normalizePayment({ ...payment, ...changes }, code));
});
test('redirect allows only the exact HTTPS MoMo sandbox host', () => {
  assert.equal(momoPayUrl('https://test-payment.momo.vn/v2/gateway/pay?t=abc'), 'https://test-payment.momo.vn/v2/gateway/pay?t=abc');
  for (const url of ['javascript:alert(1)', 'http://test-payment.momo.vn/pay', 'https://test-payment.momo.vn.evil.com/pay',
    'https://test-payment.momo.vn@evil.com', 'https://evil.com', 'https://user@test-payment.momo.vn/pay', 'https://test-payment.momo.vn:444/pay']) assert.throws(() => momoPayUrl(url));
});
test('paid MoMo can advance only when approved by server, without COD collection', () => {
  const order = { id: 1, orderCode: code, status: 'SHIPPED', total: 1000000, paymentMethod: 'MOMO', paymentStatus: 'SUCCESS', items: [] };
  const entry = { customerId: 1, order, allowedNextStatuses: ['DELIVERED'] };
  assert.deepEqual(normalizeAdminOrder(entry).allowedNextStatuses, ['DELIVERED']);
  assert.deepEqual(normalizeAdminOrder({ ...entry, order: { ...order, paymentStatus: 'PENDING' } }).allowedNextStatuses, []);
  assert.deepEqual(normalizeAdminOrder({ ...entry, allowedNextStatuses: [] }).allowedNextStatuses, []);
  assert.deepEqual(adminStatusPayload({ expectedStatus: 'SHIPPED', status: 'DELIVERED', paymentMethod: 'MOMO' }), { expectedStatus: 'SHIPPED', status: 'DELIVERED', codCollected: false });
  assert.throws(() => adminStatusPayload({ expectedStatus: 'SHIPPED', status: 'DELIVERED', paymentMethod: 'MOMO', codCollected: true }));
});

test('PayOS methods, amount bounds, checkoutUrl allowlist, and admin progression', async () => {
  const ready = normalizePaymentMethods({
    methods: [
      { code: 'COD', enabled: true },
      { code: 'PAYOS', enabled: true, environment: 'live', minAmount: 2000, maxAmount: 500000000 },
    ],
  });
  assert.equal(ready.payosEnabled, true);
  assert.equal(ready.payosMinAmount, 2000);
  assert.equal(payosAmountAllowed(2000), true);
  assert.equal(payosAmountAllowed(1999), false);
  assert.equal(payosAmountAllowed(2000.5), false);

  assert.equal(payosCheckoutUrl('https://pay.payos.vn/web/abc123'), 'https://pay.payos.vn/web/abc123');
  for (const bad of ['http://pay.payos.vn/web/1', 'https://pay.payos.vn.evil.com/1', 'javascript:alert(1)']) {
    assert.throws(() => payosCheckoutUrl(bad));
  }

  const payosPayload = checkoutPayload(
    '6d580e69-25d6-4615-a2c9-843a0f94db01',
    50000,
    { fullName: 'Test', phone: '0901234567', province: 'City', district: 'Ward', address: 'Street', notes: '' },
    'PAYOS'
  );
  assert.equal(payosPayload.paymentMethod, 'PAYOS');

  const payosOrder = { id: 2, orderCode: code, status: 'SHIPPED', total: 50000, paymentMethod: 'PAYOS', paymentStatus: 'SUCCESS', items: [] };
  assert.deepEqual(normalizeAdminOrder({ customerId: 1, order: payosOrder, allowedNextStatuses: ['DELIVERED'] }).allowedNextStatuses, ['DELIVERED']);
  assert.deepEqual(adminStatusPayload({ expectedStatus: 'SHIPPED', status: 'DELIVERED', paymentMethod: 'PAYOS' }), { expectedStatus: 'SHIPPED', status: 'DELIVERED', codCollected: false });
  assert.throws(() => adminStatusPayload({ expectedStatus: 'SHIPPED', status: 'DELIVERED', paymentMethod: 'PAYOS', codCollected: true }));

  const payosSvc = await loadPaymentService(async (path, options = {}) => {
    if (path.endsWith('/cancel')) return { orderCode: code, paymentMethod: 'PAYOS', amount: 50000, status: 'CANCELLED' };
    if (options.method === 'POST' && !path.endsWith('/refresh')) {
      return { orderCode: code, paymentMethod: 'PAYOS', amount: 50000, status: 'PENDING', checkoutUrl: 'https://pay.payos.vn/web/xyz' };
    }
    return { orderCode: code, paymentMethod: 'PAYOS', amount: 50000, status: 'SUCCESS' };
  });
  assert.equal((await payosSvc.payosStart(code)).checkoutUrl, 'https://pay.payos.vn/web/xyz');
  assert.equal((await payosSvc.payosRefresh(code)).status, 'SUCCESS');
  assert.equal((await payosSvc.payosCancel(code)).status, 'CANCELLED');
  assert.equal(normalizePayosPayment({ orderCode: code, paymentMethod: 'PAYOS', amount: '50000', status: 'PENDING' }, code).amount, 50000);
});

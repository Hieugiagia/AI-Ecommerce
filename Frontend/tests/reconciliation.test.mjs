import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkPayment, loadQueue } from '../src/services/reconciliation.js';

const item = { orderCode: 'ORD-1', amount: 20000, method: 'PAYOS', canCheck: true, reason: 'REVIEW' };

test('admin queue forwards pagination and does not expose unsupported methods', async () => {
  const queue = { items: [item], total: 17, automatic: true };
  const result = await loadQueue(async path => {
    assert.equal(path, '/admin/payments/reconciliation?page=2');
    return queue;
  }, 2);
  assert.equal(result.items[0].reason, 'REVIEW');
  for (const invalid of [{ method: 'COD' }, { reason: 'UNKNOWN' }, { amount: -2 }]) {
    await assert.rejects(loadQueue(async () => ({ ...queue, items: [{ ...item, ...invalid }] }), 1));
  }
});

test('manual check only asks the server to verify, never sends a desired payment status', async () => {
  const response = await checkPayment(async (path, options) => {
    assert.equal(path, '/admin/payments/reconciliation/ORD-1/check');
    assert.deepEqual(options, { method: 'POST' });
    return { orderCode: 'ORD-1', outcome: 'REVIEW' };
  }, 'ORD-1');
  assert.match(response, /Chưa xác minh/);
});

test('check rejects unrelated or unrecognized results', async () => {
  await assert.rejects(checkPayment(async () => ({ orderCode: 'ORD-2', outcome: 'SUCCESS' }), 'ORD-1'));
  await assert.rejects(checkPayment(async () => ({ orderCode: 'ORD-1', outcome: 'OTHER' }), 'ORD-1'));
});

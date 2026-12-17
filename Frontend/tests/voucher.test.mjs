import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  normalizeVoucherCode,
  normalizeVoucherPreview,
  normalizeActiveVouchers,
} from '../src/services/voucherModel.js';

let imports = 0;
async function loadService(api) {
  globalThis.__voucherTestApi = api;
  const modelUrl = new URL('../src/services/voucherModel.js', import.meta.url).href;
  const source = (await readFile(new URL('../src/services/voucherService.js', import.meta.url), 'utf8'))
    .replace("import { apiRequest } from './api';", 'const apiRequest = globalThis.__voucherTestApi;')
    .replace("from './voucherModel'", 'from ' + JSON.stringify(modelUrl));
  return (await import('data:text/javascript;base64,' + Buffer.from(source + '\n// ' + (++imports)).toString('base64'))).voucherService;
}

test('voucher code normalization trims, uppercases and rejects invalid formats', () => {
  assert.equal(normalizeVoucherCode('  giam-50k_1 '), 'GIAM-50K_1');
  assert.throws(() => normalizeVoucherCode('   '));
  assert.throws(() => normalizeVoucherCode('BAD CODE!'));
  assert.throws(() => normalizeVoucherCode('A'.repeat(41)));
});

test('voucher preview rejects malformed or excessive discounts', () => {
  const valid = normalizeVoucherPreview({
    code: 'GIAM50K',
    discountAmount: '50000.00',
    voucherDiscountAmount: '50000.00',
    minimumOrder: '300000.00',
    remainingUses: 5,
  }, 500000);
  assert.equal(valid.code, 'GIAM50K');
  assert.equal(valid.discountAmount, 50000);
  assert.equal(valid.minimumOrder, 300000);
  assert.equal(valid.remainingUses, 5);

  assert.throws(() => normalizeVoucherPreview({ code: 'GIAM50K', discountAmount: 600000, minimumOrder: 0 }, 500000));
  assert.throws(() => normalizeVoucherPreview({ code: 'bad code', discountAmount: 50000, minimumOrder: 0 }, 500000));
  assert.throws(() => normalizeVoucherPreview(null, 500000));
});

test('active vouchers normalize list and reject malformed rows', () => {
  const list = normalizeActiveVouchers({
    vouchers: [{
      id: 3,
      code: 'SALE100K',
      discountAmount: '100000.00',
      minimumOrder: '500000.00',
      usageLimit: 10,
      usedCount: 2,
      remainingUses: 8,
    }],
  });
  assert.equal(list.length, 1);
  assert.equal(list[0].code, 'SALE100K');
  assert.equal(list[0].remainingUses, 8);
  assert.throws(() => normalizeActiveVouchers({ vouchers: [{ id: 'bad', code: 'SALE' }] }));
  assert.throws(() => normalizeActiveVouchers(null));
});

test('voucherService sends exact preview and active endpoints', async () => {
  const calls = [];
  const svc = await loadService(async (path, options) => {
    calls.push({ path, options });
    if (path === '/vouchers/active') {
      return { vouchers: [{ id: 1, code: 'GIAM50K', discountAmount: 50000, minimumOrder: 200000, usageLimit: 5, usedCount: 1, remainingUses: 4 }] };
    }
    return { code: 'GIAM50K', discountAmount: 50000, voucherDiscountAmount: 50000, minimumOrder: 200000, remainingUses: 4 };
  });

  const active = await svc.getActiveVouchers();
  assert.equal(active[0].code, 'GIAM50K');
  assert.equal(calls[0].path, '/vouchers/active');

  const preview = await svc.previewVoucher(' giam50k ', 500000);
  assert.equal(preview.discountAmount, 50000);
  assert.equal(calls[1].path, '/vouchers/preview');
  assert.deepEqual(calls[1].options.body, { code: 'GIAM50K', subtotal: 500000 });
});

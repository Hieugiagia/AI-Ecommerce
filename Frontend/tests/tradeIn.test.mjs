import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  TRADE_IN_STATUSES,
  tradeInPayload,
  normalizeTradeIn,
  normalizeTradeInPage,
} from '../src/services/tradeInModel.js';

let imports = 0;
async function loadService(api) {
  globalThis.__tradeInTestApi = api;
  const modelUrl = new URL('../src/services/tradeInModel.js', import.meta.url).href;
  const source = (await readFile(new URL('../src/services/tradeInService.js', import.meta.url), 'utf8'))
    .replace("import { apiRequest } from './api';", 'const apiRequest = globalThis.__tradeInTestApi;')
    .replace("from './tradeInModel'", 'from ' + JSON.stringify(modelUrl));
  return (await import('data:text/javascript;base64,' + Buffer.from(source + '\n// ' + (++imports)).toString('base64'))).tradeInService;
}

const sampleRow = {
  id: 5,
  device: 'iPhone 14 Pro 256GB',
  condition: 'Pin 91%, đẹp 99%',
  name: 'Nguyen Van A',
  phone: '0912345678',
  status: 'CONTACTED',
  adminNote: 'Đã báo giá thu lại 15.500.000đ',
  createdAt: '2026-12-17T10:00:00',
  updatedAt: '2026-12-17T11:00:00',
};

test('tradeInPayload trims fields and validates phone/lengths', () => {
  const valid = tradeInPayload({
    device: ' iPhone 14 ',
    condition: ' Máy đẹp ',
    name: ' Test ',
    phone: ' +84912345678 ',
  });
  assert.deepEqual(valid, {
    device: 'iPhone 14',
    condition: 'Máy đẹp',
    name: 'Test',
    phone: '+84912345678',
  });
  assert.throws(() => tradeInPayload({ device: '', condition: 'ok', name: 'A', phone: '0912345678' }));
  assert.throws(() => tradeInPayload({ device: 'Phone', condition: 'ok', name: 'A', phone: 'abc' }));
});

test('tradeIn normalizers validate status and pagination', () => {
  assert.equal(Object.keys(TRADE_IN_STATUSES).length, 4);
  const row = normalizeTradeIn(sampleRow);
  assert.equal(row.adminNote, 'Đã báo giá thu lại 15.500.000đ');
  assert.throws(() => normalizeTradeIn({ ...sampleRow, status: 'UNKNOWN' }));

  const page = normalizeTradeInPage({ requests: [sampleRow], total: 1, page: 1, totalPages: 1 });
  assert.equal(page.requests.length, 1);
  assert.throws(() => normalizeTradeInPage({ requests: [] }));
});

test('tradeInService calls my-history, create and admin update endpoints accurately', async () => {
  const calls = [];
  const svc = await loadService(async (path, options) => {
    calls.push({ path, options });
    if (path.startsWith('/trade-in-requests/my')) {
      return { requests: [sampleRow], total: 1, page: 2, totalPages: 2 };
    }
    if (path === '/trade-in-requests') {
      return { ...sampleRow, id: 8, status: 'PENDING', adminNote: null };
    }
    return { ...sampleRow, status: 'COMPLETED', adminNote: 'Đã thu máy' };
  });

  const history = await svc.getMyRequests(2);
  assert.equal(calls[0].path, '/trade-in-requests/my?page=2');
  assert.equal(history.requests[0].id, 5);

  const created = await svc.create({ device: 'iPhone 14', condition: 'Đẹp', name: 'An', phone: '0912345678' });
  assert.equal(created.id, 8);
  assert.equal(calls[1].path, '/trade-in-requests');

  const updated = await svc.updateAdminRequest(5, { status: 'COMPLETED', adminNote: ' Đã thu máy ' });
  assert.equal(calls[2].path, '/admin/trade-in-requests/5');
  assert.deepEqual(calls[2].options.body, { status: 'COMPLETED', adminNote: 'Đã thu máy' });
  assert.equal(updated.status, 'COMPLETED');
});

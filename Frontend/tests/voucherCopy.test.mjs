import test from 'node:test';
import assert from 'node:assert/strict';
import { copyCode } from '../src/hooks/useVoucherCopy.js';

test('Chỉ báo đã sao chép sau khi clipboard ghi thành công', async () => {
  const writes = [];
  const browser = { navigator: { clipboard: { writeText: async value => writes.push(value) } } };
  assert.equal(await copyCode('TEST', browser), true);
  assert.deepEqual(writes, ['TEST']);
});

test('Hiện mã để sao chép tay khi clipboard bị chặn hoặc dùng HTTP qua LAN', async () => {
  const manual = [];
  for (const clipboard of [undefined, { writeText: async () => { throw new Error('denied'); } }]) {
    const browser = { navigator: { clipboard }, prompt: (_, value) => manual.push(value) };
    assert.equal(await copyCode('TEST', browser), false);
  }
  assert.deepEqual(manual, ['TEST', 'TEST']);
});

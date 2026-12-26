import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequestId } from '../src/services/requestId.js';

test('LAN HTTP clients can generate UUID v4 request IDs without randomUUID', () => {
  const lan = { getRandomValues: bytes => crypto.getRandomValues(bytes) };
  const ids = Array.from({ length: 64 }, () => createRequestId(lan));
  for (const id of ids) {
    assert.match(id, /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/);
  }
  assert.equal(new Set(ids).size, ids.length);
});

test('use native randomUUID when available', () => {
  const id = crypto.randomUUID();
  assert.equal(createRequestId({ randomUUID: () => id }), id);
});

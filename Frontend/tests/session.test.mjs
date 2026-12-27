import test from 'node:test';
import assert from 'node:assert/strict';
import { apiRequest } from '../src/services/api.js';

function simulate(t, handler) {
  const values = new Map([['auth_token', 'old'], ['refresh_token', 'first']]);
  const storage = {
    getItem: k => values.get(k) ?? null,
    setItem: (k, v) => values.set(k, v),
    removeItem: k => values.delete(k),
  };
  const events = [];
  const browser = { dispatchEvent: event => events.push(event.type) };
  for (const [key, value] of Object.entries({ fetch: handler, localStorage: storage, window: browser })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, value });
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous);
      else delete globalThis[key];
    });
  }
  return { values, events };
}

const expired = () => Response.json({}, { status: 401 });

test('Nhiều yêu cầu 401 dùng chung một lần làm mới và thử lại với token mới', async t => {
  let count = 0;
  const { values } = simulate(t, async (url, config) => {
    if (url.endsWith('/refresh-token')) {
      count++;
      return Response.json({ accessToken: 'new' });
    }
    return config.headers.Authorization === 'Bearer new' ? Response.json({ ok: true }) : expired();
  });
  const results = await Promise.all([apiRequest('/cart'), apiRequest('/orders')]);
  assert.deepEqual(results, [{ ok: true }, { ok: true }]);
  assert.equal(values.get('auth_token'), 'new');
  assert.equal(count, 1);
});

for (const target of ['logout', 'switch']) {
  for (const status of [200, 401]) {
    test('Bỏ qua phản hồi refresh ' + status + ' sau ' + target, async t => {
      const { values, events } = simulate(t, async url => {
        if (!url.endsWith('/refresh-token')) return expired();
        values.clear();
        if (target === 'switch') {
          values.set('auth_token', 'other');
          values.set('refresh_token', 'second');
        }
        return Response.json({ accessToken: 'late' }, { status });
      });
      await assert.rejects(apiRequest('/cart'), /đã thay đổi/);
      assert.equal(values.get('auth_token'), target === 'switch' ? 'other' : undefined);
      assert.deepEqual(events, []);
    });
  }
}

test('Không gửi lại thao tác của tài khoản cũ sau khi chuyển tài khoản', async t => {
  let calls = 0;
  const { values } = simulate(t, async () => {
    calls++;
    values.set('auth_token', 'other');
    values.set('refresh_token', 'second');
    return expired();
  });
  await assert.rejects(apiRequest('/orders', { method: 'POST' }), /đã thay đổi/);
  assert.equal(calls, 1);
});

for (const status of [400, 401, 403, 503]) {
  test('Refresh trả ' + status + ' chỉ đăng xuất nếu phiên bị từ chối', async t => {
    const { values, events } = simulate(t, async url => url.endsWith('/refresh-token')
      ? Response.json({}, { status }) : expired());
    await assert.rejects(apiRequest('/cart'), { status });
    assert.equal(values.has('auth_token'), status === 503);
    assert.deepEqual(events, status === 503 ? [] : ['auth:unauthorized']);
  });
}

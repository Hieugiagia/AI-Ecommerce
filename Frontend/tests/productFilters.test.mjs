import test from 'node:test';
import assert from 'node:assert/strict';
import { priceBounds, productFilterLocation } from '../src/services/productFilters.js';

test('Lọc điện thoại khi trình duyệt thiếu URLSearchParams.size', t => {
  const proto = URLSearchParams.prototype;
  const original = Object.getOwnPropertyDescriptor(proto, 'size');
  if (original) {
    t.after(() => Object.defineProperty(proto, 'size', original));
    delete proto.size;
  }
  const params = new URLSearchParams('category=laptop&page=4&price=under5');
  const result = productFilterLocation(params, null, 'category', 'dien-thoai');
  assert.equal(result.pathname, '/products');
  assert.equal(result.search, 'category=dien-thoai&price=under5');
  assert.deepEqual(priceBounds('under5'), { maxPrice: 4999999.99 });
  assert.equal(params.get('category'), 'laptop');
});

test('Chuyển trang giữ danh mục và từ khóa tiếng Việt từ link cũ', () => {
  const result = productFilterLocation('q=tai+nghe+đỏ', 'am-thanh', 'page', 2);
  assert.deepEqual(Object.fromEntries(new URLSearchParams(result.search)), {
    category: 'am-thanh', search: 'tai nghe đỏ', page: '2',
  });
});

test('Chỉ coi all là lựa chọn bỏ lọc khi không nhập từ khóa', () => {
  assert.equal(productFilterLocation('category=laptop', null, 'category', 'all').search, '');
  assert.equal(productFilterLocation('page=2', null, 'search', 'all').search, 'search=all');
  assert.equal(productFilterLocation('q=abc', null, 'search', '').search, '');
});

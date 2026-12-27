import test from 'node:test';
import assert from 'node:assert/strict';
import { wishlistKey, wishlistIds, changeWishlist } from '../src/services/wishlist.js';

test('Giữ danh sách khách cũ và tách từng tài khoản, từng phiên bản', () => {
  const values = new Map([['ai_ecommerce_wishlist', '[5,"5",6]']]);
  const store = { getItem: k => values.get(k), setItem: (k, v) => values.set(k, v) };
  const ids = user => wishlistIds(store.getItem(wishlistKey(user)));
  assert.deepEqual(ids(), [5, 6]);
  assert.deepEqual(ids(1), []);
  changeWishlist(store, wishlistKey(1), 12, true);
  changeWishlist(store, wishlistKey(1), 13, true);
  changeWishlist(store, wishlistKey(1), 13, true);
  assert.deepEqual(ids(1), [13, 12]);
  assert.deepEqual(ids(2), []);
  changeWishlist(store, wishlistKey(1), 13, false);
  assert.deepEqual(ids(1), [12]);
  assert.deepEqual(ids(), [5, 6]);
});

test('Bỏ qua ID sai và tránh ghi đè danh sách không đọc được', () => {
  assert.deepEqual(wishlistIds('[0,-1,null,true,{},2.5,4,"15","4"]'), [4, 15]);
  let saved = false;
  const storage = { getItem: () => '{', setItem: () => { saved = true; } };
  assert.throws(() => changeWishlist(storage, 'list', 3, true));
  assert.equal(saved, false);
});

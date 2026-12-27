// Keep the original anonymous list on this device. Never assign it to a login automatically.
export function wishlistKey(userId) {
  return userId == null ? 'ai_ecommerce_wishlist' : 'zentro_wishlist:' + userId;
}

export function wishlistIds(raw) {
  const values = JSON.parse(raw ?? '[]');
  if (!Array.isArray(values)) throw new Error('Danh sách yêu thích không hợp lệ.');
  const ids = values.filter(id => typeof id === 'number' || (typeof id === 'string' && /^\d+$/.test(id)))
    .map(Number).filter(id => Number.isSafeInteger(id) && id > 0);
  return [...new Set(ids)];
}

export function changeWishlist(storage, key, productId, save) {
  const id = Number(productId);
  if (!Number.isSafeInteger(id) || id <= 0) throw new Error('Mã sản phẩm không hợp lệ.');
  const ids = wishlistIds(storage.getItem(key)).filter(item => item !== id);
  if (save) ids.unshift(id);
  storage.setItem(key, JSON.stringify(ids));
}

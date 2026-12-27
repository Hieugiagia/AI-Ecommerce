import { useState, useSyncExternalStore } from 'react';
import { useAuth } from '../context/AuthContext';
import { changeWishlist, wishlistIds, wishlistKey } from '../services/wishlist';

function subscribe(notify) {
  window.addEventListener('storage', notify);
  window.addEventListener('wishlist:change', notify);
  return () => {
    window.removeEventListener('storage', notify);
    window.removeEventListener('wishlist:change', notify);
  };
}

export function useWishlist() {
  const { user, isAuthenticated } = useAuth();
  const key = wishlistKey(isAuthenticated ? user.id : null);
  const [failedKey, setFailedKey] = useState(null);
  const raw = useSyncExternalStore(subscribe, () => {
    try { return localStorage.getItem(key) ?? '[]'; }
    catch { return null; }
  });

  function change(id, save) {
    try {
      changeWishlist(localStorage, key, id, save);
      setFailedKey(null);
      window.dispatchEvent(new Event('wishlist:change'));
    } catch {
      setFailedKey(key);
    }
  }

  let ids = [];
  let error = failedKey === key ? 'Không lưu được thay đổi trên thiết bị này.' : '';
  try { ids = wishlistIds(raw); }
  catch { error = 'Không đọc được danh sách yêu thích đã lưu.'; }
  if (raw === null) error = 'Trình duyệt đang chặn lưu trữ trên thiết bị này.';
  return { ids, change, error };
}

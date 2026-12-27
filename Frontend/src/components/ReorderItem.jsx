import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCart } from '../context/CartContext';
import { productService } from '../services/productService';

export default function ReorderItem({ item }) {
  const { addToCart, cartBusy, cartLoading, pendingCheckout } = useCart();
  const [state, setState] = useState({});
  const locked = useRef(false);
  const mounted = useRef(null);

  async function buyAgain() {
    if (locked.current) return;
    locked.current = true;
    setState({ loading: true });
    try {
      const product = await productService.getProductById(item.productId);
      if (!mounted.current) return;
      if (!product || product.id !== item.productId || product.status !== 'PUBLISHED' || product.stock < 1) {
        throw new Error('Phiên bản này hiện không còn hàng.');
      }
      const price = product.price.toLocaleString('vi-VN') + ' ₫';
      if (!window.confirm('Thêm 1 × ' + product.name + ' vào giỏ với giá hiện tại ' + price + '?')) {
        setState({});
        return;
      }
      const result = await addToCart(product, 1);
      if (!result.success) throw new Error(result.error);
      setState({ added: true });
    } catch (error) {
      setState({ error: error.message });
    } finally {
      locked.current = false;
    }
  }

  if (state.added) return <Link to="/cart" className="underline text-emerald-700">Đã thêm · Xem giỏ hàng</Link>;
  if (pendingCheckout) return <Link to="/checkout" className="underline">Kiểm tra đơn đang chờ</Link>;
  return <div>
    <button type="button" ref={mounted} disabled={state.loading || cartBusy || cartLoading}
      className="text-orange-700 font-semibold disabled:opacity-50" onClick={buyAgain}>
      {state.loading ? 'Đang kiểm tra…' : 'Mua lại'}
    </button>
    {state.error && <p role="alert" className="text-rose-700">{state.error} <Link to="/cart" className="underline">Kiểm tra giỏ hàng</Link></p>}
  </div>;
}

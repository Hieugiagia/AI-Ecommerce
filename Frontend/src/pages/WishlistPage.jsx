import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { HeartOff } from 'lucide-react';
import ProductCard from '../components/ProductCard';
import { useWishlist } from '../hooks/useWishlist';
import { productService } from '../services/productService';

const PAGE_SIZE = 8;

function SavedProduct({ id, remove }) {
  const [result, setResult] = useState(null);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    productService.getProductById(id)
      .then(product => { if (active) setResult({ product }); })
      .catch(() => { if (active) setResult({ failed: true }); });
    return () => { active = false; };
  }, [id, retry]);

  return (
    <li className="min-w-0 flex flex-col gap-3">
      {result?.product ? <ProductCard product={result.product} /> : (
        <div className="flex-1 bg-white rounded-xl p-5 border border-slate-200">
          <p role="status">{!result ? 'Đang tải sản phẩm…' : result.failed
            ? 'Chưa tải được sản phẩm #' + id : 'Sản phẩm #' + id + ' không còn được hiển thị.'}</p>
          {result?.failed && <button className="mt-3 underline" onClick={() => {
            setResult(null);
            setRetry(value => value + 1);
          }}>Thử lại</button>}
        </div>
      )}
      <button onClick={remove} aria-label={'Bỏ yêu thích ' + (result?.product?.name || '#' + id)}
        className="flex justify-center items-center gap-2 py-2 mt-auto text-sm text-rose-700 hover:underline">
        <HeartOff size={16} /> Bỏ yêu thích
      </button>
    </li>
  );
}

export default function WishlistPage() {
  const { ids, change, error } = useWishlist();
  const [index, setIndex] = useState(0);
  const pages = Math.ceil(ids.length / PAGE_SIZE);
  const page = Math.min(index, Math.max(0, pages - 1));
  return (
    <section className="store-container py-10">
      <h1 className="text-2xl font-bold">Sản phẩm yêu thích ({ids.length})</h1>
      <p className="mt-2 mb-6 text-slate-600">Danh sách được lưu trên trình duyệt này, riêng cho từng tài khoản và khách.</p>
      {error && <p role="alert" className="mb-4 text-rose-700">{error}</p>}
      {!ids.length && !error && <p className="mb-4">Nhấn biểu tượng trái tim ở trang sản phẩm để lưu phiên bản bạn thích.</p>}
      <ul className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {ids.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE).map(id =>
          <SavedProduct key={id} id={id} remove={() => change(id, false)} />)}
      </ul>
      {pages > 1 && <nav aria-label="Trang yêu thích" className="flex justify-center gap-5 mt-6">
        <button disabled={!page} onClick={() => setIndex(page - 1)}>Trước</button>
        <span>{page + 1} / {pages}</span>
        <button disabled={page + 1 >= pages} onClick={() => setIndex(page + 1)}>Sau</button>
      </nav>}
      <Link className="inline-block mt-5 text-orange-700 underline" to="/products">Tiếp tục mua sắm</Link>
    </section>
  );
}

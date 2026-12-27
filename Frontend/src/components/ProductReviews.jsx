import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { apiRequest } from '../services/api';
import { formatDisplayDate } from '../services/dateDisplay';

export default function ProductReviews({ productId, productName, isAuthenticated, onSummary }) {
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [success, setSuccess] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const location = useLocation();
  useEffect(() => {
    if (!productId) return;
    let active = true;
    apiRequest(`/reviews/product/${productId}?page=${page}`).then(result => {
      if (!Array.isArray(result?.reviews) || !Number.isInteger(result.total) || !Number.isInteger(result.totalPages)) throw new Error('Dữ liệu đánh giá không hợp lệ.');
      if (active) {
        setData(result);
        onSummary({ productId, total: result.total, averageRating: result.averageRating });
      }
    }).catch(() => { if (active) { setData(null); setError('Chưa tải được đánh giá. Vui lòng thử lại.'); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [productId, page, refresh, onSummary]);

  function loadPage(nextPage = page) {
    setLoading(true);
    setError('');
    setPage(nextPage);
    setRefresh(n => n + 1);
  }

  async function submit(event) {
    event.preventDefault();
    if (submitting.current || !comment.trim()) return;
    submitting.current = true; setBusy(true); setSubmitError(''); setSuccess('');
    try {
      const result = await apiRequest(`/reviews/product/${productId}`, { method: 'POST', body: { rating, comment: comment.trim() } });
      if (!result || result.productId !== productId || !result.id) throw new Error('Chưa xác nhận được đánh giá. Hãy tải lại để kiểm tra.');
      setComment(''); setSuccess('Đánh giá của bạn đã được lưu.'); loadPage(1);
    } catch (err) { setSubmitError(err.message || 'Không gửi được đánh giá. Vui lòng kiểm tra lại.'); }
    finally { submitting.current = false; setBusy(false); }
  }
  if (!productId) return <p className="text-slate-600">Chọn phiên bản đang bán để xem đánh giá.</p>;
  return <div className="max-w-3xl space-y-5">
    <div className="rounded-2xl border bg-white p-5"><h3 className="font-bold text-lg">Đánh giá {productName}</h3><p className="mt-2 text-sm text-slate-600">Đánh giá thuộc phiên bản đang chọn. Chỉ khách đã nhận sản phẩm này mới có thể gửi nhận xét.</p></div>
    {isAuthenticated ? <form onSubmit={submit} className="space-y-4 rounded-2xl border bg-white p-5">
      <label className="block font-semibold" htmlFor="review-rating">Số sao</label>
      <select id="review-rating" value={rating} onChange={e => setRating(Number(e.target.value))} className="rounded-lg border p-2">{[5,4,3,2,1].map(n => <option key={n} value={n}>{n} sao</option>)}</select>
      <label htmlFor="review-comment" className="block font-semibold">Nhận xét</label>
      <textarea id="review-comment" required maxLength={1000} rows={4} value={comment} onChange={e => setComment(e.target.value)} className="w-full rounded-xl border p-3" placeholder="Chia sẻ trải nghiệm của bạn" />
      {submitError && <p role="alert" className="text-sm text-rose-700">{submitError}</p>}{success && <p role="status" className="text-sm text-emerald-700">{success}</p>}
      <button disabled={busy} className="rounded-xl bg-orange-700 px-5 py-3 font-semibold text-white disabled:opacity-50">{busy ? 'Đang gửi...' : 'Gửi đánh giá'}</button>
    </form> : <p className="rounded-xl bg-white p-5"><Link className="text-orange-700 underline" to="/login" state={{ from: { pathname: location.pathname } }}>Đăng nhập</Link> để đánh giá sản phẩm.</p>}
    {loading ? <p role="status">Đang tải đánh giá...</p> : error ? <div role="alert">{error} <button className="underline" onClick={() => loadPage()}>Thử lại</button></div> : <>
      <p className="font-semibold">{data.total} đánh giá</p>
      {data.reviews.length === 0 && <p className="text-slate-500">Chưa có đánh giá cho phiên bản này.</p>}
      {data.reviews.map(review => <article key={review.id} className="space-y-2 rounded-2xl border bg-white p-5"><div className="flex flex-wrap justify-between gap-2"><strong>{review.author}</strong><span className="text-amber-700">{review.rating}/5 sao</span></div><p className="text-sm text-slate-500">Đã mua sản phẩm · {formatDisplayDate(review.createdAt)}</p><p className="whitespace-pre-wrap">{review.comment}</p></article>)}
      {data.totalPages > 1 && <div className="flex items-center gap-4"><button disabled={page <= 1} onClick={() => loadPage(page - 1)} className="underline disabled:opacity-40">Trước</button><span>Trang {page}/{data.totalPages}</span><button disabled={page >= data.totalPages} onClick={() => loadPage(page + 1)} className="underline disabled:opacity-40">Sau</button></div>}
    </>}
  </div>;
}

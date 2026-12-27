import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, ReceiptText } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { formatDisplayDateTime } from '../../services/dateDisplay';
import { checkPayment, loadQueue, reasons } from '../../services/reconciliation';

const button = 'inline-flex items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50';
const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });

export default function AdminReconciliationPage() {
  const [page, setPage] = useState(1);
  const [revision, setRevision] = useState(0);
  const [queue, setQueue] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [checking, setChecking] = useState('');
  const [message, setMessage] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    loadQueue(apiRequest, page, signal).then(data => {
      if (signal.aborted) return;
      if (!data.items.length && page > 1) {
        setPage(page - 1);
        return;
      }
      setQueue(data);
      setLoading(false);
    }).catch(err => {
      if (signal.aborted) return;
      setError(err.message || 'Không tải được danh sách đối soát.');
      setLoading(false);
    });
    return () => controller.abort();
  }, [page, revision]);

  function reload(next = page) {
    setError('');
    setLoading(true);
    setPage(next);
    setRevision(n => n + 1);
  }

  async function check(code) {
    setChecking(code);
    setMessage('');
    try {
      const result = await checkPayment(apiRequest, code);
      setMessage(code + ' · ' + result);
    } catch (err) {
      setMessage(code + ' · ' + (err.message || 'Chưa nhận được kết quả. Hãy kiểm tra lại trạng thái đơn.'));
    } finally {
      setChecking('');
      reload();
    }
  }

  const busy = loading || Boolean(checking);
  return <section className="space-y-5">
    <header className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Đối soát thanh toán</h1>
        <p className="mt-2 text-slate-600">Các đơn MoMo và PayOS đang chờ xác nhận thanh toán.</p>
      </div>
      <button className={button} disabled={busy} onClick={() => reload()}>
        <RefreshCw size={16} className={loading ? 'animate-spin' : ''}/> Tải lại
      </button>
    </header>
    {queue && <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="flex flex-wrap items-center gap-3">
        <ReceiptText size={20} className="text-orange-700"/>
        <strong>{queue.total} đơn chờ thanh toán</strong>
        <span className="rounded-md bg-slate-100 px-3 py-1 text-sm">{queue.automatic ? 'Tự động kiểm tra mỗi 5 phút' : 'Đã tắt kiểm tra tự động'}</span>
      </div>
      <p className="mt-3 text-sm leading-6 text-slate-600">Kiểm tra sẽ đồng bộ kết quả từ cổng thanh toán. Đơn chờ quá 24 giờ vẫn giữ hàng cho đến khi có kết quả xác thực. Nếu có chênh lệch, hãy đối chiếu mã đơn và số tiền trên cổng.</p>
    </div>}
    {message && <p role="status" className="break-words rounded-lg bg-sky-50 p-4 text-sky-900">{message}</p>}
    {error ? <p role="alert" className="rounded-lg bg-red-50 p-4 text-red-800">{error}</p>
      : loading ? <p role="status">Đang tải giao dịch…</p>
      : queue?.total === 0 ? <p className="rounded-xl bg-white p-8 text-center">Hiện không có đơn online chờ thanh toán.</p>
      : <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
        {queue?.items.map(row => <article key={row.orderCode} className="grid gap-4 p-5 lg:grid-cols-[2fr_1fr_1.5fr_auto] lg:items-center">
          <div className="min-w-0">
            <Link className="break-all font-semibold text-orange-800 hover:underline" to={'/admin/orders?q=' + encodeURIComponent(row.orderCode)}>{row.orderCode}</Link>
            <p className="mt-1 text-sm text-slate-500">Đặt lúc {formatDisplayDateTime(row.createdAt)}</p>
          </div>
          <div><strong>{currency.format(row.amount)}</strong>
            <p className="mt-1 text-sm text-slate-600">{row.method === 'MOMO' ? 'MoMo · Sandbox' : 'VietQR · PayOS'}</p>
          </div>
          <div>
            <span className={['REVIEW', 'OVERDUE'].includes(row.reason) ? 'font-semibold text-amber-800' : 'text-slate-700'}>{reasons[row.reason]}</span>
            <p className="mt-1 text-sm text-slate-500">{row.checkedAt ? 'Đã kiểm tra ' + formatDisplayDateTime(row.checkedAt) : 'Chưa đối soát'}</p>
          </div>
          <button className={button} disabled={busy || !row.canCheck} onClick={() => check(row.orderCode)}>
            {checking === row.orderCode ? 'Đang kiểm tra…' : 'Kiểm tra'}
          </button>
        </article>)}
      </div>}
    {queue?.total > 15 && <div className="flex items-center justify-end gap-3">
      <button className={button} disabled={busy || page === 1} onClick={() => reload(page - 1)}>Trước</button>
      <span>Trang {page} / {Math.ceil(queue.total / 15)}</span>
      <button className={button} disabled={busy || page * 15 >= queue.total} onClick={() => reload(page + 1)}>Sau</button>
    </div>}
  </section>;
}

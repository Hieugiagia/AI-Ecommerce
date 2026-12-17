import { useEffect, useState } from 'react';
import { tradeInService } from '../../services/tradeInService';
import { TRADE_IN_STATUSES } from '../../services/tradeInModel';
import { formatDisplayDateTime } from '../../services/dateDisplay';

export default function AdminTradeInPage() {
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [state, setState] = useState({ key: '', data: null, error: '' });
  const [selected, setSelected] = useState(null);
  const [status, setStatus] = useState('PENDING');
  const [note, setNote] = useState('');
  const [saveError, setSaveError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);

  const key = `${page}:${refresh}`;
  const loading = state.key !== key;
  const data = loading ? null : state.data;
  const error = loading ? '' : state.error;

  useEffect(() => {
    let active = true;
    tradeInService.getAdminRequests(page)
      .then((result) => {
        if (active) setState({ key, data: result, error: '' });
      })
      .catch((err) => {
        if (active) setState({ key, data: null, error: err.message || 'Không tải được yêu cầu.' });
      });
    return () => { active = false; };
  }, [page, key]);

  function open(row) {
    setSelected(row);
    setStatus(row.status);
    setNote(row.adminNote || '');
    setSaveError('');
  }

  async function save(event) {
    event.preventDefault();
    if (busy || !selected) return;
    setBusy(true);
    setSaveError('');
    setNotice('');
    try {
      const updated = await tradeInService.updateAdminRequest(selected.id, { status, adminNote: note });
      setSelected(null);
      setNotice(`Đã cập nhật yêu cầu #${updated.id} sang "${TRADE_IN_STATUSES[updated.status]}" và gửi thông báo cho khách.`);
      setRefresh((n) => n + 1);
    } catch (err) {
      setSaveError(err.message || 'Không lưu được yêu cầu.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-6">
      <header>
        <h1 className="text-2xl font-bold">Yêu cầu thu cũ</h1>
        <p className="mt-2 text-slate-600">Xem thông tin thiết bị và ghi nhận quá trình liên hệ khách hàng.</p>
      </header>
      {notice && <p role="status" className="rounded-xl bg-emerald-50 p-4 text-emerald-800">{notice}</p>}
      {error && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-rose-700">{error}</p>}
      {loading ? (
        <p role="status">Đang tải yêu cầu...</p>
      ) : !data ? (
        <button className="underline" onClick={() => setRefresh((n) => n + 1)}>Thử lại</button>
      ) : (
        <div className="space-y-4">
          {!data.requests.length && <p className="rounded-xl bg-white p-6">Chưa có yêu cầu thu cũ.</p>}
          {data.requests.map((row) => (
            <article key={row.id} className="rounded-2xl border bg-white p-5 space-y-2">
              <div className="flex flex-wrap justify-between gap-3">
                <strong>#{row.id} · {row.device}</strong>
                <span className="text-orange-700 font-semibold">{TRADE_IN_STATUSES[row.status] || row.status}</span>
              </div>
              <p>{row.name} · {row.phone}</p>
              <p className="whitespace-pre-wrap text-sm text-slate-600">{row.condition}</p>
              {row.adminNote && <p className="rounded-xl bg-slate-50 p-3 text-sm text-slate-700">Ghi chú đã lưu: {row.adminNote}</p>}
              <p className="text-sm text-slate-500">{formatDisplayDateTime(row.createdAt)}</p>
              <button onClick={() => open(row)} className="rounded-xl border px-4 py-2 font-semibold cursor-pointer">
                Xem và cập nhật
              </button>
            </article>
          ))}
          {data.totalPages > 1 && (
            <div className="flex gap-4">
              <button disabled={page <= 1} onClick={() => setPage((n) => n - 1)} className="underline disabled:opacity-40">Trước</button>
              <span>Trang {page}/{data.totalPages}</span>
              <button disabled={page >= data.totalPages} onClick={() => setPage((n) => n + 1)} className="underline disabled:opacity-40">Sau</button>
            </div>
          )}
        </div>
      )}
      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" role="dialog" aria-modal="true" aria-labelledby="trade-title">
          <form onSubmit={save} className="w-full max-w-lg space-y-4 rounded-2xl bg-white p-6">
            <h2 id="trade-title" className="text-xl font-bold">Yêu cầu #{selected.id}</h2>
            <p>{selected.device} · {selected.name} · {selected.phone}</p>
            <p className="whitespace-pre-wrap text-sm text-slate-600">{selected.condition}</p>
            <label className="block space-y-2">
              <span>Trạng thái</span>
              <select value={status} onChange={(e) => setStatus(e.target.value)} className="w-full rounded-xl border p-3">
                {Object.entries(TRADE_IN_STATUSES).map(([keyOption, label]) => (
                  <option key={keyOption} value={keyOption}>{label}</option>
                ))}
              </select>
            </label>
            <label className="block space-y-2">
              <span>Ghi chú xử lý (hiển thị cho khách hàng)</span>
              <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} rows={3} className="w-full rounded-xl border p-3" />
            </label>
            {saveError && <p role="alert" className="text-rose-700">{saveError}</p>}
            <div className="flex justify-end gap-3">
              <button type="button" disabled={busy} onClick={() => setSelected(null)} className="rounded-xl border px-4 py-2">Đóng</button>
              <button disabled={busy} className="rounded-xl bg-orange-700 px-4 py-2 font-semibold text-white disabled:opacity-50">
                {busy ? 'Đang lưu...' : 'Lưu thay đổi'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}

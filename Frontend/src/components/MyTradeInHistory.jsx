import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, Smartphone, MessageSquareText } from 'lucide-react';
import { tradeInService } from '../services/tradeInService';
import { TRADE_IN_STATUSES } from '../services/tradeInModel';
import { formatDisplayDateTime } from '../services/dateDisplay';

const STATUS_BADGE = {
  PENDING: 'bg-amber-50 text-amber-700 border-amber-200',
  CONTACTED: 'bg-indigo-50 text-indigo-700 border-indigo-200',
  COMPLETED: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  CANCELLED: 'bg-rose-50 text-rose-700 border-rose-200',
};

export default function MyTradeInHistory({ refreshTrigger = 0, showCreateLink = false }) {
  const [page, setPage] = useState(1);
  const [manualRefresh, setManualRefresh] = useState(0);
  const [state, setState] = useState({ key: '', data: null, error: '' });

  const requestKey = `${page}:${refreshTrigger}:${manualRefresh}`;
  const loading = state.key !== requestKey;
  const data = loading ? null : state.data;
  const error = loading ? '' : state.error;

  useEffect(() => {
    let active = true;
    tradeInService.getMyRequests(page)
      .then((result) => {
        if (active) setState({ key: requestKey, data: result, error: '' });
      })
      .catch((err) => {
        if (active) {
          setState({
            key: requestKey,
            data: null,
            error: err.message || 'Không tải được lịch sử thu cũ đổi mới.',
          });
        }
      });
    return () => { active = false; };
  }, [page, requestKey]);

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900">
            Lịch sử yêu cầu thu cũ của bạn
          </h2>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            Theo dõi trạng thái xử lý và phản hồi báo giá từ cửa hàng.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {showCreateLink && (
            <Link
              to="/thu-cu-doi-moi"
              className="rounded-xl bg-orange-700 hover:bg-orange-600 px-3.5 py-2 text-xs font-semibold text-white transition-colors"
            >
              Gửi yêu cầu mới
            </Link>
          )}
          <button
            type="button"
            disabled={loading}
            onClick={() => setManualRefresh((n) => n + 1)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Tải lại</span>
          </button>
        </div>
      </div>

      {loading ? (
        <p role="status" className="py-8 text-center text-sm text-slate-500">
          Đang tải lịch sử yêu cầu thu cũ...
        </p>
      ) : error ? (
        <div role="alert" className="rounded-2xl bg-rose-50 border border-rose-200 p-5 text-sm text-rose-700 flex flex-wrap items-center justify-between gap-3">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setManualRefresh((n) => n + 1)}
            className="underline font-semibold cursor-pointer"
          >
            Thử lại
          </button>
        </div>
      ) : !data.requests.length ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center space-y-2">
          <Smartphone className="w-8 h-8 mx-auto text-slate-400" />
          <p className="text-sm font-semibold text-slate-700">Bạn chưa gửi yêu cầu thu cũ nào.</p>
          {showCreateLink && (
            <p className="text-xs text-slate-500">
              <Link to="/thu-cu-doi-moi" className="text-orange-700 underline font-semibold">
                Gửi thông tin thiết bị cũ
              </Link>{' '}
              để cửa hàng liên hệ báo giá lên đời.
            </p>
          )}
        </div>
      ) : (
        <div className="space-y-3.5">
          {data.requests.map((row) => (
            <article
              key={row.id}
              className="rounded-2xl border border-slate-200/90 bg-white p-5 space-y-3 shadow-2xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-bold text-slate-900">
                    #{row.id} · {row.device}
                  </h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Gửi lúc {formatDisplayDateTime(row.createdAt)} · Liên hệ: {row.name} ({row.phone})
                  </p>
                </div>
                <span
                  className={`rounded-full border px-3 py-1 text-xs font-bold ${
                    STATUS_BADGE[row.status] || 'bg-slate-100 text-slate-700 border-slate-200'
                  }`}
                >
                  {TRADE_IN_STATUSES[row.status] || row.status}
                </span>
              </div>

              <div className="rounded-xl bg-slate-50 p-3.5 text-xs sm:text-sm text-slate-700 whitespace-pre-wrap">
                <span className="font-semibold text-slate-900 block mb-1">Tình trạng thiết bị đã mô tả:</span>
                {row.condition}
              </div>

              {row.adminNote && (
                <div className="rounded-xl border border-indigo-200/80 bg-indigo-50/50 p-3.5 text-xs sm:text-sm text-indigo-950 space-y-1">
                  <p className="font-bold text-indigo-800 flex items-center gap-1.5">
                    <MessageSquareText className="w-4 h-4 text-indigo-600" />
                    <span>Phản hồi từ Zentro Store</span>
                  </p>
                  <p className="whitespace-pre-wrap">{row.adminNote}</p>
                  {row.updatedAt && (
                    <p className="text-[11px] text-indigo-700/80">
                      Cập nhật: {formatDisplayDateTime(row.updatedAt)}
                    </p>
                  )}
                </div>
              )}
            </article>
          ))}

          {data.totalPages > 1 && (
            <nav aria-label="Phân trang lịch sử thu cũ" className="flex items-center justify-between text-xs sm:text-sm pt-2">
              <span className="text-slate-500">
                {data.total} yêu cầu · Trang {page}/{data.totalPages}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((n) => n - 1)}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Trước
                </button>
                <button
                  type="button"
                  disabled={page >= data.totalPages}
                  onClick={() => setPage((n) => n + 1)}
                  className="rounded-xl border border-slate-200 bg-white px-3.5 py-1.5 font-semibold disabled:opacity-40 cursor-pointer"
                >
                  Sau
                </button>
              </div>
            </nav>
          )}
        </div>
      )}
    </section>
  );
}

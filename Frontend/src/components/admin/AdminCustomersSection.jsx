import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert, UserCheck, UserX, RefreshCw } from 'lucide-react';
import { apiRequest } from '../../services/api';
import { formatDisplayDate } from '../../services/dateDisplay';

const STATUS_LABELS = {
  ACTIVE: { label: 'Đang hoạt động', tone: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  BLOCKED: { label: 'Đã khóa', tone: 'bg-rose-50 text-rose-700 border-rose-200' },
  PENDING_VERIFY: { label: 'Chờ xác thực', tone: 'bg-amber-50 text-amber-700 border-amber-200' },
};

export default function AdminCustomersSection({ onViewOrders }) {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [state, setState] = useState({ key: '', data: null, error: '' });
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');

  const key = JSON.stringify([q.trim(), status, page, refresh]);
  const loading = state.key !== key;
  const data = loading ? null : state.data;
  const error = loading ? '' : state.error;

  useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ page: String(page), limit: '20' });
      if (q.trim()) params.set('q', q.trim());
      if (status !== 'all') params.set('status', status);
      apiRequest(`/admin/users?${params}`)
        .then((result) => {
          if (!Array.isArray(result?.users) || !Number.isInteger(result.totalPages)) {
            throw new Error('Dữ liệu danh sách tài khoản không hợp lệ.');
          }
          if (active) setState({ key, data: result, error: '' });
        })
        .catch((err) => {
          if (active) setState({ key, data: null, error: err.message || 'Không tải được danh sách khách hàng.' });
        });
    }, 220);
    return () => { active = false; clearTimeout(timer); };
  }, [q, status, page, key]);

  async function toggleStatus(userRow) {
    if (busyId !== null) return;
    const nextStatus = userRow.status === 'BLOCKED' ? 'ACTIVE' : 'BLOCKED';
    const confirmText = nextStatus === 'BLOCKED'
      ? `Khóa tài khoản ${userRow.fullName} (${userRow.email})? Phiên đăng nhập hiện tại của họ sẽ bị thu hồi ngay.`
      : `Mở khóa lại tài khoản ${userRow.fullName} (${userRow.email})?`;
    if (!window.confirm(confirmText)) return;

    setBusyId(userRow.id);
    setActionError('');
    setNotice('');
    try {
      const updated = await apiRequest(`/admin/users/${userRow.id}/status`, {
        method: 'PATCH',
        body: { status: nextStatus },
      });
      setNotice(
        updated.status === 'BLOCKED'
          ? `Đã khóa tài khoản ${updated.email}.`
          : `Đã mở khóa tài khoản ${updated.email}.`
      );
      setRefresh((n) => n + 1);
    } catch (err) {
      setActionError(err.message || 'Không cập nhật được trạng thái tài khoản.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white p-6">
        <div>
          <h1 className="text-2xl font-bold">Quản lý khách hàng</h1>
          <p className="mt-1 text-sm text-slate-500">
            Tra cứu tài khoản thành viên, số lượng đơn hàng và khóa/mở khóa tài khoản khi cần.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => setRefresh((n) => n + 1)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Tải lại
          </button>
          <button
            type="button"
            onClick={onViewOrders}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold cursor-pointer"
          >
            Xem đơn hàng
          </button>
        </div>
      </header>

      {notice && <p role="status" className="rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800">{notice}</p>}
      {actionError && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">{actionError}</p>}

      <section className="rounded-3xl border border-slate-200 bg-white p-6 space-y-5">
        <div className="grid gap-3 sm:grid-cols-[1fr_14rem]">
          <input
            aria-label="Tìm khách hàng"
            maxLength={150}
            value={q}
            onChange={(e) => { setQ(e.target.value); setPage(1); }}
            placeholder="Tìm theo tên, email hoặc số điện thoại..."
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
          />
          <select
            aria-label="Lọc trạng thái tài khoản"
            value={status}
            onChange={(e) => { setStatus(e.target.value); setPage(1); }}
            className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="ACTIVE">Đang hoạt động</option>
            <option value="BLOCKED">Đã khóa</option>
          </select>
        </div>

        {loading ? (
          <p role="status" className="py-12 text-center text-sm text-slate-500">Đang tải danh sách tài khoản...</p>
        ) : error ? (
          <div role="alert" className="rounded-xl bg-rose-50 p-4 text-sm text-rose-700">
            <p>{error}</p>
            <button type="button" onClick={() => setRefresh((n) => n + 1)} className="mt-2 underline font-semibold">
              Thử lại
            </button>
          </div>
        ) : !data.users.length ? (
          <p className="py-12 text-center text-sm text-slate-500">Không tìm thấy tài khoản phù hợp.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b text-xs uppercase text-slate-400">
                  {['Tài khoản', 'Liên hệ', 'Vai trò', 'Đơn hàng', 'Trạng thái', 'Thao tác'].map((h) => (
                    <th key={h} className="px-2 py-3">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {data.users.map((row) => {
                  const badge = STATUS_LABELS[row.status] || { label: row.status, tone: 'bg-slate-100 text-slate-700 border-slate-200' };
                  const isAdminRow = row.role === 'ROLE_ADMIN';
                  return (
                    <tr key={row.id}>
                      <td className="px-2 py-4">
                        <p className="font-semibold text-slate-900">{row.fullName}</p>
                        <p className="text-xs text-slate-500">
                          #{row.id} · Tham gia {formatDisplayDate(row.createdAt)}
                        </p>
                      </td>
                      <td className="px-2 py-4">
                        <p className="break-all text-slate-800">{row.email}</p>
                        <p className="text-xs text-slate-500">{row.phone || 'Chưa cập nhật SĐT'}</p>
                      </td>
                      <td className="px-2 py-4">
                        <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${isAdminRow ? 'bg-indigo-50 text-indigo-700' : 'bg-slate-100 text-slate-700'}`}>
                          {isAdminRow ? <ShieldAlert size={12} /> : null}
                          {isAdminRow ? 'Quản trị viên' : 'Khách hàng'}
                        </span>
                      </td>
                      <td className="px-2 py-4">
                        {row.orderCount > 0 ? (
                          <Link
                            to={`/admin/orders?q=${encodeURIComponent(row.email)}`}
                            className="font-semibold text-indigo-600 hover:underline"
                          >
                            {row.orderCount} đơn
                          </Link>
                        ) : (
                          <span className="text-slate-400">0 đơn</span>
                        )}
                      </td>
                      <td className="px-2 py-4">
                        <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.tone}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="px-2 py-4">
                        {isAdminRow ? (
                          <span className="text-xs text-slate-400">Được bảo vệ</span>
                        ) : (
                          <button
                            type="button"
                            disabled={busyId === row.id}
                            onClick={() => toggleStatus(row)}
                            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold disabled:opacity-40 cursor-pointer ${
                              row.status === 'BLOCKED'
                                ? 'border-emerald-200 text-emerald-700 hover:bg-emerald-50'
                                : 'border-rose-200 text-rose-700 hover:bg-rose-50'
                            }`}
                          >
                            {row.status === 'BLOCKED' ? <UserCheck size={14} /> : <UserX size={14} />}
                            <span>{row.status === 'BLOCKED' ? 'Mở khóa' : 'Khóa tài khoản'}</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {!loading && !error && data && (
          <nav aria-label="Phân trang khách hàng" className="flex flex-wrap items-center justify-between gap-3 text-sm">
            <span>{data.total} tài khoản · Trang {page}/{Math.max(1, data.totalPages)}</span>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((n) => n - 1)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold disabled:opacity-40 cursor-pointer"
              >
                Trước
              </button>
              <button
                type="button"
                disabled={page >= data.totalPages}
                onClick={() => setPage((n) => n + 1)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-semibold disabled:opacity-40 cursor-pointer"
              >
                Sau
              </button>
            </div>
          </nav>
        )}
      </section>
    </div>
  );
}

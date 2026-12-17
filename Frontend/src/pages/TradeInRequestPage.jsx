import { useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { tradeInService } from '../services/tradeInService';
import MyTradeInHistory from '../components/MyTradeInHistory';

export default function TradeInRequestPage() {
  const { isAuthenticated, user } = useAuth();
  const location = useLocation();
  const [form, setForm] = useState({ device: '', condition: '', name: user?.fullName || '', phone: user?.phone || '' });
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [historyVersion, setHistoryVersion] = useState(0);
  const lock = useRef(false);

  const change = (e) => setForm((previous) => ({ ...previous, [e.target.name]: e.target.value }));

  async function submit(e) {
    e.preventDefault();
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const response = await tradeInService.create(form);
      setMessage(`Đã gửi yêu cầu #${response.id}. Cửa hàng sẽ liên hệ để báo giá.`);
      setForm((previous) => ({ ...previous, device: '', condition: '' }));
      setHistoryVersion((v) => v + 1);
    } catch (err) {
      setError(err.message || 'Chưa gửi được yêu cầu. Vui lòng thử lại.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-12 space-y-10">
      <div className="space-y-6">
        <div>
          <p className="text-sm font-semibold text-orange-700">ZENTRO STORE</p>
          <h1 className="mt-2 text-3xl font-bold">Thu cũ đổi mới</h1>
          <p className="mt-3 text-slate-600">
            Cho chúng mình biết tình trạng thiết bị. Cửa hàng sẽ liên hệ để kiểm tra và báo giá phù hợp.
          </p>
        </div>

        {!isAuthenticated ? (
          <p className="rounded-2xl border bg-white p-6">
            <Link to="/login" state={{ from: { pathname: location.pathname } }} className="text-orange-700 underline">
              Đăng nhập
            </Link>{' '}
            để gửi yêu cầu thu cũ và theo dõi trạng thái xử lý.
          </p>
        ) : (
          <form onSubmit={submit} className="space-y-5 rounded-2xl border bg-white p-6">
            {[
              ['device', 'Thiết bị và phiên bản', 'Ví dụ: iPhone 13 128GB', 150],
              ['name', 'Họ tên liên hệ', 'Nhập họ tên', 100],
              ['phone', 'Số điện thoại', 'Ví dụ: 0912345678', 16],
            ].map(([name, label, placeholder, maxLength]) => (
              <label key={name} className="block space-y-2">
                <span className="font-semibold">{label}</span>
                <input
                  required
                  name={name}
                  maxLength={maxLength}
                  value={form[name]}
                  onChange={change}
                  placeholder={placeholder}
                  className="w-full rounded-xl border p-3"
                />
              </label>
            ))}
            <label className="block space-y-2">
              <span className="font-semibold">Tình trạng thiết bị</span>
              <textarea
                required
                name="condition"
                maxLength={1000}
                value={form.condition}
                onChange={change}
                rows={4}
                placeholder="Mô tả màn hình, pin và các lỗi nếu có"
                className="w-full rounded-xl border p-3"
              />
            </label>
            {error && <p role="alert" className="text-rose-700">{error}</p>}
            {message && <p role="status" className="text-emerald-700">{message}</p>}
            <button disabled={busy} className="rounded-xl bg-orange-700 px-6 py-3 font-semibold text-white disabled:opacity-50 cursor-pointer">
              {busy ? 'Đang gửi...' : 'Gửi yêu cầu báo giá'}
            </button>
          </form>
        )}
      </div>

      {isAuthenticated && (
        <div className="pt-6 border-t border-slate-200">
          <MyTradeInHistory key={user?.id || user?.email} refreshTrigger={historyVersion} />
        </div>
      )}
    </main>
  );
}

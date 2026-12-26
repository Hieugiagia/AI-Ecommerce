import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { paymentService } from '../services/paymentService';
import { PAYMENT_STATUSES } from '../services/orderModel';

export default function PayosPaymentPage() {
  const { user, isAuthenticated } = useAuth();
  const [params] = useSearchParams();
  // Chỉ đọc mã đơn hàng từ URL; không tin các tham số kết quả trên query string.
  const code = params.get('orderCode') || '';
  const returnedFromGateway = params.has('status') || params.has('cancel') || params.has('cancelled') || params.has('id');
  const autoStart = params.get('autoStart') === '1' && !returnedFromGateway;
  return (
    <PayosSession
      key={(user?.id || 'guest') + ':' + code}
      code={code}
      authorized={isAuthenticated}
      returnedFromGateway={returnedFromGateway}
      autoStart={autoStart}
    />
  );
}

function PayosSession({ code, authorized, returnedFromGateway, autoStart }) {
  const valid = /^ORD-[A-Z0-9]{1,60}$/.test(code);
  const [snapshot, setSnapshot] = useState({ resolved: !(authorized && valid), payment: null, error: '' });
  const [busy, setBusy] = useState(false);
  const alive = useRef(false);
  const sending = useRef(false);
  const autoStarted = useRef(false);
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    alive.current = true;
    if (authorized && valid) {
      paymentService.payosStatus(code).then(async (data) => {
        if (!alive.current) return;
        if (returnedFromGateway && data.status === 'PENDING' && data.checkoutUrl) {
          try {
            const refreshed = await paymentService.payosRefresh(code);
            if (alive.current) setSnapshot({ resolved: true, payment: refreshed, error: '' });
            return;
          } catch (refreshErr) {
            if (alive.current) {
              setSnapshot({
                resolved: true,
                payment: data,
                error: refreshErr.message || 'Chưa kiểm tra được kết quả từ PayOS.',
              });
            }
            return;
          }
        }
        if (autoStart && !autoStarted.current && data.status === 'PENDING') {
          autoStarted.current = true;
          try {
            const started = await paymentService.payosStart(code);
            if (!alive.current) return;
            setSnapshot({ resolved: true, payment: started, error: '' });
            if (started.status === 'PENDING' && started.checkoutUrl) {
              window.location.assign(started.checkoutUrl);
            }
            return;
          } catch (startErr) {
            if (alive.current) {
              setSnapshot({
                resolved: true,
                payment: data,
                error: startErr.message || 'Chưa tạo được link thanh toán PayOS.',
              });
            }
            return;
          }
        }
        setSnapshot({ resolved: true, payment: data, error: '' });
      }).catch((err) => {
        if (alive.current) setSnapshot({ resolved: true, payment: null, error: err.message });
      });
    }
    return () => { alive.current = false; };
  }, [authorized, code, valid, returnedFromGateway, autoStart]);

  const loading = authorized && valid && !snapshot.resolved;
  const payment = snapshot.payment;
  const error = snapshot.error;

  async function runAction(kind) {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setSnapshot((previous) => ({ ...previous, error: '' }));
    try {
      const data = kind === 'cancel'
        ? await paymentService.payosCancel(code)
        : kind === 'start'
          ? await paymentService.payosStart(code)
          : await paymentService.payosRefresh(code);
      if (!alive.current) return;
      setSnapshot({ resolved: true, payment: data, error: '' });
      if (kind === 'start' && data.status === 'PENDING' && data.checkoutUrl) {
        window.location.assign(data.checkoutUrl);
      }
    } catch (err) {
      if (alive.current) {
        setSnapshot((previous) => ({
          ...previous,
          resolved: true,
          error: err.message || 'Chưa xử lý được yêu cầu thanh toán PayOS.',
        }));
      }
    } finally {
      sending.current = false;
      if (alive.current) setBusy(false);
    }
  }

  const statusTone = payment?.status === 'SUCCESS'
    ? 'font-semibold text-emerald-700'
    : payment?.status === 'FAILED' || payment?.status === 'CANCELLED'
      ? 'font-semibold text-rose-700'
      : 'font-semibold text-amber-700';

  return (
    <section className="mx-auto max-w-xl px-4 py-12">
      <div className="space-y-5 rounded-3xl border border-slate-200 bg-white p-6 sm:p-8">
        <span className="inline-block rounded-lg bg-emerald-50 px-3 py-1 text-sm font-medium text-emerald-700">
          VietQR · PayOS
        </span>
        <h1 className="text-2xl font-bold">Thanh toán chuyển khoản VietQR</h1>

        {!authorized ? (
          <>
            <p>Đăng nhập bằng tài khoản đã đặt đơn để kiểm tra thanh toán.</p>
            <button
              type="button"
              className="rounded-xl bg-indigo-600 px-5 py-3 text-white cursor-pointer"
              onClick={() => navigate('/login', { state: { from: { pathname: location.pathname, search: location.search } } })}
            >
              Đăng nhập
            </button>
          </>
        ) : !valid ? (
          <p role="alert">Thiếu hoặc sai mã đơn hàng. Mở lại đơn từ lịch sử mua hàng.</p>
        ) : (
          <>
            <p className="break-all text-sm">
              Mã đơn: <strong>{code}</strong>
            </p>
            {loading && <p role="status" className="text-sm text-slate-600">Đang kiểm tra trạng thái thanh toán...</p>}
            {payment && (
              <>
                <p className="text-2xl font-bold">
                  {new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(payment.amount)}
                </p>
                <p role="status" className={statusTone}>{PAYMENT_STATUSES[payment.status]}</p>
                <p className="text-sm leading-6 text-slate-600">
                  {payment.status === 'SUCCESS'
                    ? 'Hệ thống đã xác nhận nhận tiền thành công qua VietQR (PayOS). Bạn không cần thanh toán COD khi nhận hàng.'
                    : payment.status === 'PENDING'
                      ? 'Bấm nút bên dưới để mở mã QR thanh toán trên PayOS. Nếu bạn vừa chuyển khoản xong, bấm "Kiểm tra kết quả" để đồng bộ trạng thái ngay.'
                      : 'Giao dịch đã kết thúc. Tồn kho và mã giảm giá (nếu có) đã được hoàn lại.'}
                </p>
              </>
            )}
            {error && <p role="alert" className="text-sm text-rose-700">{error}</p>}
            <div className="flex flex-wrap gap-3">
              {payment?.status === 'PENDING' && (
                <button
                  type="button"
                  disabled={busy || loading}
                  onClick={() => runAction('start')}
                  className="rounded-xl bg-emerald-600 hover:bg-emerald-700 px-5 py-3 font-semibold text-white disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Đang mở...' : 'Mở mã QR thanh toán PayOS'}
                </button>
              )}
              {(!payment || payment.status === 'PENDING') && (
                <button
                  type="button"
                  disabled={busy || loading}
                  onClick={() => runAction('refresh')}
                  className="rounded-xl border border-slate-200 px-5 py-3 disabled:opacity-50 cursor-pointer"
                >
                  {busy ? 'Đang kiểm tra...' : 'Kiểm tra kết quả'}
                </button>
              )}
              {payment?.status === 'PENDING' && payment.canCancel === true && (
                <button
                  type="button"
                  disabled={busy || loading}
                  onClick={() => {
                    if (window.confirm('Hủy đơn hàng và hủy mã QR thanh toán PayOS này?')) {
                      void runAction('cancel');
                    }
                  }}
                  className="rounded-xl border border-slate-200 px-5 py-3 text-rose-700 disabled:opacity-50 cursor-pointer"
                >
                  Hủy đơn chưa thanh toán
                </button>
              )}
            </div>
          </>
        )}

        <div className="flex flex-wrap gap-4 pt-1 text-sm">
          <Link className="underline text-indigo-600" to={'/orders' + (valid ? '?orderCode=' + encodeURIComponent(code) : '')}>
            Xem đơn hàng
          </Link>
          {payment && payment.status !== 'PENDING' && (
            <Link className="underline text-slate-600" to="/products">
              Tiếp tục mua sắm
            </Link>
          )}
        </div>
      </div>
    </section>
  );
}

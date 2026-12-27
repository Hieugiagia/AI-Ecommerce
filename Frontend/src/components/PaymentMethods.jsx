import { useEffect, useState } from 'react';
import { paymentService } from '../services/paymentService';
import {
  MOMO_DEFAULT_MAX_AMOUNT,
  MOMO_MIN_AMOUNT,
  PAYOS_DEFAULT_MIN_AMOUNT,
  PAYOS_DEFAULT_MAX_AMOUNT,
  momoAmountAllowed,
  payosAmountAllowed,
} from '../services/paymentModel';

const formatVND = (value) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value);

export default function PaymentMethods({ value, onChange, amount = null }) {
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState({
    version: -1,
    momoEnabled: false,
    payosEnabled: false,
    maxAmount: MOMO_DEFAULT_MAX_AMOUNT,
    payosMinAmount: PAYOS_DEFAULT_MIN_AMOUNT,
    payosMaxAmount: PAYOS_DEFAULT_MAX_AMOUNT,
    error: '',
  });

  useEffect(() => {
    let active = true;
    paymentService.methods().then(data => {
      if (active) {
        setResult({
          version: retry,
          momoEnabled: data.momoEnabled,
          payosEnabled: data.payosEnabled,
          maxAmount: data.maxAmount,
          payosMinAmount: data.payosMinAmount,
          payosMaxAmount: data.payosMaxAmount,
          error: '',
        });
      }
    }).catch(() => {
      if (active) {
        setResult({
          version: retry,
          momoEnabled: false,
          payosEnabled: false,
          maxAmount: MOMO_DEFAULT_MAX_AMOUNT,
          payosMinAmount: PAYOS_DEFAULT_MIN_AMOUNT,
          payosMaxAmount: PAYOS_DEFAULT_MAX_AMOUNT,
          error: 'Chưa kiểm tra được cổng thanh toán trực tuyến. Bạn vẫn có thể đặt hàng bằng COD.',
        });
      }
    });
    return () => { active = false; };
  }, [retry]);

  const loading = result.version !== retry;
  const momoAmountValid = amount == null || momoAmountAllowed(amount, result.maxAmount);
  const momoAvailable = !loading && result.momoEnabled && momoAmountValid;
  const payosAmountValid = amount == null || payosAmountAllowed(amount, result.payosMinAmount, result.payosMaxAmount);
  const payosAvailable = !loading && result.payosEnabled && payosAmountValid;

  useEffect(() => {
    if (!loading && value === 'MOMO' && !momoAvailable) onChange('COD');
    if (!loading && value === 'PAYOS' && !payosAvailable) onChange('COD');
  }, [loading, momoAvailable, payosAvailable, value, onChange]);

  const payosHint = loading
    ? 'Đang kiểm tra...'
    : !result.payosEnabled
      ? 'Chưa sẵn sàng thanh toán (chờ cấu hình PayOS trên Backend).'
      : !payosAmountValid
        ? `PayOS hỗ trợ từ ${formatVND(result.payosMinAmount)} đến ${formatVND(result.payosMaxAmount)}. Vui lòng chọn COD.`
        : 'Chuyển tiền thật qua ứng dụng ngân hàng. Mã mới có hiệu lực 30 phút. Nếu chưa thấy kết quả, hãy kiểm tra lại đơn trước khi chuyển thêm.';

  const momoHint = loading
    ? 'Đang kiểm tra...'
    : !result.momoEnabled
      ? 'Chưa sẵn sàng thanh toán (chờ cấu hình MoMo Sandbox).'
      : !momoAmountValid
        ? `MoMo Sandbox chỉ hỗ trợ từ ${formatVND(MOMO_MIN_AMOUNT)} đến ${formatVND(result.maxAmount)}. Vui lòng chọn COD.`
        : 'Thử thanh toán qua môi trường kiểm thử của MoMo.';

  return <div className="space-y-3">
    <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 p-4">
      <input className="mt-1 accent-orange-600" type="radio" name="paymentMethod" value="COD" checked={value === 'COD'} onChange={() => onChange('COD')} />
      <span><strong className="block">Thanh toán khi nhận hàng (COD)</strong><span className="mt-1 block text-sm text-slate-500">Thanh toán cho người giao hàng khi nhận sản phẩm.</span></span>
    </label>
    <label className={'flex items-start gap-3 rounded-2xl border border-slate-200 p-4 ' + (payosAvailable ? 'cursor-pointer' : 'opacity-60')}>
      <input className="mt-1 accent-orange-600" type="radio" name="paymentMethod" value="PAYOS" disabled={!payosAvailable} checked={value === 'PAYOS'} onChange={() => onChange('PAYOS')} />
      <span><strong className="block">Chuyển khoản VietQR <span className="ml-2 rounded bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700">PayOS</span></strong><span className="mt-1 block text-sm text-slate-500">{payosHint}</span></span>
    </label>
    {!loading && result.momoEnabled && (
      <label className={'flex items-start gap-3 rounded-2xl border border-slate-200 p-4 ' + (momoAvailable ? 'cursor-pointer' : 'opacity-60')}>
        <input className="mt-1 accent-orange-600" type="radio" name="paymentMethod" value="MOMO" disabled={!momoAvailable} checked={value === 'MOMO'} onChange={() => onChange('MOMO')} />
        <span><strong className="block">Ví MoMo <span className="ml-2 rounded bg-orange-50 px-2 py-1 text-xs font-medium text-orange-700">Sandbox</span></strong><span className="mt-1 block text-sm text-slate-500">{momoHint}</span></span>
      </label>
    )}
    {!loading && result.error && <p role="status" className="text-sm text-slate-500">{result.error} <button type="button" className="underline" onClick={() => setRetry(n => n + 1)}>Thử lại</button></p>}
  </div>;
}

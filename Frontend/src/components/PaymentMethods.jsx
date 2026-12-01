import { useEffect, useState } from 'react';
import { paymentService } from '../services/paymentService';
import { MOMO_DEFAULT_MAX_AMOUNT, MOMO_MIN_AMOUNT, momoAmountAllowed } from '../services/paymentModel';

const formatVND = (value) => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value);

export default function PaymentMethods({ value, onChange, amount = null }) {
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState({ version: -1, enabled: false, maxAmount: MOMO_DEFAULT_MAX_AMOUNT, error: '' });

  useEffect(() => {
    let active = true;
    paymentService.methods().then(data => {
      if (active) setResult({ version: retry, enabled: data.momoEnabled, maxAmount: data.maxAmount, error: '' });
    }).catch(() => {
      if (active) {
        setResult({
          version: retry,
          enabled: false,
          maxAmount: MOMO_DEFAULT_MAX_AMOUNT,
          error: 'Chưa kiểm tra được MoMo. Bạn vẫn có thể đặt hàng bằng COD.',
        });
      }
    });
    return () => { active = false; };
  }, [retry]);

  const loading = result.version !== retry;
  const amountValid = amount == null || momoAmountAllowed(amount, result.maxAmount);
  const momoAvailable = !loading && result.enabled && amountValid;

  useEffect(() => {
    if (!loading && !momoAvailable && value === 'MOMO') onChange('COD');
  }, [loading, momoAvailable, value, onChange]);

  const momoHint = loading
    ? 'Đang kiểm tra...'
    : !result.enabled
      ? 'Chưa sẵn sàng thanh toán (chờ cấu hình MoMo Sandbox).'
      : !amountValid
        ? `MoMo Sandbox chỉ hỗ trợ từ ${formatVND(MOMO_MIN_AMOUNT)} đến ${formatVND(result.maxAmount)}. Vui lòng chọn COD.`
        : 'Thử thanh toán qua môi trường kiểm thử của MoMo.';

  return <div className="space-y-3">
    <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-slate-200 p-4">
      <input className="mt-1 accent-orange-600" type="radio" name="paymentMethod" value="COD" checked={value === 'COD'} onChange={() => onChange('COD')} />
      <span><strong className="block">Thanh toán khi nhận hàng (COD)</strong><span className="mt-1 block text-sm text-slate-500">Thanh toán cho người giao hàng khi nhận sản phẩm.</span></span>
    </label>
    <label className={'flex items-start gap-3 rounded-2xl border border-slate-200 p-4 ' + (momoAvailable ? 'cursor-pointer' : 'opacity-60')}>
      <input className="mt-1 accent-orange-600" type="radio" name="paymentMethod" value="MOMO" disabled={!momoAvailable} checked={value === 'MOMO'} onChange={() => onChange('MOMO')} />
      <span><strong className="block">Ví MoMo <span className="ml-2 rounded bg-orange-50 px-2 py-1 text-xs font-medium text-orange-700">Sandbox</span></strong><span className="mt-1 block text-sm text-slate-500">{momoHint}</span></span>
    </label>
    {!loading && result.error && <p role="status" className="text-sm text-slate-500">{result.error} <button type="button" className="underline" onClick={() => setRetry(n => n + 1)}>Thử lại</button></p>}
  </div>;
}

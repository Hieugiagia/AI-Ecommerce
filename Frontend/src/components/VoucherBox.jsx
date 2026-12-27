import { useEffect, useState } from 'react';
import { Tag, Check, X } from 'lucide-react';
import { useCart } from '../context/CartContext';
import { voucherService } from '../services/voucherService';

const formatVND = (value) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value);

export default function VoucherBox({ disabled = false }) {
  const {
    subtotal,
    appliedVoucher,
    selectedVoucher,
    discountAmount,
    voucherBusy,
    voucherError,
    applyVoucher,
    removeVoucher,
  } = useCart();

  const [codeInput, setCodeInput] = useState(appliedVoucher?.code || '');
  const [available, setAvailable] = useState([]);

  useEffect(() => {
    let active = true;
    voucherService.getActiveVouchers()
      .then((list) => { if (active) setAvailable(list); })
      .catch(() => { /* Optional suggestion list; manual input still works */ });
    return () => { active = false; };
  }, []);

  async function handleApply(targetCode) {
    const raw = targetCode ?? codeInput;
    if (!raw.trim() || voucherBusy || disabled) return;
    const result = await applyVoucher(raw);
    if (result.success) {
      setCodeInput(result.voucher.code);
    }
  }

  function handleRemove() {
    if (voucherBusy || disabled) return;
    removeVoucher();
    setCodeInput('');
  }

  return (
    <div className="space-y-3 pt-4 border-t border-slate-100">
      <div className="flex items-center justify-between gap-2">
        <label htmlFor="voucher-code-input" className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
          <Tag className="w-3.5 h-3.5 text-indigo-600" />
          <span>Mã giảm giá</span>
        </label>
        {appliedVoucher && (
          <span className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full inline-flex items-center gap-1">
            <Check className="w-3 h-3" />
            Đã áp dụng
          </span>
        )}
      </div>

      {selectedVoucher ? (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 px-3.5 py-2.5 text-xs">
          <div className="min-w-0">
            <p className="font-mono font-bold text-emerald-900 truncate">{selectedVoucher.code}</p>
            {appliedVoucher && <p className="text-emerald-700">Giảm {formatVND(discountAmount)} cho đơn hàng này</p>}
          </div>
          <button
            type="button"
            disabled={voucherBusy || disabled}
            onClick={handleRemove}
            className="shrink-0 inline-flex items-center gap-1 rounded-xl border border-emerald-300 bg-white px-2.5 py-1.5 font-semibold text-emerald-800 hover:bg-emerald-100 disabled:opacity-50 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Gỡ mã</span>
          </button>
        </div>
      ) : (
        <div className="flex gap-2">
          <input
            id="voucher-code-input"
            type="text"
            maxLength={40}
            disabled={voucherBusy || disabled}
            value={codeInput}
            onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleApply();
              }
            }}
            placeholder="Nhập mã giảm giá..."
            className="flex-1 min-w-0 bg-slate-50 border border-slate-200 text-slate-800 text-xs sm:text-sm font-mono uppercase px-3.5 py-2 rounded-xl outline-none focus:border-indigo-500 focus:bg-white focus:ring-2 focus:ring-indigo-500/10"
          />
          <button
            type="button"
            disabled={voucherBusy || disabled || !codeInput.trim()}
            onClick={() => handleApply()}
            className="shrink-0 px-4 py-2 rounded-xl bg-slate-900 hover:bg-indigo-600 text-white text-xs font-semibold transition-colors disabled:opacity-40 cursor-pointer"
          >
            {voucherBusy ? 'Đang kiểm tra...' : 'Áp dụng'}
          </button>
        </div>
      )}

      {voucherError && (
        <p role="alert" className="text-xs text-rose-700">
          {voucherError}
        </p>
      )}

      {!selectedVoucher && available.length > 0 && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-medium text-slate-500">Mã đang khả dụng:</p>
          <div className="flex flex-wrap gap-1.5">
            {available.slice(0, 4).map((v) => {
              const eligible = subtotal >= v.minimumOrder;
              return (
                <button
                  key={v.id}
                  type="button"
                  disabled={!eligible || voucherBusy || disabled}
                  onClick={() => handleApply(v.code)}
                  title={
                    eligible
                      ? `Giảm ${formatVND(v.discountAmount)} · Đơn từ ${formatVND(v.minimumOrder)}`
                      : `Cần đơn tối thiểu ${formatVND(v.minimumOrder)}`
                  }
                  className={`text-[11px] px-2.5 py-1 rounded-lg border font-medium transition-colors ${
                    eligible
                      ? 'border-indigo-200 bg-indigo-50/70 text-indigo-800 hover:bg-indigo-100 cursor-pointer'
                      : 'border-slate-200 bg-slate-50 text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <span className="font-mono font-bold">{v.code}</span>
                  {' · -'}
                  {formatVND(v.discountAmount)}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

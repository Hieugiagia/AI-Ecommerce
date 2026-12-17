import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Flame,
  Tag,
  Copy,
  Check,
  Clock,
  Sparkles,
  Truck,
  Gift,
  RefreshCw,
} from 'lucide-react';
import ProductCard from '../components/ProductCard';
import { voucherService } from '../services/voucherService';
import { productService } from '../services/productService';
import { formatDisplayDateTime } from '../services/dateDisplay';

const formatVND = (value) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value);

const PRODUCT_TABS = [
  { id: 'all', label: 'Tất cả sản phẩm', params: { limit: 12, sort: 'newest' } },
  { id: 'under5m', label: 'Dưới 5 triệu', params: { limit: 12, maxPrice: 5000000, sort: 'price-asc' } },
  { id: 'phones', label: 'Điện thoại', params: { limit: 12, category: 'dien-thoai', sort: 'newest' } },
  { id: 'laptop', label: 'Laptop', params: { limit: 12, category: 'laptop', sort: 'newest' } },
  { id: 'audio', label: 'Âm thanh', params: { limit: 12, category: 'am-thanh', sort: 'newest' } },
];

export default function PromotionsPage({ onOpenAiChat }) {
  const [voucherRetry, setVoucherRetry] = useState(0);
  const [vouchersState, setVouchersState] = useState({ version: -1, items: [], error: '' });
  const [copiedCode, setCopiedCode] = useState(null);

  const [activeTab, setActiveTab] = useState('all');
  const [productRetry, setProductRetry] = useState(0);
  const [productsState, setProductsState] = useState({ key: '', items: [], total: 0, error: '' });

  const productKey = `${activeTab}:${productRetry}`;
  const vouchersLoading = vouchersState.version !== voucherRetry;
  const productsLoading = productsState.key !== productKey;

  useEffect(() => {
    let active = true;
    voucherService.getActiveVouchers()
      .then((items) => {
        if (active) setVouchersState({ version: voucherRetry, items, error: '' });
      })
      .catch((err) => {
        if (active) setVouchersState({ version: voucherRetry, items: [], error: err.message || 'Không tải được mã giảm giá.' });
      });
    return () => { active = false; };
  }, [voucherRetry]);

  useEffect(() => {
    let active = true;
    const current = PRODUCT_TABS.find((t) => t.id === activeTab) || PRODUCT_TABS[0];
    productService.getProducts(current.params)
      .then((res) => {
        if (active) setProductsState({ key: productKey, items: res.products || [], total: res.total || 0, error: '' });
      })
      .catch((err) => {
        if (active) setProductsState({ key: productKey, items: [], total: 0, error: err.message || 'Không tải được sản phẩm.' });
      });
    return () => { active = false; };
  }, [activeTab, productKey]);

  const handleCopy = (code) => {
    navigator.clipboard?.writeText(code).catch(() => {});
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2500);
  };

  return (
    <div className="space-y-12 sm:space-y-16 pb-20 antialiased text-slate-800">
      {/* 1. HERO BANNER */}
      <section className="relative overflow-hidden bg-gradient-to-b from-rose-950 via-slate-900 to-indigo-950 text-white pt-12 pb-16 sm:py-20">
        <div className="absolute top-0 right-1/4 w-96 h-96 bg-rose-500/15 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 left-1/4 w-80 h-80 bg-indigo-500/15 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 relative z-10">
          <div className="max-w-3xl space-y-4 text-center sm:text-left">
            <span className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-black uppercase tracking-wider bg-rose-500/20 text-rose-300 border border-rose-500/30 backdrop-blur-md">
              <Flame className="w-3.5 h-3.5 text-rose-400 animate-pulse" />
              ZENTRO STORE • KHO MÃ GIẢM GIÁ
            </span>

            <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight">
              Khuyến Mãi &amp;{' '}
              <span className="text-transparent bg-clip-text bg-gradient-to-r from-rose-400 via-pink-400 to-amber-300">
                Voucher Đang Áp Dụng
              </span>
            </h1>

            <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
              Sao chép mã giảm giá đang hoạt động từ cửa hàng và nhập trực tiếp tại Giỏ hàng hoặc trang Thanh toán để được giảm trừ ngay trên đơn hàng.
            </p>

            <div className="pt-4 flex flex-wrap items-center justify-center sm:justify-start gap-4 sm:gap-6 text-xs text-slate-300 font-medium">
              <span className="flex items-center gap-1.5 bg-white/10 px-3 py-1.5 rounded-xl backdrop-blur-sm border border-white/10">
                <Gift className="w-4 h-4 text-pink-400" />
                Áp dụng trực tiếp khi thanh toán
              </span>
              <span className="flex items-center gap-1.5 bg-white/10 px-3 py-1.5 rounded-xl backdrop-blur-sm border border-white/10">
                <Truck className="w-4 h-4 text-emerald-400" />
                Miễn phí vận chuyển đơn từ 500.000đ
              </span>
              {onOpenAiChat && (
                <button
                  type="button"
                  onClick={onOpenAiChat}
                  className="flex items-center gap-1.5 bg-white/15 hover:bg-white/25 px-3.5 py-1.5 rounded-xl backdrop-blur-sm border border-white/20 text-white cursor-pointer transition-colors"
                >
                  <Sparkles className="w-4 h-4 text-amber-300" />
                  Nhờ AI gợi ý sản phẩm phù hợp
                </button>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 2. KHO MÃ GIẢM GIÁ THẬT TỪ BACKEND */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 -mt-8 sm:-mt-12 relative z-20">
        <div className="bg-white rounded-3xl border border-slate-200/90 shadow-xl p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between pb-4 border-b border-slate-100 gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Tag className="w-5 h-5 text-rose-600" />
                <h2 className="text-lg sm:text-xl font-black text-slate-900">
                  Kho Voucher Đang Mở (Nhấp Để Sao Chép Mã)
                </h2>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                Tất cả mã dưới đây đang có hiệu lực và còn lượt sử dụng trên hệ thống.
              </p>
            </div>

            {copiedCode && (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-100 text-emerald-700 text-xs font-bold"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Đã sao chép mã &quot;{copiedCode}&quot;!</span>
              </motion.div>
            )}
          </div>

          {vouchersLoading ? (
            <p role="status" className="py-8 text-center text-sm text-slate-500">
              Đang tải danh sách mã giảm giá...
            </p>
          ) : vouchersState.error ? (
            <div role="alert" className="rounded-2xl bg-rose-50 p-5 text-sm text-rose-700 flex flex-wrap items-center justify-between gap-3">
              <span>{vouchersState.error}</span>
              <button
                type="button"
                onClick={() => setVoucherRetry((n) => n + 1)}
                className="inline-flex items-center gap-1.5 font-semibold underline cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Thử lại
              </button>
            </div>
          ) : vouchersState.items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 bg-slate-50/70 p-8 text-center space-y-2">
              <p className="text-sm font-semibold text-slate-700">Hiện chưa có mã giảm giá nào đang áp dụng.</p>
              <p className="text-xs text-slate-500">
                Bạn vẫn được miễn phí vận chuyển cho đơn hàng từ 500.000đ. Hãy quay lại sau để săn ưu đãi mới nhé!
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {vouchersState.items.map((v) => {
                const isCopied = copiedCode === v.code;
                return (
                  <div
                    key={v.id}
                    className="rounded-2xl border border-slate-200/80 bg-slate-50/50 hover:bg-white hover:border-rose-300 hover:shadow-md transition-all p-4 space-y-3 relative overflow-hidden flex flex-col justify-between"
                  >
                    <div className="space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-md bg-rose-100 text-rose-700">
                          Còn {v.remainingUses}/{v.usageLimit} lượt
                        </span>
                        <span className="text-[11px] text-slate-500 font-medium inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          HSD: {formatDisplayDateTime(v.endsAt)}
                        </span>
                      </div>
                      <h3 className="text-base font-black text-slate-900">
                        Giảm {formatVND(v.discountAmount)}
                      </h3>
                      <p className="text-xs text-slate-500 leading-relaxed">
                        {v.minimumOrder > 0
                          ? `Áp dụng cho đơn hàng từ ${formatVND(v.minimumOrder)}.`
                          : 'Áp dụng cho mọi đơn hàng.'}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-slate-200/60 flex items-center justify-between gap-2">
                      <div className="font-mono text-xs font-extrabold text-indigo-700 bg-indigo-50 px-2.5 py-1 rounded-xl border border-indigo-200">
                        {v.code}
                      </div>

                      <button
                        type="button"
                        onClick={() => handleCopy(v.code)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                          isCopied
                            ? 'bg-emerald-600 text-white shadow-xs'
                            : 'bg-slate-900 hover:bg-rose-600 text-white shadow-2xs'
                        }`}
                      >
                        {isCopied ? (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            <span>Đã chép</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5" />
                            <span>Sao chép</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </section>

      {/* 3. LƯỚI SẢN PHẨM ĐANG BÁN ĐỂ ÁP DỤNG VOUCHER */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
          <div>
            <h2 className="text-xl sm:text-2xl font-black text-slate-900">
              Sản Phẩm Gợi Ý Để Áp Mã
            </h2>
            <p className="text-xs text-slate-500">
              Hiển thị <strong className="text-slate-900">{productsState.items.length}</strong>
              {productsState.total > productsState.items.length ? ` / ${productsState.total}` : ''} sản phẩm đang mở bán
            </p>
          </div>

          <div className="flex items-center gap-1.5 overflow-x-auto whitespace-nowrap pb-1">
            {PRODUCT_TABS.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all cursor-pointer ${
                  activeTab === tab.id
                    ? 'bg-rose-600 text-white shadow-xs'
                    : 'bg-slate-100 hover:bg-slate-200/80 text-slate-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {productsLoading ? (
          <p role="status" className="py-12 text-center text-sm text-slate-500">
            Đang tải sản phẩm...
          </p>
        ) : productsState.error ? (
          <div role="alert" className="rounded-2xl bg-rose-50 p-6 text-sm text-rose-700 text-center space-y-2">
            <p>{productsState.error}</p>
            <button
              type="button"
              onClick={() => setProductRetry((n) => n + 1)}
              className="underline font-semibold cursor-pointer"
            >
              Thử lại
            </button>
          </div>
        ) : productsState.items.length === 0 ? (
          <div className="rounded-2xl border bg-white p-10 text-center text-sm text-slate-500 space-y-2">
            <p>Chưa có sản phẩm phù hợp trong mục này.</p>
            <Link to="/products" className="text-indigo-600 underline font-semibold">
              Xem tất cả sản phẩm
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
            {productsState.items.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

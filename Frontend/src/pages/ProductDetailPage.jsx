import React, { useState, useEffect, useRef } from 'react';
import { useParams, Link, useNavigate, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Star,
  ShoppingCart,
  Zap,
  ShieldCheck,
  Truck,
  RotateCcw,
  Sparkles,
  ChevronRight,
  Check,
  Heart,
  Gift,
  Phone,
  Box,
} from 'lucide-react';
import { useCart } from '../context/CartContext';
import { useAuth } from '../context/AuthContext';
import ProductCard from '../components/ProductCard';
import { productService } from '../services/productService';
import { apiRequest } from '../services/api';
import { loadProductOptions } from '../services/productOptionsService';
import { optionPurchase } from '../services/productOptionsModel';
import ProductOptions from '../components/ProductOptions';
import ProductReviews from '../components/ProductReviews';
import { formatDisplayDate } from '../services/dateDisplay';
import '../styles/product-options.css';
import { STORE_CONFIG } from '../config/storeConfig';

import { useWishlist } from '../hooks/useWishlist';

export default function ProductDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { addToCart, cartBusy } = useCart();
  const [addError, setAddError] = useState('');
  const { isAuthenticated } = useAuth();

  const [product, setProduct] = useState(null);
  const [activeImage, setActiveImage] = useState('');
  const [relatedProducts, setRelatedProducts] = useState([]);
  const [optionsData, setOptionsData] = useState(null);
  const [selectedOption, setSelectedOption] = useState(null);
  const [optionsState, setOptionsState] = useState({ loading: true, error: '' });
  const [optionsRetry, setOptionsRetry] = useState(0);
  const [optionsForSlug, setOptionsForSlug] = useState('');
  const [detailState, setDetailState] = useState({ id: null, error: '' });
  const [retry, setRetry] = useState(0);
  const [quantity, setQuantity] = useState(1);
  const [isAdded, setIsAdded] = useState(false);
  const { ids: wishlistIds, change, error: wishlistError } = useWishlist();

  function resetOptions() {
    setOptionsData(null);
    setSelectedOption(null);
    setOptionsState({ loading: true, error: '' });
    setAddError('');
    setIsAdded(false);
  }

  useEffect(() => {
    let active = true;
    async function fetchDetail() {
      try {
        const data = await productService.getProductById(id);
        if (!active) return;
        setProduct(data);
        resetOptions();
        setRelatedProducts([]);

        setActiveImage(data?.image || '');
        setQuantity(1);
        setDetailState({ id, error: '' });
        if (!data) return;
        try {
          const related = await productService.getProducts({
            category: data.categoryId, limit: 5,
          });
          if (active) setRelatedProducts(
            related.products.filter((item) => item.id !== data.id).slice(0, 4)
          );
        } catch {
          // Related products are optional; never substitute sample products.
        }
      } catch (error) {
        if (active) {
          setProduct(null);
          setDetailState({ id, error: error.message });
        }
      }
    }
    fetchDetail();
    return () => { active = false; };
  }, [id, retry]);
  useEffect(() => {
    if (!product) return;
    let active = true;
    loadProductOptions(product).then(data => {
      if (!active) return;
      setOptionsData(data); setOptionsForSlug(product.slug);
      const initial = data?.options.find(option => option.slug === data.initialSlug) || null;
      setSelectedOption(initial);
      if (initial?.image) setActiveImage(initial.image);
      setOptionsState({ loading: false, error: '' });
    }).catch(error => { if (active) setOptionsState({ loading: false, error: error.message }); });
    return () => { active = false; };
  }, [product, optionsRetry]);
  function selectOption(option) {
    setSelectedOption(option); setQuantity(1); setAddError(''); setIsAdded(false);
    setActiveImage(option?.image || product.image);
  }
  const [params] = useSearchParams();
  const [activeTab, setActiveTab] = useState(() => params.get('tab') === 'reviews' ? 'reviews' : 'specs');
  const [reviewSummary, setReviewSummary] = useState({ productId: null, total: 0, averageRating: null });
  const tabsSectionRef = useRef(null);
  const initialReviews = useRef(activeTab === 'reviews');
  useEffect(() => {
    if (initialReviews.current && !optionsState.loading && tabsSectionRef.current) {
      initialReviews.current = false;
      tabsSectionRef.current.scrollIntoView({ block: 'start' });
    }
  }, [optionsState.loading]);

  const hasOptions = !!optionsData?.options.length;
  const purchaseProduct = product && optionsForSlug === product.slug && !optionsState.loading && !optionsState.error
    ? (hasOptions ? optionPurchase(selectedOption) : product)
    : null;
  const activeReviewProductId = optionsState.loading || optionsState.error
    ? null : hasOptions ? selectedOption?.product?.id : product?.id;

  useEffect(() => {
    if (!activeReviewProductId) return;
    let active = true;
    apiRequest(`/reviews/product/${activeReviewProductId}?page=1`)
      .then((res) => {
        if (active && Number.isInteger(res?.total)) {
          setReviewSummary({
            productId: activeReviewProductId,
            total: res.total,
            averageRating: typeof res.averageRating === 'number' ? res.averageRating : null,
          });
        }
      })
      .catch(() => { /* Keep fallback text if reviews cannot be loaded */ });
    return () => { active = false; };
  }, [activeReviewProductId]);

  if (detailState.id !== id) {
    return <p role="status" className="p-12 text-center">Đang tải sản phẩm...</p>;
  }
  if (detailState.error) {
    return <div role="alert" className="p-12 text-center text-rose-700"><p>{detailState.error}</p><button className="mt-4 underline" onClick={() => setRetry((value) => value + 1)}>Thử lại</button></div>;
  }
  if (!product) {
    return <div className="p-12 text-center"><h1 className="text-xl font-bold">Không tìm thấy sản phẩm</h1><p className="mt-2">Sản phẩm không tồn tại hoặc hiện chưa được công khai.</p><Link className="mt-4 inline-block text-indigo-600 underline" to="/products">Xem các sản phẩm khác</Link></div>;
  }

  const wishlistId = hasOptions ? selectedOption?.product?.id : product.id;
  const isWishlist = wishlistIds.includes(Number(wishlistId));
  const currentReviewSummary = reviewSummary.productId === activeReviewProductId ? reviewSummary : null;
  const currentPrice = hasOptions ? selectedOption?.product?.price ?? selectedOption?.referencePrice ?? product.price : product.price;
  const currentOriginalPrice = hasOptions ? currentPrice : product.originalPrice;
  const currentStock = purchaseProduct?.stock || 0;
  const displayName = selectedOption?.product?.name || selectedOption?.name || product.name;
  const specs = selectedOption ? selectedOption.specs || {} : optionsData?.specs || product.specs || {};
  const canPurchase = !!purchaseProduct && currentStock > 0 && purchaseProduct.status === 'PUBLISHED';

  const formatVND = (price) => {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(price);
  };

  const discountPercent = currentOriginalPrice > currentPrice
    ? Math.round(((currentOriginalPrice - currentPrice) / currentOriginalPrice) * 100)
    : 0;

  const addProduct = async () => {
    setAddError('');
    if (!canPurchase) {
      const result = { success: false, error: 'Vui lòng chọn phiên bản đang mở bán.' };
      setAddError(result.error); return result;
    }
    const result = await addToCart(purchaseProduct, quantity);
    if (result.requiresAuth) navigate('/login', { state: { from: { pathname: '/products/' + id } } });
    else if (!result.success) setAddError(result.error);
    return result;
  };
  const handleAddToCart = async () => {
    if ((await addProduct()).success) {
      setIsAdded(true);
      setTimeout(() => setIsAdded(false), 2000);
    }
  };
  const handleBuyNow = async () => {
    if ((await addProduct()).success) navigate('/checkout');
  };


  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-8 antialiased text-slate-800">
      {/* 1. BREADCRUMB */}
      <nav className="flex items-center gap-2 text-xs text-slate-500 overflow-x-auto whitespace-nowrap pb-1">
        <Link to="/" className="hover:text-indigo-600 transition-colors font-medium">
          Trang chủ
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <Link
          to={`/products?category=${product.category}`}
          className="hover:text-indigo-600 transition-colors font-medium"
        >
          {product.categoryName}
        </Link>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <span className="font-semibold text-slate-700">{product.brand}</span>
        <ChevronRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        <span className="text-slate-900 font-bold truncate max-w-xs sm:max-w-md">
          {displayName}
        </span>
      </nav>

      {/* 2. HEADER SẢN PHẨM */}
      <div className="border-b border-slate-200/80 pb-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5 mb-2">
            <span className="bg-slate-900 text-white text-[10px] font-bold uppercase px-2.5 py-0.5 rounded-full shadow-2xs">
              Chính Hãng VN/A
            </span>
            <span className="bg-indigo-50 text-indigo-700 border border-indigo-200 text-[10px] font-bold px-2.5 py-0.5 rounded-full shadow-2xs">
              Bảo hành 12 tháng
            </span>
            {product.tag && (
              <span className="bg-gradient-to-r from-violet-50 to-indigo-50 text-violet-700 border border-violet-200 text-[10px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1">
                <Sparkles className="w-3 h-3 text-violet-500" />
                {product.tag}
              </span>
            )}
          </div>
          <h1 className="text-xl sm:text-2xl lg:text-3xl font-extrabold text-slate-900 tracking-tight leading-snug">
            {displayName}
          </h1>
        </div>

        {/* Rating & Hotline */}
        <div className="flex items-center gap-3 text-xs shrink-0">
          <button
            type="button"
            onClick={() => {
              setActiveTab('reviews');
              tabsSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className="flex items-center gap-1.5 bg-slate-50 hover:bg-indigo-50 border border-slate-200/80 px-3.5 py-1.5 rounded-full cursor-pointer transition-colors"
          >
            <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
            {currentReviewSummary && currentReviewSummary.total > 0 ? (
              <span className="font-semibold text-slate-700">
                {currentReviewSummary.averageRating}/5 ({currentReviewSummary.total} đánh giá)
              </span>
            ) : (
              <span className="text-slate-500">Chưa có đánh giá</span>
            )}
          </button>

          <div className="hidden sm:flex items-center gap-1.5 text-slate-600 bg-slate-50 border border-slate-200/80 px-3.5 py-1.5 rounded-full">
            <Phone className="w-3.5 h-3.5 text-indigo-600" />
            <span>Hotline: <strong className="text-indigo-600 font-bold">{STORE_CONFIG.hotlineFormatted}</strong></span>
          </div>
        </div>
      </div>

      {/* 3. KHỐI CHI TIẾT SẢN PHẨM: 2 CỘT */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
        {/* ================= CỘT TRÁI: HÌNH ẢNH + CAM KẾT + AI PROS ================= */}
        <div className="lg:col-span-6 space-y-6">
          {/* Khung ảnh chính */}
          <div className="relative aspect-square bg-white border border-slate-200/80 rounded-3xl overflow-hidden p-6 flex items-center justify-center shadow-xs group">
            <motion.img
              key={activeImage}
              initial={{ opacity: 0, scale: 0.96 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={{ duration: 0.3 }}
              src={activeImage}
              alt={displayName}
              className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-500 ease-out"
            />

            {/* Badges góc trên */}
            <div className="absolute top-4 left-4 flex flex-col gap-1.5">
              {discountPercent > 0 && (
                <span className="bg-slate-900 text-white text-xs font-bold px-3 py-1 rounded-full shadow-md">
                  Tiết kiệm {discountPercent}%
                </span>
              )}
              <span className="bg-white/90 backdrop-blur-xs text-slate-700 border border-slate-200 text-[11px] font-semibold px-2.5 py-0.5 rounded-full shadow-sm">
                Bảo hành 12 Tháng
              </span>
            </div>

            {/* Wishlist button */}
            <div className="absolute top-4 right-4 flex items-center gap-2">
              <button
                type="button"
                disabled={!wishlistId || optionsState.loading || !!optionsState.error}
                aria-pressed={isWishlist}
                onClick={() => change(wishlistId, !isWishlist)}
                className="p-2.5 rounded-full bg-white/90 backdrop-blur-xs border border-slate-200 hover:bg-white text-slate-600 hover:text-rose-500 transition-all cursor-pointer shadow-xs"
                title={!wishlistId ? 'Phiên bản tham khảo' : isWishlist ? 'Bỏ yêu thích' : 'Lưu yêu thích'}
              >
                <Heart
                  className={`w-5 h-5 ${isWishlist ? 'fill-rose-500 text-rose-500' : ''}`}
                />
              </button>
            </div>
          </div>
          {wishlistError && <p role="alert" className="text-rose-700">{wishlistError}</p>}
          {activeReviewProductId && <Link className="block mt-3 text-center font-semibold text-orange-700 underline"
            to={'/compare?ids='+activeReviewProductId}>So sánh phiên bản này</Link>}

          {/* Dải ảnh Thumbnails */}
          {product.gallery && product.gallery.length > 1 && (
            <div className="flex items-center gap-3 overflow-x-auto pb-1">
              {product.gallery.map((img, idx) => (
                <button
                  key={idx}
                  onClick={() => setActiveImage(img)}
                  className={`w-20 h-20 rounded-2xl overflow-hidden border-2 transition-all p-1 bg-white cursor-pointer shrink-0 ${
                    activeImage === img
                      ? 'border-indigo-600 shadow-md ring-2 ring-indigo-500/20'
                      : 'border-slate-200 hover:border-slate-300 opacity-70 hover:opacity-100'
                  }`}
                >
                  <img src={img} alt="thumb" className="w-full h-full object-cover rounded-xl" />
                </button>
              ))}
            </div>
          )}

          {/* HỘP CAM KẾT CHUẨN SAAS */}
          <div className="p-5 bg-white border border-slate-200/80 rounded-3xl space-y-3.5 shadow-xs">
            <h3 className="font-extrabold text-xs text-slate-900 flex items-center gap-2 uppercase tracking-wider">
              <ShieldCheck className="w-4 h-4 text-indigo-600" />
              <span>Chính Sách Bán Hàng &amp; Dịch Vụ Hậu Mãi</span>
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-slate-600">
              <div className="flex items-start gap-2.5 p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <ShieldCheck className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-900 block">Bảo hành 12 tháng</strong>
                  <span>Chính hãng tại các TTBH ủy quyền</span>
                </div>
              </div>
              <div className="flex items-start gap-2.5 p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <RotateCcw className="w-4 h-4 text-violet-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-900 block">1 đổi 1 trong 30 ngày</strong>
                  <span>Nếu phát sinh lỗi từ nhà sản xuất</span>
                </div>
              </div>
              <div className="flex items-start gap-2.5 p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <Truck className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-900 block">Giao nhanh 2 giờ</strong>
                  <span>Kiểm tra địa chỉ và phí giao hàng khi thanh toán</span>
                </div>
              </div>
              <div className="flex items-start gap-2.5 p-3 bg-slate-50 rounded-2xl border border-slate-100">
                <Box className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <strong className="text-slate-900 block">Hộp phụ kiện đầy đủ</strong>
                  <span>Thân máy, cáp sạc USB-C, sách HDSD</span>
                </div>
              </div>
            </div>
          </div>

          {/* HỘP AI SMART INSIGHTS */}
          {product.aiPros && product.aiPros.length > 0 && (
            <div className="p-5 bg-gradient-to-br from-indigo-50/90 via-violet-50/50 to-purple-50/90 border border-indigo-200/80 rounded-3xl space-y-3 shadow-xs">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-indigo-900 font-extrabold text-xs uppercase tracking-wider">
                  <Sparkles className="w-4 h-4 text-indigo-600 animate-pulse" />
                  <span>AI Insight: Đánh Giá &amp; Điểm Nổi Bật</span>
                </div>
                <span className="text-[10px] font-bold text-indigo-700 bg-white px-2.5 py-0.5 rounded-full border border-indigo-200">
                  AI Verified
                </span>
              </div>
              <ul className="space-y-2">
                {product.aiPros.map((pro, index) => (
                  <li key={index} className="flex items-start gap-2.5 text-xs text-slate-700 leading-relaxed">
                    <Check className="w-4 h-4 text-indigo-600 shrink-0 mt-0.5" />
                    <span>{pro}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {/* ================= CỘT PHẢI: GIÁ + CẤU HÌNH + KHUYẾN MÃI + NÚT MUA ================= */}
        <div className="lg:col-span-6 space-y-6">
          {/* 1. KHỐI GIÁ NỔI BẬT */}
          <div className="p-6 bg-slate-50/90 border border-slate-200/80 rounded-3xl space-y-3.5">
            {hasOptions && <p className="text-sm font-semibold text-slate-600">{selectedOption?.version} {selectedOption?.color && '· ' + selectedOption.color}{!selectedOption?.product && <span className="ml-2 text-amber-700">(Đơn giá tham khảo)</span>}</p>}
            <div className="flex flex-wrap items-baseline gap-3">
              <span className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
                {formatVND(currentPrice)}
              </span>
              {currentOriginalPrice > currentPrice && (
                <span className="text-sm sm:text-base text-slate-400 line-through font-semibold">
                  {formatVND(currentOriginalPrice)}
                </span>
              )}
              {discountPercent > 0 && (
                <span className="text-xs font-bold text-indigo-700 bg-indigo-100/80 border border-indigo-200 px-2.5 py-0.5 rounded-full">
                  Tiết kiệm {formatVND(currentOriginalPrice - currentPrice)}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 text-xs font-medium text-slate-700 bg-white border border-slate-200/80 p-3 rounded-2xl shadow-2xs">
              <Truck className="w-4 h-4 text-emerald-600 shrink-0" />
              <span>
                {currentPrice >= 500000
                  ? 'Sản phẩm đủ điều kiện Miễn phí vận chuyển toàn quốc.'
                  : 'Miễn phí vận chuyển cho đơn hàng từ 500.000 ₫.'}
              </span>
            </div>
          </div>

          <ProductOptions data={optionsData} selected={selectedOption} onSelect={selectOption}
            loading={optionsState.loading} error={optionsState.error}
            onRetry={() => { resetOptions(); setOptionsRetry(value => value + 1); }}/>
          {/* 4. HỘP ƯU ĐÃI THẬT */}
          <div className="border border-indigo-200/80 bg-indigo-50/20 rounded-3xl p-5 space-y-3">
            <div className="flex items-center gap-2 text-indigo-900 font-bold text-xs sm:text-sm uppercase tracking-wide">
              <Gift className="w-4 h-4 text-indigo-600" />
              <span>Quyền Lợi &amp; Ưu Đãi Tại Zentro Store</span>
            </div>
            <div className="space-y-2 text-xs text-slate-700">
              <div className="flex items-start gap-2.5">
                <span className="w-4 h-4 rounded-full bg-indigo-600 text-white font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span>
                  <strong>Mã giảm giá:</strong> Lấy mã đang hoạt động tại{' '}
                  <Link to="/khuyen-mai" className="text-indigo-700 underline font-semibold">Kho khuyến mãi</Link>{' '}
                  và áp trực tiếp khi thanh toán.
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="w-4 h-4 rounded-full bg-indigo-600 text-white font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span>
                  <strong>Thu cũ đổi mới:</strong> Gửi thông tin máy cũ tại{' '}
                  <Link to="/thu-cu-doi-moi" className="text-indigo-700 underline font-semibold">Thu cũ đổi mới</Link>{' '}
                  để được cửa hàng liên hệ báo giá.
                </span>
              </div>
              <div className="flex items-start gap-2.5">
                <span className="w-4 h-4 rounded-full bg-indigo-600 text-white font-bold text-[10px] flex items-center justify-center shrink-0 mt-0.5">
                  3
                </span>
                <span>
                  <strong>Bảo hành chính hãng:</strong> Đổi mới trong 30 ngày nếu lỗi nhà sản xuất, bảo hành 12 tháng.
                </span>
              </div>
            </div>
          </div>

          {/* 6. CHỌN SỐ LƯỢNG */}
          <div className="flex items-center gap-4">
            <span className="text-xs font-bold text-slate-900 uppercase tracking-wider">
              Số lượng:
            </span>
            <div className="flex items-center border border-slate-200 rounded-full bg-white overflow-hidden shadow-xs">
              <button
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                className="px-4 py-2 text-slate-600 hover:bg-slate-100 transition-colors font-bold cursor-pointer"
              >
                -
              </button>
              <span className="px-4 py-2 text-sm font-bold text-slate-900 min-w-10 text-center">
                {quantity}
              </span>
              <button
                disabled={cartBusy || quantity >= currentStock}
                onClick={() => setQuantity((q) => Math.min(currentStock, q + 1))}
                className="px-4 py-2 text-slate-600 hover:bg-slate-100 transition-colors font-bold cursor-pointer"
              >
                +
              </button>
            </div>
          </div>

          {addError && <p role="alert" className="text-sm text-rose-700">{addError}</p>}
          {!optionsState.loading && !optionsState.error && (selectedOption?.product || !hasOptions) && currentStock <= 0 && <p className="text-sm text-amber-700">Sản phẩm hiện đã hết hàng.</p>}
          {/* 7. CỤM NÚT MUA HÀNG */}
          <div className="space-y-3 pt-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* NÚT 1: MUA NGAY */}
              <motion.button
                type="button"
                whileHover={{ scale: 1.01 }}
                whileTap={{ scale: 0.98 }}
                onClick={handleBuyNow}
                disabled={cartBusy || !canPurchase}
                className="w-full py-4 px-4 bg-gradient-to-r from-indigo-600 via-violet-600 to-purple-600 hover:from-indigo-500 hover:to-violet-500 text-white rounded-2xl font-black text-sm uppercase transition-all shadow-lg shadow-indigo-500/25 hover:shadow-indigo-500/35 cursor-pointer flex flex-col items-center justify-center disabled:opacity-50"
              >
                <span className="flex items-center gap-1.5 text-base tracking-wide">
                  <Zap className="w-4 h-4 fill-amber-300 text-amber-300" />
                  MUA NGAY
                </span>
                <span className="text-[10px] font-medium opacity-90 lowercase first-letter:uppercase">
                  Thanh toán COD hoặc ví điện tử
                </span>
              </motion.button>

              {/* NÚT 2: THÊM VÀO GIỎ HÀNG */}
              <motion.button
                type="button"
                whileTap={{ scale: 0.98 }}
                onClick={handleAddToCart}
                disabled={cartBusy || isAdded || !canPurchase}
                className={`w-full py-4 px-6 rounded-2xl font-bold text-xs sm:text-sm flex items-center justify-center gap-2 transition-all cursor-pointer border disabled:opacity-50 ${
                  isAdded
                    ? 'bg-emerald-600 text-white border-emerald-600 shadow-md shadow-emerald-500/20'
                    : 'bg-white hover:bg-indigo-50 text-slate-800 hover:text-indigo-600 border-slate-200 hover:border-indigo-300 shadow-xs'
                }`}
              >
                {isAdded ? (
                  <>
                    <Check className="w-4 h-4" /> Đã thêm vào giỏ hàng!
                  </>
                ) : (
                  <>
                    <ShoppingCart className="w-4 h-4 text-indigo-600" />
                    <span>Thêm vào giỏ hàng</span>
                  </>
                )}
              </motion.button>
            </div>
          </div>
        </div>
      </div>

      {/* 4. TABS THÔNG TIN CHI TIẾT & ĐÁNH GIÁ */}
      <div ref={tabsSectionRef} className="pt-8 border-t border-slate-200/80">
        <div className="flex items-center gap-4 border-b border-slate-200 pb-3 overflow-x-auto">
          <button
            onClick={() => setActiveTab('specs')}
            className={`text-xs sm:text-sm font-bold pb-2 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'specs'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Thông số kỹ thuật chi tiết
          </button>
          <button
            onClick={() => setActiveTab('desc')}
            className={`text-xs sm:text-sm font-bold pb-2 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'desc'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Đặc điểm nổi bật &amp; Bài viết đánh giá
          </button>
          <button
            onClick={() => setActiveTab('reviews')}
            className={`text-xs sm:text-sm font-bold pb-2 border-b-2 transition-all cursor-pointer whitespace-nowrap ${
              activeTab === 'reviews'
                ? 'border-indigo-600 text-indigo-600'
                : 'border-transparent text-slate-500 hover:text-slate-900'
            }`}
          >
            Đánh giá của khách hàng
          </button>
        </div>

        {/* Tab Content Area */}
        <div className="py-6">
          {/* TAB 1: BẢNG THÔNG SỐ KỸ THUẬT */}
          {activeTab === 'specs' && (
            <div className="max-w-3xl bg-white border border-slate-200/80 rounded-3xl overflow-hidden shadow-xs">
              <div className="p-4 bg-slate-50/80 border-b border-slate-100 flex items-center justify-between">
                <span className="font-bold text-xs sm:text-sm text-slate-900">
                  Cấu hình phần cứng &amp; Thông số kỹ thuật {displayName}
                </span>
                
              </div>
              <table className="product-specs-table w-full text-sm">
                <tbody>
                  {Object.entries(specs).map(([key, value], idx) => (
                    <tr
                      key={key}
                      className={idx % 2 === 0 ? 'bg-white' : 'bg-slate-50/50'}
                    >
                      <td className="py-3.5 px-5 font-semibold text-slate-700 w-1/3 border-b border-slate-100">
                        {key}
                      </td>
                      <td className="py-3.5 px-5 text-slate-600 border-b border-slate-100">
                        {value}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!Object.keys(specs).length && <p className="p-5 text-slate-500">{optionsState.loading ? 'Đang tải thông số…' : 'Sản phẩm này chưa có bảng thông số được xác minh.'}</p>}
              {optionsData && <p className="product-spec-source">Tham khảo <a href={selectedOption?.sourceUrl || optionsData.sourceUrl} target="_blank" rel="noreferrer">{optionsData.sourceName || 'CellphoneS'}</a> · Cập nhật {formatDisplayDate(optionsData.referenceDate, { timeZone: 'UTC' })}. Giá bán và tồn kho tại Zentro Store được hiển thị theo phiên bản đang chọn.</p>}
            </div>
          )}

          {/* TAB 2: MÔ TẢ & BÀI ĐÁNH GIÁ CHI TIẾT */}
          {activeTab === 'desc' && (
            <div className="max-w-4xl space-y-6 bg-white border border-slate-200/80 rounded-3xl p-6 sm:p-8 shadow-xs">
              <div className="prose prose-slate max-w-none text-xs sm:text-sm text-slate-600 leading-relaxed space-y-4">
                <h3 className="text-lg sm:text-xl font-bold text-slate-900">
                  Trải nghiệm công nghệ thế hệ mới cùng {displayName}
                </h3>
                <p className="whitespace-pre-line">{product.description}</p>
                <div className="p-4 bg-indigo-50/40 rounded-2xl border border-indigo-100 text-slate-700">
                  <h4 className="font-bold text-sm text-indigo-900 mb-1">
                    Vì sao nên chọn mua tại Zentro Store?
                  </h4>
                  <p className="text-xs text-slate-600">
                    Zentro Store cam kết 100% sản phẩm là hàng chính hãng được phân phối chính thức tại thị trường Việt Nam. Hệ thống hỗ trợ khách hàng kiểm tra máy trực tiếp, cài đặt ứng dụng miễn phí và chế độ bảo hành chuẩn ủy quyền.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'reviews' && <ProductReviews onSummary={setReviewSummary} key={activeReviewProductId || 'unavailable'} productId={activeReviewProductId} productName={displayName} isAuthenticated={isAuthenticated} />}
        </div>
      </div>

      {/* 5. SẢN PHẨM LIÊN QUAN */}
      {relatedProducts.length > 0 && (
        <section className="pt-10 border-t border-slate-200/80 space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-indigo-600 uppercase tracking-wider block mb-1">
                Gợi ý cùng phân khúc
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold text-slate-900">
                Sản phẩm tương tự được khách hàng quan tâm
              </h2>
            </div>
            <Link
              to={`/products?category=${product.category}`}
              className="text-xs font-bold text-indigo-600 hover:text-indigo-700 flex items-center gap-1 transition-colors"
            >
              <span>Xem tất cả {product.categoryName}</span>
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
            {relatedProducts.map((p) => (
              <ProductCard key={p.id} product={p} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

import { lazy, Suspense, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import { CartProvider } from './context/CartProvider';
import { AuthProvider } from './context/AuthProvider';
import Navbar from './components/navbar';
import Footer from './components/Footer';
import AiChatWidget from './components/AiChatWidget';
import ScrollToTop from './components/ScrollToTop';
import AdminRoute from './components/AdminRoute';
import HomePage from './pages/HomePage';

const AdminLayout = lazy(() => import('./layouts/AdminLayout'));

// Customer Pages
const WishlistPage = lazy(() => import('./pages/WishlistPage'));
const ComparePage = lazy(() => import('./pages/ComparePage'));
const ProductsPage = lazy(() => import('./pages/ProductsPage'));
const ProductDetailPage = lazy(() => import('./pages/ProductDetailPage'));
const CartPage = lazy(() => import('./pages/CartPage'));
const CheckoutPage = lazy(() => import('./pages/CheckoutPage'));
const MomoPaymentPage = lazy(() => import('./pages/MomoPaymentPage'));
const PayosPaymentPage = lazy(() => import('./pages/PayosPaymentPage'));
const OrdersPage = lazy(() => import('./pages/OrdersPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));
const TradeInPage = lazy(() => import('./pages/TradeInRequestPage'));
const PromotionsPage = lazy(() => import('./pages/PromotionsPage'));

// Admin Pages
const AdminDashboardPage = lazy(() => import('./pages/admin/AdminDashboardPage'));
const AdminProductsPage = lazy(() => import('./pages/admin/AdminProductsPage'));
const AdminOrdersPage = lazy(() => import('./pages/admin/AdminOrdersPage'));
const AdminReconciliationPage = lazy(() => import('./pages/admin/AdminReconciliationPage'));
const operations = name => lazy(() => import('./pages/admin/Operations').then(module => ({ default: module[name] })));
const RevenuePage = operations('RevenuePage');
const ReviewsPage = operations('ReviewsPage');
const InventoryPage = operations('InventoryPage');
const AdminCategoriesPage = lazy(() => import('./pages/admin/AdminCategoriesPage'));
const AdminTradeInPage = lazy(() => import('./pages/admin/AdminTradeInPage'));
const AdminVouchersPage = lazy(() => import('./pages/admin/AdminVouchersPage'));

// Customer Layout với Navbar, Footer và Floating AI Widget riêng
function CustomerLayout({ isAiOpen, setIsAiOpen }) {
  const { pathname } = useLocation();
  const isAuthPage = ["/login", "/register", "/forgot-password", "/reset-password"].includes(pathname);
  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col antialiased selection:bg-orange-600 selection:text-white">
      <ScrollToTop />
      {!isAuthPage && <Navbar onOpenAiChat={() => setIsAiOpen(true)} />}
      <main className="flex-1 store-content commerce-theme">
        <Suspense fallback={<PageLoading />}>
          <Outlet />
        </Suspense>
      </main>
      {pathname !== '/login' && pathname !== '/register' && <Footer />}
      {!isAuthPage && <div className="commerce-theme"><AiChatWidget
        isOpen={isAiOpen}
        onClose={() => setIsAiOpen(!isAiOpen)}
      /></div>}
    </div>
  );
}

function PageLoading() {
  return <p role="status" className="p-12 text-center">Đang tải trang…</p>;
}

export default function App() {
  const [isAiOpen, setIsAiOpen] = useState(false);

  return (
    <BrowserRouter>
      <AuthProvider>
        <CartProvider>
          <Suspense fallback={<PageLoading />}>
          <Routes>
            {/* ================= NHÓM TRANG KHÁCH HÀNG (USER) ================= */}
            <Route element={<CustomerLayout isAiOpen={isAiOpen} setIsAiOpen={setIsAiOpen} />}>
              <Route path="/" element={<HomePage onOpenAiChat={() => setIsAiOpen(true)} />} />
              <Route path="/products" element={<ProductsPage onOpenAiChat={() => setIsAiOpen(true)} />} />
              <Route path="/category/:category" element={<ProductsPage onOpenAiChat={() => setIsAiOpen(true)} />} />
              <Route path="/thu-cu-doi-moi" element={<TradeInPage onOpenAiChat={() => setIsAiOpen(true)} />} />
              <Route path="/trade-in" element={<Navigate to="/thu-cu-doi-moi" replace />} />
              <Route path="/khuyen-mai" element={<PromotionsPage onOpenAiChat={() => setIsAiOpen(true)} />} />
              <Route path="/promotions" element={<Navigate to="/khuyen-mai" replace />} />
              <Route path="/products/:id" element={<ProductDetailPage />} />
              <Route path="/product/:id" element={<ProductDetailPage />} />
              <Route path="/wishlist" element={<WishlistPage />} />
              <Route path="/compare" element={<ComparePage />} />
              <Route path="/cart" element={<CartPage />} />
              <Route path="/checkout" element={<CheckoutPage />} />
              <Route path="/payments/momo" element={<MomoPaymentPage />} />
              <Route path="/payments/payos" element={<PayosPaymentPage />} />
              <Route path="/orders" element={<OrdersPage />} />
              <Route path="/profile" element={<ProfilePage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
            </Route>

            {/* ================= NHÓM TRANG QUẢN TRỊ (ADMIN) ================= */}
            <Route
              path="/admin"
              element={
                <AdminRoute>
                  <AdminLayout />
                </AdminRoute>
              }
            >
              <Route index element={<Navigate to="/admin/dashboard" replace />} />
              <Route path="dashboard" element={<AdminDashboardPage />} />
              <Route path="products" element={<AdminProductsPage />} />
              <Route path="orders" element={<AdminOrdersPage />} />
              <Route path="reconciliation" element={<AdminReconciliationPage />} />
              <Route path="revenue" element={<RevenuePage />} />
              <Route path="reviews" element={<ReviewsPage />} />
              <Route path="inventory" element={<InventoryPage />} />
              <Route path="categories" element={<AdminCategoriesPage />} />
              <Route path="trade-ins" element={<AdminTradeInPage />} />
              <Route path="vouchers" element={<AdminVouchersPage />} />
            </Route>

            {/* Redirect alias /dashboard -> /admin/dashboard */}
            <Route path="/dashboard" element={<Navigate to="/admin/dashboard" replace />} />

            {/* 404 Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          </Suspense>
        </CartProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

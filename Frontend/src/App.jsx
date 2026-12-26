import React, { useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, Outlet, useLocation } from 'react-router-dom';
import { CartProvider } from './context/CartContext';
import { AuthProvider } from './context/AuthContext';
import Navbar from './components/navbar';
import Footer from './components/Footer';
import AiChatWidget from './components/AiChatWidget';
import ScrollToTop from './components/ScrollToTop';
import AdminRoute from './components/AdminRoute';
import AdminLayout from './layouts/AdminLayout';

// Customer Pages
import HomePage from './pages/HomePage';
import ProductsPage from './pages/ProductsPage';
import ProductDetailPage from './pages/ProductDetailPage';
import CartPage from './pages/CartPage';
import CheckoutPage from './pages/CheckoutPage';
import MomoPaymentPage from './pages/MomoPaymentPage';
import PayosPaymentPage from './pages/PayosPaymentPage';
import OrdersPage from './pages/OrdersPage';
import ProfilePage from './pages/ProfilePage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ForgotPasswordPage from './pages/ForgotPasswordPage';
import ResetPasswordPage from './pages/ResetPasswordPage';
import TradeInPage from './pages/TradeInRequestPage';
import PromotionsPage from './pages/PromotionsPage';

// Admin Pages
import AdminDashboardPage from './pages/admin/AdminDashboardPage';
import AdminProductsPage from './pages/admin/AdminProductsPage';
import AdminOrdersPage from './pages/admin/AdminOrdersPage';
import AdminCategoriesPage from './pages/admin/AdminCategoriesPage';
import AdminTradeInPage from './pages/admin/AdminTradeInPage';
import AdminVouchersPage from './pages/admin/AdminVouchersPage';

// Customer Layout với Navbar, Footer và Floating AI Widget riêng
function CustomerLayout({ isAiOpen, setIsAiOpen }) {
  const { pathname } = useLocation();
  const isAuthPage = ["/login", "/register", "/forgot-password", "/reset-password"].includes(pathname);
  return (
    <div className="min-h-screen bg-slate-50 text-slate-800 flex flex-col antialiased selection:bg-orange-600 selection:text-white">
      <ScrollToTop />
      {!isAuthPage && <Navbar onOpenAiChat={() => setIsAiOpen(true)} />}
      <main className="flex-1 store-content commerce-theme">
        <Outlet />
      </main>
      {pathname !== '/login' && pathname !== '/register' && <Footer />}
      {!isAuthPage && <div className="commerce-theme"><AiChatWidget
        isOpen={isAiOpen}
        onClose={() => setIsAiOpen(!isAiOpen)}
      /></div>}
    </div>
  );
}

export default function App() {
  const [isAiOpen, setIsAiOpen] = useState(false);

  return (
    <BrowserRouter>
      <AuthProvider>
        <CartProvider>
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
              <Route path="categories" element={<AdminCategoriesPage />} />
              <Route path="trade-ins" element={<AdminTradeInPage />} />
              <Route path="vouchers" element={<AdminVouchersPage />} />
            </Route>

            {/* Redirect alias /dashboard -> /admin/dashboard */}
            <Route path="/dashboard" element={<Navigate to="/admin/dashboard" replace />} />

            {/* 404 Fallback */}
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </CartProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}

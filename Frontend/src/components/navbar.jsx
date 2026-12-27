import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { ArrowRight, ShoppingBag, UserRound, Sparkles, Menu, X, LogOut, Package, ChevronDown, Phone, ShieldCheck, LayoutGrid } from 'lucide-react';
import '../styles/store-navigation.css';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import BrandLogo from './BrandLogo';
import NotificationDropdown from './NotificationDropdown';
import ProductSearch from './ProductSearch';
import { STORE_CONFIG } from '../config/storeConfig';
import { categoryService } from '../services/categoryService';
import { categoryIcon } from '../data/categoryUi';

const links = [
  ['Tất cả sản phẩm', '/products'], ['Điện thoại', '/products?category=dien-thoai'],
  ['Laptop', '/products?category=laptop'], ['Âm thanh', '/products?category=am-thanh'],
  ['Đồng hồ', '/products?category=dong-ho'], ['Thu cũ đổi mới', '/thu-cu-doi-moi'], ['Khuyến mãi', '/khuyen-mai'],
  ['Yêu thích', '/wishlist'],
  ['So sánh', '/compare'],
];
export default function Navbar({ onOpenAiChat }) {
  const { cartCount } = useCart();
  const { user, isAuthenticated, isAdmin, logout } = useAuth();
  const [catalogCategories, setCatalogCategories] = useState([]);
  useEffect(() => { let active = true; categoryService.getCategories().then(rows => { if (active) setCatalogCategories(rows.filter(row => row.slug !== 'all' && row.isActive !== false)); }); return () => { active = false; }; }, []);
  const [panel, setPanel] = useState(null);
  const catalogButton = useRef(null);
  const mobileButton = useRef(null);
  const catalogPanel = useRef(null);
  const shortcuts = useRef(null);
  const mobileOpen = panel === 'shortcuts';
  const catalogOpen = panel === 'catalog';
  const closePanel = () => setPanel(null);
  useLayoutEffect(() => {
    if (!panel) return;
    const menu = mobileOpen ? shortcuts.current : catalogPanel.current;
    const header = menu.closest('header');
    function fitMenu() {
      const viewport = Math.min(document.documentElement.clientHeight, window.innerHeight);
      const available = viewport - header.getBoundingClientRect().bottom - 20;
      menu.style.maxHeight = Math.max(90, available) + 'px';
    }
    fitMenu();
    const observer = new ResizeObserver(fitMenu);
    observer.observe(header);
    window.addEventListener('resize', fitMenu);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', fitMenu);
      menu.style.removeProperty('max-height');
    };
  }, [panel, mobileOpen]);
  useEffect(() => {
    if (!panel) return;
    const trigger = mobileOpen ? mobileButton.current : catalogButton.current;
    const menu = mobileOpen ? shortcuts.current : catalogPanel.current;
    function outside(event) {
      if (!trigger?.contains(event.target) && !menu?.contains(event.target)) closePanel();
    }
    function escape(event) {
      if (event.key === 'Escape') {
        closePanel();
        trigger?.focus();
      }
    }
    document.addEventListener('pointerdown', outside);
    document.addEventListener('focusin', outside);
    document.addEventListener('keydown', escape);
    window.addEventListener('popstate', closePanel);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('focusin', outside);
      document.removeEventListener('keydown', escape);
      window.removeEventListener('popstate', closePanel);
    };
  }, [panel, mobileOpen]);
  const navigate = useNavigate();
  const location = useLocation();
  const categorySlug = location.pathname === '/products'
    ? new URLSearchParams(location.search).get('category') : null;
  function closeAccount(event) { event.currentTarget.closest('details')?.removeAttribute('open'); }
  return <header className="store-header commerce-theme">
    <div className="store-utility"><div className="store-container store-utility-inner"><div className="utility-left"><span><ShieldCheck size={13} /> Công nghệ cho cuộc sống, lựa chọn theo cách của bạn.</span><span><Phone size={12} /> {STORE_CONFIG.hotlineFormatted}</span></div><div className="utility-right"><span>Chào mừng đến Zentro Store</span><Link to="/orders">Tra cứu đơn hàng</Link></div></div></div>
    <div className="store-container store-header-main">
      <BrandLogo variant="modern" showSlogan />
      <ProductSearch key={location.key} onNavigate={closePanel} />
      <div className="store-header-actions">
        <Link to="/cart" className="store-header-action" aria-label={'Giỏ hàng: ' + cartCount + ' sản phẩm'}><ShoppingBag /><span><small>Mua sắm</small>Giỏ hàng</span>{cartCount > 0 && <b className="store-cart-count">{cartCount}</b>}</Link>
        {isAuthenticated && <NotificationDropdown iconClassName="w-5 h-5 text-slate-600" />}
        {isAuthenticated ? <details className="store-account-menu"><summary className="store-header-action"><UserRound /><span><small>Xin chào,</small>{user?.fullName?.trim().split(/\s+/).slice(-1)[0] || 'Tài khoản'}</span><ChevronDown size={12} /></summary><div className="store-account-popover"><p>{user?.email}</p><Link to="/profile" onClick={closeAccount}><UserRound size={16} />Tài khoản của tôi</Link><Link to="/orders" onClick={closeAccount}><Package size={16} />Đơn mua của tôi</Link>{isAdmin && <Link to="/admin/dashboard" onClick={closeAccount}><LayoutGrid size={16} />Quản trị cửa hàng</Link>}<button onClick={() => { logout(); navigate('/login'); }}><LogOut size={16} />Đăng xuất</button></div></details> : <Link to="/login" className="store-header-action" aria-label="Đăng nhập"><UserRound /><span><small>Thành viên</small>Đăng nhập</span></Link>}
        <button ref={mobileButton} className="store-mobile-trigger" aria-label={mobileOpen ? 'Đóng menu' : 'Mở menu'}
          aria-expanded={mobileOpen} aria-controls="store-categories-nav"
          onClick={() => setPanel(mobileOpen ? null : 'shortcuts')}>
          {mobileOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
      </div>
    </div>
    <div className="store-navline">
      <div className="store-container store-nav-inner">
        <button ref={catalogButton} type="button" className="catalog-trigger"
          aria-expanded={catalogOpen} aria-controls="catalog-popover"
          onClick={() => setPanel(catalogOpen ? null : 'catalog')}>
          <LayoutGrid size={17} /> Danh mục <ChevronDown size={14} />
        </button>
        {catalogOpen && (
          <section ref={catalogPanel} className="catalog-popover" id="catalog-popover" aria-label="Danh mục sản phẩm">
            <div className="catalog-heading">
              <strong>Danh mục sản phẩm</strong>
              <Link to="/products" onClick={closePanel}>Xem tất cả <ArrowRight size={16} /></Link>
            </div>
            <nav aria-label="Tất cả danh mục">
              {catalogCategories.map(category => {
                const Icon = categoryIcon(category.slug);
                return <Link key={category.id} to={'/products?category=' + encodeURIComponent(category.slug)}
                  aria-current={categorySlug === category.slug ? 'page' : undefined} onClick={closePanel}>
                  <span><Icon size={19} /></span>{category.name}
                </Link>;
              })}
            </nav>
            {!catalogCategories.length && <p>Chưa có danh mục để hiển thị.</p>}
          </section>
        )}
        <nav ref={shortcuts} id="store-categories-nav" className={'store-navlinks' + (mobileOpen ? ' shortcuts-open' : '')} aria-label="Danh mục mua sắm">
          {links.map(([name,path]) => <Link key={path} to={path} onClick={closePanel}
            aria-current={location.pathname + location.search === path ? 'page' : undefined}>{name}</Link>)}
        </nav>
        <button className="store-ai-button" onClick={onOpenAiChat}><Sparkles size={16} /><span>Tư vấn AI</span></button>
      </div>
    </div>
  </header>;
}

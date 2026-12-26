import React, { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Plus,
  Edit2,
  Trash2,
  Search,
  X,
  Settings,
  ShieldCheck,
  RefreshCw,
  EyeOff,
  Eye,
} from 'lucide-react';
import { categoryService } from '../../services/categoryService';
import { productService } from '../../services/productService';
import { categoryIcon } from '../../data/categoryUi';
import { STORE_CONFIG } from '../../config/storeConfig';

const slugify = (value) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[đĐ]/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

export default function AdminCategoriesPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const isSettingsTab = searchParams.get('tab') === 'settings';

  const [refresh, setRefresh] = useState(0);
  const [state, setState] = useState({ version: -1, categories: [], counts: {}, error: '' });
  const [searchQuery, setSearchQuery] = useState('');
  const [notice, setNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [busy, setBusy] = useState(false);

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [formData, setFormData] = useState({ name: '', slug: '', isActive: true });
  const [formError, setFormError] = useState('');

  const [editingCategory, setEditingCategory] = useState(null);
  const [editError, setEditError] = useState('');

  const [deletingCategory, setDeletingCategory] = useState(null);
  const [deleteError, setDeleteError] = useState('');

  const loading = state.version !== refresh;
  const categories = state.categories;
  const categoryCounts = state.counts;

  useEffect(() => {
    let active = true;
    async function fetchCategories() {
      try {
        const data = await categoryService.getAdminCategories();
        if (!active) return;
        const rows = data.filter((category) => category.slug !== 'all');
        const results = await Promise.allSettled(
          rows.map((category) =>
            productService.getAdminProducts({ category: category.slug, page: 1, limit: 1 })
          )
        );
        if (!active) return;
        const counts = Object.fromEntries(
          rows.flatMap((category, index) =>
            results[index].status === 'fulfilled'
              ? [[category.slug, results[index].value.total]]
              : []
          )
        );
        setState({ version: refresh, categories: rows, counts, error: '' });
      } catch (err) {
        if (active) {
          setState({
            version: refresh,
            categories: [],
            counts: {},
            error: err.message || 'Không tải được danh sách danh mục.',
          });
        }
      }
    }
    fetchCategories();
    return () => { active = false; };
  }, [refresh]);

  const getCategoryCount = (slug) => categoryCounts[slug] ?? '—';

  const getCategoryIcon = (slug) => {
    const Icon = categoryIcon(slug);
    return <Icon className="w-5 h-5 text-indigo-600" />;
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    if (busy) return;
    const name = formData.name.trim();
    const slug = formData.slug.trim() || slugify(name);
    if (!name || !slug) {
      setFormError('Vui lòng nhập tên danh mục hợp lệ.');
      return;
    }

    setBusy(true);
    setFormError('');
    setNotice('');
    setActionError('');
    try {
      const created = await categoryService.createCategory({
        name,
        slug,
        isActive: formData.isActive,
      });
      setIsAddOpen(false);
      setFormData({ name: '', slug: '', isActive: true });
      setNotice(`Đã tạo danh mục "${created.name}".`);
      setRefresh((n) => n + 1);
    } catch (err) {
      setFormError(err.message || 'Không tạo được danh mục.');
    } finally {
      setBusy(false);
    }
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editingCategory || busy) return;
    const name = editingCategory.name.trim();
    const slug = (editingCategory.slug || '').trim() || slugify(name);
    if (!name || !slug) {
      setEditError('Vui lòng nhập tên và slug danh mục hợp lệ.');
      return;
    }

    setBusy(true);
    setEditError('');
    setNotice('');
    setActionError('');
    try {
      const updated = await categoryService.updateCategory(editingCategory.id, {
        name,
        slug,
        isActive: editingCategory.isActive,
      });
      setEditingCategory(null);
      setNotice(`Đã cập nhật danh mục "${updated.name}".`);
      setRefresh((n) => n + 1);
    } catch (err) {
      setEditError(err.message || 'Không cập nhật được danh mục.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleActive = async (cat) => {
    if (busy) return;
    setBusy(true);
    setActionError('');
    setNotice('');
    try {
      const updated = await categoryService.toggleCategoryActive(cat.id, !cat.isActive);
      setNotice(
        updated.isActive
          ? `Đã kích hoạt lại danh mục "${updated.name}".`
          : `Đã tạm ẩn danh mục "${updated.name}".`
      );
      setRefresh((n) => n + 1);
    } catch (err) {
      setActionError(err.message || 'Không thay đổi được trạng thái danh mục.');
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteConfirm = async () => {
    if (!deletingCategory || busy) return;
    setBusy(true);
    setDeleteError('');
    setNotice('');
    setActionError('');
    try {
      const deletedName = deletingCategory.name;
      await categoryService.deleteCategory(deletingCategory.id);
      setDeletingCategory(null);
      setNotice(`Đã xóa danh mục "${deletedName}".`);
      setRefresh((n) => n + 1);
    } catch (err) {
      setDeleteError(err.message || 'Không thể xóa danh mục này.');
    } finally {
      setBusy(false);
    }
  };

  const filteredCategories = categories.filter(
    (c) =>
      c.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      c.slug.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="space-y-6"
    >
      {/* Header & Tabs */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white border border-slate-200/80 rounded-3xl p-6 shadow-xs">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="w-2 h-2 rounded-full bg-indigo-600 animate-pulse" />
            <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 font-mono">
              Taxonomy &amp; Store Config
            </span>
          </div>
          <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">
            {isSettingsTab ? 'Thông tin cửa hàng & Cấu hình' : 'Quản lý Danh mục hàng hóa'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 mt-0.5">
            {isSettingsTab
              ? 'Thông tin liên hệ hiện đang cấu hình trên giao diện cửa hàng'
              : 'Tạo, chỉnh sửa, tạm ẩn hoặc xóa danh mục trực tiếp trên hệ thống'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 p-1 bg-slate-100 rounded-2xl border border-slate-200/60">
            <button
              type="button"
              onClick={() => setSearchParams({})}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                !isSettingsTab
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Danh mục ({categories.length})
            </button>
            <button
              type="button"
              onClick={() => setSearchParams({ tab: 'settings' })}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                isSettingsTab
                  ? 'bg-white text-indigo-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Settings className="w-3.5 h-3.5 text-indigo-600" />
              <span>Cài đặt cửa hàng</span>
            </button>
          </div>

          {!isSettingsTab && (
            <>
              <button
                type="button"
                disabled={loading || busy}
                onClick={() => setRefresh((n) => n + 1)}
                className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                <span>Tải lại</span>
              </button>
              <motion.button
                type="button"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                disabled={busy}
                onClick={() => {
                  setFormError('');
                  setFormData({ name: '', slug: '', isActive: true });
                  setIsAddOpen(true);
                }}
                className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-indigo-600 to-violet-600 hover:from-indigo-700 hover:to-violet-700 text-white rounded-2xl text-xs sm:text-sm font-semibold shadow-md shadow-indigo-500/20 transition-all cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-4 h-4" />
                <span>Thêm danh mục mới</span>
              </motion.button>
            </>
          )}
        </div>
      </div>

      {notice && (
        <p role="status" className="rounded-2xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800">
          {notice}
        </p>
      )}
      {actionError && (
        <p role="alert" className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-700">
          {actionError}
        </p>
      )}

      {isSettingsTab ? (
        <div className="bg-white border border-slate-200/80 rounded-3xl p-6 shadow-xs space-y-5 max-w-3xl">
          <div className="flex items-center gap-2.5 text-slate-900 font-bold text-sm border-b border-slate-100 pb-3">
            <div className="w-8 h-8 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-600">
              <ShieldCheck className="w-4 h-4" />
            </div>
            <span>Thông tin cửa hàng hiện tại (storeConfig.js)</span>
          </div>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
              <dt className="text-xs font-semibold text-slate-500">Thương hiệu</dt>
              <dd className="mt-1 font-bold text-slate-900">{STORE_CONFIG.name}</dd>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
              <dt className="text-xs font-semibold text-slate-500">Hotline</dt>
              <dd className="mt-1 font-bold text-slate-900">{STORE_CONFIG.hotlineFormatted}</dd>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
              <dt className="text-xs font-semibold text-slate-500">Email hỗ trợ</dt>
              <dd className="mt-1 font-bold text-slate-900">{STORE_CONFIG.email}</dd>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100">
              <dt className="text-xs font-semibold text-slate-500">Giờ làm việc</dt>
              <dd className="mt-1 font-bold text-slate-900">{STORE_CONFIG.supportHours}</dd>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-50 border border-slate-100 sm:col-span-2">
              <dt className="text-xs font-semibold text-slate-500">Địa chỉ cửa hàng</dt>
              <dd className="mt-1 font-bold text-slate-900">{STORE_CONFIG.address}</dd>
            </div>
          </dl>
          <p className="text-xs text-slate-500">
             Để quản lý khuyến mãi, truy cập{' '}
            <Link to="/admin/vouchers" className="text-indigo-600 underline font-semibold">Quản lý Mã giảm giá</Link>.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {/* Search bar */}
          <div className="bg-white border border-slate-200/80 rounded-2xl p-3 shadow-xs flex items-center gap-3">
            <Search className="w-4 h-4 text-slate-400 ml-2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm kiếm danh mục theo tên hoặc slug..."
              className="w-full bg-transparent text-xs sm:text-sm text-slate-800 placeholder-slate-400 outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          {loading ? (
            <p role="status" className="py-12 text-center text-sm text-slate-500">
              Đang tải danh sách danh mục...
            </p>
          ) : state.error ? (
            <div role="alert" className="rounded-2xl bg-rose-50 p-6 text-sm text-rose-700 flex flex-wrap items-center justify-between gap-3">
              <span>{state.error}</span>
              <button
                type="button"
                onClick={() => setRefresh((n) => n + 1)}
                className="underline font-semibold cursor-pointer"
              >
                Thử lại
              </button>
            </div>
          ) : filteredCategories.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500 bg-white rounded-3xl border border-slate-200">
              Không tìm thấy danh mục phù hợp.
            </p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
              {filteredCategories.map((cat) => {
                const count = getCategoryCount(cat.slug);
                return (
                  <div
                    key={cat.id}
                    className={`p-6 bg-white border rounded-3xl shadow-xs transition-all flex flex-col justify-between group ${
                      cat.isActive
                        ? 'border-slate-200/80 hover:border-indigo-300/80 hover:shadow-lg hover:shadow-indigo-500/5'
                        : 'border-slate-200/60 opacity-75 bg-slate-50/70'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-4">
                        <div className="w-12 h-12 rounded-2xl bg-indigo-50/80 flex items-center justify-center">
                          {getCategoryIcon(cat.slug)}
                        </div>
                        <span className="text-xs font-bold text-slate-600 bg-slate-100 px-3 py-1 rounded-full">
                          {count} sản phẩm
                        </span>
                      </div>

                      <h3 className="font-extrabold text-base text-slate-900">
                        {cat.name}
                      </h3>
                      <div className="flex items-center gap-1.5 mt-1">
                        <span className="text-[10px] font-mono uppercase bg-slate-100 px-2 py-0.5 rounded-md text-slate-500">
                          slug
                        </span>
                        <span className="text-xs font-mono text-indigo-600">/{cat.slug}</span>
                      </div>
                    </div>

                    <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        <span className={`w-2 h-2 rounded-full ${cat.isActive ? 'bg-emerald-500' : 'bg-slate-400'}`} />
                        <span className="text-[11px] text-slate-600 font-medium">
                          {cat.isActive ? 'Đang hoạt động' : 'Đang tạm ẩn'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => handleToggleActive(cat)}
                          className="p-2 text-slate-600 hover:text-indigo-700 rounded-xl hover:bg-indigo-50 transition-colors cursor-pointer disabled:opacity-40"
                          title={cat.isActive ? 'Tạm ẩn danh mục' : 'Kích hoạt danh mục'}
                          aria-label={cat.isActive ? `Tạm ẩn ${cat.name}` : `Kích hoạt ${cat.name}`}
                        >
                          {cat.isActive ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setEditError('');
                            setEditingCategory({ ...cat });
                          }}
                          className="p-2 text-indigo-600 hover:text-indigo-800 rounded-xl hover:bg-indigo-50 transition-colors cursor-pointer disabled:opacity-40"
                          title="Chỉnh sửa danh mục"
                          aria-label={`Sửa ${cat.name}`}
                        >
                          <Edit2 className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setDeleteError('');
                            setDeletingCategory(cat);
                          }}
                          className="p-2 text-rose-500 hover:text-rose-700 rounded-xl hover:bg-rose-50 transition-colors cursor-pointer disabled:opacity-40"
                          title="Xóa danh mục"
                          aria-label={`Xóa ${cat.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* MODAL THÊM DANH MỤC */}
      {isAddOpen && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget && !busy) setIsAddOpen(false); }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-category-title"
            className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-3xl shadow-2xl border border-slate-200 p-6 sm:p-8 space-y-5"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 id="add-category-title" className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-600">
                  <Plus className="w-4 h-4" />
                </div>
                Tạo danh mục hàng hóa mới
              </h3>
              <button
                type="button"
                disabled={busy}
                onClick={() => setIsAddOpen(false)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-xl cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleAddSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tên danh mục *
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  disabled={busy}
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  placeholder="VD: Máy tính bảng, Camera AI..."
                  className="w-full bg-slate-50 border border-slate-200 text-xs sm:text-sm px-3.5 py-2.5 rounded-xl outline-none focus:border-indigo-500 focus:bg-white text-slate-800 transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Đường dẫn rút gọn (Slug)
                </label>
                <input
                  type="text"
                  maxLength={120}
                  disabled={busy}
                  value={formData.slug}
                  onChange={(e) => setFormData({ ...formData, slug: e.target.value })}
                  placeholder="VD: may-tinh-bang (tự sinh nếu để trống)"
                  className="w-full bg-slate-50 border border-slate-200 text-xs sm:text-sm px-3.5 py-2.5 rounded-xl outline-none focus:border-indigo-500 focus:bg-white text-slate-800 font-mono transition-all"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={formData.isActive}
                  onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })}
                />
                <span>Hiển thị ngay trên cửa hàng</span>
              </label>

              {formError && (
                <p role="alert" className="text-xs text-rose-700 bg-rose-50 rounded-xl p-3">
                  {formError}
                </p>
              )}

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setIsAddOpen(false)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-semibold shadow-md transition-all cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'Đang tạo...' : 'Tạo danh mục'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* MODAL SỬA DANH MỤC */}
      {editingCategory && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget && !busy) setEditingCategory(null); }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="edit-category-title"
            className="w-full max-w-md max-h-[90vh] overflow-y-auto bg-white rounded-3xl shadow-2xl border border-slate-200 p-6 sm:p-8 space-y-5"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
              <h3 id="edit-category-title" className="text-base font-extrabold text-slate-900 flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-indigo-50 flex items-center justify-center text-indigo-600">
                  <Edit2 className="w-4 h-4" />
                </div>
                Chỉnh sửa danh mục #{editingCategory.id}
              </h3>
              <button
                type="button"
                disabled={busy}
                onClick={() => setEditingCategory(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded-xl cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleEditSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tên danh mục *
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  disabled={busy}
                  value={editingCategory.name}
                  onChange={(e) => setEditingCategory({ ...editingCategory, name: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 text-xs sm:text-sm px-3.5 py-2.5 rounded-xl outline-none focus:border-indigo-500 focus:bg-white text-slate-800 transition-all"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Slug *
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  disabled={busy}
                  value={editingCategory.slug}
                  onChange={(e) => setEditingCategory({ ...editingCategory, slug: e.target.value })}
                  className="w-full bg-slate-50 border border-slate-200 text-xs sm:text-sm px-3.5 py-2.5 rounded-xl outline-none focus:border-indigo-500 focus:bg-white text-slate-800 font-mono transition-all"
                />
              </div>

              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={!!editingCategory.isActive}
                  onChange={(e) => setEditingCategory({ ...editingCategory, isActive: e.target.checked })}
                />
                <span>Đang hoạt động (hiển thị trên cửa hàng)</span>
              </label>

              {editError && (
                <p role="alert" className="text-xs text-rose-700 bg-rose-50 rounded-xl p-3">
                  {editError}
                </p>
              )}

              <div className="pt-2 flex items-center justify-end gap-2.5">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setEditingCategory(null)}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-indigo-600 to-violet-600 text-white text-xs font-semibold shadow-md transition-all cursor-pointer disabled:opacity-50"
                >
                  {busy ? 'Đang lưu...' : 'Lưu thay đổi'}
                </button>
              </div>
            </form>
          </section>
        </div>
      )}

      {/* MODAL XÓA DANH MỤC */}
      {deletingCategory && (
        <div
          onClick={(e) => { if (e.target === e.currentTarget && !busy) setDeletingCategory(null); }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4"
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-category-title"
            className="w-full max-w-sm bg-white rounded-3xl shadow-2xl border border-slate-200 p-6 text-center space-y-4"
          >
            <div className="w-12 h-12 rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
              <Trash2 className="w-6 h-6" />
            </div>
            <h3 id="delete-category-title" className="text-base font-extrabold text-slate-900">
              Xóa danh mục &quot;{deletingCategory.name}&quot;?
            </h3>
            <p className="text-xs text-slate-500 leading-relaxed">
              Chỉ xóa được danh mục chưa có sản phẩm nào. Nếu danh mục đang chứa sản phẩm, bạn có thể chọn tạm ẩn thay vì xóa.
            </p>

            {deleteError && (
              <div role="alert" className="rounded-xl bg-rose-50 p-3 text-xs text-rose-700 space-y-2 text-left">
                <p>{deleteError}</p>
                {deletingCategory.isActive && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      const target = deletingCategory;
                      setDeletingCategory(null);
                      await handleToggleActive(target);
                    }}
                    className="font-semibold underline text-indigo-700 cursor-pointer"
                  >
                    Tạm ẩn danh mục này thay vì xóa
                  </button>
                )}
              </div>
            )}

            <div className="flex items-center justify-center gap-3 pt-2">
              <button
                type="button"
                disabled={busy}
                onClick={() => setDeletingCategory(null)}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Hủy bỏ
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleDeleteConfirm}
                className="px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition-all cursor-pointer shadow-md shadow-rose-500/20 disabled:opacity-50"
              >
                {busy ? 'Đang xóa...' : 'Xác nhận xóa'}
              </button>
            </div>
          </section>
        </div>
      )}
    </motion.div>
  );
}

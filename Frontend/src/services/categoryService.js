import { apiRequest } from './api';
import { CATEGORIES as INITIAL_CATEGORIES } from '../data/mockData';

function normalizeCategory(c) {
  if (!c || !Number.isInteger(c.id) || typeof c.name !== 'string' || typeof c.slug !== 'string') {
    throw new Error('Dữ liệu danh mục không hợp lệ.');
  }
  return {
    id: c.id,
    name: c.name,
    slug: c.slug,
    parentId: c.parentId ?? c.parent_id ?? null,
    imageUrl: c.imageUrl ?? c.image_url ?? null,
    isActive: c.isActive !== undefined ? c.isActive : (c.is_active !== undefined ? c.is_active : true),
    createdAt: c.createdAt || c.created_at || null,
    description: c.description || `Danh mục ${c.name} chính hãng`,
    icon: c.icon || null,
  };
}

function extractList(data) {
  if (Array.isArray(data)) return data;
  if (data && Array.isArray(data.categories)) return data.categories;
  if (data && Array.isArray(data.data)) return data.data;
  return null;
}

export const categoryService = {
  async getCategories() {
    try {
      const data = await apiRequest('/categories', { method: 'GET' });
      const list = extractList(data);
      if (list) return list.map(normalizeCategory);
      return INITIAL_CATEGORIES;
    } catch (err) {
      console.warn('Backend chưa sẵn sàng hoặc lỗi /api/categories, sử dụng danh mục dự phòng:', err.message);
      return INITIAL_CATEGORIES;
    }
  },

  async getAdminCategories() {
    const data = await apiRequest('/categories', { method: 'GET' });
    const list = extractList(data);
    if (!list) throw new Error('Danh sách danh mục không hợp lệ.');
    return list.map(normalizeCategory);
  },

  async createCategory(categoryData) {
    const created = await apiRequest('/categories', {
      method: 'POST',
      body: {
        name: String(categoryData.name ?? '').trim(),
        slug: String(categoryData.slug ?? '').trim() || undefined,
        isActive: categoryData.isActive !== undefined ? Boolean(categoryData.isActive) : true,
      },
    });
    return normalizeCategory(created);
  },

  async updateCategory(id, categoryData) {
    const updated = await apiRequest(`/categories/${id}`, {
      method: 'PUT',
      body: {
        name: String(categoryData.name ?? '').trim(),
        slug: String(categoryData.slug ?? '').trim() || undefined,
        isActive: categoryData.isActive !== undefined ? Boolean(categoryData.isActive) : true,
      },
    });
    return normalizeCategory(updated);
  },

  async toggleCategoryActive(id, active) {
    const updated = await apiRequest(`/categories/${id}/active`, {
      method: 'PATCH',
      body: { active: Boolean(active) },
    });
    return normalizeCategory(updated);
  },

  async deleteCategory(id) {
    await apiRequest(`/categories/${id}`, { method: 'DELETE' });
  },
};

export default categoryService;

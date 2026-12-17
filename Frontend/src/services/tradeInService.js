import { apiRequest } from './api';
import {
  TRADE_IN_STATUSES,
  normalizeTradeIn,
  normalizeTradeInPage,
  tradeInPayload,
} from './tradeInModel';

export const tradeInService = {
  async create(form) {
    const body = tradeInPayload(form);
    const data = await apiRequest('/trade-in-requests', {
      method: 'POST',
      body,
    });
    const saved = normalizeTradeIn(data);
    if (saved.status !== 'PENDING') {
      throw new Error('Chưa xác nhận được yêu cầu. Vui lòng kiểm tra trước khi gửi lại.');
    }
    return saved;
  },

  async getMyRequests(page = 1) {
    if (!Number.isInteger(page) || page < 1) {
      throw new Error('Trang không hợp lệ.');
    }
    const data = await apiRequest(`/trade-in-requests/my?page=${page}`, { method: 'GET' });
    return normalizeTradeInPage(data);
  },

  async getAdminRequests(page = 1) {
    if (!Number.isInteger(page) || page < 1) {
      throw new Error('Trang không hợp lệ.');
    }
    const data = await apiRequest(`/admin/trade-in-requests?page=${page}`, { method: 'GET' });
    return normalizeTradeInPage(data);
  },

  async updateAdminRequest(id, { status, adminNote = '' }) {
    if (!Object.hasOwn(TRADE_IN_STATUSES, status)) {
      throw new Error('Trạng thái yêu cầu không hợp lệ.');
    }
    const data = await apiRequest(`/admin/trade-in-requests/${id}`, {
      method: 'PATCH',
      body: { status, adminNote: String(adminNote ?? '').trim() },
    });
    const updated = normalizeTradeIn(data);
    if (updated.id !== id || updated.status !== status) {
      throw new Error('Chưa xác nhận được thay đổi. Hãy tải lại để kiểm tra.');
    }
    return updated;
  },
};

export default tradeInService;

import { apiRequest } from './api';

/**
 * Notification Service
 * Khớp chuẩn 100% với Router /notifications của Backend:
 * - GET   /notifications          : Lấy danh sách thông báo
 * - PATCH /notifications/{id}/read: Đánh dấu đã đọc 1 thông báo
 * - PATCH /notifications/read-all : Đánh dấu đọc tất cả thông báo
 */

export const notificationService = {
  /**
   * Lấy danh sách thông báo
   * GET /notifications
   */
  async getNotifications() {
    const data = await apiRequest('/notifications', { method: 'GET' });
    if (Array.isArray(data)) return data;
    if (data && Array.isArray(data.notifications)) return data.notifications;
    throw new Error('Dữ liệu thông báo không hợp lệ.');
  },

  /**
   * Đánh dấu 1 thông báo là đã đọc
   * PATCH /notifications/{id}/read
   * @param {string|number} id
   */
  async markAsRead(id) {
    return await apiRequest(`/notifications/${id}/read`, {
      method: 'PATCH',
    });
  },

  /**
   * Đánh dấu tất cả thông báo là đã đọc
   * PATCH /notifications/read-all
   */
  async markAllAsRead() {
    return await apiRequest('/notifications/read-all', {
      method: 'PATCH',
    });
  },
};

export default notificationService;

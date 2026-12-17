import { apiRequest } from './api';
import {
  normalizeActiveVouchers,
  normalizeVoucherCode,
  normalizeVoucherPreview,
} from './voucherModel';

export const voucherService = {
  async getActiveVouchers() {
    const data = await apiRequest('/vouchers/active', { method: 'GET' });
    return normalizeActiveVouchers(data);
  },

  async previewVoucher(rawCode, subtotal) {
    const code = normalizeVoucherCode(rawCode);
    const numericSubtotal = Number(subtotal);
    if (!Number.isFinite(numericSubtotal) || numericSubtotal < 0) {
      throw new Error('Giá trị tạm tính giỏ hàng không hợp lệ.');
    }
    const data = await apiRequest('/vouchers/preview', {
      method: 'POST',
      body: { code, subtotal: numericSubtotal },
    });
    return normalizeVoucherPreview(data, numericSubtotal);
  },
};

export default voucherService;

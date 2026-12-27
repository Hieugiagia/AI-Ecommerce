const endpoint = '/admin/payments/reconciliation';

export const reasons = {
  NOT_STARTED: 'Chưa mở thanh toán',
  DISABLED: 'Cổng chưa sẵn sàng',
  OVERDUE: 'Đã chờ hơn 24 giờ',
  REVIEW: 'Cần kiểm tra thủ công',
  PENDING: 'Đang chờ thanh toán',
};

const outcomes = {
  SUCCESS: 'Đã xác nhận thanh toán.',
  FAILED: 'Giao dịch thất bại. Đơn đã hủy và hàng đã được hoàn kho.',
  CANCELLED: 'Giao dịch đã hủy hoặc hết hạn. Hàng đã được hoàn kho.',
  REVIEW: 'Chưa xác minh được giao dịch. Hãy kiểm tra trên cổng thanh toán trước khi xử lý.',
  PENDING: 'Cổng thanh toán chưa xác nhận kết quả cuối cùng.',
  SKIPPED: 'Đơn vừa được kiểm tra hoặc đã đổi trạng thái. Nếu vẫn chờ, thử lại sau 45 giây.',
};

export async function loadQueue(request, page, signal) {
  const data = await request(endpoint + '?page=' + page, { signal });
  if (!Array.isArray(data?.items) || !Number.isSafeInteger(data.total) || data.total < data.items.length
      || typeof data.automatic !== 'boolean' || data.items.some(row =>
        !row?.orderCode || typeof row.orderCode !== 'string' || !['MOMO', 'PAYOS'].includes(row.method)
        || !Number.isSafeInteger(row.amount) || row.amount <= 0 || !Object.hasOwn(reasons, row.reason)
        || typeof row.canCheck !== 'boolean')) {
    throw new Error('Dữ liệu đối soát chưa hợp lệ.');
  }
  return data;
}

export async function checkPayment(request, code) {
  const result = await request(endpoint + '/' + encodeURIComponent(code) + '/check', { method: 'POST' });
  if (result?.orderCode !== code || !Object.hasOwn(outcomes, result.outcome)) {
    throw new Error('Chưa xác minh được kết quả cho đơn này. Vui lòng tải lại danh sách.');
  }
  return outcomes[result.outcome];
}

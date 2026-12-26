export const TRADE_IN_STATUSES = {
  PENDING: 'Chờ xử lý',
  CONTACTED: 'Đã liên hệ',
  COMPLETED: 'Đã hoàn tất',
  CANCELLED: 'Đã hủy',
};

export function tradeInPayload(form) {
  const device = String(form?.device ?? '').trim();
  const condition = String(form?.condition ?? '').trim();
  const name = String(form?.name ?? '').trim();
  const phone = String(form?.phone ?? '').trim();

  if (!device || device.length > 150) {
    throw new Error('Vui lòng nhập tên thiết bị (tối đa 150 ký tự).');
  }
  if (!condition || condition.length > 1000) {
    throw new Error('Vui lòng mô tả tình trạng thiết bị (tối đa 1000 ký tự).');
  }
  if (!name || name.length > 100) {
    throw new Error('Vui lòng nhập họ tên liên hệ (tối đa 100 ký tự).');
  }
  if (!/^\+?[0-9]{8,15}$/.test(phone)) {
    throw new Error('Số điện thoại gồm 8–15 chữ số, có thể bắt đầu bằng +.');
  }

  return { device, condition, name, phone };
}

export function normalizeTradeIn(row) {
  if (!row || !Number.isInteger(row.id) || row.id < 1 || typeof row.device !== 'string'
      || !Object.hasOwn(TRADE_IN_STATUSES, row.status)) {
    throw new Error('Dữ liệu yêu cầu thu cũ không hợp lệ.');
  }
  return {
    id: row.id,
    device: row.device,
    condition: String(row.condition ?? ''),
    name: String(row.name ?? ''),
    phone: String(row.phone ?? ''),
    status: row.status,
    adminNote: row.adminNote ? String(row.adminNote) : '',
    createdAt: row.createdAt || null,
    updatedAt: row.updatedAt || null,
  };
}

export function normalizeTradeInPage(data) {
  if (!data || !Array.isArray(data.requests) || !Number.isInteger(data.total) || data.total < 0
      || !Number.isInteger(data.page) || data.page < 1 || !Number.isInteger(data.totalPages) || data.totalPages < 0) {
    throw new Error('Danh sách yêu cầu thu cũ không hợp lệ.');
  }
  return {
    requests: data.requests.map(normalizeTradeIn),
    total: data.total,
    page: data.page,
    totalPages: data.totalPages,
  };
}

const CODE_PATTERN = /^[A-Z0-9_-]{1,40}$/;

export function normalizeVoucherCode(rawCode) {
  const code = String(rawCode ?? '').trim().toUpperCase();
  if (!code) throw new Error('Vui lòng nhập mã giảm giá.');
  if (!CODE_PATTERN.test(code)) {
    throw new Error('Mã giảm giá chỉ gồm chữ, số, dấu gạch ngang hoặc gạch dưới.');
  }
  return code;
}

function moneyValue(value, label, { allowZero = true } = {}) {
  if (value === null || value === undefined || value === '' || !Number.isFinite(Number(value))) {
    throw new Error(`Dữ liệu ${label} không hợp lệ.`);
  }
  const num = Number(value);
  if (allowZero ? num < 0 : num <= 0) {
    throw new Error(`Dữ liệu ${label} không hợp lệ.`);
  }
  return num;
}

export function normalizeVoucherPreview(data, subtotal) {
  if (!data || typeof data.code !== 'string' || !CODE_PATTERN.test(data.code)) {
    throw new Error('Phản hồi mã giảm giá không hợp lệ.');
  }
  const discountAmount = moneyValue(data.discountAmount, 'số tiền giảm');
  const voucherDiscountAmount = data.voucherDiscountAmount == null
    ? discountAmount
    : moneyValue(data.voucherDiscountAmount, 'mức giảm của mã', { allowZero: false });
  const minimumOrder = moneyValue(data.minimumOrder, 'đơn tối thiểu');
  const safeSubtotal = Number(subtotal);
  if (!Number.isFinite(safeSubtotal) || safeSubtotal < 0 || discountAmount > safeSubtotal) {
    throw new Error('Số tiền giảm không khớp với giá trị giỏ hàng.');
  }
  const remainingUses = data.remainingUses == null ? null : Number(data.remainingUses);
  if (remainingUses !== null && (!Number.isInteger(remainingUses) || remainingUses < 0)) {
    throw new Error('Lượt sử dụng còn lại không hợp lệ.');
  }
  return {
    code: data.code,
    discountAmount,
    voucherDiscountAmount,
    minimumOrder,
    startsAt: data.startsAt || null,
    endsAt: data.endsAt || null,
    usageLimit: Number.isInteger(data.usageLimit) ? data.usageLimit : null,
    usedCount: Number.isInteger(data.usedCount) ? data.usedCount : null,
    remainingUses,
  };
}

export function normalizeActiveVouchers(data) {
  const list = Array.isArray(data) ? data : data?.vouchers;
  if (!Array.isArray(list)) {
    throw new Error('Danh sách mã giảm giá không hợp lệ.');
  }
  return list.map((row) => {
    if (!row || !Number.isInteger(row.id) || typeof row.code !== 'string' || !CODE_PATTERN.test(row.code)) {
      throw new Error('Thông tin mã giảm giá không hợp lệ.');
    }
    const discountAmount = moneyValue(row.discountAmount, 'số tiền giảm', { allowZero: false });
    const minimumOrder = moneyValue(row.minimumOrder, 'đơn tối thiểu');
    const usageLimit = Number(row.usageLimit);
    const usedCount = Number(row.usedCount);
    if (!Number.isInteger(usageLimit) || usageLimit < 1 || !Number.isInteger(usedCount) || usedCount < 0) {
      throw new Error('Lượt sử dụng mã giảm giá không hợp lệ.');
    }
    const remainingUses = row.remainingUses == null
      ? Math.max(0, usageLimit - usedCount)
      : Number(row.remainingUses);
    return {
      id: row.id,
      code: row.code,
      discountAmount,
      minimumOrder,
      startsAt: row.startsAt || null,
      endsAt: row.endsAt || null,
      usageLimit,
      usedCount,
      remainingUses: Number.isInteger(remainingUses) ? remainingUses : Math.max(0, usageLimit - usedCount),
    };
  });
}

import { useEffect, useState } from 'react';
import { apiRequest } from '../../services/api';
import { formatDisplayDateTime } from '../../services/dateDisplay';

const initial = { code: '', discountAmount: '', minimumOrder: '', startsAt: '', endsAt: '', usageLimit: '' };
const money = value => new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(value);
function voucherStatus(row) {
  if (!row.active) return { label: 'Đã tắt', tone: 'bg-slate-100 text-slate-600' };
  const now = new Date();
  if (row.startsAt && new Date(row.startsAt) > now) return { label: 'Chưa bắt đầu', tone: 'bg-amber-50 text-amber-700' };
  if (row.endsAt && new Date(row.endsAt) < now) return { label: 'Hết hạn', tone: 'bg-rose-50 text-rose-700' };
  if (row.usedCount >= row.usageLimit) return { label: 'Hết lượt', tone: 'bg-rose-50 text-rose-700' };
  return { label: 'Đang hoạt động', tone: 'bg-emerald-50 text-emerald-700' };
}

export default function AdminVouchersPage() {
  const [form, setForm] = useState(initial);
  const [data, setData] = useState(null);
  const [page, setPage] = useState(1);
  const [refresh, setRefresh] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let active = true;
    apiRequest(`/admin/vouchers?page=${page}`).then(result => {
      if (!Array.isArray(result?.vouchers) || !Number.isInteger(result.totalPages)) throw new Error('Dữ liệu mã giảm giá không hợp lệ.');
      if (active) setData(result);
    }).catch(err => { if (active) { setData(null); setError(err.message || 'Không tải được mã giảm giá.'); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [page, refresh]);
  function loadPage(nextPage = page) {
    setLoading(true);
    setError('');
    setPage(nextPage);
    setRefresh(n => n + 1);
  }
  function change(event) { setForm(previous => ({ ...previous, [event.target.name]: event.target.value })); }
  async function create(event) {
    event.preventDefault(); if (busy) return;
    const code = form.code.trim().toUpperCase();
    const discountAmount = Number(form.discountAmount), minimumOrder = Number(form.minimumOrder), usageLimit = Number(form.usageLimit);
    if (!/^[A-Z0-9_-]{1,40}$/.test(code) || !Number.isSafeInteger(discountAmount) || discountAmount < 1 || !Number.isSafeInteger(minimumOrder) || minimumOrder < 0 || !Number.isSafeInteger(usageLimit) || usageLimit < 1 || !form.startsAt || !form.endsAt || form.endsAt <= form.startsAt) { setError('Kiểm tra mã, số tiền, số lượt và thời gian áp dụng.'); return; }
    setBusy(true); setError(''); setNotice('');
    try {
      const result = await apiRequest('/admin/vouchers', { method: 'POST', body: { code, discountAmount, minimumOrder, usageLimit, startsAt: form.startsAt, endsAt: form.endsAt } });
      if (!result || result.code !== code || !Number.isInteger(result.id)) throw new Error('Chưa xác nhận được kết quả. Hãy tải lại danh sách để kiểm tra.');
      setForm(initial); loadPage(1); setNotice('Đã tạo mã ' + code + '.');
    } catch (err) { setError(err.message || 'Chưa tạo được mã. Hãy kiểm tra danh sách trước khi thử lại.'); }
    finally { setBusy(false); }
  }
  async function toggle(row) {
    if (busy) return; setBusy(true); setError(''); setNotice('');
    try {
      const result = await apiRequest(`/admin/vouchers/${row.id}/active`, { method: 'PATCH', body: { active: !row.active } });
      if (result?.id !== row.id || result.active !== !row.active) throw new Error('Chưa xác nhận được thay đổi. Hãy tải lại danh sách.');
      loadPage();
    } catch (err) { setError(err.message || 'Không cập nhật được mã.'); }
    finally { setBusy(false); }
  }
  return <section className="space-y-6"><header><h1 className="text-2xl font-bold">Mã giảm giá</h1><p className="mt-2 text-slate-600">Tạo mã giảm tiền cố định và quản lý thời gian, lượt sử dụng.</p></header>
    <form onSubmit={create} className="grid gap-4 rounded-2xl border bg-white p-6 sm:grid-cols-2"><h2 className="font-bold sm:col-span-2">Tạo mã mới</h2>
      {[['code','Mã giảm giá','text'],['discountAmount','Số tiền giảm (đ)','number'],['minimumOrder','Đơn tối thiểu (đ)','number'],['usageLimit','Số lượt sử dụng','number'],['startsAt','Bắt đầu','datetime-local'],['endsAt','Kết thúc','datetime-local']].map(([name,label,type]) => <label key={name} className="space-y-1"><span className="block text-sm font-semibold">{label}</span><input required name={name} type={type} value={form[name]} onChange={change} min={type === 'number' ? (name === 'minimumOrder' ? 0 : 1) : undefined} step={type === 'number' ? 1 : undefined} maxLength={name === 'code' ? 40 : undefined} className="w-full rounded-xl border p-3" /></label>)}
      <button disabled={busy} className="rounded-xl bg-orange-700 px-5 py-3 font-semibold text-white disabled:opacity-50 sm:col-span-2">{busy ? 'Đang xử lý...' : 'Tạo mã'}</button>
    </form>
    {error && <p role="alert" className="rounded-xl bg-rose-50 p-4 text-rose-700">{error}</p>}{notice && <p role="status" className="text-emerald-700">{notice}</p>}
    <div className="rounded-2xl border bg-white p-6"><h2 className="mb-4 font-bold">Danh sách mã</h2>{loading ? <p>Đang tải...</p> : !data ? <button onClick={() => loadPage()} className="underline">Thử lại</button> : <div className="space-y-4">{!data.vouchers.length && <p>Chưa có mã giảm giá.</p>}{data.vouchers.map(row => { const badge = voucherStatus(row); return <article key={row.id} className="flex flex-wrap items-center justify-between gap-4 border-b pb-4"><div><div className="flex flex-wrap items-center gap-2"><strong className="font-mono">{row.code}</strong><span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.tone}`}>{badge.label}</span></div><p className="text-sm text-slate-600">Giảm {money(row.discountAmount)} · Đơn từ {money(row.minimumOrder)}</p><p className="text-sm text-slate-500">Đã dùng {row.usedCount}/{row.usageLimit} · {formatDisplayDateTime(row.startsAt)} – {formatDisplayDateTime(row.endsAt)}</p></div><button disabled={busy} onClick={() => toggle(row)} className="rounded-xl border px-4 py-2 disabled:opacity-50">{row.active ? 'Tắt mã' : 'Bật mã'}</button></article>; })}{data.totalPages > 1 && <div className="flex gap-4"><button disabled={page <= 1} onClick={() => loadPage(page - 1)} className="underline disabled:opacity-40">Trước</button><span>Trang {page}/{data.totalPages}</span><button disabled={page >= data.totalPages} onClick={() => loadPage(page + 1)} className="underline disabled:opacity-40">Sau</button></div>}</div>}</div>
  </section>;
}

import { useEffect, useState } from 'react';
import { apiRequest } from '../../services/api';
import { formatDisplayDateTime } from '../../services/dateDisplay';
import { createRequestId } from '../../services/requestId';
import { productService } from '../../services/productService';
import { exportRevenue, periodLabel } from '../../services/revenue';
import '../../styles/operations.css';

const money = value => Number(value).toLocaleString('vi-VN') + ' ₫';
const pageSize = 20;

function useRows(url, version = 0) {
  const [state, setState] = useState({});
  const [retry, setRetry] = useState(0);
  const key = JSON.stringify([url, version, retry]);
  useEffect(() => {
    let active = true;
    const load = async () => {
      if (url.startsWith('/admin/products?')) {
        const data = await productService.getAdminProducts(Object.fromEntries(new URLSearchParams(url.split('?')[1])));
        return { rows: data.products, total: data.total };
      }
      const result = await apiRequest(url);
      return Array.isArray(result) ? { rows: result, total: result.length } : result;
    };
    const id = setTimeout(() => {
      load().then(data => {
        if (!Array.isArray(data?.rows)) throw new Error('Dữ liệu không hợp lệ.');
        if (active) setState({ key, ...data });
      }).catch(error => { if (active) setState({ key, error: error.message }); });
    }, 200);
    return () => { active = false; clearTimeout(id); };
  }, [key, url]);
  const ready = state.key === key;
  const rows = ready ? state.rows || [] : [];
  const message = !ready ? <p role="status">Đang tải…</p> : state.error
    ? <p role="alert">{state.error} <button onClick={() => setRetry(n => n+1)}>Thử lại</button></p>
    : rows.length ? null : <p>Không có dữ liệu phù hợp.</p>;
  return { rows, total: ready ? state.total : 0, message };
}

function Pager({ page, total, jump }) {
  const last = Math.max(1,Math.ceil(total/pageSize));
  return (page > 1 || last > 1) && <div className="ops-tools">
    <button disabled={page===1} onClick={()=>jump(page-1)}>Trước</button>
    <span>Trang {page} / {last}</span>
    <button disabled={page>=last} onClick={()=>jump(page+1)}>Sau</button>
  </div>;
}

export function RevenuePage() {
  const [filters, set] = useState({ period:'MONTH', from:'', to:'' });
  const {period,from,to} = filters;
  const query = new URLSearchParams({period});
  if (from) query.set('from',from);
  if (to) query.set('to',to);
  const {rows,message} = useRows('/admin/revenue?' + query);
  const sum = field => rows.reduce((n,r)=>n+Number(r[field]),0);
  const max = Math.max(1,...rows.map(r=>Number(r.revenue)));
  return <section className="ops">
    <h1>Báo cáo doanh thu</h1>
    <p>Đơn đã giao và thanh toán thành công, nhóm theo ngày đặt. Doanh thu đã trừ giảm giá và không gồm vận chuyển. Bao gồm cả đơn thử nghiệm trong cơ sở dữ liệu.</p>
    <div className="ops-tools">
      <label>Thống kê theo<select value={period} onChange={e=>set({...filters,period:e.target.value})}>
        <option value="DAY">Ngày</option><option value="MONTH">Tháng</option><option value="YEAR">Năm</option>
      </select></label>
      <label>Từ ngày<input type="date" value={from} max={to} onChange={e=>set({...filters,from:e.target.value})}/></label>
      <label>Đến ngày<input type="date" value={to} min={from} onChange={e=>set({...filters,to:e.target.value})}/></label>
      <button onClick={()=>set({...filters,from:'',to:''})}>Toàn thời gian</button>
      <button className="primary" disabled={!rows.length} onClick={()=>exportRevenue(rows,period)}>Xuất Excel (.xml)</button>
    </div>
    {message || <>
      <div className="ops-summary"><div>Doanh thu<strong>{money(sum('revenue'))}</strong></div>
        <div>Đơn hoàn tất<strong>{sum('orders')}</strong></div><div>Tổng thu<strong>{money(sum('collected'))}</strong></div></div>
      <div className="ops-scroll"><table><thead><tr>{['Kỳ','Đơn','Giảm giá','Vận chuyển','Doanh thu','Tổng thu'].map(h=><th key={h}>{h}</th>)}</tr></thead>
        <tbody>{rows.map(r=><tr key={r.period}><td>{periodLabel(r.period,period)}</td><td>{r.orders}</td>
          <td>{money(r.discount)}</td><td>{money(r.shipping)}</td><td><b>{money(r.revenue)}</b>
          <div className="ops-bar" style={{width:(100*r.revenue/max)+'%'}}/></td><td>{money(r.collected)}</td></tr>)}</tbody>
      </table></div>
    </>}
  </section>;
}

export function ReviewsPage() {
  const [filters,set] = useState({page:1,q:'',hidden:''});
  const [busy,lock] = useState(false);
  const [error,fail] = useState('');
  const [version,reload] = useState(0);
  const {rows,total,message} = useRows('/admin/reviews?'+new URLSearchParams(filters), version);
  async function moderate(row) {
    if (busy || !window.confirm((row.hidden?'Hiện lại':'Ẩn')+' nhận xét của '+row.author+'?')) return;
    lock(true); fail('');
    try {
      await apiRequest('/admin/reviews/'+row.id,{method:'PATCH',body:{hidden:!row.hidden}});
      if (filters.hidden && rows.length===1 && filters.page>1) set({...filters,page:filters.page-1});
      reload(n=>n+1);
    } catch (e) { fail(e.message); } finally { lock(false); }
  }
  return <section className="ops">
    <h1>Đánh giá sản phẩm</h1><p>Đánh giá ẩn sẽ được giữ lại và loại khỏi điểm trung bình công khai.</p>
    <div className="ops-tools">
      <input aria-label="Tìm đánh giá" maxLength={200} placeholder="Tên sản phẩm, người viết, nội dung" value={filters.q} disabled={busy}
        onChange={e=>set({...filters,page:1,q:e.target.value})}/>
      <select aria-label="Hiển thị" value={filters.hidden} disabled={busy} onChange={e=>set({...filters,page:1,hidden:e.target.value})}>
        <option value="">Tất cả</option><option value="false">Công khai</option><option value="true">Đã ẩn</option>
      </select>
    </div>
    {error && <p role="alert">{error}</p>}{message}
    {rows.map(row=><article key={row.id} className="ops-row">
      <div><strong>{row.name}</strong><p>{row.author} · {formatDisplayDateTime(row.created_at)} · {row.hidden?'Đã ẩn':'Công khai'}</p>
        <b className="text-orange-700">{row.rating} ★</b> {row.comment}</div>
      <button disabled={busy} onClick={()=>moderate(row)}>{row.hidden?'Hiện lại':'Ẩn đánh giá'}</button>
    </article>)}
    <Pager page={filters.page} total={total} jump={page=>{if (!busy) set({...filters,page});}}/>
  </section>;
}

function Ledger({ product, close, refresh }) {
  const [page,jump] = useState(1);
  const [version,reload] = useState(0);
  const [busy,lock] = useState(false);
  const [notice,notify] = useState('');
  const [error,fail] = useState('');
  const [receipt,set] = useState(()=>({quantity:'',note:'',requestId:createRequestId()}));
  const url = '/admin/inventory/'+product.id;
  const {rows,total,message} = useRows(url+'?page='+page,version);
  function edit(key,value) {
    set({...receipt,[key]:value,requestId:createRequestId()});
    fail(''); notify('');
  }
  async function receive(event) {
    event.preventDefault();
    if (busy || !window.confirm('Nhập thêm '+receipt.quantity+' sản phẩm '+product.name+'?')) return;
    lock(true); fail(''); notify('');
    try {
      const result = await apiRequest(url,{method:'POST',body:{...receipt,quantity:Number(receipt.quantity)}});
      if (!Number.isInteger(result?.stock)) throw new Error('Chưa xác nhận được tồn kho.');
      notify((result.duplicate?'Phiếu đã được ghi trước đó.':'Đã nhập kho.')+' Tồn sau nhập: '+result.stock);
      set({quantity:'',note:'',requestId:createRequestId()});
      jump(1); reload(n=>n+1); refresh();
    } catch(e) {
      fail(e.message+' Kiểm tra lịch sử trước khi tạo phiếu mới. Thử lại nguyên nội dung để dùng lại mã phiếu.');
      reload(n=>n+1);
    } finally { lock(false); }
  }
  return <>
    <button disabled={busy} onClick={close}>← Danh sách kho</button>
    <h2>#{product.id} · {product.name}</h2>
    <form className="ops-tools" onSubmit={receive}>
      <label>Số lượng nhập<input required disabled={busy} type="number" min="1" max="1000000" value={receipt.quantity} onChange={e=>edit('quantity',e.target.value)}/></label>
      <label>Ghi chú nhập kho<input required disabled={busy} maxLength={250} value={receipt.note} onChange={e=>edit('note',e.target.value)} placeholder="Nhà cung cấp, số phiếu…"/></label>
      <button className="primary" disabled={busy || !receipt.note.trim()}>Nhập kho</button>
    </form>
    {notice && <p role="status">{notice}</p>}{error && <p role="alert">{error}</p>}
    <h2>Lịch sử biến động</h2>
    {message || <div className="ops-scroll"><table><thead><tr><th>Thời điểm</th><th>Trước</th><th>Thay đổi</th><th>Sau</th><th>Ghi chú</th><th>Người nhập</th></tr></thead>
      <tbody>{rows.map(r=><tr key={r.id}><td>{formatDisplayDateTime(r.created_at)}</td><td>{r.previous_stock}</td>
        <td>{r.stock>r.previous_stock?'+':''}{r.stock-r.previous_stock}</td><td>{r.stock}</td><td>{r.note}</td><td>{r.actor||'—'}</td></tr>)}</tbody></table></div>}
    <Pager page={page} total={total} jump={jump}/>
  </>;
}

export function InventoryPage() {
  const [filters,set] = useState({q:'',page:1,limit:pageSize});
  const [selected,select] = useState(null);
  const [version,reload] = useState(0);
  const {rows,total,message} = useRows('/admin/products?'+new URLSearchParams(filters),version);
  return <section className="ops"><h1>Nhập hàng và tồn kho</h1>
    {selected ? <Ledger product={selected} close={()=>select(null)} refresh={()=>reload(n=>n+1)}/> : <>
      <div className="ops-tools">
        <input placeholder="Tìm theo tên sản phẩm" aria-label="Tên sản phẩm" value={filters.q} onChange={e=>set({...filters,page:1,q:e.target.value})}/>
        <label><input type="checkbox" checked={filters.maxStock===5} onChange={e=>set({...filters,page:1,maxStock:e.target.checked?5:''})}/> Tồn từ 5 trở xuống</label>
      </div>
      {message || <div className="ops-scroll"><table><thead><tr><th>ID</th><th>Sản phẩm</th><th>Tồn kho</th><th>Thao tác</th></tr></thead>
        <tbody>{rows.map(r=><tr key={r.id}><td>#{r.id}</td><td>{r.name}</td><td>{r.stock}</td>
          <td><button onClick={()=>select(r)}>Nhập / Lịch sử</button></td></tr>)}</tbody></table></div>}
      <Pager page={filters.page} total={total} jump={page=>set({...filters,page})}/>
    </>}
  </section>;
}

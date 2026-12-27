import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { productService } from '../services/productService';
import { productSpecs } from '../services/productOptionsService';

export default function ComparePage() {
  const [params,setParams] = useSearchParams();
  const ids = [...new Set((params.get('ids')||'').split(',').map(Number)
    .filter(id=>Number.isSafeInteger(id)&&id>0))].slice(0,4);
  const [query,setQuery] = useState('');
  const [list,setList] = useState({});
  const [different,filter] = useState(false);
  const [state,setState] = useState({});
  const [retry,reload] = useState(0);
  const key = ids.join(',');
  useEffect(()=>{
    if (!key) return;
    let active = true;
    Promise.all(key.split(',').map(async id=>{
      try {
        const product = await productService.getProductById(id);
        if (!product) return {id:Number(id),error:'Sản phẩm không còn hiển thị'};
        const specs = await productSpecs(product);
        return {...product,specs};
      } catch { return {id:Number(id),error:'Không tải được sản phẩm hoặc thông số'}; }
    })).then(items=>{ if(active) setState({key,items}); });
    return ()=>{active=false;};
  },[key,retry]);
  const term = query.trim();
  useEffect(()=>{
    if (!term) return;
    let active=true;
    const timer=setTimeout(()=>{
      productService.getProducts({q:term,limit:8}).then(result=>{
        if(active) setList({term,items:result.products});
      }).catch(e=>{if(active)setList({term,error:e.message});});
    },300);
    return ()=>{clearTimeout(timer);active=false;};
  },[term]);
  const items = state.key===key ? state.items : [];
  const specKeys = [...new Set(items.flatMap(p=>Object.keys(p.specs||{})))];
  const rows = [
    ['Giá bán',items.map(p=>p.error?'—':p.price.toLocaleString('vi-VN')+' ₫')],
    ['Tình trạng',items.map(p=>p.error?'—':p.stock>0?'Còn hàng':'Hết hàng')],
    ...specKeys.map(k=>[k,items.map(p=>String(p.specs?.[k]??'—'))]),
  ].filter(([,values])=>!different || new Set(values).size>1);
  function change(next) {
    setQuery('');
    if(next.length<2)filter(false);
    setParams(next.length?{ids:next.join(',')}:{});
  }
  return <section className="store-container py-10 space-y-5">
    <h1 className="text-3xl font-bold">So sánh sản phẩm</h1>
    <p>Chọn tối đa 4 phiên bản. Bạn có thể chia sẻ đường dẫn để xem lại bảng so sánh.</p>
    {ids.length<4 && <div className="rounded-xl border border-slate-200 bg-white p-4">
      <input className="border rounded-lg w-full p-3" aria-label="Tìm sản phẩm so sánh" placeholder="Nhập tên sản phẩm cần thêm…" value={query} onChange={e=>setQuery(e.target.value)}/>
      {term && (list.term!==term?'Đang tìm…':list.error || (list.items.length?list.items.map(p=>
        <button key={p.id} disabled={ids.includes(p.id)} onClick={()=>change([...ids,p.id])}
          className="block text-left w-full py-3 border-b hover:text-orange-700 disabled:opacity-50">
          {p.name} · {p.price.toLocaleString('vi-VN')} ₫ {ids.includes(p.id)?'✓':'+ Thêm'}</button>):'Không thấy sản phẩm.'))}
    </div>}
    {key && !items.length && <p role="status">Đang tải thông số…</p>}
    {items.some(p=>p.error) && <button onClick={()=>reload(n=>n+1)} className="underline">Thử tải lại</button>}
    {items.length>1 && <label className="block"><input type="checkbox" checked={different} onChange={e=>filter(e.target.checked)}/> Chỉ xem khác biệt</label>}
    {!!items.length && <div className="overflow-x-auto bg-white rounded-xl border border-slate-200">
      <table className="text-left w-full"><thead><tr><th className="p-4">Phiên bản</th>{items.map(p=>
        <th key={p.id} className="min-w-56 p-4 align-top">{p.error || <Link to={'/product/'+p.id}>
          <img className="h-32 w-full object-contain mb-3" src={p.image} alt=""/>{p.name}</Link>}
          <button className="block mt-2 text-sm font-normal text-rose-700" onClick={()=>change(ids.filter(id=>id!==p.id))}>Bỏ chọn</button>
        </th>)}</tr></thead><tbody>{rows.map(([k,values],i)=>
          <tr className="border-t even:bg-slate-50" key={i}><th className="min-w-36 p-4">{k}</th>{values.map((value,j)=>
            <td className="p-4" key={items[j].id}>{value}</td>)}</tr>)}</tbody></table>
      {!rows.length && <p className="p-4">Không có khác biệt trong dữ liệu hiện có.</p>}
      {!specKeys.length && <p className="p-4">Chưa có thông số kỹ thuật cho các sản phẩm này.</p>}
    </div>}
  </section>;
}

import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { formatDisplayDateTime } from '../services/dateDisplay';
import { PAYMENT_METHODS, PAYMENT_STATUSES, ORDER_STATUSES } from '../services/orderModel';

const money = amount => amount == null ? '—' : Number(amount).toLocaleString('vi-VN') + ' ₫';

function Receipt({ order }) {
  return <main style={{font:'15px Arial, sans-serif',lineHeight:1.65,margin:'1cm',color:'#232c37'}}>
    <h2 style={{color:'#be471c'}}>Zentro Store</h2>
    <h1>Phiếu bán hàng</h1>
    <p>{order.orderCode} · {formatDisplayDateTime(order.createdAt)} · {ORDER_STATUSES[order.status]}</p>
    <p>{order.receiverName} · {order.receiverPhone}<br/>{order.shippingAddress}</p>
    <table cellPadding="8" style={{width:'100%',textAlign:'right',borderBlock:'1px solid #888'}}>
      <thead><tr><th align="left">Sản phẩm</th><th>SL</th><th>Đơn giá</th><th>Thành tiền</th></tr></thead>
      <tbody>{order.items.map((item,i)=><tr key={i} style={{breakInside:'avoid'}}>
        <td align="left">{item.name}</td><td>{item.quantity}</td><td>{money(item.price)}</td><td>{money(item.lineTotal)}</td>
      </tr>)}</tbody>
    </table>
    <div style={{textAlign:'right',breakInside:'avoid'}}>
      <p>Tiền hàng {money(order.subtotal)}<br/>Giảm giá {money(order.discountAmount)}<br/>Giao hàng {money(order.shippingFee)}</p>
      <h3>Tổng cộng {money(order.total)}</h3>
      <p>{PAYMENT_METHODS[order.paymentMethod]} · {PAYMENT_STATUSES[order.paymentStatus]}</p>
    </div>
    <small>Phiếu này không thay thế hóa đơn giá trị gia tăng.</small>
  </main>;
}

export default function InvoiceButton({ order }) {
  const [error,setError] = useState(false);
  function print() {
    const popup = window.open('', '_blank');
    setError(!popup);
    if (!popup) return;
    popup.opener = null;
    popup.document.title = 'Zentro - ' + order.orderCode;
    const root = createRoot(popup.document.body);
    flushSync(()=>root.render(<Receipt order={order}/>));
    popup.focus();
    popup.print();
  }
  return <div><button type="button" className="rounded-xl border px-4 py-2 text-sm font-semibold" onClick={print}>In / Lưu PDF</button>
    {error && <p role="alert">Hãy cho phép cửa sổ bật lên để in phiếu.</p>}</div>;
}

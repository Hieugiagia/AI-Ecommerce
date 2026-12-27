export function periodLabel(value, period) {
  const date = String(value).slice(0,10).split('-');
  return date.slice(0,period==='DAY'?3:period==='MONTH'?2:1).reverse().join('/');
}

// Native Excel XML Spreadsheet format. Only validated dates and numbers enter data cells.
export function workbook(rows, period) {
  const headers = ['Kỳ','Đơn hàng','Giảm giá','Phí giao hàng','Doanh thu','Tổng thu'];
  const cell = (value,type='String') => '<Cell><Data ss:Type="'+type+'">'+value+'</Data></Cell>';
  const body = rows.map(row=>{
    const label = periodLabel(row.period,period);
    if (!/^[0-9/]+$/.test(label)) throw new Error('Kỳ báo cáo không hợp lệ.');
    const values = [row.orders,row.discount,row.shipping,row.revenue,row.collected].map(Number);
    if (!values.every(Number.isFinite)) throw new Error('Số liệu không hợp lệ.');
    return '<Row>'+cell(label)+values.map(v=>cell(v,'Number')).join('')+'</Row>';
  });
  return '<?xml version="1.0" encoding="UTF-8"?><?mso-application progid="Excel.Sheet"?>'
    + '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">'
    + '<Worksheet ss:Name="Doanh thu Zentro"><Table><Column ss:Width="115" ss:Span="5"/><Row>'
    + headers.map(h=>cell(h)).join('')+'</Row>'+body.join('')+'</Table></Worksheet></Workbook>';
}

export function exportRevenue(rows,period) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([workbook(rows,period)],{type:'application/vnd.ms-excel'}));
  link.download = 'zentro-doanh-thu-'+period.toLowerCase()+'.xml';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}

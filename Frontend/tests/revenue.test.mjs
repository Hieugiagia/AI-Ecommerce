import test from 'node:test';
import assert from 'node:assert/strict';
import { periodLabel, workbook } from '../src/services/revenue.js';

const row = {period:'2026-12-27',orders:2,discount:10000,shipping:20000,revenue:600000,collected:620000};

test('Giữ ngày báo cáo theo máy chủ và hiển thị dấu gạch chéo',()=>{
  assert.equal(periodLabel(row.period,'DAY'),'27/12/2026');
  assert.equal(periodLabel(row.period,'MONTH'),'12/2026');
  assert.equal(periodLabel(row.period,'YEAR'),'2026');
});

test('Báo cáo Excel có số liệu dạng số để tính tổng',()=>{
  const xml = workbook([row],'MONTH');
  assert.match(xml, /12\/2026/);
  assert.deepEqual([...xml.matchAll(/ss:Type="Number">(\d+)/g)].map(match=>Number(match[1])),
    [2,10000,20000,600000,620000]);
  assert.throws(()=>workbook([{...row,period:'<test>'}],'DAY'));
  assert.throws(()=>workbook([{...row,revenue:'wrong'}],'DAY'));
});

import { apiGetStoreInventory, type InventoryProduct } from '@/api/services/product';
import { formatPrice } from '@/utils/formatPrice';

/** Product list download (Excel / PDF). Read-only: nothing is written to the store. */

const TYPE_LABEL = (p: InventoryProduct) =>
  p.deliveryFormat === 'course' ? 'Online course' : p.type === 'physical' ? 'Physical' : 'File download';
const STATUS_LABEL: Record<string, string> = {
  active: 'Active', scheduled: 'Scheduled', draft: 'Draft', inactive: 'Inactive',
  pending_review: 'In review', rejected: 'Needs changes', archived: 'Archived',
};
const stockOf = (p: InventoryProduct) =>
  p.deliveryFormat === 'course' ? 'Online course' : typeof p.stock === 'number' ? p.stock : String(p.stock ?? '');

const HEAD = ['No.', 'Product', 'SKU', 'Type', 'Status', 'Price', 'Stock', 'Total sales'];

/** Every product of the store (all statuses), page by page. */
export async function fetchAllProducts(storeId: string): Promise<InventoryProduct[]> {
  const out: InventoryProduct[] = [];
  const limit = 100;
  for (let page = 1; page <= 100; page++) {
    const res = await apiGetStoreInventory(storeId, page, limit, {});
    const rows = res.data.products ?? [];
    out.push(...rows);
    if (!rows.length || out.length >= (res.data.pagination.totalProducts ?? 0)) break;
  }
  return out;
}

const stamp = () => new Date().toISOString().slice(0, 10);

function download(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function downloadProductsExcel(rows: InventoryProduct[], currency: string | undefined, storeName: string) {
  const ExcelJS = (await import('exceljs')).default;
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet('Products', { views: [{ state: 'frozen', ySplit: 1 }] });
  ws.columns = [
    { header: HEAD[0], key: 'n', width: 6 },
    { header: HEAD[1], key: 'name', width: 46 },
    { header: HEAD[2], key: 'sku', width: 22 },
    { header: HEAD[3], key: 'type', width: 16 },
    { header: HEAD[4], key: 'status', width: 15 },
    { header: `Price${currency ? ` (${currency})` : ''}`, key: 'price', width: 14 },
    { header: HEAD[6], key: 'stock', width: 16 },
    { header: HEAD[7], key: 'sales', width: 13 },
  ];
  rows.forEach((p, i) => {
    const safe = (s: string) => s; // exceljs writes strings as text, never as formulas
    ws.addRow({
      n: i + 1, name: safe(p.name ?? ''), sku: safe(p.sku ?? ''), type: TYPE_LABEL(p),
      status: STATUS_LABEL[p.status] ?? p.status, price: p.price ?? 0, stock: stockOf(p), sales: p.allTimeSales ?? 0,
    });
  });
  const head = ws.getRow(1);
  head.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  head.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF174771' } };
  ws.getColumn('price').numFmt = '#,##0.00';
  const buf = await wb.xlsx.writeBuffer();
  download(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }),
    `${(storeName || 'store').replace(/[^\w-]+/g, '-')}-products-${stamp()}.xlsx`);
}

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));

/** PDF = the browser's print dialog on a clean table page ("Save as PDF"). No library needed. */
export function downloadProductsPdf(rows: InventoryProduct[], currency: string | undefined, storeName: string): boolean {
  const w = window.open('', '_blank');
  if (!w) return false;
  const body = rows.map((p, i) => `<tr><td>${i + 1}</td><td>${esc(p.name)}</td><td>${esc(p.sku)}</td><td>${esc(TYPE_LABEL(p))}</td>`
    + `<td>${esc(STATUS_LABEL[p.status] ?? p.status)}</td><td class="r">${esc(p.price === 0 ? 'Free' : formatPrice(p.price, currency))}</td>`
    + `<td>${esc(stockOf(p))}</td><td class="r">${p.allTimeSales ?? 0}</td></tr>`).join('');
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(storeName)} products</title><style>
    @page{size:A4 landscape;margin:12mm}body{font-family:Arial,sans-serif;color:#222;font-size:12px}
    h1{font-size:18px;margin:0 0 4px}p{margin:0 0 10px;color:#666}
    table{width:100%;border-collapse:collapse}th{background:#174771;color:#fff;text-align:left}
    th,td{border:1px solid #ccc;padding:5px 7px;vertical-align:top}.r{text-align:right}tr{page-break-inside:avoid}
  </style></head><body><h1>${esc(storeName)} - product list</h1><p>${rows.length} product${rows.length === 1 ? '' : 's'} - ${stamp()}</p>
  <table><thead><tr>${HEAD.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>
  <script>window.onload=function(){setTimeout(function(){window.print()},300)}<\/script></body></html>`);
  w.document.close();
  return true;
}

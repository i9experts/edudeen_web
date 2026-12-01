import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, History, Lock, Package, Repeat, ShoppingBag, Undo2 } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { usePageSize } from '@/hooks/usePageSize';
import { StorePageHeader, useStoreWorkspace } from '@/components/layouts/StoreLayout';
import { Badge, MetricCard, Table, type TableColumn } from '@/components/comman/ui';
import { Modal } from '@/components/comman/ui/Modal';
import { SearchInput } from '@/components/comman/ui/SearchInput';
import { formatPrice } from '@/utils/formatPrice';
import { localeDate } from '@/utils/localeTime';
import { errorMessage } from '@/utils/bulkRun';
import {
  apiShopifyOrders, apiShopifyOrdersSummary, type ShopifyAddress, type ShopifyOrder, type ShopifyOrdersSummary,
} from '@/api/services/shopifyImport';

const day = (d: string | null) => (d ? localeDate(new Date(d), { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const cap = (s: string) => (s ? s.charAt(0).toUpperCase() + s.slice(1).replace(/_/g, ' ') : '—');
const paymentColor = (s: string): 'green' | 'yellow' | 'red' | 'gray' =>
  /paid/.test(s) && !/partially|unpaid/.test(s) ? 'green' : /refund|void/.test(s) ? 'red' : /pending|partially|authorized|unpaid/.test(s) ? 'yellow' : 'gray';
const monthLabel = (m: string) => {
  const [y, mo] = m.split('-').map(Number);
  return localeDate(new Date(y, (mo || 1) - 1, 1), { month: 'short', year: '2-digit' });
};

function addressLines(a: ShopifyAddress | null): string[] {
  if (!a) return [];
  return [a.name, a.company, a.address1, a.address2, [a.city, a.province, a.zip].filter(Boolean).join(', '), a.country, a.phone].filter(Boolean);
}

function OrderModal({ order, storeId, onClose }: { order: ShopifyOrder; storeId: string; onClose: () => void }) {
  const lines = addressLines(order.shippingAddress);
  const money = (n: number) => formatPrice(n, order.currency || undefined);
  return (
    <Modal title={`Shopify order ${order.orderNumber}`} onClose={onClose} mobileSheet width={620}>
      <div className="flex flex-col gap-4 text-[13px]">
        <div className="flex flex-wrap gap-2 items-center">
          <span className="text-slate">{day(order.placedAt)}</span>
          <Badge color={paymentColor(order.financialStatus)} size="sm">{cap(order.financialStatus)}</Badge>
          {order.fulfillmentStatus && <Badge color="gray" size="sm">{cap(order.fulfillmentStatus)}</Badge>}
          {order.cancelledAt && <Badge color="red" size="sm">Cancelled</Badge>}
        </div>
        <div>
          <p className="m-0 font-semibold text-carbon">{order.customerName || 'Guest'}</p>
          {order.email && <p className="m-0 text-slate">{order.email}</p>}
          {order.phone && <p className="m-0 text-slate">{order.phone}</p>}
        </div>
        <ul className="m-0 p-0 list-none divide-y divide-[#f0eee6] rounded-lg border border-bone">
          {order.lineItems.map((l, i) => (
            <li key={i} className="flex items-start gap-3 px-3 py-2.5">
              <div className="flex-1 min-w-0">
                <p className="m-0 font-semibold text-carbon break-words">
                  {l.productId ? <Link to={`/store/${storeId}/products/edit/${l.productId}`} className="text-carbon no-underline hover:text-brand-orange">{l.title}</Link> : l.title}
                </p>
                <p className="m-0 text-[12px] text-slate">{[l.variantTitle, l.sku && `SKU ${l.sku}`].filter(Boolean).join(' · ') || ' '}</p>
              </div>
              <span className="text-slate whitespace-nowrap">{l.quantity} × {money(l.unitPrice)}</span>
              <span className="font-semibold text-carbon whitespace-nowrap">{money(l.total)}</span>
            </li>
          ))}
        </ul>
        <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
          <dt className="text-slate">Subtotal</dt><dd className="m-0 text-end">{money(order.subtotal)}</dd>
          {order.discounts > 0 && <><dt className="text-slate">Discounts</dt><dd className="m-0 text-end">−{money(order.discounts)}</dd></>}
          <dt className="text-slate">Shipping</dt><dd className="m-0 text-end">{money(order.shipping)}</dd>
          {order.tax > 0 && <><dt className="text-slate">Tax</dt><dd className="m-0 text-end">{money(order.tax)}</dd></>}
          <dt className="font-semibold text-carbon">Total</dt><dd className="m-0 text-end font-bold text-carbon">{money(order.total)}</dd>
          {order.refunded > 0 && <><dt className="text-error">Refunded</dt><dd className="m-0 text-end text-error">−{money(order.refunded)}</dd></>}
        </dl>
        {lines.length > 0 && (
          <div>
            <p className="m-0 mb-1 text-[12px] font-bold uppercase tracking-[0.08em] text-slate">Shipping address</p>
            {lines.map((l, i) => <p key={i} className="m-0 text-graphite">{l}</p>)}
          </div>
        )}
        {order.note && <p className="m-0 rounded-lg bg-cream/70 px-3 py-2 text-graphite"><strong>Note:</strong> {order.note}</p>}
      </div>
    </Modal>
  );
}

function Summary({ s }: { s: ShopifyOrdersSummary }) {
  const main = s.byCurrency[0];
  const months = useMemo(() => s.monthly.filter(m => !main || m.currency === main.currency), [s.monthly, main]);
  const max = Math.max(1, ...months.map(m => m.revenue));
  const orders = s.byCurrency.reduce((n, c) => n + c.orders, 0);
  const firstLast = main ? `${day(s.byCurrency.map(c => c.first).filter(Boolean).sort()[0] ?? null)} – ${day(s.byCurrency.map(c => c.last).filter(Boolean).sort().slice(-1)[0] ?? null)}` : '—';
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricCard label="Past orders" value={orders.toLocaleString()} sub={firstLast} icon={<ShoppingBag size={16} />} />
        <MetricCard
          label="Sales"
          value={main ? formatPrice(main.revenue, main.currency) : '—'}
          sub={s.byCurrency.length > 1 ? s.byCurrency.slice(1).map(c => formatPrice(c.revenue, c.currency)).join(' + ') : 'Cancelled orders not counted'}
          icon={<History size={16} />}
        />
        <MetricCard label="Refunded" value={main ? formatPrice(s.byCurrency.reduce((n, c) => n + (c.currency === main.currency ? c.refunded : 0), 0), main.currency) : '—'} icon={<Undo2 size={16} />} />
        <MetricCard label="Repeat buyers" value={`${s.repeatBuyers.toLocaleString()} of ${s.buyers.toLocaleString()}`} sub={`${s.contacts.toLocaleString()} contacts imported`} icon={<Repeat size={16} />} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] gap-4">
        <section className="bg-white border border-bone rounded-xl px-4 py-4" aria-label="Sales by month">
          <h2 className="text-[14px] font-bold text-carbon m-0 mb-3">Sales by month{main ? ` (${main.currency})` : ''}</h2>
          {months.length === 0 ? <p className="m-0 text-[13px] text-slate">No orders in the last 24 months.</p> : (
            <div className="flex items-end gap-1 h-[140px] overflow-x-auto pb-5 relative">
              {months.map((m, i) => (
                <div key={m.month} className="flex flex-col items-center justify-end h-full min-w-[22px] flex-1 group relative" title={`${monthLabel(m.month)}: ${formatPrice(m.revenue, m.currency)} · ${m.orders} orders`}>
                  <div className="w-full rounded-t bg-brand-orange/80 group-hover:bg-brand-orange" style={{ height: `${Math.max(3, (m.revenue / max) * 100)}%` }} />
                  {/* A label every third month (and the latest), so they never run into each other. */}
                  {(i % 3 === 0 || i === months.length - 1) && <span className="absolute -bottom-5 text-[10px] text-slate whitespace-nowrap">{monthLabel(m.month)}</span>}
                </div>
              ))}
            </div>
          )}
        </section>
        <section className="bg-white border border-bone rounded-xl px-4 py-4" aria-label="Best sellers">
          <h2 className="text-[14px] font-bold text-carbon m-0 mb-2">Best sellers on Shopify</h2>
          {s.topProducts.length === 0 ? <p className="m-0 text-[13px] text-slate">No items yet.</p> : (
            <ol className="m-0 ps-5 flex flex-col gap-1.5 text-[13px]">
              {s.topProducts.map(p => (
                <li key={p.title} className="text-graphite">
                  <span className="text-carbon font-medium break-words">{p.title}</span>
                  <span className="text-slate"> · {p.units.toLocaleString()} sold</span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}

/** Read-only sales history imported from Shopify. Separate from Edudeen orders: never in payouts, commission or accounts. */
export default function ShopifyOrderHistory() {
  usePageTitle('Shopify order history');
  const { storeId } = useStoreWorkspace();
  const [summary, setSummary] = useState<ShopifyOrdersSummary | null>(null);
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = usePageSize('seller.shopifyOrders');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<ShopifyOrder[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [open, setOpen] = useState<ShopifyOrder | null>(null);

  useEffect(() => {
    let alive = true;
    apiShopifyOrdersSummary(storeId).then(r => { if (alive) setSummary(r.data); }).catch(() => undefined);
    return () => { alive = false; };
  }, [storeId]);

  useEffect(() => {
    const t = setTimeout(() => { if (search.trim() !== q) { setQ(search.trim()); setPage(1); } }, 300);
    return () => clearTimeout(t);
  }, [search, q]);

  useEffect(() => {
    let alive = true;
    apiShopifyOrders(storeId, { page, limit: perPage, q })
      .then(res => { if (!alive) return; setRows(res.data.orders); setTotal(res.data.total); setError(''); })
      .catch(err => { if (alive) setError(errorMessage(err) || 'Could not load the orders.'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [storeId, page, perPage, q]);

  const columns: TableColumn<ShopifyOrder>[] = [
    { key: 'no', header: 'Order', render: o => <span className="font-semibold text-carbon whitespace-nowrap">{o.orderNumber}</span> },
    { key: 'date', header: 'Date', render: o => <span className="text-slate whitespace-nowrap">{day(o.placedAt)}</span> },
    { key: 'customer', header: 'Customer', render: o => <span className="text-carbon truncate inline-block max-w-[200px] align-bottom">{o.customerName || o.email || 'Guest'}</span> },
    { key: 'items', header: 'Items', render: o => <span className="text-graphite">{o.lineItems.reduce((n, l) => n + l.quantity, 0)}</span> },
    { key: 'total', header: 'Total', render: o => <span className="font-semibold text-carbon whitespace-nowrap">{formatPrice(o.total, o.currency || undefined)}</span> },
    {
      key: 'status', header: 'Status',
      render: o => (
        <span className="flex flex-wrap gap-1">
          {o.cancelledAt ? <Badge color="red" size="sm">Cancelled</Badge> : <Badge color={paymentColor(o.financialStatus)} size="sm">{cap(o.financialStatus)}</Badge>}
          {o.fulfillmentStatus && !o.cancelledAt && <Badge color="gray" size="sm">{cap(o.fulfillmentStatus)}</Badge>}
        </span>
      ),
    },
  ];

  return (
    <>
      <StorePageHeader title="Shopify order history" subtitle="Your past Shopify sales, for reference." />
      <div className="px-4 md:px-7 pt-4 pb-8 flex flex-col gap-4">
        <Link to={`/store/${storeId}/orders`} className="self-start inline-flex items-center gap-1.5 min-h-[36px] text-[13px] font-semibold text-brand-orange no-underline hover:underline">
          <ArrowLeft size={14} /> Edudeen orders
        </Link>
        <p className="m-0 flex items-start gap-2 rounded-lg bg-cream/70 px-3 py-2.5 text-[12.5px] text-graphite">
          <Lock size={14} className="shrink-0 mt-px" />
          <span><strong>Read-only history from Shopify</strong> — not part of Edudeen payouts, commission, accounts or stock. Nothing here can be shipped or refunded on Edudeen.</span>
        </p>
        {summary && <Summary s={summary} />}
        <SearchInput value={search} onChange={setSearch} placeholder="Search order number, customer or product" aria-label="Search Shopify orders" className="max-w-[420px]" />
        {error && <p role="alert" className="m-0 text-[13px] text-error">{error}</p>}
        <div className="bg-white border border-bone rounded-xl overflow-hidden">
          <Table
            columns={columns}
            data={rows}
            keyExtractor={o => o._id}
            onRowClick={setOpen}
            rowsFocusable
            rowLabel={o => `Shopify order ${o.orderNumber}`}
            loading={loading && rows.length === 0}
            emptyState={{ icon: <Package size={26} className="text-brand-orange opacity-60" />, title: q ? 'No orders match' : 'No Shopify orders yet', description: q ? 'Try another search.' : 'Import your past orders from the Move from Shopify page.' }}
            pagination={{ page, total, perPage, onChange: setPage, onPerPageChange: (n: number) => { setPerPage(n); setPage(1); }, label: 'orders' }}
          />
        </div>
      </div>
      {open && <OrderModal order={open} storeId={storeId} onClose={() => setOpen(null)} />}
    </>
  );
}

import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Undo2 } from 'lucide-react';
import { Badge, Button, Card, EmptyState, SkeletonBox } from '@/components/comman/ui';
import { ProductCoverFallback } from '@/components/comman/marketplace/ProductCoverFallback';
import { apiGetMyOrders, apiSendReturnBack, type OrderLineItem, type ReturnStatus } from '@/api/services/orders';
import { apiListMyRefundRequests, apiSendRefundReturnBack } from '@/api/services/refundRequests';
import { ReturnShipmentModal } from '@/features/buyer/components/ReturnShipmentModal';
import { useToast } from '@/contexts/ToastContext';
import { formatPrice } from '@/utils/formatPrice';
import { AccountPageHeader } from './AccountPageHeader';
import { localeDate } from '@/utils/localeTime';
import { usePagedList } from '@/hooks/usePagedList';
import { ListFooter } from '@/components/comman/ui/ListFooter';

const RETURN_LABEL: Record<Exclude<ReturnStatus, 'none'>, { label: string; color: 'orange' | 'blue' | 'green' | 'red' }> = {
  requested: { label: 'Requested', color: 'orange' },
  partial_requested: { label: 'Requested', color: 'orange' },
  approved: { label: 'Approved', color: 'green' },
  rejected: { label: 'Rejected', color: 'red' },
};

interface ReturnRow {
  key: string; orderId: string; orderNumber: string; currency: string; date: string; item: OrderLineItem; status: Exclude<ReturnStatus, 'none'>;
  /** What "I sent it back" needs: item return = store + item ids, refund request = its own id. */
  send?: { kind: 'return'; storeId: string; itemId: string } | { kind: 'refund'; refundId: string };
  physical?: boolean;
  shipment?: { carrier: string; trackingNumber: string; note?: string | null } | null;
  /** The seller already marked the item received (tracking can no longer be changed). */
  received?: boolean;
}

/** Account → Returns: every item the buyer asked to return, with its status (built from the orders API, which carries `returnStatus` per item). */
export function ReturnsPage() {
  const navigate = useNavigate();
  const [rows, setRows] = useState<ReturnRow[] | null>(null);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [sendFor, setSendFor] = useState<ReturnRow | null>(null);
  const toast = useToast();
  const { pageItems, anchor: listTop, footer: pageFooter } = usePagedList(rows ?? [], 'account.returns');

  useEffect(() => {
    let alive = true;
    (async () => {
      const out: ReturnRow[] = [];
      const seenOrders: Array<{ orderId: string; orderNumber: string; currency: string; createdAt: string; stores?: Array<{ items?: OrderLineItem[] }> }> = [];
      let page = 1;
      let pages: number;
      do {
        const res = await apiGetMyOrders({ page, limit: 50 });
        pages = res.data.pagination?.totalPages ?? 1;
        for (const o of res.data.orders ?? []) {
          seenOrders.push(o as never);
          for (const s of o.stores ?? []) {
            for (const it of s.items ?? []) {
              if (it.returnStatus && it.returnStatus !== 'none') {
                out.push({
                  key: `${o.orderId}-${it.itemId}`, orderId: o.orderId, orderNumber: o.orderNumber, currency: o.currency, date: o.createdAt, item: it, status: it.returnStatus,
                  send: { kind: 'return', storeId: s.storeId, itemId: it.itemId },
                  physical: it.type === 'physical', shipment: it.returnShipment ?? null, received: !!it.returnFollowUp,
                });
              }
            }
          }
        }
        page += 1;
      } while (page <= pages && page <= 6);
      // "Request a refund" on an order creates a refund request (a different record from an item return): list those too.
      // A failure here must not hide the returns above, so it is swallowed.
      try {
        const rr = await apiListMyRefundRequests();
        for (const r of rr.data ?? []) {
          const order = seenOrders.find(o => o.orderId === r.orderId);
          const items = (order?.stores ?? []).flatMap(s => s.items ?? []).filter(it => r.itemIds.includes(it.itemId));
          const first = items[0];
          const name = first ? (items.length > 1 ? `${first.name} +${items.length - 1} more` : first.name) : 'Refund request';
          out.push({
            key: `refund-${r._id}`, orderId: r.orderId, orderNumber: order?.orderNumber ?? '', currency: order?.currency ?? 'PKR',
            date: r.createdAt,
            item: { ...(first ?? ({} as OrderLineItem)), name, quantity: items.reduce((n, it) => n + it.quantity, 0) || 1, totalPrice: items.reduce((n, it) => n + it.totalPrice, 0) },
            status: r.status === 'pending' ? 'requested' : r.status,
            send: { kind: 'refund', refundId: r._id },
            physical: items.length > 0 && items.some(it => it.type === 'physical'),
            shipment: r.returnShipment ?? null, received: !!r.followUp,
          });
        }
        out.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      } catch { /* keep the item returns */ }
      if (alive) { setRows(out); setError(''); }
    })().catch(err => { if (alive) setError(err instanceof Error ? err.message : 'Could not load your returns.'); });
    return () => { alive = false; };
  }, [reload]);

  return (
    <div className="flex flex-col gap-5">
      <AccountPageHeader title="Returns & refunds" description="Items you asked to return and where each request stands." />
      {error ? (
        <Card>
          <div className="flex flex-col items-center gap-3 py-8">
            <p className="text-[13px] text-error text-center">{error}</p>
            <Button variant="outline" size="sm" onClick={() => setReload(n => n + 1)}>Try again</Button>
          </div>
        </Card>
      ) : rows === null ? (
        <div className="flex flex-col gap-2">{[1, 2, 3].map(i => <SkeletonBox key={i} height={64} rounded="12px" />)}</div>
      ) : rows.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Undo2 size={26} className="text-brand-orange opacity-55" />}
            title="No return requests"
            description="When you request a return or a refund from one of your orders, it will show up here."
            action={{ label: 'Go to orders', onClick: () => navigate('/account/orders') }}
          />
        </Card>
      ) : (
        <Card padding="none" className="rounded-2xl overflow-hidden">
          <div ref={listTop} className="scroll-mt-20" />
          <ul className="list-none p-0 m-0 divide-y divide-[#f5f4ef]">
            {pageItems.map(r => {
              const st = RETURN_LABEL[r.status];
              return (
                <li key={r.key} className="flex flex-wrap items-center gap-3 px-4 md:px-5 py-3">
                  {r.item.image
                    ? <img loading="lazy" decoding="async" src={r.item.image} alt="" className="w-12 h-12 rounded-lg object-cover border border-bone shrink-0" />
                    : <ProductCoverFallback name={r.item.name} size="xs" className="w-12 h-12 rounded-lg shrink-0" />}
                  <div className="flex-1 min-w-0">
                    <p className="text-[13px] font-semibold text-charcoal truncate">{r.item.name}</p>
                    <p className="text-[12px] text-slate">
                      Order <Link to={`/account/orders/${r.orderId}`} className="text-brand-orange font-semibold no-underline hover:underline">{r.orderNumber}</Link>
                      {' · '}{localeDate(new Date(r.date), { day: 'numeric', month: 'short', year: 'numeric' })}
                      {' · '}Qty {r.item.quantity} · {formatPrice(r.item.totalPrice, r.currency)}
                    </p>
                  </div>
                  <Badge color={st.color} size="sm">{st.label}</Badge>
                  <Button variant="ghost" size="sm" to={`/account/orders/${r.orderId}`}>View order</Button>
                  {r.status === 'approved' && r.physical && r.send && (
                    <div className="basis-full flex flex-wrap items-center gap-2 ps-[60px] -mt-1">
                      {r.received ? (
                        <p className="text-[12.5px] text-[#1A6B35] m-0">The seller received your parcel.</p>
                      ) : (
                        <>
                          <p className="text-[12.5px] text-slate m-0 min-w-0 break-words">
                            {r.shipment ? `Sent back via ${r.shipment.carrier} · ${r.shipment.trackingNumber}` : 'Send the item back, then add your courier tracking number.'}
                          </p>
                          <Button variant="outline" size="sm" className="min-h-[44px] sm:min-h-0" onClick={() => setSendFor(r)}>
                            {r.shipment ? 'Update tracking' : 'I sent it back'}
                          </Button>
                        </>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <ListFooter {...pageFooter} label="returns" className="px-4 md:px-5 py-3 border-t border-bone" />
        </Card>
      )}
      {sendFor?.send && (
        <ReturnShipmentModal
          existing={sendFor.shipment}
          onClose={() => setSendFor(null)}
          onSubmit={async v => {
            const s = sendFor.send!;
            if (s.kind === 'return') await apiSendReturnBack(sendFor.orderId, { storeId: s.storeId, itemId: s.itemId, ...v });
            else await apiSendRefundReturnBack(s.refundId, v);
            toast.success('Tracking saved. The seller has been told.');
            setReload(n => n + 1);
          }}
        />
      )}
    </div>
  );
}

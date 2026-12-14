import { trackingLine, trackingHref } from '@/utils/carriers';
import { TrackingTimeline, canTrackPackage } from '@/features/buyer/components/TrackingTimeline';
import { DeliveryFeedback } from '@/features/buyer/components/DeliveryFeedback';
import { PickupHandoverCard } from '@/features/buyer/components/PickupHandoverCard';
import { PickupCollectFrom, isPickupOrder } from '@/features/buyer/components/PickupCollectFrom';
import { titleCaseName } from '@/utils/formatName';
import { useEffect, useState } from 'react';
import { safeHttpUrl } from '@/utils/safeRedirect';
import { ProductCoverFallback } from '@/components/comman/marketplace/ProductCoverFallback';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, FileText, Truck, Package, Download, MapPin, CreditCard, MessageSquare, RotateCcw, Ban } from 'lucide-react';
import { Card, SkeletonBox, Button, StatusBadge } from '@/components/comman/ui';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';
import { apiGetOrderById, apiCancelOrder, type OrderDetail } from '@/api/services/orders';
import { apiStartConversation } from '@/api/services/messaging';
import { reorderItems } from './orderActions';
import { useToast } from '@/contexts/ToastContext';
import { ReasonModal } from '../MyOrdersPage';
import { CANCEL_PRESETS } from '../../utils/cancelReasons';
import { getStorePagePath } from '@/utils/storefrontUrl';
import { money, discountLines } from './orderFormat';
import { LICENSE_LABEL } from '@/constants/learning';
import { DigitalItemAccess, BoughtFormatBadge, useAllCourses } from '@/features/buyer/components/DigitalItemAccess';
import { RefundRequestPanel } from '@/features/buyer/components/RefundRequestPanel';
import { AdvanceDueCard } from '@/features/buyer/components/AdvanceDueCard';
import { OrderNextStep, OrderProgressTrack, buildOrderProgress, isMultiPackageCod, PackagePayBadge } from './orderProgress';
import { formatAddressLine, formatPhone } from '@/utils/formatAddress';
import { usePageTitle } from '@/hooks/usePageTitle';
import { localeDateTime } from '@/utils/localeTime';
import { orderStatusLabel, isAvailedOrder } from '@/constants/statusLabels';

const PAYMENT_LABEL: Record<string, string> = {
  stripe: 'Card', cash_on_delivery: 'Cash on delivery', manual_bank_transfer: 'Bank transfer', wallet: 'Paid with wallet',
};

const fmt = (iso?: string | null) => (iso ? localeDateTime(new Date(iso), { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }) : null);

/** One store's part of the order, as a step-by-step timeline with dates. */
function Timeline({ order, so }: { order: OrderDetail; so: OrderDetail['sellerOrders'][number] }) {
  if (so.status === 'cancelled') return <p className="text-[12.5px] text-error">This part of the order was cancelled.</p>;
  // Same step config as the orders list (account/orderProgress), scoped to this store's part of the order.
  const steps = buildOrderProgress({
    orderStatus: order.orderStatus, isPaid: order.isPaid || so.packageIsPaid === true, paymentType: order.paymentType, paymentStatus: order.paymentStatus,
    createdAt: order.createdAt, paidAt: order.paidAt ?? null, stores: [so], pickup: isPickupOrder(order),
  });
  return steps ? <OrderProgressTrack steps={steps} /> : null;
}

export function OrderDetailPage() {
  const { orderId = '' } = useParams();
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  const [cancelling, setCancelling] = useState(false);
  const [busy, setBusy] = useState<'contact' | 'again' | null>(null);
  const toast = useToast();
  const navigate = useNavigate();

  // Seller shipped / marked delivered / refunded: the tracker and status update without a refresh.
  useLiveRefresh(['orders'], () => setReloadKey(k => k + 1));

  useEffect(() => {
    let alive = true;
    apiGetOrderById(orderId)
      .then(res => { if (alive) setOrder(res.data); })
      .catch(err => { if (alive) setError(err instanceof Error ? err.message : 'Could not load this order.'); });
    return () => { alive = false; };
  }, [orderId, reloadKey]);

  usePageTitle(order ? `Order #${String(order.orderNumber).replace(/^#/, '')}` : 'Order');
  const digitalIds = (order?.sellerOrders ?? []).flatMap(so => (so.items ?? []).filter((i: any) => i.type === 'digital' && i.productId).map((i: any) => String(i.productId)));
  const onlyCourses = useAllCourses(digitalIds);

  const contactSeller = async (storeId: string) => {
    setBusy('contact');
    try {
      const conv = await apiStartConversation({ storeId, ...(orderId ? { orderId } : {}) });
      navigate(`/account/messages?conversation=${conv._id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not open the conversation.');
    } finally { setBusy(null); }
  };

  const buyAgain = async () => {
    if (!order) return;
    setBusy('again');
    try {
      const { added, skipped } = await reorderItems(order.sellerOrders);
      if (added === 0) { toast.error('These items can no longer be added to your cart.'); return; }
      if (skipped.length) toast.info(`Skipped (unavailable): ${skipped.join(', ')}`);
      navigate('/cart');
    } finally { setBusy(null); }
  };

  if (error) {
    return (
      <Card>
        <p className="text-[13px] text-error mb-3">{error}</p>
        <Button variant="outline" size="sm" to={'/account/orders'}>Back to orders</Button>
      </Card>
    );
  }
  if (!order) return <div className="flex flex-col gap-3"><SkeletonBox height={90} rounded="12px" /><SkeletonBox height={220} rounded="12px" /></div>;

  const addr = order.shippingAddress as Record<string, string> | null;
  const discounts = discountLines(order);
  const allItems = order.sellerOrders.flatMap(so => so.items ?? []);
  const itemTypes = allItems.map(i => i.type);
  const availed = isAvailedOrder({ orderStatus: order.orderStatus, isFreeClaim: order.isFreeClaim, isPaid: order.isPaid, itemTypes });
  // Same rules as the API: availed / paid-digital orders are final.
  const canCancel = ['pending', 'processing'].includes(order.orderStatus)
    && !availed && !order.isFreeClaim && !(order.isPaid && itemTypes.includes('digital'))
    && allItems.some(i => i.status !== 'cancelled');
  const canBuyAgain = !order.isFreeClaim && allItems.some(i => !(i.type === 'digital' && i.price === 0));
  const cancelledPkgs = order.sellerOrders.filter(so => so.status === 'cancelled') as any[];
  const wholeCancelled = order.orderStatus === 'cancelled';
  const cancelInfo = cancelledPkgs.find(so => so.cancelReason) ?? cancelledPkgs[0];
  const CANCELLED_BY: Record<string, string> = { buyer: 'you', seller: 'the seller', admin: 'Edudeen' };
  const sellers = order.sellerOrders.filter(so => so.storeId);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-3 flex-wrap">
        <Link to="/account/orders" className="inline-flex items-center gap-1 text-[13px] text-slate hover:text-brand-orange no-underline"><ArrowLeft size={14} /> Orders</Link>
        <h1 className="text-[20px] font-bold text-carbon font-mono">{order.orderNumber}</h1>
        {availed ? (
          <span className="inline-flex items-center gap-1 px-2.5 py-[3px] rounded-full text-[12px] font-bold bg-[#e3f4ea] text-[#1a6b35] border border-[#a3d9b5]">{orderStatusLabel({ orderStatus: order.orderStatus, isFreeClaim: order.isFreeClaim, isPaid: order.isPaid, itemTypes })}</span>
        ) : (
          <>
            <StatusBadge status={order.orderStatus} size="sm" />
            {order.orderStatus !== 'cancelled' && <StatusBadge status={order.paymentStatus} size="sm" />}
          </>
        )}
        <Link to={`/account/orders/${order._id}/invoice`} target="_blank" className="ms-auto inline-flex items-center gap-1.5 rounded-lg border border-bone bg-white px-3 py-[7px] text-[12.5px] font-semibold text-carbon no-underline hover:border-brand-orange">
          <FileText size={13} /> Invoice
        </Link>
      </div>
      <p className="text-[12.5px] text-slate -mt-2">Placed {fmt(order.createdAt)} · {PAYMENT_LABEL[order.paymentType] ?? order.paymentType}</p>

      {!wholeCancelled && <AdvanceDueCard orderId={String(order._id)} orderNumber={order.orderNumber} advance={order.codAdvance} />}

      {wholeCancelled && (
        <div className="rounded-xl border border-[#f5bcbc] bg-[#fff0f0] px-4 py-3 text-[13px] text-carbon" role="status">
          <p className="font-bold text-error">This order was cancelled</p>
          {cancelInfo?.cancelledBy && <p className="mt-0.5">{`Cancelled by ${CANCELLED_BY[cancelInfo.cancelledBy] ?? cancelInfo.cancelledBy}${cancelInfo.cancelledAt ? ` on ${fmt(cancelInfo.cancelledAt)}` : ''}.`}</p>}
          {cancelInfo?.cancelReason && <p className="mt-0.5 break-words">{`Reason: ${cancelInfo.cancelReason}`}</p>}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {sellers.length === 1 && (
          <Button variant="outline" size="sm" icon={<MessageSquare size={13} />} loading={busy === 'contact'} onClick={() => void contactSeller(sellers[0].storeId)}>Contact seller</Button>
        )}
        {canBuyAgain && <Button variant="outline" size="sm" icon={<RotateCcw size={13} />} loading={busy === 'again'} onClick={() => void buyAgain()}>Buy again</Button>}
        {canCancel && <Button variant="danger" size="sm" icon={<Ban size={13} />} onClick={() => setCancelling(true)}>Cancel order</Button>}
      </div>

      {order.sellerOrders.map((so, idx) => (
        <Card key={so._id ?? idx} padding="none">
          <div className="px-4 md:px-5 py-3 border-b border-bone flex items-center gap-2 flex-wrap">
            {so.fulfillmentType === 'digital' ? <Download size={14} className="text-brand-orange" /> : <Package size={14} className="text-brand-orange" />}
            {so.storeSlug ? (
              <Link to={getStorePagePath(so.storeSlug)} className="text-[13.5px] font-bold text-carbon no-underline hover:text-brand-orange">{so.storeName ?? so.sellerName ?? 'Store'}</Link>
            ) : <span className="text-[13.5px] font-bold text-carbon">{so.storeName ?? so.sellerName ?? 'Store'}</span>}
            {availed && so.status !== 'cancelled'
              ? <span className="inline-flex items-center gap-1 px-2.5 py-[3px] rounded-full text-[12px] font-bold bg-[#e3f4ea] text-[#1a6b35] border border-[#a3d9b5]">Availed</span>
              : <StatusBadge status={so.status} size="sm" />}
            {isMultiPackageCod({ paymentType: order.paymentType, stores: order.sellerOrders }) && <PackagePayBadge store={so} currency={order.currency} />}
            {trackingLine(so.tracking) && (
              <span className="ms-auto inline-flex items-center gap-1 text-[12px] text-slate">
                <Truck size={12} /> {trackingLine(so.tracking)}
                {safeHttpUrl(trackingHref(so.tracking)) && <a href={safeHttpUrl(trackingHref(so.tracking))} target="_blank" rel="noreferrer" className="text-brand-orange font-semibold ms-1">Track package</a>}
              </span>
            )}
          </div>
          <div className="px-4 md:px-5 py-4 border-b border-bone">
            {order.isFreeClaim && so.status !== 'cancelled' ? (
              <p className="text-[13px] text-carbon">{onlyCourses
                ? 'You have already availed this free course. Start learning from your library anytime.'
                : 'You have already availed this free product. Download it from your library anytime.'}</p>
            ) : (
              <>
                <Timeline order={order} so={so} />
                <OrderNextStep input={{ orderStatus: so.status === 'cancelled' ? 'cancelled' : order.orderStatus, isPaid: order.isPaid || so.packageIsPaid === true, paymentType: order.paymentType, paymentStatus: order.paymentStatus, stores: [so], shippingEstimate: order.shippingEstimate ?? null, pickup: isPickupOrder(order) }} />
              </>
            )}
            {!order.isFreeClaim && so.status !== 'cancelled' && canTrackPackage(so) && (
              <div className="mt-4 pt-3 border-t border-bone">
                <p className="text-[12px] font-bold uppercase tracking-[0.08em] text-slate mb-2">Track package</p>
                <TrackingTimeline order={order} pkg={so} />
              </div>
            )}
            <PickupHandoverCard
              pkg={so}
              point={order.pickupPoint}
              title={sellers.length > 1 ? `Package ${sellers.indexOf(so) + 1} of ${sellers.length}${so.storeName ? ` · ${so.storeName}` : ''}` : undefined}
            />
            <DeliveryFeedback
              orderId={orderId}
              pkg={so}
              onChanged={() => setReloadKey(k => k + 1)}
              title={sellers.length > 1 ? `Package ${sellers.indexOf(so) + 1} of ${sellers.length}${so.storeName ? ` · ${so.storeName}` : ''}` : undefined}
            />
          </div>
          <ul className="divide-y divide-[#f5f4ef] list-none p-0 m-0">
            {so.items.map((it: any, i: number) => (
              <li key={it._id ?? i} className="flex flex-wrap items-center gap-3 px-4 md:px-5 py-3">
                {it.image ? <img src={it.image} alt="" className="w-12 h-12 rounded-lg object-cover border border-bone shrink-0" /> : <ProductCoverFallback name={it.name} size="xs" className="w-12 h-12 rounded-lg shrink-0" />}
                <div className="flex-1 min-w-0">
                  <Link to={`/product/${it.productId}`} className="text-[13px] font-semibold text-carbon no-underline hover:text-brand-orange truncate block">{it.name}</Link>
                  {it.type === 'digital' && <span className="inline-block mb-0.5"><BoughtFormatBadge productId={it.productId} /></span>}
                  <p className="text-[12px] text-slate">
                    {it.quantity} × {money(it.price, order.currency)}
                    {it.licenseType ? ` · ${LICENSE_LABEL[it.licenseType] ?? it.licenseType}` : ''}
                    {(it.options ?? []).filter((o: any) => o.name !== 'License').map((o: any) => ` · ${o.name}: ${o.value}`).join('')}
                  </p>
                </div>
                <span className="text-[13px] font-semibold text-carbon tabular-nums">{money(it.totalPrice, order.currency)}</span>
                {it.type === 'digital' && order.isPaid && it.status !== 'cancelled' && (
                  <div className="w-full sm:w-auto"><DigitalItemAccess orderId={order._id} productId={it.productId} /></div>
                )}
              </li>
            ))}
          </ul>
        </Card>
      ))}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Card>
          <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.08em] text-slate mb-2"><MapPin size={12} /> {isPickupOrder(order) ? 'Pickup point' : 'Delivery address'}</p>
          {isPickupOrder(order) && order.pickupPoint ? (
            <>
              <PickupCollectFrom point={order.pickupPoint} />
              {addr?.recipientName && <p className="text-[12.5px] text-slate mt-2"><span>Collected by </span>{titleCaseName(addr.recipientName)}{addr.phoneNumber ? ` · ${formatPhone(addr.phoneNumber)}` : ''}</p>}
            </>
          ) : addr && Object.keys(addr).length ? (
            <p className="text-[13px] text-charcoal leading-relaxed">
              {titleCaseName(addr.recipientName)}{addr.phoneNumber ? ` · ${formatPhone(addr.phoneNumber)}` : ''}<br />
              {formatAddressLine(addr)}
            </p>
          ) : <p className="text-[13px] text-slate">Digital order — nothing to ship.</p>}
        </Card>
        <Card>
          <p className="flex items-center gap-1.5 text-[12px] font-bold uppercase tracking-[0.08em] text-slate mb-2"><CreditCard size={12} /> Payment</p>
          <dl className="flex flex-col gap-1 text-[13px] tabular-nums">
            <div className="flex justify-between"><dt className="text-slate">Subtotal</dt><dd>{money(order.subtotal, order.currency)}</dd></div>
            {discounts.map(([l, v]) => <div key={l} className="flex justify-between"><dt className="text-slate">{l}</dt><dd className="text-success">−{money(v, order.currency)}</dd></div>)}
            <div className="flex justify-between"><dt className="text-slate">Shipping</dt><dd>{order.shippingFee ? money(order.shippingFee, order.currency) : 'Free'}</dd></div>
            {order.taxAmount > 0 && <div className="flex justify-between"><dt className="text-slate">Tax</dt><dd>{money(order.taxAmount, order.currency)}</dd></div>}
            <div className="flex justify-between border-t border-bone pt-1 mt-1 font-bold text-carbon"><dt>Total</dt><dd>{money(order.totalAmount, order.currency)}</dd></div>
          </dl>
        </Card>
      </div>

      {/* Item-level refund requests (reviewed by the seller / Edudeen). */}
      <RefundRequestPanel order={order} />

      {cancelling && (
        <ReasonModal
          title="Cancel Order"
          confirmLabel="Cancel order"
          dismissLabel="Keep order"
          destructive
          presets={CANCEL_PRESETS}
          onClose={() => setCancelling(false)}
          onSubmit={async reason => {
            await apiCancelOrder(order._id, { reason });
            toast.success('Order cancelled');
            setReloadKey(k => k + 1);
          }}
        />
      )}
    </div>
  );
}

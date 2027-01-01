import { trackingLine } from '@/utils/carriers';
import { safeHttpUrl } from '@/utils/safeRedirect';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';
import { StaffNotes } from '@/features/admin/components/StaffNotes';
import { ExportCsvButton } from '@/features/admin/components/ExportCsvButton';
import { Link, useSearchParams } from 'react-router-dom';
import { ShoppingBag, RefreshCw, ExternalLink, Truck, CheckCircle2, XCircle, Plus, PauseCircle, PlayCircle, RotateCcw, MoreHorizontal, Flag, X, ShieldAlert } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { Table, StatusBadge, Button, Modal, Input, SkeletonBox, SearchInput, FilterDropdown, CopyIconButton, DuplicateChip, GuestOrderChip, ActionMenu, TabBar, type TableColumn, type ActionMenuItem } from '@/components/comman/ui';
import {
  RefundModal, GoodwillModal, HoldModal, ReleaseModal, FlagModal, CodCallModal, AddressModal, FailedDeliveryModal, RescheduleModal,
  ReturnToSenderModal, TrackingModal, StartReturnModal, ReopenModal, OrderTimeline,
} from '@/features/admin/components/orders/OrderActionModals';
import { PickupHandoverAdmin } from '@/features/admin/components/orders/PickupHandoverAdmin';
import { FLAG_LABEL, shippedPhysical, refundablePackages } from '@/features/admin/components/orders/orderActionHelpers';
import { DateField } from '@/components/comman/ui/DateField';
import { AdminStudioHeader, ADMIN_GUTTER } from '@/features/admin/components/studio';
import { BulkDecisionModal } from '@/features/admin/components/BulkDecisionModal';
import { CreateManualOrderModal } from '@/features/admin/components/CreateManualOrderModal';
import { useBulkRunner } from '@/hooks/admin/useBulkRunner';
import {
  apiAdminListOrders, apiAdminOrderExceptionCounts, apiAdminGetOrder, apiAdminUnflagOrder, apiAdminResendConfirmation, apiAdminHoldOrder, apiAdminReleaseOrder,
  type AdminExceptionCounts, type AdminFlagKind, type AdminOrderView, type AdminOrderRow, type AdminOrderDetail, type AdminSellerOrder, type AdminOrdersQuery, type AdminOrderStatus, type AdminPaymentStatus, type AdminPaymentType,
} from '@/api/services/adminOrders';
import { ADVANCE_STATUS_LABEL } from '@/api/services/trust';
import { apiMarkOrderPaid, apiAdminCancelOrder, apiUpdateOrderStatus } from '@/api/services/orders';
import { currencySymbol } from '@/utils/currency';
import { getStorePagePath } from '@/utils/storefrontUrl';
import { usePageSize } from '@/hooks/usePageSize';


const ORDER_STATUS: { value: AdminOrderStatus; label: string }[] = [
  { value: 'pending', label: 'Pending' },
  { value: 'processing', label: 'Processing' },
  { value: 'partially_shipped', label: 'Partly shipped' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
];
const PAYMENT_STATUS: { value: AdminPaymentStatus; label: string }[] = [
  { value: 'paid', label: 'Paid' },
  { value: 'unpaid', label: 'Unpaid' },
  { value: 'partially_paid', label: 'Partially paid' },
  { value: 'pending_verification', label: 'Awaiting bank-transfer check' },
  { value: 'failed', label: 'Failed' },
  { value: 'refunded', label: 'Refunded' },
];
const PAYMENT_TYPE: { value: AdminPaymentType; label: string }[] = [
  { value: 'stripe', label: 'Card' },
  { value: 'cash_on_delivery', label: 'Cash on delivery' },
  { value: 'manual_bank_transfer', label: 'Bank transfer' },
];
const VIEWS: { value: AdminOrderView; label: string }[] = [
  { value: 'on_hold', label: 'On hold' },
  { value: 'flagged', label: 'Flagged' },
  { value: 'delivery_issue', label: 'Delivery problem' },
  { value: 'refunded', label: 'Refunded' },
  { value: 'late_dispatch', label: 'Late to ship' },
  { value: 'not_received', label: 'Buyer says not received' },
  { value: 'pickup_uncollected', label: 'Pickup not collected' },
  { value: 'completion_blocked', label: 'Not completing' },
];
const EXCEPTION_CHIPS: { value: 'late_dispatch' | 'not_received' | 'pickup_uncollected' | 'completion_blocked'; label: string; hint: string }[] = [
  { value: 'late_dispatch', label: 'Late to ship', hint: 'Paid or COD parcels the seller has not shipped by the ship-by date' },
  { value: 'not_received', label: 'Buyer says not received', hint: 'The buyer reported a delivered parcel as not received (still open)' },
  { value: 'pickup_uncollected', label: 'Pickup not collected', hint: 'Pickup parcels left at the point past the collection deadline' },
  { value: 'completion_blocked', label: 'Not completing', hint: 'Paid, delivered parcels past the waiting time that have not completed yet (hold, report, return or refund request)' },
];

type OrderAction = 'refund' | 'goodwill' | 'hold' | 'release' | 'flag' | 'codCall' | 'address' | 'failedDelivery' | 'reschedule' | 'rto' | 'tracking' | 'startReturn' | 'reopen';
const DELIVERY_ISSUE_LABEL = { failed_attempt: 'Failed attempt', rescheduled: 'Rescheduled', returned_to_sender: 'Returned to sender' } as const;
const RISK_TONE = { low: 'bg-success/10 text-success', medium: 'bg-warning/10 text-warning', high: 'bg-error/10 text-error' } as const;

const PAYMENT_TYPE_LABEL = Object.fromEntries(PAYMENT_TYPE.map(p => [p.value, p.label])) as Record<string, string>;

const money = (n: number | undefined, currency: string) => `${currencySymbol(currency)} ${(n ?? 0).toLocaleString(undefined, { maximumFractionDigits: currency === 'PKR' ? 0 : 2 })}`;
const when = (iso: string) => new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

// Only packages Edudeen itself fulfils (fulfillmentMode 'platform') may have their shipping
// status moved by an admin — mirrors orders.service.ts's updateSellerOrderStatus restriction.
const isAdminManaged = (so: AdminSellerOrder) =>
  so.fulfillmentType === 'physical' && so.fulfillmentMode === 'platform' && so.status !== 'cancelled' && so.status !== 'completed';

function OrderDetailModal({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged: () => void }) {
  const [order, setOrder] = useState<AdminOrderDetail | null>(null);
  const [error, setError] = useState('');
  const [marking, setMarking] = useState(false);
  const [confirmPaid, setConfirmPaid] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelBusy, setCancelBusy] = useState(false);
  const [statusBusy, setStatusBusy] = useState<string | null>(null);
  const [shippingPkg, setShippingPkg] = useState<string | null>(null);
  const [trackingDraft, setTrackingDraft] = useState({ carrier: '', trackingNumber: '', trackingUrl: '' });
  const [action, setAction] = useState<OrderAction | null>(null);
  const [actionPkg, setActionPkg] = useState<string | undefined>(undefined);
  const [tab, setTab] = useState<'details' | 'timeline'>('details');
  const [timelineKey, setTimelineKey] = useState(0);
  const [notice, setNotice] = useState('');
  const [quickBusy, setQuickBusy] = useState(false);

  const load = useCallback(() => {
    apiAdminGetOrder(id).then(res => setOrder(res.data)).catch(err => setError(err instanceof Error ? err.message : 'Could not load this order.'));
  }, [id]);
  useEffect(load, [load]);

  // Cash on Delivery from several sellers: every seller package is paid in cash on its own.
  const multiPackageCod = !!order && order.paymentType === 'cash_on_delivery' && order.sellerOrders.filter(s => s.fulfillmentType !== 'digital' && s.status !== 'cancelled').length > 1;
  async function markPaid(storeId?: string) {
    setMarking(true);
    try { await apiMarkOrderPaid(id, storeId); setConfirmPaid(false); load(); onChanged(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not mark as paid.'); }
    finally { setMarking(false); }
  }

  const canCancelOrder = !!order && order.orderStatus !== 'cancelled' && order.orderStatus !== 'completed';
  async function confirmCancelOrder() {
    if (cancelReason.trim().length < 5) { setError('Give a short reason (at least 5 characters).'); return; }
    setCancelBusy(true); setError('');
    try { await apiAdminCancelOrder(id, cancelReason.trim()); setCancelling(false); load(); onChanged(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not cancel this order.'); }
    finally { setCancelBusy(false); }
  }

  async function changePackageStatus(so: AdminSellerOrder, status: 'processing' | 'delivered' | 'completed') {
    setStatusBusy(so.id); setError('');
    try { await apiUpdateOrderStatus({ orderId: id, storeId: so.storeId, status }); load(); onChanged(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not update status.'); }
    finally { setStatusBusy(null); }
  }

  async function shipPackage(so: AdminSellerOrder) {
    if (!trackingDraft.trackingNumber.trim()) { setError('Enter a tracking number to mark this package shipped.'); return; }
    setStatusBusy(so.id); setError('');
    try {
      await apiUpdateOrderStatus({
        orderId: id, storeId: so.storeId, status: 'shipped',
        tracking: { carrier: trackingDraft.carrier.trim(), trackingNumber: trackingDraft.trackingNumber.trim(), trackingUrl: trackingDraft.trackingUrl.trim() },
      });
      setShippingPkg(null); load(); onChanged();
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not mark this package shipped.'); }
    finally { setStatusBusy(null); }
  }

  const openAction = (a: OrderAction, sellerOrderId?: string) => { setError(''); setNotice(''); setActionPkg(sellerOrderId); setAction(a); };
  const actionDone = (message: string) => { setAction(null); setNotice(message); setTimelineKey(k => k + 1); load(); onChanged(); };
  async function quick(fn: () => Promise<unknown>, message: string, fallback: string) {
    setQuickBusy(true); setError(''); setNotice('');
    try { await fn(); actionDone(message); }
    catch (err) { setError(err instanceof Error ? err.message : fallback); }
    finally { setQuickBusy(false); }
  }

  const held = !!order?.adminHold?.onHold;
  const live = !!order && order.orderStatus !== 'cancelled';
  const physicalOpen = !!order && order.sellerOrders.some(so => so.fulfillmentType !== 'digital' && (so.status === 'pending' || so.status === 'processing'));
  const anyShipped = !!order && order.sellerOrders.some(shippedPhysical);
  const canRefund = !!order && order.totalAmount > 0 && refundablePackages(order).some(so => order.isPaid || so.packageIsPaid);
  const canEditAddress = !!order && live && !!order.shippingAddress && order.deliveryType !== 'pickup' && physicalOpen && !order.sellerOrders.some(so => ['shipped', 'delivered', 'completed'].includes(so.status) || !!so.shipment?.trackingNumber);
  const moreItems: ActionMenuItem[] = !order ? [] : [
    ...(live ? [{ label: 'Flag order…', icon: <Flag size={14} />, onClick: () => openAction('flag') }] : []),
    ...(live && order.paymentType === 'cash_on_delivery' ? [{ label: 'Log COD confirmation call…', onClick: () => openAction('codCall') }] : []),
    { label: 'Goodwill credit…', onClick: () => openAction('goodwill'), disabled: !order.buyer, title: order.buyer ? undefined : 'Buyer account deleted' },
    { label: 'Edit shipping address…', onClick: () => openAction('address'), disabled: !canEditAddress, title: canEditAddress ? undefined : 'Only before any package ships or a courier is booked' },
    { label: 'Add / fix tracking…', onClick: () => openAction('tracking'), disabled: !order.sellerOrders.some(so => so.fulfillmentType !== 'digital' && ['processing', 'shipped', 'delivered'].includes(so.status)) },
    { label: 'Failed delivery attempt…', onClick: () => openAction('failedDelivery'), disabled: !anyShipped, title: anyShipped ? undefined : 'Needs a shipped package' },
    { label: 'Reschedule delivery…', onClick: () => openAction('reschedule'), disabled: !anyShipped, title: anyShipped ? undefined : 'Needs a shipped package' },
    { label: 'Returned to sender (RTO)…', onClick: () => openAction('rto'), disabled: !anyShipped, danger: true, title: anyShipped ? undefined : 'Needs a shipped package' },
    { label: 'Start a return for the buyer…', icon: <RotateCcw size={14} />, onClick: () => openAction('startReturn'), disabled: !order.sellerOrders.some(so => ['shipped', 'delivered', 'completed'].includes(so.status)) },
    ...(order.orderStatus === 'cancelled' ? [{ label: 'Reopen order…', onClick: () => openAction('reopen') }] : []),
    { label: 'Resend confirmation email', onClick: () => void quick(() => apiAdminResendConfirmation(id), 'Confirmation sent to the buyer.', 'Could not send the email.'), disabled: quickBusy || !order.buyer },
    ...(order.buyer?.email ? [{ label: 'Email buyer', onClick: () => { window.location.href = `mailto:${order.buyer?.email}?subject=${encodeURIComponent(`Your Edudeen order ${order.orderNumber}`)}`; } }] : []),
    ...(order.buyer?.phone ? [{ label: 'Call buyer', onClick: () => { window.location.href = `tel:${order.buyer?.phone}`; } }] : []),
    ...order.sellerOrders.map(so => ({ label: `Messages with ${so.storeName}`, onClick: () => { window.open(`/admin/messages?tab=conversations&store=${so.storeId}`, '_blank', 'noopener'); } })),
  ];

  const discounts = order ? [
    ['Coupon' + (order.couponCode ? ` (${order.couponCode})` : ''), order.couponDiscountTotal],
    ['Gift card', order.giftCardDiscountTotal],
    ['Sale campaign', order.campaignDiscountTotal],
    ['Store discount', order.autoDiscountTotal],
    ['Member price', order.subscriberDiscountTotal],
  ].filter(([, v]) => (v as number) > 0) as [string, number][] : [];
  const canMarkPaid = order && !order.isPaid && order.orderStatus !== 'cancelled' && order.paymentType !== 'stripe' && !multiPackageCod;

  return (
    <Modal title={order ? `Order ${order.orderNumber}` : 'Order'} onClose={onClose} width={760} mobileSheet
      footer={<>
        {!cancelling && !confirmPaid && order && moreItems.length > 0 && (
          <ActionMenu items={moreItems} align="left" ariaLabel="More order actions"
            trigger={<span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-charcoal"><MoreHorizontal size={15} /> More actions</span>}
            triggerClassName="mr-auto inline-flex items-center rounded-md border border-bone px-3 py-[7px] bg-white hover:bg-cream" />
        )}
        {!cancelling && !confirmPaid && canRefund && <Button variant="outline" icon={<RotateCcw size={14} />} onClick={() => openAction('refund')}>Refund</Button>}
        {!cancelling && !confirmPaid && live && order?.orderStatus !== 'completed' && (held
          ? <Button variant="outline" icon={<PlayCircle size={14} />} onClick={() => openAction('release')}>Release hold</Button>
          : <Button variant="outline" icon={<PauseCircle size={14} />} onClick={() => openAction('hold')}>Hold</Button>)}
        {!cancelling && canMarkPaid && !confirmPaid && <Button variant="outline" icon={<CheckCircle2 size={14} />} onClick={() => setConfirmPaid(true)}>Mark as paid</Button>}
        {confirmPaid && <>
          <span className="text-[12.5px] text-charcoal mr-auto">Cash or transfer received for the full amount?</span>
          <Button variant="ghost" onClick={() => setConfirmPaid(false)} disabled={marking}>No</Button>
          <Button variant="primary" onClick={() => void markPaid()} loading={marking}>Yes, mark paid</Button>
        </>}
        {!cancelling && !confirmPaid && canCancelOrder && (
          <Button variant="outline" icon={<XCircle size={14} />} onClick={() => { setCancelling(true); setCancelReason(''); setError(''); }}>Cancel order</Button>
        )}
        {!confirmPaid && !cancelling && <Button variant="ghost" onClick={onClose}>Close</Button>}
      </>}
    >
      {error && <p role="alert" className="text-[13px] text-error mb-3">{error}</p>}
      {notice && <p role="status" className="text-[13px] text-success mb-3">{notice}</p>}
      {order && held && order.adminHold && (
        <div role="status" className="mb-3 flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-[13px]">
          <PauseCircle size={16} className="text-warning shrink-0 mt-px" />
          <div className="flex-1">
            <p className="font-semibold text-carbon">On hold — sellers can't ship</p>
            <p className="text-charcoal">{order.adminHold.reason}{order.adminHold.sellerNote ? ` · Seller sees: "${order.adminHold.sellerNote}"` : ''}</p>
            <p className="text-[11.5px] text-slate">Since {when(order.adminHold.heldAt)}</p>
          </div>
          <Button size="xs" variant="outline" onClick={() => openAction('release')}>Release</Button>
        </div>
      )}
      {order && <TabBar dense className="mb-3" active={tab} onChange={t => setTab(t as 'details' | 'timeline')} tabs={[{ id: 'details', label: 'Details' }, { id: 'timeline', label: 'Timeline' }]} />}
      {order && tab === 'timeline' ? <OrderTimeline orderId={id} refreshKey={timelineKey} /> : !order ? (!error && <div className="flex flex-col gap-3"><SkeletonBox height={90} rounded="10px" /><SkeletonBox height={160} rounded="10px" /></div>) : (
        <div className="flex flex-col gap-4 text-[13px]">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={order.orderStatus} size="sm" />
            <StatusBadge status={order.paymentStatus} size="sm" />
            <span className="text-slate">{PAYMENT_TYPE_LABEL[order.paymentType] ?? order.paymentType} · placed {when(order.createdAt)}{order.paidAt ? ` · paid ${when(order.paidAt)}` : ''}</span>
            {(order.adminFlags ?? []).map(f => (
              <span key={f.kind} title={f.note ?? undefined} className="inline-flex items-center gap-1 rounded-full bg-error/10 text-error text-[11.5px] font-semibold px-2 py-0.5">
                <Flag size={11} /> {FLAG_LABEL[f.kind as AdminFlagKind] ?? f.kind}
                <button type="button" aria-label={`Remove ${FLAG_LABEL[f.kind as AdminFlagKind] ?? f.kind} flag`} disabled={quickBusy} className="bg-transparent border-none p-0 cursor-pointer text-error/70 hover:text-error flex"
                  onClick={() => void quick(() => apiAdminUnflagOrder(id, f.kind), 'Flag removed.', 'Could not remove the flag.')}><X size={11} /></button>
              </span>
            ))}
            {order.codRisk && (
              <span title={order.codRisk.factors.map(f => `${f.text} (+${f.points})`).join('\n') || 'No risk signals'} className={`inline-flex items-center gap-1 rounded-full text-[11.5px] font-semibold px-2 py-0.5 ${RISK_TONE[order.codRisk.level]}`}>
                <ShieldAlert size={11} /> COD risk {order.codRisk.score} · {order.codRisk.level}
              </span>
            )}
            {order.codAdvance && (
              <Link to={`/admin/trust?q=${encodeURIComponent(String(order.orderNumber ?? ''))}`} className="text-[11.5px] font-semibold text-brand-royal no-underline">
                {`Advance ${money(order.codAdvance.amount, order.codAdvance.currency)}: ${ADVANCE_STATUS_LABEL[order.codAdvance.status] ?? order.codAdvance.status}`}
              </Link>
            )}
            {!!order.codConfirmations?.length && <span className="text-[11.5px] text-slate">{order.codConfirmations.length} confirmation call(s) · last: {order.codConfirmations[order.codConfirmations.length - 1].outcome.replace('_', ' ')}</span>}
            <span className="ml-auto inline-flex items-center gap-1 font-mono text-[12px] text-slate">{order.id.slice(-8)} <CopyIconButton value={order.id} title="Copy order id" size={12} /></span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-lg border border-bone px-3 py-2">
              <p className="text-[12px] uppercase tracking-[0.06em] text-slate font-semibold mb-1">Buyer</p>
              {order.buyer ? <>
                <p className="font-semibold text-carbon">{order.buyer.name}</p>
                <p className="text-slate break-all">{order.buyer.email}{order.buyer.phone ? ` · ${order.buyer.phone}` : ''}</p>
                <GuestOrderChip guest={order.isGuestOrder} phone={order.buyer.phone ?? order.shippingAddress?.phoneNumber} />
              </> : <p className="text-slate">Account deleted</p>}
            </div>
            <div className="rounded-lg border border-bone px-3 py-2">
              <p className="text-[12px] uppercase tracking-[0.06em] text-slate font-semibold mb-1">Ship to</p>
              {order.deliveryType === 'pickup' && order.pickupPoint ? (
                <p className="text-charcoal">
                  <span className="font-semibold">Pickup point order</span> · {order.pickupPoint.name}<br />
                  {[order.pickupPoint.address, order.pickupPoint.city].filter(Boolean).join(', ')}
                  {order.pickupPoint.phone ? ` · ${order.pickupPoint.phone}` : ''}<br />
                  Collected by {order.shippingAddress?.recipientName}{order.shippingAddress?.phoneNumber ? ` · ${order.shippingAddress.phoneNumber}` : ''}
                </p>
              ) : order.shippingAddress ? (
                <p className="text-charcoal">
                  {order.shippingAddress.recipientName}{order.shippingAddress.phoneNumber ? ` · ${order.shippingAddress.phoneNumber}` : ''}<br />
                  {[order.shippingAddress.addressLine1, order.shippingAddress.addressLine2, order.shippingAddress.city, order.shippingAddress.state, order.shippingAddress.zipCode].filter(Boolean).join(', ')}
                </p>
              ) : <p className="text-slate">Digital order — nothing to ship</p>}
              {!!order.addressWarnings?.length && (
                <ul className="mt-1.5 flex flex-col gap-0.5">
                  {order.addressWarnings.map(w => (
                    <li key={w.code} className="text-[11.5px] text-warning">⚠ {w.text}</li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          {cancelling && (
            <section className="rounded-lg border border-error/30 bg-error/5 px-3 py-3 flex flex-col gap-2">
              <p className="font-semibold text-carbon">Cancel this order?</p>
              <p className="text-[12px] text-slate">Every store's remaining items are cancelled and the buyer refunded where applicable. This can't be undone.</p>
              <Input label="Reason (shown to the buyer)" value={cancelReason} onChange={e => setCancelReason(e.target.value)} maxLength={200} />
              <div className="flex gap-2 justify-end">
                <Button variant="outline" size="sm" onClick={() => setCancelling(false)} disabled={cancelBusy}>Keep order</Button>
                <Button variant="danger" size="sm" onClick={() => void confirmCancelOrder()} loading={cancelBusy} disabled={cancelBusy}>Yes, cancel order</Button>
              </div>
            </section>
          )}

          {order.sellerOrders.map(so => (
            <div key={so.id} className="rounded-lg border border-bone overflow-hidden">
              <div className="flex flex-wrap items-center gap-2 bg-cream px-3 py-2">
                <a href={so.storeSlug ? getStorePagePath(so.storeSlug) : undefined} target="_blank" rel="noreferrer" className="font-semibold text-carbon inline-flex items-center gap-1">
                  {so.storeName}{so.storeSlug && <ExternalLink size={11} />}
                </a>
                <StatusBadge status={so.status} size="sm" />
                <span className="text-slate capitalize">{so.fulfillmentType}</span>
                <DuplicateChip other={so.possibleDuplicate} />
                {order.paymentType === 'cash_on_delivery' && so.fulfillmentType === 'physical' && (
                  <span className="text-[12px] text-slate">
                    {`Collected by: ${(so.codCollector ?? so.fulfillmentMode) === 'platform' ? 'Edudeen courier' : 'Seller'}`}
                  </span>
                )}
                {multiPackageCod && so.status !== 'cancelled' && so.fulfillmentType !== 'digital' && (so.packageIsPaid
                  ? <span className="text-[12px] font-semibold text-success">Paid</span>
                  : <>
                      {(so.codAmount ?? 0) > 0 && <span className="text-[12px] text-slate">Cash due {money(Math.max(0, (so.codAmount ?? 0) - (so.advancePaid ?? 0)), order.currency)}{(so.advancePaid ?? 0) > 0 ? ` (+ ${money(so.advancePaid ?? 0, order.currency)} paid in advance)` : ''}</span>}
                      <Button variant="outline" size="xs" onClick={() => void markPaid(so.storeId)} loading={marking} disabled={marking || order.orderStatus === 'cancelled'}>Mark package paid</Button>
                    </>)}
                {trackingLine(so.tracking) && (
                  <span className="ml-auto inline-flex items-center gap-1 text-slate">
                    <Truck size={12} /> {trackingLine(so.tracking)}
                    {safeHttpUrl(so.tracking?.trackingUrl) && <a href={safeHttpUrl(so.tracking?.trackingUrl)} target="_blank" rel="noreferrer" className="text-brand-orange">track</a>}
                  </span>
                )}
              </div>
              {order.deliveryType === 'pickup' && so.pickup && so.status !== 'cancelled' && so.status !== 'pending' && so.status !== 'processing' && (
                <PickupHandoverAdmin orderId={id} storeId={so.storeId} pickup={so.pickup} onDone={actionDone} />
              )}
              <ul className="divide-y divide-bone">
                {so.items.map((it, i) => (
                  <li key={`${it.productId}-${i}`} className="flex items-center gap-3 px-3 py-2">
                    {it.image ? <img src={it.image} alt="" className="w-10 h-10 rounded object-cover border border-bone shrink-0" /> : <span className="w-10 h-10 rounded bg-bone shrink-0" />}
                    <div className="flex-1 min-w-0">
                      <p className="text-carbon font-medium truncate">{it.name}</p>
                      <p className="text-[12px] text-slate">
                        {it.quantity} × {money(it.price, order.currency)} · {it.type}
                        {it.options?.length ? ` · ${it.options.map(o => `${o.name}: ${o.value}`).join(', ')}` : ''}
                        {it.returnStatus ? ` · return ${it.returnStatus}` : ''}
                        {it.refundedAmount ? ` · refunded ${money(it.refundedAmount, order.currency)}` : ''}
                      </p>
                    </div>
                    <span className="font-semibold text-carbon tabular-nums">{money(it.totalPrice, order.currency)}</span>
                  </li>
                ))}
              </ul>
              {so.cancelReason && <p className="px-3 py-2 text-[12px] text-error border-t border-bone">Cancelled: {so.cancelReason}</p>}
              {!!so.deliveryIssues?.length && (
                <ul className="px-3 py-2 border-t border-bone bg-warning/5 flex flex-col gap-0.5 text-[12px]">
                  {so.deliveryIssues.slice(-4).map((d, i) => (
                    <li key={i} className="text-charcoal">
                      <span className="font-semibold">{DELIVERY_ISSUE_LABEL[d.kind]}</span>
                      {d.reason ? ` — ${d.reason}` : ''}{d.rescheduledFor ? ` — new date ${new Date(d.rescheduledFor).toLocaleDateString()}` : ''}{d.note ? ` · ${d.note}` : ''}
                      <span className="text-slate"> · {when(d.at)}</span>
                    </li>
                  ))}
                </ul>
              )}
              {shippedPhysical(so) && (
                <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-t border-bone">
                  <span className="text-[11px] text-slate uppercase tracking-[0.06em] font-semibold mr-auto">Delivery{so.deliveryAttempts ? ` · ${so.deliveryAttempts} failed attempt(s)` : ''}</span>
                  <Button variant="ghost" size="xs" onClick={() => openAction('failedDelivery', so.id)}>Failed attempt</Button>
                  <Button variant="ghost" size="xs" onClick={() => openAction('reschedule', so.id)}>Reschedule</Button>
                  <Button variant="ghost" size="xs" onClick={() => openAction('rto', so.id)}>Returned to sender</Button>
                </div>
              )}
              {isAdminManaged(so) && (
                <div className="flex flex-wrap items-center gap-2 px-3 py-2 border-t border-bone bg-cream/40">
                  {shippingPkg === so.id ? (
                    <div className="flex flex-col gap-2 w-full">
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                        <Input label="Tracking number *" value={trackingDraft.trackingNumber} onChange={e => setTrackingDraft(d => ({ ...d, trackingNumber: e.target.value }))} placeholder="e.g. LE123456789PK" />
                        <Input label="Carrier" value={trackingDraft.carrier} onChange={e => setTrackingDraft(d => ({ ...d, carrier: e.target.value }))} placeholder="e.g. TCS, Leopards" />
                        <Input label="Tracking link" value={trackingDraft.trackingUrl} onChange={e => setTrackingDraft(d => ({ ...d, trackingUrl: e.target.value }))} placeholder="https://…" />
                      </div>
                      <div className="flex gap-2 justify-end">
                        <Button variant="outline" size="xs" onClick={() => setShippingPkg(null)} disabled={!!statusBusy}>Cancel</Button>
                        <Button variant="primary" size="xs" onClick={() => void shipPackage(so)} loading={statusBusy === so.id} disabled={!!statusBusy} icon={<Truck size={13} />}>Mark shipped</Button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <span className="text-[11px] text-slate uppercase tracking-[0.06em] font-semibold mr-auto">Edudeen-fulfilled</span>
                      {so.status === 'pending' && (
                        <Button variant="outline" size="xs" onClick={() => void changePackageStatus(so, 'processing')} loading={statusBusy === so.id} disabled={!!statusBusy}>Mark processing</Button>
                      )}
                      {(so.status === 'pending' || so.status === 'processing') && (
                        <Button variant="outline" size="xs" title={held ? 'Release the hold first' : undefined} onClick={() => { setShippingPkg(so.id); setTrackingDraft({ carrier: '', trackingNumber: '', trackingUrl: '' }); setError(''); }} disabled={!!statusBusy || held} icon={<Truck size={13} />}>Mark shipped</Button>
                      )}
                      {so.status === 'shipped' && (
                        <Button variant="outline" size="xs" onClick={() => void changePackageStatus(so, 'delivered')} loading={statusBusy === so.id} disabled={!!statusBusy}>Mark delivered</Button>
                      )}
                      {(so.status === 'shipped' || so.status === 'delivered') && (order.isPaid || so.packageIsPaid) && (
                        <Button variant="primary" size="xs" onClick={() => void changePackageStatus(so, 'completed')} loading={statusBusy === so.id} disabled={!!statusBusy} icon={<CheckCircle2 size={13} />}>Mark completed</Button>
                      )}
                    </>
                  )}
                </div>
              )}
            </div>
          ))}

          <dl className="ml-auto w-full sm:w-[320px] flex flex-col gap-1 tabular-nums">
            <div className="flex justify-between"><dt className="text-slate">Subtotal</dt><dd>{money(order.subtotal, order.currency)}</dd></div>
            {discounts.map(([label, v]) => <div key={label} className="flex justify-between"><dt className="text-slate">{label}</dt><dd className="text-success">−{money(v, order.currency)}</dd></div>)}
            <div className="flex justify-between"><dt className="text-slate">Shipping</dt><dd>{order.shippingFee ? money(order.shippingFee, order.currency) : 'Free'}</dd></div>
            {order.taxAmount > 0 && <div className="flex justify-between"><dt className="text-slate">Tax</dt><dd>{money(order.taxAmount, order.currency)}</dd></div>}
            <div className="flex justify-between border-t border-bone pt-1 mt-1 font-bold text-carbon"><dt>Total</dt><dd>{money(order.totalAmount, order.currency)}</dd></div>
          </dl>
          <StaffNotes entityType="order" entityId={id} className="pt-3 border-t border-bone" />
        </div>
      )}
      {order && action === 'refund' && <RefundModal order={order} onClose={() => setAction(null)} onDone={actionDone} />}
      {order && action === 'goodwill' && <GoodwillModal order={order} onClose={() => setAction(null)} onDone={actionDone} />}
      {order && action === 'hold' && <HoldModal order={order} onClose={() => setAction(null)} onDone={actionDone} />}
      {order && action === 'release' && <ReleaseModal order={order} onClose={() => setAction(null)} onDone={actionDone} />}
      {order && action === 'flag' && <FlagModal order={order} onClose={() => setAction(null)} onDone={actionDone} />}
      {order && action === 'codCall' && <CodCallModal order={order} onClose={() => setAction(null)} onDone={actionDone} />}
      {order && action === 'address' && <AddressModal order={order} onClose={() => setAction(null)} onDone={actionDone} />}
      {order && action === 'failedDelivery' && <FailedDeliveryModal order={order} sellerOrderId={actionPkg} onClose={() => setAction(null)} onDone={actionDone} />}
      {order && action === 'reschedule' && <RescheduleModal order={order} sellerOrderId={actionPkg} onClose={() => setAction(null)} onDone={actionDone} />}
      {order && action === 'rto' && <ReturnToSenderModal order={order} sellerOrderId={actionPkg} onClose={() => setAction(null)} onDone={actionDone} />}
      {order && action === 'tracking' && <TrackingModal order={order} sellerOrderId={actionPkg} onClose={() => setAction(null)} onDone={actionDone} />}
      {order && action === 'startReturn' && <StartReturnModal order={order} onClose={() => setAction(null)} onDone={actionDone} />}
      {order && action === 'reopen' && <ReopenModal order={order} onClose={() => setAction(null)} onDone={actionDone} />}
    </Modal>
  );
}

export function AdminOrders() {
  usePageTitle('Orders');
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') ?? '');
  const [status, setStatus] = useState(params.get('status') ?? '');
  const [paymentStatus, setPaymentStatus] = useState(params.get('payment') ?? '');
  const [paymentType, setPaymentType] = useState(params.get('method') ?? '');
  const [view, setView] = useState(params.get('view') ?? '');
  const [from, setFrom] = useState(params.get('from') ?? '');
  const [to, setTo] = useState(params.get('to') ?? '');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = usePageSize('admin.orders');
  const [rows, setRows] = useState<AdminOrderRow[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [openId, setOpenId] = useState<string | null>(params.get('order'));
  // ?store=<id> (from Seller operations): only that store's orders.
  const storeFilter = /^[a-f0-9]{24}$/i.test(params.get('store') ?? '') ? (params.get('store') as string) : '';
  const [reload, setReload] = useState(0);
  const [creating, setCreating] = useState(false);

  // Bulk cancel / mark-paid: one request per order through the same single-order
  // API the row-detail modal uses, so every order passes the same gates.
  const [selected, setSelected] = useState<Set<string | number>>(new Set());
  const [bulkMode, setBulkMode] = useState<'cancel' | 'markPaid' | 'hold' | 'release' | null>(null);
  const bulk = useBulkRunner<AdminOrderRow>(r => r.orderNumber);
  const cancelEligible = rows.filter(r => selected.has(r.id) && r.orderStatus !== 'cancelled' && r.orderStatus !== 'completed');
  // Single-store only — a multi-seller Cash on Delivery order pays off one package at a time (see "Mark package paid" in the detail modal).
  const markPaidEligible = rows.filter(r => selected.has(r.id) && r.paymentStatus === 'unpaid' && r.paymentType !== 'stripe' && r.stores.length === 1);
  const holdEligible = rows.filter(r => selected.has(r.id) && !r.onHold && r.orderStatus !== 'cancelled' && r.orderStatus !== 'completed');
  const releaseEligible = rows.filter(r => selected.has(r.id) && r.onHold);
  const bulkItems = { cancel: cancelEligible, markPaid: markPaidEligible, hold: holdEligible, release: releaseEligible };

  async function runBulkDecision(reason: string) {
    const mode = bulkMode;
    if (!mode) return;
    const res = mode === 'cancel' ? await bulk.run(cancelEligible, r => apiAdminCancelOrder(r.id, reason), 'cancelled')
      : mode === 'hold' ? await bulk.run(holdEligible, r => apiAdminHoldOrder(r.id, { reason }), 'put on hold')
      : mode === 'release' ? await bulk.run(releaseEligible, r => apiAdminReleaseOrder(r.id), 'released')
      : await bulk.run(markPaidEligible, r => apiMarkOrderPaid(r.id), 'marked paid');
    setBulkMode(null);
    setSelected(new Set());
    if (res) setReload(n => n + 1);
  }

  // Filters are kept in the URL so a view can be shared with a teammate.
  useEffect(() => {
    const next = new URLSearchParams();
    if (search) next.set('q', search);
    if (status) next.set('status', status);
    if (paymentStatus) next.set('payment', paymentStatus);
    if (paymentType) next.set('method', paymentType);
    if (view) next.set('view', view);
    if (from) next.set('from', from);
    if (to) next.set('to', to);
    if (openId) next.set('order', openId);
    setParams(next, { replace: true });
  }, [search, status, paymentStatus, paymentType, view, from, to, openId, setParams]);

  const query: AdminOrdersQuery = useMemo(() => ({
    q: search || undefined,
    status: (status || undefined) as AdminOrderStatus | undefined,
    paymentStatus: (paymentStatus || undefined) as AdminPaymentStatus | undefined,
    paymentType: (paymentType || undefined) as AdminPaymentType | undefined,
    view: (view || undefined) as AdminOrderView | undefined,
    from: from || undefined,
    to: to || undefined,
    storeId: storeFilter || undefined,
    page,
    limit: perPage,
  }), [search, status, paymentStatus, paymentType, view, from, to, storeFilter, page, perPage]);

  const quietRef = useRef(false);
  useLiveRefresh(['orders'], () => { quietRef.current = true; setReload(r => r + 1); });

  useEffect(() => {
    let alive = true;
    const quiet = quietRef.current;
    quietRef.current = false;
    if (!quiet) { setLoading(true); setError(''); }
    // Small delay so typing in the search box doesn't fire a request per key.
    const t = setTimeout(() => {
      apiAdminListOrders(query)
        .then(res => { if (alive) { setRows(res.data.items); setTotal(res.data.total); } })
        .catch(err => { if (alive && !quiet) setError(err instanceof Error ? err.message : 'Could not load orders.'); })
        .finally(() => { if (alive) setLoading(false); });
    }, 250);
    return () => { alive = false; clearTimeout(t); };
  }, [query, reload]);

  // Delivery-exception chip counts (quiet: a failed read just hides the numbers).
  const [exCounts, setExCounts] = useState<AdminExceptionCounts | null>(null);
  useEffect(() => {
    let alive = true;
    apiAdminOrderExceptionCounts().then(res => { if (alive) setExCounts(res.data); }).catch(() => { if (alive) setExCounts(null); });
    return () => { alive = false; };
  }, [reload]);

  // A selection only makes sense for the page of rows it was made on.
  const reset = (fn: () => void) => { fn(); setPage(1); setSelected(new Set()); };

  const columns: TableColumn<AdminOrderRow>[] = [
    { key: 'orderNumber', header: 'Order', render: r => <span className="text-[13px] font-semibold text-carbon whitespace-nowrap">{r.orderNumber}</span> },
    { key: 'createdAt', header: 'Placed', render: r => <span className="text-[12.5px] text-slate whitespace-nowrap">{when(r.createdAt)}</span> },
    { key: 'buyer', header: 'Buyer', render: r => r.buyer ? <div className="min-w-0"><p className="text-[13px] text-carbon truncate max-w-[180px]">{r.buyer.name}</p><p className="text-[12px] text-slate truncate max-w-[180px]">{r.buyer.email}</p><GuestOrderChip guest={r.isGuestOrder} phone={r.buyer.phone} /></div> : <span className="text-slate">—</span> },
    { key: 'stores', header: 'Store', render: r => (
      <div className="flex flex-col gap-1">
        <span className="text-[13px] text-graphite truncate max-w-[160px] inline-block">{r.stores.map(s => s.name).join(', ')}</span>
        {r.stores.filter(s => s.possibleDuplicate).map(s => <DuplicateChip key={s.id} other={s.possibleDuplicate} />)}
        {r.stores.filter(s => s.blockReason).map(s => <span key={s.id} className="block text-[12px] text-warning">{s.blockReason}</span>)}
      </div>
    ) },
    { key: 'itemCount', header: 'Items', align: 'right', render: r => <span className="text-[13px] tabular-nums">{r.itemCount}</span> },
    { key: 'totalAmount', header: 'Total', align: 'right', render: r => <span className="text-[13px] font-semibold text-charcoal tabular-nums whitespace-nowrap">{money(r.totalAmount, r.currency)}</span> },
    { key: 'payment', header: 'Payment', render: r => <div className="flex flex-col items-start gap-0.5"><StatusBadge status={r.paymentStatus} size="sm" /><span className="text-[12px] text-slate">{PAYMENT_TYPE_LABEL[r.paymentType] ?? r.paymentType}</span></div> },
    { key: 'orderStatus', header: 'Status', render: r => (
      <div className="flex flex-col items-start gap-0.5">
        <StatusBadge status={r.orderStatus} size="sm" />
        <span className="flex flex-wrap gap-1">
          {r.onHold && <span className="inline-flex items-center gap-0.5 rounded-full bg-warning/10 text-warning text-[11px] font-semibold px-1.5"><PauseCircle size={10} /> Hold</span>}
          {!!r.flags?.length && <span title={r.flags.map(f => FLAG_LABEL[f] ?? f).join(', ')} className="inline-flex items-center gap-0.5 rounded-full bg-error/10 text-error text-[11px] font-semibold px-1.5"><Flag size={10} /> {r.flags.length === 1 ? FLAG_LABEL[r.flags[0]] ?? 'Flagged' : `${r.flags.length} flags`}</span>}
          {r.deliveryIssue && <span className="rounded-full bg-info/10 text-info text-[11px] font-semibold px-1.5">Delivery issue</span>}
          {r.refunded && r.paymentStatus !== 'refunded' && <span className="rounded-full bg-bone text-charcoal text-[11px] font-semibold px-1.5">Refund</span>}
        </span>
      </div>
    ) },
  ];

  const anyFilter = !!(search || status || paymentStatus || paymentType || view || from || to);

  return (
    <>
      <AdminStudioHeader
        eyebrow="Edudeen team workspace · Commerce"
        title="Orders"
        subtitle="Every order on Edudeen. Search by order number, buyer name, email or phone."
        actions={<div className="flex items-center gap-2 flex-wrap justify-end">
          <ExportCsvButton kind="orders" params={{ status, paymentStatus, paymentType, from, to }} />
          <Button variant="outline" size="sm" icon={<RefreshCw size={13} />} onClick={() => setReload(n => n + 1)}>Refresh</Button>
          <Button variant="primary" size="sm" icon={<Plus size={13} />} onClick={() => setCreating(true)}>New order</Button>
        </div>}
      />
      <div className={`${ADMIN_GUTTER} pt-6 pb-8 flex flex-col gap-4`}>
        {bulk.message && <div role="status" className="bg-info-bg border border-info/30 rounded-lg px-4 py-2.5 text-[12.5px] text-carbon">{bulk.message}</div>}
        {storeFilter && (
          <div role="status" className="flex items-center gap-3 bg-info-bg border border-info/30 rounded-lg px-4 py-2.5 text-[12.5px] text-carbon">
            <span className="flex-1">Showing one store's orders only.</span>
            <button type="button" onClick={() => { const next = new URLSearchParams(params); next.delete('store'); setParams(next, { replace: true }); setPage(1); }} className="font-semibold underline bg-transparent border-none cursor-pointer text-brand-royal">Show all orders</button>
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Delivery exceptions">
          <span className="text-[12px] font-bold uppercase tracking-[0.08em] text-slate me-1">Delivery exceptions</span>
          {EXCEPTION_CHIPS.map(c => {
            const on = view === c.value;
            const n = exCounts?.[c.value];
            return (
              <button
                key={c.value}
                type="button"
                title={c.hint}
                aria-pressed={on}
                onClick={() => reset(() => setView(on ? '' : c.value))}
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] font-semibold cursor-pointer min-h-[36px] ${on ? 'bg-carbon text-white border-carbon' : 'bg-white text-carbon border-bone hover:bg-cream'}`}
              >
                <span>{c.label}</span>
                {n !== undefined && (
                  <span className={`rounded-full px-1.5 text-[11.5px] tabular-nums ${on ? 'bg-white/20 text-white' : n > 0 ? 'bg-error/10 text-error' : 'bg-bone text-slate'}`}>{n}</span>
                )}
              </button>
            );
          })}
        </div>
        <div className="bg-white border border-bone rounded-xl overflow-hidden">
          <div className="flex items-center gap-[10px] px-5 py-[14px] border-b border-bone flex-wrap">
            <SearchInput value={search} onChange={v => reset(() => setSearch(v))} placeholder="Order no., buyer, email or phone" className="flex-1 min-w-[260px] max-w-[420px]" />
            <FilterDropdown placeholder="Any status" options={ORDER_STATUS} value={status} onChange={v => reset(() => setStatus(v))} />
            <FilterDropdown placeholder="Any payment" options={PAYMENT_STATUS} value={paymentStatus} onChange={v => reset(() => setPaymentStatus(v))} />
            <FilterDropdown placeholder="Any method" options={PAYMENT_TYPE} value={paymentType} onChange={v => reset(() => setPaymentType(v))} />
            <FilterDropdown placeholder="All orders" options={VIEWS} value={view} onChange={v => reset(() => setView(v))} />
            <DateField id="orders-from" label="From" value={from} onChange={v => reset(() => setFrom(v))} />
            <DateField id="orders-to" label="To" value={to} onChange={v => reset(() => setTo(v))} />
            {anyFilter && (
              <button type="button" onClick={() => reset(() => { setSearch(''); setStatus(''); setPaymentStatus(''); setPaymentType(''); setView(''); setFrom(''); setTo(''); })}
                className="text-[12.5px] font-semibold text-carbon underline underline-offset-4 bg-transparent border-none cursor-pointer">Clear</button>
            )}
          </div>

          {error ? (
            <div className="px-5 py-8 text-center">
              <p className="text-[13px] text-error mb-3">{error}</p>
              <Button variant="outline" size="sm" onClick={() => setReload(n => n + 1)}>Try again</Button>
            </div>
          ) : (
            <Table
              cardsBelow="lg"
              columns={columns}
              data={rows}
              keyExtractor={r => r.id}
              loading={loading}
              onRowClick={r => setOpenId(r.id)}
              selectable
              selectedKeys={selected}
              onSelectionChange={setSelected}
              bulkActions={() => (
                <>
                  <Button size="xs" variant="outline" icon={<CheckCircle2 size={11} />} loading={bulk.busy} onClick={() => setBulkMode('markPaid')} disabled={markPaidEligible.length === 0}>Mark paid ({markPaidEligible.length})</Button>
                  <Button size="xs" variant="outline" icon={<XCircle size={11} />} loading={bulk.busy} onClick={() => setBulkMode('cancel')} disabled={cancelEligible.length === 0}>Cancel ({cancelEligible.length})</Button>
                  <Button size="xs" variant="outline" icon={<PauseCircle size={11} />} loading={bulk.busy} onClick={() => setBulkMode('hold')} disabled={holdEligible.length === 0}>Hold ({holdEligible.length})</Button>
                  <Button size="xs" variant="outline" icon={<PlayCircle size={11} />} loading={bulk.busy} onClick={() => setBulkMode('release')} disabled={releaseEligible.length === 0}>Release ({releaseEligible.length})</Button>
                </>
              )}
              emptyState={{
                icon: <ShoppingBag size={28} className="text-slate/50" />,
                title: anyFilter ? 'No orders match these filters' : 'No orders yet',
                description: anyFilter ? 'Try a different search or clear the filters.' : 'Orders show up here as soon as buyers check out.',
              }}
              pagination={{ page, total, perPage, onChange: p => { setPage(p); setSelected(new Set()); }, onPerPageChange: (n: number) => { setPerPage(n); setPage(1); setSelected(new Set()); }, label: 'orders' }}
            />
          )}
        </div>
      </div>

      {openId && <OrderDetailModal id={openId} onClose={() => setOpenId(null)} onChanged={() => setReload(n => n + 1)} />}

      {creating && (
        <CreateManualOrderModal
          onClose={() => setCreating(false)}
          onCreated={orderId => { setCreating(false); setReload(n => n + 1); setOpenId(orderId); }}
        />
      )}

      {bulkMode && (
        <BulkDecisionModal
          title={{
            cancel: `Cancel ${cancelEligible.length} order${cancelEligible.length === 1 ? '' : 's'}?`,
            markPaid: `Mark ${markPaidEligible.length} order${markPaidEligible.length === 1 ? '' : 's'} paid?`,
            hold: `Put ${holdEligible.length} order${holdEligible.length === 1 ? '' : 's'} on hold?`,
            release: `Release ${releaseEligible.length} order${releaseEligible.length === 1 ? '' : 's'}?`,
          }[bulkMode]}
          message={{
            cancel: "Each order is cancelled on its own, exactly like the single Cancel order action — items are refunded where the order was already paid. Orders already cancelled or completed were left out automatically.",
            markPaid: 'Each order is marked paid on its own, exactly like the single Mark as paid action. Only single-store, non-card orders that are still unpaid were included — a multi-seller Cash on Delivery order needs its packages marked individually from the order detail.',
            hold: "Sellers see a \"Don't ship\" banner and can't ship or book a courier until the hold is released. Orders already on hold, cancelled or completed were left out.",
            release: 'Sellers can ship these orders again and are told so.',
          }[bulkMode]}
          items={bulkItems[bulkMode].map(r => `${r.orderNumber} — ${money(r.totalAmount, r.currency)}`)}
          requireReason={bulkMode === 'cancel' || bulkMode === 'hold'}
          reasonLabel={bulkMode === 'hold' ? 'Reason (internal, at least 5 characters)' : 'Reason (shown to every buyer)'}
          confirmLabel={{ cancel: 'Cancel all', markPaid: 'Mark all paid', hold: 'Hold all', release: 'Release all' }[bulkMode]}
          danger={bulkMode === 'cancel'}
          busy={bulk.busy}
          progress={bulk.progress}
          onConfirm={reason => { void runBulkDecision(reason); }}
          onClose={() => setBulkMode(null)}
        />
      )}
    </>
  );
}

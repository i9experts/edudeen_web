import { isSelfCarrier } from '@/utils/carriers';
import { TrackPackageModal, canTrackPackage } from '@/features/buyer/components/TrackingTimeline';
import { DeliveryFeedback } from '@/features/buyer/components/DeliveryFeedback';
import { PickupHandoverCard } from '@/features/buyer/components/PickupHandoverCard';
import { titleCaseName } from '@/utils/formatName';
import { useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  Package, Truck, CheckCircle2, Clock, XCircle,
  ChevronDown, MapPin, Box, ShoppingBag,
  RotateCcw, Ban, Undo2, Star, Copy, Check, MessageSquare, Download, Info, PlayCircle,
} from 'lucide-react';
import { clsx } from 'clsx';
import { CANCEL_PRESETS } from '../utils/cancelReasons';
import { Card, EmptyState, Modal, Textarea, Button, SkeletonBox, PageHeader } from '@/components/comman/ui';
import {
  apiGetMyOrders, apiGetOrderById, apiCancelOrder, apiRequestReturn,
  type OrderSummary, type OrderLineItem,
} from '@/api/services/orders';
import { apiStartConversation } from '@/api/services/messaging';
import { ORDER_TABS, orderTab, shortOrderId, isStaleCod, type OrderTab } from './account/orderTabs';
import { reorderItems, hasVariantIds } from './account/orderActions';
import { DigitalItemAccess, BoughtFormatBadge, useDeliveryFormat, useAllCourses } from '@/features/buyer/components/DigitalItemAccess';
import { formatPrice, formatItemPrice } from '@/utils/formatPrice';
import { ApproxPrice } from '@/components/comman/ui/ApproxPrice';
import { formatAddress, formatPhone } from '@/utils/formatAddress';
import { PickupCollectFrom, isPickupOrder } from '@/features/buyer/components/PickupCollectFrom';
import { ProductCoverFallback } from '@/components/comman/marketplace/ProductCoverFallback';
import { useToast } from '@/contexts/ToastContext';
import { buildOrderProgress, OrderProgressTrack, OrderNextStep, isMultiPackageCod, PackagePayBadge } from './account/orderProgress';
import { statusLabel, orderStatusLabel, isAvailedOrder } from '@/constants/statusLabels';
import { localeDate } from '@/utils/localeTime';
import { usePagedList } from '@/hooks/usePagedList';
import { ListFooter } from '@/components/comman/ui/ListFooter';

// ─────────────────────────────────────────────────────────────────────────────
// Status config
// ─────────────────────────────────────────────────────────────────────────────
type OrderStatus = OrderSummary['orderStatus'];
const STATUS_CONFIG: Record<OrderStatus, { label: string; icon: typeof Clock; bg: string; text: string; border: string }> = {
  pending:    { label: 'Pending',    icon: Clock,        bg: '#FFF4DC', text: '#B36200', border: '#FDDFA0' },
  processing: { label: 'Processing', icon: RotateCcw,    bg: '#EEF0FF', text: '#3851D1', border: '#C7CEFF' },
  shipped:    { label: 'Shipped',    icon: Truck,        bg: '#E8F5FF', text: '#1A65A8', border: '#B3D8F7' },
  delivered:  { label: 'Delivered',  icon: CheckCircle2, bg: '#E3F4EA', text: '#1A6B35', border: '#A3D9B5' },
  completed:  { label: 'Completed',  icon: CheckCircle2, bg: '#E3F4EA', text: '#1A6B35', border: '#A3D9B5' },
  cancelled:  { label: 'Cancelled',  icon: XCircle,      bg: '#FFF0F0', text: '#C0392B', border: '#F5BCBC' },
};

// The order-level enum also has 'partially_shipped' (not in the OrderStatus
// union) — fall back to a real label instead of crashing on an unknown key.
const PAYMENT_TYPE_LABEL: Record<string, string> = {
  stripe: 'Card', cash_on_delivery: 'Cash on delivery', manual_bank_transfer: 'Bank transfer', wallet: 'Paid with wallet', free: 'Free',
};
/** Same sentence-case wording as the order detail page (was raw lower-case text like "cash on delivery"). */
function paymentTypeLabel(type?: string | null): string {
  if (!type) return '';
  if (PAYMENT_TYPE_LABEL[type]) return PAYMENT_TYPE_LABEL[type];
  const t = type.replace(/_/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

const PARTIALLY_SHIPPED = { label: 'Partially shipped', icon: Truck, bg: '#E8F5FF', text: '#1A65A8', border: '#B3D8F7' };

function StatusBadge({ status }: { status: OrderStatus }) {
  const cfg  = STATUS_CONFIG[status]
    ?? ((status as string) === 'partially_shipped'
      ? PARTIALLY_SHIPPED
      : { ...STATUS_CONFIG.pending, label: String(status).replace(/_/g, ' ') });
  const Icon = cfg.icon;
  return (
    <span
      className="inline-flex items-center gap-[5px] px-2.5 py-[4px] rounded-full text-[12px] font-bold border"
      style={{ background: cfg.bg, color: cfg.text, borderColor: cfg.border }}
    >
      <Icon size={9} />
      {cfg.label}
    </span>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Cancel / Return reason modal
// ─────────────────────────────────────────────────────────────────────────────
export function ReasonModal({
  title, confirmLabel, onClose, onSubmit, presets, dismissLabel = 'Cancel', destructive = false,
}: {
  title: string;
  confirmLabel: string;
  onClose: () => void;
  onSubmit: (reason: string) => Promise<void>;
  /** Preset reasons shown as chips; "Other" requires the note. */
  presets?: string[];
  dismissLabel?: string;
  destructive?: boolean;
}) {
  const [reason, setReason] = useState('');
  const [preset, setPreset] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError]   = useState('');

  const submit = async () => {
    const note = reason.trim();
    const full = presets && preset && preset !== 'Other' ? (note ? `${preset} — ${note}` : preset) : note;
    if (!full) { setError(presets ? 'Please choose a reason.' : 'Please provide a reason.'); return; }
    if (presets && preset === 'Other' && !note) { setError('Please add a short note.'); return; }
    setError('');
    setSaving(true);
    try {
      await onSubmit(full);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>{dismissLabel}</Button>
          <Button variant={destructive ? 'danger' : undefined} onClick={submit} loading={saving}>{confirmLabel}</Button>
        </>
      }
    >
      {presets && (
        <div className="flex flex-wrap gap-2 mb-3" role="radiogroup" aria-label="Reason">
          {presets.map(p => (
            <button
              key={p} type="button" role="radio" aria-checked={preset === p}
              onClick={() => { setPreset(p); setError(''); }}
              className={`text-[12.5px] font-semibold rounded-full px-3 py-[6px] border cursor-pointer transition-colors ${preset === p ? 'bg-brand-pale-orange text-brand-deep-orange border-brand-orange/40' : 'bg-white text-slate border-bone hover:bg-cream'}`}
            >{p}</button>
          ))}
        </div>
      )}
      <Textarea
        label={presets ? 'Note (optional)' : 'Reason'}
        rows={presets ? 3 : 4}
        placeholder="Tell us why…"
        value={reason}
        onChange={e => setReason(e.target.value)}
      />
      {error && <p className="text-[12px] text-error mt-2">{error}</p>}
    </Modal>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// OrderTimeline
// ─────────────────────────────────────────────────────────────────────────────
// Real statuses only: unpaid orders show "Awaiting payment" (never
// "Confirmed"), and shipped/delivered come from the seller orders with their
// real shippedAt/deliveredAt timestamps — see account/orderProgress.tsx.
function OrderTimeline({ order }: { order: OrderSummary }) {
  const onlyCourses = useAllCourses((order.stores ?? []).flatMap(s => s.items ?? []).filter(i => i.type === 'digital' && i.productId).map(i => i.productId));
  if (order.isFreeClaim && order.orderStatus !== 'cancelled') {
    return <p className="text-[13px] text-carbon">{onlyCourses
      ? 'You have already availed this free course. Start learning from your library anytime.'
      : 'You have already availed this free product. Download it from your library anytime.'}</p>;
  }
  const input = {
    orderStatus:   order.orderStatus,
    isPaid:        order.isPaid,
    paymentType:   order.paymentType,
    paymentStatus: order.paymentStatus,
    createdAt:     order.createdAt,
    paidAt:        order.paidAt ?? null,
    stores:        order.stores,
    shippingEstimate: order.shippingEstimate ?? null,
    pickup:        isPickupOrder(order),
  };
  const steps = buildOrderProgress(input);
  if (!steps) return null;
  return <><OrderProgressTrack steps={steps} /><OrderNextStep input={input} /></>;
}

// ─────────────────────────────────────────────────────────────────────────────
// OrderItemRow
// ─────────────────────────────────────────────────────────────────────────────
const REVIEWABLE_STATUSES = ['delivered', 'completed'];

function OrderItemRow({ item, orderId, orderStatus, currency }: { item: OrderLineItem; orderId: string; orderStatus: OrderStatus; currency: string }) {
  const isDigital = item.type === 'digital';
  const { format: boughtFormat } = useDeliveryFormat(isDigital ? item.productId : '');
  const learnFormat = boughtFormat === 'course';
  // Backend only accepts a verified review once the item is delivered/completed
  // (RatingService.checkVerifiedPurchase).
  const canReview = item.canReview ?? (!!item.productId && item.status !== 'cancelled'
    && (REVIEWABLE_STATUSES.includes(item.status) || REVIEWABLE_STATUSES.includes(orderStatus)));
  return (
    <div className="flex items-center justify-between gap-3 py-3 border-b border-bone last:border-0">
      <div className="flex items-center gap-3 min-w-0">
        {item.image ? (
          <img loading="lazy" decoding="async" src={item.image} alt="" className="w-12 h-12 rounded-lg object-cover border border-bone shrink-0" />
        ) : (
          <ProductCoverFallback name={item.name} size="xs" className="w-12 h-12 rounded-lg shrink-0" />
        )}
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap mb-[2px]">
            {item.productId ? (
              <Link to={`/product/${item.productId}`} className="text-[12px] font-semibold text-charcoal no-underline hover:text-brand-orange truncate">{item.name}</Link>
            ) : (
              <p className="text-[12px] font-semibold text-charcoal truncate">{item.name}</p>
            )}
            {isDigital && (learnFormat ? <BoughtFormatBadge productId={item.productId} /> : (
              <span className="shrink-0 text-[12px] font-bold px-1.5 py-[1px] rounded-full bg-[#eef0ff] text-[#3851d1]">Digital</span>
            ))}
            {item.status === 'cancelled' && (
              <span className="shrink-0 text-[12px] font-bold px-1.5 py-[1px] rounded-full bg-[#fff0f0] text-error">Cancelled</span>
            )}
            {item.returnStatus && item.returnStatus !== 'none' && (
              <span className="shrink-0 text-[12px] font-bold px-1.5 py-[1px] rounded-full bg-[#fff4dc] text-[#b36200] capitalize">
                Return {item.returnStatus.replace('_', ' ')}
              </span>
            )}
          </div>
          <p className="text-[12px] text-slate">SKU: {item.sku} · Qty: {item.quantity}</p>
        </div>
      </div>
      <div className="flex flex-col items-end gap-1.5 shrink-0">
        <p className="text-[12px] font-bold text-charcoal">{formatItemPrice(item.totalPrice, currency)}</p>
        {isDigital && item.productId && (
          <DigitalItemAccess orderId={orderId} productId={item.productId} />
        )}
        {canReview && (
          <Link
            to={`/product/${item.productId}#write-review`}
            className="flex items-center gap-[5px] text-[12px] font-semibold text-brand-orange hover:underline"
          >
            <Star size={11} /> Write a review
          </Link>
        )}
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// FilterTabs
// ─────────────────────────────────────────────────────────────────────────────
function FilterTabs({
  active, counts, onChange,
}: {
  active: OrderTab;
  counts: Record<string, number>;
  onChange: (v: OrderTab) => void;
}) {
  return (
    <div className="flex items-center gap-1 flex-wrap px-3 md:px-5 py-3 border-b border-bone">
      {ORDER_TABS.map(tab => {
        const count    = tab.key === 'all' ? counts.all : (counts[tab.key] ?? 0);
        const isActive = active === tab.key;
        return (
          <button
            key={tab.key}
            onClick={() => onChange(tab.key)}
            className={clsx(
              'flex items-center gap-1 px-3 py-[5px] rounded-[7px] text-[12px] font-semibold border cursor-pointer transition-all',
              isActive
                ? 'bg-brand-orange text-white border-brand-orange'
                : 'bg-white text-slate border-bone',
            )}
          >
            {tab.label}
            {count > 0 && (
              <span className={clsx(
                'min-w-[18px] h-[18px] px-1 rounded-full text-[12px] font-bold flex items-center justify-center',
                isActive ? 'bg-white/25 text-white' : 'bg-bone text-charcoal',
              )}>
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// OrderCard
// ─────────────────────────────────────────────────────────────────────────────
function OrderCard({ order, onChanged }: { order: OrderSummary; onChanged: () => void }) {
  const toast = useToast();
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(false);
  const [trackIdx, setTrackIdx] = useState<number | null>(null);
  const [modal, setModal] = useState<'cancel' | 'return' | null>(null);

  const items = (order.stores ?? []).flatMap(s => s.items ?? []);
  const allDigital = items.every(i => i.type === 'digital');
  const hasDigital = items.some(i => i.type === 'digital');

  const itemTypes = items.map(i => i.type);
  const availed = isAvailedOrder({ orderStatus: order.orderStatus, isFreeClaim: order.isFreeClaim, isPaid: order.isPaid, itemTypes });
  // Same rules as the API: availed / paid-digital orders are final (the API rejects them with a message).
  const canCancel = ['pending', 'processing'].includes(order.orderStatus)
    && !availed && !order.isFreeClaim && !(order.isPaid && hasDigital)
    && items.some(i => i.status !== 'cancelled');
  const canReturn = ['delivered', 'completed'].includes(order.orderStatus)
    && items.some(i => i.type === 'physical' && i.status !== 'cancelled' && (!i.returnStatus || i.returnStatus === 'none'));

  const addr = order.shippingAddress as Record<string, string> | undefined;

  const first = items[0];
  const extra = items.length - 1;
  // One button per store (a multi-store order has a separate seller for each package).
  const messageStores = (order.stores ?? []).filter(s => s.storeId) as (OrderSummary['stores'][number] & { storeName?: string | null })[];
  const canDownload = hasDigital && order.orderStatus !== 'cancelled' && (order.isPaid || !!order.isFreeClaim);
  // Free / digital items the buyer already owns cannot be bought again.
  const canBuyAgain = !order.isFreeClaim && items.some(i => !(i.type === 'digital' && i.price === 0));
  const onlyCourses = useAllCourses(items.filter(i => i.type === 'digital' && i.productId).map(i => i.productId));
  const [copied, setCopied] = useState(false);
  const [busy, setBusy] = useState<'contact' | 'again' | null>(null);

  const copyId = async () => {
    try {
      await navigator.clipboard.writeText(order.orderNumber);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch { toast.error('Could not copy the order ID.'); }
  };

  const messageSeller = async (storeId: string) => {
    setBusy('contact');
    try {
      const conv = await apiStartConversation({ storeId, orderId: order.orderId });
      navigate(`/account/messages?conversation=${conv._id}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not open the conversation.');
    } finally { setBusy(null); }
  };

  const buyAgain = async () => {
    setBusy('again');
    try {
      // Newer API returns variantId on list rows; otherwise fall back to the order detail.
      const groups = hasVariantIds(order.stores ?? []) ? order.stores : (await apiGetOrderById(order.orderId)).data.sellerOrders;
      const { added, skipped } = await reorderItems(groups);
      if (added === 0) { toast.error('These items can no longer be added to your cart.'); return; }
      if (skipped.length) toast.info(`Skipped (unavailable): ${skipped.join(', ')}`);
      navigate('/cart');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not add the items to your cart.');
    } finally { setBusy(null); }
  };

  return (
    <div className="border border-bone rounded-[12px] overflow-hidden bg-white">

      {/* Header — click to expand */}
      <button
        onClick={() => setExpanded(v => !v)}
        className="w-full text-start px-4 md:px-5 py-4 flex items-center gap-3 cursor-pointer bg-transparent border-none"
      >
        {first && (first.image ? (
          <img loading="lazy" decoding="async" src={first.image} alt="" className="w-14 h-14 rounded-lg object-cover border border-bone shrink-0" />
        ) : (
          <ProductCoverFallback name={first.name} size="xs" className="w-14 h-14 rounded-lg shrink-0" />
        ))}
        <div className="flex-1 min-w-0">
          <p className="flex items-baseline gap-1 text-[14px] font-semibold text-carbon mb-[4px] min-w-0">
            <span className="truncate">{first?.name ?? order.orderNumber}</span>
            {extra > 0 && <span className="shrink-0 text-slate font-medium">{`+${extra} more`}</span>}
          </p>
          {/* Phones: the total sits under the title so the name keeps its width. */}
          <p className="sm:hidden text-[13px] font-bold text-carbon mb-[4px]">{formatItemPrice(order.totalAmount, order.currency)}</p>
          <div className="flex items-center gap-2 flex-wrap mb-[4px]">
            {availed ? (
              <span className="inline-flex items-center gap-[5px] px-2.5 py-[4px] rounded-full text-[12px] font-bold bg-[#e3f4ea] text-[#1a6b35] border border-[#a3d9b5]">
                <CheckCircle2 size={9} /> {orderStatusLabel({ orderStatus: order.orderStatus, isFreeClaim: order.isFreeClaim, isPaid: order.isPaid, itemTypes })}
              </span>
            ) : (
              <>
                <StatusBadge status={order.orderStatus} />
                {order.isPaid
                  ? <span className="px-2 py-[3px] rounded-full text-[12px] font-bold bg-[#e3f4ea] text-[#1a6b35] border border-[#a3d9b5]">Paid</span>
                  : order.paymentStatus === 'partially_paid'
                  ? <span className="px-2 py-[3px] rounded-full text-[12px] font-bold bg-[#fff4dc] text-[#b36200] border border-[#f1d9a3]">{statusLabel('partially_paid')}</span>
                  : <span className="px-2 py-[3px] rounded-full text-[12px] font-bold bg-[#fff0f0] text-error border border-[#f5bcbc]">Unpaid</span>}
              </>
            )}
            {hasDigital && (
              <span className="px-2 py-[3px] rounded-full text-[12px] font-bold bg-[#eef0ff] text-[#3851d1] border border-[#c7ceff]">Digital</span>
            )}
          </div>
          <p className="text-[12px] text-slate">
            {localeDate(new Date(order.createdAt), { day: 'numeric', month: 'short', year: 'numeric' })}
            {' · '}{items.length} item{items.length !== 1 ? 's' : ''}
            {' · '}{paymentTypeLabel(order.paymentType)}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="text-end hidden sm:block">
            <p className="text-[12px] text-slate mb-[1px]">Total</p>
            <p className="text-[14px] font-bold text-carbon">{formatItemPrice(order.totalAmount, order.currency)}<ApproxPrice amount={order.totalAmount} currency={order.currency} /></p>
          </div>
          <div className={clsx(
            'w-7 h-7 rounded-full flex items-center justify-center bg-cream border border-bone transition-transform',
            expanded && 'rotate-180',
          )}>
            <ChevronDown size={13} className="text-slate" />
          </div>
        </div>
      </button>

      {isStaleCod(order) && (
        <p className="mx-4 md:mx-5 mb-3 flex items-start gap-1.5 rounded-lg bg-[#fff4dc] px-3 py-2 text-[12px] text-[#b36200]">
          <Info size={13} className="mt-[1px] shrink-0" />
          Seller has not confirmed yet - message the seller or cancel
        </p>
      )}

      {/* Always-visible follow-up actions */}
      <div className="px-4 md:px-5 pb-3 flex items-center gap-2 flex-wrap">
        <span className="inline-flex items-center gap-1 text-[12px] font-mono font-bold text-brand-deep-orange">
          {shortOrderId(order.orderNumber)}
          <button
            type="button"
            onClick={() => void copyId()}
            aria-label="Copy order ID"
            title="Copy order ID"
            className="size-6 rounded-md inline-flex items-center justify-center text-slate hover:text-brand-orange hover:bg-cream cursor-pointer bg-transparent border-none"
          >
            {copied ? <Check size={12} /> : <Copy size={12} />}
          </button>
        </span>
        <div className="ms-auto flex items-center gap-2 flex-wrap">
          {messageStores.map(s => (
            <Button key={s.storeId} variant="outline" size="sm" icon={<MessageSquare size={13} />} loading={busy === 'contact'} onClick={() => void messageSeller(s.storeId)}>
              {messageStores.length > 1 && s.storeName ? `Message ${s.storeName}` : 'Message seller'}
            </Button>
          ))}
          {canBuyAgain && (
            <Button variant="outline" size="sm" icon={<RotateCcw size={13} />} loading={busy === 'again'} onClick={() => void buyAgain()}>Buy again</Button>
          )}
          {canDownload && (
            <Button variant="outline" size="sm" icon={onlyCourses ? <PlayCircle size={13} /> : <Download size={13} />} to="/account/downloads">{onlyCourses ? 'Start learning' : 'Download'}</Button>
          )}
        </div>
      </div>

      {/* Expanded body */}
      {expanded && (
        <div className="border-t border-bone">

          {/* Items */}
          <div className="px-4 md:px-5 pt-4 pb-2">
            <div className="flex items-center gap-1.5 mb-1">
              <Box size={11} className="text-slate" />
              <p className="text-[12px] font-bold text-slate uppercase tracking-[0.07em]">Items ({items.length})</p>
            </div>
            {items.map((item, i) => (
              <OrderItemRow key={item.itemId ?? i} item={item} orderId={order.orderId} orderStatus={order.orderStatus} currency={order.currency} />
            ))}
          </div>

          {/* Multi-seller Cash on Delivery: each package is paid in cash on its own */}
          {isMultiPackageCod(order) && order.orderStatus !== 'cancelled' && (
            <div className="px-4 md:px-5 pb-4 pt-3 border-t border-bone">
              <p className="text-[12px] font-bold text-slate uppercase tracking-[0.07em] mb-2">Payment per package</p>
              <div className="flex flex-col gap-1.5">
                {order.stores.filter(s => typeof s.packageIsPaid === 'boolean' && s.status !== 'cancelled').map((s, i, arr) => (
                  <div key={s.storeId} className="flex items-center justify-between gap-3 text-[12px]">
                    <span className="text-slate">{`Package ${i + 1} of ${arr.length}`}</span>
                    <PackagePayBadge store={s} currency={order.currency} />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Delivery address */}
          {!allDigital && isPickupOrder(order) && order.pickupPoint && (
            <div className="px-4 md:px-5 pb-4 pt-3 border-t border-bone">
              <PickupCollectFrom point={order.pickupPoint} />
            </div>
          )}
          {!allDigital && addr && !isPickupOrder(order) && (
            <div className="px-4 md:px-5 pb-4 pt-3 border-t border-bone">
              <div className="flex items-center gap-1.5 mb-3">
                <MapPin size={11} className="text-slate" />
                <p className="text-[12px] font-bold text-slate uppercase tracking-[0.07em]">Delivery Address</p>
              </div>
              <div className="bg-cream rounded-[9px] px-3 md:px-4 py-3">
                <p className="text-[12px] font-semibold text-charcoal">{titleCaseName(addr.recipientName)}</p>
                <p className="text-[12px] text-slate mt-[2px]">{formatPhone(addr.phoneNumber)}</p>
                <p className="text-[12px] text-charcoal mt-[2px]">
                  {formatAddress([addr.addressLine1, addr.addressLine2, addr.city, addr.state, addr.zipCode])}
                </p>
              </div>
            </div>
          )}

          {/* Timeline */}
          {!allDigital && order.orderStatus !== 'cancelled' && (
            <div className="px-4 md:px-5 pb-4 pt-3 border-t border-bone">
              <p className="text-[12px] font-bold text-slate uppercase tracking-[0.07em] mb-4">Order Progress</p>
              <OrderTimeline order={order} />
            </div>
          )}

          {/* Shipment tracking — one entry per store that has shipped */}
          {!order.isFreeClaim && order.stores?.some(s => s.status !== 'cancelled' && canTrackPackage(s)) && (
            <div className="px-4 md:px-5 pb-4 pt-3 border-t border-bone">
              <div className="flex items-center gap-1.5 mb-3">
                <Truck size={11} className="text-slate" />
                <p className="text-[12px] font-bold text-slate uppercase tracking-[0.07em]">Tracking</p>
              </div>
              <div className="flex flex-col gap-2">
                {order.stores.filter(s => s.status !== 'cancelled' && canTrackPackage(s)).map(s => (
                  <div key={s.storeId} className="bg-cream rounded-[9px] px-3 md:px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
                    <div className="min-w-0">
                      <p className="text-[12px] font-semibold text-charcoal">{isSelfCarrier(s.tracking?.carrier) ? 'Delivered by the seller' : (s.tracking?.carrier || 'Courier')}</p>
                      <p className="text-[12px] text-slate break-all">{[s.tracking?.trackingNumber, s.tracking?.expectedDeliveryDate ? `Expected by ${localeDate(new Date(s.tracking.expectedDeliveryDate), { dateStyle: 'medium' })}` : ''].filter(Boolean).join(' · ') || (s.deliveredAt ? 'Delivered' : 'On its way')}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTrackIdx(order.stores.indexOf(s))}
                      className="inline-flex items-center gap-1 min-h-[44px] px-3 rounded-lg border border-bone bg-white text-[12.5px] font-bold text-brand-orange cursor-pointer hover:border-brand-orange shrink-0"
                    >
                      <Truck size={13} /> Track package
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
          {/* Pickup point: where the parcel waits + the collection code (only while it is ready) */}
          {order.stores?.some(s => s.pickup && s.pickup.state !== 'none') && (
            <div className="px-4 md:px-5 pb-4 border-t border-bone -mt-px">
              {order.stores.filter(s => s.fulfillmentType !== 'digital').map((s, n, physical) => (
                <PickupHandoverCard
                  key={s.storeId}
                  pkg={s}
                  point={order.pickupPoint}
                  title={physical.length > 1 ? `Package ${n + 1} of ${physical.length}${s.storeName ? ` · ${s.storeName}` : ''}` : undefined}
                />
              ))}
            </div>
          )}
          {/* Delivered? "Received" / "Not received" (the API decides who sees the buttons) */}
          {!order.isFreeClaim && order.stores?.some(s => s.canConfirmReceived || s.canReportNotReceived || s.buyerConfirmedAt || s.notReceivedOpen) && (
            <div className="px-4 md:px-5 pb-4 border-t border-bone -mt-px">
              {order.stores.filter(s => s.fulfillmentType !== 'digital').map((s, n, physical) => (
                <DeliveryFeedback
                  key={s.storeId}
                  orderId={order.orderId}
                  pkg={s}
                  onChanged={onChanged}
                  title={physical.length > 1 ? `Package ${n + 1} of ${physical.length}${s.storeName ? ` · ${s.storeName}` : ''}` : undefined}
                />
              ))}
            </div>
          )}
          {trackIdx !== null && order.stores[trackIdx] && (() => {
            const physical = order.stores.filter(st => st.fulfillmentType !== 'digital');
            const s = order.stores[trackIdx];
            const n = physical.indexOf(s);
            return (
              <TrackPackageModal
                order={order}
                packages={[{ pkg: s, title: physical.length > 1 && n >= 0 ? `Package ${n + 1} of ${physical.length}${s.storeName ? ` · ${s.storeName}` : ''}` : undefined }]}
                onClose={() => setTrackIdx(null)}
              />
            );
          })()}

          {/* Price summary */}
          <div className="px-4 md:px-5 py-3 bg-cream border-t border-bone flex flex-col gap-[6px]">
            <div className="flex justify-between text-[12px]">
              <span className="text-slate">Subtotal</span>
              <span className="font-medium text-charcoal">{formatPrice(order.subtotal, order.currency)}</span>
            </div>
            {!allDigital && (
              <div className="flex justify-between text-[12px]">
                <span className="text-slate">Shipping</span>
                <span className="font-medium text-charcoal">
                  {order.shippingFee === 0 ? 'Free' : `${formatPrice(order.shippingFee, order.currency)}`}
                </span>
              </div>
            )}
            <div className="flex justify-between text-[13px] font-bold pt-2 border-t border-bone">
              <span className="text-charcoal">Total</span>
              <span className="text-carbon">{formatItemPrice(order.totalAmount, order.currency)}</span>
            </div>
          </div>

          {/* Actions */}
          <div className="px-4 md:px-5 py-3 border-t border-bone flex items-center gap-2 justify-end flex-wrap">
              <Link
                to={`/account/orders/${order.orderId}`}
                className="me-auto flex items-center gap-[6px] px-3 py-[7px] rounded-[8px] text-[12px] font-semibold border border-bone bg-white text-charcoal no-underline"
              >
                Order details &amp; invoice
              </Link>
              {canReturn && (
                <button
                  onClick={() => setModal('return')}
                  className="flex items-center gap-[6px] px-3 py-[7px] rounded-[8px] text-[12px] font-semibold border border-bone bg-white text-charcoal cursor-pointer"
                >
                  <Undo2 size={12} /> Request Return
                </button>
              )}
              {canCancel && (
                <button
                  onClick={() => setModal('cancel')}
                  className="flex items-center gap-[6px] px-3 py-[7px] rounded-[8px] text-[12px] font-semibold border border-[#f5bcbc] bg-[#fff0f0] text-error cursor-pointer"
                >
                  <Ban size={12} /> Cancel Order
                </button>
              )}
          </div>
        </div>
      )}

      {modal === 'cancel' && (
        <ReasonModal
          title="Cancel Order"
          confirmLabel="Cancel order"
          dismissLabel="Keep order"
          destructive
          presets={CANCEL_PRESETS}
          onClose={() => setModal(null)}
          onSubmit={async reason => {
            await apiCancelOrder(order.orderId, { reason });
            toast.success('Order cancelled');
            onChanged();
          }}
        />
      )}
      {modal === 'return' && (
        <ReasonModal
          title="Request Return"
          confirmLabel="Submit Request"
          onClose={() => setModal(null)}
          onSubmit={async reason => {
            await apiRequestReturn(order.orderId, { reason });
            toast.success('Return request submitted');
            onChanged();
          }}
        />
      )}
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// OrdersTab  — routed at /account/orders
// ─────────────────────────────────────────────────────────────────────────────
// The whole history is loaded (newest first, in pages of 100, up to 1,000 orders) so the status tabs and their
// counts cover every order; the list is then paged in the browser (25 / 50 / 100 per page).
const ORDERS_FETCH_SIZE = 100;
const ORDERS_FETCH_MAX_PAGES = 10;

async function loadAllOrders(): Promise<{ orders: OrderSummary[]; total: number }> {
  const first = await apiGetMyOrders({ page: 1, limit: ORDERS_FETCH_SIZE });
  const total = first.data.pagination?.total ?? (first.data.orders ?? []).length;
  const pages = Math.min(Math.ceil(total / ORDERS_FETCH_SIZE), ORDERS_FETCH_MAX_PAGES);
  const rest = pages > 1
    ? await Promise.all(Array.from({ length: pages - 1 }, (_, i) => apiGetMyOrders({ page: i + 2, limit: ORDERS_FETCH_SIZE })))
    : [];
  return { orders: [first, ...rest].flatMap(r => r.data.orders ?? []), total };
}

export function OrdersTab() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [activeFilter, setActiveFilterRaw] = useState<OrderTab>(() => {
    const s = searchParams.get('status');
    return ORDER_TABS.some(t => t.key === s) ? (s as OrderTab) : 'all';
  });

  useEffect(() => {
    const next = new URLSearchParams(searchParams);
    if (activeFilter === 'all') next.delete('status');
    else next.set('status', activeFilter);
    setSearchParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeFilter]);
  const [orders, setOrders]   = useState<OrderSummary[]>([]);
  const [totalOrders, setTotalOrders] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError]     = useState('');
  const [refreshKey, setRefreshKey] = useState(0);

  const refetch = useCallback(() => { setRefreshKey(k => k + 1); }, []);

  // Order placed / paid / shipped / delivered anywhere: re-read quietly (list stays on screen, no skeleton).
  const quietRef = useRef(false);
  useLiveRefresh(['orders'], () => { quietRef.current = true; setRefreshKey(k => k + 1); });

  useEffect(() => {
    let cancelled = false;
    const quiet = quietRef.current;
    quietRef.current = false;
    if (!quiet) setLoading(true);
    loadAllOrders()
      .then(res => {
        if (cancelled) return;
        setOrders(res.orders);
        setTotalOrders(res.total);
      })
      .catch((err: unknown) => { if (!cancelled && !quiet) setError(err instanceof Error ? err.message : 'Failed to load orders.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [refreshKey]);

  const filtered = useMemo(() => (activeFilter === 'all'
    ? orders
    : orders.filter(o => orderTab(o) === activeFilter)), [orders, activeFilter]);
  const { pageItems, anchor: listTop, footer: pageFooter, setPage: setListPage } = usePagedList(filtered, 'account.orders');
  // A new tab starts at its first page.
  const setActiveFilter = (t: OrderTab) => { setActiveFilterRaw(t); setListPage(1); };

  // Same mapping as the filter above, so every count equals its list length.
  const counts: Record<string, number> = { all: orders.length };
  for (const o of orders) counts[orderTab(o)] = (counts[orderTab(o)] ?? 0) + 1;

  return (
    <div>
    <Card padding="none">
      {/* Header — desktop only; mobile's AccountLayout top bar already shows "Orders". */}
      <div className="hidden lg:block px-5 pt-5 pb-4 border-b border-bone">
        <PageHeader
          eyebrow="Account"
          title="Orders"
          description={`${totalOrders} order${totalOrders !== 1 ? 's' : ''} placed`}
        />
      </div>

      {/* Filter tabs */}
      <FilterTabs active={activeFilter} counts={counts} onChange={setActiveFilter} />

      {/* Content */}
      {loading ? (
        <div className="p-5 flex flex-col gap-3">
          {[1, 2, 3].map(i => (
            <SkeletonBox key={i} height={78} rounded="12px" />
          ))}
        </div>
      ) : error ? (
        <div className="flex flex-col items-center gap-3 py-10">
          <p className="text-[13px] text-error text-center">{error}</p>
          <Button variant="outline" size="sm" onClick={refetch}>Try again</Button>
        </div>
      ) : orders.length === 0 ? (
        <EmptyState
          icon={<ShoppingBag size={28} className="text-brand-orange opacity-55" />}
          title="No orders yet"
          description="Your order history will appear here once you make your first purchase."
          action={{ label: 'Browse resources', onClick: () => navigate('/'), icon: <ShoppingBag size={14} /> }}
          className="py-12"
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={<Package size={28} className="text-brand-orange opacity-55" />}
          title={`No ${activeFilter} orders`}
          description="No orders match this filter."
          className="py-10"
        />
      ) : (
        <div ref={listTop} className="p-5 flex flex-col gap-3 scroll-mt-20">
          {pageItems.map(order => (
            <OrderCard key={order.orderId} order={order} onChanged={refetch} />
          ))}
          <ListFooter {...pageFooter} label="orders" className="pt-2" />
          {totalOrders > orders.length && (
            <p className="m-0 text-center text-[12px] text-slate">Showing your newest {orders.length.toLocaleString()} orders.</p>
          )}
        </div>
      )}
    </Card>
    </div>
  );
}

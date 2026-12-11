import { useEffect, useMemo, useState } from 'react';
import { track } from '@/utils/growthTracker';
import { addressLines } from '@/utils/address';
import { titleCaseName } from '@/utils/formatName';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { apiGetOrdersByCheckout, type OrderSummary as MyOrderSummary } from '@/api/services/orders';
import { AdvanceDueLoader } from '@/features/buyer/components/AdvanceDueCard';
import { usePageTitle } from '@/hooks/usePageTitle';
import {
  CheckCircle2, MapPin, Package, ShoppingBag, Download,
  ArrowRight, Box, Star, ClipboardList,
} from 'lucide-react';
import type { PlacedOrder, OrderItem, OrderDeliveryAddress } from '@/api/services/payment';
import { DigitalItemAccess, BoughtFormatBadge, useDeliveryFormat } from '@/features/buyer/components/DigitalItemAccess';
import { NextUpRail } from '@/features/buyer/components/NextUpRail';
import { PickupCollectFrom } from '@/features/buyer/components/PickupCollectFrom';
import { clsx } from 'clsx';
import { Button } from '@/components/comman/ui/Button';
import { BuyerNavbar, Footer } from '@/components/comman/ui';
import { formatMoney } from '@/utils/currency';
import { formatItemPrice } from '@/utils/formatPrice';
import { ApproxPrice } from '@/components/comman/ui/ApproxPrice';
import { buildOrderProgress, OrderProgressTrack, OrderNextStep, isMultiPackageCod, PackagePayBadge, type ProgressStoreInput } from './account/orderProgress';
import { statusLabel, orderStatusLabel, isAvailedOrder } from '@/constants/statusLabels';
import { localeDate } from '@/utils/localeTime';

// ─────────────────────────────────────────────────────────────────────────────
// OrderItemRow
// ─────────────────────────────────────────────────────────────────────────────
function OrderItemRow({ item, orderId, currency, canReview }: { item: OrderItem; orderId: string; currency: string; canReview: boolean }) {
  const isDigital = item.type === 'digital';
  const { format } = useDeliveryFormat(isDigital ? (item.productId ?? '') : '');
  const learnFormat = format === 'course';
  return (
    <div className="flex items-center justify-between gap-3 py-3 border-b border-bone last:border-0">
      <div className="flex items-center gap-3 min-w-0">
        <div className={clsx(
          'w-9 h-9 rounded-[8px] flex items-center justify-center shrink-0',
          isDigital ? 'bg-[#eef0ff]' : 'bg-brand-pale-orange',
        )}>
          {isDigital
            ? <Download size={14} className="text-[#3851d1]" />
            : <Package  size={14} className="text-brand-orange" />
          }
        </div>
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 flex-wrap mb-[2px]">
            <p className="text-[13px] font-semibold text-charcoal leading-tight truncate">{item.name}</p>
            {isDigital && (learnFormat ? <BoughtFormatBadge productId={item.productId ?? ''} /> : (
              <span className="shrink-0 text-[12px] font-bold px-1.5 py-[1px] rounded-full bg-[#eef0ff] text-[#3851d1] uppercase tracking-wide">
                Digital
              </span>
            ))}
          </div>
          <p className="text-[12px] text-slate">
            SKU: {item.sku} · Qty: {item.quantity}
          </p>
        </div>
      </div>
      <div className="flex flex-col items-end gap-1.5 shrink-0">
        <p className="text-[13px] font-bold text-charcoal">{formatItemPrice(item.totalPrice, currency)}</p>
        {isDigital && item.productId && (
          <DigitalItemAccess orderId={orderId} productId={item.productId} />
        )}
        {isDigital && canReview && item.productId && (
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
// OrderItemsSection
// ─────────────────────────────────────────────────────────────────────────────
function OrderItemsSection({ items, orderId, currency, canReview }: { items: OrderItem[]; orderId: string; currency: string; canReview: boolean }) {
  return (
    <section>
      <div className="flex items-center gap-2 mb-1">
        <Box size={13} className="text-slate" />
        <h3 className="text-[12px] font-bold text-slate uppercase tracking-[0.07em]">
          Items ({items.length})
        </h3>
      </div>
      <div>
        {items.map((item, i) => (
          <OrderItemRow key={i} item={item} orderId={orderId} currency={currency} canReview={canReview} />
        ))}
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// AddressSection
// ─────────────────────────────────────────────────────────────────────────────
function AddressSection({ addr }: { addr: OrderDeliveryAddress }) {
  const { street, region } = addressLines(addr);
  return (
    <section className="pt-4 mt-1 border-t border-bone">
      <div className="flex items-center gap-2 mb-3">
        <MapPin size={13} className="text-slate" />
        <h3 className="text-[12px] font-bold text-slate uppercase tracking-[0.07em]">Delivery Address</h3>
      </div>
      <div className="bg-cream rounded-[10px] px-4 py-3 flex flex-col gap-[3px]">
        <p className="text-[13px] font-semibold text-charcoal">{titleCaseName(addr.recipientName)}</p>
        <p className="text-[12px] text-slate">{addr.phoneNumber}</p>
        <p className="text-[12px] text-charcoal">
          {street}
        </p>
        {region && <p className="text-[12px] text-charcoal">{region}</p>}
      </div>
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// OrderTimeline — shows status flow for physical orders
// ─────────────────────────────────────────────────────────────────────────────
// Real statuses only — unpaid card/bank orders show "Awaiting payment", COD
// shows "Confirmed · Pay on delivery", and delivered/completed both reach the
// final step (see account/orderProgress.tsx).
function OrderTimeline({ order }: { order: PlacedOrder }) {
  const input = {
    orderStatus: order.orderStatus,
    isPaid:      order.isPaid,
    paymentType: order.paymentMethod,
    paymentStatus: order.paymentStatus,
    createdAt:   order.orderDate,
    paidAt:      order.paymentDate,
    shippingEstimate: order.shippingEstimate ?? null,
    pickup:      order.deliveryType === 'pickup',
  };
  const steps = buildOrderProgress(input);
  if (!steps) {
    return (
      <section className="pt-4 mt-1 border-t border-bone">
        <p className="text-[12px] font-semibold text-error">This order was cancelled.</p>
      </section>
    );
  }
  return (
    <section className="pt-4 mt-1 border-t border-bone">
      <h3 className="text-[12px] font-bold text-slate uppercase tracking-[0.07em] mb-4">Order Progress</h3>
      <OrderProgressTrack steps={steps} />
      <OrderNextStep input={input} />
    </section>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// OrderCard
// ─────────────────────────────────────────────────────────────────────────────
function OrderCard({ order }: { order: PlacedOrder }) {
  const allDigital = order.items.every(i => i.type === 'digital');
  // The same status wording as the orders list / detail / dashboard: a free or fully-digital paid order is "Availed", never "Pending".
  const statusInput = { orderStatus: order.orderStatus, isFreeClaim: allDigital && order.paymentMethod === 'free', isPaid: order.isPaid, itemTypes: order.items.map(i => i.type) };
  const availed = isAvailedOrder(statusInput);

  return (
    <article className="bg-white rounded-[14px] border border-bone overflow-hidden">

      {/* Card header */}
      <header className="px-5 py-4 border-b border-bone flex items-center justify-between gap-3 flex-wrap">
        <div>
          <p className="text-[12px] font-semibold text-slate uppercase tracking-[0.08em] mb-[3px]">Order</p>
          <p className="text-[16px] font-bold text-brand-deep-orange font-mono leading-none">
            {order.orderNumber}
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <span className={clsx(
            'px-3 py-1 rounded-full text-[12px] font-bold uppercase tracking-wide',
            availed || order.orderStatus === 'completed' ? 'bg-[#e3f4ea] text-[#1a6b35]'
            : order.orderStatus === 'cancelled' ? 'bg-error-bg text-error'
            : 'bg-[#fff4dc] text-[#b36200]',
          )}>
            {orderStatusLabel(statusInput)}
          </span>
          <span className="px-3 py-1 rounded-full text-[12px] font-semibold bg-bone text-slate capitalize">
            {order.paymentMethod.replace(/_/g, ' ')}
          </span>
          {order.isPaid && order.paymentMethod !== 'free' && (
            <span className="px-3 py-1 rounded-full text-[12px] font-bold bg-[#e3f4ea] text-[#1a6b35]">
              Paid
            </span>
          )}
          {!order.isPaid && order.paymentStatus === 'partially_paid' && (
            <span className="px-3 py-1 rounded-full text-[12px] font-bold bg-[#fff4dc] text-[#b36200]">
              {statusLabel('partially_paid')}
            </span>
          )}
        </div>
      </header>

      {/* Card body */}
      <div className="px-5 py-4 flex flex-col gap-0">
        {/* Reviews are only accepted once an item is delivered/completed
            (RatingService.checkVerifiedPurchase) — for a paid digital order
            that's as soon as the order is marked completed. */}
        <OrderItemsSection
          items={order.items} orderId={order.orderId} currency={order.currency}
          canReview={order.isPaid && order.orderStatus === 'completed'}
        />
        {isMultiPackageCod({ paymentType: order.paymentMethod, stores: order.packages as ProgressStoreInput[] | undefined }) && (
          <section className="pt-4 mt-1 border-t border-bone">
            <h3 className="text-[12px] font-bold text-slate uppercase tracking-[0.07em] mb-2">Payment per package</h3>
            <p className="text-[12px] text-slate mb-2">Each seller delivers separately, so you will pay each package in cash when it arrives. Keep the amount for every package ready.</p>
            <div className="flex flex-col gap-1.5">
              {order.packages!.filter(p => typeof p.packageIsPaid === 'boolean' && p.status !== 'cancelled').map((p, i, arr) => (
                <div key={p.storeId} className="flex items-center justify-between gap-3 text-[12px]">
                  <span className="text-slate">{`Package ${i + 1} of ${arr.length}`}</span>
                  <PackagePayBadge store={p as ProgressStoreInput} currency={order.currency} />
                </div>
              ))}
            </div>
          </section>
        )}
        {!allDigital && order.deliveryType === 'pickup' && order.pickupPoint && (
          <section className="pt-4 mt-1 border-t border-bone"><PickupCollectFrom point={order.pickupPoint} /></section>
        )}
        {!allDigital && order.deliveryAddress && order.deliveryType !== 'pickup' && <AddressSection addr={order.deliveryAddress} />}
        {!allDigital && <OrderTimeline order={order} />}
      </div>

      {/* Price footer — always the order's own real charged currency
          (never the buyer's current display preference, which may have
          changed since this order was placed). */}
      <footer className="px-5 py-4 bg-cream border-t border-bone">
        <div className="flex flex-col gap-2">
          <div className="flex justify-between text-[12px]">
            <span className="text-slate">Subtotal</span>
            <span className="font-medium text-charcoal">{formatItemPrice(order.summary.subtotal, order.currency)}</span>
          </div>
          {!allDigital && (
            <div className="flex justify-between text-[12px]">
              <span className="text-slate">Shipping</span>
              <span className="font-medium text-charcoal">
                {order.summary.shipping === 0 ? 'Free' : `${formatMoney(order.summary.shipping, order.currency)}`}
              </span>
            </div>
          )}
          <div className="flex justify-between text-[14px] font-bold pt-2 border-t border-bone">
            <span className="text-charcoal">Total</span>
            <span className="text-charcoal text-end">{formatItemPrice(order.summary.total, order.currency)}<ApproxPrice amount={order.summary.total} currency={order.currency} /></span>
          </div>
        </div>
      </footer>

    </article>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// SuccessHero
// ─────────────────────────────────────────────────────────────────────────────
function SuccessHero({ orders }: { orders: PlacedOrder[] }) {
  const firstDate   = orders[0]?.orderDate;
  const totalItems  = orders.reduce((s, o) => s + o.items.length, 0);
  const hasDigital  = orders.some(o => o.items.some(i => i.type === 'digital'));
  const hasPhysical = orders.some(o => o.items.some(i => i.type === 'physical'));

  return (
    <div className="bg-white rounded-[16px] border border-bone px-4 md:px-8 py-6 md:py-8 flex flex-col items-center text-center">

      {/* Icon */}
      <div className="relative mb-5">
        <div className="w-[72px] h-[72px] rounded-full bg-success-bg flex items-center justify-center">
          <CheckCircle2 size={38} className="text-success" />
        </div>
        <div className="absolute -top-1 -end-1 w-6 h-6 rounded-full bg-brand-orange flex items-center justify-center">
          <span className="text-white text-[12px] font-bold">{orders.length}</span>
        </div>
      </div>

      {/* Text */}
      <h1 className="text-[24px] font-bold text-carbon leading-tight mb-2">
        Order Confirmed!
      </h1>
      <p className="text-[13px] text-slate leading-[1.7] max-w-[360px] mb-5">
        {hasPhysical && hasDigital
          ? "Your physical items will be shipped and digital products are ready to use."
          : hasDigital
          ? "Your digital products are ready — open them from the cards below (download files, start a course or join a class)."
          : "We'll notify you once your order is packed and on its way."
        }
      </p>

      {/* Meta chips */}
      <div className="flex items-center gap-2 flex-wrap justify-center">
        {firstDate && (
          <div className="flex items-center gap-1.5 px-4 py-[7px] bg-cream rounded-[8px] border border-bone">
            <span className="text-[12px] text-slate">Placed</span>
            <span className="text-[12px] font-semibold text-charcoal">
              {localeDate(new Date(firstDate), {
                weekday: 'short', day: 'numeric', month: 'short', year: 'numeric',
              })}
            </span>
          </div>
        )}
        <div className="flex items-center gap-1.5 px-4 py-[7px] bg-cream rounded-[8px] border border-bone">
          <Package size={11} className="text-slate" />
          <span className="text-[12px] font-semibold text-charcoal">
            {totalItems} item{totalItems !== 1 ? 's' : ''}
          </span>
        </div>
        {hasDigital && (
          <div className="flex items-center gap-1.5 px-4 py-[7px] bg-[#eef0ff] rounded-[8px] border border-[#c7ceff]">
            <Download size={11} className="text-[#3851d1]" />
            <span className="text-[12px] font-semibold text-[#3851d1]">Ready to use</span>
          </div>
        )}
      </div>

    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// SummaryPanel — sticky right sidebar
// ─────────────────────────────────────────────────────────────────────────────
function SummaryPanel({ orders, navigate }: { orders: PlacedOrder[]; navigate: (p: string) => void }) {
  const grandTotal = orders.reduce((s, o) => s + o.summary.total, 0);

  return (
    <aside className="bg-white rounded-[14px] border border-bone overflow-hidden lg:sticky top-[76px]">

      <div className="px-5 py-4 border-b border-bone">
        <p className="text-[13px] font-bold text-charcoal">Order Summary</p>
        <p className="text-[12px] text-slate mt-[2px]">{orders.length} order{orders.length !== 1 ? 's' : ''} placed</p>
      </div>

      <div className="px-5 py-4 flex flex-col gap-3 border-b border-bone">
        {orders.map(order => (
          <div key={order.orderId} className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-[12px] font-bold text-brand-deep-orange font-mono leading-tight">{order.orderNumber}</p>
              <p className="text-[12px] text-slate mt-[1px]">{order.items.length} item{order.items.length !== 1 ? 's' : ''}</p>
            </div>
            <p className="text-[12px] font-semibold text-charcoal shrink-0">{formatItemPrice(order.summary.total, order.currency)}</p>
          </div>
        ))}
      </div>

      <div className="px-5 py-4 flex justify-between items-center border-b border-bone">
        <span className="text-[13px] font-bold text-charcoal">Grand Total</span>
        <span className="text-[15px] font-bold text-carbon">{formatItemPrice(grandTotal, orders[0]?.currency)}</span>
      </div>

      <div className="px-5 py-4 flex flex-col gap-2">
        <Button
          variant="primary" fullWidth
          className="justify-center! px-4! py-[11px]! rounded-[10px]!"
          icon={<ShoppingBag size={14} />}
          onClick={() => navigate('/')}
        >
          Continue Shopping
        </Button>
        <Button
          variant="outline" fullWidth
          className="justify-center! px-4! py-[11px]! rounded-[10px]!"
          icon={<ClipboardList size={14} />}
          iconRight={<ArrowRight size={13} />}
          onClick={() => navigate('/account/orders')}
        >
          View My Orders
        </Button>
      </div>

    </aside>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────────────────────────
// The last successful order(s) are kept for this tab's session so a refresh
// (which drops router `location.state`) still shows the confirmation instead
// of bouncing the buyer to the homepage.
const LAST_ORDER_KEY = 'edudeen_last_order_success';

// The copy is tagged with its checkout so another order's link never shows these orders.
function readStoredOrders(checkoutId?: string | null): PlacedOrder[] {
  try {
    const raw = sessionStorage.getItem(LAST_ORDER_KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    if (!parsed || !Array.isArray(parsed.orders)) return [];
    if (checkoutId && parsed.checkoutId !== checkoutId) return [];
    return parsed.orders as PlacedOrder[];
  } catch {
    return [];
  }
}

function storeOrders(orders: PlacedOrder[], checkoutId?: string | null) {
  try { sessionStorage.setItem(LAST_ORDER_KEY, JSON.stringify({ checkoutId: checkoutId ?? null, orders })); } catch { /* storage unavailable — refresh just won't restore */ }
}

/** my-orders shape -> the confirmation page's shape (used when state/session copy is gone). */
function toPlacedOrder(o: MyOrderSummary): PlacedOrder {
  const a = (o.shippingAddress ?? {}) as Record<string, string | null | undefined>;
  return {
    orderId: o.orderId, orderNumber: o.orderNumber, orderDate: o.createdAt, paymentDate: o.paidAt ?? null,
    paymentMethod: o.paymentType, isPaid: o.isPaid, orderStatus: o.orderStatus, currency: o.currency,
    shippingEstimate: o.shippingEstimate ?? null,
    deliveryType: o.deliveryType ?? null,
    pickupPoint: o.pickupPoint ?? null,
    paymentStatus: o.paymentStatus,
    packages: o.stores.map(s => ({ storeId: s.storeId, status: s.status, packageIsPaid: s.packageIsPaid, codAmount: s.codAmount, advancePaid: s.advancePaid })),
    deliveryAddress: {
      recipientName: a.recipientName ?? '', phoneNumber: a.phoneNumber ?? '', addressLine1: a.addressLine1 ?? '',
      addressLine2: a.addressLine2 ?? null, city: a.city ?? '', state: a.state ?? '', zipCode: a.zipCode ?? '',
    },
    items: o.stores.flatMap(s => s.items.map(i => ({
      name: i.name, image: i.image, sku: i.sku, productId: i.productId, quantity: i.quantity,
      price: i.price, totalPrice: i.totalPrice, type: i.type,
    }))),
    summary: { subtotal: o.subtotal, shipping: o.shippingFee, total: o.totalAmount },
  };
}

export function OrderSuccessPage() {
  usePageTitle('Order Confirmed');
  const navigate = useNavigate();
  const location = useLocation();
  const stateOrders = (location.state as { orders?: PlacedOrder[] } | null)?.orders;
  const checkoutId = useSearchParams()[0].get('checkout');
  const [fetched, setFetched] = useState<PlacedOrder[]>([]);
  const [fetching, setFetching] = useState(() => !!checkoutId && !(stateOrders && stateOrders.length > 0) && readStoredOrders(checkoutId).length === 0);
  const orders = useMemo<PlacedOrder[]>(
    () => (stateOrders && stateOrders.length > 0 ? stateOrders : (() => { const s = readStoredOrders(checkoutId); return s.length > 0 ? s : fetched; })()),
    [stateOrders, fetched, checkoutId],
  );

  // Opened in a new tab / from a saved link: nothing in router state or this tab's session, so ask the server.
  useEffect(() => {
    if (!checkoutId || (stateOrders && stateOrders.length > 0) || readStoredOrders(checkoutId).length > 0) return;
    let cancelled = false;
    setFetching(true);
    apiGetOrdersByCheckout(checkoutId)
      .then(res => { if (!cancelled) setFetched((res.data.orders ?? []).map(toPlacedOrder)); })
      .catch(() => { /* not the buyer's checkout / gone — fall through to the home redirect */ })
      .finally(() => { if (!cancelled) setFetching(false); });
    return () => { cancelled = true; };
  }, [checkoutId, stateOrders]);

  useEffect(() => {
    if (stateOrders && stateOrders.length > 0) storeOrders(stateOrders, checkoutId);
  }, [stateOrders, checkoutId]);

  // Growth funnel: each placed order once (the server ignores repeats and checks the order is real).
  const orderIdsKey = orders.map(o => o.orderId).join(',');
  useEffect(() => {
    if (!orderIdsKey) return;
    for (const id of orderIdsKey.split(',')) track('purchase', { orderId: id });
  }, [orderIdsKey]);

  useEffect(() => {
    if (orders.length === 0 && !fetching) navigate('/', { replace: true });
  }, [orders.length, fetching, navigate]);

  if (orders.length === 0) {
    return null;
  }

  return (
    <div className="min-h-screen bg-cream overflow-x-clip">

      <BuyerNavbar variant="minimal" />

      {/* Content */}
      <div className="max-w-[1040px] mx-auto px-4 md:px-6 py-6 md:py-10">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-6 items-start">

          {/* Left — hero + order cards (min-w-0: a wide rail must not push the summary off-screen) */}
          <div className="flex flex-col gap-5 min-w-0">
            <SuccessHero orders={orders} />
            {orders.filter(o => o.paymentMethod === 'cash_on_delivery').map(o => <AdvanceDueLoader key={`adv-${o.orderId}`} orderId={o.orderId} orderNumber={o.orderNumber} />)}
            {orders.map(order => (
              <OrderCard key={order.orderId} order={order} />
            ))}
            <NextUpRail
              seedProductId={orders.flatMap(o => o.items).find(i => i.productId)?.productId}
              ownedProductIds={orders.flatMap(o => o.items.map(i => i.productId ?? '')).filter(Boolean)}
              title="Buy again / Next up"
            />
          </div>

          {/* Right — sticky summary */}
          <SummaryPanel orders={orders} navigate={navigate} />

        </div>
      </div>

      <Footer showNewsletter={false} />
    </div>
  );
}

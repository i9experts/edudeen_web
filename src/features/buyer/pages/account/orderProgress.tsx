import { clsx } from 'clsx';
import { BadgeCheck, Box, Truck, CheckCircle2, Clock, ClipboardCheck, type LucideIcon } from 'lucide-react';
import { formatPrice } from '@/utils/formatPrice';
import { localeDate } from '@/utils/localeTime';

// Real order progress, derived only from what the order actually records:
//   Placed → Paid / Confirmed (COD) / Awaiting payment → Processing → Shipped → Delivered
// The order-level `orderStatus` enum is pending | processing | partially_shipped
// | completed | cancelled — shipped/delivered live on each seller order, so
// those (and their shippedAt/deliveredAt timestamps) come from `stores`.

export interface ProgressStoreInput {
  status:       string;
  fulfillmentType?: string;
  items?:       { type?: string }[];
  packageIsPaid?: boolean;
  codAmount?:   number;
  advancePaid?: number;
  shippedAt?:   string | null;
  deliveredAt?: string | null;
  /** Pickup-point handover of this package (API `pickup`): readyAt set = the parcel is waiting at the point. */
  pickup?:      { readyAt?: string | null } | null;
}

export interface ProgressInput {
  orderStatus:    string;
  isPaid:         boolean;
  paymentType?:   string | null;   // 'cash_on_delivery' | 'stripe' | 'manual_bank_transfer'
  paymentStatus?: string | null;   // 'unpaid' | 'pending_verification' | 'paid' | ...
  createdAt?:     string | null;
  paidAt?:        string | null;
  stores?:        ProgressStoreInput[];
  /** Admin's zone text at checkout (e.g. '2-3 days'); an estimate counted from order placement. */
  shippingEstimate?: string | null;
  /** Collected from a pickup point (order.deliveryType === 'pickup'): the last steps read "Ready for pickup". */
  pickup?: boolean;
}

export interface ProgressStep {
  key:   string;
  label: string;
  icon:  LucideIcon;
  date:  string | null;
  hint?: string;
  state: 'done' | 'active' | 'todo';
}

export const FULFILMENT_RANK: Record<string, number> = {
  pending: 0, processing: 1, partially_shipped: 1, shipped: 2, delivered: 3, completed: 3,
};

/** Pickup order whose every live physical parcel already reached the point (the "Ready for pickup" step is done). */
function allReadyAtPoint(o: { pickup?: boolean }, live: ProgressStoreInput[]) {
  return !!o.pickup && live.length > 0 && live.every(s => !!s.pickup?.readyAt);
}

function latest(dates: (string | null | undefined)[]): string | null {
  const valid = dates.filter((d): d is string => !!d && !Number.isNaN(new Date(d).getTime()));
  if (valid.length === 0) return null;
  return valid.reduce((a, b) => (new Date(a) > new Date(b) ? a : b));
}

export function isPhysicalStore(s: ProgressStoreInput) {
  if (s.fulfillmentType === 'digital') return false;
  if (s.items && s.items.length > 0 && s.items.every(i => i.type === 'digital')) return false;
  return true;
}

/** Returns `null` for a cancelled order (callers show a cancelled state instead). */
export function buildOrderProgress(o: ProgressInput): ProgressStep[] | null {
  if (o.orderStatus === 'cancelled') return null;

  const isCod = o.paymentType === 'cash_on_delivery';
  const isPending = o.orderStatus === 'pending';
  // COD is only "Confirmed" once the order status has moved past pending.
  const paymentDone = o.isPaid || (isCod && !isPending);
  const paymentStep: ProgressStep = o.isPaid
    ? { key: 'payment', label: 'Paid', icon: BadgeCheck, date: o.paidAt ?? null, state: 'done' }
    : isCod && o.paymentStatus === 'partially_paid'
      ? { key: 'payment', label: 'Partially paid', icon: BadgeCheck, date: null, hint: 'Pay each package on delivery', state: 'done' }
    : isCod
      ? { key: 'payment', label: 'Confirmed', icon: BadgeCheck, date: null, hint: 'Pay on delivery', state: isPending ? 'todo' : 'done' }
      : o.paymentStatus === 'pending_verification'
        ? { key: 'payment', label: 'Verifying payment', icon: Clock, date: null, state: 'active' }
        : { key: 'payment', label: 'Awaiting payment', icon: Clock, date: null, state: 'active' };

  // Furthest point EVERY live physical seller order has reached.
  const live = (o.stores ?? []).filter(s => s.status !== 'cancelled' && isPhysicalStore(s));
  let rank: number;
  if (o.orderStatus === 'completed') rank = 3;
  else if (live.length > 0) rank = Math.min(...live.map(s => FULFILMENT_RANK[s.status] ?? 0));
  else rank = FULFILMENT_RANK[o.orderStatus] ?? 0;
  const readyAtPoint = allReadyAtPoint(o, live);
  if (readyAtPoint) rank = Math.max(rank, 3);

  const shippedAt   = rank >= 2 ? latest(live.map(s => s.shippedAt)) : null;
  const deliveredAt = rank >= 3 ? latest(live.map(s => (readyAtPoint ? s.pickup?.readyAt : null) ?? s.deliveredAt)) : null;

  const steps: ProgressStep[] = [
    { key: 'placed', label: 'Placed', icon: ClipboardCheck, date: o.createdAt ?? null, state: 'done' },
    paymentStep,
    { key: 'processing', label: 'Processing', icon: Box,          date: null,        state: 'todo' },
    { key: 'shipped',    label: o.pickup ? 'Sent to point' : 'Shipped',  icon: Truck,        date: shippedAt,   state: 'todo' },
    { key: 'delivered',  label: o.pickup ? 'Ready for pickup' : 'Delivered', icon: CheckCircle2, date: deliveredAt, state: 'todo' },
  ];

  if (!paymentDone || isPending) return steps; // pending = only Placed (+ Paid) done; nothing ships before payment

  // Current fulfilment step: pending/processing → Processing, shipped → Shipped, delivered/completed → Delivered.
  const currentIdx = rank >= 3 ? 4 : rank === 2 ? 3 : 2;
  for (let i = 2; i < steps.length; i++) {
    if (i < currentIdx) steps[i].state = 'done';
    else if (i === currentIdx) steps[i].state = i === 4 ? 'done' : 'active';
  }
  return steps;
}

/** One plain-words sentence for "what happens next", from the same real fields the track uses. No invented times. */
export function describeNextStep(o: ProgressInput): string | null {
  if (o.orderStatus === 'cancelled') return null;
  const isCod = o.paymentType === 'cash_on_delivery';
  const stores = o.stores ?? [];
  const digitalOnly = stores.length > 0 && stores.every(s => !isPhysicalStore(s) || s.status === 'cancelled');
  if (!o.isPaid && !isCod) {
    return o.paymentStatus === 'pending_verification'
      ? 'Payment is being checked by Edudeen. We will let you know as soon as it is confirmed.'
      : 'Waiting for your payment. Your order starts as soon as we receive it.';
  }
  if (digitalOnly) return 'Your files are ready. Open My Library to download them.';
  const live = stores.filter(s => s.status !== 'cancelled' && isPhysicalStore(s));
  let rank: number;
  if (o.orderStatus === 'completed') rank = 3;
  else if (live.length > 0) rank = Math.min(...live.map(s => FULFILMENT_RANK[s.status] ?? 0));
  else rank = FULFILMENT_RANK[o.orderStatus] ?? 0;
  if (allReadyAtPoint(o, live)) rank = Math.max(rank, 3);
  if (o.pickup) {
    if (rank >= 3) return 'Your order is ready at the pickup point. Show your 6-digit pickup code to collect it.';
    if (rank === 2) return 'Your order is on its way to the pickup point. We will let you know when it is ready to collect.';
    return 'The seller is preparing your order. It will be sent to your pickup point.';
  }
  if (rank >= 3) return 'Delivered. We hope you enjoy it. You can leave a review any time.';
  const estimate = o.shippingEstimate?.trim()
    ? ` Estimated delivery: ${o.shippingEstimate.trim()} from the day you placed the order.`
    : '';
  if (rank === 2) return `Your order is on its way to you.${estimate}`;
  return (rank === 1 || o.orderStatus === 'processing'
    ? 'The seller is preparing your order.'
    : 'The seller has your order and will start preparing it soon.') + estimate;
}

/** "What happens next" line shown under the progress track. */
export function OrderNextStep({ input }: { input: ProgressInput }) {
  const text = describeNextStep(input);
  if (!text) return null;
  return (
    <p className="mt-4 rounded-[10px] bg-cream px-3 py-2.5 text-[12.5px] text-graphite leading-snug">
      <span className="font-bold text-carbon">What happens next: </span>{text}
    </p>
  );
}

/** True for a Cash on Delivery order whose physical packages (2+ sellers) are each paid in cash separately. */
export function isMultiPackageCod(o: { paymentType?: string | null; stores?: ProgressStoreInput[] }): boolean {
  const pk = (o.stores ?? []).filter(s => typeof s.packageIsPaid === 'boolean');
  return o.paymentType === 'cash_on_delivery' && pk.length > 1;
}

/** Small per-package badge: 'Pay Rs X on delivery' while due, 'Paid' once the seller marked it paid. */
export function PackagePayBadge({ store, currency }: { store: ProgressStoreInput; currency: string }) {
  if (typeof store.packageIsPaid !== 'boolean' || store.status === 'cancelled') return null;
  return store.packageIsPaid
    ? <span className="inline-flex px-2 py-[3px] rounded-full text-[12px] font-bold bg-[#e3f4ea] text-[#1a6b35] border border-[#a3d9b5]">Paid</span>
    : <span className="inline-flex px-2 py-[3px] rounded-full text-[12px] font-bold bg-[#fff4dc] text-[#b36200] border border-[#f1d9a3]">
        {store.codAmount && store.codAmount > 0 ? `Pay ${formatPrice(Math.max(0, store.codAmount - (store.advancePaid ?? 0)), currency)} on delivery` : 'Pay on delivery'}
      </span>;
}
function fmt(d: string | null) {
  if (!d) return null;
  const date = new Date(d);
  return Number.isNaN(date.getTime()) ? null : localeDate(date, { day: 'numeric', month: 'short' });
}

/** Horizontal step track — same visual language the order pages already used. */
export function OrderProgressTrack({ steps }: { steps: ProgressStep[] }) {
  const lastReached = steps.reduce((idx, s, i) => (s.state !== 'todo' ? i : idx), 0);
  return (
    <div className="relative flex items-start justify-between pt-1">
      <div className="absolute top-[13px] start-[13px] end-[13px] h-[2px] bg-bone rounded-full" />
      <div
        className="absolute top-[13px] start-[13px] h-[2px] bg-success rounded-full transition-all duration-500"
        style={{ width: `calc(${(lastReached / (steps.length - 1)) * 100}% - ${(lastReached / (steps.length - 1)) * 26}px)` }}
      />
      {steps.map(({ key, icon: Icon, label, date, hint, state }) => {
        const when = fmt(date);
        return (
          <div key={key} className="relative z-10 flex flex-col items-center gap-[6px] min-w-0">
            <div className={clsx(
              'w-7 h-7 rounded-full flex items-center justify-center transition-all',
              state === 'done'   ? 'bg-success text-white'
              : state === 'active' ? 'bg-brand-orange text-white ring-4 ring-brand-pale-orange'
              : 'bg-bone text-slate',
            )}>
              <Icon size={13} />
            </div>
            <span className={clsx(
              'text-[12px] font-semibold whitespace-nowrap',
              state === 'done' ? 'text-success' : state === 'active' ? 'text-brand-orange' : 'text-slate',
            )}>{label}</span>
            {(when || hint) && (
              <span className="text-[12px] text-slate whitespace-nowrap -mt-[4px]">{when ?? hint}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}

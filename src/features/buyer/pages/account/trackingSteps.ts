import { isSelfCarrier, trackingHref, type TrackingLike } from '@/utils/carriers';
import { localeDate } from '@/utils/localeTime';
import { FULFILMENT_RANK, isPhysicalStore, type ProgressStoreInput } from './orderProgress';

/**
 * Buyer "Track package" timeline for ONE package (one seller order).
 * Built only from what the order really records: payment, shippedAt / deliveredAt, the carrier's
 * tracking events and delivery issues. Nothing is invented; a missing field just leaves a step out.
 */

export interface TrackOrderInput {
  orderStatus:      string;
  isPaid:           boolean;
  paymentType?:     string | null;
  paymentStatus?:   string | null;
  createdAt?:       string | null;
  paidAt?:          string | null;
  shippingEstimate?: string | null;
  /** Collected from a pickup point: the shipped / final steps read "Sent to the pickup point" / "Ready for pickup". */
  pickup?: boolean;
  /** The raw order field; 'pickup' counts the same as `pickup: true` (so a whole order object can be passed in). */
  deliveryType?: string | null;
}

export interface TrackPackageInput extends ProgressStoreInput {
  tracking?:       (TrackingLike & { carrier?: string | null }) | null;
  trackingEvents?: { status: string | null; description: string | null; location: string | null; at: string | null; source: string }[];
  deliveryIssues?: { kind: 'failed_attempt' | 'rescheduled' | 'returned_to_sender'; reason?: string | null; rescheduledFor?: string | null; at?: string | null }[];
  cancelledAt?:    string | null;
}

export type TrackState = 'done' | 'active' | 'todo' | 'bad';

export interface TrackStep {
  key:     string;
  label:   string;
  detail?: string;
  at:      string | null;
  state:   TrackState;
  /** Where a real update came from (events only). */
  source?: 'Courier' | 'Edudeen rider' | 'Seller';
  icon:    'placed' | 'payment' | 'packing' | 'shipped' | 'event' | 'out' | 'issue' | 'delivered';
}

export interface TrackResult {
  kind:     'timeline' | 'digital' | 'cancelled';
  steps:    TrackStep[];
  /** One line for the header ("Expected by Sat, 5 Dec"), null when nothing real is known. */
  expected: string | null;
  cancelledAt?: string | null;
  shipped:  boolean;
}

const validDate = (v?: string | null): Date | null => {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};
const norm = (s?: string | null) => (s ?? '').toLowerCase().replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const isOutForDelivery = (s: string) => /out for delivery|with (the )?(rider|courier)|dispatched for delivery/.test(s);

export function sourceLabel(source?: string | null): 'Courier' | 'Edudeen rider' | 'Seller' {
  if (source === 'edudeen_rider') return 'Edudeen rider';
  if (source === 'seller') return 'Seller';
  return 'Courier';
}

/** Is there anything worth tracking (shipped, or a physical package past payment)? Used to decide the button. */
export function hasShipped(pkg: TrackPackageInput): boolean {
  return (FULFILMENT_RANK[pkg.status] ?? 0) >= 2 || !!pkg.shippedAt;
}

export function buildTrackingSteps(order: TrackOrderInput, pkg: TrackPackageInput): TrackResult {
  const digital = !isPhysicalStore(pkg);
  if (pkg.status === 'cancelled' || (order.orderStatus === 'cancelled' && !hasShipped(pkg))) {
    return { kind: 'cancelled', steps: [], expected: null, cancelledAt: pkg.cancelledAt ?? null, shipped: false };
  }
  if (digital) return { kind: 'digital', steps: [], expected: null, shipped: false };

  const self = isSelfCarrier(pkg.tracking?.carrier);
  const pickup = order.pickup === true || order.deliveryType === 'pickup';
  const isCod = order.paymentType === 'cash_on_delivery';
  const paid = order.isPaid || pkg.packageIsPaid === true;
  const rank = order.orderStatus === 'completed' ? 3 : (FULFILMENT_RANK[pkg.status] ?? 0);
  const paymentDone = paid || (isCod && order.orderStatus !== 'pending');
  const steps: TrackStep[] = [];

  steps.push({ key: 'placed', label: 'Order placed', at: order.createdAt ?? null, state: 'done', icon: 'placed' });

  if (paid) steps.push({ key: 'payment', label: 'Payment received', at: order.paidAt ?? null, state: 'done', icon: 'payment' });
  else if (isCod) steps.push({ key: 'payment', label: 'Order confirmed', detail: 'Pay on delivery', at: null, state: paymentDone ? 'done' : 'active', icon: 'payment' });
  else steps.push({
    key: 'payment',
    label: order.paymentStatus === 'pending_verification' ? 'Verifying payment' : 'Awaiting payment',
    at: null, state: 'active', icon: 'payment',
  });

  // Nothing ships before payment (or COD confirmation): the rest is "to come".
  const live = paymentDone;
  steps.push({
    key: 'packing',
    label: rank >= 2 ? 'Packed' : 'Processing',
    detail: live && rank < 2 ? 'The seller is preparing your order' : undefined,
    at: null,
    state: rank >= 2 ? 'done' : live ? 'active' : 'todo',
    icon: 'packing',
  });

  const carrier = (pkg.tracking?.carrier ?? '').trim();
  const shippedAt = validDate(pkg.shippedAt) ? pkg.shippedAt! : null;
  const showShipped = rank >= 2 || !!shippedAt;
  steps.push({
    key: 'shipped',
    label: pickup ? 'Sent to the pickup point' : self ? 'Sent by the seller' : 'Shipped',
    detail: !self && carrier ? `With ${carrier}` : undefined,
    at: shippedAt,
    state: showShipped ? 'done' : 'todo',
    icon: 'shipped',
  });

  // Real courier / rider updates + delivery issues, in time order.
  // Pickup order: the parcel waiting at the point (readyAt set) completes the "Ready for pickup" step.
  const readyAtPoint = pickup && !!pkg.pickup?.readyAt;
  const deliveredDone = rank >= 3 || readyAtPoint;
  const seen = new Set<string>();
  type Mid = TrackStep & { t: number };
  const mid: Mid[] = [];
  let uid = 0;
  // Updates without a usable time keep their original order, after the dated ones.
  const tOf = (d: Date | null, i: number) => (d ? d.getTime() : Number.MAX_SAFE_INTEGER - 100000 + i);
  for (const ev of pkg.trackingEvents ?? []) {
    if (!ev) continue;
    const text = (ev.description || ev.status || '').trim();
    if (!text) continue;
    const n = norm(text);
    if (n === 'shipped' && showShipped) continue;
    if (n === 'delivered' && deliveredDone) continue;
    const at = validDate(ev.at);
    const dedupe = `${norm(ev.status)}|${n}|${at ? Math.floor(at.getTime() / 60000) : ''}`;
    if (seen.has(dedupe)) continue;
    seen.add(dedupe);
    const out = isOutForDelivery(`${norm(ev.status)} ${n}`);
    const i = uid++;
    mid.push({
      key: `ev-${i}`, label: out ? 'Out for delivery' : text, detail: ev.location?.trim() || undefined,
      at: at ? ev.at : null, state: 'done', source: sourceLabel(ev.source), icon: out ? 'out' : 'event',
      t: tOf(at, i),
    });
  }
  let rescheduledFor: string | null = null;
  let returned = false;
  for (const d of pkg.deliveryIssues ?? []) {
    if (!d) continue;
    const at = validDate(d.at);
    const reason = d.reason?.trim() || undefined;
    const i = uid++;
    const base = { key: `is-${i}`, at: at ? d.at! : null, state: 'bad' as const, icon: 'issue' as const, t: tOf(at, i) };
    if (d.kind === 'rescheduled') {
      const when = validDate(d.rescheduledFor);
      if (when) rescheduledFor = d.rescheduledFor!;
      mid.push({ ...base, label: 'Delivery rescheduled', detail: [when ? `New date: ${localeDate(when, { weekday: 'short', day: 'numeric', month: 'short' })}` : '', reason ?? ''].filter(Boolean).join(' · ') || undefined });
    } else if (d.kind === 'returned_to_sender') {
      returned = true;
      mid.push({ ...base, label: 'Returned to the seller', detail: reason });
    } else {
      mid.push({ ...base, label: 'Delivery attempt failed', detail: reason });
    }
  }
  mid.sort((a, b) => a.t - b.t);
  for (const m of mid) { const { t: _t, ...rest } = m; void _t; steps.push(rest); }

  // Expected delivery text: a reschedule beats the seller's date, which beats the checkout estimate.
  let expected: string | null = null;
  if (!deliveredDone && !returned) {
    const exp = validDate(rescheduledFor) ?? validDate(pkg.tracking?.expectedDeliveryDate);
    if (exp) expected = `${rescheduledFor ? 'Rescheduled for' : 'Expected by'} ${localeDate(exp, { weekday: 'short', day: 'numeric', month: 'short' })}`;
    else if (order.shippingEstimate?.trim()) expected = `Estimated delivery: ${order.shippingEstimate.trim()} from the day you placed the order`;
  }

  if (!returned || deliveredDone) {
    steps.push({
      key: 'delivered',
      label: pickup ? 'Ready for pickup' : self ? (deliveredDone ? 'Delivered by the seller' : 'Delivery by the seller') : 'Delivered',
      detail: deliveredDone ? undefined : expected ?? undefined,
      at: readyAtPoint && validDate(pkg.pickup?.readyAt) ? pkg.pickup!.readyAt! : deliveredDone && validDate(pkg.deliveredAt) ? pkg.deliveredAt! : null,
      state: deliveredDone ? 'done' : 'todo',
      icon: 'delivered',
    });
  }

  // The current step = the latest real step that is done, while the package is still on its way.
  if (!deliveredDone && showShipped) {
    for (let i = steps.length - 1; i >= 0; i--) {
      const s = steps[i];
      if (s.state === 'done' || s.state === 'bad') {
        if (s.state === 'done') s.state = 'active';
        break;
      }
    }
  }

  return { kind: 'timeline', steps, expected, shipped: showShipped };
}

/** Carrier / number / link facts for the header of the timeline. */
export function trackingFacts(t?: TrackingLike | null) {
  const carrier = (t?.carrier ?? '').trim();
  const self = isSelfCarrier(carrier);
  return {
    self,
    carrier: self ? '' : carrier,
    number: (t?.trackingNumber ?? '').trim(),
    href: trackingHref(t),
    note: self ? (t?.note ?? '').trim() : '',
  };
}

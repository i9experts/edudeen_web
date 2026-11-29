// Pure helpers for the seller alarm and the Dispatch board (no React, no browser APIs): tested by scripts/test-dispatch.mjs.

export interface QueueJob { id: string; status: string; createdAt: string }

/** Jobs that must ring: not accepted yet, oldest first. */
export function alarmQueue<T extends QueueJob>(jobs: T[]): T[] {
  return jobs.filter((j) => j.status === 'new').sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
}

/** "12 min", "1 h 05 min", "2 d 3 h"; negative values are clamped to 0. */
export function fmtDuration(ms: number): string {
  const min = Math.max(0, Math.floor(ms / 60_000));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${h} h ${String(min % 60).padStart(2, '0')} min`;
  return `${Math.floor(h / 24)} d ${h % 24} h`;
}

/** Countdown text and state for a promised ready time. */
export function readyCountdown(readyBy: string | null, now: number): { text: string; late: boolean } | null {
  if (!readyBy) return null;
  const diff = new Date(readyBy).getTime() - now;
  return diff >= 0 ? { text: `ready in ${fmtDuration(diff)}`, late: false } : { text: `${fmtDuration(-diff)} late`, late: true };
}

/** Minutes since an ISO time. */
export function minutesSince(iso: string, now: number): number {
  return Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
}

/** Board column for a status (matches the server's boardColumn). */
export function columnOf(status: string): 'new' | 'preparing' | 'ready' | 'problem' | 'done' {
  if (status === 'new') return 'new';
  if (status === 'acknowledged' || status === 'preparing') return 'preparing';
  if (status === 'ready') return 'ready';
  if (status === 'cannot_fulfil') return 'problem';
  return 'done';
}

/** Title shown in the browser tab while orders wait (blinks between this and the page title). */
export function waitingTitle(count: number): string {
  return count > 0 ? `(${count}) New order${count === 1 ? '' : 's'}!` : '';
}

/** Value for <input type="datetime-local"> (local time) N minutes from now. */
export function localInputValue(date: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}T${p(date.getHours())}:${p(date.getMinutes())}`;
}

// ── Riders (Phase 2) ─────────────────────────────────────────────────────────

export const RIDER_STATUS_LABEL: Record<string, string> = {
  assigned: 'Assigned, waiting for the rider',
  accepted: 'Rider accepted',
  en_route_to_seller: 'Rider on the way to the seller',
  arrived_at_seller: 'Rider at the seller',
  picked_up: 'Picked up',
  en_route_to_buyer: 'Out for delivery',
  delivered: 'Delivered',
  failed_delivery: 'Delivery failed',
  returned: 'Returning to the seller',
  declined: 'Rider declined',
  unassigned: 'Rider removed',
};

/** The steps shown as a progress line (seller panel, board, rider app). */
export const RIDER_PROGRESS = ['assigned', 'accepted', 'en_route_to_seller', 'arrived_at_seller', 'picked_up', 'en_route_to_buyer', 'delivered'] as const;

/** Index of a status on the progress line (-1 when off it: failed/returned count as after pickup). */
export function riderProgressIndex(status: string | null | undefined): number {
  if (status === 'failed_delivery' || status === 'returned') return RIDER_PROGRESS.indexOf('en_route_to_buyer');
  return RIDER_PROGRESS.indexOf((status ?? '') as (typeof RIDER_PROGRESS)[number]);
}

export interface RiderNextAction { action: 'accept' | 'start' | 'arrive' | 'pickup' | 'depart' | 'deliver' | 'fail' | 'return'; label: string; primary: boolean }

/** The big buttons for the rider's current step (must match the server's transitions in rider.util.ts). */
export function riderNextActions(status: string | null | undefined): RiderNextAction[] {
  switch (status) {
    case 'assigned': return [{ action: 'accept', label: 'Accept job', primary: true }];
    case 'accepted': return [{ action: 'start', label: 'Start: going to the seller', primary: true }, { action: 'arrive', label: 'I am at the seller', primary: false }];
    case 'en_route_to_seller': return [{ action: 'arrive', label: 'I am at the seller', primary: true }];
    case 'arrived_at_seller': return [{ action: 'pickup', label: 'Picked up', primary: true }];
    case 'picked_up': return [{ action: 'depart', label: 'Start delivery', primary: true }, { action: 'deliver', label: 'Delivered', primary: false }, { action: 'fail', label: 'Could not deliver', primary: false }];
    case 'en_route_to_buyer': return [{ action: 'deliver', label: 'Delivered', primary: true }, { action: 'fail', label: 'Could not deliver', primary: false }];
    case 'failed_delivery': return [{ action: 'depart', label: 'Try again', primary: true }, { action: 'deliver', label: 'Delivered', primary: false }, { action: 'return', label: 'Return to seller', primary: false }];
    default: return [];
  }
}

/** Google Maps link for an address or a location snapshot. */
export function mapsLink(where: { address?: string | null; lat?: number | null; lng?: number | null }): string | null {
  if (where.lat != null && where.lng != null && Number.isFinite(where.lat) && Number.isFinite(where.lng)) {
    return `https://www.google.com/maps/search/?api=1&query=${where.lat},${where.lng}`;
  }
  const a = String(where.address ?? '').trim();
  return a ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(a)}` : null;
}

/** "tel:" link with spaces and dashes removed. */
export function telLink(phone: string | null | undefined): string | null {
  const p = String(phone ?? '').replace(/[^\d+]/g, '');
  return p.length >= 7 ? `tel:${p}` : null;
}

/** Jobs that must ring on the rider's phone: newly assigned and not accepted yet, oldest first. */
export function riderAlarmQueue<T extends { riderStatus: string; assignedAt: string | null }>(jobs: T[]): T[] {
  return jobs.filter((j) => j.riderStatus === 'assigned').sort((a, b) => new Date(a.assignedAt ?? 0).getTime() - new Date(b.assignedAt ?? 0).getTime());
}

/** Whether the board may assign a pickup on this job (mirrors canAssignPickup + the "already has the parcel" guard). */
export function canAssignOnBoard(j: { fulfillmentMode: string; status: string; pickupMethod: string | null; riderStatus: string | null; courier: { trackingNumber: string | null } | null }): boolean {
  if (j.fulfillmentMode !== 'platform') return false;
  if (['new', 'picked_up', 'closed', 'cannot_fulfil'].includes(j.status)) return false;
  if (j.pickupMethod === 'courier' && j.courier?.trackingNumber) return false;
  if (j.pickupMethod === 'rider' && j.riderStatus && !['assigned', 'accepted', 'en_route_to_seller', 'arrived_at_seller'].includes(j.riderStatus)) return false;
  return true;
}

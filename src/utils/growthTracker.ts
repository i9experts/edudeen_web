import { API_BASE_URL } from '@/api/apiBase';
import { getActAsSession, getAuthCookie } from '@/utils/authCookie';
import { authFetchInit, isSessionActive } from '@/utils/authMode';

/**
 * Growth tracking for Edudeen's own funnel and marketing reports. Anonymous: a random visitor id kept in this
 * browser, a session id that renews after 30 minutes of inactivity, the campaign tags of the link the visitor came
 * in on, and their city from the edge. No names, emails or typed personal data. Fire-and-forget: tracking can never
 * slow down or break a page.
 */

export type GrowthEventType = 'page_view' | 'product_view' | 'search' | 'add_to_cart' | 'checkout_start' | 'purchase' | 'signup';
interface Ev { type: GrowthEventType; at: number; path?: string; productId?: string; storeId?: string; categoryId?: string; term?: string; results?: number; orderId?: string }
interface Ctx { source?: string; medium?: string; campaign?: string; referrer?: string; gclid?: string; fbclid?: string; landing?: string; city?: string; country?: string }

const VID_KEY = 'edd_vid', SID_KEY = 'edd_sid', FIRST_KEY = 'edd_first', ATTR_KEY = 'edd_attr';
const SESSION_IDLE_MS = 30 * 60 * 1000;
const HEX24 = /^[0-9a-f]{24}$/i;

/** Dashboards, previews and the AR viewer are not shopping visits. */
export function isTrackedPath(path: string): boolean {
  return !/^\/(admin|store|seller|onboarding|rider|dispatch|ar)(\/|$)/.test(path);
}

const rid = () => {
  const a = new Uint8Array(12);
  crypto.getRandomValues(a);
  return Array.from(a, b => b.toString(36).padStart(2, '0')).join('').slice(0, 20);
};
const store = {
  get(k: string): string | null { try { return localStorage.getItem(k); } catch { return null; } },
  set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};

/** Campaign tags of the current address (only on the page the visitor landed on). */
export function readCampaign(search: string, referrer: string, landing: string): Ctx {
  const p = new URLSearchParams(search);
  const v = (k: string) => (p.get(k) ?? '').trim().slice(0, 80) || undefined;
  return { source: v('utm_source'), medium: v('utm_medium'), campaign: v('utm_campaign'), gclid: v('gclid'), fbclid: v('fbclid'), referrer: referrer || undefined, landing };
}

let session: { id: string; last: number; ctx: Ctx } | null = null;
let geo: Promise<{ city?: string; country?: string }> | null = null;

function visitorId(): string {
  let v = store.get(VID_KEY);
  if (!v || !/^[A-Za-z0-9_-]{8,40}$/.test(v)) { v = rid(); store.set(VID_KEY, v); }
  return v;
}

function currentSession(): { id: string; ctx: Ctx } {
  const now = Date.now();
  if (!session) {
    try { session = JSON.parse(store.get(SID_KEY) ?? 'null'); } catch { session = null; }
  }
  const landing = `${window.location.pathname}`;
  const fresh = readCampaign(window.location.search, document.referrer, landing);
  // A new session after 30 idle minutes, or when the visitor arrives through a different campaign link.
  const newCampaign = !!(fresh.source || fresh.gclid || fresh.fbclid) && session && (fresh.source !== session.ctx.source || fresh.campaign !== session.ctx.campaign);
  if (!session || now - session.last > SESSION_IDLE_MS || newCampaign) {
    session = { id: rid(), last: now, ctx: fresh };
    // First touch: the very first visit's channel, kept to credit the account it later becomes.
    if (!store.get(FIRST_KEY)) store.set(FIRST_KEY, JSON.stringify({ ctx: fresh, at: now }));
  }
  session.last = now;
  store.set(SID_KEY, JSON.stringify(session));
  return { id: session.id, ctx: session.ctx };
}

function place(): Promise<{ city?: string; country?: string }> {
  if (!geo) geo = fetch('/ar-geo', { cache: 'no-store' }).then(r => (r.ok ? r.json() : {})).catch(() => ({}));
  return geo;
}

const queue: Ev[] = [];
let timer: ReturnType<typeof setTimeout> | null = null;

async function flush(final = false) {
  if (timer) { clearTimeout(timer); timer = null; }
  if (!queue.length) return;
  const events = queue.splice(0, 25);
  try {
    const s = currentSession();
    const g = final ? {} : await place();
    const auth = authFetchInit('POST'); // Bearer for the old session type, cookie + CSRF header for a cookie session, nothing for guests
    void fetch(`${API_BASE_URL}/api/growth/events`, {
      method: 'POST', keepalive: true,
      ...(auth.credentials ? { credentials: auth.credentials } : {}),
      headers: { 'Content-Type': 'application/json', ...auth.headers },
      body: JSON.stringify({ vid: visitorId(), sid: s.id, ctx: { ...s.ctx, ...g }, events }),
    }).catch(() => undefined);
  } catch { /* tracking must never affect the page */ }
  if (queue.length) void flush(final);
}

if (typeof window !== 'undefined') {
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') void flush(true); });
}

/** Records one event (batched, sent within 2 seconds or when the page is hidden). */
export function track(type: GrowthEventType, data: Omit<Ev, 'type' | 'at'> = {}): void {
  try {
    if (typeof window === 'undefined' || !isTrackedPath(window.location.pathname)) return;
    if (getActAsSession()) return; // Edudeen staff working as a seller
    const ev: Ev = { type, at: Date.now(), path: (data.path ?? window.location.pathname).slice(0, 200) };
    if (data.productId && HEX24.test(data.productId)) ev.productId = data.productId;
    if (data.storeId && HEX24.test(data.storeId)) ev.storeId = data.storeId;
    if (data.categoryId && HEX24.test(data.categoryId)) ev.categoryId = data.categoryId;
    if (data.term) ev.term = data.term.slice(0, 80);
    if (typeof data.results === 'number') ev.results = data.results;
    if (data.orderId && HEX24.test(data.orderId)) ev.orderId = data.orderId;
    queue.push(ev);
    if (type === 'purchase' || type === 'signup' || queue.length >= 20) void flush();
    else if (!timer) timer = setTimeout(() => { void flush(); }, 2000);
  } catch { /* never break the page */ }
}

/**
 * After sign-in: tells the server which channel first brought this account (once per account and browser).
 * The server keeps only the first answer it gets for an account.
 */
export function sendAttribution(): void {
  try {
    if (!isSessionActive() || getActAsSession()) return;
    let user: { _id?: string; id?: string } | null = null;
    try { user = JSON.parse(getAuthCookie('user') ?? 'null'); } catch { user = null; }
    const who = String(user?._id ?? user?.id ?? 'account');
    if (store.get(ATTR_KEY) === who) return;
    let first: { ctx: Ctx; at: number } | null = null;
    try { first = JSON.parse(store.get(FIRST_KEY) ?? 'null'); } catch { first = null; }
    const ctx = first?.ctx ?? currentSession().ctx;
    const auth = authFetchInit('POST');
    void fetch(`${API_BASE_URL}/api/growth/attribution`, {
      method: 'POST', keepalive: true,
      ...(auth.credentials ? { credentials: auth.credentials } : {}),
      headers: { 'Content-Type': 'application/json', ...auth.headers },
      body: JSON.stringify({ vid: visitorId(), ctx, firstSeenAt: first?.at }),
    }).then(r => { if (r.ok) store.set(ATTR_KEY, who); }).catch(() => undefined);
  } catch { /* never break sign-in */ }
}

if (typeof window !== 'undefined') {
  window.addEventListener('edudeen:auth-login', () => { setTimeout(sendAttribution, 500); });
}

/** What may leave the browser in an error report. No query strings, hashes or secret-bearing path parts; no cookies,
 *  headers, request bodies or user data; no network/console/input breadcrumbs. Pure, so it is tested (npm run test:rules). */

/** `/store-invite/<token>` and similar one-time links keep their route but lose the secret part. */
const SECRET_PATHS = /^(\/(?:store-invite|verify-otp|reset-password|certificate|order-download|download)\/)[^/?#]+/i;

export function scrubUrl(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw;
  const noQuery = raw.split('#')[0].split('?')[0];
  try {
    const u = new URL(noQuery);
    return `${u.origin}${u.pathname.replace(SECRET_PATHS, '$1:token')}`;
  } catch {
    return noQuery.replace(SECRET_PATHS, '$1:token'); // a bare path
  }
}

export function scrubEvent<T extends Record<string, any>>(event: T): T {
  const e: any = event;
  if (e.request) {
    delete e.request.cookies;
    delete e.request.headers;
    delete e.request.data;
    delete e.request.query_string;
    e.request.url = scrubUrl(e.request.url);
  }
  delete e.user;
  if (Array.isArray(e.breadcrumbs)) e.breadcrumbs = e.breadcrumbs.map((b: any) => scrubBreadcrumb(b)).filter(Boolean);
  return e;
}

const DROP_CATEGORIES = new Set(['fetch', 'xhr', 'console', 'ui.input']);

export function scrubBreadcrumb<T extends { category?: string; data?: Record<string, any> }>(b: T): T | null {
  if (!b) return null;
  if (b.category && DROP_CATEGORIES.has(b.category)) return null;
  if (b.category === 'navigation' && b.data) {
    return { ...b, data: { from: scrubUrl(b.data.from), to: scrubUrl(b.data.to) } };
  }
  return b;
}

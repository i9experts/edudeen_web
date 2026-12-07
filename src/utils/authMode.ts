import { API_BASE_URL } from '@/api/apiBase';
import { getActAsSession, getAuthCookie } from '@/utils/authCookie';

/**
 * HttpOnly cookie sessions (Stage B of the security audit). When ON, the login tokens live in cookies that JavaScript can
 * never read, so an XSS cannot steal a session. It is ON only when ALL of these hold, otherwise the app keeps the old
 * Bearer-token behaviour exactly as before:
 *  - the build sets VITE_COOKIE_AUTH=true (Vercel production env only; local dev keeps Bearer);
 *  - the page AND the API are on edudeen.com / *.edudeen.com (same site, so the browser sends the cookies);
 *  - no admin "manage as seller" / store-team session is active in this tab (those stay Bearer tokens in sessionStorage).
 * Seller custom domains and localhost therefore keep working the old way.
 */
const isOwnHost = (h: string) => h === 'edudeen.com' || h.endsWith('.edudeen.com');

export function cookieAuthEnabled(): boolean {
  if (import.meta.env.VITE_COOKIE_AUTH !== 'true') return false;
  if (typeof window === 'undefined') return false;
  if (getActAsSession()) return false;
  try {
    return isOwnHost(window.location.hostname) && isOwnHost(new URL(API_BASE_URL).hostname);
  } catch {
    return false;
  }
}

/** The (readable, non-secret) marker cookie TokenStorage keeps while a cookie session is active. */
export function hasSessionMarker(): boolean {
  return !!getAuthCookie('authRemember');
}

/** Anything that can start or end a session: it must always travel with cookie-mode headers + credentials. */
export function isSessionPath(url: string | undefined): boolean {
  const u = url ?? '';
  return /\/api\/auth\//.test(u) || /\/api\/store-team\/accept/.test(u) || /\/api\/users\/(change-password|logout-others)/.test(u);
}

/** CSRF token the API put in the (readable) `edu_csrf` cookie; echoed in `X-CSRF-Token` on writes. */
export function csrfToken(): string | null {
  return getAuthCookie('edu_csrf');
}

// The "remember me" choice is only known to the login form; it rides on the login request as a header so the
// server makes the cookies persistent (or session-only). Defaults to remembered, like before.
let pendingRemember = true;
export function setLoginRemember(remember: boolean): void { pendingRemember = remember; }

/** Value for the X-Auth-Remember header ('0' = session cookies). */
export function rememberHeader(): '0' | '1' {
  if (hasSessionMarker()) return getAuthCookie('authRemember') === '0' ? '0' : '1';
  return pendingRemember ? '1' : '0';
}

/** True when there is a signed-in session by ANY means (legacy token cookie, or the cookie-mode marker). */
export function isSessionActive(): boolean {
  return !!getAuthCookie('accessToken') || (cookieAuthEnabled() && hasSessionMarker());
}

/** Extra `fetch` options for authenticated calls made outside axios (keepalive beacons). */
export function authFetchInit(method: string): { credentials?: RequestCredentials; headers: Record<string, string> } {
  const legacy = getAuthCookie('accessToken');
  if (legacy) return { headers: { Authorization: `Bearer ${legacy}` } };
  if (cookieAuthEnabled() && hasSessionMarker()) {
    const h: Record<string, string> = { 'X-Auth-Mode': 'cookie' };
    const csrf = csrfToken();
    if (csrf && !/^(GET|HEAD|OPTIONS)$/i.test(method)) h['X-CSRF-Token'] = csrf;
    return { credentials: 'include', headers: h };
  }
  return { headers: {} };
}

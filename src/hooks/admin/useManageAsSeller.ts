import { useCallback, useRef, useState } from 'react';
import { apiStartManageSession } from '@/api/services/adminStores';
import { handOffActAsSession } from '@/utils/authCookie';

/** Admin: opens the seller panel of one store in a NEW tab with a 60-minute, store-locked session. The admin's own tab/cookies are untouched.
 *  `page` (e.g. 'messages?c=<id>', 'orders?action=overdue') opens that seller page instead of the dashboard. */
export function useManageAsSeller() {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const busy = useRef(false);

  const start = useCallback(async (storeId: string, page = 'dashboard') => {
    if (busy.current) return;
    busy.current = true; setBusyId(storeId); setError(null);
    // Ask for the password first (inside apiStartManageSession); the tab opens only after it is confirmed.
    // The confirm click counts as the user gesture, so the popup blocker still allows the tab.
    try {
      const s = await apiStartManageSession(storeId);
      const ok = handOffActAsSession({ token: s.accessToken, storeId: s.store.id, storeName: s.store.name, expiresAt: Date.now() + s.expiresInSeconds * 1000 });
      if (!ok) throw new Error('This browser blocks the storage needed to open the store. Allow site data and try again.');
      const safePage = /^[a-z0-9/_-]+(\?[\w=&%.-]*)?$/i.test(page) ? page : 'dashboard';
      const url = `/store/${s.store.id}/${safePage}${safePage.includes('?') ? '&' : '?'}actas=1`;
      const tab = window.open(url, '_blank');
      if (!tab) window.location.assign(url);
    } catch (e: any) {
      if (e?.response?.data?.code === 'REAUTH_REQUIRED') return; // password prompt cancelled
      setError(e?.response?.data?.message ?? e?.message ?? 'Could not open the store. Try again.');
    } finally {
      busy.current = false; setBusyId(null);
    }
  }, []);

  return { start, busyId, error };
}

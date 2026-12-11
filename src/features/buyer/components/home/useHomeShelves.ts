import { useEffect, useState } from 'react';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';
import { apiGetBestsellers, apiGetRecommended, type MarketplaceProduct } from '@/api/services/marketplace';
import { TokenStorage } from '@/api/services/auth';
import { getRecentlyViewed } from '@/components/comman/ui/BuyerNavbar';
import { apiGetPublicBundles, type PublicBundle } from '@/api/services/classroom';

export interface Shelf<T> { items: T[]; loading: boolean }
export type FreeProduct = MarketplaceProduct & { freeKind?: 'free' | 'sample' };

function useShelf<T>(load: () => Promise<T[]>, deps: unknown[] = []): Shelf<T> {
  const [state, setState] = useState<Shelf<T>>({ items: [], loading: true });
  const [tick, setTick] = useState(0);
  useLiveRefresh(['catalog', 'campaigns'], () => setTick(t => t + 1));
  useEffect(() => {
    let cancelled = false;
    load()
      .then(items => { if (!cancelled) setState({ items, loading: false }); })
      // A failed shelf is simply not shown (same as "no data"); nothing else on the page depends on it.
      // (On a live re-read a failure keeps what is already on screen.)
      .catch(() => { if (!cancelled) setState(s => (tick > 0 ? s : { items: [], loading: false })); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tick, ...deps]);
  return state;
}

/**
 * "Recommended for you": personalised, rule-based (API). Signed-in buyers are read from their history; guests send
 * the products viewed on this device. Re-reads on login/logout. Nothing relevant = no items (the rail hides).
 */
export function useRecommended(): Shelf<MarketplaceProduct> & { reason: string | null } {
  const [authTick, setAuthTick] = useState(0);
  const [reason, setReason] = useState<string | null>(null);
  useEffect(() => {
    const bump = () => setAuthTick(t => t + 1);
    window.addEventListener('edudeen:auth-login', bump);
    window.addEventListener('edudeen:auth-logout', bump);
    return () => { window.removeEventListener('edudeen:auth-login', bump); window.removeEventListener('edudeen:auth-logout', bump); };
  }, []);
  const shelf = useShelf<MarketplaceProduct>(() => {
    const signedIn = TokenStorage.isLoggedIn();
    const viewedSlugs = signedIn ? [] : getRecentlyViewed().map(v => v.id);
    if (!signedIn && viewedSlugs.length === 0) { setReason(null); return Promise.resolve([]); }
    return apiGetRecommended({ signedIn, viewedSlugs }).then(r => { setReason(r.data?.reason ?? null); return r.data?.products ?? []; });
  }, [authTick]);
  return { ...shelf, reason };
}

/** The three home shelves that have their own endpoints. Each loads once per visit; the API caches the ids for 10 minutes. */
export function useHomeShelves() {
  // 24 candidates each: the page de-duplicates across sections and then shows the first few of what is left.
  const bestsellers = useShelf<MarketplaceProduct>(() => apiGetBestsellers(24).then(r => r.data?.products ?? []));
  const bundles = useShelf<PublicBundle>(() => apiGetPublicBundles(6).then(r => r.data ?? []));
  return { bestsellers, bundles };
}

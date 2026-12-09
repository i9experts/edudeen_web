import { apiGetMyStores, type MyStoreItem, type MyStoresSummary } from '@/api/services/store';
import { TokenStorage } from '@/api/services/auth';
import { createSharedResource } from '@/hooks/createSharedResource';

interface MyStoresData {
  stores:  MyStoreItem[];
  summary: MyStoresSummary;
}

const EMPTY_SUMMARY: MyStoresSummary = { storeCount: 0, totalProducts: 0, totalRevenueUSD: 0 };

// Shared across every component that calls useMyStores() — SellerDashboard,
// SellerStoreList, and ActiveStoreContext all need "my stores" and previously
// each fired an independent request for the same data on every mount.
const myStoresResource = createSharedResource<MyStoresData>(() =>
  // A guest has no stores. Asking anyway answers 401, which the API client treats as an expired session and
  // sends the visitor to the login page (it broke every public /shop/<store> page for signed-out visitors).
  TokenStorage.isLoggedIn()
    ? apiGetMyStores().then(res => ({ stores: res.data ?? [], summary: res.summary ?? EMPTY_SUMMARY }))
    : Promise.resolve({ stores: [], summary: EMPTY_SUMMARY }),
);

export const invalidateMyStoresCache = myStoresResource.invalidate;
// Signing in or out changes the answer: forget what was cached for the previous visitor.
if (typeof window !== 'undefined') {
  window.addEventListener('edudeen:auth-login', () => myStoresResource.invalidate());
  window.addEventListener('edudeen:auth-logout', () => myStoresResource.invalidate());
}

export function useMyStores() {
  const { data, loading, error, refetch } = myStoresResource.useSharedResource();
  return { stores: data?.stores ?? [], summary: data?.summary ?? EMPTY_SUMMARY, loading, error, refetch };
}

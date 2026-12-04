import { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef, type ReactNode } from 'react';
import {
  apiGetCart, apiGetMyCarts, apiAddToCart, apiUpdateCartQuantity, apiRemoveCartItem, apiClearCart,
  type Cart, type CartItem, type StoreCart,
} from '@/api/services/cart';
import { apiGetProductById, type MarketplaceProduct, type ProductVariant } from '@/api/services/marketplace';
import { TokenStorage } from '@/api/services/auth';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';
import { wroteRecently } from '@/api/realtime';
import {
  getGuestCartItems, addGuestCartItem, updateGuestCartQty, removeGuestCartItem, clearGuestCart,
} from '@/utils/guestCart';
import { useToast } from '@/contexts/ToastContext';

// ── localStorage: variantId → type map ────────────────────────────────────────
const TYPES_KEY = 'edudeen_cart_types';

function getStoredTypes(): Record<string, 'physical' | 'digital'> {
  try { return JSON.parse(localStorage.getItem(TYPES_KEY) ?? '{}'); }
  catch { return {}; }
}

function storeType(variantId: string, type: 'physical' | 'digital') {
  const map = getStoredTypes();
  map[variantId] = type;
  try { localStorage.setItem(TYPES_KEY, JSON.stringify(map)); } catch { /* storage blocked */ }
}

function removeType(variantId: string) {
  const map = getStoredTypes();
  delete map[variantId];
  try { localStorage.setItem(TYPES_KEY, JSON.stringify(map)); } catch { /* storage blocked */ }
}

function clearTypes() {
  try { localStorage.removeItem(TYPES_KEY); } catch { /* storage blocked */ }
}

// A digital item / course is bought once: show and price it as quantity 1 even if an older cart (or an API that is not
// updated yet) still says 2+. Keeps the line quantity, the "xN" and the line total consistent.
function digitalOnce(item: CartItem): CartItem {
  if (item.type !== 'digital' || item.quantity <= 1) return item;
  const f = 1 / item.quantity;
  const unit = item.unitPrice ?? item.price ?? 0;
  return {
    ...item,
    quantity: 1,
    itemTotal: unit > 0 ? unit : item.itemTotal != null ? item.itemTotal * f : item.itemTotal,
    ...(item.premiumItemTotal != null ? { premiumItemTotal: item.premiumItemTotal * f } : {}),
  };
}

function mergeTypes(cart: Cart): Cart {
  const stored = getStoredTypes();
  const items = (cart.items ?? []).map(item => digitalOnce({
    ...item,
    type: item.type ?? stored[item.productVariantId],
  }));
  const changed = items.some((it, n) => it !== (cart.items ?? [])[n] && it.quantity !== (cart.items ?? [])[n]?.quantity);
  if (!changed) return { ...cart, items };
  return {
    ...cart,
    items,
    totalItems: items.reduce((s, i) => s + i.quantity, 0),
    totalPrice: items.reduce((s, i) => s + (i.itemTotal ?? (i.unitPrice ?? i.price ?? 0) * i.quantity), 0),
  };
}

// After an optimistic edit of items, rebuild the per-store groups from the SAME items so the summary / per-store checkout
// buttons never show a store whose last item was just removed.
function withStoreGroups(prev: Cart, items: CartItem[]): Cart {
  const totalItems = items.reduce((s, i) => s + i.quantity, 0);
  const totalPrice = items.reduce((s, i) => s + (i.itemTotal ?? (i.unitPrice ?? i.price ?? 0) * i.quantity), 0);
  if (!prev.stores) return { ...prev, items, totalItems, totalPrice };
  const stores = prev.stores
    .map(s => {
      const own = items.filter(i => i.storeId === s.storeId);
      return { ...s, items: own, totalItems: own.reduce((n, i) => n + i.quantity, 0), totalPrice: own.reduce((n, i) => n + (i.itemTotal ?? (i.unitPrice ?? i.price ?? 0) * i.quantity), 0) };
    })
    .filter(s => s.items.length > 0);
  return { ...prev, items, totalItems, totalPrice, stores, storeId: stores.length === 1 ? stores[0].storeId : undefined, campaignDiscount: stores.length === 1 ? stores[0].campaignDiscount : undefined };
}

// ── Context ───────────────────────────────────────────────────────────────────

interface CartContextValue {
  cart:          Cart | null;
  cartCount:     number;
  loading:       boolean;
  adding:        string | null;
  error:         string | null;
  clearError:    () => void;
  addToCart:     (productId: string, productVariantId: string, type?: 'physical' | 'digital', quantity?: number, opts?: { silent?: boolean }) => Promise<boolean>;
  updateQty:     (productId: string, productVariantId: string, action: 'increase' | 'decrease') => Promise<void>;
  /** Resolves true when the line is gone from the cart. silent = no 'Removed' / Undo toast (Save for later has its own). */
  removeItem:    (productId: string, productVariantId: string, opts?: { silent?: boolean }) => Promise<boolean>;
  /** Main site: pass a storeId to clear just that store's cart (e.g. after
   *  checking it out); omit to clear every store. Ignored on a storefront. */
  clearCart:     (storeId?: string) => Promise<void>;
  refetch:       () => void;
}

const CartCtx = createContext<CartContextValue | null>(null);

function syncCart(storeId: string, setCart: (c: Cart) => void) {
  apiGetCart(storeId).then(res => setCart(mergeTypes(res.data))).catch(() => {});
}

// Main marketplace site: flattens each store's cart into one view (items
// tagged with their store) while keeping the per-store carts on `stores`,
// since checkout is always one store at a time.
function mergeStoreCarts(stores: StoreCart[]): Cart | null {
  const nonEmpty = stores.filter(s => (s.items ?? []).length > 0);
  if (nonEmpty.length === 0) return null;
  const items: CartItem[] = nonEmpty.flatMap(s =>
    (s.items ?? []).map(i => ({ ...i, storeId: s.storeId, storeName: s.store.name })),
  );
  return mergeTypes({
    userId:     nonEmpty[0].userId,
    storeId:    nonEmpty.length === 1 ? nonEmpty[0].storeId : undefined,
    items,
    totalItems: items.reduce((s, i) => s + i.quantity, 0),
    totalPrice: items.reduce((s, i) => s + (i.itemTotal ?? 0), 0),
    stores:     nonEmpty,
    // A sale is per store; the merged view only shows it when there is a single store.
    campaignDiscount: nonEmpty.length === 1 ? nonEmpty[0].campaignDiscount : undefined,
  });
}

// `storeId` scopes the server-side cart to one store — pass the current
// storefront's `store.storeId` (via `useStorefront()`) when mounting this
// provider inside a store's subdomain. Nesting a second `<CartProvider
// storeId={...}>` inside `StorefrontLayout` (below where the store is
// resolved) shadows the app-wide instance mounted in `main.tsx` for every
// consumer under it — see `StorefrontLayout.tsx`.
export function CartProvider({ storeId, children }: { storeId?: string; children: ReactNode }) {
  const toast = useToast();
  const [cart,    setCart]    = useState<Cart | null>(null);
  const [loading, setLoading] = useState(false);
  const [adding,  setAdding]  = useState<string | null>(null);
  const [error,   setError]   = useState<string | null>(null);
  // false until the first cart load finishes: keeps the last known badge count (no 0 flash).
  const [settled, setSettled] = useState(false);
  // Units added optimistically that the server/cart re-read has not confirmed yet (shown on the badge at once).
  const [pendingAdd, setPendingAdd] = useState(0);
  const clearError = useCallback(() => setError(null), []);

  // Guest-only: caches each product's fetched detail (name/image/variants)
  // by id, so re-rendering the guest cart after a quantity bump doesn't
  // re-fetch products already fetched this session.
  const productCacheRef = useRef<Map<string, { product: MarketplaceProduct; variants: ProductVariant[] }>>(new Map());

  // Builds the same `Cart` shape the server returns, from the guest's
  // localStorage items — the rest of the app (BuyerNavbar's badge, CartPage,
  // CheckoutPage) reads `cart`/`cartCount` the same way regardless of which
  // source it came from.
  const refreshGuestCartDisplay = useCallback(async () => {
    const guestItems = getGuestCartItems();
    if (guestItems.length === 0) { setCart(null); setSettled(true); return; }

    setLoading(true);
    const uniqueProductIds = Array.from(new Set(guestItems.map(i => i.productId)));
    await Promise.all(uniqueProductIds.map(async pid => {
      if (productCacheRef.current.has(pid)) return;
      try {
        const res = await apiGetProductById(pid);
        productCacheRef.current.set(pid, { product: res.data.product, variants: res.data.variants });
      } catch {
        // Left uncached — this item is dropped from the display below
        // (e.g. the product was removed/unpublished since it was added).
      }
    }));

    const items: CartItem[] = [];
    for (const gi of guestItems) {
      const cached = productCacheRef.current.get(gi.productId);
      const variant = cached?.variants.find(v => v._id === gi.productVariantId);
      if (!cached || !variant) continue;
      const unitPrice = variant.price;
      items.push({
        productId:        gi.productId,
        productVariantId: gi.productVariantId,
        name:             cached.product.name,
        image:            cached.product.images,
        images:           cached.product.images,
        unitPrice,
        price:            unitPrice,
        currency:         variant.currency,
        quantity:         gi.quantity,
        itemTotal:        unitPrice * gi.quantity,
        type:             gi.type,
      });
    }
    const totalItems = items.reduce((s, i) => s + i.quantity, 0);
    const totalPrice = items.reduce((s, i) => s + (i.itemTotal ?? 0), 0);
    setCart({ userId: 'guest', items, totalItems, totalPrice });
    setSettled(true);
    setLoading(false);
  }, []);

  const fetchMyCarts = useCallback(async () => {
    try {
      const res = await apiGetMyCarts();
      setCart(mergeStoreCarts(res.data ?? []));
    } catch {
      // keep whatever is on screen
    }
  }, []);

  const fetchCart = useCallback(() => {
    if (!TokenStorage.isLoggedIn()) { refreshGuestCartDisplay(); return; }
    // Sellers/admins have no buyer cart: don't call buyer-only endpoints for them.
    if (TokenStorage.isStaffSession()) { setCart(null); setLoading(false); setSettled(true); return; }
    // No `storeId` = the main marketplace site: show every store's cart.
    if (!storeId) {
      setLoading(true);
      fetchMyCarts().finally(() => { setSettled(true); setLoading(false); });
      return;
    }
    setLoading(true);
    apiGetCart(storeId)
      .then(res => setCart(mergeTypes(res.data)))
      .catch(() => {})
      .finally(() => { setSettled(true); setLoading(false); });
  }, [refreshGuestCartDisplay, fetchMyCarts, storeId]);

  // Which store's cart an item lives in (main site only).
  const storeIdFor = useCallback(
    (productVariantId: string) => storeId ?? cart?.items.find(i => i.productVariantId === productVariantId)?.storeId,
    [storeId, cart],
  );

  useEffect(() => { fetchCart(); }, [fetchCart]);

  // The same account changed its cart on another device/tab (or an order just emptied it): update quietly.
  // Our own change's echo is skipped so it can never overwrite a newer click.
  useLiveRefresh(['cart'], () => {
    if (!TokenStorage.isLoggedIn() || TokenStorage.isStaffSession() || wroteRecently('cart')) return;
    if (!storeId) { void fetchMyCarts(); return; }
    apiGetCart(storeId).then(res => setCart(mergeTypes(res.data))).catch(() => {});
  });

  // Merges a guest's local cart into their real server cart the instant they
  // log in (any surface — full-page LoginPage, the inline AuthGateModal,
  // social login, OTP verify — all dispatch this same event from
  // TokenStorage.save()). Runs sequentially per item, not in parallel,
  // so concurrent add/increase calls never race on the same server cart doc.
  useEffect(() => {
    const onLogin = async () => {
      const guestItems = getGuestCartItems();
      if (guestItems.length > 0) {
        // The login event can fire more than once (and from several mounted providers); take the guest items
        // and clear them BEFORE the first await so a second run can't re-add (and double) the same items.
        clearGuestCart();
        setLoading(true);
        for (const item of guestItems) {
          try {
            // Main site: no storeId — the server files it under the
            // product's own store and tells us which one.
            const res = await apiAddToCart(item.productId, item.productVariantId, storeId);
            const itemStoreId = storeId ?? res.data?.storeId;
            if (itemStoreId) {
              for (let i = 1; i < item.quantity; i++) {
                await apiUpdateCartQuantity(item.productId, item.productVariantId, 'increase', itemStoreId);
              }
            }
          } catch {
            // Product may no longer be available — skip it rather than
            // blocking the rest of the merge.
          }
        }
      }
      fetchCart();
    };
    // Sign-out: drop the previous account's server cart from screen — fetchCart
    // falls back to the (device-local) guest cart once logged out.
    const onLogout = () => { setCart(null); fetchCart(); };
    window.addEventListener('edudeen:auth-login', onLogin);
    window.addEventListener('edudeen:auth-logout', onLogout);
    return () => {
      window.removeEventListener('edudeen:auth-login', onLogin);
      window.removeEventListener('edudeen:auth-logout', onLogout);
    };
  }, [fetchCart, storeId]);

  const liveCount = cart?.items?.reduce((s, i) => s + i.quantity, 0) ?? 0;
  const countKey = 'edudeen_cart_count' + (storeId ?? '');
  useEffect(() => {
    if (!settled) return;
    try { sessionStorage.setItem(countKey, String(liveCount)); } catch { /* ignore */ }
  }, [liveCount, settled, countKey]);
  const cartCount = (settled ? liveCount : (() => {
    try { return Number(sessionStorage.getItem(countKey)) || 0; } catch { return 0; }
  })()) + pendingAdd;

  // Variants with an add request in flight: a second click before the first answer is ignored,
  // so a rapid double click adds the quantity once (state alone is too slow to block it).
  const addingRef = useRef<Set<string>>(new Set());

  const addToCart = useCallback(async (
    productId: string,
    productVariantId: string,
    type?: 'physical' | 'digital',
    quantity = 1,
    opts?: { silent?: boolean },
  ): Promise<boolean> => {
    if (addingRef.current.has(productVariantId)) return false;
    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      if (!opts?.silent) toast.error('You are offline. Connect to the internet to add items to your cart.');
      return false;
    }
    addingRef.current.add(productVariantId);
    if (type) storeType(productVariantId, type);
    setError(null);
    setAdding(productVariantId);
    // Optimistic: the badge moves and the "Added to cart" toast shows at once; the server answer (and the cart
    // re-read) only reconciles. A failure rolls the badge back and swaps the toast for the error.
    setPendingAdd(n => n + quantity);
    let released = false;
    const release = () => { if (!released) { released = true; setPendingAdd(n => Math.max(0, n - quantity)); } };
    if (!opts?.silent) toast.success('Added to cart');

    try {
      if (!TokenStorage.isLoggedIn()) {
        addGuestCartItem(productId, productVariantId, type, quantity);
        await refreshGuestCartDisplay();
        return true;
      }
      const res = await apiAddToCart(productId, productVariantId, storeId, quantity);
      if (storeId) setCart(mergeTypes(res.data));
      else await fetchMyCarts();
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to add item to cart.';
      setError(message);
      if (!opts?.silent) toast.error(message);
      return false;
    } finally {
      release();
      addingRef.current.delete(productVariantId);
      setAdding(null);
    }
  }, [refreshGuestCartDisplay, fetchMyCarts, toast, storeId]);

  // Lets the Undo button (created later, clicked later) call the latest addToCart.
  const addToCartRef = useRef(addToCart);
  addToCartRef.current = addToCart;

  // A quantity change / removal is already applied on screen, so a successful one needs no second cart request,
  // EXCEPT when the cart carries server-computed pricing (sale or Premium member prices) that depends on the lines.
  const cartRef = useRef(cart);
  cartRef.current = cart;
  const reconcileAfterSuccess = useCallback(() => {
    const c = cartRef.current as (Cart & { campaignDiscount?: unknown }) | null;
    const serverPriced = !!c && (!!c.campaignDiscount || (c.items ?? []).some(i => i.onCampaign || i.premiumUnitPrice != null || i.listPrice != null));
    if (!serverPriced) return;
    if (storeId) syncCart(storeId, x => setCart(x)); else fetchMyCarts();
  }, [fetchMyCarts, storeId]);

  const updateQty = useCallback(async (
    productId: string, productVariantId: string, action: 'increase' | 'decrease',
  ) => {
    if (!TokenStorage.isLoggedIn()) {
      updateGuestCartQty(productVariantId, action);
      await refreshGuestCartDisplay();
      return;
    }

    const itemStoreId = storeIdFor(productVariantId);
    if (!itemStoreId) return;

    setCart(prev => {
      if (!prev) return prev;
      const items = (prev.items ?? []).map(item => {
        if (item.productVariantId !== productVariantId) return item;
        const newQty    = action === 'increase' ? item.quantity + 1 : Math.max(1, item.quantity - 1);
        const unitPrice = item.unitPrice ?? item.price ?? 0;
        return { ...item, quantity: newQty, itemTotal: unitPrice * newQty };
      });
      return withStoreGroups(prev, items);
    });

    setError(null);
    try {
      await apiUpdateCartQuantity(productId, productVariantId, action, itemStoreId);
      reconcileAfterSuccess();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to update quantity.';
      setError(message);
      toast.error(message);
      // Failure: re-read the real cart so the screen rolls back.
      if (storeId) syncCart(storeId, c => setCart(c));
      else fetchMyCarts();
    }
  }, [refreshGuestCartDisplay, fetchMyCarts, storeIdFor, toast, storeId, reconcileAfterSuccess]);

  // 5 s Undo: puts back the SAME product + variant + quantity through the normal add path.
  const removedToast = useCallback((removed: CartItem | undefined, productId: string, productVariantId: string) => {
    const qty = removed?.quantity ?? 1;
    const type = removed?.type === 'physical' || removed?.type === 'digital' ? removed.type : undefined;
    toast.success('Removed from cart', {
      durationMs: 5000,
      action: { label: 'Undo', onClick: () => { void addToCartRef.current(productId, productVariantId, type, qty); } },
    });
  }, [toast]);

  const removeItem = useCallback(async (productId: string, productVariantId: string, opts?: { silent?: boolean }): Promise<boolean> => {
    const removed = cart?.items.find(i => i.productVariantId === productVariantId);
    removeType(productVariantId);

    if (!TokenStorage.isLoggedIn()) {
      removeGuestCartItem(productVariantId);
      await refreshGuestCartDisplay();
      if (!opts?.silent) removedToast(removed, productId, productVariantId);
      return true;
    }

    const itemStoreId = storeIdFor(productVariantId);
    if (!itemStoreId) {
      // ROOT CAUSE of the ignored first click: the cart line's store id is not known yet right after load, and this
      // used to return silently. Re-read the cart and tell the buyer to tap again instead of doing nothing.
      if (storeId) syncCart(storeId, c => setCart(c)); else fetchMyCarts();
      if (!opts?.silent) toast.info('Your cart is still loading. Please tap Remove again.');
      return false;
    }

    setCart(prev => {
      if (!prev) return prev;
      const items = (prev.items ?? []).filter(i => i.productVariantId !== productVariantId);
      return withStoreGroups(prev, items);
    });

    setError(null);
    try {
      await apiRemoveCartItem(productId, productVariantId, itemStoreId);
      reconcileAfterSuccess();
      if (!opts?.silent) removedToast(removed, productId, productVariantId);
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to remove item.';
      setError(message);
      if (!opts?.silent) toast.error(message);
      // Failure: re-read the real cart so the removed line comes back.
      if (storeId) syncCart(storeId, c => setCart(c));
      else fetchMyCarts();
      return false;
    }
  }, [cart, refreshGuestCartDisplay, fetchMyCarts, storeIdFor, toast, storeId, removedToast, reconcileAfterSuccess]);

  const clearCart = useCallback(async (onlyStoreId?: string) => {
    if (!TokenStorage.isLoggedIn()) {
      clearGuestCart();
      clearTypes();
      setCart(null);
      toast.success('Cart cleared');
      return;
    }
    // Main site: clear one store's cart (after checking it out) or all of them.
    if (!storeId) {
      const targets = onlyStoreId
        ? [onlyStoreId]
        : (cart?.stores ?? []).map(s => s.storeId);
      setError(null);
      try {
        for (const sid of targets) await apiClearCart('', sid);
        if (!onlyStoreId) { clearTypes(); toast.success('Cart cleared'); }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Failed to clear cart.';
        setError(message);
        toast.error(message);
      } finally {
        await fetchMyCarts();
      }
      return;
    }
    if (!cart?._id) return;
    clearTypes();
    setCart(null);
    setError(null);
    try {
      await apiClearCart(cart._id, storeId);
      toast.success('Cart cleared');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to clear cart.';
      setError(message);
      toast.error(message);
      syncCart(storeId, c => setCart(c));
    }
  }, [cart, fetchMyCarts, toast, storeId]);

  const value = useMemo<CartContextValue>(() => ({
    cart, cartCount, loading, adding, error, clearError, addToCart, updateQty, removeItem, clearCart, refetch: fetchCart,
  }), [cart, cartCount, loading, adding, error, clearError, addToCart, updateQty, removeItem, clearCart, fetchCart]);

  return (
    <CartCtx.Provider value={value}>
      {children}
    </CartCtx.Provider>
  );
}

export function useCartContext() {
  const ctx = useContext(CartCtx);
  if (!ctx) throw new Error('useCartContext must be used inside CartProvider');
  return ctx;
}

export type { CartItem, Cart };

import { PremiumChip, PremiumTeaser, usePremiumView } from '@/components/comman/marketplace/PremiumBits';
import { useState, useCallback, useRef, useEffect } from 'react';
import { percentOff } from '@/utils/saleMath';
import { Link, useNavigate } from 'react-router-dom';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useCartContext } from '@/contexts/CartContext';
import { useWishlistContext } from '@/contexts/WishlistContext';
import { useAuthGate } from '@/contexts/AuthGateContext';
import { useToast } from '@/contexts/ToastContext';
import { TokenStorage } from '@/api/services/auth';
import { GUEST_COD_PATH, type GuestCodState } from './guestCod';
import type { CartItem } from '@/api/services/cart';
import { useProductsByCategory } from '@/hooks/marketplace/useProductsByCategory';
import { apiGetAlsoBought, type MarketplaceProduct } from '@/api/services/marketplace';
import { Button } from '@/components/comman/ui/Button';
import { DeliveryFormatBadge } from '@/components/comman/ui/DeliveryFormatBadge';
import { AlreadyInLibraryNote } from '@/features/buyer/components/DigitalItemAccess';
import { BuyerNavbar, Footer, SkeletonBox, getRecentlyViewed } from '@/components/comman/ui';
import { ProductCard } from '@/components/comman/marketplace/ProductCard';
import {
  Minus, Plus, Trash2, ShoppingBag, Bookmark,
  Loader2, Package, Download, ChevronRight, ShieldCheck, RotateCcw, Lock, CalendarOff, Truck,
} from 'lucide-react';
import { AwayTextFromServer } from '@/utils/storeHoliday';
import { ProductCoverFallback } from '@/components/comman/marketplace/ProductCoverFallback';
import { clsx } from 'clsx';
import { formatPrice, formatItemPrice } from '@/utils/formatPrice';
import { useDeliveryInfo } from '@/hooks/shipping/useDeliveryInfo';
import { FreeDeliveryBadge } from '@/features/buyer/components/FreeDeliveryOffer';
import { computeCartTotals } from '@/utils/cartTotals';
import { sumQuantity, itemsLabel, shippingFeeLabel, hasUsableOnlinePayment } from '@/utils/cartLabels';
import { usePublicPlatformConfig } from '@/hooks/usePublicPlatformConfig';
import { isStripeConfigured } from '@/features/buyer/components/StripeCardPayment';
import { useCurrencyPreference } from '@/contexts/CurrencyPreferenceContext';
import { productImageFitClass } from '@/constants/imageFit';

function CartItemImage({ images, name, fit }: { images?: string[]; name: string; fit?: string | null }) {
  const [errored, setErrored] = useState(false);
  const src = images?.[0];
  if (!src || errored) {
    return <ProductCoverFallback name={name} size="sm" className="w-[72px] h-[72px] rounded-[10px] shrink-0" />;
  }
  return (
    <img loading="lazy" decoding="async"
      src={src} alt={name} onError={() => setErrored(true)}
      className={`w-[72px] h-[72px] rounded-[10px] shrink-0 block bg-white ${productImageFitClass(fit)}`}
    />
  );
}

/** "Saved for later": the buyer's wishlist lines that are not in the cart. Move to cart = add to cart, then drop it from the wishlist. */
function SavedForLater({ cartHasItems, cartLoading }: { cartHasItems: boolean; cartLoading: boolean }) {
  const { wishlistItems, loading, error, refetch, removeFromWishlist } = useWishlistContext();
  const { cart, addToCart } = useCartContext();
  const { convert, currency } = useCurrencyPreference();
  const toast = useToast();
  const movingRef = useRef<Set<string>>(new Set());
  const [movingId, setMovingId] = useState<string | null>(null);
  if (!TokenStorage.isLoggedIn() || cartLoading) return null;

  const inCart = new Set((cart?.items ?? []).map(i => i.productVariantId));
  const saved = wishlistItems.flatMap(w => (w.variants ?? []).filter(v => !inCart.has(v._id)).map(v => ({ product: w.product, variant: v })));
  // Nothing to say on an empty cart with an empty list.
  if (!loading && !error && saved.length === 0 && !cartHasItems) return null;

  const move = async (productId: string, variantId: string, type?: 'physical' | 'digital') => {
    if (movingRef.current.has(variantId)) return;
    movingRef.current.add(variantId);
    setMovingId(variantId);
    const t0 = performance.now();
    try {
      if (!(await addToCart(productId, variantId, type, 1, { silent: true }))) return; // addToCart already shows the error
      // The wishlist removal is optimistic in the context (the row is already gone from the list): do not make the
      // buyer wait for its server round trip(s) before the confirmation. A failed removal rolls itself back and toasts.
      void removeFromWishlist(productId, variantId, { silent: true });
      toast.success('Moved to cart');
      if (import.meta.env.DEV) console.debug(`[move-to-cart] ${Math.round(performance.now() - t0)} ms until confirmation`);
    } finally {
      movingRef.current.delete(variantId);
      setMovingId(null);
    }
  };

  return (
    <section aria-label="Saved for later" className="mt-8">
      <div className="flex items-baseline justify-between gap-3 mb-3">
        <h2 className="text-[15px] font-bold text-carbon m-0">Saved for later{!loading && !error && saved.length > 0 ? ` (${saved.length})` : ''}</h2>
        <Link to="/account/wishlist" className="text-[12px] font-semibold text-brand-royal no-underline hover:underline">View all saved</Link>
      </div>
      <div className="bg-white rounded-xl border border-bone overflow-hidden">
        {loading ? (
          <div className="divide-y divide-bone" aria-busy="true">
            {[1, 2].map(i => (
              <div key={i} className="flex gap-4 items-center px-5 py-4">
                <SkeletonBox width={56} height={56} rounded="10px" className="shrink-0" />
                <div className="flex-1 flex flex-col gap-2"><SkeletonBox height={13} width="55%" /><SkeletonBox height={11} width="25%" /></div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div role="alert" className="flex flex-wrap items-center gap-3 px-5 py-4">
            <p className="text-[13px] text-error m-0 flex-1 min-w-[180px]">Could not load your saved items.</p>
            <Button variant="outline" size="xs" onClick={refetch}>Retry</Button>
          </div>
        ) : saved.length === 0 ? (
          <p className="text-[13px] text-slate m-0 px-5 py-4">Nothing saved for later. Use “Save for later” on an item in your cart.</p>
        ) : (
          <ul className="list-none m-0 p-0 divide-y divide-bone">
            {saved.map(({ product, variant }) => {
              const type = product.productType ?? product.type;
              const busy = movingId === variant._id;
              return (
                <li key={variant._id} className="flex flex-wrap items-center gap-3 sm:gap-4 px-4 sm:px-5 py-3">
                  <Link to={`/product/${product.slug}`} className="shrink-0"><CartItemImage images={variant.images?.length ? variant.images : product.images} name={product.name} fit={product.imageFit} /></Link>
                  <div className="flex-1 min-w-[140px]">
                    <Link to={`/product/${product.slug}`} className="block text-[14px] font-semibold text-carbon no-underline leading-[1.35] hover:underline">{product.name}</Link>
                    <p className="text-[13px] text-slate m-0 mt-[2px]">{variant.price === 0 ? 'Free' : formatPrice(convert(variant.price, variant.currency ?? undefined), currency)}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button variant="primary" size="xs" className="min-h-10" loading={busy} disabled={busy} onClick={() => { void move(product._id, variant._id, type); }}>Move to cart</Button>
                    <Button variant="ghost" size="xs" className="min-h-10" disabled={busy} onClick={() => { void removeFromWishlist(product._id, variant._id); }}>Remove</Button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

export function CartPage() {
  // Checkout is a separate chunk: fetch it while the buyer reviews the cart so "Checkout" opens instantly.
  useEffect(() => { void import('@/features/buyer/pages/CheckoutPage'); }, []);
  const navigate = useNavigate();
  usePageTitle('Cart');

  // No login gate here — a guest's cart (localStorage, see CartContext) is
  // fully viewable/editable. Only "Proceed to Checkout" below requires
  // login (CheckoutPage's own gate), matching how Amazon/Daraz let a guest
  // manage their cart freely and only ask for an account at checkout.
  const { cart, loading, updateQty, removeItem, clearCart, error, clearError, addToCart, adding } = useCartContext();
  const [clearing,   setClearing]   = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  // "You might also like" — a real, unfiltered catalog pool (same source
  // Marketplace.tsx's/Homepage's own rails draw from), minus whatever's
  // already in the cart. A genuine discovery rail, not a fabricated "bundle
  // savings" claim — Edudeen has no bundle-pricing data model to back that up.
  const { products: discoveryPool } = useProductsByCategory(1, 12);

  // "Customers also bought" for the cart's own products (first few distinct
  // ones), merged round-robin so each cart item contributes, deduped.
  const cartKey = Array.from(new Set((cart?.items ?? []).map(i => i.productId))).sort().join(',');
  const [alsoBought, setAlsoBought] = useState<MarketplaceProduct[]>([]);
  useEffect(() => {
    const ids = cartKey ? cartKey.split(',').slice(0, 4) : [];
    if (ids.length === 0) { setAlsoBought([]); return; }
    let cancelled = false;
    Promise.all(ids.map(id => apiGetAlsoBought(id, 6).then(r => r.data?.products ?? []).catch(() => [] as MarketplaceProduct[])))
      .then(lists => {
        if (cancelled) return;
        const inCart = new Set(ids);
        const seen = new Set<string>();
        const merged: MarketplaceProduct[] = [];
        const longest = Math.max(0, ...lists.map(l => l.length));
        for (let i = 0; i < longest; i++) {
          for (const list of lists) {
            const p = list[i];
            if (!p || seen.has(p._id) || inCart.has(p._id)) continue;
            seen.add(p._id);
            merged.push(p);
          }
        }
        setAlsoBought(merged);
      });
    return () => { cancelled = true; };
  }, [cartKey]);

  const { isWishlisted, wishlisting, toggleWishlist, saveToWishlist, removeFromWishlist } = useWishlistContext();
  const { requireAuth } = useAuthGate();
  const toast = useToast();

  // ── Save for later: cart line -> wishlist (remove from cart + add to wishlist, rolled back if the cart removal fails) ──
  const savingRef = useRef<Set<string>>(new Set());
  const [savingId, setSavingId] = useState<string | null>(null);
  const doSaveForLater = async (item: CartItem) => {
    const key = item.productVariantId;
    if (savingRef.current.has(key)) return; // double tap
    savingRef.current.add(key);
    setSavingId(key);
    const wasSaved = isWishlisted(item.productId, key);
    const t0 = performance.now();
    try {
      // WHY it felt slow: the two calls ran one after the other (wishlist POST, THEN cart DELETE), and the cart row only
      // disappeared after the first answer. Now both start at once: removeItem takes the row out of the cart at the same
      // instant (optimistic), and whichever fails is rolled back below.
      const [saved, removed] = await Promise.all([
        saveToWishlist(item.productId, key),
        removeItem(item.productId, key, { silent: true }),
      ]);
      if (import.meta.env.DEV) console.debug(`[save-for-later] ${Math.round(performance.now() - t0)} ms (saved=${saved}, removed=${removed})`);
      if (saved && removed) { toast.success('Saved for later'); return; }
      if (!saved && removed) {
        // The cart line is gone but the wishlist add failed: put the line back so nothing is lost.
        await addToCart(item.productId, key, item.type === 'physical' || item.type === 'digital' ? item.type : undefined, item.quantity, { silent: true });
        toast.error('Could not save this item for later. It is still in your cart.');
        return;
      }
      if (saved && !removed) {
        // The cart still has it: undo the wishlist add so the item is not in both places.
        if (!wasSaved) await removeFromWishlist(item.productId, key, { silent: true });
        toast.error('Could not move this item. It is still in your cart.');
        return;
      }
      toast.error('Could not save this item for later. It is still in your cart.');
    } finally {
      savingRef.current.delete(key);
      setSavingId(null);
    }
  };
  const handleSaveForLater = (item: CartItem) => {
    requireAuth(() => { void doSaveForLater(item); }, 'Sign in to save items for later.');
  };
  const [addToCartFailedId, setAddToCartFailedId] = useState<string | null>(null);
  const lastAddAttemptRef = useRef<string | null>(null);
  useEffect(() => {
    if (!error || !lastAddAttemptRef.current) return;
    const failedId = lastAddAttemptRef.current;
    setAddToCartFailedId(failedId);
    const t = setTimeout(() => { setAddToCartFailedId(id => id === failedId ? null : id); clearError(); }, 2600);
    return () => clearTimeout(t);
  }, [error, clearError]);
  const handleCardClick = useCallback((slug: string) => navigate(`/product/${slug}`), [navigate]);
  const handleAddToCart = useCallback((e: React.MouseEvent, id: string, variantId: string, type: 'physical' | 'digital') => {
    e.stopPropagation();
    if (!variantId) return;
    lastAddAttemptRef.current = variantId;
    setAddToCartFailedId(prev => prev === variantId ? null : prev);
    addToCart(id, variantId, type);
  }, [addToCart]);
  const handleToggleWishlist = useCallback((e: React.MouseEvent, id: string, variantId: string) => {
    e.stopPropagation();
    if (variantId) toggleWishlist(id, variantId);
  }, [toggleWishlist]);

  const handleUpdateQty = (productId: string, variantId: string, action: 'increase' | 'decrease') => {
    setUpdatingId(variantId);
    updateQty(productId, variantId, action).finally(() => setUpdatingId(null));
  };

  const handleRemove = (productId: string, variantId: string) => {
    setRemovingId(variantId);
    removeItem(productId, variantId).finally(() => setRemovingId(null));
  };

  const handleClear = () => {
    setClearing(true);
    clearCart().finally(() => setClearing(false));
  };

  // ── Cart type detection ────────────────────────────────────────────────────
  const items       = cart?.items ?? [];
  const hasPhysical = items.some(i => i.type === 'physical');
  const hasDigital  = items.some(i => i.type === 'digital');
  const typeKnown   = hasPhysical || hasDigital;

  // One quantity-based count (utils/cartLabels) for the header, the summary, the notice and the checkout buttons.
  const physicalCount = sumQuantity(items, 'physical');
  const digitalCount  = sumQuantity(items, 'digital');
  const totalCount    = sumQuantity(items);

  // Digital items need an online payment method. Same "usable" rule as checkout (card needs the Stripe key; bank transfer / wallets
  // come from the server's public list). Unknown (config not loaded) shows nothing rather than a false warning.
  const { config: publicConfig } = usePublicPlatformConfig();
  const onlinePaymentUsable = hasUsableOnlinePayment(publicConfig?.commerce?.paymentMethods, isStripeConfigured());
  const showDigitalNotice = hasDigital && onlinePaymentUsable === false;
  // The same physical-only flow checkout's own notice uses (?only=physical, one store when the cart is a single store).
  const goPhysicalOnly = () => {
    const sp = new URLSearchParams({ only: 'physical' });
    if (!isMultiStore && items[0]?.storeId) sp.set('store', items[0].storeId);
    navigate(`/checkout?${sp.toString()}`);
  };
  // Signed out: the physical items can be ordered with Cash on Delivery without an account (/checkout/guest).
  const guestCodLines = !TokenStorage.isLoggedIn() ? items.filter(i => i.type === 'physical' && !i.holidayBlocked && (i.unitPrice ?? i.price ?? 0) > 0) : [];
  const goGuestCod = () => {
    const state: GuestCodState = {
      source: 'cart',
      lines: guestCodLines.map(i => ({ productId: i.productId, variantId: i.productVariantId, quantity: i.quantity, name: i.name, image: i.image?.[0] ?? i.images?.[0] ?? null, unitPrice: i.unitPrice ?? i.price ?? 0, currency: i.currency ?? null, storeId: i.storeId })),
    };
    navigate(GUEST_COD_PATH, { state });
  };
  const saveDigitalForLater = () => {
    requireAuth(() => { void (async () => { for (const it of items.filter(i => i.type === 'digital')) await doSaveForLater(it); })(); }, 'Sign in to save items for later.');
  };

  const isEmpty = !loading && !items.length;
  // A line from a store that is on holiday cannot be checked out (the server refuses it too): the buyer removes it first.
  const hasAwayItem = items.some(i => i.holidayBlocked);

  // Shipping is per store parcel, so it is only quoted here when the whole cart is ONE physical line
  // (same endpoint/fee code as checkout); anything else keeps "Calculated at checkout".
  const physicalLines = items.filter(i => i.type === 'physical');
  const soloLine = physicalLines.length === 1 ? physicalLines[0] : null;
  const soloDelivery = useDeliveryInfo(
    soloLine ? { productId: soloLine.productId, variantId: soloLine.productVariantId, quantity: soloLine.quantity } : null,
    !!soloLine && !loading,
  );
  const soloFee = soloDelivery.info?.kind === 'physical' && soloDelivery.info.fee != null ? soloDelivery.info : null;
  // Guest Cash on Delivery is offered unless the one physical line is known not to allow it (several lines: the server checks).
  const guestCodOk = guestCodLines.length > 0 && !(soloDelivery.info?.kind === 'physical' && soloDelivery.info.cod === false);

  // Main site: the cart can hold several stores' items. Each store ships and
  // bills on its own, so each gets its own checkout.
  const storeCarts = cart?.stores ?? [];
  const isMultiStore = storeCarts.length > 1;

  // Real, honest recall — the shopper's own recently-viewed products
  // (client-tracked from ProductDetail, same source the navbar's search
  // dropdown already uses), never a fabricated "trending" list.
  const recentlyViewed = isEmpty ? getRecentlyViewed() : [];

  const cartProductIds = new Set(items.map(i => i.productId));
  // Prefer real "bought together / similar" picks for what's in the cart;
  // the generic catalogue pool is only the fallback (empty cart, or no
  // related products came back).
  const relatedPool = alsoBought.filter(p => !cartProductIds.has(p._id));
  const discoveryItems = (relatedPool.length > 0 ? relatedPool : discoveryPool.filter(p => !cartProductIds.has(p._id))).slice(0, 5);

  // Every line is converted from its OWN native (seller) currency into the
  // buyer's currently-selected display currency — this is what makes the
  // navbar PKR/USD switch actually update prices here, and it's also what
  // lets a cart with items from different-currency sellers still show one
  // real, correctly-summed total instead of an ambiguous "confirmed at
  // checkout" placeholder. The authoritative amount is still always
  // recomputed fresh, server-side, at checkout creation regardless.
  const { currency: displayCurrency, convert } = useCurrencyPreference();
  // Same maths as the checkout sidebar before the checkout exists (utils/cartTotals): one rule, so they cannot differ.
  const campaign = cart?.campaignDiscount ?? null;
  const { subtotal: displayTotal, campaignAmount, payable: payablePreMember } = computeCartTotals(items, campaign, convert);
  // Edudeen Premium (display only - checkout applies the real member prices): members see their price per line.
  const { isPremium, showTeaser } = usePremiumView();
  const memberLine = (it: (typeof items)[number]) => (isPremium && it.premiumUnitPrice != null && it.premiumItemTotal != null ? { unit: convert(it.premiumUnitPrice, it.currency), total: convert(it.premiumItemTotal, it.currency), list: it.listPrice != null ? convert(it.listPrice, it.currency) : null } : null);
  const premiumSavings = items.reduce((s, it) => { const m = memberLine(it); return m ? s + Math.max(0, convert(it.itemTotal ?? (it.unitPrice ?? it.price ?? 0) * it.quantity, it.currency) - m.total) : s; }, 0);
  const payableTotal = Math.max(0, payablePreMember - premiumSavings);
  // "You save": only from data the cart already carries - the running sale's saving off the list price (`campaignDiscount.amount`) plus
  // the member saving. Nothing is shown when there is none.
  const saleSaving = campaign ? Math.max(0, typeof campaign.amount === 'number' ? convert(campaign.amount, campaign.currency) : campaignAmount) : 0;
  const totalSavings = saleSaving + premiumSavings;

  return (
    <div className="min-h-screen bg-cream">

      <BuyerNavbar/>

      <main className={clsx('max-w-[960px] mx-auto px-4 md:px-6 py-6 md:py-8', !isEmpty && items.length > 0 && 'pb-[88px] lg:pb-8')}>

        {/* ── Error banner ── */}
        {error && (
          <div className="mb-4 flex items-center justify-between gap-3 rounded-[10px] border border-error-border bg-error-bg px-4 py-3">
            <span className="text-[13px] text-error">{error}</span>
            <button
              onClick={clearError}
              aria-label="Dismiss error"
              className="text-[12px] font-semibold text-error cursor-pointer shrink-0 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-error"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* ── Empty — a guided moment, not a dead end: a real re-entry path
            back into the catalog (via the shopper's own recently-viewed
            products, when there are any) plus honest trust reassurance,
            instead of just an icon and one button. ── */}
        {isEmpty && (
          <div className="flex flex-col gap-5">
            <div className="relative overflow-hidden bg-white rounded-2xl border border-bone px-6 py-10 sm:py-12 flex flex-col items-center text-center">
              <div className="absolute inset-0 bg-gradient-to-b from-brand-pale-orange/40 to-transparent pointer-events-none" />
              <span className="relative flex size-16 items-center justify-center rounded-full bg-brand-pale-orange mb-4">
                <ShoppingBag size={26} className="text-brand-orange" />
              </span>
              <h1 className="relative text-[19px] font-bold text-carbon mb-1">Your cart is empty</h1>
              <p className="relative text-[13px] text-slate max-w-[360px] leading-[1.6] mb-5">
                Nothing here yet — explore books, Quran and Islamic learning, courses, and worksheets from verified educators.
              </p>
              <div className="relative flex items-center gap-2 flex-wrap justify-center">
                <Button variant="primary" to={'/'}>Browse resources</Button>
              </div>
            </div>

            {/* Continue where you left off — the shopper's own recently-viewed
                products, real client-tracked history, shown only when it exists. */}
            {recentlyViewed.length > 0 && (
              <div className="bg-white rounded-xl border border-bone p-5">
                <p className="text-[13px] font-bold text-carbon mb-3">Continue where you left off</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {recentlyViewed.slice(0, 4).map(item => (
                    <Link
                      key={item.id}
                      to={`/product/${item.id}`}
                      className="group flex flex-col text-start no-underline bg-transparent border border-transparent rounded-xl p-1.5 cursor-pointer transition-all duration-200 hover:border-bone hover:-translate-y-[2px]"
                    >
                      <div className="aspect-square rounded-lg overflow-hidden bg-brand-pale-orange mb-2">
                        {item.image
                          ? <img loading="lazy" decoding="async" src={item.image} alt="" className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.05]" />
                          : <ProductCoverFallback name={item.name} size="sm" className="w-full h-full" />}
                      </div>
                      <span className="text-[12px] font-medium text-charcoal leading-tight line-clamp-2 group-hover:text-brand-orange transition-colors">{item.name}</span>
                      {item.price != null && (
                        <span className="text-[12px] font-bold text-carbon mt-[2px]">{formatItemPrice(convert(item.price, item.currency), displayCurrency)}</span>
                      )}
                    </Link>
                  ))}
                </div>
              </div>
            )}

            {/* Trust reassurance — only claims backed by a real feature
                (token downloads, platform checkout, buyer return requests). */}
            <div className="flex items-center justify-center gap-5 sm:gap-8 flex-wrap text-[12px] text-slate">
              <Link to="/faq" className="flex items-center gap-[6px] no-underline text-inherit hover:text-brand-orange transition-colors">
                <ShieldCheck size={14} className="text-success" /> {items.some(i => i.deliveryFormat === 'course') ? 'Instant access to digital items' : 'Instant Digital Downloads'}
              </Link>
              <Link to="/faq" className="flex items-center gap-[6px] no-underline text-inherit hover:text-brand-orange transition-colors">
                <Lock size={14} className="text-success" /> Secure Checkout
              </Link>
              <Link to="/faq" className="flex items-center gap-[6px] no-underline text-inherit hover:text-brand-orange transition-colors">
                <RotateCcw size={14} className="text-success" /> Returns on Physical Items
              </Link>
            </div>
          </div>
        )}

        {/* ── Cart + Summary ── */}
        {(loading || items.length > 0) && (
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-6 items-start">

            {/* ── Left: Cart card ── */}
            <div className="bg-white rounded-xl border border-bone overflow-hidden">

              {/* Card header */}
              <div className="px-6 pt-5 pb-4 border-b border-bone flex items-center justify-between">
                <div>
                  <h1 className="text-[20px] font-bold text-carbon leading-tight">Shopping Cart</h1>
                  <p className="text-[12px] text-slate mt-[2px]">
                    {loading ? 'Loading…' : `${itemsLabel(totalCount)} in your cart`}
                  </p>
                </div>
                {!loading && totalCount > 0 && (
                  <span className="text-[12px] font-semibold px-3 py-[5px] rounded-full bg-brand-pale-orange text-brand-orange">
                    {itemsLabel(totalCount)}
                  </span>
                )}
              </div>

              {/* Loading skeleton */}
              {loading && (
                <div className="divide-y divide-bone">
                  {[1, 2, 3].map(i => (
                    <div key={i} className="flex gap-4 items-center px-5 py-4">
                      <SkeletonBox width={72} height={72} rounded="10px" className="shrink-0" />
                      <div className="flex-1 flex flex-col gap-[10px]">
                        <SkeletonBox height={13} width="55%" />
                        <SkeletonBox height={11} width="25%" />
                        <SkeletonBox height={32} width={100} rounded="8px" />
                      </div>
                      <SkeletonBox width={55} height={20} />
                    </div>
                  ))}
                </div>
              )}

              {/* Items */}
              {!loading && items.map((item, idx) => {
                const key        = item.productVariantId;
                const imgs       = item.image ?? item.images;
                const nativePrice = item.unitPrice ?? item.price ?? 0;
                const nativeLineTotal = item.itemTotal ?? nativePrice * item.quantity;
                const price      = convert(nativePrice, item.currency);
                const lineTotal  = convert(nativeLineTotal, item.currency);
                const member     = memberLine(item);
                const isRemoving = removingId === key;
                const isUpdating = updatingId === key;
                const isLast     = idx === (items.length - 1);
                const startsStore = isMultiStore && item.storeId !== items[idx - 1]?.storeId;

                return (
                  <div key={key}>
                  {startsStore && (
                    <div className={clsx('px-5 pt-3 pb-2 bg-cream text-[12px] font-semibold text-charcoal flex items-center gap-2', idx > 0 && 'border-t border-bone')}>
                      <Package size={13} className="text-slate" /> {item.storeName ?? 'Store'}
                    </div>
                  )}
                  <div
                    className={clsx(
                      'flex flex-wrap gap-4 items-start px-5 py-4 transition-opacity duration-200',
                      !isLast && 'border-b border-bone',
                      isRemoving && 'opacity-50',
                    )}
                  >
                    <CartItemImage images={imgs} name={item.name} fit={item.imageFit} />

                    <div className="flex-1 min-w-0">
                      {/* Multi-store carts already name the store in the group header above. */}
                      {item.storeName && !isMultiStore && (
                        <p className="m-0 mb-[2px] text-[12px] text-slate">
                          Sold by <span translate="no" className="font-medium text-charcoal">{item.storeName}</span>
                        </p>
                      )}
                      <div className="flex items-start gap-2 mb-[3px] flex-wrap">
                        <p className="font-semibold text-[14px] text-carbon leading-[1.35]">
                          {item.name}
                        </p>
                        {item.type === 'physical' && (
                          <span className="shrink-0 px-2 py-[2px] rounded-full text-[12px] font-semibold bg-[#fff4dc] text-[#b36200]">
                            Physical
                          </span>
                        )}
                        {item.type === 'digital' && (item.deliveryFormat === 'course' ? (
                          <DeliveryFormatBadge format={item.deliveryFormat} className="shrink-0" />
                        ) : (
                          <span className="shrink-0 flex items-center gap-[3px] px-2 py-[2px] rounded-full text-[12px] font-semibold bg-[#eef0ff] text-[#3851d1]">
                            <Download size={9} /> Digital
                          </span>
                        ))}
                      </div>
                      {item.type === 'digital' && <AlreadyInLibraryNote productId={item.productId} />}
                      {item.holidayBlocked && (
                        <p role="alert" className="mb-2 inline-flex items-center gap-1.5 rounded-md bg-[#fff7e6] border border-[#f3d9a4] px-2 py-1 text-[12px] font-semibold text-[#7a4b00]">
                          <CalendarOff size={12} aria-hidden /> <AwayTextFromServer text={item.holidayText} />
                          <span className="font-normal">Remove it to check out the rest.</span>
                        </p>
                      )}
                      <p className="text-[12px] text-slate mb-3 flex items-center gap-1.5 flex-wrap">
                        {member ? (
                          <>
                            <span className="text-[#8a6100] font-semibold">{formatPrice(member.unit, displayCurrency)} each</span>
                            <s>{formatPrice((member.list ?? price), displayCurrency)}</s>
                            <PremiumChip percent={item.premiumDiscountPercent} seller={item.premiumSellerPercent} platform={item.premiumPlatformPercent} />
                          </>
                        ) : (
                          <>
                            {price === 0 ? 'Free' : <>{formatPrice(price, displayCurrency)} each</>}
                            {item.listPrice != null && convert(item.listPrice, item.currency) > price + 0.005 && <s className="text-[#8a8780]">{formatPrice(convert(item.listPrice, item.currency), displayCurrency)}</s>}
                            {item.listPrice != null && (() => { const pct = percentOff(price, convert(item.listPrice, item.currency)); return pct ? <span className="rounded bg-[#fdecec] px-1.5 py-[1px] text-[12px] font-bold text-error"><bdi>-{pct}%</bdi></span> : null; })()}
                            {showTeaser && !item.onCampaign && <PremiumTeaser percent={item.premiumPercent} seller={item.premiumSellerPercent} platform={item.premiumPlatformPercent} link />}
                          </>
                        )}
                      </p>

                      {/* Qty controls — 40x40px min hit area for touch */}
                      <div className="flex items-center gap-[6px] flex-wrap">
                        {item.type !== 'digital' && <button
                          onClick={() => handleUpdateQty(item.productId, key, 'decrease')}
                          disabled={item.quantity <= 1 || isUpdating}
                          aria-label={`Decrease quantity of ${item.name}`}
                          className={clsx(
                            'w-10 h-10 rounded-[7px] border border-bone bg-cream flex items-center justify-center text-charcoal transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange',
                            item.quantity <= 1 || isUpdating
                              ? 'cursor-not-allowed opacity-40'
                              : 'cursor-pointer hover:bg-bone',
                          )}
                        >
                          <Minus size={14} />
                        </button>}

                        <span className="min-w-[36px] text-center text-[14px] font-bold text-carbon">
                          {isUpdating
                            ? <Loader2 size={13} className="animate-spin mx-auto block" />
                            : item.type === 'digital' ? 'Qty 1' : item.quantity}
                        </span>

                        {item.type !== 'digital' && <button
                          onClick={() => handleUpdateQty(item.productId, key, 'increase')}
                          disabled={isUpdating}
                          aria-label={`Increase quantity of ${item.name}`}
                          className={clsx(
                            'w-10 h-10 rounded-[7px] border border-bone bg-cream flex items-center justify-center text-charcoal transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange',
                            isUpdating ? 'cursor-not-allowed' : 'cursor-pointer hover:bg-bone',
                          )}
                        >
                          <Plus size={14} />
                        </button>}

                        <Button
                          variant="outline" size="xs"
                          className="ms-2! py-[11px]! min-h-10"
                          onClick={() => handleSaveForLater(item)}
                          loading={savingId === key}
                          disabled={isRemoving || savingId === key}
                          icon={savingId !== key && <Bookmark size={11} />}
                        >
                          Save for later
                        </Button>
                        <Button
                          variant="danger" size="xs"
                          className="py-[11px]! min-h-10"
                          onClick={() => handleRemove(item.productId, key)}
                          loading={isRemoving}
                          disabled={loading}
                          icon={!isRemoving && <Trash2 size={11} />}
                        >
                          Remove
                        </Button>
                      </div>
                    </div>

                    {/* Line total */}
                    <p className="font-bold text-[15px] text-carbon shrink-0 text-end">
                      {member ? (
                        <>
                          <span className="block text-[12px] font-normal text-slate line-through">{formatPrice(lineTotal, displayCurrency)}</span>
                          <span className="text-[#8a6100]">{formatPrice(member.total, displayCurrency)}</span>
                        </>
                      ) : <>{formatItemPrice(lineTotal, displayCurrency)}</>}
                    </p>
                  </div>
                  </div>
                );
              })}

              {/* Footer: clear cart */}
              {!loading && items.length > 0 && (
                <div className="px-5 py-3 border-t border-bone flex justify-end">
                  <Button
                    variant="outline" size="xs"
                    onClick={handleClear}
                    loading={clearing}
                    icon={!clearing && <Trash2 size={12} />}
                  >
                    Clear Cart
                  </Button>
                </div>
              )}
            </div>

            {/* ── Right: Order Summary ── */}
            <div className="bg-white rounded-xl border border-bone p-6 lg:sticky top-20 flex flex-col gap-5">
              <p className="text-[15px] font-bold text-carbon">Order Summary</p>

              {/* Item list */}
              {!loading && (
                <div className="flex flex-col gap-2">
                  {items.map(item => {
                    const nativePrice = item.unitPrice ?? item.price ?? 0;
                    const nativeTtl   = item.itemTotal ?? nativePrice * item.quantity;
                    const ttl = memberLine(item)?.total ?? convert(nativeTtl, item.currency);
                    return (
                      <div key={item.productVariantId} className="flex justify-between text-[12px] gap-2">
                        <span className="text-carbon truncate">
                          {item.name}
                          <span className="text-slate ms-1">×{item.quantity}</span>
                        </span>
                        <span className="font-medium text-carbon shrink-0">{formatPrice(ttl, displayCurrency)}</span>
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="h-px bg-bone" />

              <div className="flex flex-col gap-2">
                <div className="flex justify-between text-[13px]">
                  <span className="text-slate">{loading ? 'Subtotal' : `Subtotal (${itemsLabel(totalCount)})`}</span>
                  {loading ? <SkeletonBox width={70} height={14} /> : <span className="font-semibold text-carbon">{formatPrice(displayTotal, displayCurrency)}</span>}
                </div>
                {campaignAmount !== 0 && (
                  <div className="flex justify-between text-[13px]">
                    <span className={campaignAmount > 0 ? 'text-success font-medium' : 'text-slate font-medium'}>{campaign?.name ?? 'Sale'}</span>
                    <span className={campaignAmount > 0 ? 'text-success font-semibold' : 'text-carbon font-semibold'}>{campaignAmount > 0 ? '-' : '+'}{formatPrice(Math.abs(campaignAmount), displayCurrency)}</span>
                  </div>
                )}
                {premiumSavings > 0 && (
                  <div className="flex justify-between text-[13px]">
                    <span className="text-[#8a6100] font-medium">Premium savings</span>
                    <span className="text-[#8a6100] font-semibold">-{formatPrice(premiumSavings, displayCurrency)}</span>
                  </div>
                )}
                <div className="flex justify-between text-[13px]">
                  <span className="text-slate">{hasPhysical ? 'Shipping' : 'Delivery'}</span>
                  {loading ? <SkeletonBox width={90} height={12} /> : !typeKnown ? <span className="text-slate text-[12px]">—</span> : (
                    <span className="text-charcoal font-medium text-[12px]">
                      {hasPhysical ? shippingFeeLabel(soloFee ? (soloFee.fee as number) : null, soloFee?.currency) : 'Instant'}
                    </span>
                  )}
                </div>
              </div>

              <div className="h-px bg-bone" />

              <div className="flex justify-between text-[16px] font-bold">
                <span className="text-carbon">Total</span>
                {loading ? <SkeletonBox width={80} height={18} /> : <span className="text-carbon">{formatPrice(payableTotal, displayCurrency)}</span>}
              </div>

              {!loading && totalSavings > 0.005 && (
                <p className="text-[13px] font-semibold text-success -mt-2 m-0">You save {formatPrice(totalSavings, displayCurrency)}</p>
              )}

              {/* Free delivery offer (buyer's address in an offer city): how much more to add, or that it applies. */}
              {!loading && hasPhysical && (
                <FreeDeliveryBadge compact subtotalPKR={displayCurrency === 'PKR' ? payableTotal : null} />
              )}

              {/* Coupons are applied per checkout (the existing checkout coupon box); nothing is priced here. */}
              {!loading && payableTotal > 0 && (
                <p className="text-[12px] text-slate -mt-2 m-0">Have a coupon? Apply it at checkout</p>
              )}

              {/* ── Checkout ── One order for the whole cart, mixed physical +
                  digital included — matches Amazon/Alibaba/Shopify/Daraz, and
                  avoids the old two-button flow's double-checkout/billing bug. */}
              <div className="flex flex-col gap-2">
                {typeKnown && hasPhysical && hasDigital && (
                  <p className="text-[12px] text-slate text-center -mt-1 mb-1">
                    {physicalCount} physical {physicalCount === 1 ? 'item' : 'items'} shipped to you · {digitalCount} digital {digitalCount === 1 ? 'item' : 'items'} available instantly in My Library
                  </p>
                )}
                {loading ? (
                  <SkeletonBox height={44} rounded="12px" />
                ) : (
                  <>
                    {isMultiStore && (
                      <p className="text-[12px] text-slate text-center -mt-1 mb-1">
                        Items from {storeCarts.length} stores — one payment, a separate order from each store
                      </p>
                    )}
                    {hasAwayItem && (
                      <p role="alert" className="text-[12px] text-[#7a4b00] bg-[#fff7e6] border border-[#f3d9a4] rounded-lg px-3 py-2 text-center">
                        Some items are from a store that is away. Remove them to continue.
                      </p>
                    )}
                    {showDigitalNotice && (
                      <div role="status" className="flex flex-col gap-2 rounded-lg border border-[#c7ceff] bg-[#eef0ff] px-3 py-3 text-[12px] text-[#3851d1]">
                        <p className="m-0 leading-[1.5]">Digital items need online payment, which is not available yet. You can check out your physical items now.</p>
                        {physicalCount > 0 && (
                          <Button variant="primary" size="sm" fullWidth disabled={hasAwayItem} onClick={goPhysicalOnly}>
                            Checkout physical items
                          </Button>
                        )}
                        <Button variant="outline" size="sm" fullWidth loading={!!savingId} disabled={!!savingId} onClick={saveDigitalForLater}>
                          Save digital items for later
                        </Button>
                      </div>
                    )}
                    <Button
                      variant="primary" fullWidth
                      className="justify-between! px-5! py-[11px]! rounded-xl!"
                      disabled={hasAwayItem}
                      onClick={() => navigate('/checkout')}
                    >
                      <span className="flex items-center gap-2">
                        <Package size={15} />
                        Proceed to Checkout
                      </span>
                      <span className="flex items-center gap-1 opacity-80 text-[12px]">
                        {itemsLabel(totalCount)}
                        <ChevronRight size={13} />
                      </span>
                    </Button>
                    {guestCodOk && (
                      <Button variant="outline" fullWidth className="justify-center" disabled={hasAwayItem} onClick={goGuestCod}>
                        <Truck size={14} />
                        {hasDigital ? 'Physical items: Cash on Delivery, no account' : 'Cash on Delivery · no account needed'}
                      </Button>
                    )}
                  </>
                )}
              </div>

              <Button
                variant="ghost" size="sm" fullWidth className="justify-center"
                onClick={() => navigate('/')}
              >
                Continue Shopping
              </Button>
            </div>

          </div>
        )}

        <SavedForLater cartHasItems={items.length > 0} cartLoading={loading} />

        {/* ── You might also like — a real discovery rail, not shown until the
            cart itself has loaded so it never pops in above the cart card. ── */}
        {!loading && items.length > 0 && discoveryItems.length > 0 && (
          <div className="mt-8">
            <p className="text-[15px] font-bold text-carbon mb-4">You might also like</p>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
              {discoveryItems.map(p => {
                const dv = (p.variants ?? []).find(v => v.isDefault) ?? p.variants?.[0];
                const vId = dv?._id ?? '';
                return (
                  <ProductCard
                    key={p._id}
                    layout="grid"
                    product={p}
                    onClick={handleCardClick}
                    isAdding={adding === vId}
                    addToCartFailed={addToCartFailedId === vId}
                    onAddToCart={handleAddToCart}
                    isWishlisted={isWishlisted(p._id, vId)}
                    isWishlisting={wishlisting === vId}
                    onToggleWishlist={handleToggleWishlist}
                  />
                );
              })}
            </div>
          </div>
        )}
      </main>

      {/* Mobile sticky checkout bar — mirrors ProductDetail's sticky Add to
          Cart bar, sits just above the bottom nav (CartPage is login-gated,
          so BottomNav is always the plain logged-in height here). */}
      {!isEmpty && items.length > 0 && (
        <div className="fixed bottom-[64px] inset-x-0 z-40 lg:hidden bg-white border-t border-bone px-4 py-3 flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[12px] text-slate leading-none mb-[3px]">Total</p>
            <p className="text-[17px] font-extrabold text-carbon leading-none truncate">{formatPrice(payableTotal, displayCurrency)}</p>
          </div>
          <Button
            variant="primary" size="md" className="justify-center flex-1 max-w-[220px]"
            disabled={hasAwayItem}
            onClick={() => (guestCodOk && !hasDigital ? goGuestCod() : navigate('/checkout'))}
          >
            Checkout <ChevronRight size={14} />
          </Button>
        </div>
      )}

      <Footer showNewsletter={false} />
    </div>
  );
}

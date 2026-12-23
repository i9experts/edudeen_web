import { useState, useEffect } from 'react';
import { SITE_URL } from '@/utils/seo';
import { usePageMeta } from '@/hooks/usePageMeta';
import { clsx } from 'clsx';
import { BannerCarousel } from '@/components/comman/marketplace/BannerCarousel';
import { useStoreBanners } from '@/hooks/useStoreBanners';
import { useAuthGate } from '@/contexts/AuthGateContext';
import { Loader2, MessageCircle } from 'lucide-react';
import { apiFollowStore, apiGetFollowStatus } from '@/api/services/store';
import { apiStartConversation } from '@/api/services/messaging';
import { apiGetPublicStoreProducts } from '@/api/services/store';
import { TokenStorage } from '@/api/services/auth';
import { useStorefront, useStorefrontPaths } from '@/features/storefront/StorefrontContext';
import { useTrackView } from '@/utils/visitTracking';
import { getMainAppUrl } from '@/utils/storefrontUrl';
import { StorefrontHighlights } from '@/features/storefront/sections/StorefrontHighlights';
import { StoreBundlesStrip } from '@/features/storefront/sections/StoreBundlesStrip';
import { EducatorCard, hasEducatorProfile } from '@/components/comman/marketplace/EducatorCard';
import { ProductCatalogSection } from '@/features/storefront/sections/ProductCatalogSection';
import { StoreTrustStrip } from '@/features/storefront/sections/StoreTrustStrip';
import { StoreIdentityBanner } from '@/features/storefront/sections/StoreIdentityBanner';
import { StoreAboutTab } from '@/features/storefront/sections/StoreAboutTab';
import { StorePoliciesFaq } from '@/features/storefront/sections/StorePoliciesFaq';
import { StoreReviewsTab } from '@/features/storefront/sections/StoreReviewsTab';
import { Link, useSearchParams } from 'react-router-dom';
 import { useMyStores } from '@/hooks/store/useMyStores';

const STORE_TABS = [
  { id: 'products', label: 'Products' },
  { id: 'about', label: 'About' },
  { id: 'reviews', label: 'Reviews' },
] as const;
type StoreTab = (typeof STORE_TABS)[number]['id'];

// ── Store page ─────────────────────────────────────────────────────────────────
// A store's page inside Edudeen: identity banner (logo, name, description,
// follow/message, membership), then every product the store sells.
export function SellerStorefront() {
  const { store, cfg, theme } = useStorefront();
  const { toMain, basePath } = useStorefrontPaths();
  useTrackView('store', store.storeId);
  // Slide link from the API (`/product/<slug>`, `/collections/<id>`, or a legacy https link) -> a real href for this host.
  const slideHref = (p?: string | null): string | null => {
    if (!p) return null;
    if (/^https:\/\//i.test(p)) return p;
    if (p.startsWith('/product/')) return basePath ? p : getMainAppUrl(p); // products live on the main app, not a store subdomain
    if (p.startsWith('/collections/')) return `${basePath}${p}`;
    return null;
  };
  // ?tab=about|reviews; anything else (or no value) = Products. The Products tab keeps the catalogue's own filters.
  const [searchParams] = useSearchParams();
  const rawTab = searchParams.get('tab');
  const tab: StoreTab = rawTab === 'about' || rawTab === 'reviews' ? rawTab : 'products';
  const productsSearch = (() => { const p = new URLSearchParams(searchParams); p.delete('tab'); const s = p.toString(); return s ? `?${s}` : ''; })();
  const identityBanner = theme?.identityBanner;
  // The owner viewing their own public page never sees Follow / Message (same ownership test as OwnerBar).
  const { stores: myStores } = useMyStores();
  const isOwner = TokenStorage.getUser<{ role?: string }>()?.role === 'seller'
    && myStores.some(s => String((s as { _id?: string; storeId?: string })._id ?? (s as { storeId?: string }).storeId) === String(store.storeId));
  const showFollow     = !isOwner && identityBanner?.showFollowButton     !== false;
  const showMessage    = !isOwner && identityBanner?.showMessageButton    !== false;
  const isLoggedIn = TokenStorage.isLoggedIn();
  const { requireAuth } = useAuthGate();

  const [total, setTotal] = useState(0);
  const [following, setFollowing] = useState(false);
  const [followLoading, setFollowLoading] = useState(false);
  const [followStatusLoaded, setFollowStatusLoaded] = useState(false);
  const [followError, setFollowError] = useState('');
  const [msgLoading, setMsgLoading] = useState(false);
  const [msgError, setMsgError] = useState('');
  const { banners: storeBanners } = useStoreBanners(store.storeId);

  usePageMeta({
    title: store.name,
    description: ((store as { description?: string | null }).description ?? '').replace(/\s+/g, ' ').trim().slice(0, 155) || `Shop ${store.name} on Edudeen: educational worksheets, books, digital downloads and courses.`,
    image: store.logo ?? null,
    canonical: store.slug ? `/shop/${store.slug}` : undefined,
    // No live product yet: keep the page out of search engines (the API also leaves the store out of search + sitemap).
    noindex: (store as { hasActiveProducts?: boolean }).hasActiveProducts === false,
    jsonLd: { '@context': 'https://schema.org', '@type': 'Store', name: store.name, url: `${SITE_URL}/shop/${store.slug}`, ...(store.logo ? { logo: store.logo } : {}) },
  });

  // Total product count for the identity banner — cheap first-page fetch, the
  // real catalog listing/pagination lives inside `ProductCatalogSection`.
  useEffect(() => {
    apiGetPublicStoreProducts(store.storeId, { page: 1, limit: 1 }).then(res => setTotal(res.data?.pagination?.total ?? 0)).catch(() => {});
  }, [store.storeId]);

  useEffect(() => {
    // Only buyer accounts can follow; a seller/admin viewing a store would just get a 403.
    if (!isLoggedIn || TokenStorage.getUser<{ role?: string }>()?.role !== 'user') { setFollowStatusLoaded(true); return; }
    apiGetFollowStatus(store.storeId).then(res => setFollowing(res.data.following)).catch(() => {}).finally(() => setFollowStatusLoaded(true));
  }, [store.storeId, isLoggedIn]);

  const handleFollow = async () => {
    requireAuth(async () => {
      setFollowLoading(true);
      setFollowError('');
      try {
        const res = await apiFollowStore(store.storeId);
        setFollowing(res.data.following);
      } catch (err) {
        setFollowError(err instanceof Error ? err.message : 'Could not follow this store. Please try again.');
      } finally {
        setFollowLoading(false);
      }
    }, 'Sign in to follow this store.');
  };

  const handleMessage = async () => {
    requireAuth(async () => {
      setMsgLoading(true);
      setMsgError('');
      try {
        const conv = await apiStartConversation({ storeId: store.storeId });
        toMain(`/account/messages?conversation=${conv._id}`);
      } catch (err) {
        setMsgError(err instanceof Error ? err.message : 'Could not start a conversation.');
      } finally {
        setMsgLoading(false);
      }
    }, 'Sign in to message this seller.');
  };

  // Layouts other than the classic overlay put the info on a white area, so the header buttons need a visible border.
  const lightHeader = cfg.storeLayout !== 'classic';
  const pillTabs = cfg.storeLayout === 'centered' || cfg.storeLayout === 'card';

  return (
    <div>
      {TokenStorage.getUser<{ role?: string }>()?.role === 'seller' && <OwnerBar storeId={store.storeId} />}
      {/* Identity banner: the SAME component the seller's Customize-store preview renders (StoreIdentityBanner). */}
      <StoreIdentityBanner
        store={store}
        flags={identityBanner}
        total={total}
        primaryColor={cfg.uiColor}
        coverGradient={cfg.coverGradient}
        layout={cfg.storeLayout}
        background={storeBanners.length > 0
          ? <BannerCarousel entityType="store_banner" intervalMs={6000} banners={storeBanners.map(b => ({ _id: b._id, order: b.order, imageUrl: b.imageUrl, linkUrl: slideHref(b.linkPath), mobileImageUrl: b.mobileImageUrl }))} />
          : undefined}
        actions={(
          <>
              {showFollow && (
                <>
                  <button onClick={handleFollow} disabled={followLoading || !followStatusLoaded}
                    style={{ borderRadius: cfg.buttonRadiusPx, ...(following ? { background: '#fff', color: cfg.uiColor, borderColor: lightHeader ? cfg.uiColor : '#fff' } : { background: cfg.primaryColor, color: cfg.onPrimary, borderColor: lightHeader ? cfg.primaryColor : '#fff' }) }}
                    className="px-[14px] py-[7px] text-[13px] font-medium cursor-pointer transition-opacity whitespace-nowrap border-2 hover:opacity-90">
                    {(followLoading || !followStatusLoaded) ? <Loader2 size={13} className="animate-spin inline" /> : following ? 'Following ✓' : 'Follow Store'}
                  </button>
                  {followError && <p className="text-[12px] text-white bg-black/30 rounded-md px-2 py-1 max-w-[220px] text-center sm:text-end">{followError}</p>}
                </>
              )}

              {showMessage && (
                <>
                  <button onClick={handleMessage} disabled={msgLoading}
                    style={{ borderRadius: cfg.buttonRadiusPx, color: cfg.uiColor, ...(lightHeader ? { borderColor: cfg.uiColor } : null) }}
                    className="flex items-center gap-[6px] px-[14px] py-[7px] text-[13px] font-semibold cursor-pointer transition-colors bg-white border border-white hover:bg-[rgba(255,255,255,0.9)] whitespace-nowrap">
                    {msgLoading ? <Loader2 size={13} className="animate-spin" /> : <MessageCircle size={13} />} Message
                  </button>
                  {msgError && <p className="text-[12px] text-white bg-black/30 rounded-md px-2 py-1 max-w-[220px] text-center sm:text-end">{msgError}</p>}
                </>
              )}
          </>
        )}
      />

      <StoreTrustStrip store={store} />

      <nav aria-label="Store sections" className="border-b border-bone bg-white">
        <div role="tablist" className={clsx('px-4 sm:px-6 lg:px-10 max-w-[1480px] mx-auto w-full flex gap-1 overflow-x-auto', cfg.storeLayout === 'centered' && 'justify-center', pillTabs && 'py-2')}>
          {STORE_TABS.map(t => (
            <Link
              key={t.id}
              role="tab"
              aria-selected={tab === t.id}
              to={t.id === 'products' ? { search: productsSearch } : { search: `?tab=${t.id}` }}
              replace={false}
              className={pillTabs
                ? clsx('px-4 py-2 min-h-[40px] inline-flex items-center rounded-full text-[14px] font-semibold whitespace-nowrap', tab === t.id ? 'bg-brand-royal text-white' : 'text-slate hover:text-carbon hover:bg-cream')
                : clsx('px-4 py-3 text-[14px] font-semibold whitespace-nowrap border-b-2 -mb-px',
                  tab === t.id ? 'border-brand-royal text-brand-royal' : 'border-transparent text-slate hover:text-carbon')}
            >
              {t.label}
            </Link>
          ))}
        </div>
      </nav>

      {tab === 'about' && (
        <StoreAboutTab store={{
          name: store.name,
          aboutBio: store.aboutBio,
          educatorProfile: store.educatorProfile,
          returnPolicy: store.returnPolicy,
          verifiedEducator: (store.badges ?? []).includes('verified_educator'),
        }} />
      )}

      {tab === 'reviews' && <StoreReviewsTab storeId={store.storeId} />}

      {tab === 'products' && (
        <>
          {/* ── Every product this store sells — the store page is a normal
             Edudeen page now, not a seller-designed site, so it's always the
             full catalogue (no custom builder sections). ── */}
          {hasEducatorProfile(store.educatorProfile) && (
            <div className="px-4 sm:px-6 lg:px-10 pt-6 max-w-[1480px] mx-auto w-full">
              <EducatorCard profile={store.educatorProfile} verified={(store.badges ?? []).includes('verified_educator')} name={store.name} />
            </div>
          )}

          {/* Published highlight rows (Featured / New arrivals / Best sellers) — each hidden below 2 products. */}
          <StorefrontHighlights />
          <StoreBundlesStrip />
          <ProductCatalogSection settings={{ heading: `All products from ${store.name}`, showFilters: true, defaultSort: 'newest' }} />
          <StorePoliciesFaq data={{ returnPolicy: store.returnPolicy, shippingNote: store.shippingNote, faqs: store.faqs }} />
        </>
      )}

    </div>
  );
}

/** Shown only to the store's own seller: quick way back to the workspace (the shopper view is otherwise a dead end). */
function OwnerBar({ storeId }: { storeId: string }) {
  const { stores } = useMyStores();
  if (!stores.some(s => String((s as { _id?: string; storeId?: string })._id ?? (s as { storeId?: string }).storeId) === String(storeId))) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 bg-carbon text-white px-4 py-2 text-[13px]" role="region" aria-label="Store owner">
      <span>You are viewing your public store.</span>
      <span className="flex flex-wrap items-center gap-2">
        <Link to={`/store/${storeId}/storebuilder`} className="inline-flex items-center min-h-[44px] px-3 rounded-lg bg-white text-carbon font-semibold no-underline">Edit store</Link>
        <Link to={`/store/${storeId}/dashboard`} className="inline-flex items-center min-h-[44px] px-3 rounded-lg border border-white/40 text-white font-semibold no-underline">Back to dashboard</Link>
      </span>
    </div>
  );
}

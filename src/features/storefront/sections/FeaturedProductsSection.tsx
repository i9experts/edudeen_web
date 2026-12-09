import { useEffect, useState } from 'react';
import { ProductImage } from '@/components/comman/marketplace/ProductCard';
import { RatingLine } from '@/components/comman/marketplace/ResourceCard';
import { classRangeLabel } from '@/constants/classLevels';
import { storeCardPrice } from '../storeCardPrice';
import { useStorefrontProductSection } from '@/hooks/useStorefrontProductSections';
import { apiGetPublicStoreProducts, type PublicStoreProduct } from '@/api/services/store';
import { useCurrencyPreference } from '@/contexts/CurrencyPreferenceContext';
import { formatPrice } from '@/utils/formatPrice';
import { useStorefront, useStorefrontPaths } from '../StorefrontContext';
import { ProductCardShell, ProductCardImage } from '../ProductCard';
import { ProductCoverFallback } from '@/components/comman/marketplace/ProductCoverFallback';
import { sendHighlightClick, type HighlightRow } from '@/utils/visitTracking';
import { productImageFitClass } from '@/constants/imageFit';

export interface FeaturedProductsSectionSettings {
  heading?:      string;
  source:        'manual' | 'category' | 'collection' | 'bestsellers' | 'newArrivals' | 'trending' | 'pinned' | 'onSale';
  categoryId?:   string;
  collectionId?: string;
  productIds?:   string[];
  limit?:        number;
}

const HOOK_SOURCE: Record<string, 'pinned' | 'bestSellers' | 'newArrivals' | 'trending'> = {
  pinned: 'pinned', bestsellers: 'bestSellers', newArrivals: 'newArrivals', trending: 'trending',
};

function useCuratedProducts(storeId: string | undefined, settings: FeaturedProductsSectionSettings) {
  const [manualOrCategory, setManualOrCategory] = useState<PublicStoreProduct[]>([]);
  const [loading, setLoading] = useState(false);
  const hookSource = HOOK_SOURCE[settings.source];
  const { products: hookProducts } = useStorefrontProductSection(hookSource ? storeId : undefined, hookSource ?? 'pinned');

  useEffect(() => {
    if (hookSource || !storeId) return;
    setLoading(true);
    if (settings.source === 'category' && settings.categoryId) {
      apiGetPublicStoreProducts(storeId, { categoryId: settings.categoryId, limit: settings.limit ?? 8 })
        .then(res => setManualOrCategory(res.data?.products ?? []))
        .finally(() => setLoading(false));
    } else if (settings.source === 'collection' && settings.collectionId) {
      apiGetPublicStoreProducts(storeId, { collectionId: settings.collectionId, limit: settings.limit ?? 8 })
        .then(res => setManualOrCategory(res.data?.products ?? []))
        .finally(() => setLoading(false));
    } else if (settings.source === 'onSale') {
      apiGetPublicStoreProducts(storeId, { onSale: true, limit: settings.limit ?? 8 })
        .then(res => setManualOrCategory(res.data?.products ?? []))
        .finally(() => setLoading(false));
    } else if (settings.source === 'manual' && settings.productIds?.length) {
      // No dedicated "fetch by ids" endpoint exists yet — fetch a wider page of
      // the store's own catalog and filter/reorder client-side by the seller's
      // chosen ids, rather than pretending a not-yet-built endpoint exists.
      apiGetPublicStoreProducts(storeId, { limit: 50 })
        .then(res => {
          const byId = new Map((res.data?.products ?? []).map(p => [p._id, p]));
          setManualOrCategory(settings.productIds!.map(id => byId.get(id)).filter(Boolean) as PublicStoreProduct[]);
        })
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, [storeId, hookSource, settings.source, settings.categoryId, settings.collectionId, JSON.stringify(settings.productIds), settings.limit]);

  if (hookSource) return { products: hookProducts.slice(0, settings.limit ?? 8), loading: false };
  return { products: manualOrCategory.slice(0, settings.limit ?? 8), loading };
}

// A horizontal strip of curated products — pinned/best-sellers/trending/new
// arrivals (reusing the same endpoints the old fixed storefront always
// showed), a specific category, or a hand-picked list. Distinct from
// `ProductCatalogSection`, which is the full paginated browse grid.
export function FeaturedProductsSection({ settings }: { settings: FeaturedProductsSectionSettings }) {
  const { store } = useStorefront();
  const { products, loading } = useCuratedProducts(store.storeId, settings);
  if (!loading && products.length === 0) return null;
  return <ProductStrip heading={settings.heading} products={products} />;
}

/** The horizontal product row itself (scrolls sideways on phones). Shared by the store page highlight rows and the seller's preview of them. */
export function ProductStrip({ heading, products, row }: { heading?: string; products: PublicStoreProduct[]; row?: HighlightRow }) {
  const { store, cfg } = useStorefront();
  const { toMain } = useStorefrontPaths();
  const { currency: displayCurrency, convert } = useCurrencyPreference();

  return (
    <div className="px-4 sm:px-6 lg:px-10" style={{ paddingTop: 24 * cfg.sectionSpacingScale, paddingBottom: 24 * cfg.sectionSpacingScale }}>
      {heading && <h2 className="font-bold mb-4" style={{ color: cfg.textColor, fontSize: Math.round(20 * cfg.typeScaleFactor) }}>{heading}</h2>}
      <div className="flex items-stretch overflow-x-auto scrollbar-none pb-1" style={{ gap: cfg.productGridDensity === 'relaxed' ? 16 : 12 }}>
        {products.map(p => {
          const pType = p.productType ?? p.type ?? 'physical';
          const isDigital = pType !== 'physical';
          const pr = storeCardPrice(p, store.baseCurrency);
          if (!pr.valid) return null;
          const classLabel = classRangeLabel(p.classFrom, p.classTo);
          return (
            <ProductCardShell key={p._id} onClick={() => { if (row) sendHighlightClick(p._id, row); toMain(`/product/${p.slug}`); }} className="shrink-0 w-[160px] text-start flex flex-col">
              <div className="relative p-2">
                <ProductCardImage>
                  {p.images?.[0]
                    ? <ProductImage images={p.images} name={p.name} className={`w-full h-full bg-white ${productImageFitClass(p.imageFit)}`} />
                    : <ProductCoverFallback name={p.name} size="sm" className="w-full h-full" />}
                </ProductCardImage>
                <span className={`absolute top-3 start-3 px-[6px] py-[1px] rounded-[4px] text-[12px] font-semibold border ${isDigital ? 'bg-accent-violet-bg text-accent-violet border-accent-violet/25' : 'bg-[#edf5e7] text-[#3b6720] border-[#c7e0b5]'}`}>
                  {isDigital ? 'Digital' : 'Physical'}
                </span>
              </div>
              <div className="px-[10px] pb-[10px] flex-1 flex flex-col min-w-0">
                <p className="text-[12px] font-semibold text-carbon mb-[3px] line-clamp-2 min-h-[2.6em] leading-[1.3] break-words">{p.name}</p>
                {classLabel && <p className="text-[12px] text-slate truncate">{classLabel}</p>}
                <RatingLine rating={p.averageRating} count={p.totalRatings} />
                {(pr.price > 0 || p.variants?.length || p.defaultVariantPrice != null) && (
                  <p className="mt-auto pt-[6px] flex items-baseline flex-wrap gap-x-[6px]">
                    <span className={`text-[14px] font-bold ${pr.was ? 'text-error' : 'text-carbon'}`}>
                      {pr.price > 0 ? formatPrice(convert(pr.price, pr.currency), displayCurrency) : 'Free'}
                    </span>
                    {pr.was != null && pr.price > 0 && (
                      <s className="text-[12px] text-slate" aria-label={`Was ${formatPrice(convert(pr.was, pr.currency), displayCurrency)}`}>{formatPrice(convert(pr.was, pr.currency), displayCurrency)}</s>
                    )}
                    {pr.pct > 0 && <span className="text-[12px] font-bold text-error"><bdi>-{pr.pct}%</bdi></span>}
                  </p>
                )}
              </div>
            </ProductCardShell>
          );
        })}
      </div>
    </div>
  );
}

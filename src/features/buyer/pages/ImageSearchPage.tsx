import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, ImageOff, RefreshCw } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { BuyerNavbar, Footer, EmptyState } from '@/components/comman/ui';
import { ResourceCard, ResourceCardSkeleton } from '@/components/comman/marketplace/ResourceCard';
import { apiSearchByImage, type ImageSearchResponse } from '@/api/services/search';
import type { MarketplaceProduct } from '@/api/services/marketplace';
import { IMAGE_SEARCH_PHOTO_EVENT, takePendingPhoto } from '@/utils/imageSearchPhoto';
import { useWishlistContext } from '@/contexts/WishlistContext';
import { useT } from '@/contexts/languageCtx';

const ImageSearchDialog = lazy(() => import('@/components/ai/ImageSearchDialog').then((m) => ({ default: m.ImageSearchDialog })));

/** `/image-search` - products that look like the buyer's photo, best match first. The photo lives in memory only. */
export function ImageSearchPage() {
  usePageTitle('Search by photo');
  const t = useT();
  const navigate = useNavigate();
  const { isWishlisted, toggleWishlist } = useWishlistContext();
  const [dialogOpen, setDialogOpen] = useState(false);
  const photoRef = useRef<Blob | null>(null);
  const [preview, setPreview] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<ImageSearchResponse | null>(null);

  const run = useCallback(async (photo: Blob) => {
    photoRef.current = photo;
    setPreview((old) => { if (old) URL.revokeObjectURL(old); return URL.createObjectURL(photo); });
    setLoading(true); setError(''); setResult(null);
    try {
      setResult(await apiSearchByImage(photo));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('Search by photo failed. Please try again.'));
    } finally {
      setLoading(false);
    }
  }, [t]);

  // Photo handed over by the navbar camera button (React StrictMode runs effects twice: take() only returns it once).
  // The same button fires an event when this page is already open (it does not remount then).
  useEffect(() => {
    const take = () => { const photo = takePendingPhoto(); if (photo) void run(photo); };
    take();
    window.addEventListener(IMAGE_SEARCH_PHOTO_EVENT, take);
    return () => window.removeEventListener(IMAGE_SEARCH_PHOTO_EVENT, take);
  }, [run]);
  useEffect(() => () => { setPreview((old) => { if (old) URL.revokeObjectURL(old); return ''; }); }, []);

  const products = (result?.data?.products ?? []) as MarketplaceProduct[];
  const kw = result?.reading?.keywords ?? [];

  const body = () => {
    if (loading) {
      return (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-x-3 gap-y-5" aria-busy="true">
          {Array.from({ length: 8 }, (_, i) => <ResourceCardSkeleton key={i} />)}
        </div>
      );
    }
    if (error) {
      return (
        <EmptyState
          icon={<ImageOff size={28} className="text-slate" />}
          title={t('Search by photo failed')}
          description={error}
          action={photoRef.current ? { label: t('Try again'), onClick: () => { if (photoRef.current) void run(photoRef.current); } } : undefined}
        />
      );
    }
    if (!result) {
      return (
        <EmptyState
          icon={<Camera size={28} className="text-slate" />}
          title={t('Choose a photo to search')}
          description={t('Take or pick a photo of a book or learning item and we will show the closest matches first.')}
          action={{ label: t('Choose a photo'), onClick: () => setDialogOpen(true) }}
        />
      );
    }
    if (!products.length) {
      return (
        <EmptyState
          icon={<ImageOff size={28} className="text-slate" />}
          title={result.available ? t('No similar products found') : t('Search by photo is not available right now')}
          description={result.message ?? t('Try a clearer photo, or search by name.')}
          action={{ label: t('Choose another photo'), onClick: () => setDialogOpen(true) }}
        />
      );
    }
    return (
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-x-3 gap-y-5">
        {products.map((p, i) => (
          <ResourceCard
            key={p._id}
            index={i}
            product={p}
            onClick={(slug) => navigate(`/product/${slug}`)}
            isWishlisted={isWishlisted(p._id, (p.variants ?? []).find(v => v.isDefault)?._id ?? p.variants?.[0]?._id ?? '')}
            onToggleWishlist={(e, id, variantId) => { e.stopPropagation(); void toggleWishlist(id, variantId); }}
          />
        ))}
      </div>
    );
  };

  return (
    <div className="min-h-screen bg-white">
      <BuyerNavbar />
      <main className="mx-auto w-full max-w-[1480px] px-3 sm:px-5 py-5">
        <div className="flex flex-wrap items-center gap-3 mb-4">
          {preview && <img src={preview} alt={t('Your photo')} className="w-16 h-16 rounded-lg object-cover border border-bone" />}
          <div className="min-w-0 flex-1">
            <h1 className="text-[20px] font-semibold text-charcoal m-0">{t('Results for your photo')}</h1>
            {!!products.length && <p className="text-[13px] text-slate m-0">{products.length} {t('matches, closest first')}</p>}
            {kw.length > 0 && <p className="text-[12px] text-slate m-0 mt-1 truncate" translate="no">{kw.slice(0, 6).join(', ')}</p>}
          </div>
          <button type="button" onClick={() => setDialogOpen(true)} className="inline-flex items-center gap-2 h-11 px-4 rounded-full border border-bone bg-white text-[13px] text-charcoal cursor-pointer hover:bg-cream">
            <RefreshCw size={14} /> {t('New photo')}
          </button>
        </div>
        {body()}
      </main>
      {dialogOpen && <Suspense fallback={null}><ImageSearchDialog onClose={() => setDialogOpen(false)} onPhoto={(photo) => { setDialogOpen(false); void run(photo); }} /></Suspense>}
      <Footer />
    </div>
  );
}


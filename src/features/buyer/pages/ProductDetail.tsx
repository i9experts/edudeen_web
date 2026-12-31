import { EarlyAccessChip } from '@/components/comman/ui/EarlyAccessChip';
import { ScrollRow } from '@/components/comman/ui/ScrollRow';
import { responsiveImg, imgUrl } from '@/utils/cloudinaryImage';
import { PremiumChip, PremiumTeaser, usePremiumView } from '@/components/comman/marketplace/PremiumBits';
import { Suspense, useEffect, useRef, useState, useSyncExternalStore, type Ref } from 'react';
import { useInView } from '@/hooks/useInView';
import { lazyWithRetry } from '@/utils/lazyWithRetry';
import { useTrackView } from '@/utils/visitTracking';
import { track } from '@/utils/growthTracker';
import { AwayText, holidayBlocksType, holidayLabel } from '@/utils/storeHoliday';
import { clsx } from 'clsx';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useDeliveryFormat } from '@/features/buyer/components/DigitalItemAccess';
import { isPlainLeftClick, blockLinkForButtons } from '@/utils/productLink';
import { usePageMeta } from '@/hooks/usePageMeta';
import { productJsonLd, breadcrumbJsonLd } from '@/utils/seoSchema';
import { SITE_URL } from '@/utils/seo';
import { useEdgeSwipeBack } from '@/hooks/useEdgeSwipeBack';
import { useProductById } from '@/hooks/marketplace/useProductById';
import { useProductPreview } from '@/hooks/marketplace/useProductPreview';
import { useCartContext } from '@/contexts/CartContext';
import { useWishlistContext } from '@/contexts/WishlistContext';
import { useAuthGate } from '@/contexts/AuthGateContext';
import { useToast } from '@/contexts/ToastContext';
import { useT, useLanguage } from '@/contexts/languageCtx';
const AiReviewSummary = lazyWithRetry(() => import('@/components/ai/AiReviewSummary').then(m => ({ default: m.AiReviewSummary })));
import { TokenStorage } from '@/api/services/auth';
import { isValidRailProduct } from '@/features/buyer/components/home/homeRules';
import { apiGetAllProducts, apiGetAlsoBought, apiGetAlsoViewed, apiBrowseProducts, type MarketplaceProduct, type ProductVariant } from '@/api/services/marketplace';
import { apiStartConversation, apiSendMessage } from '@/api/services/messaging';
import { apiCreateCheckout } from '@/api/services/checkout';
import { apiPlaceFreeOrder } from '@/api/services/payment';
import { apiGetPublicStoreProducts, apiGetPublicStore, apiFollowStore, apiGetFollowStatus, type PublicStoreProduct, type PublicStoreData } from '@/api/services/store';
import { getStorePagePath } from '@/utils/storefrontUrl';
import { apiGetProductAttributes, type ProductAttributeValue } from '@/api/services/attributes';
import { EDUCATION_LEVELS } from '@/api/services/product';
import { useCategoryTree, categoryPath } from '@/hooks/marketplace/useCategoryTree';
import { ageLabel, BINDINGS, CURRICULUM_LABEL } from '@/constants/learning';
import { ProductDescription } from '@/features/buyer/components/ProductDescription';
import { classRangeLabel } from '@/constants/classLevels';
import { ProductFacts } from '@/features/buyer/components/ProductFacts';
import { SeriesTable } from '@/features/buyer/components/SeriesTable';
import { VersionsTable } from '@/features/buyer/components/VersionsTable';
import { EducatorCard, hasEducatorProfile } from '@/components/comman/marketplace/EducatorCard';
import { Button } from '@/components/comman/ui/Button';
import { NotFoundPage } from '@/features/buyer/pages/NotFoundPage';
import { Badge } from '@/components/comman/ui/Badge';
import { Card } from '@/components/comman/ui/Card';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { TabBar } from '@/components/comman/ui/TabBar';
import { Modal } from '@/components/comman/ui/Modal';
import { APP_LIVE } from '@/utils/appLive';
import { BuyerNavbar, Breadcrumb, AppDownloadBanner, Footer, CoverImage, pushRecentlyViewed } from '@/components/comman/ui';
import { ProductCoverFallback } from '@/components/comman/marketplace/ProductCoverFallback';
import {
  ArrowRight, Package, Download, ClipboardList, CheckCircle, Minus, Plus,
  ShoppingCart, Star, Link2, Share2, Heart, ShieldCheck, Truck,
  UserPlus, UserCheck, Tag, ZoomIn, ZoomOut, BookOpen, ChevronLeft, ChevronRight, Users, Calendar, Award, Sparkles, Flame,
  FileText, Play, Store as StoreIcon, Eye, Loader2, Zap, MessageCircle, MessageCircleQuestion, Clock, RotateCcw, Check, X,
} from 'lucide-react';
import { responseTimeLabel, returnSummary } from '@/utils/sellerTrust';
import { useWhatsappOrderUrl } from '@/api/services/guestCheckout';
import { useDeliveryInfo } from '@/hooks/shipping/useDeliveryInfo';
import { GUEST_COD_PATH, type GuestCodState } from './guestCod';
const ProductReviewsSection = lazyWithRetry(() => import('./ProductReviews').then(m => ({ default: m.ProductReviewsSection })));
import { ProductQuestions } from '@/features/buyer/components/ProductQuestions';
import { BundleOffer } from '@/features/buyer/components/BundleOffer';
import { ReportResourceButton } from '@/features/buyer/components/ReportResourceButton';
import { AlsoInBundleLine } from '@/features/buyer/components/AlsoInBundleLine';
import { BuyTogetherPicker, type PickerItem } from '@/features/buyer/components/BuyTogetherPicker';
import { CourseInfo } from '@/features/buyer/components/CourseInfo';
import { normalizeDeliveryFormat } from '@/utils/deliveryFormat';
import { PlacementBanner } from '@/components/comman/marketplace/PlacementBanner';
import { ShippingZonesSummary } from '@/features/buyer/components/ShippingZonesSummary';
import { DeliveryBuyBox, DeliveryTabSummary } from '@/features/buyer/components/DeliveryBuyBox';
import { syncRecentlyViewed } from '@/utils/recentlyViewedSync';
import { formatMoney } from '@/utils/currency';
import { formatPrice, formatItemPrice } from '@/utils/formatPrice';
import { percentOff } from '@/utils/saleMath';
import { useCurrencyPreference } from '@/contexts/CurrencyPreferenceContext';
import { localeDate } from '@/utils/localeTime';

// ── Skeleton ──────────────────────────────────────────────────────────────────
const LICENSE_LABEL: Record<string, string> = {
  personal: 'Personal use',
  single_classroom: 'One classroom',
  school: 'Whole school',
  commercial: 'Commercial',
};
function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  const mb = bytes / (1024 * 1024);
  return mb >= 1024 ? `${(mb / 1024).toFixed(1)} GB` : `${mb.toFixed(mb >= 100 ? 0 : 1)} MB`;
}

// One plain-language line per license, shown in the "What you get" box.
const LICENSE_MEANING: Record<string, string> = {
  personal: 'For you or your own children only',
  single_classroom: 'You may use it with one class',
  school: 'Any teacher in one school may use it',
  commercial: 'You may use it in work you sell',
};
// What each licence allows / does not allow (owner-approved wording; keep in line with the Terms of Service).
const NO_SHARE = 'Give it to other teachers or classes';
const NO_RESELL = 'Resell it or put it online';
const LICENSE_RULES: Record<string, { can: string[]; cannot: string[] }> = {
  personal:         { can: ['Use it for yourself or your own children', 'Print copies for that use'], cannot: [NO_SHARE, NO_RESELL] },
  single_classroom: { can: ['Use it with your own one class', 'Print copies for that class'],        cannot: ['Give it to other teachers', NO_RESELL] },
  school:           { can: ['Let every teacher in one school use it', 'Print copies for that school'], cannot: ['Give it to another school', NO_RESELL] },
  commercial:       { can: ['Use it in work that you sell', 'Print copies'],                           cannot: ['Resell or share the original file as it is'] },
};
/** The licence the buyer picked (option text) -> licence type; a seller's own option name falls back to the product's type. */
function licenseKeyOf(value: string | undefined, fallback: string): string {
  const v = (value ?? '').toLowerCase();
  if (v.includes('school')) return 'school';
  if (v.includes('commercial')) return 'commercial';
  if (v.includes('classroom')) return 'single_classroom';
  if (v.includes('personal')) return 'personal';
  return fallback;
}
const PRINTABLE_FORMATS = ['PDF', 'DOCX', 'DOC'];

function DetailSkeleton() {
  return (
    <main className="px-4 md:px-6 lg:px-10 py-6 md:py-8 pb-[92px] lg:pb-8" aria-busy="true" aria-label="Loading product">
      {/* breadcrumb */}
      <div className="flex gap-2 mb-4">
        {[50, 14, 90, 14, 160].map((w, i) => <SkeletonBox key={i} width={w} height={13} rounded="4px" />)}
      </div>
      {/* same 3-column grid as the real page: pictures | details | buy box */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,460px)_minmax(0,1fr)_320px] gap-6 items-start min-w-0 mb-8">
        {/* pictures */}
        <div className="min-w-0">
          <SkeletonBox className="w-full h-[300px] md:h-[400px] lg:h-[460px]" rounded="16px" />
          <div className="mt-3 flex gap-2">
            {[1, 2, 3, 4].map(i => <SkeletonBox key={i} width={56} height={56} rounded="10px" />)}
          </div>
        </div>
        {/* centre */}
        <div className="min-w-0 flex flex-col gap-4">
          <SkeletonBox width={90} height={20} rounded="4px" />
          <SkeletonBox width="85%" height={26} rounded="6px" />
          <SkeletonBox width="45%" height={14} rounded="4px" />
          <div className="rounded-xl bg-white border border-bone p-4 flex flex-col gap-3">
            <SkeletonBox width={140} height={30} rounded="6px" />
            <SkeletonBox width="60%" height={13} rounded="4px" />
          </div>
          <div className="rounded-xl bg-white border border-bone p-4 flex flex-col gap-3">
            <SkeletonBox width="100%" height={13} rounded="4px" />
            <SkeletonBox width="90%" height={13} rounded="4px" />
            <SkeletonBox width="70%" height={13} rounded="4px" />
          </div>
        </div>
        {/* buy box */}
        <div className="bg-white rounded-xl border border-bone p-5 flex flex-col gap-3">
          <SkeletonBox width={80} height={16} rounded="4px" />
          <SkeletonBox width="100%" height={40} rounded="10px" />
          <SkeletonBox width="100%" height={46} rounded="10px" />
          <SkeletonBox width="100%" height={46} rounded="10px" />
          <SkeletonBox width="70%" height={13} rounded="4px" />
        </div>
      </div>
    </main>
  );
}

// ── Zoom viewer — zoom in/out buttons + previous/next for several images/pages ───
function ZoomViewer({ pages, alt, start = 0, onClose }: { pages: string[]; alt: string; start?: number; onClose?: () => void }) {
  const [i, setI] = useState(start);
  const [zoom, setZoom] = useState(1);
  // When zoomed, the picture follows the cursor (hover-pan) instead of needing scrollbars.
  const pan = (e: React.MouseEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    el.scrollLeft = ((e.clientX - r.left) / r.width) * (el.scrollWidth - el.clientWidth);
    el.scrollTop = ((e.clientY - r.top) / r.height) * (el.scrollHeight - el.clientHeight);
  };
  const go = (n: number) => { setI((n + pages.length) % pages.length); setZoom(1); };
  // Keyboard: arrows move between pages (visual direction, so reversed in RTL), Esc closes.
  const goRef = useRef(go); goRef.current = go;
  const iRef = useRef(i); iRef.current = i;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { onClose?.(); return; }
      if (pages.length < 2 || (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight')) return;
      const rtl = document.documentElement.dir === 'rtl';
      const forward = (e.key === 'ArrowRight') !== rtl;
      goRef.current(iRef.current + (forward ? 1 : -1));
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [pages.length, onClose]);
  const btn = 'w-11 h-11 rounded-full border border-bone bg-white flex items-center justify-center text-carbon hover:bg-bone disabled:opacity-40 cursor-pointer';
  // Swipe between pictures when not zoomed in (zoomed = the finger scrolls the picture instead).
  const sx = useRef<{ x: number; y: number } | null>(null);
  const swipeStart = (e: React.TouchEvent) => { const t = e.touches[0]; sx.current = t && zoom === 1 ? { x: t.clientX, y: t.clientY } : null; };
  const swipeEnd = (e: React.TouchEvent) => {
    const s = sx.current; sx.current = null;
    const t = e.changedTouches[0];
    if (!s || !t || pages.length < 2) return;
    const dx = t.clientX - s.x;
    if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(t.clientY - s.y) * 1.2) return;
    go(i + ((document.documentElement.dir === 'rtl' ? dx > 0 : dx < 0) ? 1 : -1));
  };
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-center gap-2">
        {pages.length > 1 && <button type="button" aria-label="Previous" className={btn} onClick={() => go(i - 1)}><ChevronLeft size={16} /></button>}
        <button type="button" aria-label="Zoom out" className={btn} disabled={zoom <= 1} onClick={() => setZoom(z => Math.max(1, +(z - 0.5).toFixed(1)))}><ZoomOut size={16} /></button>
        <span className="text-[12px] text-slate w-24 text-center">{pages.length > 1 ? `${i + 1} / ${pages.length} · ` : ''}{Math.round(zoom * 100)}%</span>
        <button type="button" aria-label="Zoom in" className={btn} disabled={zoom >= 4} onClick={() => setZoom(z => Math.min(4, +(z + 0.5).toFixed(1)))}><ZoomIn size={16} /></button>
        {pages.length > 1 && <button type="button" aria-label="Next" className={btn} onClick={() => go(i + 1)}><ChevronRight size={16} /></button>}
      </div>
      <div onMouseMove={zoom > 1 ? pan : undefined} onTouchStart={swipeStart} onTouchEnd={swipeEnd} className={clsx('overflow-auto max-h-[70dvh] rounded-lg border border-bone bg-white', zoom > 1 && 'cursor-move')}>
        <img src={pages[i]} alt={`${alt} - image ${i + 1} of ${pages.length}`} style={{ width: `${zoom * 100}%`, maxWidth: 'none' }} className="block mx-auto" />
      </div>
    </div>
  );
}

// ── Image gallery — vertical thumbnail rail (desktop); click opens the zoom viewer ──
const MAX_THUMBS = 6;

function useIsDesktop() {
  return useSyncExternalStore(
    cb => { const m = window.matchMedia('(min-width: 1024px)'); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); },
    () => window.matchMedia('(min-width: 1024px)').matches,
    () => false,
  );
}

function ReviewsCard({ innerRef, show, productId, storeName, canReview, className = '' }: {
  innerRef: Ref<HTMLDivElement>; show: boolean; productId: string; storeName?: string; canReview?: boolean; className?: string;
}) {
  return (
    <div id="reviews" ref={innerRef} className={`bg-white rounded-2xl border border-bone p-6 scroll-mt-24 min-w-0 ${className}`}>
      {show ? (
        <Suspense fallback={<ReviewsPlaceholder />}>
          <AiReviewSummary productId={productId} />
          <ProductReviewsSection productId={productId} storeName={storeName} canReview={canReview} />
        </Suspense>
      ) : (
        <ReviewsPlaceholder />
      )}
    </div>
  );
}

// Shown until the reviews block scrolls into view / loads, so the card is never an empty white box.
function ReviewsPlaceholder() {
  return (
    <div aria-busy="true">
      <h2 className="text-[20px] font-bold text-carbon">Ratings & Reviews</h2>
      <p className="text-[12px] text-slate mt-1 mb-5">Verified customer feedback and product experiences</p>
      <div className="h-[72px] rounded-xl bg-bone/40 animate-pulse" aria-hidden="true" />
    </div>
  );
}

type GallerySlide = { kind: 'image'; src: string } | { kind: 'video'; src: string; poster: string | null };

function ImageGallery({ images, name, video = null, samplePages = [] }: { images: string[]; name: string; video?: { url: string; posterUrl: string | null; frontFirst: boolean } | null; samplePages?: string[] }) {
  const [selected, setSelected] = useState(0);
  const [errored, setErrored] = useState<Record<number, boolean>>({});
  const [loadedImg, setLoadedImg] = useState<Record<number, boolean>>({});
  const [viewer, setViewer] = useState(false);
  const [lookInside, setLookInside] = useState(false);
  const isDesktop = useIsDesktop();
  const trackRef = useRef<HTMLDivElement>(null);
  const [playing, setPlaying] = useState(false);

  // Slides in display order: the seller decides whether the video is first or comes after the pictures.
  const pics: GallerySlide[] = images.filter(Boolean).map(src => ({ kind: 'image', src }));
  const vid: GallerySlide[] = video?.url ? [{ kind: 'video', src: video.url, poster: video.posterUrl ?? images[0] ?? null }] : [];
  const slides: GallerySlide[] = video?.frontFirst ? [...vid, ...pics] : [...pics, ...vid];
  const slide = slides[selected];
  const imageOnly = slides.filter(s => s.kind === 'image').map(s => s.src);
  const imageStart = slide?.kind === 'image' ? Math.max(0, imageOnly.indexOf(slide.src)) : 0;
  const choose = (i: number) => { setSelected(i); setPlaying(false); };
  const sampleList = samplePages.filter(Boolean);
  const altFor = (slideIdx: number) => `${name} - image ${slides.slice(0, slideIdx + 1).filter(s => s.kind === 'image').length} of ${pics.length}`;
  // Phones/tablets: a native scroll-snap track; the dots and thumbnails follow its position.
  const trackIndex = () => { const el = trackRef.current; return el && el.clientWidth ? Math.round(Math.abs(el.scrollLeft) / el.clientWidth) : 0; };
  const onTrackScroll = () => { const k = Math.min(slides.length - 1, Math.max(0, trackIndex())); if (k !== selected) { setSelected(k); setPlaying(false); } };
  useEffect(() => {
    const el = trackRef.current;
    if (isDesktop || !el || !el.clientWidth || trackIndex() === selected) return;
    el.scrollTo({ left: selected * el.clientWidth * (document.documentElement.dir === 'rtl' ? -1 : 1), behavior: 'smooth' });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selected, isDesktop]);
  // Swipe on the main slide (phones/tablets): a mostly-horizontal drag of 45px+ moves to the next / previous slide.
  // Vertical drags still scroll the page (touch-pan-y), and a swipe never opens the viewer.
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => { const t = e.touches[0]; touchStart.current = t ? { x: t.clientX, y: t.clientY } : null; };
  const onTouchEnd = (e: React.TouchEvent) => {
    const s = touchStart.current; touchStart.current = null;
    const t = e.changedTouches[0];
    if (!s || !t || slides.length < 2 || playing || !isDesktop) return;
    const dx = t.clientX - s.x; const dy = t.clientY - s.y;
    if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy) * 1.2) return;
    // In RTL the "next" slide is to the left, like the page itself.
    const forward = (document.documentElement.dir === 'rtl' ? dx > 0 : dx < 0);
    choose((selected + (forward ? 1 : -1) + slides.length) % slides.length);
  };

  return (
    <div className="flex flex-col gap-3 min-w-0">
      {/* Main slide — a picture shown whole (no crop), or the video (poster + play button until clicked) */}
      <div
        onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}
        className="relative flex-none min-w-0 h-[300px] md:h-[400px] lg:h-[460px] max-h-[55dvh] lg:max-h-none rounded-2xl overflow-hidden border border-bone bg-white touch-pan-y"
      >
        {!isDesktop && slides.length > 1 ? (
          <>
            <div ref={trackRef} onScroll={onTrackScroll} className="flex h-full w-full overflow-x-auto snap-x snap-mandatory scrollbar-hide overscroll-x-contain">
              {slides.map((sl, i) => (
                <div key={i} className="relative shrink-0 w-full h-full snap-center snap-always">
                  {sl.kind === 'video' ? (
                    playing && selected === i ? (
                      <video src={sl.src} poster={sl.poster ?? undefined} controls autoPlay playsInline preload="auto" className="w-full h-full object-contain bg-black" />
                    ) : (
                      <button type="button" onClick={() => { setSelected(i); setPlaying(true); }} aria-label="Play product video" className="relative w-full h-full cursor-pointer bg-black p-0 border-0">
                        {sl.poster && <img src={sl.poster} alt={name} loading={i === 0 ? 'eager' : 'lazy'} className="w-full h-full object-contain" />}
                        <span className="absolute inset-0 flex items-center justify-center"><span className="flex items-center justify-center w-16 h-16 rounded-full bg-black/60 text-white"><Play size={28} className="fill-white ms-1" aria-hidden /></span></span>
                      </button>
                    )
                  ) : errored[i] ? (
                    <ProductCoverFallback name={name} size="lg" className="w-full h-full" />
                  ) : (
                    <img
                      {...responsiveImg(sl.src, '100vw', [480, 720, 960], 720)} alt={altFor(i)} width={960} height={960}
                      loading={i === 0 ? 'eager' : 'lazy'} fetchPriority={i === 0 ? 'high' : undefined} decoding="async"
                      onLoad={() => setLoadedImg(l => (l[i] ? l : { ...l, [i]: true }))}
                      onError={() => setErrored(e => ({ ...e, [i]: true }))}
                      className={`w-full h-full object-contain p-3 ${loadedImg[i] ? '' : 'animate-pulse bg-cream'}`}
                    />
                  )}
                </div>
              ))}
            </div>
            {slide?.kind === 'image' && !errored[selected] && (
              <button type="button" onClick={() => setViewer(true)} aria-label="Enlarge image" className="absolute top-3 end-3 flex items-center gap-1 px-[9px] py-[5px] rounded-full bg-black/55 text-white text-[12px] font-medium backdrop-blur-sm cursor-pointer">
                <ZoomIn size={12} /> Enlarge
              </button>
            )}
            <div className="absolute bottom-2 inset-x-0 flex justify-center gap-1.5 pointer-events-none" aria-hidden="true">
              {slides.map((_, i) => <span key={i} className={clsx('h-1.5 rounded-full transition-all', selected === i ? 'w-4 bg-brand-orange' : 'w-1.5 bg-black/25')} />)}
            </div>
          </>
        ) : slide?.kind === 'video' ? (
          playing ? (
            <video src={slide.src} poster={slide.poster ?? undefined} controls autoPlay playsInline preload="auto" className="w-full h-full object-contain bg-black" />
          ) : (
            <button type="button" onClick={() => setPlaying(true)} aria-label="Play product video" className="group/play relative w-full h-full cursor-pointer bg-black p-0 border-0">
              {slide.poster && <img src={slide.poster} alt={name} className="w-full h-full object-contain" />}
              <span className="absolute inset-0 flex items-center justify-center">
                <span className="flex items-center justify-center w-16 h-16 rounded-full bg-black/60 text-white backdrop-blur-sm transition-transform group-hover/play:scale-110">
                  <Play size={28} className="fill-white ms-1" aria-hidden />
                </span>
              </span>
            </button>
          )
        ) : !slide || errored[selected] ? (
          <ProductCoverFallback name={name} size="lg" className="w-full h-full" />
        ) : (
          <>
            <img
              {...responsiveImg(slide.src, '(min-width: 1024px) 520px, 100vw', [480, 720, 960, 1280], 960)} alt={altFor(selected)} width={960} height={960}
              loading={selected === 0 ? 'eager' : 'lazy'} fetchPriority={selected === 0 ? 'high' : undefined} decoding="async"
              onLoad={() => setLoadedImg(l => (l[selected] ? l : { ...l, [selected]: true }))}
              onError={() => setErrored(e => ({ ...e, [selected]: true }))}
              className={`w-full h-full object-contain p-3 ${loadedImg[selected] ? '' : 'animate-pulse bg-cream'}`}
            />
            <button
              type="button" onClick={() => setViewer(true)} aria-label="Enlarge image"
              className="absolute top-3 end-3 flex items-center gap-1 px-[9px] py-[5px] rounded-full bg-black/55 text-white text-[12px] font-medium backdrop-blur-sm cursor-pointer"
            >
              <ZoomIn size={12} /> Enlarge
            </button>
          </>
        )}
        {sampleList.length > 0 && (
          <button
            type="button" onClick={() => setLookInside(true)}
            className="absolute bottom-3 start-3 flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 border border-bone text-carbon text-[12.5px] font-semibold shadow-sm cursor-pointer"
          >
            <BookOpen size={14} aria-hidden /> Look inside
          </button>
        )}
      </div>
      {viewer && (
        <Modal title={name} onClose={() => setViewer(false)} width={760} mobileSheet>
          <ZoomViewer pages={imageOnly} alt={name} start={imageStart} onClose={() => setViewer(false)} />
        </Modal>
      )}
      {lookInside && sampleList.length > 0 && (
        <Modal title={`${name} - Look inside`} onClose={() => setLookInside(false)} width={760} mobileSheet>
          <ZoomViewer pages={sampleList} alt={`${name} - sample page`} onClose={() => setLookInside(false)} />
        </Modal>
      )}

      {/* Thumbnails — one row under the main image, like Amazon (the video thumbnail has a play mark) */}
      {slides.length > 1 && (
        <div className="flex justify-center gap-2 overflow-x-auto scrollbar-hide shrink-0">
          {slides.slice(0, MAX_THUMBS).map((sl, i) => {
            const isLast = i === MAX_THUMBS - 1 && slides.length > MAX_THUMBS;
            const thumbSrc = sl.kind === 'video' ? sl.poster : sl.src;
            return (
              <button
                key={i}
                onClick={() => (isLast ? (choose(i), sl.kind === 'image' && setViewer(true)) : choose(i))}
                aria-label={sl.kind === 'video' ? 'Product video' : isLast ? `View all ${slides.length} items` : `View image ${i + 1} of ${slides.length}`}
                aria-pressed={selected === i}
                className={clsx(
                  'relative w-14 h-14 lg:w-[64px] lg:h-[64px] rounded-[10px] overflow-hidden shrink-0 bg-white flex items-center justify-center border-2 cursor-pointer transition-all duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange',
                  selected === i ? 'border-brand-orange' : 'border-bone opacity-80 hover:opacity-100',
                )}
              >
                {!errored[i] && thumbSrc
                  ? <img loading="lazy" decoding="async" src={sl.kind === 'video' ? thumbSrc : imgUrl(thumbSrc, { w: 128 })} alt="" width={64} height={64} onError={() => setErrored(e => ({ ...e, [i]: true }))} className="w-full h-full object-contain bg-white" />
                  : <ProductCoverFallback name={name} size="xs" className="w-full h-full" />}
                {sl.kind === 'video' && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/30 text-white"><Play size={18} className="fill-white" aria-hidden /></span>
                )}
                {isLast && (
                  <span className="absolute inset-0 flex items-center justify-center bg-black/55 text-white text-[13px] font-bold">+{slides.length - MAX_THUMBS + 1}</span>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
// ── Variant Selector ──────────────────────────────────────────────────────────
// Generic — groups every variant's options by attribute name (Color, Size,
// Material…) and renders one chip-row per distinct attribute, instead of
// hardcoding Color/Size blocks.
function VariantSelector({ variants, selected, onSelect, isDigital }: {
  variants: ProductVariant[]; selected: ProductVariant | null; onSelect: (v: ProductVariant) => void; isDigital?: boolean;
}) {
  const t = useT();
  const { currency: displayCurrency, convert } = useCurrencyPreference();
  if (!variants.length) return null;
  // Price shown on a card = the variant's live price (platform sale included, same as the main price block).
  const priceOf = (v: ProductVariant) => convert(typeof v.campaignPrice === 'number' ? v.campaignPrice : v.price, v.currency);

  const attributeNames = Array.from(new Set(variants.flatMap(v => (v.options ?? []).map(o => o.name))));
  if (!attributeNames.length) return null;

  const valueOf = (v: ProductVariant | null, name: string) => v?.options?.find(o => o.name === name)?.value;

  function pickVariant(name: string, value: string) {
    // Keep the other chosen attributes; if that exact combination does not exist, take the variant that keeps the most of them.
    const score = (v: ProductVariant) => attributeNames.filter(n => n !== name && valueOf(v, n) === valueOf(selected, n)).length;
    const match = variants
      .filter(v => valueOf(v, name) === value)
      .reduce<ProductVariant | null>((best, v) => (!best || score(v) > score(best) ? v : best), null);
    if (match) onSelect(match);
  }

  return (
    <div className="flex flex-col gap-3 mb-4">
      {attributeNames.map(name => {
        const values = Array.from(new Set(variants.map(v => valueOf(v, name)).filter((x): x is string => !!x)));
        // Per option: cheapest price among its variants ("from" when they differ) and whether it can be bought at all.
        const info = values.map(val => {
          const group = variants.filter(v => valueOf(v, name) === val);
          const prices = group.map(priceOf).filter(n => Number.isFinite(n));
          return {
            val,
            min: prices.length ? Math.min(...prices) : null,
            from: new Set(prices).size > 1,
            soldOut: !isDigital && group.every(v => !v.unlimitedStock && (v.stock ?? 0) <= 0),
          };
        });
        // Prices are only worth showing when options actually differ in price (not for plain colour/size choices).
        const showPrice = new Set(info.map(i => i.min)).size > 1;
        return (
          <div key={name}>
            <p className="text-[12px] font-semibold text-charcoal mb-[6px]">
              {name}: <span className="font-normal text-slate">{valueOf(selected, name) ?? '—'}</span>
            </p>
            <div className="grid grid-cols-2 gap-2">
              {info.map(({ val, min, from, soldOut }) => {
                const on = valueOf(selected, name) === val;
                return (
                  <button
                    key={val} onClick={() => pickVariant(name, val)} aria-pressed={on}
                    className={clsx(
                      'min-w-0 text-start px-3 py-2 rounded-[8px] text-[12px] cursor-pointer border-[1.5px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange',
                      on ? 'border-brand-orange bg-brand-pale-orange text-brand-deep-orange' : 'border-bone bg-white text-charcoal',
                      soldOut && !on && 'opacity-60',
                    )}
                  >
                    <span className={clsx('block truncate', on ? 'font-semibold' : 'font-normal')}>{val}</span>
                    {showPrice && min != null && (
                      <span className="block text-[13px] font-bold mt-[2px]">
                        {from && <span className="font-normal text-[11px] text-slate">{t('from')} </span>}
                        {formatMoney(min, displayCurrency)}
                      </span>
                    )}
                    {soldOut ? (
                      <span className="block text-[11px] text-slate mt-[1px]">{t('Out of stock')}</span>
                    ) : isDigital && showPrice ? (
                      <span className="block text-[11px] text-slate mt-[1px]">{t('Instant download')}</span>
                    ) : null}
                  </button>
                );
              })}
            </div>
            {name === 'License' && (
              <p className="text-[12px] text-slate mt-[6px] leading-snug">
                Personal use: just you. One classroom: one teacher with their students. Whole school: every teacher at your school.
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ── Quantity stepper ────────────────────────────────────────────────────────────
function QuantityStepper({ qty, max, onChange }: { qty: number; max: number; onChange: (n: number) => void }) {
  return (
    <div className="flex flex-col items-end gap-1">
    <div className="flex items-center border border-bone rounded-[10px] overflow-hidden w-fit">
      <button
        onClick={() => onChange(Math.max(1, qty - 1))}
        disabled={qty <= 1}
        aria-label="Decrease quantity"
        className="w-11 h-11 flex items-center justify-center bg-cream text-charcoal cursor-pointer border-none disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
      >
        <Minus size={13} />
      </button>
      <span className="w-10 text-center text-[13px] font-semibold text-carbon tabular-nums">{qty}</span>
      <button
        onClick={() => onChange(Math.min(max, qty + 1))}
        disabled={qty >= max}
        aria-label="Increase quantity"
        className="w-11 h-11 flex items-center justify-center bg-cream text-charcoal cursor-pointer border-none disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
      >
        <Plus size={13} />
      </button>
    </div>
    {qty >= max && max < 99 && <span role="status" className="text-[12px] text-amber-600">Only {max} available</span>}
    </div>
  );
}

// ── Seller-tab avatar — a real uploaded store logo is rarely a perfect
// square (banner-shaped logos are common), so `object-cover` on a small
// circle was cropping to a random slice of the logo instead of showing the
// whole mark. `object-contain` on a padded white disc shows the complete
// logo shrunk-to-fit; `onError` falls back to initials instead of a broken
// image if the URL 404s. ──
function SellerLogoAvatar({ logo, name }: { logo?: string | null; name: string }) {
  const [errored, setErrored] = useState(false);
  const initials = (name || '?').split(' ').map(w => w[0]).join('').slice(0, 2).toUpperCase();
  return (
    <div className="w-[60px] h-[60px] rounded-full bg-success-bg text-success flex items-center justify-center font-bold text-[18px] flex-shrink-0 overflow-hidden border-2 border-white outline outline-1 outline-bone">
      {logo && !errored
        ? <img loading="lazy" decoding="async" src={imgUrl(logo, { w: 120 })} alt={`${name} logo`} width={60} height={60} onError={() => setErrored(true)} className="w-full h-full object-contain p-1.5 bg-white" />
        : initials}
    </div>
  );
}

// ── Compact rail card — Related / More-from-seller strips ─────────────────────
interface RelatedCardProps {
  id: string; name: string; image: string | null; price: number | null; compareAtPrice?: number | null;
  currency?: string | null;
  /** Edudeen Premium: member price (members only) and the teaser percent (everyone). */
  premiumPrice?: number | null; premiumPercent?: number;
  premiumList?: number | null; memberPercent?: number; premiumSeller?: number; premiumPlatform?: number;
  rating?: number; reviewCount?: number; sold?: number; isNew?: boolean; isBestseller?: boolean;
  onClick: (id: string) => void;
  wishlist?: { active: boolean; onToggle: () => void };
}
function RelatedCard({ id, name, image, price: nativePrice, compareAtPrice: nativeCompareAt, currency: nativeCurrency, premiumPrice: nativePremium, premiumList: nativeList, memberPercent, premiumSeller, premiumPlatform, rating, reviewCount, sold, isNew, isBestseller, onClick, wishlist }: RelatedCardProps) {
  // `premiumPercent` is still passed by callers but the "Get Premium to save X%" teaser is not shown on cards.
  const [errored, setErrored] = useState(false);
  const { currency: displayCurrency, convert } = useCurrencyPreference();
  const price = nativePrice != null ? convert(nativePrice, nativeCurrency) : null;
  const compareAtPrice = nativeCompareAt != null ? convert(nativeCompareAt, nativeCurrency) : null;
  const pctOff = compareAtPrice != null && price != null && compareAtPrice > price
    ? percentOff(nativePrice, nativeCompareAt)
    : null;
  const { isPremium } = usePremiumView();
  const memberPrice = isPremium && nativePremium != null && price != null ? convert(nativePremium, nativeCurrency) : null;
  const member = memberPrice != null && price != null && memberPrice < price ? memberPrice : null;
  return (
    <Link
      to={`/product/${id}`}
      draggable={false}
      onClickCapture={blockLinkForButtons}
      onClick={e => { if (!e.defaultPrevented && isPlainLeftClick(e)) { e.preventDefault(); onClick(id); } }}
      className="block no-underline relative shrink-0 w-[150px] text-start bg-white rounded-[14px] border border-bone overflow-hidden cursor-pointer group transition-all duration-200 hover:-translate-y-[3px] hover:border-brand-orange/25"
    >
      <div className="relative h-[110px] bg-brand-pale-orange flex items-center justify-center overflow-hidden">
        {image && !errored
          ? <img loading="lazy" decoding="async" src={imgUrl(image, { w: 300 })} alt={name} width={150} height={110} onError={() => setErrored(true)} className="w-full h-full object-fill bg-white transition-transform duration-300 group-hover:scale-105" />
          : <ProductCoverFallback name={name} size="sm" className="w-full h-full" />}

        {/* Badges */}
        <div className="absolute top-[6px] start-[6px] flex flex-col gap-1 items-start">
          {member == null && pctOff != null && pctOff > 0 && (
            <span dir="ltr" translate="no" className="text-[12px] font-bold text-white bg-error px-[6px] py-[2px] rounded-md">-{pctOff}%</span>
          )}
          {isBestseller && (
            <span className="flex items-center gap-[3px] text-[12px] font-bold text-white bg-brand-deep-orange px-[6px] py-[2px] rounded-md"><Flame size={9} /> Bestseller</span>
          )}
          {isNew && !isBestseller && (
            <span className="flex items-center gap-[3px] text-[12px] font-bold text-white bg-success px-[6px] py-[2px] rounded-md"><Sparkles size={9} /> New</span>
          )}
        </div>

        {wishlist && (
          <button
            onClick={e => { e.stopPropagation(); wishlist.onToggle(); }}
            aria-label={wishlist.active ? 'Remove from wishlist' : 'Save to wishlist'}
            className={clsx(
              'absolute top-[6px] end-[6px] w-6 h-6 rounded-full flex items-center justify-center border-0 cursor-pointer transition-opacity focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange',
              wishlist.active ? 'bg-white opacity-100' : 'bg-white/85 opacity-0 group-hover:opacity-100 [@media(hover:none)]:opacity-100',
            )}
          >
            <Heart size={12} className={wishlist.active ? 'text-[#e11d48] fill-[#e11d48]' : 'text-slate'} />
          </button>
        )}
      </div>
      <div className="px-[10px] py-[9px]">
        <p className="text-[12px] font-semibold text-carbon leading-tight line-clamp-2 mb-1 min-h-[28px]">{name}</p>
        <div className="flex items-center justify-between gap-1">
          <span className="flex items-baseline gap-1">
            <span className={clsx('text-[12.5px] font-bold', member != null ? 'text-[#8a6100]' : 'text-carbon')}>{member != null ? formatMoney(member, displayCurrency) : price != null ? formatItemPrice(price, displayCurrency) : '—'}</span>
            {member != null && price != null && <span className="text-[12px] text-slate line-through">{formatMoney(nativeList != null ? convert(nativeList, nativeCurrency) : price, displayCurrency)}</span>}
            {member == null && compareAtPrice != null && price != null && compareAtPrice > price && (
              <span className="text-[12px] text-slate line-through">{formatMoney(compareAtPrice, displayCurrency)}</span>
            )}
          </span>
          {!!rating && rating > 0 && (
            <span className="flex items-center gap-[2px] text-[12px] text-slate shrink-0">
              <Star size={9} className="text-brand-orange fill-brand-orange" />
              {rating.toFixed(1)}
            </span>
          )}
        </div>
        {member != null && <PremiumChip percent={memberPercent} seller={premiumSeller} platform={premiumPlatform} className="mt-[3px]" />}
        {(sold != null && sold > 0) || (reviewCount != null && reviewCount > 0) ? (
          <p className="text-[12px] text-slate mt-[2px]">
            {sold != null && sold > 0 ? `${sold} ${nativePrice === 0 ? 'enrolled' : 'sold'}` : ''}
            {sold != null && sold > 0 && reviewCount != null && reviewCount > 0 ? ' · ' : ''}
            {reviewCount != null && reviewCount > 0 ? `${reviewCount} ${reviewCount === 1 ? 'review' : 'reviews'}` : ''}
          </p>
        ) : null}
      </div>
    </Link>
  );
}

function ProductRail({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mb-6">
      <p className="text-[15px] font-bold text-carbon mb-3">{title}</p>
      <ScrollRow className="flex gap-3 pb-1">{children}</ScrollRow>
    </div>
  );
}

export function ProductDetail() {
  const navigate = useNavigate();
  const location = useLocation();
  const { slug = '' } = useParams<{ slug: string }>();
  const swipeHandlers = useEdgeSwipeBack(() => navigate(-1));

  const { detail, loading, error, notFound, refetch } = useProductById(slug);
  const { addToCart } = useCartContext();
  // Own loading state per button: Add to Cart and Buy Now never spin together.
  const [pendingAction, setPendingAction] = useState<'cart' | 'buy' | null>(null);
  const pendingActionRef = useRef(false);
  const { isWishlisted, wishlisting, toggleWishlist } = useWishlistContext();
  const { requireAuth } = useAuthGate();
  const toast = useToast();
  const t = useT();
  const { lang } = useLanguage();

  const [selectedVariant, setSelectedVariant] = useState<ProductVariant | null>(null);
  const [addedFeedback, setAddedFeedback] = useState(false);
  const [qty, setQty] = useState(1);
  const [shareCopied, setShareCopied] = useState(false);

  const [following, setFollowing] = useState(false);
  const [followBusy, setFollowBusy] = useState(false);
  const [askSellerBusy, setAskSellerBusy] = useState(false);

  const [previewOpen, setPreviewOpen] = useState(false);
  const { data: previewData, loading: previewLoading, error: previewError, load: loadPreview, reset: resetPreview } = useProductPreview(slug);

  const [sellerProducts, setSellerProducts] = useState<PublicStoreProduct[]>([]);
  const [sellerProductsTotal, setSellerProductsTotal] = useState(0);
  const [relatedProducts, setRelatedProducts] = useState<MarketplaceProduct[]>([]);
  const [storeData, setStoreData] = useState<PublicStoreData | null>(null);
  const [activeTab, setActiveTab] = useState('description');
  const [answeredCount, setAnsweredCount] = useState<number | null>(null);

  const product = detail?.product ?? null;
  useTrackView('product', product?._id);
  const productIdForGrowth = product?._id, storeIdForGrowth = product?.storeId, categoryIdForGrowth = product?.categoryId;
  useEffect(() => {
    if (productIdForGrowth) track('product_view', { productId: productIdForGrowth, storeId: storeIdForGrowth, categoryId: categoryIdForGrowth });
  }, [productIdForGrowth, storeIdForGrowth, categoryIdForGrowth]);
  // Reviews and the "More for this level" / related rails sit below the fold: load them when the reviews block is near the screen.
  const [belowFold, belowRef] = useInView('700px');
  const isDesktop = useIsDesktop();

  // The mobile/tablet sticky price/CTA bar (below lg only) is shown from the first screen: below lg the inline buy box sits far
  // below the gallery, so there is no duplicate CTA on screen. At lg+ the bar is hidden (lg:hidden).
  const showStickyBar = true;

  // "#questions" (from an "answered" notification) opens the Q&A tab.
  useEffect(() => {
    if (!product || location.hash !== '#questions') return;
    setActiveTab('questions');
    const t = setTimeout(() => document.getElementById('questions')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 150);
    return () => clearTimeout(t);
  }, [product, location.hash]);

  // The backend resolves this route's :slug param by slug, a PREVIOUS slug (renamed product) OR raw id (id
  // kept as a permanent fallback for old bookmarked links) — if we got here
  // via a raw id (or any other stale form), normalize the address bar to
  // the product's real current slug.
  useEffect(() => {
    // Only canonicalise once the loaded product belongs to THIS url param (its id or a previous slug) — never
    // while loading, or with the previous product's data still on screen (that bounced B back to A).
    if (loading || !product || !product.slug || product.slug === slug) return;
    const p = product as { _id?: string; previousSlugs?: string[] };
    if (slug !== p._id && !p.previousSlugs?.includes(slug)) return;
    // Keep any #reviews / #write-review anchor through the normalization.
    navigate(`/product/${product.slug}${location.hash}`, { replace: true });
  }, [product, slug, loading, navigate, location.hash]);

  // Deep links to the reviews section (e.g. "Write a review" from My Orders)
  // — the section only exists once the product has loaded, so scroll then.
  useEffect(() => {
    if (!product) return;
    if (location.hash !== '#reviews' && location.hash !== '#write-review') return;
    const t = setTimeout(() => {
      document.getElementById('reviews')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 100);
    return () => clearTimeout(t);
  }, [product, location.hash]);

  const variants = detail?.variants ?? [];
  const activeVariant = selectedVariant ?? detail?.defaultVariant ?? null;
  // The chosen variant's own photos come first (so picking "Red" shows the red photo), then the product photos.
  const allImages = [...(activeVariant?.images ?? []), ...(product?.images ?? [])].filter((v, i, a) => a.indexOf(v) === i);

  const isLoggedIn = TokenStorage.isLoggedIn();
  const storeId = product?.storeId;
  const pType = product?.productType ?? product?.type ?? 'physical';
  const isPhysical = pType === 'physical';
  const isDigital  = !isPhysical;
  // An online course is digital, but is learned online, not downloaded.
  const format = normalizeDeliveryFormat(product?.deliveryFormat);
  const isCourse = isDigital && format === 'course';
  const [showPolicy, setShowPolicy] = useState(false);
  const policySummary = returnSummary(storeData?.returnPolicy, isDigital);
  // Seller's real return window (display only). null = seller set no policy -> keep the generic wording.
  const rp = storeData?.returnPolicy;
  const returnWindowText: string | null = !rp ? null
    : rp.returnsAccepted && rp.windowDays > 0 ? `Returnable within ${rp.windowDays} ${rp.windowDays === 1 ? 'day' : 'days'} of delivery.`
    : 'Not returnable.';
  const typeLabel  = isPhysical ? 'Physical' : 'Digital';
  // A physical variant marked unlimitedStock (seller disabled inventory
  // tracking for it) is always available — previously this fell through to
  // `?? 0` and incorrectly showed/disabled the page as out of stock.
  const stock = isDigital || activeVariant?.unlimitedStock ? Infinity : (activeVariant?.stock ?? 0);

  // Converted from the variant's own native (store) currency into the
  // buyer's currently-selected display currency — this is what makes the
  // navbar PKR/USD switch actually change the prices shown on this page,
  // not just their symbol. The real checkout amount is always computed
  // fresh, server-side, at checkout creation regardless of this.
  const { currency: displayCurrency, convert } = useCurrencyPreference();
  const listPrice = activeVariant ? convert(activeVariant.price, activeVariant.currency) : null;
  // A running platform sale is part of the price shown here: the SERVER computes it per variant (campaignPrice, from the
  // list price, only when cheaper than the seller's price) - checkout charges the same number.
  const campaignNative = activeVariant && typeof activeVariant.campaignPrice === 'number' ? convert(activeVariant.campaignPrice, activeVariant.currency) : null;
  const displayPrice = campaignNative ?? listPrice;
  const markdownWas = activeVariant?.compareAtPrice != null ? convert(activeVariant.compareAtPrice, activeVariant.currency) : null;
  // Struck-through = what the buyer would pay without the sale (the seller's price), else the seller's own markdown.
  const displayCompareAt = campaignNative != null ? listPrice : markdownWas;
  const pctOffShown = displayCompareAt != null && displayPrice != null && displayCompareAt > displayPrice
    ? (campaignNative != null ? percentOff(activeVariant?.campaignPrice, activeVariant?.price) : percentOff(activeVariant?.price, activeVariant?.compareAtPrice))
    : null;

  // Edudeen Premium: members see the member price under the regular one; everyone else a link teaser.
  const { isPremium: isPremiumMember } = usePremiumView();
  const memberNative = isPremiumMember && activeVariant?.premiumPrice != null ? convert(activeVariant.premiumPrice, activeVariant.currency) : null;
  const memberShown = memberNative != null && displayPrice != null && memberNative < displayPrice ? memberNative : null;
  // A member's struck-through price is the ORIGINAL list price, never the seller's normal sale price.
  const memberList = memberShown != null && activeVariant?.listPrice != null ? convert(activeVariant.listPrice, activeVariant.currency) : null;

  useEffect(() => { setQty(1); }, [activeVariant?._id]);
  // Same route element is reused when the buyer opens another product from a rail: never carry the old variant over.
  useEffect(() => { setSelectedVariant(null); setAlsoBought({ basis: 'similar', products: [] }); setFollowing(false); }, [product?._id]);

  // Recently viewed — kept on this device, and on the account when signed in
  // (so it follows the buyer across devices); shown in the search dropdown.
  useEffect(() => {
    if (!product) return;
    pushRecentlyViewed({
      id: product.slug,
      name: product.name,
      image: product.images?.[0] ?? null,
      price: activeVariant?.price ?? null,
      currency: activeVariant?.currency,
    });
    void syncRecentlyViewed(product._id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?._id]);

  useEffect(() => {
    if (!storeId || !isLoggedIn || TokenStorage.getUser<{ role?: string }>()?.role !== 'user') return;
    apiGetFollowStatus(storeId).then(res => setFollowing(res.data.following)).catch(() => {});
  }, [storeId, isLoggedIn]);

  useEffect(() => {
    if (!storeId) return;
    let cancelled = false;
    apiGetPublicStoreProducts(storeId, { limit: 8 })
      .then(res => {
        if (cancelled) return;
        setSellerProducts((res.data?.products ?? []).filter(p => p._id !== product?._id));
        setSellerProductsTotal(res.data?.pagination?.total ?? 0);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [storeId, product?._id]);

  useEffect(() => {
    const slug = product?.storeSlug;
    if (!slug) return;
    let cancelled = false;
    apiGetPublicStore(slug).then(res => { if (!cancelled) setStoreData(res.data); }).catch(() => {});
    return () => { cancelled = true; };
  }, [product?.storeSlug]);

  useEffect(() => {
    if (!product?.categoryId || !belowFold) return;
    let cancelled = false;
    apiGetAllProducts(1, 8, product.categoryId)
      .then(res => { if (!cancelled) setRelatedProducts((res.data?.products ?? []).filter(p => p._id !== product._id)); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [product?.categoryId, product?._id, belowFold]);

  // Category names for the breadcrumb and "Subject area".
  const { byId: categoriesById } = useCategoryTree();
  const subCategory = product?.subCategoryId ? categoriesById.get(product.subCategoryId)?.node ?? null : null;
  const category = (product?.categoryId ? categoriesById.get(product.categoryId)?.node : null) ?? (product?.subCategoryId ? categoriesById.get(product.subCategoryId)?.parent : null) ?? null;
  const gradeLabel = product?.educationLevel
    ? EDUCATION_LEVELS.find(l => l.value === product.educationLevel)?.label ?? null
    : null;

  // Head tags + structured data. Real data only: no rating block until there is a review; price is the seller's own (never the Premium member price).
  usePageMeta(product ? {
    title: product.name,
    description: (product.description ?? '').replace(/\s+/g, ' ').trim().slice(0, 155) || `${product.name} on Edudeen`,
    image: product.images?.[0] ?? null,
    canonical: `/product/${product.slug}`,
    type: 'product',
    jsonLd: [
      productJsonLd({
        name: product.name, description: product.description ?? '', images: product.images ?? [], url: `${SITE_URL}/product/${product.slug}`,
        sellerName: storeData?.name ?? product.storeName ?? product.sellerName ?? null,
        price: activeVariant?.campaignPrice ?? activeVariant?.price ?? null, currency: activeVariant?.currency ?? 'USD',
        inStock: stock > 0, rating: product.averageRating, ratingCount: product.totalRatings,
      }),
      breadcrumbJsonLd([
        { name: 'Home', url: `${SITE_URL}/` },
        ...(category?.slug ? [{ name: category.name, url: `${SITE_URL}/c/${category.slug}` }] : []),
        ...(subCategory?.slug ? [{ name: subCategory.name, url: `${SITE_URL}/c/${subCategory.slug}` }] : []),
        { name: product.name, url: `${SITE_URL}/product/${product.slug}` },
      ]),
    ],
  } : null);
  // What other teachers bought alongside this one.
  const [alsoBought, setAlsoBought] = useState<{ basis: 'bought_together' | 'same_level' | 'similar'; products: MarketplaceProduct[] }>({ basis: 'similar', products: [] });
  // "Students also viewed": co-viewed products (empty when the API has too little data).
  const [alsoViewedRaw, setAlsoViewedRaw] = useState<MarketplaceProduct[]>([]);
  // "Similar for Class N": products of the same class (and category first); only loaded once the reviews block is near.
  const [similarRaw, setSimilarRaw] = useState<MarketplaceProduct[]>([]);
  const simClass = product?.classFrom ?? product?.classTo ?? null;
  useEffect(() => {
    if (!product?._id || !simClass || !belowFold) { setSimilarRaw([]); return; }
    let cancelled = false;
    (async () => {
      const sameCat = product.categoryId ? await apiBrowseProducts({ categoryId: product.categoryId, classValue: simClass, limit: 16, sortBy: 'popularity' }).catch(() => null) : null;
      let list = sameCat?.data?.products ?? [];
      if (list.length < 8) {
        const anyCat = await apiBrowseProducts({ classValue: simClass, limit: 16, sortBy: 'popularity' }).catch(() => null);
        list = [...list, ...(anyCat?.data?.products ?? [])];
      }
      if (!cancelled) setSimilarRaw(list);
    })();
    return () => { cancelled = true; };
  }, [product?._id, product?.categoryId, simClass, belowFold]);

  // A product shows in only one rail, in page order: level/bought-together, Similar for Class N, this seller, related
  // (same one-product-per-section idea as the home page's dedupeInOrder).
  const seenRail = new Set<string>(product ? [product._id] : []);
  alsoBought.products.forEach(p => seenRail.add(p._id));
  const takeRail = <T extends { _id: string }>(list: T[], keep: (p: T) => boolean = () => true): T[] => {
    const out: T[] = [];
    for (const p of list) { if (!p?._id || seenRail.has(p._id) || !keep(p)) continue; seenRail.add(p._id); out.push(p); }
    return out;
  };
  const rangeKey = (p: { classFrom?: string | null; classTo?: string | null }) => `${p.classFrom ?? ''}|${p.classTo ?? ''}`;
  // Taken right after the bought-together rail, before Similar/seller/related, so it never repeats in them.
  // Admin 'hide from recommendations' listings never appear in a rail (their own page and the store page still work); low-quality ones rank last, never removed.
  const railOk = (p: { hiddenFromRecommendations?: boolean }) => p.hiddenFromRecommendations !== true;
  const lowLast = <T extends { lowQuality?: boolean }>(list: T[]): T[] => [...list.filter(p => !p.lowQuality), ...list.filter(p => p.lowQuality)];
  const alsoViewedRail = takeRail(lowLast(alsoViewedRaw), p => isValidRailProduct(p) && railOk(p)).slice(0, 8);
  // Same class range first, then the rest (stable: the API's popularity order is kept inside each group).
  const similarRail = takeRail(
    lowLast([...similarRaw].sort((a, b) => Number(rangeKey(b) === rangeKey(product ?? {})) - Number(rangeKey(a) === rangeKey(product ?? {})))),
    p => isValidRailProduct(p) && railOk(p),
  ).slice(0, 8);
  const sellerRail = takeRail(lowLast(sellerProducts), railOk);
  const relatedRail = takeRail(lowLast(relatedProducts), railOk);
  useEffect(() => {
    if (!product?._id || !belowFold) return;
    let cancelled = false;
    apiGetAlsoBought(product._id, 8)
      .then(res => { if (!cancelled) setAlsoBought(res.data ?? { basis: 'similar', products: [] }); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [product?._id, belowFold]);
  useEffect(() => {
    if (!product?._id || !belowFold) { setAlsoViewedRaw([]); return; }
    let cancelled = false;
    apiGetAlsoViewed(product._id, 12)
      .then(res => { if (!cancelled) setAlsoViewedRaw(res.data?.products ?? []); })
      .catch(() => { if (!cancelled) setAlsoViewedRaw([]); });
    return () => { cancelled = true; };
  }, [product?._id, belowFold]);

  // Seller-filled category fields (subject, format, language, …).
  const [attributes, setAttributes] = useState<ProductAttributeValue[]>([]);
  useEffect(() => {
    if (!product?._id) return;
    let cancelled = false;
    apiGetProductAttributes(product._id)
      .then(res => { if (!cancelled) setAttributes(res.data ?? []); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [product?._id]);

  function handleFollow() {
    if (!storeId || followBusy) return;
    requireAuth(async () => {
      setFollowBusy(true);
      try {
        const res = await apiFollowStore(storeId);
        setFollowing(res.data.following);
        toast.success(res.data.following ? 'Following store' : 'Unfollowed store');
      } catch (err) { toast.error(err instanceof Error ? err.message : 'Could not update follow status.'); }
      finally { setFollowBusy(false); }
    }, 'Sign in to follow this store.');
  }

  // "Ask the Seller a Question" — the closest real equivalent to a TPT-style
  // Q&A tab this backend can support today (there's no question/answer
  // schema, only Rating), so a pre-purchase question goes through the
  // existing buyer↔seller messaging system instead, opened with this exact
  // product attached as a rich product-share card so the seller has full
  // context without the buyer having to re-describe which listing it's about.
  function handleAskSeller() {
    if (!storeId || !product || askSellerBusy) return;
    requireAuth(async () => {
      setAskSellerBusy(true);
      try {
        const conv = await apiStartConversation({ storeId, productId: product._id });
        await apiSendMessage(conv._id, { type: 'product_share', productShare: { productId: product._id } });
        navigate(`/account/messages?conversation=${conv._id}`);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Could not start a conversation.');
      } finally {
        setAskSellerBusy(false);
      }
    }, 'Sign in to ask the seller a question.');
  }

  async function handleAddToCart(buyNow: boolean) {
    if (!product || !activeVariant) return;
    if (!buyNow && addedFeedback) { navigate('/cart'); return; }
    if (pendingActionRef.current) return;
    pendingActionRef.current = true;
    // Add to Cart gives feedback at once (below), so only Buy Now shows the button spinner.
    if (buyNow) setPendingAction('buy');
    try {
    // Buy Now checks out only this product and quantity and never touches the cart: the checkout page
    // reads `?buyNow=` and the server prices that one line itself. A signed-out buyer is sent to log in
    // by the checkout page and returns to this same URL.
    if (buyNow) {
      navigate(`/checkout?store=${encodeURIComponent(product.storeId ?? '')}&buyNow=${product._id}:${activeVariant._id}:${qty}`);
      return;
    }
    // Add to Cart sends the selected quantity (the API merges it into an existing line).
    // Within 3 s of adding, the same button reads "Added ✓ · View cart" and opens the cart (checked at the top).
    // addToCart shows the one "Added to cart" toast itself.
    // Optimistic: the button flips to "Added ✓ · View cart" now; a failed add flips it back (the error toast comes from addToCart).
    setAddedFeedback(true);
    const feedbackTimer = setTimeout(() => setAddedFeedback(false), 3000);
    if (!(await addToCart(product._id, activeVariant._id, isPhysical ? 'physical' : 'digital', qty))) {
      clearTimeout(feedbackTimer); setAddedFeedback(false);
    }
    } finally { pendingActionRef.current = false; setPendingAction(null); }
  }

  // Free digital resource: "Avail" gets it straight into the library (free order, no payment step) and
  // lands on the order-success page, which has the Download button. The seller only sees who availed it.
  const isFreeAvail = !!product && isDigital && displayPrice === 0;
  const { item: ownedItem } = useDeliveryFormat(isDigital && isLoggedIn && product ? product._id : '');
  // Store on holiday: the server refuses these lines too; here the buttons just say so instead of failing.
  const away = holidayBlocksType(product?.storeHoliday, isPhysical ? 'physical' : 'digital');
  const awayLabel = holidayLabel(product?.storeHoliday);
  // Signed-out shoppers can order a physical item with Cash on Delivery without an account (/checkout/guest).
  const unitNative = activeVariant ? (typeof activeVariant.campaignPrice === 'number' ? activeVariant.campaignPrice : activeVariant.price) : null;
  const guestCodCandidate = !isLoggedIn && isPhysical && !!product && !!activeVariant && stock > 0 && !away && unitNative != null && unitNative > 0;
  // Only when Cash on Delivery is actually offered for this item (store setting + platform limits); same lookup as the delivery box.
  const guestDelivery = useDeliveryInfo(guestCodCandidate && product && activeVariant ? { productId: product._id, variantId: activeVariant._id, quantity: qty } : null, guestCodCandidate);
  const canGuestCod = guestCodCandidate && !guestDelivery.loading && !(guestDelivery.info?.kind === 'physical' && guestDelivery.info.cod === false);
  function goGuestCod() {
    if (!product || !activeVariant || unitNative == null) return;
    const state: GuestCodState = {
      source: 'buyNow',
      lines: [{ productId: product._id, variantId: activeVariant._id, quantity: qty, name: product.name, image: allImages[0] ?? null, unitPrice: unitNative, currency: activeVariant.currency ?? null, storeId: product.storeId }],
    };
    navigate(GUEST_COD_PATH, { state });
  }
  // "Order on WhatsApp": shown only when the platform has a WhatsApp number set (the API says so).
  const whatsappUrl = useWhatsappOrderUrl(product && isPhysical && !away ? product._id : undefined, activeVariant?._id, qty);
  function handleAvail() {
    if (!product || !activeVariant || pendingAction) return;
    requireAuth(async () => {
      setPendingAction('buy');
      try {
        const buyNow = { productId: product._id, variantId: activeVariant._id, quantity: 1 };
        const co = await apiCreateCheckout({ storeId: product.storeId ?? '', buyNow });
        const checkoutId = co.data.checkout._id;
        const res = await apiPlaceFreeOrder({ checkoutId });
        navigate(`/order-success?checkout=${checkoutId}`, { state: { orders: res.data.orders } });
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Could not get this resource. Please try again.');
      } finally { setPendingAction(null); }
    }, 'Sign in to get this free resource.');
  }

  async function handleShare() {
    const url = window.location.href;
    if (navigator.share) {
      try { await navigator.share({ title: product?.name, url }); return; } catch { /* user cancelled */ }
    }
    try {
      await navigator.clipboard.writeText(url);
      setShareCopied(true);
      setTimeout(() => setShareCopied(false), 2000);
    } catch { /* clipboard unavailable */ }
  }

  // What a teacher or parent checks first: who it's for, what subject, what format.
  const learningDetails: { label: string; value: string }[] = product ? [
    ...(gradeLabel ? [{ label: 'Grade / level', value: gradeLabel }] : []),
    // Optional book details: a row exists only when the seller filled it in.
    ...(product.author?.trim() ? [{ label: 'Author', value: product.author.trim() }] : []),
    ...(product.originalAuthor?.trim() && product.originalAuthor.trim() !== product.author?.trim() ? [{ label: 'Original author', value: product.originalAuthor.trim() }] : []),
    ...(product.commentator?.trim() ? [{ label: 'Sharh by', value: product.commentator.trim() }] : []),
    ...(product.translator?.trim() ? [{ label: 'Translator', value: product.translator.trim() }] : []),
    ...(product.publisher?.trim() ? [{ label: 'Publisher', value: product.publisher.trim() }] : []),
    ...(product.edition?.trim() ? [{ label: 'Edition', value: product.edition.trim() }] : []),
    ...(product.pages && product.pages > 0 ? [{ label: 'Pages', value: String(product.pages) }] : []),
    ...(product.binding ? [{ label: 'Binding', value: BINDINGS.find(b => b.value === product.binding)?.label ?? '' }] : []),
    ...(product.isbn?.trim() ? [{ label: 'ISBN', value: product.isbn.trim() }] : []),
    ...(classRangeLabel(product.classFrom, product.classTo) || ageLabel(product.ageMin, product.ageMax)
      ? [{ label: 'Suitable for', value: [classRangeLabel(product.classFrom, product.classTo), ageLabel(product.ageMin, product.ageMax)].filter(Boolean).join(' · ') }] : []),
    ...(product.trust?.scholarReviewed ? [{ label: 'Content review', value: 'Scholar reviewed by Edudeen' }] : []),
    ...(ageLabel(product.trust?.ageAppropriateMin, product.trust?.ageAppropriateMax) ? [{ label: 'Age checked', value: ageLabel(product.trust?.ageAppropriateMin, product.trust?.ageAppropriateMax)! }] : []),
    ...(product.curricula?.length ? [{ label: 'Exam board', value: product.curricula.map(c => CURRICULUM_LABEL[c] ?? c).join(', ') }] : []),
    ...(subCategory ? [{ label: 'Subject area', value: subCategory.name }] : category ? [{ label: 'Subject area', value: category.name }] : []),
    ...attributes.filter(a => a.values.length).map(a => ({ label: a.label, value: a.values.join(', ') })),
    // Digital delivery facts (files / license / downloads) live in the "What you get" box above the fold;
    // they are not repeated in this chip list, only in the Details tab (via `fileDetails`).
    ...(!isDigital ? [{ label: 'Delivery', value: 'Shipped by the seller' }] : []),
  ] : [];

  const descriptionExtras = learningDetails.filter(d => !['Suitable for', 'Subject area', 'Delivery', 'Author', 'Publisher', 'Edition', 'Pages', 'Binding', 'ISBN'].includes(d.label));

  // The license the buyer has picked, if the seller offers several.
  const licenseValue = product?.digital?.licenseType
    ? (activeVariant?.options?.find(o => o.name === 'License')?.value ?? LICENSE_LABEL[product.digital.licenseType] ?? product.digital.licenseType)
    : null;
  // A whole-school licence exists for this file (as its only licence or as one of several options) and is not the one picked.
  const isSchoolValue = (v?: string) => !!v && /school/i.test(v);
  const schoolLicenceOffered = !!product && isDigital && (
    product.digital?.licenseType === 'school' || variants.some(v => v.options?.some(o => o.name === 'License' && isSchoolValue(o.value)))
  );
  const schoolLicencePicked = product?.digital?.licenseType === 'school' || isSchoolValue(licenseValue ?? undefined);
  const licenseKey = product?.digital?.licenseType ? licenseKeyOf(licenseValue ?? undefined, product.digital.licenseType) : '';
  const fileDetails: { label: string; value: string }[] = product && isDigital ? [
    ...(product.digital?.fileCount ? [{ label: 'Files', value: `${product.digital.fileCount} file${product.digital.fileCount > 1 ? 's' : ''}` }] : []),
    ...(licenseValue ? [{ label: 'License', value: licenseValue }] : []),
    ...(product.digital?.downloadLimit && !isCourse ? [{ label: 'Downloads', value: product.digital.downloadLimit === 'unlimited' ? 'Unlimited' : `${product.digital.downloadLimit} times` }] : []),
  ] : [];

  const specs: { label: string; value: string }[] = product ? [
    { label: 'Product Type', value: typeLabel },
    ...learningDetails.filter(d => d.label !== 'Delivery'),
    ...fileDetails,
    ...(activeVariant?.sku ? [{ label: 'SKU', value: activeVariant.sku }] : []),
    ...(activeVariant?.options ?? []).map(o => ({ label: o.name, value: o.value })),
    ...(activeVariant?.shippingWeight ? [{ label: 'Weight', value: activeVariant.shippingWeight }] : []),
  ].filter(r => String(r.value ?? '').trim() !== '') : []; // a spec row with no value is never shown

  if (notFound) return <NotFoundPage />;

  return (
    <div className="min-h-screen bg-cream" {...swipeHandlers}>
      <BuyerNavbar />

      {loading && <DetailSkeleton />}

      {!loading && error && (
        <div className="px-4 md:px-10 py-[60px] text-center">
          <p className="text-[15px] text-error mb-4">{error}</p>
          <div className="flex items-center justify-center gap-2">
            <Button variant="outline" onClick={refetch}>Try again</Button>
            <Button variant="secondary" to={'/'}>Back to resources</Button>
          </div>
        </div>
      )}

      {!loading && product && (
        <main className="px-4 md:px-6 lg:px-10 py-6 md:py-8 pb-[92px] lg:pb-8">
          <Breadcrumb className="mb-4" items={[
            { label: 'Home', path: '/' },
            ...(category ? [{ label: category.name, path: categoryPath(category) }] : []),
            ...(subCategory ? [{ label: subCategory.name, path: categoryPath(subCategory) }] : []),
            { label: product.name },
          ]} />

          {/* Edudeen's own banner for product pages (Admin → Banners → Product Page Banner). Renders nothing until one is published. */}
          <PlacementBanner placement="productPage" className="mb-6 sm:!aspect-[4/1] lg:!aspect-[6/1]" />

          {/* ── Gallery + Purchase panel ─────────────────────────────────────── */}
          <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,380px)_minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,460px)_minmax(0,1fr)_320px] gap-6 items-start min-w-0 mb-8">
            {/* Left: pictures (sticky, Amazon style) */}
            <div className="min-w-0 lg:sticky lg:top-20">
              <ImageGallery key={activeVariant?.images?.length ? activeVariant._id : 'product'} images={allImages} name={product.name} video={product.video ?? null} samplePages={product.samplePages ?? []} />
            </div>

            {/* Centre: title, price, what you get, options, facts, reviews */}
            <div className="min-w-0 flex flex-col gap-4">
              <div>
                  <div className="flex items-center justify-between gap-2 mb-3 flex-wrap">
                    <Badge color="orange">{typeLabel}</Badge>
                    {/* Discount/campaign badges grouped on the opposite corner
                        from the type badge — mirrors ProductCard.tsx's grid
                        card corner layout instead of bunching everything together. */}
                    <div className="flex items-center gap-2 flex-wrap">
                      {memberShown == null && pctOffShown != null && pctOffShown > 0 && !product.activeCampaign && <Badge color="red">-{pctOffShown}% OFF</Badge>}
                      {product.activeCampaign && (
                        <span
                          title={`${product.activeCampaign.name} — ends ${localeDate(new Date(product.activeCampaign.endDate), { day: 'numeric', month: 'short', year: 'numeric' })}`}
                          className="flex items-center gap-1 rounded-full bg-gradient-to-r from-brand-orange to-[#66AD36] px-2.5 py-[3px] text-[12px] font-bold text-white"
                        >
                          <Zap size={10} className="fill-white shrink-0" />
                          {product.activeCampaign.discountType && product.activeCampaign.discountValue != null
                            ? (product.activeCampaign.discountType === 'percentage'
                                ? `${product.activeCampaign.discountValue}% OFF`
                                : `${formatPrice(convert(product.activeCampaign.discountValue, product.activeCampaign.currency ?? 'USD'), displayCurrency)} OFF`)
                            : product.activeCampaign.name}
                        </span>
                      )}
                      {product.activeCampaign?.earlyAccess && <EarlyAccessChip startDate={product.activeCampaign.startDate} />}
                    </div>
                  </div>
                  <h1 className="text-[22px] font-bold text-carbon mb-2 leading-[1.3] break-words">
                    {lang === 'ur' && product.nameUr ? product.nameUr : product.name}
                  </h1>
                  <p className="text-[13px] text-slate mb-4 flex items-center gap-x-2 gap-y-1 flex-wrap">
                    {/* "Sold by" prefers the store/brand name (what a buyer is
                        actually shopping from) over the individual seller's
                        personal account name — falls back to sellerName only
                        if the store lookup hasn't resolved (or has no name). */}
                    {(storeData?.name ?? product.storeName ?? product.sellerName) && (
                      <>by {product.storeSlug
                        ? <Link to={getStorePagePath(product.storeSlug)} className="text-inherit no-underline hover:underline">{storeData?.name ?? product.storeName ?? product.sellerName}</Link>
                        : (storeData?.name ?? product.storeName ?? product.sellerName)}</>
                    )}
                    {(product.totalRatings ?? 0) > 0 && product.averageRating > 0 && (
                      <a
                        href="#reviews"
                        onClick={e => { e.preventDefault(); document.getElementById('reviews')?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}
                        className="flex items-center gap-[3px] cursor-pointer text-inherit no-underline hover:underline"
                      >
                        • <Star size={11} className="text-brand-orange fill-brand-orange" />
                        {product.averageRating.toFixed(1)} ({product.totalRatings} {product.totalRatings === 1 ? 'review' : 'reviews'})
                      </a>
                    )}
                    {product.purchaseCount > 0 && <span className="text-slate">• {product.purchaseCount} {isFreeAvail ? 'enrolled' : 'sold'}</span>}
                    {product.isBestseller && <span className="inline-flex items-center gap-[3px] text-[12px] font-bold text-white bg-brand-deep-orange px-[6px] py-[2px] rounded-md"><Flame size={10} aria-hidden /> Bestseller</span>}
                  </p>

                  {/* Price */}
                  <div className="rounded-xl border border-bone bg-cream/60 px-4 py-3 mb-4">
                  {memberShown != null && displayPrice != null ? (
                    <>
                      <div className="flex items-baseline gap-[10px] mb-1">
                        <span className="text-[30px] font-extrabold text-[#8a6100] tracking-[-0.5px]">{formatPrice(memberShown, displayCurrency)}</span>
                        {(memberList ?? displayPrice) > memberShown && (
                          <span className="text-[14px] text-slate line-through">{formatPrice((memberList ?? displayPrice), displayCurrency)}</span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 flex-wrap mb-2">
                        <PremiumChip percent={activeVariant?.premiumDiscountPercent} seller={activeVariant?.premiumSellerPercent} platform={activeVariant?.premiumPlatformPercent} />
<span className="text-[12px] text-slate">{`You save ${formatPrice(((memberList ?? displayPrice) - memberShown), displayCurrency)}`}</span>
                      </div>
                      {memberList != null && displayPrice < memberList && (
                        <p className="text-[12px] text-slate/80 mb-2 mt-0" title="A seller's regular sale is not combined with the Premium price">
                          {`Regular sale price ${formatPrice(displayPrice, displayCurrency)} - not for Premium members`}
                        </p>
                      )}
                    </>
                  ) : (
                    <>
                      <div className="flex items-baseline gap-[10px] mb-1">
                        <span className="text-[30px] font-extrabold text-carbon tracking-[-0.5px]">
                          {displayPrice === 0 ? t('Free') : displayPrice != null ? `${formatPrice(displayPrice, displayCurrency)}` : '—'}
                        </span>
                        {displayCompareAt != null && displayPrice != null && displayCompareAt > displayPrice && (
                          <span className="text-[14px] text-slate line-through">{formatPrice(displayCompareAt, displayCurrency)}</span>
                        )}
                      </div>
                      <PremiumTeaser percent={product.premiumPercent} seller={product.premiumSellerPercent} platform={product.premiumPlatformPercent} link className="mb-2" />
                      {product.publicCoupon && (
                        <p className="mb-2 inline-flex items-center rounded-md bg-[#E3F4EA] px-2.5 py-1 text-[12.5px] font-semibold text-[#1E7A3C]">
                          Coupon: {product.publicCoupon.percent}% off · code {product.publicCoupon.code}
                        </p>
                      )}
                    </>
                  )}
                  {displayPrice !== 0 && (
                    <p className="text-[12px] text-slate mb-0 mt-2 pt-2 border-t border-bone">
                      {isPhysical ? (returnWindowText ?? 'Refund can be requested after delivery.') : isCourse ? 'You can request a refund for this course; the seller reviews every request.' : 'Refund if you have not downloaded the file, or if a broken file is not fixed.'}{' '}
                      <Link to="/returns" className="font-semibold text-brand-royal underline">Returns policy</Link>
                    </p>
                  )}
                  {activeVariant?.subscriberPrice != null && (
                    <p className="text-[12px] font-semibold text-brand-orange mb-2">
                      Members pay {formatPrice(convert(activeVariant.subscriberPrice, activeVariant.currency), displayCurrency)} — save {activeVariant.discountPercent}%
                    </p>
                  )}
                  </div>
              </div>
                  {/* What you get — the one place digital files / format / license / download facts are shown above the fold. */}
                  {isDigital && format === 'download' && (fileDetails.length > 0 || (product.digital?.fileFormats?.length ?? 0) > 0) && (() => {
                    const formats = product.digital?.fileFormats ?? [];
                    const printable = formats.some(f => PRINTABLE_FORMATS.includes(f));
                    const fileCount = product.digital?.fileCount ?? 0;
                    const dlLimit = product.digital?.downloadLimit;
                    return (
                      <div className="rounded-xl border border-bone bg-cream/60 px-4 py-3 mb-3">
                        <p className="text-[12px] font-bold uppercase tracking-[0.06em] text-slate mb-2">{t('What you get')}</p>
                        <ul className="flex flex-col gap-[6px] text-[12.5px] text-charcoal">
                          {(formats.length > 0 || fileCount > 0) && (
                            <li className="flex items-start gap-2">
                              <FileText size={13} className="text-brand-orange mt-[2px] shrink-0" />
                              <span>
                                {formats.length > 0 && <span className="font-semibold">{formats.join(' · ')}</span>}
                                {fileCount > 0 && <span className="text-slate">{formats.length > 0 ? ' · ' : ''}{fileCount} {fileCount > 1 ? t('files') : t('file')}</span>}
                                {!!product.digital?.pageCount && <span className="text-slate"> · {product.digital.pageCount} {product.digital.pageCount > 1 ? t('pages') : t('page')}</span>}
                                {!!product.digital?.fileSizeTotal && product.digital.fileSizeTotal > 0 && <span className="text-slate" translate="no"> · {formatFileSize(product.digital.fileSizeTotal)}</span>}
                              </span>
                            </li>
                          )}
                          {printable && (
                            <li className="flex items-start gap-2">
                              <CheckCircle size={13} className="text-success mt-[2px] shrink-0" /> <span>{t('Printable')}</span>
                            </li>
                          )}
                          {licenseValue && (
                            <li className="flex items-start gap-2">
                              <ShieldCheck size={13} className="text-brand-orange mt-[2px] shrink-0" />
                              <span>
                                <span className="font-semibold">{licenseValue}</span>
                                {LICENSE_MEANING[licenseKey] && <span className="text-slate"> — {t(LICENSE_MEANING[licenseKey])}</span>}
                                {!isCourse && LICENSE_RULES[licenseKey] && (
                                  // key: opens by default on desktop, stays closed on phones.
                                  <details key={isDesktop ? 'wide' : 'narrow'} open={isDesktop} className="mt-1">
                                    <summary className="cursor-pointer text-brand-royal font-semibold min-h-11 lg:min-h-0 inline-flex items-center">{t('What this licence allows')}</summary>
                                    <span className="block mt-1">
                                      <span className="block font-semibold">{t('You can')}</span>
                                      {LICENSE_RULES[licenseKey].can.map(line => (
                                        <span key={line} className="flex items-start gap-1.5"><Check size={12} className="text-success mt-[3px] shrink-0" /><span>{t(line)}</span></span>
                                      ))}
                                      <span className="block font-semibold mt-1">{t('You cannot')}</span>
                                      {LICENSE_RULES[licenseKey].cannot.map(line => (
                                        <span key={line} className="flex items-start gap-1.5"><X size={12} className="text-error mt-[3px] shrink-0" /><span>{t(line)}</span></span>
                                      ))}
                                    </span>
                                  </details>
                                )}
                              </span>
                            </li>
                          )}
                          {schoolLicenceOffered && !schoolLicencePicked && (
                            <li className="flex items-start gap-2">
                              <ShieldCheck size={13} className="text-success mt-[2px] shrink-0" />
                              <span>{t('Whole-school licence available for schools and institutes')}</span>
                            </li>
                          )}
                          <li className="flex items-start gap-2">
                            <Download size={13} className="text-brand-orange mt-[2px] shrink-0" />
                            <span>{t('Instant download')}{dlLimit ? <span className="text-slate"> · {dlLimit === 'unlimited' ? t('Unlimited downloads') : `${dlLimit} ${t('downloads')}`}</span> : null}</span>
                          </li>
                        </ul>
                      </div>
                    );
                  })()}
              <VariantSelector variants={variants} selected={activeVariant} onSelect={setSelectedVariant} isDigital={isDigital} />
              <div className="hidden lg:block">
                <ProductFacts product={product} subject={subCategory?.name ?? category?.name ?? null} className="" />
              </div>
              {isDesktop && product.bookType && product.originalTitle && product.originalAuthor && <VersionsTable productId={product._id} />}
              {isDesktop && product.series && <SeriesTable productId={product._id} currentId={product._id} />}
              {isDesktop && (
                <ReviewsCard innerRef={belowRef} show={belowFold} productId={product._id} storeName={storeData?.name ?? product.storeName ?? product.sellerName} canReview={product.canReview} />
              )}
            </div>

            {/* Right: buy box (sticky) */}
            <div className="lg:sticky lg:top-20 min-w-0">
              <Card padding="none">
                <div className="px-5 pt-5 pb-0">
                  {/* Stock / delivery status */}
                  {!ownedItem && <div className={clsx(
                    'inline-flex w-fit items-center gap-[6px] rounded-full border px-3 py-[6px] mb-3 text-[12px] font-semibold',
                    stock <= 0 ? 'border-[#fecdd3] bg-[#fff0f5] text-error'
                      : stock <= 5 ? 'border-amber-200 bg-amber-50 text-amber-600'
                      : 'border-[#cfeeda] bg-success-bg text-success',
                  )}>
                    <CheckCircle size={13} />
                    {stock <= 0 ? 'Out of stock' : isCourse ? 'Available — start learning right after enrolling' : isDigital ? t('Available — instant delivery') : stock <= 5 ? `Only ${stock} left in stock` : 'In stock'}
                  </div>}

                  <DeliveryBuyBox productId={product._id} variantId={activeVariant?._id} quantity={qty} isPhysical={isPhysical} isCourse={isCourse} isFree={isFreeAvail} />
                  <div className="mb-3 empty:hidden"><AlsoInBundleLine productId={product._id} /></div>

                  {isDigital && product.digital?.previewAvailable && (
                    <div className="flex gap-2 mb-3">
                      {product.digital?.previewAvailable && (
                        <Button
                          variant="outline" size="md" fullWidth className="justify-center flex-1"
                          onClick={() => { setPreviewOpen(true); loadPreview(); }}
                        >
                          <Eye size={14} className="inline align-middle me-[6px]" /> {t('Preview')}
                        </Button>
                      )}
                    </div>
                  )}
                  {isDigital && !isCourse && !!product.practice && product.practice.count > 0 && (ownedItem || product.practice.previewCount > 0) && (
                    <div className="rounded-xl border border-bone bg-cream/60 px-4 py-3 mb-3">
                      <p className="flex items-center gap-2 text-[13px] font-semibold text-carbon m-0">
                        <ClipboardList size={14} className="text-brand-orange shrink-0" /> {t('Online practice included')}
                      </p>
                      <p className="text-[12.5px] text-slate mt-1 mb-2">
                        {ownedItem
                          ? <>{product.practice.count} <span>{t('questions to practise, marked instantly.')}</span></>
                          : <>{product.practice.count} <span>{t('questions to practise.')}</span> {product.practice.previewCount} <span>{t('are free to try.')}</span></>}
                      </p>
                      <Link to={`/practice/${product.slug ?? product._id}`} className="inline-flex min-h-[44px] items-center justify-center w-full rounded-lg border border-brand-royal px-3 text-[13.5px] font-semibold text-brand-royal no-underline hover:bg-brand-pale-orange">
                        {ownedItem ? t('Start practice') : t('Try free preview')}
                      </Link>
                    </div>
                  )}
                  {!isDigital && stock > 0 && (
                    <div className="flex items-center justify-between mb-4">
                      <span className="text-[12px] font-semibold text-charcoal">Quantity</span>
                      <QuantityStepper qty={qty} max={Math.min(stock, 99)} onChange={setQty} />
                    </div>
                  )}

                  {/* Buttons (hidden when the buyer already owns this free/digital item: the API rejects a second order too) */}
                  {ownedItem && (
                    <div className="mb-6 rounded-xl border border-[#a3d9b5] bg-[#e3f4ea] p-3 text-[13px] text-[#1a6b35]">
                      <p className="font-bold">Already in your library</p>
                      <Link to={isCourse ? `/course/${ownedItem.slug ?? product._id}` : '/account/downloads'} className="inline-flex min-h-[44px] items-center font-semibold text-brand-royal underline">
                        {isCourse ? 'Start learning' : 'Open My Library'}
                      </Link>
                    </div>
                  )}
                  <div className={`flex flex-col gap-[10px] mb-6${ownedItem ? ' hidden' : ''}`}>
                    <Button
                      variant="primary" size="lg" fullWidth className="justify-center"
                      disabled={stock <= 0 || away || !!pendingAction} loading={pendingAction === 'buy'}
                      title={away ? awayLabel : undefined}
                      onClick={() => (isFreeAvail ? handleAvail() : handleAddToCart(true))}
                    >
                      {away ? <AwayText holiday={product?.storeHoliday} /> : stock <= 0 ? t('Out of Stock') : isFreeAvail && isCourse ? <>Enroll for free</> : isFreeAvail ? <><Download size={14} className="inline align-middle me-[6px]" />{t('Avail for free')}</> : <>{isCourse ? 'Enroll now' : t('Buy Now')} <ArrowRight size={14} className="inline align-middle ms-[6px]" />{(memberShown ?? displayPrice) != null ? ` ${formatPrice(((memberShown ?? displayPrice)! * qty), displayCurrency)}` : ''}</>}
                    </Button>
                    {canGuestCod && (
                      <Button variant="outline" size="md" fullWidth className="justify-center" disabled={!!pendingAction} onClick={goGuestCod} title="No account needed: pay in cash when it arrives">
                        <Truck size={14} /> Buy now – Cash on Delivery
                      </Button>
                    )}
                    {whatsappUrl && stock > 0 && (
                      <a
                        href={whatsappUrl} target="_blank" rel="noopener noreferrer"
                        className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-[#1fa855] bg-[#25d366] px-[18px] py-[10px] text-[13px] font-semibold text-white transition-opacity hover:opacity-90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
                      >
                        <MessageCircle size={14} aria-hidden /> Order on WhatsApp
                      </a>
                    )}
                    <div className="flex gap-2">
                      <Button
                        variant="secondary" size="md" fullWidth className="justify-center flex-1"
                        disabled={stock <= 0 || away || !!pendingAction} loading={pendingAction === 'cart'}
                        title={away ? awayLabel : undefined}
                        onClick={() => handleAddToCart(false)}
                      >
                        {away ? <AwayText holiday={product?.storeHoliday} /> : stock <= 0 ? t('Out of Stock') : addedFeedback ? t('Added ✓ · View cart') : <><ShoppingCart size={14} /> {t('Add to Cart')}</>}
                      </Button>
                      {product && activeVariant && (() => {
                        const wishlisted = isWishlisted(product._id, activeVariant._id);
                        const busy = wishlisting === activeVariant._id;
                        return (
                          <button
                            onClick={() => toggleWishlist(product._id, activeVariant._id)}
                            disabled={busy}
                            title={wishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
                            aria-label={wishlisted ? 'Remove from wishlist' : 'Save to wishlist'}
                            className={clsx(
                              'w-10 flex-shrink-0 rounded-[10px] flex items-center justify-center transition-all duration-150 border-[1.5px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange',
                              wishlisted ? 'border-[#fecdd3] bg-[#fff0f5]' : 'border-bone bg-white',
                              busy ? 'cursor-wait' : 'cursor-pointer',
                            )}
                          >
                            <Heart size={16} className={clsx('transition-[color,fill] duration-150', wishlisted ? 'text-[#e11d48] fill-[#e11d48]' : 'text-slate fill-none')} />
                          </button>
                        );
                      })()}
                      <button
                        onClick={handleShare}
                        title="Share this listing"
                        aria-label="Share this listing"
                        className="w-10 flex-shrink-0 rounded-[10px] flex items-center justify-center border-[1.5px] border-bone bg-white cursor-pointer text-slate hover:text-brand-orange hover:border-brand-orange/40 transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
                      >
                        {shareCopied ? <Link2 size={15} className="text-success" /> : <Share2 size={15} />}
                      </button>
                    </div>
                    {storeId && (
                      <button
                        onClick={handleAskSeller}
                        disabled={askSellerBusy}
                        className="flex items-center justify-center gap-[6px] py-2 text-[12.5px] font-medium text-slate hover:text-brand-orange transition-colors cursor-pointer bg-transparent border-none disabled:opacity-60"
                      >
                        {askSellerBusy ? <Loader2 size={13} className="animate-spin" /> : <MessageCircle size={13} />}
                        {t('Ask the seller a question')}
                      </button>
                    )}
                    {product?._id && <ReportResourceButton productId={product._id} />}
                  </div>

                  {/* Trust row */}
                  <div className="rounded-xl border border-bone bg-cream/60 px-4 py-3 mb-4 grid grid-cols-1 gap-3">
                    <div className="flex items-center gap-[8px] min-w-0">
                      <div className="w-8 h-8 rounded-full bg-white border border-bone flex items-center justify-center shrink-0">
                        <ShieldCheck size={14} className="text-brand-orange" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[12px] font-semibold text-charcoal leading-tight">{isFreeAvail ? 'Free resource' : t('Secure checkout')}</p>
                        <p className="text-[12px] text-slate mt-[1px] leading-snug">{isFreeAvail ? 'No payment needed' : t('Pay safely through Edudeen')}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-[8px] min-w-0">
                      <div className="w-8 h-8 rounded-full bg-white border border-bone flex items-center justify-center shrink-0">
                        <Truck size={14} className="text-brand-orange" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-[12px] font-semibold text-charcoal leading-tight">{isCourse ? 'Learn online' : isDigital ? t('Instant delivery') : t('Shipped by the seller')}</p>
                        <p className="text-[12px] text-slate mt-[1px] leading-snug">{isCourse ? (isFreeAvail ? 'Start from My Library right after enrolling' : 'Start from My Library right after payment') : isDigital ? (isFreeAvail ? 'Download right after you get it' : t('Download right after purchase')) : t('Track it from My Orders')}</p>
                      </div>
                    </div>
                  </div>
                </div>
              </Card>
            </div>
          </div>

          <div className="lg:hidden">
            <ProductFacts product={product} subject={subCategory?.name ?? category?.name ?? null} />
          </div>

          {product && <CourseInfo product={product} />}
          {product && <BundleOffer productId={product._id} />}

          {/* ── Description / Specifications / Seller / Shipping tabs ──────────── */}
            <div className="bg-white rounded-2xl border border-bone overflow-hidden mb-6">
              <TabBar
                className="px-3"
                dense
                tabs={[
                  { id: 'description', label: t('Description'), icon: <FileText size={12} /> },
                  { id: 'specs', label: t('Details'), icon: <ClipboardList size={12} /> },
                  { id: 'questions', label: answeredCount ? `${t('Questions')} (${answeredCount})` : t('Questions'), icon: <MessageCircleQuestion size={12} /> },
                  { id: 'seller', label: t('Seller'), icon: <StoreIcon size={12} /> },
                  { id: 'shipping', label: isDigital ? t('Delivery') : t('Shipping'), icon: <Truck size={12} /> },
                ]}
                active={activeTab}
                onChange={setActiveTab}
              />

              <div className="p-6">
                {activeTab === 'description' && (
                  <div>
                    {/* Class / Subject / Delivery are already in the facts row and buy box — not repeated here. */}
                    {descriptionExtras.length > 0 && (
                      <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-3 rounded-xl border border-bone bg-cream/60 px-4 py-3 mb-5">
                        {descriptionExtras.map(d => (
                          <div key={d.label} className="min-w-0">
                            <dt className="text-[12px] font-semibold uppercase tracking-[0.06em] text-slate">{t(d.label)}</dt>
                            <dd className="text-[13px] font-semibold text-carbon mt-[2px] break-words">{d.value}</dd>
                          </div>
                        ))}
                      </dl>
                    )}
                    <ProductDescription text={(lang === 'ur' && product.descriptionUr) || product.description || t('No description available.')} className="mb-1" />
                    {(product.descriptionImages?.length ?? 0) > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-5 max-w-[760px]">
                        {product.descriptionImages!.map((src, i) => (
                          <a key={src + i} href={src} target="_blank" rel="noopener noreferrer" className="block rounded-xl border border-bone bg-[#f4f6f7] overflow-hidden">
                            <img src={src} alt={`${product.name} - ${i + 1}`} loading="lazy" decoding="async" className="w-full max-h-[420px] object-contain" />
                          </a>
                        ))}
                      </div>
                    )}
                    {(product.tags?.length ?? 0) > 0 && (
                      <div className="flex flex-wrap gap-[6px]">
                        {product.tags!.map(tag => (
                          <span key={tag} className="flex items-center gap-1 text-[12px] px-[9px] py-[3px] rounded-full bg-cream text-slate border border-bone">
                            <Tag size={9} /> {tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'specs' && (
                  <dl className="flex flex-col gap-y-3">
                    {specs.map(s => (
                      <div key={s.label} className="flex items-center justify-between border-b border-bone pb-2">
                        <dt className="text-[12px] text-slate">{s.label}</dt>
                        <dd className="text-[12.5px] font-medium text-charcoal capitalize">{s.value}</dd>
                      </div>
                    ))}
                  </dl>
                )}

                {/* Kept mounted so the tab label can show the answered count. */}
                <div hidden={activeTab !== 'questions'}>
                  <ProductQuestions productId={product._id} onCount={setAnsweredCount} />
                </div>

                {activeTab === 'seller' && (
                  <div>
                    <CoverImage src={storeData?.coverImage} className="h-[100px] -mx-6 -mt-6" />
                    <div className="relative flex items-start gap-[14px] mb-5 flex-wrap -mt-8">
                      <SellerLogoAvatar logo={storeData?.logo ?? product.storeLogo} name={storeData?.name ?? product.storeName ?? product.sellerName ?? 'Unknown Seller'} />
                      <div className="flex-1 min-w-0 pt-8">
                        <div className="flex items-center gap-[6px] flex-wrap">
                          <span className="text-[16px] font-bold text-carbon">{storeData?.name ?? product.storeName ?? product.sellerName ?? 'Unknown Seller'}</span>
                          {storeData?.badges?.includes('verified') && (
                            <Badge color="green" size="sm"><ShieldCheck size={11} /> Verified Seller</Badge>
                          )}
                          {storeData?.badges?.includes('top_seller') && (
                            <Badge color="orange" size="sm"><Award size={11} /> Top Seller</Badge>
                          )}
                          {storeData?.badges?.includes('featured') && (
                            <Badge color="blue" size="sm"><Sparkles size={11} /> Featured</Badge>
                          )}
                        </div>
                        <div className="flex items-center gap-1 mt-[4px]">
                          <Star size={12} className="text-brand-orange fill-brand-orange" />
                          <span className="text-[12px] font-semibold text-charcoal">
                            {(storeData?.averageRating ?? product.averageRating ?? 0).toFixed(1)}
                          </span>
                          <span className="text-[12px] text-slate">
                            ({storeData?.reviewCount ?? product.totalRatings ?? 0} {(storeData?.reviewCount ?? product.totalRatings ?? 0) === 1 ? 'review' : 'reviews'})
                          </span>
                        </div>
                        {storeData?.description && (
                          <p className="text-[12px] text-slate mt-[6px] leading-[1.6] line-clamp-2">{storeData.description}</p>
                        )}
                      </div>
                      <div className="flex gap-2 shrink-0 pt-8">
                        <Button variant="secondary" size="sm" disabled={!product.storeSlug} onClick={() => product.storeSlug && (navigate(getStorePagePath(product.storeSlug)))}>
                          Visit Store <ArrowRight size={13} className="inline align-middle ms-1" />
                        </Button>
                        {storeId && (
                          <Button
                            variant={following ? 'ghost' : 'outline'} size="sm"
                            loading={followBusy} onClick={handleFollow}
                          >
                            {following ? <><UserCheck size={13} /> Following</> : <><UserPlus size={13} /> Follow</>}
                          </Button>
                        )}
                      </div>
                    </div>

                    {hasEducatorProfile(storeData?.educatorProfile) && (
                      <div className="mb-5">
                        <EducatorCard compact profile={storeData.educatorProfile} verified={(storeData.badges ?? []).includes('verified_educator')} name={storeData.name ?? product.sellerName ?? 'Seller'} />
                      </div>
                    )}
                    <div className="grid grid-cols-3 gap-2 mb-5">
                      <div className="rounded-xl bg-cream border border-bone p-3 text-center">
                        <Users size={14} className="text-brand-orange mx-auto mb-1" />
                        <p className="text-[13px] font-bold text-carbon leading-none">{storeData?.followersCount ?? 0}</p>
                        <p className="text-[12px] text-slate mt-[3px]">Followers</p>
                      </div>
                      <div className="rounded-xl bg-cream border border-bone p-3 text-center">
                        <Package size={14} className="text-brand-orange mx-auto mb-1" />
                        <p className="text-[13px] font-bold text-carbon leading-none">{sellerProductsTotal || sellerProducts.length}</p>
                        <p className="text-[12px] text-slate mt-[3px]">Products</p>
                      </div>
                      <div className="rounded-xl bg-cream border border-bone p-3 text-center">
                        <Calendar size={14} className="text-brand-orange mx-auto mb-1" />
                        <p className="text-[13px] font-bold text-carbon leading-none">
                          {storeData?.createdAt ? localeDate(new Date(storeData.createdAt), { month: 'short', year: 'numeric' }) : '—'}
                        </p>
                        <p className="text-[12px] text-slate mt-[3px]">Joined</p>
                      </div>
                    </div>
                    <div className="mt-4 flex flex-col gap-2 text-[12.5px] text-charcoal">
                      {responseTimeLabel(storeData?.responseStats) && (
                        <p className="flex items-center gap-2"><Clock size={14} className="text-brand-orange shrink-0" />{responseTimeLabel(storeData?.responseStats)}</p>
                      )}
                      <div>
                        <p className="flex items-center gap-2"><RotateCcw size={14} className="text-brand-orange shrink-0" />{policySummary.line}</p>
                        <button type="button" onClick={() => setShowPolicy(v => !v)} aria-expanded={showPolicy} className="text-[12px] text-brand-orange font-semibold mt-1 ms-6">
                          Policy {showPolicy ? '▲' : '▼'}
                        </button>
                        {showPolicy && (
                          <ul className="mt-1 ms-6 list-disc ps-4 text-[12px] text-slate leading-[1.6]">
                            {policySummary.detail.map(d => <li key={d}>{d}</li>)}
                          </ul>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'shipping' && (
                  <div className="flex flex-col gap-4">
                    {!isDigital && (
                      <div className="flex gap-3 items-start">
                        <div className="w-8 h-8 rounded-lg bg-brand-pale-orange flex items-center justify-center flex-shrink-0">
                          <Truck size={15} className="text-brand-orange" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-[12px] text-charcoal mb-[2px]">Delivery promise</div>
                          <DeliveryTabSummary productId={product._id} variantId={activeVariant?._id} quantity={qty} />
                        </div>
                      </div>
                    )}
                    {!isDigital && <ShippingZonesSummary />}
                    {[
                      ...(isDigital
                        ? [isCourse ? { Icon: Download, label: 'Online access', value: isFreeAvail ? 'Start learning from My Library right after enrolling. No shipping.' : 'Start learning from My Library right after payment. No shipping.' }
                          : { Icon: Download, label: 'Instant Digital Delivery', value: 'Download link available immediately after purchase' }]
                        : []),
                      ...(!isDigital && returnWindowText ? [{ Icon: RotateCcw, label: 'Returns', value: returnWindowText }] : []),
                      isDigital
                        ? { Icon: Package, label: 'Delivered online', value: `Delivered online by ${storeData?.name ?? product.storeName ?? product.sellerName ?? 'the store'}` }
                        : { Icon: Package, label: 'Seller Fulfilled', value: `Sold and shipped by ${storeData?.name ?? product.storeName ?? product.sellerName ?? 'the store'}` },
                    ].map(row => (
                      <div key={row.label} className="flex gap-3 items-start">
                        <div className="w-8 h-8 rounded-lg bg-brand-pale-orange flex items-center justify-center flex-shrink-0">
                          <row.Icon size={15} className="text-brand-orange" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="font-semibold text-[12px] text-charcoal mb-[2px]">{row.label}</div>
                          <div className="text-[12px] text-slate break-words leading-[1.55]">{row.value}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

          {/* ── Reviews ────────────────────────────────────────────────────────── */}
          {/* Desktop: the reviews card lives under the gallery (above). Phones/tablets: here, after the tabs. */}
          {!isDesktop && product.bookType && product.originalTitle && product.originalAuthor && <div className="mb-6"><VersionsTable productId={product._id} /></div>}
          {!isDesktop && product.series && <div className="mb-6"><SeriesTable productId={product._id} currentId={product._id} /></div>}
          {!isDesktop && (
            <ReviewsCard innerRef={belowRef} show={belowFold} productId={product._id} storeName={storeData?.name ?? product.storeName ?? product.sellerName} canReview={product.canReview} className="mb-6" />
          )}

          {/* ── Bought together ──────────────────────────────────────────────── */}
          {alsoBought.basis === 'bought_together' && activeVariant && (() => {
            const toItem = (p: { _id: string; name: string; images?: string[]; type?: string }, v: typeof activeVariant): PickerItem => ({
              productId: p._id, variantId: v._id, type: p.type === 'physical' ? 'physical' : 'digital', name: p.name, image: p.images?.[0] ?? null,
              price: v.price, currency: v.currency, inStock: !!v.unlimitedStock || v.stock > 0,
            });
            const items: PickerItem[] = [toItem(product, activeVariant)];
            for (const p of alsoBought.products.slice(0, 3)) {
              const dv = (p.variants ?? []).find(v => v.isDefault) ?? p.variants?.[0];
              if (dv) items.push(toItem(p, dv));
            }
            return <BuyTogetherPicker items={items} />;
          })()}
          {alsoBought.products.length > 0 && (
            <ProductRail title={alsoBought.basis === 'bought_together' ? t('Teachers who bought this also bought') : alsoBought.basis === 'same_level' && gradeLabel ? `More for ${gradeLabel}` : t('More in this category')}>
              {alsoBought.products.map(p => {
                const dv = (p.variants ?? []).find(v => v.isDefault) ?? p.variants?.[0];
                return (
                  <RelatedCard
                    key={p._id} id={p.slug} name={p.name} image={p.images?.[0] ?? null}
                    price={dv?.price ?? null} compareAtPrice={dv?.compareAtPrice ?? null} currency={dv?.currency}
                    premiumPrice={dv?.premiumPrice ?? null} premiumPercent={p.premiumPercent} premiumList={dv?.listPrice ?? null} memberPercent={dv?.premiumDiscountPercent} premiumSeller={p.premiumSellerPercent} premiumPlatform={p.premiumPlatformPercent}
                    rating={p.averageRating} reviewCount={p.totalRatings} sold={p.purchaseCount}
                    onClick={slug => navigate(`/product/${slug}`)}
                  />
                );
              })}
            </ProductRail>
          )}

          {/* ── Students also viewed (co-viewed; hidden when there is no data) ── */}
          {alsoViewedRail.length > 0 && (
            <ProductRail title={t('Students also viewed')}>
              {alsoViewedRail.map(p => {
                const dv = (p.variants ?? []).find(v => v.isDefault) ?? p.variants?.[0];
                return (
                  <RelatedCard
                    key={p._id} id={p.slug} name={p.name} image={p.images?.[0] ?? null}
                    price={dv?.price ?? null} compareAtPrice={dv?.compareAtPrice ?? null} currency={dv?.currency}
                    premiumPrice={dv?.premiumPrice ?? null} premiumPercent={p.premiumPercent} premiumList={dv?.listPrice ?? null} memberPercent={dv?.premiumDiscountPercent} premiumSeller={p.premiumSellerPercent} premiumPlatform={p.premiumPlatformPercent}
                    rating={p.averageRating} reviewCount={p.totalRatings} sold={p.purchaseCount}
                    onClick={slug => navigate(`/product/${slug}`)}
                  />
                );
              })}
            </ProductRail>
          )}

          {/* ── Similar for Class N (same class / category; above More from this Seller) ── */}
          {similarRail.length > 0 && (
            <ProductRail title={`${t('Similar for')} ${classRangeLabel(product.classFrom, product.classTo) || t('this class')}`}>
              {similarRail.map(p => {
                const dv = (p.variants ?? []).find(v => v.isDefault) ?? p.variants?.[0];
                return (
                  <RelatedCard
                    key={p._id} id={p.slug} name={p.name} image={p.images?.[0] ?? null}
                    price={dv?.price ?? null} compareAtPrice={dv?.compareAtPrice ?? null} currency={dv?.currency}
                    premiumPrice={dv?.premiumPrice ?? null} premiumPercent={p.premiumPercent} premiumList={dv?.listPrice ?? null} memberPercent={dv?.premiumDiscountPercent} premiumSeller={p.premiumSellerPercent} premiumPlatform={p.premiumPlatformPercent}
                    rating={p.averageRating} reviewCount={p.totalRatings} sold={p.purchaseCount}
                    onClick={slug => navigate(`/product/${slug}`)}
                  />
                );
              })}
            </ProductRail>
          )}

          {/* ── More from this Seller ────────────────────────────────────────── */}
          {sellerRail.length > 0 && (
            <ProductRail title={t('More from this Seller')}>
              {sellerRail.map(p => (
                <RelatedCard
                  key={p._id} id={p.slug} name={p.name} image={p.images?.[0] ?? null}
                  price={p.subscriberPrice ?? p.defaultVariantPrice}
                  // Every product from this same seller shares the seller's
                  // one locked Store.baseCurrency — there's no per-item
                  // currency field on this "other products from this store"
                  // endpoint response, so the store's own currency is the
                  // correct native currency to convert from here.
                  currency={storeData?.baseCurrency}
                  rating={p.averageRating}
                  onClick={slug => navigate(`/product/${slug}`)}
                />
              ))}
            </ProductRail>
          )}

          {/* ── Related Products ─────────────────────────────────────────────── */}
          {relatedRail.length > 0 && (() => {
            const topSeller = relatedRail.reduce((max, p) => p.purchaseCount > max ? p.purchaseCount : max, 0);
            const fourteenDaysAgo = Date.now() - 14 * 24 * 60 * 60 * 1000;
            return (
              <ProductRail title={t('Related Products')}>
                {relatedRail.map(p => {
                  const dv = (p.variants ?? []).find(v => v.isDefault) ?? p.variants?.[0];
                  const wishlisted = dv ? isWishlisted(p._id, dv._id) : false;
                  return (
                    <RelatedCard
                      key={p._id} id={p.slug} name={p.name} image={p.images?.[0] ?? null}
                      price={dv?.price ?? null} compareAtPrice={dv?.compareAtPrice ?? null} currency={dv?.currency}
                      premiumPrice={dv?.premiumPrice ?? null} premiumPercent={p.premiumPercent} premiumList={dv?.listPrice ?? null} memberPercent={dv?.premiumDiscountPercent} premiumSeller={p.premiumSellerPercent} premiumPlatform={p.premiumPlatformPercent}
                      rating={p.averageRating} reviewCount={p.totalRatings} sold={p.purchaseCount}
                      isNew={new Date(p.createdAt).getTime() >= fourteenDaysAgo}
                      isBestseller={topSeller > 0 && p.purchaseCount === topSeller}
                      onClick={slug => navigate(`/product/${slug}`)}
                      wishlist={dv ? { active: wishlisted, onToggle: () => toggleWishlist(p._id, dv._id) } : undefined}
                    />
                  );
                })}
              </ProductRail>
            );
          })()}
        </main>
      )}

      {!loading && product && (
        <div className="pb-[76px] lg:pb-0">
          {APP_LIVE && <div className="px-4 md:px-6 lg:px-10 pb-8"><AppDownloadBanner /></div>}
          <Footer />
        </div>
      )}

      {/* Mobile sticky Add to Cart bar */}
      {/* Spacer so the fixed bar never covers the end of the page (bar ~64px + bottom nav 64px). */}
      {!loading && product && activeVariant && showStickyBar && <div aria-hidden className="h-20 lg:hidden" />}
      {!loading && product && activeVariant && showStickyBar && (
        <div data-chat-avoid className="fixed bottom-16 inset-x-0 z-50 lg:hidden bg-white border-t border-bone px-4 py-3 flex items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[12px] text-slate leading-none mb-[3px]">Price</p>
            <p className="text-[17px] font-extrabold text-carbon leading-none truncate">{displayPrice === 0 ? t('Free') : formatPrice(displayPrice, displayCurrency)}</p>
          </div>
          <Button
            variant="secondary" size="md" className="justify-center flex-1 max-w-[170px]"
            disabled={stock <= 0 || away || !!pendingAction} loading={pendingAction === 'cart'}
            title={away ? awayLabel : undefined}
            onClick={() => handleAddToCart(false)}
          >
            {away ? <AwayText holiday={product?.storeHoliday} /> : stock <= 0 ? t('Out of Stock') : addedFeedback ? t('Added ✓ · View cart') : <><ShoppingCart size={14} /> {t('Add to Cart')}</>}
          </Button>
          {stock > 0 && !away && (
            <Button
              variant="primary" size="md" className="justify-center flex-1 max-w-[140px]"
              disabled={!!pendingAction} loading={pendingAction === 'buy'}
              onClick={() => (isFreeAvail ? handleAvail() : canGuestCod ? goGuestCod() : handleAddToCart(true))}
            >
              {isFreeAvail ? t('Avail') : isCourse ? 'Enroll now' : t('Buy Now')}
            </Button>
          )}
        </div>
      )}



      {previewOpen && (
        <Modal title="Preview" onClose={() => { setPreviewOpen(false); resetPreview(); }} width={760} mobileSheet>
          {previewLoading && (
            <div className="flex items-center justify-center gap-2 py-10 text-[13px] text-slate">
              <Loader2 size={16} className="animate-spin" /> Loading preview…
            </div>
          )}
          {!previewLoading && previewError && (
            <p className="text-[13px] text-error text-center py-10">{previewError}</p>
          )}
          {!previewLoading && !previewError && previewData?.type === 'pdf' && (
            <ZoomViewer pages={previewData.pages} alt="Preview page" />
          )}
          {!previewLoading && !previewError && previewData?.type === 'image' && (
            <ZoomViewer pages={[previewData.url]} alt="Preview" />
          )}
          {!previewLoading && !previewError && previewData?.type === 'video' && (
            <video src={previewData.url} controls className="w-full rounded-lg" />
          )}
          {!previewLoading && !previewError && previewData?.type === 'audio' && (
            <audio src={previewData.url} controls className="w-full" />
          )}
        </Modal>
      )}
    </div>
  );
}

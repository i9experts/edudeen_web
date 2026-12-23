import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { titleCaseName } from '@/utils/formatName';
import {
  ShieldCheck, Pencil, Trash2, Star, ThumbsUp, ImageIcon, ChevronLeft, ChevronRight, X, Store, AlertTriangle, Play,
} from 'lucide-react';
import { safeHttpUrl } from '@/utils/safeRedirect';
import { StarRating, Button, Badge, SkeletonBox, Pagination, FilterDropdown, Modal } from '@/components/comman/ui';
import { useFocusTrap } from '@/components/comman/ui/useFocusTrap';
import { TokenStorage } from '@/api/services/auth';
import { apiGetProductReviews, apiDeleteReview, apiToggleReviewHelpful, type ProductReviewEntry, type ProductReviewStats, type ReviewUsedFor } from '@/api/services/rating';
import { ReviewFormModal } from '../components/ReviewFormModal';
import { useToast } from '@/contexts/ToastContext';
import { REVIEW_USED_FOR, REVIEW_USED_FOR_LABEL } from '../utils/reviewUsedFor';
import { localeDate } from '@/utils/localeTime';

const AVATAR_PALETTE = [
  ['#FDECEA', '#C0392B'], ['#EAF3FB', '#2156A8'], ['#EAF7EF', '#1E7A3C'],
  ['#FFF4E5', '#B36200'], ['#F1EEFB', '#5B3EC4'], ['#E5F4FB', '#1A6A8A'],
];
function avatarStyle(name: string) {
  const idx = (name.charCodeAt(0) || 0) % AVATAR_PALETTE.length;
  const [bg, color] = AVATAR_PALETTE[idx];
  return { bg, color };
}

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 60) return mins <= 1 ? 'Just now' : `${mins} min ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs} hr${hrs > 1 ? 's' : ''} ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days} day${days > 1 ? 's' : ''} ago`;
  return localeDate(new Date(iso), { month: 'short', day: 'numeric', year: 'numeric' });
}

type SortOption = 'recent' | 'helpful' | 'highest' | 'lowest';
const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: 'recent', label: 'Most Recent' },
  { value: 'helpful', label: 'Most Helpful' },
  { value: 'highest', label: 'Highest Rated' },
  { value: 'lowest', label: 'Lowest Rated' },
];

const PAGE_SIZE = 10;
// Fetched once per product and then filtered/sorted/paginated entirely client-side.
const FETCH_LIMIT = 100;

// ── Fullscreen image lightbox ──────────────────────────────────────────────────
function ReviewLightbox({ images, startIndex, onClose }: { images: string[]; startIndex: number; onClose: () => void }) {
  const [index, setIndex] = useState(startIndex);
  const containerRef = useRef<HTMLDivElement>(null);
  useFocusTrap(containerRef, onClose);

  const go = (delta: number) => setIndex(i => (i + delta + images.length) % images.length);

  return (
    <div className="fixed inset-0 z-[9999] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} aria-hidden="true" />
      <div ref={containerRef} role="dialog" aria-modal="true" tabIndex={-1} className="relative w-full max-w-3xl outline-none">
        <button
          onClick={onClose}
          aria-label="Close"
          className="absolute -top-11 end-0 w-8 h-8 flex items-center justify-center rounded-lg bg-white/10 text-white border-0 cursor-pointer hover:bg-white/20 transition-colors"
        >
          <X size={18} />
        </button>
        <img src={images[index]} alt="" className="w-full max-h-[78dvh] object-contain rounded-xl" />
        {images.length > 1 && (
          <>
            <button
              onClick={() => go(-1)}
              aria-label="Previous image"
              className="absolute start-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white flex items-center justify-center border-0 cursor-pointer hover:bg-cream transition-colors"
            >
              <ChevronLeft size={18} />
            </button>
            <button
              onClick={() => go(1)}
              aria-label="Next image"
              className="absolute end-2 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-white flex items-center justify-center border-0 cursor-pointer hover:bg-cream transition-colors"
            >
              <ChevronRight size={18} />
            </button>
            <p className="text-center text-[12px] text-white mt-3">{index + 1} / {images.length}</p>
          </>
        )}
      </div>
    </div>
  );
}

// ── Review photo strip ──────────────────────────────────────────────────────────
function ReviewPhotoStrip({ media, onOpen }: { media: string[]; onOpen: (index: number) => void }) {
  const VISIBLE = 4;
  const shown = media.slice(0, VISIBLE);
  const remaining = media.length - VISIBLE;

  return (
    <div className="flex gap-2 mt-3 flex-wrap">
      {shown.map((url, i) => {
        const isLastVisible = i === VISIBLE - 1 && remaining > 0;
        return (
          <button
            key={i}
            onClick={() => onOpen(i)}
            className="relative w-[72px] h-[72px] sm:w-[86px] sm:h-[86px] rounded-lg overflow-hidden border border-bone cursor-pointer p-0 hover:opacity-85 transition-opacity"
          >
            <img loading="lazy" decoding="async" src={url} alt="" className="w-full h-full object-cover" />
            {isLastVisible && (
              <span className="absolute inset-0 bg-black/50 flex items-center justify-center text-white text-[13px] font-semibold">
                +{remaining}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

// ── Review video: poster + play, then a plain <video controls> inline ──────────────
function ReviewVideoPlayer({ video }: { video: { url: string; posterUrl: string | null } }) {
  const [playing, setPlaying] = useState(false);
  const src = safeHttpUrl(video.url);
  const poster = safeHttpUrl(video.posterUrl);
  if (!src) return null;
  if (playing) {
    return (
      <video src={src} poster={poster} controls autoPlay playsInline preload="metadata"
        className="mt-3 w-full max-w-[420px] max-h-[320px] rounded-lg bg-black" />
    );
  }
  return (
    <button type="button" onClick={() => setPlaying(true)} aria-label="Play review video"
      className="relative mt-3 block w-[160px] h-[100px] sm:w-[200px] sm:h-[120px] rounded-lg overflow-hidden border border-bone bg-charcoal cursor-pointer p-0">
      {poster && <img loading="lazy" decoding="async" src={poster} alt="" className="w-full h-full object-cover" />}
      <span className="absolute inset-0 flex items-center justify-center">
        <span className="w-10 h-10 rounded-full bg-black/60 text-white flex items-center justify-center"><Play size={18} fill="currentColor" /></span>
      </span>
    </button>
  );
}

// ── Rating summary hero: average score + distribution bars + photo/clear filters ──
interface RatingSummaryCardProps {
  stats: ProductReviewStats;
  ratingFilter: number | null;
  withPhotosOnly: boolean;
  hasPhotoReviews: boolean;
  filtersActive: boolean;
  usedForOptions: ReviewUsedFor[];
  usedForFilter: ReviewUsedFor | null;
  onSelectUsedFor: (v: ReviewUsedFor) => void;
  onSelectRating: (star: number) => void;
  onToggleWithPhotos: () => void;
  onClearFilters: () => void;
}
function RatingSummaryCard({
  stats, ratingFilter, withPhotosOnly, hasPhotoReviews, filtersActive, usedForOptions, usedForFilter, onSelectUsedFor, onSelectRating, onToggleWithPhotos, onClearFilters,
}: RatingSummaryCardProps) {
  return (
    <div className="rounded-2xl bg-white border border-bone p-5 sm:p-6 mb-6">
      <div className="flex flex-col lg:flex-row gap-6 lg:gap-10">
        <div className="flex flex-row lg:flex-col items-center lg:items-start gap-4 lg:gap-2 shrink-0 lg:w-[170px]">
          <p className="text-[48px] sm:text-[64px] font-black text-carbon leading-none tracking-tight">
            {stats.averageRating.toFixed(1)}
          </p>
          <div className="flex flex-col items-start gap-1">
            <StarRating value={stats.averageRating} size={18} />
            <p className="text-[12px] text-slate">{stats.totalReviews} review{stats.totalReviews !== 1 ? 's' : ''}</p>
          </div>
        </div>

        <div className="flex-1 flex flex-col gap-[7px] min-w-0 lg:border-s lg:border-bone lg:ps-8">
          {(['5', '4', '3', '2', '1'] as const).map(star => {
            const count = stats.ratingBreakdown?.[star] ?? 0;
            const pct = stats.ratingPercentages?.[star] ?? (stats.totalReviews > 0 ? Math.round((count / stats.totalReviews) * 100) : 0);
            const active = ratingFilter === Number(star);
            return (
              <button
                key={star}
                onClick={() => onSelectRating(Number(star))}
                className="flex items-center gap-2 bg-transparent border-0 cursor-pointer p-0 group"
              >
                <span className={`text-[12px] w-9 text-start shrink-0 ${active ? 'font-bold text-brand-orange' : 'text-graphite'}`}>{star} ★</span>
                <div className="flex-1 h-2 rounded-full bg-[#eee9df] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-[width] duration-300 ${active ? 'bg-gradient-to-r from-brand-orange to-[#f59e0b]' : 'bg-[#d9d6cc] group-hover:bg-brand-orange/60'}`}
                    style={{ width: `${pct}%` }}
                  />
                </div>
                <span className="text-[12px] text-slate w-14 text-end shrink-0">{pct}% <span className="text-slate/70">({count})</span></span>
              </button>
            );
          })}
          {stats.customersSay && stats.customersSay.themes.length > 0 && (
            <div className="mt-2" aria-label="Customers say">
              <p className="text-[12px] font-semibold text-slate uppercase tracking-[0.06em] m-0 mb-1.5">Customers say</p>
              <div className="flex flex-wrap gap-2">
                {stats.customersSay.themes.map(t => (
                  <span key={t.key} className="text-[12px] rounded-full bg-brand-pale-orange/60 text-carbon px-3 py-1">
                    {t.label} <span className="text-slate">· {t.count}</span>
                  </span>
                ))}
              </div>
            </div>
          )}
          {hasPhotoReviews && (
            <button
              onClick={onToggleWithPhotos}
              className={`inline-flex items-center gap-[6px] self-start text-[12px] font-semibold rounded-lg px-[10px] py-[5px] border cursor-pointer transition-colors mt-1 ${withPhotosOnly
                  ? 'bg-brand-pale-orange text-brand-deep-orange border-transparent'
                  : 'bg-white text-slate border-bone hover:bg-cream'
                }`}
            >
              <ImageIcon size={12} /> With photos &amp; video
            </button>
          )}
          {usedForOptions.length > 0 && (
            <div className="flex flex-wrap gap-2 mt-1">
              {REVIEW_USED_FOR.filter(o => usedForOptions.includes(o.value)).map(o => (
                <button
                  key={o.value}
                  onClick={() => onSelectUsedFor(o.value)}
                  aria-pressed={usedForFilter === o.value}
                  className={`text-[12px] font-semibold rounded-lg px-[10px] py-[5px] border cursor-pointer transition-colors ${usedForFilter === o.value ? 'bg-brand-pale-orange text-brand-deep-orange border-transparent' : 'bg-white text-slate border-bone hover:bg-cream'}`}
                >
                  {o.label}
                </button>
              ))}
            </div>
          )}
          {filtersActive && (
            <button
              onClick={onClearFilters}
              className="self-start text-[12px] font-semibold text-brand-orange bg-transparent border-0 cursor-pointer mt-1 hover:opacity-75"
            >
              Clear filters
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Toolbar: sort control ─────────────────────────────────────────────────────────
interface ReviewsToolbarProps {
  hasReviews: boolean;
  sortBy: SortOption;
  onChangeSort: (value: string) => void;
}
function ReviewsToolbar({ hasReviews, sortBy, onChangeSort }: ReviewsToolbarProps) {
  if (!hasReviews) return null;
  return (
    <div className="flex items-center justify-end gap-2 mb-5">
      <span className="text-[12px] text-slate">Sort by</span>
      <FilterDropdown options={SORT_OPTIONS} value={sortBy} onChange={onChangeSort} />
    </div>
  );
}

// ── Single review card ───────────────────────────────────────────────────────────
interface ReviewCardProps {
  review: ProductReviewEntry;
  storeName?: string | null;
  onToggleHelpful: () => void;
  onEdit: () => void;
  onDelete: () => void;
  onOpenPhoto: (index: number) => void;
}
function ReviewCard({ review: r, storeName, onToggleHelpful, onEdit, onDelete, onOpenPhoto }: ReviewCardProps) {
  const av = avatarStyle(r.customerName ?? '');
  const initials = r.isOwn ? 'Y' : (r.customerName ?? 'Customer').split(' ').filter(Boolean).map(w => w[0]).join('').slice(0, 2).toUpperCase() || 'C';

  return (
    <div className={`rounded-2xl p-4 sm:p-5 bg-white border transition-colors hover:border-slate/30 ${r.isOwn ? 'bg-brand-pale-orange/40 border-brand-orange/30' : 'border-bone'
      }`}>
      <div className="flex items-start justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full text-[12px] font-bold flex items-center justify-center shrink-0" style={{ background: av.bg, color: av.color }}>
            {initials}
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-[13px] font-bold text-carbon">{titleCaseName(r.customerName)}</span>
              {r.isVerifiedPurchase && (
                <Badge color="green" size="sm">
                  <ShieldCheck size={11} />
                  Verified Purchase
                </Badge>
              )}
            </div>
            <div className="flex items-center gap-2 mt-[3px]">
              {r.rating != null && <StarRating value={r.rating} size={12} />}
              <span className="text-[12px] text-slate">{timeAgo(r.createdAt)}</span>
              {r.usedFor && <span className="text-[12px] font-semibold text-graphite bg-cream border border-bone rounded-full px-2 py-[1px]">Used: {REVIEW_USED_FOR_LABEL[r.usedFor]}</span>}
            </div>
          </div>
        </div>

        {r.isOwn && (
          <div className="flex gap-1 shrink-0">
            <button onClick={onEdit} title="Edit your review" className="w-7 h-7 flex items-center justify-center rounded-lg border border-bone bg-white text-slate cursor-pointer hover:bg-cream transition-colors">
              <Pencil size={12} />
            </button>
            <button onClick={onDelete} title="Delete your review" className="w-7 h-7 flex items-center justify-center rounded-lg border border-[#f5c6c2] bg-error-bg text-error cursor-pointer hover:bg-error hover:text-white transition-colors">
              <Trash2 size={12} />
            </button>
          </div>
        )}
      </div>

      {r.comments?.length > 0 && (
        <div className="mt-3">
          {r.comments.map((c, i) => (
            <p key={i} className="text-[13px] text-graphite leading-[1.6] mb-1">{c.text}</p>
          ))}
        </div>
      )}

      {r.media?.length > 0 && (
        <ReviewPhotoStrip media={r.media} onOpen={onOpenPhoto} />
      )}
      {r.video?.url && <ReviewVideoPlayer video={r.video} />}

      {r.sellerReply && (
        <div className="mt-3 ms-2 ps-3 border-s-[3px] border-brand-orange/30">
          <div className="flex items-center gap-[6px] mb-1">
            <div className="w-5 h-5 rounded-full bg-bone flex items-center justify-center shrink-0">
              <Store size={11} className="text-graphite" />
            </div>
            <p className="text-[12px] font-semibold text-brand-orange">
              Response from {storeName || 'the Seller'}
            </p>
          </div>
          <p className="text-[12px] text-graphite leading-[1.5]">{r.sellerReply.text}</p>
        </div>
      )}

      <div className="flex items-center justify-end mt-3 pt-3 border-t border-bone">
        <button
          onClick={onToggleHelpful}
          className={`flex items-center gap-[6px] text-[12px] font-medium px-[10px] py-[5px] rounded-lg border cursor-pointer transition-colors ${r.helpfulByMe
              ? 'bg-brand-pale-orange text-brand-deep-orange border-transparent'
              : 'bg-transparent text-slate border-bone hover:bg-cream'
            }`}
        >
          <ThumbsUp size={11} className={r.helpfulByMe ? 'fill-brand-deep-orange' : ''} />
          Helpful{r.helpfulCount > 0 ? ` · ${r.helpfulCount}` : ''}
        </button>
      </div>
    </div>
  );
}

interface ProductReviewsSectionProps {
  productId: string;
  storeName?: string | null;
  /** Server verdict (verified purchase). Omitted = unknown, keep the button. */
  canReview?: boolean;
}

export function ProductReviewsSection({ productId, storeName, canReview }: ProductReviewsSectionProps) {
  const toast = useToast();
  const [allReviews, setAllReviews] = useState<ProductReviewEntry[]>([]);
  const [stats, setStats] = useState<ProductReviewStats | null>(null);
  const [page, setPage] = useState(1);
  const [ratingFilter, setRatingFilter] = useState<number | null>(null);
  const [sortBy, setSortBy] = useState<SortOption>('recent');
  const [withPhotosOnly, setWithPhotosOnly] = useState(false);
  const [usedForFilter, setUsedForFilter] = useState<ReviewUsedFor | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [refreshKey, setRefreshKey] = useState(0);
  const [showWrite, setShowWrite] = useState(false);
  const [editingReview, setEditingReview] = useState<ProductReviewEntry | null>(null);
  const [lightbox, setLightbox] = useState<{ images: string[]; index: number } | null>(null);
  const [deleting, setDeleting] = useState<ProductReviewEntry | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState('');

  const isLoggedIn = TokenStorage.isLoggedIn();
  const hasOwnReview = allReviews.some(r => r.isOwn);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    // Fetched once (a generous batch) per product; rating/sort/photo filtering and
    // pagination below all happen client-side against this already-fetched set.
    apiGetProductReviews(productId, { limit: FETCH_LIMIT })
      .then(res => {
        if (cancelled) return;
        setAllReviews(res.data.reviews ?? []);
        setStats(res.data.stats);
      })
      .catch(err => { if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load reviews.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [productId, refreshKey]);

  // "Write a review" links from My Orders / order success land on
  // /product/<slug>#write-review — open the form once reviews have loaded
  // (so we know the buyer hasn't already reviewed this product).
  const autoOpenedRef = useRef(false);
  useEffect(() => {
    if (autoOpenedRef.current || loading || !isLoggedIn) return;
    if (window.location.hash !== '#write-review') return;
    autoOpenedRef.current = true;
    if (!hasOwnReview) setShowWrite(true);
  }, [loading, isLoggedIn, hasOwnReview]);

  const hasPhotoReviews = useMemo(() => allReviews.some(r => r.media?.length > 0 || !!r.video?.url), [allReviews]);

  const filteredSorted = useMemo(() => {
    let list = allReviews;
    if (ratingFilter) list = list.filter(r => r.rating === ratingFilter);
    if (withPhotosOnly) list = list.filter(r => r.media?.length > 0 || !!r.video?.url);
    if (usedForFilter) list = list.filter(r => r.usedFor === usedForFilter);
    return [...list].sort((a, b) => {
      if (sortBy === 'highest') return (b.rating ?? 0) - (a.rating ?? 0);
      if (sortBy === 'lowest') return (a.rating ?? 0) - (b.rating ?? 0);
      if (sortBy === 'helpful') {
        const d = (b.helpfulCount ?? 0) - (a.helpfulCount ?? 0);
        if (d !== 0) return d;
      }
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });
  }, [allReviews, ratingFilter, withPhotosOnly, usedForFilter, sortBy]);

  const usedForOptions = useMemo(
    () => Array.from(new Set(allReviews.map(r => r.usedFor).filter((v): v is ReviewUsedFor => !!v))),
    [allReviews],
  );
  const pageItems = filteredSorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const filtersActive = ratingFilter !== null || withPhotosOnly || usedForFilter !== null;

  function selectUsedFor(v: ReviewUsedFor) {
    setUsedForFilter(prev => (prev === v ? null : v));
    setPage(1);
  }

  function selectRating(star: number) {
    setRatingFilter(prev => (prev === star ? null : star));
    setPage(1);
  }

  function toggleWithPhotos() {
    setWithPhotosOnly(v => !v);
    setPage(1);
  }

  function changeSort(v: string) {
    setSortBy(v as SortOption);
    setPage(1);
  }

  function clearFilters() {
    setRatingFilter(null);
    setWithPhotosOnly(false);
    setUsedForFilter(null);
    setPage(1);
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError('');
    try {
      await apiDeleteReview(deleting.reviewId);
      setDeleting(null);
      setRefreshKey(k => k + 1);
      toast.success('Review deleted');
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to delete review.';
      setDeleteError(message);
      toast.error(message);
    } finally {
      setDeleteBusy(false);
    }
  }

  async function toggleHelpful(reviewId: string) {
    if (!isLoggedIn) return;
    // Optimistic update — flip immediately, roll back only if the request fails.
    setAllReviews(prev => prev.map(r => r.reviewId === reviewId
      ? { ...r, helpfulByMe: !r.helpfulByMe, helpfulCount: r.helpfulCount + (r.helpfulByMe ? -1 : 1) }
      : r));
    try {
      const res = await apiToggleReviewHelpful(reviewId);
      setAllReviews(prev => prev.map(r => r.reviewId === reviewId
        ? { ...r, helpfulByMe: res.data.helpfulByMe, helpfulCount: res.data.helpfulCount }
        : r));
    } catch {
      setAllReviews(prev => prev.map(r => r.reviewId === reviewId
        ? { ...r, helpfulByMe: !r.helpfulByMe, helpfulCount: r.helpfulCount + (r.helpfulByMe ? -1 : 1) }
        : r));
    }
  }

  const hasReviews = !!stats && stats.totalReviews > 0;

  return (
    <div>
      <div className="flex items-start justify-between gap-3 flex-wrap mb-5">
        <div>
          <h2 className="text-[20px] font-bold text-carbon">
            Ratings & Reviews
          </h2>
          <p className="text-[12px] text-slate mt-1">
            Verified customer feedback and product experiences
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {hasReviews && (
            <Badge color="green" size="md">
              <ShieldCheck size={13} />
              {stats!.totalReviews} Verified {stats!.totalReviews === 1 ? 'Review' : 'Reviews'}
            </Badge>
          )}
          {isLoggedIn && !hasOwnReview && canReview !== false && (
            <Button variant="outline" size="sm" icon={<Pencil size={13} />} onClick={() => setShowWrite(true)}>
              Write a Review
            </Button>
          )}
          {isLoggedIn && !hasOwnReview && canReview === false && (
            <span className="text-[12px] text-slate">Only buyers can review</span>
          )}
        </div>
      </div>

      {hasReviews && (
        <RatingSummaryCard
          stats={stats!}
          ratingFilter={ratingFilter}
          withPhotosOnly={withPhotosOnly}
          hasPhotoReviews={hasPhotoReviews}
          filtersActive={filtersActive}
          usedForOptions={usedForOptions}
          usedForFilter={usedForFilter}
          onSelectUsedFor={selectUsedFor}
          onSelectRating={selectRating}
          onToggleWithPhotos={toggleWithPhotos}
          onClearFilters={clearFilters}
        />
      )}

      <ReviewsToolbar
        hasReviews={hasReviews}
        sortBy={sortBy}
        onChangeSort={changeSort}
      />

      {loading ? (
        <div className="flex flex-col gap-3">
          {[1, 2].map(i => <SkeletonBox key={i} height={90} rounded="12px" />)}
        </div>
      ) : error ? (
        <div role="alert" className="flex flex-wrap items-center gap-3 rounded-xl border border-error-border bg-error-bg px-4 py-3">
          <p className="text-[13px] text-error m-0 flex-1 min-w-[180px]">{error}</p>
          <Button variant="outline" size="sm" onClick={() => setRefreshKey(k => k + 1)}>Retry</Button>
        </div>
      ) : !hasReviews ? (
        // One short line (no grey box): the buyer knows what to do next.
        <p className="flex items-center gap-2 text-[14px] text-slate m-0 py-1">
          <Star size={16} className="text-brand-orange shrink-0" aria-hidden />
          {canReview === true ? (
            <span>
              <span>Be the first to review this product</span>{' '}
              <Link to="/account/orders" className="font-semibold text-brand-royal underline underline-offset-2">Write a review</Link>
            </span>
          ) : (
            <span>
              No reviews yet. Bought this? Review it from{' '}
              <Link to="/account/orders" className="font-semibold text-brand-royal underline underline-offset-2">My Orders</Link>.
            </span>
          )}
        </p>
      ) : filteredSorted.length === 0 ? (
        <div className="flex flex-col items-center gap-2 py-4">
          <p className="text-[13px] text-slate">No reviews match your filters.</p>
          <button onClick={clearFilters} className="text-[12px] font-medium text-brand-orange bg-transparent border-0 cursor-pointer hover:opacity-75">
            Clear filters
          </button>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 gap-4">
            {pageItems.map(r => (
              <ReviewCard
                key={r.reviewId}
                review={r}
                storeName={storeName}
                onToggleHelpful={() => toggleHelpful(r.reviewId)}
                onEdit={() => setEditingReview(r)}
                onDelete={() => { setDeleting(r); setDeleteError(''); }}
                onOpenPhoto={i => setLightbox({ images: r.media, index: i })}
              />
            ))}
          </div>

          {filteredSorted.length > PAGE_SIZE && (
            <div className="flex items-center justify-center pt-1">
              <Pagination page={page} total={filteredSorted.length} perPage={PAGE_SIZE} onChange={setPage} />
            </div>
          )}
        </div>
      )}

      {showWrite && (
        <ReviewFormModal
          mode="create"
          productId={productId}
          onClose={() => setShowWrite(false)}
          onSaved={() => { setShowWrite(false); setPage(1); clearFilters(); setRefreshKey(k => k + 1); }}
        />
      )}

      {editingReview && (
        <ReviewFormModal
          mode="edit"
          reviewId={editingReview.reviewId}
          initialRating={editingReview.rating ?? 0}
          initialComment={editingReview.comments?.[0]?.text ?? ''}
          initialMedia={editingReview.media}
          initialVideo={editingReview.video ?? null}
          initialUsedFor={editingReview.usedFor ?? null}
          onClose={() => setEditingReview(null)}
          onSaved={() => { setEditingReview(null); setRefreshKey(k => k + 1); }}
        />
      )}

      {lightbox && (
        <ReviewLightbox
          images={lightbox.images}
          startIndex={lightbox.index}
          onClose={() => setLightbox(null)}
        />
      )}

      {deleting && (
        <Modal
          title="Delete Review"
          onClose={() => setDeleting(null)}
          footer={
            <>
              <Button variant="ghost" onClick={() => setDeleting(null)}>Cancel</Button>
              <Button variant="danger" onClick={confirmDelete} loading={deleteBusy}>Delete Review</Button>
            </>
          }
        >
          <p className="text-[13px] text-charcoal leading-[1.6]">
            Delete your review? This cannot be undone.
          </p>
          {deleteError && (
            <div className="flex items-center gap-2 mt-3 text-[12px] text-error bg-error-bg border border-error-border rounded-lg px-3 py-2">
              <AlertTriangle size={13} className="shrink-0" />
              {deleteError}
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}

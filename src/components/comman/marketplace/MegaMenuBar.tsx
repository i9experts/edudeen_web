import { useT } from '@/contexts/languageCtx';
import { useState, useEffect, useRef, type ReactNode, type CSSProperties } from 'react';
import { clsx } from 'clsx';
import { ScrollRow } from '@/components/comman/ui/ScrollRow';
import { Link } from 'react-router-dom';
import { isPlainLeftClick } from '@/utils/productLink';
import aboutTeachImg from '@/assets/about/about-teach.jpg';
import aboutEducatorImg from '@/assets/about/about-educator.jpg';
import aboutCheckoutImg from '@/assets/about/about-3.jfif';
import { categoryPath } from '@/hooks/marketplace/useCategoryTree';
import { TokenStorage } from '@/api/services/auth';
import { ProductImage } from '@/components/comman/marketplace/ProductCard';
import {
  Star, ChevronRight, ShieldCheck, BadgeCheck, ChevronDown, Store, Sparkles, Flame, GraduationCap, Crown, PlayCircle,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { MarketplaceProduct } from '@/api/services/marketplace';
import { type CategoryNode } from '@/api/services/categories';
import { isBuyerSession } from '@/hooks/auth/useIsBuyer';
import { type PublicStoreListItem } from '@/api/services/store';
import { RealAppQr, AppleGlyph, GooglePlayGlyph, useGooglePlayUrl, useAppStoreUrl } from '@/components/comman/ui/AppPromoParts';
import { CategoryIcon, assignCategoryIcons } from '@/components/comman/art/CategoryIcon';
import { StoreFeatureCard, useCompactOnScroll, CountdownUnit, ActionMenu } from '@/components/comman/ui';
import { useCurrencyPreference } from '@/contexts/CurrencyPreferenceContext';
import { formatPrice } from '@/utils/formatPrice';
import { memberPriceOf, usePremiumView } from '@/components/comman/marketplace/PremiumBits';
import { usePremiumDeals } from '@/hooks/usePremiumDeals';
import type { Countdown } from '@/hooks/useCountdownTo';

// ── Compact rail card — Flash Sale / Top Picks strip card ───────────────────────
export function RailCard({ product, onClick, badge, rank, size = 'md', stockLabel }: {
  product: MarketplaceProduct;
  onClick: (id: string) => void;
  badge?: ReactNode;
  rank?: number;
  size?: 'md' | 'sm';
  stockLabel?: string;
}) {
  const dv              = (product.variants ?? []).find(v => v.isDefault) ?? product.variants?.[0];
  const nativePrice     = dv?.price ?? null;
  const nativeCompareAt = dv?.compareAtPrice ?? null;
  const { currency: displayCurrency, convert } = useCurrencyPreference();
  // A running platform sale: the server computes campaignPrice per variant (from the list price). Show it, strike the old price.
  const campaignRaw = typeof dv?.campaignPrice === 'number' && nativePrice != null && dv.campaignPrice < nativePrice ? dv.campaignPrice : null;
  const price     = nativePrice != null ? convert(campaignRaw ?? nativePrice, dv?.currency) : null;
  // Premium member: only the list price struck through + the member price (no seller sale price).
  const { isPremium } = usePremiumView();
  const member = isPremium ? memberPriceOf(dv, convert, price) : null;
  const compareAt = member ? (member.list ?? null) : (campaignRaw != null && nativePrice != null ? convert(Math.max(nativeCompareAt ?? 0, nativePrice), dv?.currency) : nativeCompareAt != null ? convert(nativeCompareAt, dv?.currency) : null);
  const isSm      = size === 'sm';
  const rankTone  = rank === 1 ? 'bg-[#F4DC4C] text-[#152D43]' : rank === 2 ? 'bg-[#dfe6ec] text-[#152D43]' : rank === 3 ? 'bg-[#f0d9bd] text-[#152D43]' : 'bg-carbon/85 text-white';
  return (
    <Link
      to={`/product/${product.slug}`}
      onClick={e => { if (isPlainLeftClick(e)) { e.preventDefault(); onClick(product.slug); } }}
      className={clsx(
        'relative block no-underline shrink-0 text-start bg-white rounded-2xl border border-bone overflow-hidden cursor-pointer group transition-all duration-200 hover:-translate-y-[3px] hover:border-brand-orange/30 hover:shadow-[0_14px_28px_-14px_rgba(19,57,86,0.35)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange',
        isSm ? 'w-[132px] sm:w-auto' : 'w-[146px] sm:w-auto',
      )}
    >
      <div className="relative bg-cream">
        <ProductImage
          images={product.images ?? []}
          name={product.name}
          tags={product.tags}
          productType={product.productType ?? product.type}
          className={clsx('transition-transform duration-500 ease-out group-hover:scale-[1.05]', isSm ? 'h-[104px] sm:h-[112px]' : 'h-[118px] sm:h-[128px]')}
        />
        {badge && <div className="absolute top-[7px] start-[7px]">{badge}</div>}
        {rank != null && (
          <span className={clsx('absolute bottom-[7px] start-[7px] w-[22px] h-[22px] rounded-full text-[12px] font-bold flex items-center justify-center shadow-sm', rankTone)}>
            {rank}
          </span>
        )}
      </div>
      <div className="px-[11px] pt-[9px] pb-[11px]">
        <p className="font-semibold text-carbon leading-snug line-clamp-2 text-[12.5px] min-h-[34px] mb-[6px]">{product.name}</p>
        <div className="flex items-baseline gap-[6px] flex-wrap">
          <span className={clsx('font-bold text-[14px]', member ? 'text-[#8a6100]' : 'text-brand-deep-orange')}>{member ? formatPrice(member.price, displayCurrency) : price != null ? formatPrice(price, displayCurrency) : '—'}</span>
          {compareAt != null && compareAt > (member ? member.price : (price ?? 0)) && (
            <span className="text-[12px] text-slate line-through">{formatPrice(compareAt, displayCurrency)}</span>
          )}
        </div>
        <div className="flex items-center justify-between gap-2 mt-[6px]">
          <span className="flex items-center gap-[3px] text-[12px] text-slate">
            <Star size={10} className={product.averageRating > 0 ? 'text-[#E0A800] fill-[#E0A800]' : 'text-bone fill-bone'} />
            {product.averageRating > 0 ? product.averageRating.toFixed(1) : 'New'}
          </span>
          {stockLabel && <span className="text-[12px] font-semibold text-[#9a5b00] bg-[#fff4d6] rounded-full px-[7px] py-[1px]">{stockLabel}</span>}
        </div>
      </div>
    </Link>
  );
}

// ── Category bar icon — simple line icon matched to the category name ──
export function CategoryBarIcon({ category, parentName, icon }: { category: CategoryNode; parentName?: string | null; icon?: LucideIcon }) {
  return (
    <span className="w-[24px] h-[24px] flex items-center justify-center shrink-0 text-brand-royal">
      <CategoryIcon name={category.name || category.slug} parentName={parentName} icon={icon} className="w-[18px] h-[18px]" />
    </span>
  );
}

// Shared "swipeable rail on mobile, fixed single-row grid at sm+" pattern —
// every mega-panel section that shows a row of RailCards (Flash Sale, both
// Top Picks sections) uses this exact className, so they can't drift into
// slightly different breakpoints/gaps from each other over time. Mobile gets
// a real horizontal swipe carousel (edge-to-edge via the `-mx-4 px-4` bleed,
// which exactly cancels the shared panel's own `px-4` mobile gutter) — the
// native app "deals rail" pattern — instead of forcing 3-4 cramped grid
// columns into the width. `sm:` and up switches to the wrapped grid, since
// there's real room there for a fixed single-row layout.
const RAIL_GRID_CLS = 'flex gap-3 overflow-x-auto scrollbar-hide -mx-4 px-4 pb-2 sm:mx-0 sm:px-0 sm:pb-0 sm:grid sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 sm:overflow-visible';

// ── Full-width mega-menu content panes ───────────────────────────────────────
// Each of the 5 nav items below renders into the SAME shared full-width panel
// (see MegaMenuBar) rather than its own floating box — matching Alibaba's
// mega menu, which always opens as one bar spanning the page under the header.
// One label component for every section header inside any of the 5 panes —
// guarantees the "one consistent design language" requirement structurally
// (a shared component can't drift the way 8 copy-pasted <p> tags eventually do).
export function MegaSectionLabel({ children, action }: { children: ReactNode; action?: { label: string; onClick: () => void } }) {
  return (
    <div className="flex items-center justify-between gap-3 mb-3">
      <p className="flex items-center gap-2 text-[12px] font-bold text-slate uppercase tracking-[0.07em] m-0">
        <span className="h-[13px] w-[3px] rounded-full bg-brand-orange" aria-hidden />
        {children}
      </p>
      {action && (
        <button type="button" onClick={action.onClick} className="inline-flex items-center gap-[3px] bg-transparent border-none p-0 cursor-pointer text-[12.5px] font-semibold text-brand-orange hover:underline underline-offset-4 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange">
          {action.label} <ChevronRight size={13} />
        </button>
      )}
    </div>
  );
}

export function CategoriesMegaContent({
  categories: allCategories, onShopCategory, initialActiveId,
  fixedHeight,
}: {
  categories:     CategoryNode[];
  onShopCategory: (id: string) => void;
  /** Which category starts selected — defaults to the first one. Lets a
   *  caller open this already focused on a specific category (e.g. the one
   *  the shopper just clicked to get here) instead of always resetting to
   *  the top of the list. */
  initialActiveId?: string;
  /** When set, columns 1 & 2 lock to this pixel height with their own
   *  independent scroll beneath a fixed header, so clicking a category with
   *  fewer/more subcategories never resizes the modal/dropdown around it
   *  (Alibaba's category-browser pattern). Used by both the "Categories for
   *  you" modal (520px) and the navbar's hover dropdown (380px, a shorter
   *  cap fitting a slim bar rather than a full-screen modal). */
  fixedHeight?: number;
}) {
  // A category (or sub-category) with 0 products is not offered - nothing to open.
  const categories = allCategories
    .filter(c => c.productCount !== 0)
    .map(c => (c.children ? { ...c, children: c.children.filter(s => s.productCount !== 0) } : c));
  const [activeId, setActiveId] = useState<string | null>(initialActiveId ?? categories[0]?._id ?? null);
  const active = categories.find(c => c._id === activeId) ?? categories[0] ?? null;

  if (categories.length === 0) return <p className="text-[13px] text-slate">No categories yet.</p>;

  // One unique icon per sibling, so no two rows/circles in a list look the same.
  const mainIcons = assignCategoryIcons(categories.map(c => c.name || c.slug));
  const subIcons = assignCategoryIcons((active?.children ?? []).map(s => s.name || s.slug), active?.name);

  // Fixed height is applied via a CSS custom property + a static `lg:h-` arbitrary-value utility
  // class — never a plain inline `height`, and never gated below `lg` — so
  // that below `lg` both columns flow naturally with the page's own single
  // scroll (the outer mega-panel's `max-h-[70dvh] overflow-y-auto`) instead
  // of being boxed into two independently-scrolling fixed-height panes
  // stacked on top of each other. That nested-scroll-inside-scroll (plus a
  // static 3-column subcategory grid that could only grow taller) is
  // exactly what read as heavy/cramped on a phone; one clean scroll and a
  // horizontally swipeable subcategory rail (below) is the native app
  // pattern instead. (Tailwind's scanner can see the literal class
  // `lg:h-[var(--mega-col-h)]` in source — it just can't see a value baked
  // into a template-literal class name — which is why the actual pixel
  // number still has to travel through a real inline style.)
  const colVars = fixedHeight ? ({ '--mega-col-h': `${fixedHeight}px` } as CSSProperties) : undefined;
  const colHeightCls = fixedHeight ? 'lg:h-[var(--mega-col-h)]' : undefined;
  const colInnerCls = fixedHeight ? 'lg:flex-1 lg:min-h-0 lg:overflow-y-auto' : 'max-h-[400px] overflow-y-auto';

  return (
    <div className="flex flex-col lg:flex-row gap-5 lg:gap-8">
      {/* Column 1 — category links */}
      <div className={clsx('w-full lg:w-[220px] shrink-0 flex flex-col border-b lg:border-b-0 lg:border-e border-bone pb-4 lg:pb-0 pe-0 lg:pe-6', colHeightCls)} style={colVars}>
        <MegaSectionLabel>Categories</MegaSectionLabel>
        <div className={clsx('flex flex-col gap-[2px] pe-1 -me-1', colInnerCls)}>
          {categories.map((cat, idx) => (
            <Link
              key={cat._id}
              to={categoryPath(cat)}
              onMouseEnter={() => setActiveId(cat._id)}
              onFocus={() => setActiveId(cat._id)}
              onClick={e => { if (isPlainLeftClick(e)) { e.preventDefault(); onShopCategory(cat._id); } }}
              className={clsx(
                'w-full flex items-center no-underline gap-[10px] px-[10px] py-[9px] rounded-lg text-start bg-transparent border-none cursor-pointer transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange',
                activeId === cat._id ? 'bg-brand-pale-orange text-brand-orange' : 'text-charcoal hover:bg-cream',
              )}
            >
              <CategoryBarIcon category={cat} icon={mainIcons[idx]} />
              <span className="flex-1 text-[12.5px] font-medium truncate">{cat.name}</span>
              <ChevronRight size={13} className={clsx('shrink-0 transition-transform', activeId === cat._id ? 'text-brand-orange translate-x-[2px]' : 'text-slate/50')} />
            </Link>
          ))}
        </div>
      </div>

      {/* Column 2 — subcategory rail/grid + trending searches */}
      <div className={clsx('w-full lg:flex-1 lg:min-w-0 flex flex-col border-b lg:border-b-0 lg:border-e border-bone pb-4 lg:pb-0 pe-0 lg:pe-8', colHeightCls)} style={colVars}>
        <MegaSectionLabel>Subcategories</MegaSectionLabel>
        <div className={clsx('pe-1 -me-1', colInnerCls)}>
        {active && active.children.length > 0 ? (
          // Mobile: one horizontally swipeable icon rail — the same
          // "browse by subcategory" pattern every shopping app uses —
          // instead of a static 3-column grid that only ever grew taller
          // with more items. `lg:` and up switches to that original grid.
          <div className="flex gap-3 overflow-x-auto scrollbar-hide -mx-4 px-4 pb-1 mb-5 lg:mx-0 lg:px-0 lg:pb-0 lg:mb-6 lg:grid lg:grid-cols-4 xl:grid-cols-5 lg:gap-x-3 lg:gap-y-4 lg:overflow-visible">
            {active.children.map((sub, idx) => (
              <Link
                key={sub._id}
                to={categoryPath(sub)}
                onClick={e => { if (isPlainLeftClick(e)) { e.preventDefault(); onShopCategory(sub._id); } }}
                className="flex flex-col items-center no-underline gap-[7px] text-center bg-transparent border-none cursor-pointer p-0 shrink-0 w-[64px] lg:w-auto group focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
              >
                <span className="w-14 h-14 rounded-full overflow-hidden bg-cream border border-bone flex items-center justify-center shrink-0 transition-transform duration-150 group-hover:-translate-y-[2px] group-hover:border-brand-orange/40">
                  <CategoryIcon name={sub.name || sub.slug} parentName={active.name} icon={subIcons[idx]} className="w-6 h-6 text-brand-royal" />
                </span>
                <span className="text-[12px] font-medium text-charcoal leading-tight line-clamp-2 group-hover:text-brand-orange transition-colors">
                  {sub.name}
                </span>
              </Link>
            ))}
          </div>
        ) : (
          <p className="text-[12px] text-slate mb-5 lg:mb-6">No subcategories yet — browse everything in {active?.name}.</p>
        )}
        </div>
      </div>
    </div>
  );
}

export function FlashSaleMegaContent({ flashDeals, countdown, onProductClick, onViewAll, premium = false }: {
  /** Premium member view: 'Premium Deals' (biggest member discounts) instead of the flash sale. */
  premium?: boolean;
  flashDeals: { product: MarketplaceProduct; pct: number }[];
  /** Time left in the live sale campaign; null when no sale is running (no timer shown). */
  countdown:  Countdown | null;
  onProductClick: (id: string) => void;
  onViewAll?: () => void;
}) {
  return (
    <div className="flex flex-col lg:flex-row gap-4 lg:gap-6">
      {/* Promo card in the site's own navy/royal-blue palette with the brand yellow accent
          (same family as the hero and the deals banner) - a slim strip on mobile, a vertical card at lg. */}
      <div className="relative order-first lg:order-none w-full lg:w-[210px] shrink-0 overflow-hidden rounded-2xl flex flex-row lg:flex-col items-center lg:items-start gap-3 lg:gap-0 p-3.5 lg:p-5 text-white">
        <div className="absolute inset-0 bg-gradient-to-br from-[#152D43] via-[#174771] to-[#2b6a8f]" />
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(244,220,76,0.22),transparent_55%)]" />
        <div className="pointer-events-none absolute -bottom-10 -end-8 size-28 rounded-full bg-white/10 blur-2xl" />

        <div className="relative z-[1] flex items-center gap-2 lg:mb-3 shrink-0">
          <span className="inline-flex items-center gap-1 rounded-full bg-[#F4DC4C] text-[#152D43] px-2.5 py-[3px] text-[12px] font-bold uppercase tracking-[0.07em]">
            {premium ? <Crown size={12} /> : <Flame size={12} className="fill-current" />} {premium ? 'Premium' : 'Flash'}
          </span>
        </div>

        <div className="relative z-[1] min-w-0 flex-1 lg:flex-none">
          <p className="font-serif text-[18px] lg:text-[24px] leading-[1.1] m-0 mb-1">{premium ? 'Premium Deals' : 'Flash Sale'}</p>
          <p className="hidden lg:block text-[12.5px] text-white/75 leading-snug mb-4">{premium ? 'Your member savings' : 'Deep discounts on learning resources, while stock lasts.'}</p>
        </div>

        {countdown && !premium && (
          <div className="relative z-[1] flex flex-col items-center lg:items-start shrink-0 lg:mb-4">
            <span className="text-[12px] font-bold uppercase tracking-[0.1em] text-white/65 mb-[5px]">Ends in</span>
            {/* One shared format: 24h or more -> days / hours / minutes, under 24h -> hours / minutes / seconds. */}
            <div className="flex items-center gap-[5px]">
              {countdown.long ? (
                <>
                  <CountdownUnit value={countdown.days} label="Days" size="sm" />
                  <CountdownUnit value={countdown.hours} label="Hrs" size="sm" />
                  <CountdownUnit value={countdown.minutes} label="Min" size="sm" />
                </>
              ) : (
                <>
                  <CountdownUnit value={countdown.hours} label="Hrs" size="sm" />
                  <span className="pb-[10px] text-[13px] font-bold leading-none text-white/50">:</span>
                  <CountdownUnit value={countdown.minutes} label="Min" size="sm" />
                  <span className="pb-[10px] text-[13px] font-bold leading-none text-white/50">:</span>
                  <CountdownUnit value={countdown.seconds} label="Sec" size="sm" />
                </>
              )}
            </div>
          </div>
        )}

        {onViewAll && (
          <button type="button" onClick={onViewAll} className="relative z-[1] hidden lg:inline-flex items-center gap-1 rounded-full bg-white text-[#152D43] px-3.5 py-[7px] text-[12.5px] font-bold border-none cursor-pointer hover:bg-[#F4DC4C] transition-colors">
            Shop all deals <ChevronRight size={13} />
          </button>
        )}
      </div>

      <div className="w-full lg:flex-1 lg:min-w-0">
        <MegaSectionLabel action={onViewAll ? { label: 'View all', onClick: onViewAll } : undefined}>{premium ? 'Your member savings' : "Today's Flash Deals"}</MegaSectionLabel>
        {flashDeals.length === 0 ? (
          <p className="text-[12.5px] text-slate bg-cream rounded-xl px-4 py-6 text-center m-0">No flash deals right now - check back soon.</p>
        ) : (
          <div className={RAIL_GRID_CLS}>
            {flashDeals.slice(0, 6).map(({ product, pct }) => {
              const dv = (product.variants ?? []).find(v => v.isDefault) ?? product.variants?.[0];
              const isPhysical = (product.productType ?? product.type ?? 'physical') === 'physical';
              // Real stock only - no fabricated "sold" percentage. A variant marked unlimitedStock is never "low stock".
              const stock = isPhysical && !dv?.unlimitedStock ? (dv?.stock ?? 0) : null;
              return (
                <RailCard
                  key={product._id}
                  product={product}
                  onClick={onProductClick}
                  size="sm"
                  badge={<span className="px-[7px] py-[2px] rounded-full text-[12px] font-bold bg-[#F4DC4C] text-[#152D43] shadow-sm">{premium ? `${pct}% off` : `-${pct}%`}</span>}
                  stockLabel={stock != null && stock > 0 && stock <= 5 ? `Only ${stock} left` : undefined}
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export function TopPicksMegaContent({ topPicks, bestRated = [], onProductClick, onViewAll }: {
  topPicks: MarketplaceProduct[];
  /** A distinct, purely-rating-sorted slice - real signal, separate from topPicks' purchase+rating blend,
   *  so the panel isn't one section twice under two names. Optional: callers that don't compute it get no second section. */
  bestRated?: MarketplaceProduct[];
  onProductClick: (id: string) => void;
  onViewAll?: () => void;
}) {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <MegaSectionLabel action={onViewAll ? { label: 'View all', onClick: onViewAll } : undefined}>Trending With Buyers</MegaSectionLabel>
        {topPicks.length === 0 ? (
          <p className="text-[12.5px] text-slate bg-cream rounded-xl px-4 py-6 text-center m-0">No top picks yet.</p>
        ) : (
          <div className={RAIL_GRID_CLS}>
            {topPicks.slice(0, 6).map((product, i) => (
              <RailCard
                key={product._id}
                product={product}
                onClick={onProductClick}
                size="sm"
                rank={i + 1}
                badge={product.purchaseCount > 0 ? (
                  <span className="px-[7px] py-[2px] rounded-full text-[12px] font-semibold bg-white/95 text-carbon shadow-sm">
                    {product.purchaseCount} sold
                  </span>
                ) : undefined}
              />
            ))}
          </div>
        )}
      </div>

      {bestRated.length > 0 && (
        <div className="pt-5 border-t border-bone">
          <MegaSectionLabel>Best Rated</MegaSectionLabel>
          <div className={RAIL_GRID_CLS}>
            {bestRated.slice(0, 6).map(product => (
              <RailCard
                key={product._id}
                product={product}
                onClick={onProductClick}
                size="sm"
                badge={product.averageRating > 0 ? (
                  <span className="flex items-center gap-[3px] px-[7px] py-[2px] rounded-full text-[12px] font-bold bg-[#F4DC4C] text-[#152D43] shadow-sm">
                    <Star size={9} className="fill-current" /> {product.averageRating.toFixed(1)}
                  </span>
                ) : undefined}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function FeaturedSellersMegaContent({ topStores, onStoreClick }: {
  topStores: PublicStoreListItem[];
  onStoreClick: (slug: string) => void;
}) {
  return (
    <div>
      <MegaSectionLabel>Featured Stores</MegaSectionLabel>
      {topStores.length === 0 ? (
        <p className="text-[12px] text-slate">No featured stores yet.</p>
      ) : (
        // `StoreFeatureCard` is a fixed-width rail card (240-264px), not a
        // grid-friendly square — `flex-wrap` let it stack full-width cards
        // vertically on a narrow phone (4 stacked ≈ 560px of dead height).
        // A horizontal swipe rail instead — desktop is unaffected, since 4
        // cards already fit in one row there with room to spare either way.
        <div className="flex gap-3 sm:gap-4 overflow-x-auto scrollbar-hide -mx-4 px-4 pb-1 sm:mx-0 sm:px-0 sm:pb-0">
          {topStores.slice(0, 4).map(s => <StoreFeatureCard key={s.storeId} store={s} onClick={onStoreClick} />)}
        </div>
      )}
    </div>
  );
}

// ── "About Edudeen.com" mega content — plain, borderless image+text
// columns (no card box/border/shadow around each item) + an app/QR column
// after a thin divider, matching Alibaba's actual "About Alibaba.com" tab
// layout exactly (verified against a screenshot of it) rather than the
// boxed-card look this had before. Real photos, object-cover on a fixed-
// height crop so any source aspect ratio lands the same, subtle zoom on
// hover. Single row always (no wrap): `flex-1` lets the 3 photo columns
// grow evenly when there's room, `shrink-0`+`min-w` stops them shrinking
// below legible size on a narrow screen instead — the row scrolls sideways
// there rather than wrapping. ──
const ABOUT_CARDS: { Icon: LucideIcon; title: string; description: string; path: string; img: string }[] = [
  { Icon: Sparkles,    title: 'Why Edudeen',      description: 'One platform for books, courses and learning downloads.', path: '/',        img: aboutTeachImg },
  { Icon: ShieldCheck, title: 'Secure Checkout',  description: 'Payments handled by Edudeen, refunds on request.',    path: '/faq',     img: aboutCheckoutImg },
  { Icon: Store,       title: 'Sell on Edudeen',  description: 'Launch your own branded store — no coding.',        path: '/sellers', img: aboutEducatorImg },
];

function AboutMegaContent({ onNavigate }: { onNavigate: (path: string) => void }) {
  const GOOGLE_PLAY_URL = useGooglePlayUrl();
  const APP_STORE_URL = useAppStoreUrl();
  // No "Sell on Edudeen" card for a signed-in buyer.
  const cards = isBuyerSession() ? ABOUT_CARDS.filter(c => c.path !== '/sellers') : ABOUT_CARDS;
  return (
    <div>
      <MegaSectionLabel action={{ label: 'Read our story', onClick: () => onNavigate('/about') }}>About Edudeen</MegaSectionLabel>
      <div className="flex flex-col lg:flex-row items-stretch gap-4 lg:gap-5">
        <div className="flex gap-3 sm:gap-4 overflow-x-auto scrollbar-hide -mx-4 px-4 pb-2 lg:mx-0 lg:px-0 lg:pb-0 lg:flex-1 lg:min-w-0">
          {cards.map(({ Icon, title, description, path, img }, i) => (
            <Link
              key={title}
              to={path === '/sellers' ? '/become-a-seller' : path}
              onClick={e => { if (isPlainLeftClick(e)) { e.preventDefault(); onNavigate(path); } }}
              style={{ animationDelay: `${i * 60}ms` }}
              className="dash-section-enter group no-underline flex-1 min-w-[190px] shrink-0 text-start bg-white border border-bone rounded-2xl overflow-hidden p-0 cursor-pointer transition-all duration-200 hover:-translate-y-[3px] hover:border-brand-orange/30 hover:shadow-[0_14px_28px_-14px_rgba(19,57,86,0.35)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
            >
              <img src={img} alt="" loading="lazy" className="h-[110px] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
              <div className="px-4 pt-3 pb-4">
                <span className="mb-2 flex size-8 items-center justify-center rounded-full bg-brand-pale-orange text-brand-royal">
                  <Icon size={16} />
                </span>
                <p className="font-serif text-[16px] text-carbon leading-snug m-0 mb-1 group-hover:text-brand-orange transition-colors">{title}</p>
                <p className="text-[12.5px] text-slate leading-[1.5] m-0 mb-2">{description}</p>
                <span className="inline-flex items-center gap-[3px] text-[12.5px] font-semibold text-brand-orange">
                  Learn more <ChevronRight size={13} className="transition-transform group-hover:translate-x-[2px]" />
                </span>
              </div>
            </Link>
          ))}
        </div>

        {/* App card - same navy/yellow family as the Flash Sale promo card */}
        <div
          style={{ animationDelay: `${cards.length * 60}ms` }}
          className="dash-section-enter relative overflow-hidden rounded-2xl lg:w-[300px] shrink-0 p-4 sm:p-5 text-white"
        >
          <div className="absolute inset-0 bg-gradient-to-br from-[#152D43] via-[#174771] to-[#2b6a8f]" />
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(244,220,76,0.2),transparent_55%)]" />
          <div className="relative z-[1]">
            <span className="inline-flex items-center rounded-full bg-[#F4DC4C] text-[#152D43] px-2.5 py-[3px] text-[12px] font-bold uppercase tracking-[0.07em] mb-2">Mobile app</span>
            <p className="font-serif text-[18px] leading-[1.15] m-0 mb-1">Get the Edudeen app</p>
            <p className="text-[12.5px] text-white/75 leading-[1.5] m-0 mb-3">Browse resources, chat with sellers and track your orders - anytime, anywhere.</p>
            <div className="flex items-center gap-3">
              {/* The QR only exists once a public store link is configured (RealAppQr renders nothing before that). */}
              {(GOOGLE_PLAY_URL || APP_STORE_URL) && (
                <div className="shrink-0 rounded-lg bg-white p-1.5">
                  <RealAppQr size={64} />
                </div>
              )}
              <div className="flex flex-col gap-[7px]">
                {GOOGLE_PLAY_URL ? (
                  <a
                    href={GOOGLE_PLAY_URL}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-[7px] rounded-lg bg-white px-[11px] py-[7px] no-underline hover:bg-[#F4DC4C] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    <GooglePlayGlyph size={12} />
                    <span className="text-[12px] font-semibold text-[#152D43] leading-none">Google Play</span>
                  </a>
                ) : (
                  <span className="flex items-center gap-[7px] rounded-lg bg-white/15 px-[11px] py-[7px]">
                    <GooglePlayGlyph size={12} />
                    <span className="text-[12px] font-semibold text-white leading-none">Google Play <span className="text-white/60 font-normal">· soon</span></span>
                  </span>
                )}
                {APP_STORE_URL ? (
                  <a href={APP_STORE_URL} target="_blank" rel="noreferrer" className="flex items-center gap-[7px] rounded-lg bg-white px-[11px] py-[7px] no-underline hover:bg-[#F4DC4C] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white">
                    <AppleGlyph size={12} />
                    <span className="text-[12px] font-semibold text-[#152D43] leading-none">App Store</span>
                  </a>
                ) : (
                  <span className="flex items-center gap-[7px] rounded-lg bg-white/15 px-[11px] py-[7px]">
                    <AppleGlyph size={12} />
                    <span className="text-[12px] font-semibold text-white leading-none">App Store <span className="text-white/60 font-normal">· soon</span></span>
                  </span>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Shared full-width mega-menu bar — one bar hosts all 5 nav triggers plus a
// single mega-menu panel that spans the whole content container directly under
// the header, exactly like Alibaba: hovering any trigger swaps the panel's
// content; the panel stays open while the cursor is over the trigger row OR
// the panel itself (they share one DOM subtree, so no gap-crossing flicker),
// and closes only once the mouse leaves both. ──
type MegaMenuKey = 'categories' | 'flash-sale' | 'top-picks' | 'featured-sellers' | 'about';

interface MegaMenuExtraTrigger {
  key: Exclude<MegaMenuKey, 'categories'>;
  label: string;
  icon: LucideIcon;
  chevron: boolean;
  className: string;
}

// Default trigger set — Flash Sale / Top Picks / Featured Stores / About, each
// with its own icon and a filled hover/active pill (not a plain text link) so
// this reads as a real navigation feature, not an afterthought row.
const DEFAULT_EXTRA_TRIGGERS: MegaMenuExtraTrigger[] = [
  { key: 'flash-sale',       label: 'Flash Sale',      icon: Flame,    chevron: true,  className: '' },
  { key: 'top-picks',        label: 'Top Picks',       icon: Star,     chevron: true,  className: '' },
  { key: 'featured-sellers', label: 'Featured Stores', icon: Store,    chevron: true,  className: '' },
  { key: 'about',            label: 'About Edudeen',   icon: Sparkles, chevron: false, className: '' },
];

export function MegaMenuBar({
  categories = [], topPicks, bestRated = [], flashDeals, topStores, countdown,
  onShopCategory = () => {}, onProductClick, onStoreClick, onNavigate,
  categoriesLabel = 'All Categories', categoriesContent, extraTriggers = DEFAULT_EXTRA_TRIGGERS, compact = false,
}: {
  categories?: CategoryNode[];
  topPicks:   MarketplaceProduct[];
  /** Purely-rating-sorted slice for Top Picks' second "Best Rated" section —
   *  optional, defaults to empty (no second section) for callers that don't
   *  compute one. */
  bestRated?: MarketplaceProduct[];
  flashDeals: { product: MarketplaceProduct; pct: number }[];
  topStores:  PublicStoreListItem[];
  countdown:  Countdown | null;
  onShopCategory?: (id: string) => void;
  onProductClick: (id: string) => void;
  onStoreClick:   (slug: string) => void;
  onTrendingTerm?: (term: string) => void;
  onNavigate:     (path: string) => void;
  /** Trigger label for the first item — defaults to "All Categories" (Marketplace).
   *  Education passes "Grade Levels" instead. */
  categoriesLabel?: string;
  /** Override the first panel's content entirely — Education has no real
   *  CategoryNode tree, so it passes its own grade-level/subject panel here
   *  instead of forcing facet data into a category shape it doesn't have. */
  categoriesContent?: ReactNode;
  /** Triggers rendered after "All Categories" — defaults to Flash Sale/Top
   *  Picks/Featured Stores/About. Pass `[]` to render just the categories
   *  trigger (Marketplace, once that content has its own page sections). */
  extraTriggers?: MegaMenuExtraTrigger[];
  /** Small, plain-text scale (no icons, no hover pills) — the row reads as
   *  a thin Alibaba-style utility bar with breathing room in the middle,
   *  instead of the default larger app-nav look. Used when this row sits
   *  above the hero (Marketplace) rather than below it. */
  compact?: boolean;
}) {
  const t = useT();
  // Premium members see the biggest member discounts in the Flash Sale slot (their own pool; everyone else unchanged).
  const { deals: premiumDeals } = usePremiumDeals();
  const [active, setActive] = useState<MegaMenuKey | null>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Switching straight from one open panel to another swapped content
  // instantly mid-transition — the shared panel never actually left the
  // screen, it just snapped to the new tab's content. Alibaba's own mega
  // menu instead closes the current panel first, then opens the new one,
  // so this holds the requested key and fires it only after the close
  // transition (200ms, matches the panel's own `duration-200`) has played.
  const switchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Same scroll-direction signal BuyerNavbar uses for its own mobile
  // hide-on-scroll-down/show-on-scroll-up — so when this bar sits directly
  // under that navbar, the two hide and reappear together as one unit
  // instead of the navbar sliding away while this one stays put.
  const { hidden } = useCompactOnScroll();

  const clearCloseTimer = () => { if (closeTimer.current) { clearTimeout(closeTimer.current); closeTimer.current = null; } };
  const clearSwitchTimer = () => { if (switchTimer.current) { clearTimeout(switchTimer.current); switchTimer.current = null; } };
  const scheduleClose = () => {
    clearCloseTimer();
    clearSwitchTimer();
    closeTimer.current = setTimeout(() => setActive(null), 150);
  };
  const openMenu = (key: MegaMenuKey) => {
    clearCloseTimer();
    // Always cancel any switch already in flight first — otherwise a stale
    // timer from a *previous* hover target could still fire later and
    // stomp on whatever this fresh call is about to do.
    clearSwitchTimer();
    if (active === key) return;
    if (active === null) { setActive(key); return; }
    // Something else is already open — close it first (triggers the panel's
    // own fade/slide-up), then open the newly-hovered one once that's had
    // time to play, instead of hard-swapping the content underneath it.
    setActive(null);
    switchTimer.current = setTimeout(() => setActive(key), 200);
  };
  // A click on a menu that hover just opened keeps it open (before, it toggled straight back shut). The next click closes.
  const openedByHover = useRef(false);
  const hoverMenu = (key: MegaMenuKey) => {
    if (active !== key) openedByHover.current = true;
    openMenu(key);
  };
  const selectMenu = (key: MegaMenuKey) => {
    clearCloseTimer();
    const keepOpen = openedByHover.current;
    openedByHover.current = false;
    if (active === key) {
      clearSwitchTimer();
      if (!keepOpen) setActive(null);
      return;
    }
    openMenu(key);
  };

  useEffect(() => {
    if (!active) return;
    const onKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') setActive(null); };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [active]);

  useEffect(() => () => { clearCloseTimer(); clearSwitchTimer(); }, []);

  const triggerCls = (key: MegaMenuKey, extra?: string) => clsx(
    'group relative flex items-center gap-[6px] py-2 min-h-11 md:min-h-0 text-[13px] font-semibold border-none cursor-pointer whitespace-nowrap transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange',
    active === key ? 'text-brand-orange' : 'text-charcoal hover:text-brand-orange',
    extra,
  );
  const triggerUnderlineCls = (key: MegaMenuKey) => clsx(
    'absolute start-0 end-0 -bottom-[2px] h-[2px] rounded-full bg-brand-orange origin-left transition-transform duration-200',
    active === key ? 'scale-x-100' : 'scale-x-0 group-hover:scale-x-50',
  );

  return (
    <div className="relative" onMouseLeave={scheduleClose}>
      {/* ── Merged navigation row — "All Categories" + Flash Sale/Top Picks/Featured
         Stores/About triggers (left, in their own nowrap+horizontal-scroll
         sub-row — same `scrollbar-hide` chip-row pattern used elsewhere in
         this app, and it never wraps/grows tall, same as the navbar above
         it, so it can't cover other fixed UI like the mobile Filter tab),
         Verified Sellers/Verified Stores/Track Order/Help Center/Contact
         (right, pushed there via `ms-auto`, desktop-only). Previously two
         separate white rows (a "category line" and a "welcome line") that
         duplicated the same navigational weight — merged into one to remove
         that redundancy. On a tablet-width screen where the nav row and the
         utility links together don't fit side by side, the utility links
         wrap down to their own full-width second line instead of cramming/
         overlapping the nav row (the outer row is `flex-wrap`; only the
         nav sub-row is nowrap). ── */}
      <div className={clsx(
        'bg-white border-b border-bone transition-transform duration-200',
        hidden ? '-translate-y-full md:translate-y-0' : 'translate-y-0',
      )}>
        <div className={clsx(
          // Outer row wraps as a whole (`flex-wrap`) — but the nav group
          // (categories + extraTriggers) is wrapped in its own nested
          // nowrap+horizontal-scroll container just below, so IT never
          // breaks apart: it either fits on line 1 in full or scrolls
          // sideways. That leaves the utility link span (below, its own
          // flex child with `ml-auto`) as the only thing that can drop
          // onto its own full-width line 2 when the two groups together
          // don't fit — instead of the old behavior of both cramming/
          // overlapping on one line.
          'flex flex-wrap md:flex-nowrap items-center gap-x-4 gap-y-2 px-4 sm:px-6 lg:px-10',
          compact ? 'py-[7px]' : 'py-[11px]',
        )}>
          <ScrollRow wrapperClassName="min-w-0 shrink" className="flex flex-nowrap items-center gap-x-4 min-w-0">
          <button
            aria-haspopup="true"
            aria-expanded={active === 'categories'}
            onMouseEnter={() => hoverMenu('categories')}
            onClick={() => selectMenu('categories')}
            className={triggerCls('categories', clsx(
              // Mobile: a real chip (rounded, filled), same native-app feel
              // as the rest of this row on a small screen — regardless of
              // `compact`, which only governs the *desktop* thin-utility-bar
              // look from `md:` up. `md:` (768px), not `sm:`, so this switches
              // at the exact same breakpoint BuyerLayout's bottom nav bar
              // hides at (`md:hidden`) — the whole page should flip from
              // mobile-app-style chrome to desktop chrome at one shared line,
              // not several slightly-different ones.
              'shrink-0 rounded-full px-3 py-[7px] min-h-11 md:min-h-10',
              active === 'categories' ? 'bg-brand-pale-orange' : 'bg-cream',
              compact && 'md:rounded-none md:bg-transparent md:px-0 md:py-1 md:min-h-0 md:text-[12px]',
            ))}
          >
            {t(categoriesLabel)}
            <ChevronDown size={compact ? 12 : 14} className={clsx('transition-transform duration-200', active === 'categories' && 'rotate-180')} />
            <span className={triggerUnderlineCls('categories')} />
          </button>

          {extraTriggers.length > 0 && <span className="hidden md:block w-px h-4 bg-bone shrink-0" />}

          {/* Segmented nav. Mobile: always a real chip — icon + filled
             hover/active pill, native-app tab-bar feel, regardless of
             `compact`. Desktop (`md:` up — same breakpoint as the bottom nav
             bar's own `md:hidden`) when `compact`: overridden down to plain
             small text (no icon, no pill) — a thin Alibaba-style utility
             link, matching the Verified Sellers/Track Order group on the right. */}
          {extraTriggers.map(rawItem => {
            const item = premiumDeals && rawItem.key === 'flash-sale' ? { ...rawItem, label: 'Premium Deals', icon: Crown } : rawItem;
            return (
            <button
              key={item.key}
              aria-haspopup="true"
              aria-expanded={active === item.key}
              onMouseEnter={() => hoverMenu(item.key)}
              onClick={() => selectMenu(item.key)}
              className={clsx(
                'group flex items-center whitespace-nowrap shrink-0 border-none cursor-pointer transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange',
                'gap-[6px] py-[7px] px-[11px] min-h-11 md:min-h-10 rounded-full text-[12.5px] font-semibold',
                active === item.key ? 'text-brand-deep-orange bg-brand-pale-orange' : 'text-charcoal hover:bg-cream',
                compact && 'md:gap-1 md:py-1 md:px-0 md:min-h-0 md:rounded-none md:text-[12px] md:font-medium md:bg-transparent md:hover:bg-transparent',
                compact && (active === item.key ? 'md:text-brand-orange' : 'md:text-slate md:hover:text-brand-orange'),
                item.className,
              )}
            >
              <item.icon
                size={13}
                className={clsx(
                  'shrink-0 transition-colors duration-200',
                  active === item.key ? 'text-brand-orange' : 'text-slate group-hover:text-brand-orange',
                  compact && 'md:hidden',
                )}
              />
              {t(item.label)}
              {item.chevron && <ChevronDown size={compact ? 11 : 12} className={clsx('transition-transform duration-200', active === item.key && 'rotate-180')} />}
            </button>
            );
          })}
          <Link
            to="/learn"
            onClick={e => { if (isPlainLeftClick(e)) { e.preventDefault(); onNavigate('/learn'); } }}
            className={clsx(
              'no-underline',
              'group flex items-center whitespace-nowrap shrink-0 border-none cursor-pointer transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange',
              'gap-[6px] py-[7px] px-[11px] min-h-11 md:min-h-10 rounded-full text-[12.5px] font-semibold text-charcoal hover:bg-cream bg-transparent',
              compact && 'md:gap-1 md:py-1 md:px-0 md:min-h-0 md:rounded-none md:text-[12px] md:font-medium md:hover:bg-transparent md:text-slate md:hover:text-brand-orange',
            )}
          >
            <GraduationCap size={13} className={clsx('shrink-0 text-slate group-hover:text-brand-orange', compact && 'md:hidden')} />
            {t('Learn by grade')}
          </Link>
          {([['/courses', 'Online courses', PlayCircle]] as const).map(([to, label, Icon]) => (
            <Link
              key={to}
              to={to}
              onClick={e => { if (isPlainLeftClick(e)) { e.preventDefault(); onNavigate(to); } }}
              className={clsx(
                'no-underline',
                'group flex items-center whitespace-nowrap shrink-0 border-none cursor-pointer transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange',
                'gap-[6px] py-[7px] px-[11px] min-h-11 md:min-h-10 rounded-full text-[12.5px] font-semibold text-charcoal hover:bg-cream bg-transparent',
                compact && 'md:gap-1 md:py-1 md:px-0 md:min-h-0 md:rounded-none md:text-[12px] md:font-medium md:hover:bg-transparent md:text-slate md:hover:text-brand-orange',
              )}
            >
              <Icon size={13} className={clsx('shrink-0 text-slate group-hover:text-brand-orange', compact && 'md:hidden')} />
              {t(label)}
            </Link>
          ))}
          </ScrollRow>

          {/* Utility links — desktop only. On mobile this row is already a
              tight, swipeable chip bar (native-app style); cramming these
              five extra links into it too was the opposite of that look.
              `ms-auto` keeps it flush right whether it stays on line 1
              (room permitting) or drops to its own line 2 below the nav
              group (outer row is `flex-wrap` — see above). */}
          <span className={clsx(
            'hidden md:flex shrink-0 items-center gap-x-4 gap-y-2 flex-wrap text-slate whitespace-nowrap ms-auto',
            compact ? 'text-[12px]' : 'text-[12.5px]',
          )}>
            {/* Secondary links live in one compact menu so the bar stays a single line. */}
            <ActionMenu
              ariaLabel={t('More links')}
              trigger={<>{t('More')}<ChevronDown size={12} /></>}
              triggerClassName="flex items-center gap-1 bg-transparent border-none cursor-pointer text-slate hover:text-brand-orange transition-colors p-0 text-[12px] font-medium focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
              items={[
                { label: t('Verified Sellers'), icon: <BadgeCheck size={14} className="text-success" />, onClick: () => onNavigate('/about') },
                { label: t('Verified Stores'),  icon: <ShieldCheck size={14} className="text-success" />, onClick: () => onNavigate('/about') },
                { label: t('Track Order'),      onClick: () => onNavigate(TokenStorage.isLoggedIn() ? '/account/orders' : '/login') },
                { label: t('Help Center'),      onClick: () => onNavigate('/faq') },
                { label: t('Contact'),          onClick: () => onNavigate('/contact-us') },
              ]}
            />
          </span>
        </div>
      </div>

      {/* ── Shared full-width panel ── */}
      <div
        onMouseEnter={clearCloseTimer}
        className={clsx(
          'absolute start-0 end-0 top-full z-50 bg-white border-b border-bone shadow-[0_22px_44px_-24px_rgba(19,57,86,0.35)] transition-all duration-200 origin-top',
          active ? 'opacity-100 translate-y-0 pointer-events-auto' : 'opacity-0 -translate-y-2 pointer-events-none',
        )}
      >
        <div className="px-4 sm:px-6 lg:px-10 py-6 max-h-[70dvh] overflow-y-auto">
          {active === 'categories' && (
            categoriesContent ?? (
              // Fixed height (unlike the "Categories for you" modal's 520px —
              // this is a slim hover dropdown, not a full-screen modal) so
              // Categories/Subcategories each get their own internal scroll
              // once the list is long, instead of growing the whole bar
              // downward — the Alibaba mega-menu pattern.
              <CategoriesMegaContent categories={categories} onShopCategory={onShopCategory} fixedHeight={380} />
            )
          )}
          {active === 'flash-sale' && (
            <FlashSaleMegaContent flashDeals={premiumDeals ?? flashDeals} premium={!!premiumDeals} countdown={premiumDeals ? null : countdown} onProductClick={onProductClick} onViewAll={() => { setActive(null); onNavigate('/#deals'); }} />
          )}
          {active === 'top-picks' && (
            <TopPicksMegaContent topPicks={topPicks} bestRated={bestRated} onProductClick={onProductClick} onViewAll={() => { setActive(null); onNavigate('/?sort=popularity'); }} />
          )}
          {active === 'featured-sellers' && (
            <FeaturedSellersMegaContent topStores={topStores} onStoreClick={onStoreClick} />
          )}
          {active === 'about' && (
            <AboutMegaContent onNavigate={onNavigate} />
          )}
        </div>
      </div>
    </div>
  );
}

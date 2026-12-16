import type { ReactNode } from 'react';
import { clsx } from 'clsx';
import { Star, Users, BadgeCheck, Award, Store } from 'lucide-react';
import { CoverImage } from '@/components/comman/ui';
import { storeCoverGradient } from '../StorefrontContext';
import type { StoreLayout } from '@/utils/storeBrand';
import { TRUST_MIN_SAMPLES } from '@/utils/sellerTrust';
import { gradeChipLabel, subjectChipLabel, languageChipLabel } from '@/constants/storeTeaching';

const SELLER_TYPE_LABEL: Record<string, string> = {
  educator:       'Education Specialist',
  creator:        'Content Creator',
  retailer:       'Bookshop & Supplies',
  brand_business: 'Brand / Business',
  freelancer:     'Freelancer',
};

function StoreBadges({ badges, sellerType }: { badges: string[]; sellerType: string | null }) {
  const items: { label: string; icon: ReactNode; cls: string }[] = [];
  const safeBadges = badges ?? [];

  if (safeBadges.includes('top_seller'))
    items.push({ label: 'Top Seller', icon: <Award size={10} />, cls: 'bg-amber-100 text-amber-700 border-amber-200' });
  if (safeBadges.includes('verified'))
    items.push({ label: 'Verified seller', icon: <BadgeCheck size={10} />, cls: 'bg-blue-50 text-blue-600 border-blue-200' });
  if (safeBadges.includes('featured'))
    items.push({ label: 'Featured', icon: <Star size={10} />, cls: 'bg-purple-50 text-purple-600 border-purple-200' });

  const specialistLabel = sellerType ? SELLER_TYPE_LABEL[sellerType] : null;
  if (specialistLabel)
    items.push({ label: specialistLabel, icon: <BadgeCheck size={10} />, cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' });

  if (!items.length) return null;
  return (
    <div className="flex flex-wrap gap-[5px] mt-[8px]">
      {items.map(b => (
        <span key={b.label} className={clsx('inline-flex items-center gap-[3px] px-[7px] py-[3px] rounded-full text-[12px] font-semibold border', b.cls)}>
          {b.icon}{b.label}
        </span>
      ))}
    </div>
  );
}

/** Grades / subjects / languages the store set in Customize store (fixed lists). Hidden when all three are empty. */
function TeachingChips({ grades, subjects, languages, centered, light }: { grades: string[]; subjects: string[]; languages: string[]; centered?: boolean; light?: boolean }) {
  const groups = [
    { title: 'Grades', items: grades.map(gradeChipLabel).filter((x): x is string => !!x) },
    { title: 'Subjects', items: subjects.map(subjectChipLabel).filter((x): x is string => !!x) },
    { title: 'Languages', items: languages.map(languageChipLabel).filter((x): x is string => !!x) },
  ].filter(g => g.items.length);
  if (!groups.length) return null;
  return (
    <div className={clsx('flex flex-wrap items-center gap-x-4 gap-y-1.5 mt-2', centered && 'justify-center')}>
      {groups.map(g => (
        <div key={g.title} className="flex flex-wrap items-center gap-[5px]">
          <span className={clsx('text-[12px] font-semibold', light ? 'text-slate' : 'text-[rgba(255,255,255,0.7)]')}>{g.title}</span>
          {g.items.map(i => (
            <span key={i} className={clsx('px-2 py-[2px] rounded-full text-[12px] font-medium border', light ? 'bg-cream text-charcoal border-bone' : 'bg-white/15 text-white border-white/25')}>{i}</span>
          ))}
        </div>
      ))}
    </div>
  );
}

export interface IdentityBannerStore {
  gradesServed?: string[];
  subjects?: string[];
  teachingLanguages?: string[];
  name: string;
  logo: string | null;
  coverImage: string | null;
  tagline: string | null;
  description?: string | null;
  badges?: string[];
  sellerType?: string | null;
  reviewCount?: number;
  averageRating?: number;
  followersCount?: number;
}

export interface IdentityBannerFlags {
  layout?: 'standard' | 'compact' | 'immersive';
  showBadges?: boolean;
  showFollowerCount?: boolean;
  showProductCount?: boolean;
  showRating?: boolean;
  descriptionMaxLines?: number | null;
}

/**
 * The store page's identity banner (cover, logo, name, headline, counts). ONE component used by the public store page
 * and by the seller's Customize-store preview, so they cannot drift. Buttons (Follow / Message) and the banner carousel
 * are passed in by the caller; the preview passes none.
 */
type ClassicProps = {
  store: IdentityBannerStore;
  flags?: IdentityBannerFlags | null;
  /** Listed-product count shown next to the followers. */
  total: number;
  primaryColor: string;
  /** Cover gradient when there is no banner photo (seller theme); default = Edudeen blue. */
  coverGradient?: string;
  /** Replaces the cover photo (store banner carousel). */
  background?: ReactNode;
  actions?: ReactNode;
};

function ClassicBanner({ store, flags, total, primaryColor, coverGradient, background, actions }: ClassicProps) {
  const bannerLayout = flags?.layout ?? 'standard';
  const showBadges        = flags?.showBadges        !== false;
  const showFollowerCount = flags?.showFollowerCount !== false;
  const showProductCount  = flags?.showProductCount  !== false;
  const showRating        = flags?.showRating        !== false;
  const descriptionClampCls = flags?.descriptionMaxLines
    ? { 1: 'line-clamp-1', 2: 'line-clamp-2', 3: 'line-clamp-3' }[Math.min(flags.descriptionMaxLines, 3)]
    : '';

  return (
    <CoverImage
      className={clsx(
        // aspect-[4/1] matches the recommended 1600x400 banner upload: past the min-height floor
        // (narrow/phone widths) it keeps the container's crop ratio locked to the image's own, so a
        // wide desktop page never crops more off the top/bottom than the editor's own preview shows.
        // min-w-0: with aspect-ratio + a min-height floor the browser raises the box's automatic
        // min-width to (min-height x 4) = 840px on a phone, which made the whole page scroll sideways.
        'flex aspect-[4/1] w-full min-w-0',
        bannerLayout === 'compact' ? 'min-h-[150px] sm:min-h-[180px] items-end' :
        bannerLayout === 'immersive' ? 'min-h-[320px] sm:min-h-[380px] lg:min-h-[440px] items-center' :
        'min-h-[210px] sm:min-h-[240px] lg:min-h-[270px] items-end',
      )}
      src={store.coverImage}
      loading="eager"
      overlay
      overlayClassName={bannerLayout === 'immersive' ? 'bg-black/50' : 'bg-black/40'}
      fallbackClassName=""
      fallbackStyle={{ background: coverGradient ?? storeCoverGradient(primaryColor) }}
      backgroundOverride={background}
    >
      <div className={clsx('px-4 sm:px-6 lg:px-10 w-full max-w-[1480px] mx-auto', bannerLayout === 'compact' ? 'py-3 sm:py-4' : 'py-4 sm:py-5')}>
        <div className={clsx(
          'flex gap-5 sm:gap-6',
          bannerLayout === 'immersive' ? 'flex-col items-center text-center' : 'flex-col sm:flex-row items-start sm:items-center',
        )}>
          <div className={clsx(
            'rounded-[18px] bg-white flex items-center justify-center shrink-0 outline outline-2 outline-white/40',
            bannerLayout === 'compact' ? 'w-[52px] h-[52px]' : bannerLayout === 'immersive' ? 'w-[96px] h-[96px] sm:w-[108px] sm:h-[108px]' : 'w-[60px] h-[60px] sm:w-[72px] sm:h-[72px]',
          )}>
            {store.logo
              ? <img loading="lazy" decoding="async" src={store.logo} alt={store.name} className="w-full h-full rounded-[18px] object-cover" />
              : <Store size={bannerLayout === 'compact' ? 24 : 36} style={{ color: primaryColor }} />}
          </div>

          <div className={clsx('flex-1 min-w-0', bannerLayout === 'immersive' && 'flex-none max-w-2xl')}>
            <h1 className={clsx('font-bold text-white mb-[4px] leading-tight', bannerLayout === 'compact' ? 'text-[17px]' : bannerLayout === 'immersive' ? 'text-[28px] sm:text-[34px]' : 'text-[19px] sm:text-[22px]')}>{store.name}</h1>
            {store.tagline && bannerLayout !== 'compact' && (
              <p className="text-[12.5px] sm:text-[13.5px] text-[rgba(255,255,255,0.85)] font-medium -mt-[2px] mb-[4px]">{store.tagline}</p>
            )}
            {showBadges && <div className={clsx(bannerLayout === 'immersive' && 'flex justify-center')}><StoreBadges badges={store.badges ?? []} sellerType={store.sellerType ?? null} /></div>}
            {store.description && bannerLayout !== 'compact' && (
              <p className={clsx('text-[12px] sm:text-[13px] text-[rgba(255,255,255,0.8)] mt-[6px] mb-[4px] max-w-2xl', descriptionClampCls || 'line-clamp-1')}>{store.description}</p>
            )}
            {bannerLayout !== 'compact' && (
              <TeachingChips grades={store.gradesServed ?? []} subjects={store.subjects ?? []} languages={store.teachingLanguages ?? []} centered={bannerLayout === 'immersive'} />
            )}
            <div className={clsx('flex items-center gap-[5px] text-[12px] text-[rgba(255,255,255,0.7)] mt-[6px]', bannerLayout === 'immersive' && 'justify-center')}>
              {showRating && (store.reviewCount ?? 0) >= TRUST_MIN_SAMPLES && (
                <>
                  <Star size={13} className="fill-current" style={{ color: primaryColor }} />
                  <span>{(store.averageRating ?? 0).toFixed(1)} ({(store.reviewCount ?? 0).toLocaleString()} reviews)</span>
                  <span className="mx-1">·</span>
                </>
              )}
              {showFollowerCount && (
                <>
                  <Users size={13} />
                  <span>{(store.followersCount ?? 0).toLocaleString()} followers</span>
                </>
              )}
              {showProductCount && (
                <>
                  <span className="mx-1">·</span>
                  <span>{total} products</span>
                </>
              )}
            </div>
          </div>

          {actions && <div className="flex flex-wrap gap-2 items-center justify-center shrink-0 sm:flex-row">{actions}</div>}
        </div>
      </div>
    </CoverImage>
  );
}

/**
 * The four light layouts (info BELOW the banner instead of on top of it). Same data and flags as the classic header; the
 * banner itself stays a clean picture. Text uses normal dark-on-white colours, so any banner photo is fine.
 */
function LightBanner({ layout, store, flags, total, primaryColor, coverGradient, background, actions }: ClassicProps & { layout: Exclude<StoreLayout, 'classic'> }) {
  const showBadges        = flags?.showBadges        !== false;
  const showFollowerCount = flags?.showFollowerCount !== false;
  const showProductCount  = flags?.showProductCount  !== false;
  const showRating        = flags?.showRating        !== false;
  const short = flags?.layout === 'compact';
  const hasRating = showRating && (store.reviewCount ?? 0) >= TRUST_MIN_SAMPLES;
  const centered = layout === 'centered';

  const bannerH =
    layout === 'bar' ? 'min-h-[110px] @xl:min-h-[130px] @4xl:min-h-[150px]'
    : layout === 'card' ? (short ? 'min-h-[170px] @xl:min-h-[200px]' : 'min-h-[200px] @xl:min-h-[240px] @4xl:min-h-[280px]')
    : short ? 'min-h-[130px] @xl:min-h-[160px] @4xl:min-h-[190px]' : 'min-h-[170px] @xl:min-h-[210px] @4xl:min-h-[250px]';

  const cover = (
    <CoverImage
      className={clsx('w-full min-w-0', layout === 'bar' ? '' : 'aspect-[4/1]', bannerH)}
      src={store.coverImage}
      loading="eager"
      fallbackClassName=""
      fallbackStyle={{ background: coverGradient ?? storeCoverGradient(primaryColor) }}
      backgroundOverride={background}
    />
  );

  const logoSize = layout === 'bar' ? 'size-12' : layout === 'card' ? 'size-[72px] @xl:size-[88px]' : 'size-20 @xl:size-24';
  const logo = (
    <div className={clsx(
      'bg-white flex items-center justify-center shrink-0 overflow-hidden',
      logoSize,
      centered ? 'rounded-full' : layout === 'bar' ? 'rounded-xl' : 'rounded-2xl',
      layout === 'below' || centered ? 'ring-4 ring-white shadow-md border border-bone' : 'border border-bone',
    )}>
      {store.logo
        ? <img loading="lazy" decoding="async" src={store.logo} alt={store.name} className="w-full h-full object-cover" />
        : <Store size={layout === 'bar' ? 22 : 34} style={{ color: primaryColor }} aria-hidden />}
    </div>
  );

  const counts = (
    <div className={clsx('flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[12.5px] text-slate', centered && 'justify-center')}>
      {hasRating && (
        <>
          <Star size={13} className="fill-current" style={{ color: primaryColor }} aria-hidden />
          <span className="font-semibold text-carbon">{(store.averageRating ?? 0).toFixed(1)}</span>
          <span>({(store.reviewCount ?? 0).toLocaleString()} reviews)</span>
          {(showFollowerCount || showProductCount) && <span aria-hidden className="mx-1">·</span>}
        </>
      )}
      {showFollowerCount && (<><Users size={13} aria-hidden /><span>{(store.followersCount ?? 0).toLocaleString()} followers</span></>)}
      {showProductCount && (<>{showFollowerCount && <span aria-hidden className="mx-1">·</span>}<span>{total} products</span></>)}
    </div>
  );

  const title = (
    <>
      <h1 className={clsx('font-bold text-carbon leading-tight', layout === 'bar' ? 'text-[17px] @xl:text-[19px] truncate' : 'text-[21px] @xl:text-[26px]')}>{store.name}</h1>
      {store.tagline && <p className={clsx('text-[13px] @xl:text-[14px] text-charcoal font-medium mt-0.5', layout === 'bar' && 'truncate')}>{store.tagline}</p>}
    </>
  );

  const details = layout === 'bar' ? null : (
    <>
      {showBadges && <div className={clsx(centered && 'flex justify-center')}><StoreBadges badges={store.badges ?? []} sellerType={store.sellerType ?? null} /></div>}
      {store.description && <p className={clsx('text-[13px] text-slate mt-2 max-w-3xl line-clamp-2', centered && 'mx-auto')}>{store.description}</p>}
      <TeachingChips light centered={centered} grades={store.gradesServed ?? []} subjects={store.subjects ?? []} languages={store.teachingLanguages ?? []} />
    </>
  );

  const frame = 'px-4 @xl:px-6 @4xl:px-10 w-full max-w-[1480px] mx-auto';

  if (layout === 'bar') {
    return (
      <div className="@container">
        {cover}
        <div className="bg-white border-b border-bone">
          <div className={clsx(frame, 'py-3 flex flex-wrap items-center gap-x-4 gap-y-3')}>
            {logo}
            <div className="min-w-0 flex-1 basis-[200px]">
              {title}
              <div className="mt-1">{counts}</div>
            </div>
            {actions && <div className="flex flex-wrap gap-2 items-center">{actions}</div>}
          </div>
        </div>
      </div>
    );
  }

  if (layout === 'card') {
    return (
      <div className="@container bg-cream/60">
        {cover}
        <div className={clsx(frame, '-mt-12 @xl:-mt-16 relative z-[1] pb-4')}>
          <div className="rounded-2xl bg-white border border-bone shadow-lg p-4 @xl:p-5 flex flex-col @4xl:flex-row @4xl:items-center gap-4 @4xl:gap-6">
            <div className="flex items-start @xl:items-center gap-4 min-w-0 flex-1">
              {logo}
              <div className="min-w-0 flex-1">
                {title}
                {details}
                <div className="mt-2">{counts}</div>
              </div>
            </div>
            {actions && <div className="flex flex-wrap gap-2 items-center @4xl:justify-end shrink-0">{actions}</div>}
          </div>
        </div>
      </div>
    );
  }

  // 'below' and 'centered'
  return (
    <div className="@container">
      {cover}
      <div className="bg-white">
        <div className={clsx(frame, 'pb-5')}>
          <div className={clsx('flex gap-3 @xl:gap-5', centered ? 'flex-col items-center text-center' : 'flex-col @xl:flex-row @xl:items-end')}>
            <div className={clsx('relative z-[1]', centered ? '-mt-12 @xl:-mt-14' : '-mt-10 @xl:-mt-12')}>{logo}</div>
            <div className={clsx('min-w-0 flex-1', centered ? 'max-w-3xl' : '@xl:pb-1 pt-1')}>
              {title}
              {details}
              <div className="mt-2">{counts}</div>
            </div>
            {actions && <div className={clsx('flex flex-wrap gap-2 items-center', centered ? 'justify-center' : '@xl:pb-1')}>{actions}</div>}
          </div>
        </div>
      </div>
    </div>
  );
}

/** The store page header. `layout` = the seller's store layout (default 'classic': info over the banner). One component for the public page and the preview. */
export function StoreIdentityBanner(props: ClassicProps & { layout?: StoreLayout }) {
  const { layout = 'classic', ...rest } = props;
  return layout === 'classic' ? <ClassicBanner {...rest} /> : <LightBanner layout={layout} {...rest} />;
}
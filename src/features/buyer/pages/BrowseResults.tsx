import { PlacementBanner } from '@/components/comman/marketplace/PlacementBanner';
import { ScrollRow } from '@/components/comman/ui/ScrollRow';
import { formatPrice } from '@/utils/formatPrice';
import { useCurrencyPreference } from '@/contexts/CurrencyPreferenceContext';
import type { PromotionPlacement } from '@/api/services/banner';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { clsx } from 'clsx';
import { SearchX, X, ChevronLeft, ChevronRight, ChevronDown, Check, List, LayoutGrid } from 'lucide-react';
import { useWishlistContext } from '@/contexts/WishlistContext';
import { useCartContext } from '@/contexts/CartContext';
import { useCategoryTree, categoryPath } from '@/hooks/marketplace/useCategoryTree';
import { apiBrowseProducts, type MarketplaceProduct, type MarketplaceSortBy } from '@/api/services/marketplace';
import { apiGetTrendingSearches } from '@/api/services/search';
import { useT } from '@/contexts/languageCtx';
import { EDUCATION_LEVELS } from '@/api/services/product';
import { CURRICULA, CURRICULUM_LABEL } from '@/constants/learning';
import { CLASS_LEVELS, canonicalClass, classLabel, isClassValue } from '@/constants/classLevels';
import { useBrowsePath } from './browsePathCtx';
import { browsePath } from '@/utils/browsePath';
import { FILE_TYPES, LANGUAGES, RESOURCE_TYPES, fileTypeLabel, languageLabel, parseTypeList, resourceTypeLabel } from '@/constants/resourceTypes';
import { useFilterCounts } from '@/hooks/marketplace/useFilterCounts';
import { ShoppingForBar } from '@/features/buyer/components/ShoppingForBar';
import { useChildren, childLevelLabel } from '@/hooks/useChildren';
import type { CategoryNode } from '@/api/services/categories';
import { BuyerNavbar, Breadcrumb, Footer, EmptyState } from '@/components/comman/ui';
import { ResourceCard, ResourceCardSkeleton } from '@/components/comman/marketplace/ResourceCard';
import {
  FiltersButton, FiltersDrawer, Section, RadioRow, PRICE_NO_MAX, ITEM_TYPES, sameRange, usePriceBuckets, type MarketplaceFilters,
} from '@/components/comman/marketplace/FiltersDrawer';

// The shop's browse layout — the homepage in browse mode (`/?category=…` / `/?search=…`, see HomeBrowse) and the Learn pages.
// Every filter lives in the URL and is applied on the server, so results page
// past the first screen and a filtered view can be shared or bookmarked.

// 28 = full rows at 7 / 4 / 2 columns, so the grid has no gap before the last page.
const PAGE_SIZE = 28;

const SORTS: { value: MarketplaceSortBy | ''; label: string }[] = [
  { value: '',           label: 'Newest' },
  { value: 'popularity', label: 'Most popular' },
  { value: 'rating',     label: 'Top rated' },
  { value: 'price_asc',  label: 'Price: low to high' },
  { value: 'price_desc', label: 'Price: high to low' },
];
const TYPE_TO_PARAM: Record<string, 'physical' | 'digital'> = {
  Physical: 'physical', Digital: 'digital',
};
const PARAM_TO_TYPE: Record<string, string> = { physical: 'Physical', digital: 'Digital', educational: 'Digital' /* old links */ };
const GRADE_LABEL = new Map<string, string>(EDUCATION_LEVELS.map(l => [l.value, l.label]));

const num = (v: string | null) => (v != null && v !== '' && Number.isFinite(Number(v)) ? Number(v) : undefined);

/** URL ⇄ filter state. */
/** Filters a landing page pins (/free, /resources/:type): the URL cannot change them and their controls are hidden. */
export type LockedFilters = { free?: boolean; resourceType?: string };

function useBrowseState(lockedFormat?: 'course', locked?: LockedFilters) {
  const lockedFree = !!locked?.free;
  const lockedType = locked?.resourceType;
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const pretty = useBrowsePath(); // /browse/:class/:subject? : the class (and category) live in the path
  const state = {
    q: (params.get('search') ?? params.get('q') ?? '').trim(),
    cat: params.get('cat') ?? '',
    grade: params.get('grade') ?? '',
    // One or several classes: ?class=class-1,class-2,class-3 (each one is its own filter chip). /browse/:class paths hold one.
    classes: pretty ? [pretty.cls] : Array.from(new Set((params.get('class') ?? '').split(',').map(s => s.trim()).filter(isClassValue))).slice(0, 18),
    /** The first selected class (single-class dropdowns, child pre-selection). */
    cls: pretty ? pretty.cls : (((params.get('class') ?? '').split(',').map(s => s.trim()).find(isClassValue)) ?? ''),
    // /courses pins the format to "course": a stray ?type= / ?format= in the URL cannot change what is listed.
    type: lockedFormat ? '' : params.get('type') ?? '',
    format: (lockedFormat ?? (params.get('format') === 'course' ? 'course' : '')) as 'course' | '',
    resourceTypes: lockedType ? [lockedType] : parseTypeList(params.get('resourceType'), RESOURCE_TYPES),
    fileTypes: parseTypeList(params.get('fileType'), FILE_TYPES),
    languages: parseTypeList(params.get('language'), LANGUAGES),
    unit: (params.get('unit') ?? '').trim().slice(0, 60),
    practice: params.get('practice') === '1',
    min: num(params.get('min')),
    max: num(params.get('max')),
    rating: num(params.get('rating')),
    free: lockedFree || params.get('free') === '1',
    exact: params.get('exact') === '1',
    board: params.get('board') ?? '',
    age: num(params.get('age')),
    sort: (params.get('sort') ?? '') as MarketplaceSortBy | '',
    page: Math.min(1000, Math.max(1, Math.floor(num(params.get('page')) ?? 1))),
    /** Several subjects at once (a child's interests): results from all of them, interleaved. */
    subjects: (params.get('subjects') ?? '').split(',').map(s => s.trim()).filter(Boolean).slice(0, 6),
  };
  const update = useCallback((rawPatch: Record<string, string | number | boolean | undefined | null>, keepPage = false, replace = false) => {
    // On the pinned /courses view nothing may change the format / type (the drawer, chips and "Clear all" all go through here).
    const pinned = [...(lockedFormat ? ['format', 'type'] : []), ...(lockedFree ? ['free', 'min', 'max'] : []), ...(lockedType ? ['resourceType'] : [])];
    const patch = pinned.length ? Object.fromEntries(Object.entries(rawPatch).filter(([k]) => !pinned.includes(k))) : rawPatch;
    if (pretty && 'class' in patch) {
      // Changing / clearing the class leaves the pretty path: another class -> its own pretty URL, none -> the plain category view.
      const next = new URLSearchParams(params);
      for (const [k, v] of Object.entries(patch)) {
        if (k === 'class') continue;
        if (v === undefined || v === null || v === '' || v === false) next.delete(k);
        else next.set(k, v === true ? '1' : String(v));
      }
      if (!keepPage) next.delete('page');
      const newCls = typeof patch.class === 'string' && isClassValue(patch.class) ? patch.class : '';
      // Several classes picked: leave the pretty path and keep them as ?class=a,b (+ the category).
      const multi = typeof patch.class === 'string' && patch.class.includes(',') ? patch.class : '';
      if (multi) next.set('class', multi);
      if (!newCls && pretty.subject) next.set('category', pretty.subject);
      const qs = next.toString();
      const base = newCls ? browsePath(newCls, pretty.subject) : '/';
      navigate(`${base}${qs ? `?${qs}` : (!newCls && !pretty.subject && !multi ? '?browse=1' : '')}`, replace ? { replace: true } : undefined);
      return;
    }
    setParams(prev => {
      const next = new URLSearchParams(prev);
      for (const [k, v] of Object.entries(patch)) {
        if (v === undefined || v === null || v === '' || v === false) next.delete(k);
        else next.set(k, v === true ? '1' : String(v));
      }
      if (!keepPage) next.delete('page');
      return next;
    }, replace ? { replace: true } : undefined);
  }, [setParams, pretty, params, navigate, lockedFormat, lockedFree, lockedType]);
  return { state, update, params };
}

export function BrowseResults({ title, eyebrow, intro, breadcrumb, categoryId, subcategories, showCategoryFilter, emptyHint, fixedGrade, subcategoryHref = categoryPath, subcategoriesLabel, bannerPlacement, showMainCategories = false, aside, lockedFormat, locked, onTotal }: {
  locked?: LockedFilters;
  /** Result count after each load (landing pages use it for noindex on an empty page). */
  onTotal?: (total: number) => void;
  /** /courses: list only this delivery format. Hides the Type controls and adds Language + Rating quick filters. */
  lockedFormat?: 'course';
  /** Extra block under the heading (e.g. "Read our guide" on class pages). */
  aside?: React.ReactNode;
  showMainCategories?: boolean;
  title: string;
  eyebrow?: string;
  intro?: string | null;
  breadcrumb: { label: string; path?: string }[];
  categoryId?: string;
  subcategories?: CategoryNode[];
  showCategoryFilter: boolean;
  emptyHint: string;
  /** Landing pages pin the grade; the grade filter is hidden then. */
  fixedGrade?: string;
  subcategoryHref?: (node: CategoryNode) => string;
  subcategoriesLabel?: string;
  /** Admin banners / paid promotions shown above the results (Admin → Banners). */
  bannerPlacement?: PromotionPlacement;
}) {
  const navigate = useNavigate();
  const t = useT();
  const { state, update } = useBrowseState(lockedFormat, locked);
  const prettyPath = useBrowsePath();
  const { currency: prefCurrency, convertBetween, ratesLoaded } = useCurrencyPreference();
  // The price filter lives in PKR (catalogue currency); the chip shows it in the currency the buyer picked.
  const chipCur = ratesLoaded ? prefCurrency : 'PKR';
  const chipMoney = (pkr: number) => formatPrice(chipCur === 'PKR' ? pkr : Math.round(convertBetween(pkr, 'PKR', chipCur) * 100) / 100, chipCur);
  const { tree, byId } = useCategoryTree();
  // Main-category switcher (shop views only): main categories that have products; the active one is the root of the open category.
  const mainCategories = showMainCategories ? tree.filter(c => (c.productCount ?? 0) > 0) : [];
  const activeRootId = categoryId ? (byId.get(categoryId)?.ancestors[0]?._id ?? categoryId) : '';
  const pillBase = 'shrink-0 rounded-full border px-4 py-[7px] min-h-11 inline-flex items-center text-[13.5px] font-medium no-underline transition-colors';
  const { isWishlisted, wishlisting, toggleWishlist } = useWishlistContext();
  const { addToCart, adding, error: cartError, clearError: clearCartError } = useCartContext();
  const [addToCartFailedId, setAddToCartFailedId] = useState<string | null>(null);
  const lastAddAttemptRef = useRef<string | null>(null);
  useEffect(() => {
    if (!cartError || !lastAddAttemptRef.current) return;
    const failedId = lastAddAttemptRef.current;
    setAddToCartFailedId(failedId);
    const t = setTimeout(() => { setAddToCartFailedId(id => id === failedId ? null : id); clearCartError(); }, 2600);
    return () => clearTimeout(t);
  }, [cartError, clearCartError]);
  const handleAddToCart = useCallback((e: React.MouseEvent, id: string, variantId: string, type: 'physical' | 'digital') => {
    e.stopPropagation();
    if (!variantId) return;
    lastAddAttemptRef.current = variantId;
    setAddToCartFailedId(prev => prev === variantId ? null : prev);
    addToCart(id, variantId, type);
  }, [addToCart]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [products, setProducts] = useState<MarketplaceProduct[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [view, setView] = useBrowseView();
  /** Typo tolerance info from the API: results are for `corrected` (typed `original`), or `didYouMean` is a hint. */
  const [fix, setFix] = useState<{ corrected?: string; original?: string; didYouMean?: string }>({});

  // "Shopping for" a child: pre-apply their level once per selected child (as a normal, removable grade filter).
  const { selected: activeChild } = useChildren();
  const appliedChild = useRef('');
  useEffect(() => {
    if (!activeChild || fixedGrade || appliedChild.current === activeChild._id) return;
    appliedChild.current = activeChild._id;
    // Exact class when the child has one, else their level.
    const childClass = canonicalClass(activeChild.gradeLabel);
    if (!state.grade && !state.cls && state.age == null) update(childClass ? { class: childClass } : { grade: activeChild.educationLevel }, false, true);
  }, [activeChild, fixedGrade, state.grade, state.cls, state.age, update]);

  const effectiveCategory = categoryId ?? (state.cat || undefined);
  const maxPrice = state.free ? 0 : state.max;
  const subjectsKey = state.subjects.join('\n');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    const subjects = subjectsKey ? subjectsKey.split('\n') : [];
    const base = {
      categoryId: effectiveCategory,
      productType: TYPE_TO_PARAM[PARAM_TO_TYPE[state.type] ?? ''],
      educationLevel: fixedGrade ?? (state.grade || undefined),
      minPrice: state.free ? undefined : state.min,
      maxPrice,
      minRating: state.rating,
      sortBy: state.sort || undefined,
      curriculum: state.board || undefined,
      age: state.age,
      classValue: state.classes.length ? state.classes.join(',') : undefined,
      format: state.format || undefined,
      resourceType: state.resourceTypes.length ? state.resourceTypes.join(',') : undefined,
      fileType: state.fileTypes.length ? state.fileTypes.join(',') : undefined,
      language: state.languages.length ? state.languages.join(',') : undefined,
      unit: state.unit || undefined,
      practice: state.practice || undefined,
      exact: state.exact,
      page: state.page,
    };
    const request = subjects.length >= 2
      // One search per subject, then the results are interleaved (A1 B1 C1 A2 ...), duplicates dropped.
      // Each subject's first 48 matches are fetched once; paging happens here so every page mixes all subjects.
      ? Promise.all(subjects.map(s => apiBrowseProducts({ ...base, page: 1, q: s, limit: 48 }).catch(() => null))).then(list => {
          const seen = new Set<string>();
          const merged: MarketplaceProduct[] = [];
          const longest = Math.max(0, ...list.map(r => r?.data?.products?.length ?? 0));
          for (let i = 0; i < longest; i++) {
            for (const r of list) {
              const p = r?.data?.products?.[i];
              if (p && !seen.has(p._id)) { seen.add(p._id); merged.push(p); }
            }
          }
          const start = (state.page - 1) * PAGE_SIZE;
          return { data: { products: merged.slice(start, start + PAGE_SIZE), total: merged.length }, correctedQuery: undefined, originalQuery: undefined, didYouMean: undefined };
        })
      : apiBrowseProducts({ ...base, q: subjects[0] || state.q || undefined, limit: PAGE_SIZE });
    request
      .then(res => {
        if (cancelled) return;
        setProducts(res.data?.products ?? []);
        setTotal(res.data?.total ?? 0);
        setFix({ corrected: res.correctedQuery, original: res.originalQuery, didYouMean: res.didYouMean });
      })
      .catch(err => { if (!cancelled) setError(err instanceof Error ? err.message : 'Could not load resources.'); })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [state.q, effectiveCategory, state.type, state.grade, state.min, maxPrice, state.free, state.rating, state.sort, state.board, state.age, state.classes.join(','), state.format, state.resourceTypes.join(','), state.fileTypes.join(','), state.languages.join(','), state.unit, state.practice, state.exact, state.page, reload, fixedGrade, subjectsKey]);

  useEffect(() => { if (!loading && !error) onTotal?.(total); }, [loading, error, total, onTotal]);

  // Back to the top of the results when the page number changes.
  useEffect(() => { window.document.getElementById('browse-top')?.scrollIntoView({ block: 'start' }); }, [state.page]);

  // The shared drawer's shape ⇄ the URL.
  const drawerFilters: MarketplaceFilters = {
    priceRange: [state.min ?? 0, state.max ?? PRICE_NO_MAX],
    // ONE Type group: the old `format=course` and `type=physical|digital` URL params both still work and show here.
    type: lockedFormat ? [] : state.format === 'course' ? ['Online course'] : state.type && PARAM_TO_TYPE[state.type] ? [PARAM_TO_TYPE[state.type]] : [],
    minRating: state.rating ?? null,
    onSale: false,
    resourceType: locked?.resourceType ? undefined : state.resourceTypes,
    fileType: state.fileTypes,
    language: state.languages,
    unit: state.unit,
    practice: state.practice,
  };
  const applyDrawer = (f: MarketplaceFilters) => update({
    min: f.priceRange[0] > 0 ? f.priceRange[0] : undefined,
    max: f.priceRange[1] < PRICE_NO_MAX ? f.priceRange[1] : undefined,
    type: f.type[0] && f.type[0] !== 'Online course' ? TYPE_TO_PARAM[f.type[0]] : undefined,
    format: f.type[0] === 'Online course' ? 'course' : undefined,
    rating: f.minRating ?? undefined,
    resourceType: f.resourceType?.length ? f.resourceType.join(',') : undefined,
    fileType: f.fileType?.length ? f.fileType.join(',') : undefined,
    language: f.language?.length ? f.language.join(',') : undefined,
    unit: f.unit?.trim() ? f.unit.trim() : undefined,
    practice: f.practice ? '1' : undefined,
  });
  // Option counts (only while the drawer is open; they respect category + class + search + type; null = none shown).
  const filterCounts = useFilterCounts(drawerOpen, {
    categoryId: effectiveCategory,
    classValue: state.classes.length ? state.classes.join(',') : undefined,
    q: state.q || undefined,
    productType: TYPE_TO_PARAM[PARAM_TO_TYPE[state.type] ?? ''],
  });
  // Quick-filter row (above the results): reads/writes the same params as the drawer.
  const { buckets: priceBuckets } = usePriceBuckets();
  const typeValue = state.format === 'course' ? 'Online course' : state.type && PARAM_TO_TYPE[state.type] ? PARAM_TO_TYPE[state.type] : '';
  const setTypeValue = (v: string) => update({ type: v && v !== 'Online course' ? TYPE_TO_PARAM[v] : undefined, format: v === 'Online course' ? 'course' : undefined });
  const priceValue = (() => {
    if (state.free || (state.min == null && state.max == null)) return '';
    const cur: [number, number] = [state.min ?? 0, state.max ?? PRICE_NO_MAX];
    const i = priceBuckets.findIndex(b => sameRange(b.range, cur));
    return i >= 0 ? String(i) : 'custom';
  })();
  const clearAll = () => update({ resourceType: undefined, fileType: undefined, language: undefined, unit: undefined, practice: undefined, subjects: undefined, format: undefined, board: undefined, age: undefined, class: undefined, cat: undefined, grade: undefined, type: undefined, min: undefined, max: undefined, rating: undefined, free: undefined, sort: undefined });

  const catName = state.cat ? tree.flatMap(c => [c, ...(c.children ?? [])]).find(c => c._id === state.cat)?.name : null;
  const chips: { key: string; label: string; clear: () => void }[] = [
    ...(showCategoryFilter && state.cat ? [{ key: 'cat', label: catName ?? 'Category', clear: () => update({ cat: undefined }) }] : []),
    ...(state.board ? [{ key: 'board', label: CURRICULUM_LABEL[state.board] ?? state.board, clear: () => update({ board: undefined }) }] : []),
    ...(state.age != null ? [{ key: 'age', label: `For age ${state.age}`, clear: () => update({ age: undefined }) }] : []),
    // One chip per selected class; removing one keeps the others.
    ...state.classes.map(c => ({
      key: `class-${c}`,
      label: activeChild && state.classes.length === 1 && c === canonicalClass(activeChild.gradeLabel) ? `${t('For')} ${activeChild.name} (${classLabel(c)})` : classLabel(c),
      clear: () => update({ class: state.classes.filter(x => x !== c).join(',') || undefined }),
    })),
    ...(state.grade && !fixedGrade ? [{ key: 'grade', label: activeChild && state.grade === activeChild.educationLevel ? `${t('For')} ${activeChild.name} (${childLevelLabel(activeChild)})` : GRADE_LABEL.get(state.grade) ?? state.grade, clear: () => update({ grade: undefined }) }] : []),
    ...(state.subjects.length ? [{ key: 'subjects', label: state.subjects.join(', '), clear: () => update({ subjects: undefined }) }] : []),
    ...(state.format && !lockedFormat ? [{ key: 'format', label: 'Online courses', clear: () => update({ format: undefined }) }] : []),
    ...(state.type ? [{ key: 'type', label: PARAM_TO_TYPE[state.type] ?? state.type, clear: () => update({ type: undefined }) }] : []),
    ...(locked?.resourceType ? [] : state.resourceTypes).map(v => ({
      key: `rt-${v}`, label: resourceTypeLabel(v) ?? v,
      clear: () => update({ resourceType: state.resourceTypes.filter(x => x !== v).join(',') || undefined }),
    })),
    ...state.fileTypes.map(v => ({
      key: `ft-${v}`, label: fileTypeLabel(v),
      clear: () => update({ fileType: state.fileTypes.filter(x => x !== v).join(',') || undefined }),
    })),
    ...state.languages.map(v => ({
      key: `lang-${v}`, label: languageLabel(v),
      clear: () => update({ language: state.languages.filter(x => x !== v).join(',') || undefined }),
    })),
    ...(state.unit ? [{ key: 'unit', label: state.unit, clear: () => update({ unit: undefined }) }] : []),
    ...(state.practice ? [{ key: 'practice', label: 'Has online practice', clear: () => update({ practice: undefined }) }] : []),
    ...(state.free && !locked?.free ? [{ key: 'free',label: 'Free only', clear: () => update({ free: undefined }) }] : []),
    ...(!state.free && (state.min != null || state.max != null)
      ? [{ key: 'price', label: `${chipMoney(state.min ?? 0)} – ${state.max != null ? chipMoney(state.max) : 'any'}`, clear: () => update({ min: undefined, max: undefined }) }]
      : []),
    ...(state.rating ? [{ key: 'rating', label: `${state.rating}★ & up`, clear: () => update({ rating: undefined }) }] : []),
  ];

  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const from = total === 0 ? 0 : (state.page - 1) * PAGE_SIZE + 1;
  const to = Math.min(total, state.page * PAGE_SIZE);
  // An old link / bookmark with ?page= beyond the last page: land on the last page instead of "29–9 of 9" and an empty list.
  useEffect(() => {
    if (!loading && !error && total > 0 && state.page > pages) update({ page: pages === 1 ? undefined : pages }, true, true);
  }, [loading, error, total, state.page, pages, update]);

  return (
    <div className="bg-white min-h-full">
      <div className="sticky top-[var(--navbar-top,0px)] z-50"><BuyerNavbar /></div>

      <main id="browse-top" className="max-w-[1480px] mx-auto px-[5%] md:px-[4%] pt-4 md:pt-6 pb-12 scroll-mt-28">
        <ShoppingForBar className="mb-3" />
        <Breadcrumb className="mb-1" items={breadcrumb} />

        {bannerPlacement && <PlacementBanner placement={bannerPlacement} className="mb-5" />}
        <header className="mb-5">
          {eyebrow && <p className="text-[12px] font-bold tracking-[0.15em] uppercase text-brand-royal mb-1">{eyebrow}</p>}
          <h1 className="font-serif font-normal text-[28px] md:text-[36px] leading-[1.15] text-carbon text-balance">{title}</h1>
          {intro && <p className="text-[14.5px] text-graphite mt-2 max-w-[70ch]">{intro}</p>}
        </header>
        {aside}

        {mainCategories.length > 0 && (
          <nav aria-label="Main categories" className="mb-3"><ScrollRow className="flex gap-2 pb-2">
            <Link
              to={prettyPath ? browsePath(prettyPath.cls) : '/?browse=1'}
              aria-current={!activeRootId ? 'page' : undefined}
              className={clsx(pillBase, !activeRootId ? 'border-brand-royal bg-brand-royal text-white' : 'border-bone bg-white text-carbon hover:border-brand-orange hover:text-brand-orange')}
            >
              {t('All')}
            </Link>
            {mainCategories.map(c => (
              <Link
                key={c._id}
                to={prettyPath && c.slug ? browsePath(prettyPath.cls, c.slug) : categoryPath(c)}
                aria-current={c._id === activeRootId ? 'page' : undefined}
                className={clsx(pillBase, c._id === activeRootId ? 'border-brand-royal bg-brand-royal text-white' : 'border-bone bg-white text-carbon hover:border-brand-orange hover:text-brand-orange')}
              >
                {c.name}
              </Link>
            ))}
          </ScrollRow></nav>
        )}

        {subcategories && subcategories.length > 0 && (
          <nav aria-label={subcategoriesLabel ?? 'Subcategories'} className="mb-4"><ScrollRow className="flex gap-2 pb-2">
            {subcategories.filter(s => s.productCount !== 0).map(s => (
              <Link
                key={s._id}
                to={subcategoryHref(s)}
                className="shrink-0 rounded-full border border-bone bg-white px-4 py-[7px] min-h-11 inline-flex items-center text-[13.5px] font-medium text-carbon no-underline hover:border-brand-orange hover:text-brand-orange transition-colors"
              >
                {s.name}{typeof s.productCount === 'number' && <span className="text-slate ms-1.5">{s.productCount}</span>}
              </Link>
            ))}
          </ScrollRow></nav>
        )}

        {state.q && fix.corrected && !loading && (
          <p className="mb-3 text-[14.5px] text-graphite" role="status">
            {t('Showing results for')} <b className="text-carbon">{fix.corrected}</b>.{' '}
            {t('Search instead for')}{' '}
            <button type="button" onClick={() => update({ exact: true })} className="p-0 bg-transparent border-none cursor-pointer text-brand-royal font-semibold underline underline-offset-2">{fix.original ?? state.q}</button>
          </p>
        )}
        {state.q && !fix.corrected && fix.didYouMean && !loading && (
          <p className="mb-3 text-[14.5px] text-graphite" role="status">
            {t('Did you mean')}{' '}
            <Link to={`/?search=${encodeURIComponent(fix.didYouMean)}`} className="text-brand-royal font-semibold underline underline-offset-2">{fix.didYouMean}</Link>?
          </p>
        )}

        {/* Quick filters: the same URL params as the drawer (Class, Board, Type, Price). One scrolling row on phones. */}
        <nav aria-label="Quick filters" className="mb-3">
          <ScrollRow className="flex items-center gap-2 pb-1">
            <FiltersButton label="All filters" count={chips.length} onClick={() => setDrawerOpen(true)} />
            <ChipSelect label="Class" value={state.classes.length > 1 ? '' : state.cls} onChange={v => update({ class: v || undefined })} options={CLASS_LEVELS.map(c => ({ value: c.value, label: c.label }))} />
            <ChipSelect label="Board" value={state.board} onChange={v => update({ board: v || undefined })} options={CURRICULA.map(c => ({ value: c.value, label: c.label }))} />
            {lockedFormat ? (
              <>
                <ChipSelect label="Language" value={state.languages.length === 1 ? state.languages[0] : ''} onChange={v => update({ language: v || undefined })} options={LANGUAGES.map(l => ({ value: l.value, label: l.label }))} />
                <ChipSelect label="Rating" value={state.rating ? String(state.rating) : ''} onChange={v => update({ rating: v || undefined })} options={[4, 3].map(n => ({ value: String(n), label: `${n}★ & up` }))} />
              </>
            ) : (
              <ChipSelect label="Type" value={typeValue} onChange={setTypeValue} options={ITEM_TYPES.map(o => ({ value: o.value, label: o.label }))} />
            )}
            {!locked?.free && (
              <ChipSelect
                label="Price"
                value={priceValue}
                onChange={v => {
                  const b = v === '' ? null : priceBuckets[Number(v)];
                  update({ min: b && b.range[0] > 0 ? b.range[0] : undefined, max: b && b.range[1] < PRICE_NO_MAX ? b.range[1] : undefined, free: undefined });
                }}
                options={[...priceBuckets.map((b, i) => ({ value: String(i), label: b.label })), ...(priceValue === 'custom' ? [{ value: 'custom', label: chips.find(c => c.key === 'price')?.label ?? 'Custom' }] : [])]}
              />
            )}
          </ScrollRow>
        </nav>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-3 mb-3">
          <SortMenu value={state.sort} defaultLabel={state.q ? 'Relevance' : 'Newest'} onChange={v => update({ sort: v || undefined })} />
          {!locked?.free && (
            <label className="inline-flex items-center gap-2 min-h-11 text-[14px] -mx-3 px-3 font-medium text-carbon cursor-pointer select-none">
              <input type="checkbox" id="browse-free" checked={state.free} onChange={e => update({ free: e.target.checked || undefined })} className="w-4 h-4 accent-brand-orange" />
              Free only
            </label>
          )}
          {(lockedFormat ? [] : ([['course', 'Online courses']] as const)).map(([val, label]) => (
            <button
              key={val}
              type="button"
              aria-pressed={state.format === val}
              onClick={() => update({ format: state.format === val ? undefined : val })}
              className={clsx('rounded-full border px-4 py-[7px] min-h-11 text-[13.5px] font-medium cursor-pointer transition-colors', state.format === val ? 'border-brand-royal bg-brand-royal text-white' : 'border-bone bg-white text-carbon hover:border-brand-orange hover:text-brand-orange')}
            >
              {label}
            </button>
          ))}
          <p className="ms-auto text-[13.5px] text-slate tabular-nums" aria-live="polite">
            {loading ? 'Searching…' : total === 0 ? 'No results' : `${from.toLocaleString()}–${to.toLocaleString()} of ${total.toLocaleString()} ${total === 1 ? 'result' : 'results'}`}
          </p>
          <ViewToggle value={view} onChange={setView} />
        </div>

        {chips.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 mb-5">
            {chips.map(c => (
              <button
                key={c.key}
                type="button"
                onClick={c.clear}
                aria-label={`Remove filter ${c.label}`}
                className="inline-flex items-center gap-1.5 rounded-full bg-brand-pale-orange/60 text-brand-deep-orange px-3 py-[5px] text-[13px] font-semibold border-none cursor-pointer hover:bg-brand-pale-orange"
              >
                {c.label} <X size={13} />
              </button>
            ))}
            <button type="button" onClick={clearAll} className="text-[13px] font-semibold text-carbon underline underline-offset-4 bg-transparent border-none cursor-pointer">
              Clear all
            </button>
          </div>
        )}

        {error ? (
          <div role="alert" className="text-center py-16">
            <p className="text-[14px] text-error mb-3">{error}</p>
            <button type="button" onClick={() => setReload(r => r + 1)} className="rounded-full bg-carbon text-white px-5 py-2 text-[14px] font-semibold border-none cursor-pointer">Try again</button>
          </div>
        ) : loading ? (
          view === 'list' ? (
            <div className="border-t border-bone">
              {Array.from({ length: 5 }, (_, i) => (
                <div key={i} className="flex gap-4 sm:gap-6 py-5 border-b border-bone animate-pulse">
                  <div className="w-[112px] sm:w-[168px] aspect-square rounded-xl bg-bone shrink-0" />
                  <div className="flex-1"><div className="h-3 w-1/3 bg-bone rounded" /><div className="h-4 w-3/4 bg-bone rounded mt-3" /><div className="h-3 w-1/4 bg-bone rounded mt-3" /></div>
                </div>
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-x-2 md:gap-x-3 gap-y-4 items-start">
              {Array.from({ length: 8 }, (_, i) => <ResourceCardSkeleton key={i} />)}
            </div>
          )
        ) : products.length === 0 ? (
          <>
            <EmptyState
              icon={<SearchX size={28} className="text-slate" />}
              title={state.q ? `Nothing found for “${state.q}”` : 'No resources here yet'}
              description={chips.length ? 'Try removing a filter.' : emptyHint}
              action={chips.length ? { label: 'Clear filters', onClick: clearAll } : { label: 'Browse all resources', onClick: () => navigate('/') }}
            />
            {state.q && <SearchEmptyHelp didYouMean={fix.didYouMean} categories={tree} />}
          </>
        ) : (
          <div className={view === 'list' ? 'border-t border-bone' : 'grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7 gap-x-2 md:gap-x-3 gap-y-4 items-start'}>
            {products.map((p, i) => {
              const dv = (p.variants ?? []).find(v => v.isDefault) ?? p.variants?.[0];
              const vId = dv?._id ?? '';
              return (
                <ResourceCard
                  key={p._id}
                  index={i}
                  layout={view}
                  product={p}
                  onClick={slug => navigate(`/product/${slug}`)}
                  isWishlisted={isWishlisted(p._id, vId)}
                  isWishlisting={wishlisting === vId}
                  onToggleWishlist={(e, id, variantId) => { e.stopPropagation(); if (variantId) toggleWishlist(id, variantId); }}
                  onAddToCart={handleAddToCart}
                  isAdding={!!vId && adding === vId}
                  addToCartFailed={!!vId && addToCartFailedId === vId}
                />
              );
            })}
          </div>
        )}

        {!loading && !error && pages > 1 && (
          <nav aria-label="Pages" className="flex items-center justify-center gap-1.5 mt-10">
            <button
              type="button" disabled={state.page <= 1} onClick={() => update({ page: state.page - 1 }, true)}
              aria-label="Previous page"
              className="size-10 rounded-full border border-bone bg-white flex items-center justify-center cursor-pointer disabled:opacity-40 disabled:cursor-default"
            ><ChevronLeft size={18} /></button>
            {pageList(state.page, pages).map((n, i) => n === '…'
              ? <span key={`gap-${i}`} className="px-1 text-slate">…</span>
              : (
                <button
                  key={n} type="button" onClick={() => update({ page: n === 1 ? undefined : n }, true)}
                  aria-current={n === state.page ? 'page' : undefined}
                  className={clsx(
                    'min-w-10 h-10 px-2 rounded-full text-[14px] font-semibold border cursor-pointer tabular-nums',
                    n === state.page ? 'bg-carbon border-carbon text-white' : 'bg-white border-bone text-carbon hover:border-carbon',
                  )}
                >{n}</button>
              ))}
            <button
              type="button" disabled={state.page >= pages} onClick={() => update({ page: state.page + 1 }, true)}
              aria-label="Next page"
              className="size-10 rounded-full border border-bone bg-white flex items-center justify-center cursor-pointer disabled:opacity-40 disabled:cursor-default"
            ><ChevronRight size={18} /></button>
            <select
              aria-label="Go to page"
              value={state.page}
              onChange={e => { const n = Number(e.target.value); update({ page: n === 1 ? undefined : n }, true); }}
              className="ms-2 h-10 rounded-full border border-bone bg-white px-3 text-[14px] font-semibold text-carbon cursor-pointer"
            >
              {Array.from({ length: pages }, (_, i) => i + 1).map(n => (
                <option key={n} value={n}>{`Page ${n} of ${pages}`}</option>
              ))}
            </select>
          </nav>
        )}
      </main>

      <Footer />

      <FiltersDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        filters={drawerFilters}
        onChange={applyDrawer}
        onClear={clearAll}
        total={total}
        counts={lockedFormat || locked ? null : filterCounts /* counts ignore pinned filters, so none are shown on landing pages */}
        hidePrice={!!locked?.free}
        showOnSale={false}
        hideType={!!lockedFormat}
        categories={showCategoryFilter ? tree : []}
        selectedCategory={showCategoryFilter ? state.cat : ''}
        onCategoryChange={id => update({ cat: id || undefined })}
        extraActiveCount={(state.grade ? 1 : 0) + state.classes.length + (state.free ? 1 : 0) + (state.board ? 1 : 0) + (state.age != null ? 1 : 0)}
      >
        <Section title="Exam board" hint="Resources that follow your child's syllabus">
          <RadioRow name="f-board" label="Any board" checked={!state.board} onChange={() => update({ board: undefined })} />
          {CURRICULA.map(c => (
            <RadioRow key={c.value} name="f-board" label={c.label} checked={state.board === c.value} onChange={() => update({ board: c.value })} />
          ))}
        </Section>
        <Section title="Class" hint="Resources that suit your child's exact class">
          <div id="f-class" role="group" aria-label="Class" className="flex flex-wrap gap-2">
            {CLASS_LEVELS.map(c => {
              const on = state.classes.includes(c.value);
              return (
                <button
                  key={c.value}
                  type="button"
                  aria-pressed={on}
                  onClick={() => update({ class: (on ? state.classes.filter(x => x !== c.value) : [...state.classes, c.value]).join(',') || undefined })}
                  className={clsx('rounded-full border px-3.5 py-2 text-[14px] font-medium cursor-pointer', on ? 'bg-brand-royal text-white border-brand-royal' : 'bg-white text-carbon border-[#8a959d]')}
                >{c.label}</button>
              );
            })}
          </div>
        </Section>
        {/* Old links with ?age= or ?grade= still filter the same way (shown as removable chips above the results);
            there is no second age / grade group any more. */}
      </FiltersDrawer>
    </div>
  );
}

/** A small dropdown pill for the quick-filter row: shows its name until a value is picked, then the value (filled). */
function ChipSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  const active = value !== '';
  return (
    <label className="relative shrink-0 inline-flex">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={e => onChange(e.target.value)}
        className={clsx(
          'appearance-none rounded-full border ps-4 pe-9 min-h-11 text-[13.5px] font-medium cursor-pointer transition-colors max-w-[220px] truncate',
          'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange',
          active ? 'border-brand-royal bg-brand-royal text-white' : 'border-bone bg-white text-carbon hover:border-brand-orange',
        )}
      >
        <option value="">{label}</option>
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <ChevronDown size={15} aria-hidden className={clsx('pointer-events-none absolute end-3 top-1/2 -translate-y-1/2', active ? 'text-white' : 'text-slate')} />
    </label>
  );
}

type BrowseView = 'grid' | 'list';
const VIEW_KEY = 'edudeen.browseView';

/** Grid/list choice — remembered per browser (a convenience, so storage may fail). */
function useBrowseView(): [BrowseView, (v: BrowseView) => void] {
  const [view, setView] = useState<BrowseView>(() => {
    try { return localStorage.getItem(VIEW_KEY) === 'list' ? 'list' : 'grid'; } catch { return 'grid'; }
  });
  const set = useCallback((v: BrowseView) => {
    setView(v);
    try { localStorage.setItem(VIEW_KEY, v); } catch { /* storage unavailable */ }
  }, []);
  return [view, set];
}

/** "Sort by: Newest ⌄" — opens a small menu of sort orders. */
function SortMenu({ value, onChange, defaultLabel }: { value: MarketplaceSortBy | ''; onChange: (v: MarketplaceSortBy | '') => void; defaultLabel: string }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const labelOf = (s: { value: string; label: string }) => (s.value === '' ? defaultLabel : s.label);
  const current = SORTS.find(s => s.value === value) ?? SORTS[0];

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        id="browse-sort"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        className="inline-flex items-center gap-2 rounded-full bg-transparent border-none px-2 py-[9px] text-[15px] text-carbon cursor-pointer hover:bg-[#f3f5f6]"
      >
        <span>Sort by:</span>
        <b className="font-bold">{labelOf(current)}</b>
        <ChevronDown size={17} className={clsx('transition-transform', open && 'rotate-180')} aria-hidden />
      </button>
      {open && (
        <ul role="listbox" aria-label="Sort by" className="absolute start-0 top-full mt-1 z-30 min-w-[220px] list-none m-0 p-1.5 bg-white border border-bone rounded-xl shadow-[0_12px_32px_rgba(0,0,0,0.12)]">
          {SORTS.map(s => (
            <li key={s.value || 'newest'}>
              <button
                type="button"
                role="option"
                aria-selected={s.value === value}
                onClick={() => { onChange(s.value); setOpen(false); }}
                className={clsx(
                  'w-full flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg text-start text-[14px] border-none cursor-pointer',
                  s.value === value ? 'bg-[#f3f5f6] font-bold text-carbon' : 'bg-transparent text-carbon hover:bg-[#f7f8f9]',
                )}
              >
                {labelOf(s)}
                {s.value === value && <Check size={15} className="text-success" aria-hidden />}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** List / grid switch — a pill with the active view ringed in green. */
function ViewToggle({ value, onChange }: { value: BrowseView; onChange: (v: BrowseView) => void }) {
  const opt = (v: BrowseView, Icon: typeof List, label: string) => (
    <button
      type="button"
      onClick={() => onChange(v)}
      aria-pressed={value === v}
      aria-label={label}
      title={label}
      className={clsx(
        'size-[38px] rounded-full flex items-center justify-center cursor-pointer transition-colors',
        value === v ? 'bg-[#e9f8f0] border-2 border-[#3ccf8e] text-carbon' : 'bg-transparent border-2 border-transparent text-carbon hover:bg-[#f3f5f6]',
      )}
    >
      <Icon size={18} aria-hidden />
    </button>
  );
  return (
    <div role="group" aria-label="View" className="inline-flex items-center gap-1 p-[3px] rounded-full border border-bone bg-white">
      {opt('list', List, 'List view')}
      {opt('grid', LayoutGrid, 'Grid view')}
    </div>
  );
}

/** No results: a "did you mean" hint, trending searches and popular categories (reuses the trending endpoint). */
function SearchEmptyHelp({ didYouMean, categories }: { didYouMean?: string; categories: CategoryNode[] }) {
  const t = useT();
  const [trending, setTrending] = useState<string[]>([]);
  useEffect(() => {
    let cancelled = false;
    apiGetTrendingSearches(8).then(r => { if (!cancelled) setTrending((r.data ?? []).map(x => x.query)); }).catch(() => {});
    return () => { cancelled = true; };
  }, []);
  const cats = categories.filter(c => c.slug || c._id).slice(0, 8);
  const pill = 'rounded-full border border-bone bg-white px-4 py-[7px] min-h-11 inline-flex items-center text-[13.5px] font-medium text-carbon no-underline hover:border-brand-orange hover:text-brand-orange transition-colors';
  return (
    <div className="max-w-[720px] mx-auto mt-2 mb-6 text-center space-y-6">
      {didYouMean && (
        <p className="text-[15px] text-graphite">{t('Did you mean')} <Link to={`/?search=${encodeURIComponent(didYouMean)}`} className="text-brand-royal font-semibold underline underline-offset-2">{didYouMean}</Link>?</p>
      )}
      {trending.length > 0 && (
        <div>
          <h2 className="text-[12px] font-bold tracking-[0.15em] uppercase text-slate mb-2">{t('Trending searches')}</h2>
          <div className="flex flex-wrap justify-center gap-2">{trending.map(q => <Link key={q} to={`/?search=${encodeURIComponent(q)}`} className={pill}>{q}</Link>)}</div>
        </div>
      )}
      {cats.length > 0 && (
        <div>
          <h2 className="text-[12px] font-bold tracking-[0.15em] uppercase text-slate mb-2">{t('Popular categories')}</h2>
          <div className="flex flex-wrap justify-center gap-2">{cats.map(c => <Link key={c._id} to={categoryPath(c)} className={pill}>{c.name}</Link>)}</div>
        </div>
      )}
    </div>
  );
}

/** 1 … 4 5 [6] 7 8 … 20 */
function pageList(current: number, total: number): (number | '…')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const out: (number | '…')[] = [1];
  const lo = Math.max(2, current - 1);
  const hi = Math.min(total - 1, current + 1);
  if (lo > 2) out.push('…');
  for (let n = lo; n <= hi; n++) out.push(n);
  if (hi < total - 1) out.push('…');
  out.push(total);
  return out;
}

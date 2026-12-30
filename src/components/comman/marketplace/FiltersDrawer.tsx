import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useFocusTrap } from '@/components/comman/ui/useFocusTrap';
import { clsx } from 'clsx';
import { Check, SlidersHorizontal, Star, X } from 'lucide-react';
import type { CategoryNode } from '@/api/services/categories';
import { useCurrencyPreference } from '@/contexts/CurrencyPreferenceContext';
import { currencyDecimals, currencySymbolOf, formatPrice } from '@/utils/formatPrice';
import { FILE_TYPES, LANGUAGES, RESOURCE_TYPES } from '@/constants/resourceTypes';
import type { FilterCounts } from '@/api/services/marketplace';
import { useT } from '@/contexts/languageCtx';

/** Label with an optional (count). No count known = just the label. */
function withCount(label: string, n?: number): ReactNode {
  return n === undefined ? label : <>{label} <span className="text-slate text-[14px]" translate="no">({n})</span></>;
}

/** Sentinel for "no upper price limit". */
export const PRICE_NO_MAX = 1_000_000_000;

export interface MarketplaceFilters {
  priceRange: [number, number];
  type: string[];
  minRating: number | null;
  onSale: boolean;
  /** Optional: when present (even empty) the drawer offers the Resource type / File type groups. */
  resourceType?: string[];
  fileType?: string[];
  /** Optional: language codes (ur/en/ar/mixed) and a chapter/unit text. Offered only when present (even empty). */
  language?: string[];
  unit?: string;
  /** Optional: only products with online practice questions. Offered only when present (even false). */
  practice?: boolean;
}

export const EMPTY_FILTERS: MarketplaceFilters = { priceRange: [0, PRICE_NO_MAX], type: [], minRating: null, onSale: false, resourceType: [], fileType: [], language: [], unit: '' };

/** Values are what the pages store in `filters.type`; labels are what the buyer reads. */
export const ITEM_TYPES = [
  { value: 'Physical', label: 'Physical' },
  { value: 'Digital', label: 'Digital download' },
  { value: 'Online course', label: 'Online course' },
];

// Price filters are stored in the catalogue's currency (PKR) - that is what the API compares against - but
// every label, preset and custom input is shown in the currency the buyer picked (PKR or USD).
const BUCKET_EDGES: Record<'PKR' | 'USD', number[]> = {
  PKR: [500, 1000, 2500],
  USD: [2, 5, 10],
};

export const sameRange = (a: [number, number], b: [number, number]) => a[0] === b[0] && a[1] === b[1];

/**
 * The price presets, shown in the currency the buyer picked but stored in PKR (what the API compares against).
 * Shared by the drawer and the chip row above the results, so both always offer the same ranges.
 */
export function usePriceBuckets() {
  const { currency: prefCurrency, convertBetween, ratesLoaded } = useCurrencyPreference();
  // Without rates a USD amount cannot be turned into PKR, so show PKR until they arrive rather than guess.
  const dispCur: string = ratesLoaded ? prefCurrency : 'PKR';
  const toBase = (v: number) => (dispCur === 'PKR' ? v : Math.round(convertBetween(v, dispCur, 'PKR')));
  const fromBase = (v: number) => (dispCur === 'PKR' ? v : Math.round(convertBetween(v, 'PKR', dispCur) * 100) / 100);
  const money = (v: number) => formatPrice(v, dispCur);
  // PKR / USD have hand-picked buckets; a local currency (AED, GBP...) gets the USD ones converted and rounded to 2 significant digits.
  const edges: readonly number[] = BUCKET_EDGES[dispCur as 'PKR' | 'USD']
    ?? BUCKET_EDGES.USD.map(v => {
      const c = convertBetween(v, 'USD', dispCur);
      const mag = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(c, 1))) - 1);
      return Math.max(1, Math.round(c / mag) * mag);
    });
  const buckets: { label: string; range: [number, number] }[] = [
    { label: `Under ${money(edges[0])}`, range: [0, toBase(edges[0])] },
    { label: `${money(edges[0])} to ${money(edges[1])}`, range: [toBase(edges[0]), toBase(edges[1])] },
    { label: `${money(edges[1])} to ${money(edges[2])}`, range: [toBase(edges[1]), toBase(edges[2])] },
    { label: `Over ${money(edges[2])}`, range: [toBase(edges[2]), PRICE_NO_MAX] },
  ];
  return { dispCur, toBase, fromBase, buckets };
}

/** "Filters" pill that opens the drawer — shows how many filters are on. */
export function FiltersButton({ count, onClick, label = 'Filters' }: { count: number; onClick: () => void; label?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-haspopup="dialog"
      className="shrink-0 whitespace-nowrap inline-flex items-center gap-2 rounded-full bg-[#FBF4CC] hover:bg-[#F5E9A6] px-5 py-[10px] text-[15px] font-semibold text-carbon border-none cursor-pointer transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
    >
      <SlidersHorizontal size={17} strokeWidth={2.2} />
      {label}
      {count > 0 && (
        <span className="min-w-[20px] h-[20px] rounded-full bg-brand-orange text-white text-[12px] font-bold flex items-center justify-center px-[5px] leading-none">
          {count}
        </span>
      )}
    </button>
  );
}

export function Section({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <fieldset className="border-0 p-0 m-0 mb-7">
      <legend className="text-[17px] font-bold text-carbon mb-2 p-0">{title}</legend>
      {hint && <p className="text-[14px] text-slate -mt-1 mb-3">{hint}</p>}
      <div className="flex flex-col gap-[2px]">{children}</div>
    </fieldset>
  );
}

export function RadioRow({ name, label, checked, onChange, trailing }: {
  name: string; label: ReactNode; checked: boolean; onChange: () => void; trailing?: ReactNode;
}) {
  return (
    <label className="flex items-center gap-3 py-[7px] cursor-pointer text-[16px] text-carbon">
      <input type="radio" name={name} checked={checked} onChange={onChange} className="peer sr-only" />
      <span
        aria-hidden
        className={clsx(
          'size-[26px] shrink-0 rounded-full border-2 flex items-center justify-center transition-colors',
          'peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-orange',
          checked ? 'border-carbon' : 'border-[#8a959d]',
        )}
      >
        {checked && <span className="size-[12px] rounded-full bg-carbon" />}
      </span>
      <span className="flex-1">{label}</span>
      {trailing}
    </label>
  );
}

export function CheckRow({ label, checked, onChange }: { label: ReactNode; checked: boolean; onChange: () => void }) {
  return (
    <label className="flex items-center gap-3 py-[7px] cursor-pointer text-[16px] text-carbon">
      <input type="checkbox" checked={checked} onChange={onChange} className="peer sr-only" />
      <span
        aria-hidden
        className={clsx(
          'size-[26px] shrink-0 rounded-[4px] border-2 flex items-center justify-center transition-colors',
          'peer-focus-visible:outline peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-brand-orange',
          checked ? 'bg-carbon border-carbon' : 'border-[#8a959d] bg-white',
        )}
      >
        {checked && <Check size={16} strokeWidth={3} className="text-white" />}
      </span>
      <span className="flex-1">{label}</span>
    </label>
  );
}

function Stars({ n }: { n: number }) {
  return (
    <span className="inline-flex items-center gap-[2px]">
      {[1, 2, 3, 4, 5].map(i => (
        <Star key={i} size={15} className={i <= n ? 'text-brand-gold fill-brand-gold' : 'text-bone fill-bone'} />
      ))}
      <span className="ms-1.5">&amp; up</span>
    </span>
  );
}

export function FiltersDrawer({
  open, onClose, filters, onChange, onClear, total,
  categories = [], selectedCategory = '', onCategoryChange = () => {},
  children, extraActiveCount = 0, showOnSale = true, counts = null, hideType = false, hidePrice = false,
}: {
  /** Hide the price group (the page only lists free items, /free). */
  hidePrice?: boolean;
  /** Hide the Type group (the page already pins the type, e.g. /courses). */
  hideType?: boolean;
  open: boolean;
  onClose: () => void;
  filters: MarketplaceFilters;
  onChange: (next: MarketplaceFilters) => void;
  onClear: () => void;
  total: number;
  categories?: CategoryNode[];
  selectedCategory?: string;
  onCategoryChange?: (id: string) => void;
  /** Page-specific sections rendered above the shared ones. */
  children?: ReactNode;
  /** How many of those page-specific filters are on (enables "Clear all"). */
  extraActiveCount?: number;
  /** Hide "On sale" where the page can't filter by it. */
  showOnSale?: boolean;
  /** Optional option counts (null = none shown). */
  counts?: FilterCounts | null;
}) {
  const t = useT();
  const { dispCur, toBase, fromBase, buckets: PRICE_BUCKETS } = usePriceBuckets();
  const bucketMatch = PRICE_BUCKETS.find(b => sameRange(b.range, filters.priceRange));
  const anyPrice = sameRange(filters.priceRange, EMPTY_FILTERS.priceRange);
  const [customOpen, setCustomOpen] = useState(!anyPrice && !bucketMatch);
  const [low, setLow] = useState('');
  const [high, setHigh] = useState('');

  // Keep the custom inputs in step with a range applied elsewhere (URL, chip removal).
  useEffect(() => {
    const isCustom = !anyPrice && !bucketMatch;
    setCustomOpen(isCustom);
    setLow(isCustom && filters.priceRange[0] > 0 ? String(fromBase(filters.priceRange[0])) : '');
    setHigh(isCustom && filters.priceRange[1] < PRICE_NO_MAX ? String(fromBase(filters.priceRange[1])) : '');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filters.priceRange[0], filters.priceRange[1], dispCur]);

  // Focus trap + Esc closes + focus returns to the Filters button; body behind stays put.
  const panelRef = useRef<HTMLDivElement>(null);
  useFocusTrap(panelRef, onClose, open);

  const setType = (t: string | null) => onChange({ ...filters, type: t ? [t] : [] });
  const selectedType = filters.type.length === 1 ? filters.type[0] : null;
  // Chapter / unit is text: applied on Enter or when leaving the box (not on every key, so the list does not reload per letter).
  const [unitText, setUnitText] = useState(filters.unit ?? '');
  useEffect(() => { setUnitText(filters.unit ?? ''); }, [filters.unit]);
  const commitUnit = () => { const v = unitText.trim().slice(0, 60); if (v !== (filters.unit ?? '')) onChange({ ...filters, unit: v }); };
  const toggleIn = (key: 'resourceType' | 'fileType' | 'language', v: string) => {
    const cur = filters[key] ?? [];
    onChange({ ...filters, [key]: cur.includes(v) ? cur.filter(x => x !== v) : [...cur, v] });
  };
  const applyCustom = () => {
    const lo = toBase(Math.max(0, Number(low) || 0));
    const hi = Number(high) > 0 ? toBase(Number(high)) : PRICE_NO_MAX;
    onChange({ ...filters, priceRange: lo <= hi ? [lo, hi] : [hi, lo] });
  };

  const activeCount = (anyPrice ? 0 : 1) + filters.type.length + (filters.resourceType?.length ?? 0) + (filters.fileType?.length ?? 0) + (filters.language?.length ?? 0) + (filters.unit?.trim() ? 1 : 0) + (filters.practice ? 1 : 0) + (filters.minRating ? 1 : 0) + (filters.onSale ? 1 : 0) + (selectedCategory ? 1 : 0) + extraActiveCount;

  return (
    <>
      <div
        className={clsx(
          'fixed inset-0 z-[59] bg-[#0c1b29]/40 transition-opacity duration-300',
          open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none',
        )}
        onClick={onClose}
      />

      <div
        ref={panelRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Filters"
        aria-hidden={!open}
      inert={!open}
        className={clsx(
          'fixed top-0 start-0 h-full w-[min(510px,100vw)] z-[60] bg-white shadow-2xl flex flex-col outline-none',
          'transition-transform duration-300 ease-out',
          open ? 'translate-x-0' : '-translate-x-full rtl:translate-x-full',
        )}
      >
        {/* Header — title + close button inside the panel. */}
        <div className="shrink-0 flex items-center justify-between gap-3 border-b border-bone px-7 sm:px-10 py-4">
          <h2 className="flex items-center gap-2 text-[19px] font-bold text-carbon m-0">
            <SlidersHorizontal size={18} strokeWidth={2.2} /> Filters
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close filters"
            className="size-10 -me-2 flex items-center justify-center rounded-full bg-transparent text-carbon border-none cursor-pointer hover:bg-[#eef1f3] transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
          >
            <X size={24} strokeWidth={2.2} />
          </button>
        </div>

        <div className="brand-scrollbar flex-1 overflow-y-auto overscroll-contain px-7 sm:px-10 pt-6 pb-6">
          {children}

          {showOnSale && (
            <Section title="Special offers">
              <CheckRow label="On sale" checked={filters.onSale} onChange={() => onChange({ ...filters, onSale: !filters.onSale })} />
            </Section>
          )}

          {/* ONE type group (it was "Format" + "Item type"). `Online course` maps to the old format=course. */}
          {!hideType && (
            <Section title="Type">
              <RadioRow name="f-type" label="All types" checked={!selectedType} onChange={() => setType(null)} />
              {ITEM_TYPES.map(t => (
                <RadioRow key={t.value} name="f-type" label={t.label} checked={selectedType === t.value} onChange={() => setType(t.value)} />
              ))}
            </Section>
          )}

          {filters.resourceType && (
            <Section title="Resource type">
              {RESOURCE_TYPES.map(r => (
                <CheckRow key={r.value} label={withCount(r.label, counts?.resourceType?.[r.value])} checked={filters.resourceType!.includes(r.value)} onChange={() => toggleIn('resourceType', r.value)} />
              ))}
            </Section>
          )}
          {filters.fileType && (
            <Section title="File type">
              {FILE_TYPES.map(r => (
                <CheckRow key={r.value} label={withCount(r.label, counts?.fileType?.[r.value])} checked={filters.fileType!.includes(r.value)} onChange={() => toggleIn('fileType', r.value)} />
              ))}
            </Section>
          )}
          {filters.language && (
            <Section title="Language">
              {LANGUAGES.map(r => (
                <CheckRow key={r.value} label={withCount(r.label, counts?.language?.[r.value])} checked={filters.language!.includes(r.value)} onChange={() => toggleIn('language', r.value)} />
              ))}
            </Section>
          )}
          {filters.practice !== undefined && (
            <Section title="Online practice">
              <CheckRow label="Has online practice" checked={!!filters.practice} onChange={() => onChange({ ...filters, practice: !filters.practice })} />
            </Section>
          )}
          {filters.unit !== undefined && (
            <Section title="Chapter / unit">
              <input
                type="text" maxLength={60} value={unitText} aria-label={t('Chapter / unit')} placeholder={t('e.g. Unit 3')}
                onChange={e => setUnitText(e.target.value)}
                onBlur={commitUnit}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); commitUnit(); } }}
                className="w-full min-h-11 rounded-lg border border-[#8a959d] px-3 text-[16px] text-carbon bg-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-brand-orange"
              />
            </Section>
          )}

          {!hidePrice && <Section title={`Price (${currencySymbolOf(dispCur)})`} hint="Before delivery and other fees">
            <RadioRow
              name="f-price" label="Any price" checked={anyPrice && !customOpen}
              onChange={() => { setCustomOpen(false); onChange({ ...filters, priceRange: EMPTY_FILTERS.priceRange }); }}
            />
            {PRICE_BUCKETS.map(b => (
              <RadioRow
                key={b.label} name="f-price" label={b.label} checked={!customOpen && !!bucketMatch && sameRange(bucketMatch.range, b.range)}
                onChange={() => { setCustomOpen(false); onChange({ ...filters, priceRange: b.range }); }}
              />
            ))}
            <RadioRow name="f-price" label="Custom" checked={customOpen} onChange={() => setCustomOpen(true)} />
            {customOpen && (
              <form
                onSubmit={e => { e.preventDefault(); applyCustom(); }}
                className="flex items-center gap-3 ps-[38px] pt-2"
              >
                <input
                  type="number" min={0} step={currencyDecimals(dispCur) ? 0.01 : 1} inputMode="decimal" placeholder="Low" aria-label="Minimum price"
                  value={low} onChange={e => setLow(e.target.value)}
                  className="w-0 flex-1 min-w-0 rounded-lg border border-[#8a959d] px-4 py-3 text-[16px] text-carbon outline-none focus:border-carbon"
                />
                <span className="text-[16px] text-slate">to</span>
                <input
                  type="number" min={0} step={currencyDecimals(dispCur) ? 0.01 : 1} inputMode="decimal" placeholder="High" aria-label="Maximum price"
                  value={high} onChange={e => setHigh(e.target.value)}
                  className="w-0 flex-1 min-w-0 rounded-lg border border-[#8a959d] px-4 py-3 text-[16px] text-carbon outline-none focus:border-carbon"
                />
                <button
                  type="submit" aria-label="Apply price range"
                  className="size-12 shrink-0 rounded-full bg-[#eef1f3] hover:bg-[#e3e8ec] flex items-center justify-center border-none cursor-pointer"
                >
                  <Check size={20} strokeWidth={2.5} className="text-carbon" />
                </button>
              </form>
            )}
          </Section>}

          <Section title="Customer rating">
            <RadioRow name="f-rating" label="Any rating" checked={!filters.minRating} onChange={() => onChange({ ...filters, minRating: null })} />
            {[4, 3].map(n => (
              <RadioRow key={n} name="f-rating" label={<Stars n={n} />} checked={filters.minRating === n} onChange={() => onChange({ ...filters, minRating: n })} />
            ))}
          </Section>

          {categories.length > 0 && (
            <Section title="Category">
              <RadioRow name="f-cat" label="All categories" checked={!selectedCategory} onChange={() => onCategoryChange('')} />
              {/* A category with 0 products is not offered (the selected one stays so it can be unselected). */}
              {categories.filter(c => c._id === selectedCategory || c.productCount !== 0).map(c => (
                <RadioRow
                  key={c._id} name="f-cat" label={c.name} checked={selectedCategory === c._id}
                  onChange={() => onCategoryChange(c._id)}
                  trailing={typeof c.productCount === 'number' ? <span className="text-[14px] text-slate">{c.productCount}</span> : undefined}
                />
              ))}
            </Section>
          )}
        </div>

        <div className="shrink-0 border-t border-bone px-7 sm:px-10 py-4 flex items-center gap-3">
          <button
            type="button"
            onClick={onClear}
            disabled={activeCount === 0}
            className="text-[15px] font-semibold text-carbon bg-transparent border-none px-2 py-3 cursor-pointer underline underline-offset-4 disabled:opacity-40 disabled:no-underline disabled:cursor-default"
          >
            Clear all
          </button>
          <button
            type="button"
            onClick={onClose}
            className="flex-1 rounded-full bg-carbon hover:bg-charcoal text-white text-[15px] font-bold py-[13px] border-none cursor-pointer transition-colors"
          >
            Show {total.toLocaleString()} {total === 1 ? 'result' : 'results'}
          </button>
        </div>
      </div>
    </>
  );
}

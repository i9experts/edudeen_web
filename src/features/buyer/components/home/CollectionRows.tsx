import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { ResourceCardSkeleton } from '@/components/comman/marketplace/ResourceCard';
import { ScrollRow } from '@/components/comman/ui/ScrollRow';
import { apiGetCollectionsOverview, type CollectionOverviewRow } from '@/api/services/classroom';
import type { MarketplaceProduct } from '@/api/services/marketplace';
import { orderOverviewRows, rowHref } from './collectionView';

const PER_ROW = 10;
/** Rows drawn straight away; the rest mount when scrolled near (each row is a strip of product images). */
const EAGER_ROWS = 2;
const CARD_CELL = 'w-[150px] sm:w-[168px] lg:w-[180px] shrink-0 snap-start';

// Kept for the visit, so switching Grid ↔ By collection doesn't refetch.
let cached: CollectionOverviewRow[] | null = null;

function RowSkeleton() {
  return (
    <div className="mb-9" aria-hidden>
      <div className="h-5 w-48 rounded bg-bone animate-pulse mb-2" />
      <div className="h-3.5 w-72 max-w-full rounded bg-bone/70 animate-pulse mb-4" />
      <div className="flex gap-3 overflow-hidden">
        {Array.from({ length: 7 }).map((_, i) => <div key={i} className={CARD_CELL}><ResourceCardSkeleton /></div>)}
      </div>
    </div>
  );
}

/** Mounts its children once the placeholder is within ~one screen of the viewport. */
function LazyRow({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [show, setShow] = useState(() => typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (show || !ref.current) return;
    const io = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) { setShow(true); io.disconnect(); }
    }, { rootMargin: '600px 0px' });
    io.observe(ref.current);
    return () => io.disconnect();
  }, [show]);
  return show ? <>{children}</> : <div ref={ref}><RowSkeleton /></div>;
}

function Row({ row, renderCard }: { row: CollectionOverviewRow; renderCard: (p: MarketplaceProduct, i: number) => ReactNode }) {
  const href = rowHref(row);
  return (
    <section className="mb-9" aria-labelledby={`row-${row.key}`}>
      <div className="flex items-end justify-between gap-4 mb-3">
        <div className="min-w-0">
          <h3 id={`row-${row.key}`} className="m-0 text-[17px] sm:text-[19px] font-bold text-carbon leading-tight">
            {row.title}
            {row.type === 'pick' && <span className="ms-2 align-middle inline-block rounded-full bg-brand-pale-orange text-brand-orange text-[11px] font-semibold px-2 py-[2px]">Edudeen pick</span>}
          </h3>
          <p className="m-0 mt-1 text-[13px] text-slate line-clamp-1">
            {row.subtitle ? `${row.subtitle} · ` : ''}{row.total} resource{row.total === 1 ? '' : 's'}
          </p>
        </div>
        <Link to={href} className="shrink-0 inline-flex items-center gap-0.5 text-[14px] font-bold text-brand-orange no-underline hover:text-brand-deep-orange" aria-label={`See all ${row.title}`}>
          See all <ChevronRight size={16} />
        </Link>
      </div>
      <ScrollRow className="flex gap-3 pb-1 snap-x snap-mandatory">
        {row.products.map((p, i) => <div key={p._id} className={CARD_CELL}>{renderCard(p, i)}</div>)}
      </ScrollRow>
    </section>
  );
}

/**
 * "Shop by collection": every live Edudeen Pick, then the main categories, as horizontal rows of product cards
 * (one request for all rows). Shows `fallback` (the plain grid) if there is nothing to show or the request fails.
 */
export function CollectionRows({ renderCard, fallback, onUnavailable }: {
  renderCard: (p: MarketplaceProduct, i: number) => ReactNode;
  fallback: ReactNode;
  /** Called once when the rows can't be shown and `fallback` takes their place (so the page can load the grid). */
  onUnavailable?: () => void;
}) {
  const [rows, setRows] = useState<CollectionOverviewRow[] | null>(cached);
  const [failed, setFailed] = useState(false);
  // Read once on mount (the page passes a fresh arrow every render; only the first is needed).
  const notify = useRef(onUnavailable);
  useEffect(() => {
    if (cached) { if (cached.length === 0) notify.current?.(); return; }
    let cancelled = false;
    apiGetCollectionsOverview(PER_ROW)
      .then(res => {
        if (cancelled) return;
        cached = orderOverviewRows(res.data ?? []);
        setRows(cached);
        if (cached.length === 0) notify.current?.();
      })
      .catch(() => { if (!cancelled) { setFailed(true); notify.current?.(); } });
    return () => { cancelled = true; };
  }, []);

  if (failed || (rows && rows.length === 0)) return <>{fallback}</>;
  if (!rows) return <div aria-busy="true" aria-label="Loading collections"><RowSkeleton /><RowSkeleton /><RowSkeleton /></div>;
  return (
    <div>
      {rows.map((row, i) => i < EAGER_ROWS
        ? <Row key={row.key} row={row} renderCard={renderCard} />
        : <LazyRow key={row.key}><Row row={row} renderCard={renderCard} /></LazyRow>)}
    </div>
  );
}

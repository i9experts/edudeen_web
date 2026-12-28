import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Brain, CalendarDays, Image as ImageIcon, ClipboardCheck, FileText, Files, Gamepad2, Layers, NotebookPen, Presentation, Printer, ScrollText, BookOpen, FileQuestion, type LucideIcon } from 'lucide-react';
import { SectionHead } from '@/components/comman/marketplace/SectionHead';
import { ScrollRow } from '@/components/comman/ui/ScrollRow';
import { SkeletonBox } from '@/components/comman/ui';
import { useT } from '@/contexts/languageCtx';
import { RESOURCE_TYPES } from '@/constants/resourceTypes';
import { apiGetFilterCounts, type FilterCounts } from '@/api/services/marketplace';

const ICONS: Record<string, LucideIcon> = {
  worksheet: FileText,
  lesson: BookOpen,
  assessment: ClipboardCheck,
  activity_game: Gamepad2,
  unit_plan: Layers,
  presentation: Presentation,
  book_ebook: Files,
  past_paper: ScrollText,
  notes: NotebookPen,
  flashcards: Brain,
  printable: Printer,
  chart_poster: ImageIcon,
  certificate: Award,
  planner: CalendarDays,
};

/**
 * "Shop by resource type": one scroll row (the card in the top card row shows the top 4 of the same data).
 * Each tile links to the existing browse view filtered with ?resourceType=<value>. Counts come from
 * GET /api/products/filter-counts (real data only); a type with no products is not shown, and the whole
 * row stays hidden while loading fails or when no type has a product.
 */
export function ShopByResourceType({ className }: { className?: string }) {
  const t = useT();
  const [state, setState] = useState<{ status: 'loading' | 'ok' | 'error'; counts: FilterCounts | null }>({ status: 'loading', counts: null });
  useEffect(() => {
    let cancelled = false;
    apiGetFilterCounts({})
      .then(res => { if (!cancelled) setState({ status: res?.data ? 'ok' : 'error', counts: res?.data ?? null }); })
      .catch(() => { if (!cancelled) setState({ status: 'error', counts: null }); });
    return () => { cancelled = true; };
  }, []);
  const counts = state.counts;
  if (state.status === 'error') return null;   // no counts = no row (never fake numbers)
  const loaded = state.status === 'ok';
  const tiles = RESOURCE_TYPES
    .filter(r => r.value !== 'other')
    .map(r => ({ ...r, count: counts?.resourceType?.[r.value] ?? 0 }))
    .filter(r => r.count > 0)
    .sort((a, b) => b.count - a.count);

  if (loaded && tiles.length === 0) return null;
  if (!loaded) {
    return (
      <section className={className} aria-hidden>
        <div className="flex gap-3 overflow-hidden">
          {Array.from({ length: 6 }).map((_, i) => <SkeletonBox key={i} height={96} className="w-[120px] shrink-0 rounded-[14px]" />)}
        </div>
      </section>
    );
  }
  return (
    <section className={className}>
      <SectionHead eyebrow="Find the right format" title="Shop by resource type" />
      <ScrollRow className="flex gap-3 pb-1 pt-1 snap-x">
        {tiles.map(r => {
          const Icon = ICONS[r.value] ?? FileQuestion;
          return (
            <Link
              key={r.value}
              to={`/?resourceType=${encodeURIComponent(r.value)}`}
              className="group snap-start shrink-0 w-[128px] sm:w-[148px] min-h-[96px] rounded-[14px] border border-bone bg-white p-3 no-underline flex flex-col items-start justify-between gap-2 hover:border-brand-royal/30 hover:shadow-[0_6px_20px_rgba(19,57,86,0.08)] transition-all"
            >
              <span className="flex size-9 items-center justify-center rounded-full bg-[#eaf2f8] text-brand-royal" aria-hidden><Icon size={18} /></span>
              <span className="min-w-0">
                <span className="block text-[14px] font-semibold text-carbon leading-[1.25] line-clamp-2">{t(r.label)}</span>
                <span className="block text-[12px] text-slate">{r.count} {r.count === 1 ? t('resource') : t('resources')}</span>
              </span>
            </Link>
          );
        })}
      </ScrollRow>
    </section>
  );
}

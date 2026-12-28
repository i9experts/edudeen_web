import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { clsx } from 'clsx';
import { Award, Brain, CalendarDays, Image as ImageIcon, ClipboardCheck, FileText, Files, Gamepad2, Layers, NotebookPen, Presentation, Printer, ScrollText, BookOpen, FileQuestion, type LucideIcon } from 'lucide-react';
import { SkeletonBox } from '@/components/comman/ui';
import { useT } from '@/contexts/languageCtx';
import { RESOURCE_TYPES } from '@/constants/resourceTypes';
import { apiGetFilterCounts, type FilterCounts } from '@/api/services/marketplace';
import { homeCardTintClass } from '@/api/services/homeCards';
import { CARD_ITEM_CLASS, tileSpanClass } from './categoryCardRules';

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
 * "Shop by resource type" as one more card in the home card row (same look as the admin cards):
 * up to 4 tiles = the 4 resource types with the most live products. Shown with 1-4 types; hidden only
 * when none has a product or the counts cannot be loaded (never fake numbers). Each tile links to the
 * existing browse view filtered with ?resourceType=<value>.
 */
export function ResourceTypeCard() {
  const t = useT();
  const [state, setState] = useState<{ status: 'loading' | 'ok' | 'error'; counts: FilterCounts | null }>({ status: 'loading', counts: null });
  useEffect(() => {
    let cancelled = false;
    apiGetFilterCounts({})
      .then(res => { if (!cancelled) setState({ status: res?.data ? 'ok' : 'error', counts: res?.data ?? null }); })
      .catch(() => { if (!cancelled) setState({ status: 'error', counts: null }); });
    return () => { cancelled = true; };
  }, []);

  if (state.status === 'error') return null;
  if (state.status === 'loading') {
    return (
      <div aria-hidden className={clsx('bg-white rounded-2xl border border-bone p-4', CARD_ITEM_CLASS)}>
        <SkeletonBox width="60%" height={20} className="mb-3" /><SkeletonBox height={200} className="rounded-lg" />
      </div>
    );
  }
  const tiles = RESOURCE_TYPES
    .filter(r => r.value !== 'other')
    .map(r => ({ ...r, count: state.counts?.resourceType?.[r.value] ?? 0 }))
    .filter(r => r.count > 0)
    .sort((a, b) => b.count - a.count)
    .slice(0, 4);
  if (!tiles.length) return null;

  return (
    <article className={clsx('flex flex-col rounded-2xl border border-bone p-4 min-w-0', homeCardTintClass('lilac'), CARD_ITEM_CLASS)}>
      <div className="flex items-start justify-between gap-2 mb-3">
        <h2 className="text-[17px] md:text-[19px] font-extrabold text-carbon leading-tight tracking-tight m-0 line-clamp-2 min-h-[2.5em]">{t('Shop by resource type')}</h2>
        <Link to="/?browse=1" aria-label={t('Browse all resources')} className="shrink-0 text-carbon hover:text-brand-royal no-underline mt-0.5">
          <svg aria-hidden viewBox="0 0 24 24" className="w-5 h-5 rtl:rotate-180" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 5 7 7-7 7" /></svg>
        </Link>
      </div>
      <div className="grid grid-cols-2 gap-x-3 gap-y-4 flex-1 content-start">
        {tiles.map((r, i) => {
          const Icon = ICONS[r.value] ?? FileQuestion;
          const span = tileSpanClass(tiles.length, i);
          return (
            <Link key={r.value} to={`/?resourceType=${encodeURIComponent(r.value)}`} className={clsx('group block min-w-0 no-underline', span)}>
              <div className={clsx(span ? 'aspect-[2/1]' : 'aspect-square', 'flex items-center justify-center rounded-lg bg-white text-brand-royal')}>
                <Icon className="size-1/3" strokeWidth={1.6} aria-hidden />
              </div>
              <p className="text-[13px] sm:text-sm text-carbon mt-1.5 mb-0 line-clamp-2 break-words min-h-[2.75em] leading-snug group-hover:text-brand-royal group-hover:underline underline-offset-2">
                {t(r.label)}
                <span className="block text-[12px] text-slate no-underline">{r.count} {r.count === 1 ? t('resource') : t('resources')}</span>
              </p>
            </Link>
          );
        })}
      </div>
      <Link to="/?browse=1" className="mt-3 text-[13px] font-medium text-brand-royal no-underline hover:underline self-start">{t('Browse all resources')}</Link>
    </article>
  );
}

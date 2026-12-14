import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BookOpenText, ChevronRight } from 'lucide-react';
import { apiGuidesForBrowse } from '@/api/services/guides';

type Item = { slug: string; title: string; summary: string };
const cache = new Map<string, Item[]>();
const plain = (t: string) => t.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');

/** "Read our guide" on /browse/:class[/:subject] pages. Renders nothing when no published guide matches. */
export function GuidesForBrowse({ cls, subject }: { cls: string; subject?: string | null }) {
  const key = `${cls}:${subject ?? ''}`;
  const [loaded, setLoaded] = useState<{ key: string; items: Item[] } | null>(null);
  const items = cache.get(key) ?? (loaded?.key === key ? loaded.items : []);
  useEffect(() => {
    if (cache.has(key)) return;
    let alive = true;
    apiGuidesForBrowse(cls, subject)
      .then(r => { cache.set(key, r.data ?? []); if (alive) setLoaded({ key, items: r.data ?? [] }); })
      .catch(() => { if (alive) setLoaded({ key, items: [] }); });
    return () => { alive = false; };
  }, [key, cls, subject]);
  if (!items.length) return null;
  return (
    <aside aria-label="Guides for parents" className="mb-5 grid gap-2 md:grid-cols-2 xl:grid-cols-3">
      {items.map(g => (
        <Link key={g.slug} to={`/guides/${g.slug}`} className="group flex items-start gap-3 rounded-xl border border-bone bg-cream px-4 py-3 no-underline hover:border-brand-orange">
          <BookOpenText size={20} className="shrink-0 mt-0.5 text-brand-orange" aria-hidden />
          <span className="min-w-0">
            <span className="block text-[11.5px] font-bold uppercase tracking-[0.08em] text-slate">Read our guide</span>
            <span className="block text-[14.5px] font-semibold text-carbon leading-snug group-hover:text-brand-orange">{g.title}</span>
            {g.summary && <span className="block text-[12.5px] text-graphite mt-0.5 line-clamp-1">{plain(g.summary)}</span>}
          </span>
          <ChevronRight size={16} className="shrink-0 mt-1 ms-auto text-slate" aria-hidden />
        </Link>
      ))}
    </aside>
  );
}

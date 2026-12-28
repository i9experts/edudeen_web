import { Link } from 'react-router-dom';
import { BookOpen, ChevronDown, ShoppingBag, Store } from 'lucide-react';
import { Breadcrumb } from '@/components/comman/ui';
import { formatItemPrice } from '@/utils/formatPrice';
import { imgUrl } from '@/utils/cloudinaryImage';
import type { GuidePick, PublicGuide } from '@/api/services/guides';
import { GuideText } from './GuideText';
import { fmtGuideDate } from './guideDate';

const anchor = (i: number) => `section-${i + 1}`;


function PickCard({ p }: { p: GuidePick }) {
  return (
    <li className="min-w-0">
      <Link to={`/product/${p.slug}`} className="group block no-underline">
        <div className="aspect-square rounded-xl bg-cream border border-bone overflow-hidden flex items-center justify-center">
          {p.image
            ? <img src={imgUrl(p.image, { w: 360 })} alt={p.name} loading="lazy" className="w-full h-full object-contain group-hover:scale-[1.03] transition-transform" />
            : <BookOpen size={28} className="text-slate" aria-hidden />}
        </div>
        <p className="mt-2 text-[13.5px] font-semibold text-carbon leading-snug line-clamp-2 group-hover:text-brand-orange">{p.name}</p>
      </Link>
      <p className="text-[13px] text-carbon mt-0.5">{p.price != null ? formatItemPrice(p.price, p.currency) : ''}</p>
      {p.store && <Link to={`/shop/${p.storeSlug}`} className="text-[12px] text-slate no-underline hover:underline inline-flex items-center gap-1"><Store size={11} aria-hidden />{p.store}</Link>}
    </li>
  );
}

/** Blog posts only (admin picks it per post): a short "Start selling on Edudeen" card that leads to /become-a-seller. */
function SellerCta() {
  return (
    <aside aria-labelledby="post-cta-title" className="mt-10 rounded-2xl border border-bone bg-[#eaf2f8] p-5 md:p-6">
      <h2 id="post-cta-title" className="font-serif font-normal text-[22px] md:text-[26px] leading-snug text-carbon m-0">Start selling on Edudeen</h2>
      <p className="text-[14.5px] text-carbon mt-1.5 mb-3">Reach buyers across Pakistan with your worksheets, notes, books and courses.</p>
      <ul className="list-disc ps-5 m-0 mb-4 space-y-1 text-[14.5px] text-graphite">
        <li>Sell digital downloads, printed books and online courses</li>
        <li>Get your own store page with your name and logo</li>
        <li>Buyers can browse your store in English and Urdu</li>
      </ul>
      <Link to="/become-a-seller" className="inline-flex items-center justify-center min-h-[44px] w-full sm:w-auto px-5 rounded-lg bg-brand-orange text-white text-[14.5px] font-semibold no-underline hover:bg-brand-deep-orange">Become a seller</Link>
    </aside>
  );
}

/** The guide article (public page and the admin preview use the same view). */
export function GuideView({ guide: g, preview = false }: { guide: PublicGuide; preview?: boolean }) {
  const shopAll = g.links[0]?.path ?? null;
  const post = g.kind === 'post';
  const base = post ? '/blog' : '/guides';
  return (
    <article className="max-w-[1180px] mx-auto">
      <Breadcrumb className="mb-3" items={[{ label: 'Home', path: '/' }, { label: post ? 'Blog' : 'Guides', path: base }, { label: g.title }]} />

      <div className="max-w-[760px]">
        <p className="text-[12px] font-bold tracking-[0.15em] uppercase text-brand-royal mb-1.5">
          {post ? (g.category || 'Blog') : 'Guide'}{!post && g.classRange ? ` · ${g.classRange}` : ''}
        </p>
        <h1 className="font-serif font-normal text-[30px] md:text-[40px] leading-[1.15] text-carbon text-balance">{g.title}</h1>
        {post && g.coverImage && <img src={imgUrl(g.coverImage, { w: 1200 })} alt={g.title} className="mt-4 w-full rounded-xl border border-bone object-cover max-h-[420px]" />}
        <p className="text-[13px] text-slate mt-2">
          By {post && g.authorName ? g.authorName : 'the Edudeen team'}{g.updatedAt ? <> · Updated <time dateTime={g.updatedAt}>{fmtGuideDate(g.updatedAt)}</time></> : null}
          {preview && g.status !== 'published' && <span className="ms-2 inline-block px-2 py-0.5 rounded-full bg-warning-bg text-warning text-[11.5px] font-semibold">Draft preview</span>}
        </p>

        <div className="mt-5 text-[16.5px] leading-[1.65] text-carbon bg-cream border-s-4 border-brand-orange rounded-e-xl px-4 py-0.5 [&_p]:my-3"><GuideText body={g.intro} /></div>

        {g.sections.length > 2 && (
          <nav aria-label="In this guide" className="mt-6 border border-bone rounded-xl px-4 py-3">
            <p className="text-[12px] font-bold uppercase tracking-[0.08em] text-slate mb-1.5">In this guide</p>
            <ol className="list-decimal ps-5 space-y-1 text-[14px]">
              {g.sections.map((s, i) => <li key={i}><a href={`#${anchor(i)}`} className="text-carbon no-underline hover:text-brand-orange">{s.heading}</a></li>)}
            </ol>
          </nav>
        )}

        <div className="text-[16px] leading-[1.75] text-graphite">
          {g.sections.map((s, i) => (
            <section key={i} id={anchor(i)} className="mt-8 scroll-mt-28">
              <h2 className="font-serif font-normal text-[23px] md:text-[26px] leading-snug text-carbon">{s.heading}</h2>
              <GuideText body={s.body} />
            </section>
          ))}
        </div>
        {post && g.ctaType === 'seller' && <SellerCta />}
      </div>

      {g.picks.length > 0 && (
        <section className="mt-10" aria-labelledby="guide-picks">
          <div className="flex flex-wrap items-end justify-between gap-2 mb-4">
            <h2 id="guide-picks" className="font-serif font-normal text-[23px] md:text-[26px] text-carbon">Picks from Edudeen sellers</h2>
            {shopAll && g.pickTotal > g.picks.length && (
              <Link to={shopAll} className="text-[13.5px] text-brand-orange no-underline hover:underline inline-flex items-center gap-1">
                <ShoppingBag size={14} aria-hidden /> See all {g.pickTotal}
              </Link>
            )}
          </div>
          <ul className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-x-4 gap-y-6 list-none p-0 m-0">
            {g.picks.map(p => <PickCard key={p.slug} p={p} />)}
          </ul>
        </section>
      )}

      {g.faqs.length > 0 && (
        <section className="mt-10 max-w-[760px]" aria-labelledby="guide-faq">
          <h2 id="guide-faq" className="font-serif font-normal text-[23px] md:text-[26px] text-carbon mb-3">Frequently asked questions</h2>
          <div className="border border-bone rounded-xl divide-y divide-bone">
            {g.faqs.map((f, i) => (
              <details key={i} className="group px-4 py-3" open={i === 0}>
                <summary className="cursor-pointer list-none flex items-start justify-between gap-3 text-[15px] font-semibold text-carbon">
                  <h3 className="m-0 text-[15px] font-semibold">{f.q}</h3>
                  <ChevronDown size={18} className="shrink-0 mt-0.5 text-slate transition-transform group-open:rotate-180" aria-hidden />
                </summary>
                <p className="mt-2 text-[15px] leading-[1.7] text-graphite">{f.a}</p>
              </details>
            ))}
          </div>
        </section>
      )}

      {g.links.length > 0 && (
        <section className="mt-10" aria-labelledby="guide-shop">
          <h2 id="guide-shop" className="text-[15px] font-semibold text-carbon mb-2">Shop by class and subject</h2>
          <ul className="flex flex-wrap gap-2 list-none p-0 m-0">
            {g.links.map(l => (
              <li key={l.path}><Link to={l.path} className="inline-block px-3 py-1.5 rounded-full border border-bone bg-white text-[13px] text-carbon no-underline hover:border-brand-orange hover:text-brand-orange">{l.label}</Link></li>
            ))}
          </ul>
        </section>
      )}

      {g.related.length > 0 && (
        <section className="mt-10 max-w-[760px]" aria-labelledby="guide-more">
          <h2 id="guide-more" className="text-[15px] font-semibold text-carbon mb-2">{post ? 'More from the blog' : 'More guides'}</h2>
          <ul className="list-none p-0 m-0 space-y-1.5">
            {g.related.map(r => <li key={r.slug}><Link to={`${base}/${r.slug}`} className="text-[14.5px] text-brand-orange no-underline hover:underline">{r.title}</Link></li>)}
          </ul>
        </section>
      )}
    </article>
  );
}

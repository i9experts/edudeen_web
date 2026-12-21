import { Link, useParams } from 'react-router-dom';
import { BookOpen, ChevronRight } from 'lucide-react';
import { BuyerNavbar, Footer } from '@/components/comman/ui';
import { usePageMeta } from '@/hooks/usePageMeta';
import { breadcrumbJsonLd } from '@/utils/seoSchema';
import { SITE_URL } from '@/utils/seo';
import { useLoad } from '@/features/admin/pages/premium/useLoad';
import { apiBlogPost, apiBlogPosts, apiGuide, apiGuides } from '@/api/services/guides';
import { imgUrl } from '@/utils/cloudinaryImage';
import { NotFoundPage } from '@/features/buyer/pages/NotFoundPage';
import { GuideView } from './GuideView';
import { fmtGuideDate } from './guideDate';

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-white min-h-full flex flex-col">
      <div className="sticky top-[var(--navbar-top,0px)] z-50"><BuyerNavbar /></div>
      <main className="flex-1 w-full max-w-[1480px] mx-auto px-[5%] md:px-[4%] pt-4 md:pt-6 pb-14">{children}</main>
      <Footer />
    </div>
  );
}

const plain = (t: string) => t.replace(/\*\*([^*]+)\*\*/g, '$1').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');

/** /guides/:slug */
export function GuidePage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const { data: g, loading, error } = useLoad(() => apiGuide(slug).then(r => r.data), [slug]);
  const url = `${SITE_URL}/guides/${slug}`;
  usePageMeta(g ? {
    title: g.metaTitle.replace(/\s*\|\s*Edudeen\s*$/i, ''),
    description: g.metaDescription || plain(g.intro).slice(0, 160),
    canonical: `/guides/${g.slug}`,
    image: g.picks[0]?.image ?? null,
    type: 'article',
    jsonLd: [
      breadcrumbJsonLd([{ name: 'Home', url: `${SITE_URL}/` }, { name: 'Guides', url: `${SITE_URL}/guides` }, { name: g.title, url }]),
      {
        '@context': 'https://schema.org', '@type': 'Article', headline: g.title, description: g.metaDescription, url, mainEntityOfPage: url,
        ...(g.publishedAt ? { datePublished: g.publishedAt } : {}), ...(g.updatedAt ? { dateModified: g.updatedAt } : {}),
        author: { '@type': 'Organization', name: 'Edudeen', url: `${SITE_URL}/` },
        publisher: { '@type': 'Organization', name: 'Edudeen', logo: { '@type': 'ImageObject', url: `${SITE_URL}/edudeen-logo.png` } },
      },
      ...(g.faqs.length ? [{ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: g.faqs.map(f => ({ '@type': 'Question', name: f.q, acceptedAnswer: { '@type': 'Answer', text: f.a } })) }] : []),
    ],
  } : null);

  if (!loading && (error || !g)) return <NotFoundPage />;
  return (
    <Shell>
      {g ? <GuideView guide={g} /> : (
        <div className="max-w-[760px] animate-pulse">
          <div className="h-4 w-40 bg-bone rounded mb-4" />
          <div className="h-10 w-3/4 bg-bone rounded mb-3" />
          <div className="h-24 w-full bg-cream rounded-xl mb-6" />
          {Array.from({ length: 6 }, (_, i) => <div key={i} className="h-4 w-full bg-bone/70 rounded mb-2.5" />)}
        </div>
      )}
    </Shell>
  );
}

/** /guides */
export function GuidesIndexPage() {
  const { data, loading, error, refetch } = useLoad(() => apiGuides().then(r => r.data), []);
  usePageMeta({
    title: 'Guides for parents and teachers',
    description: 'Practical guides for parents and teachers in Pakistan: Qaida and Quran, Islamic studies, Urdu and English, maths, early years and more, with books from Edudeen sellers.',
    canonical: '/guides',
    noindex: !!data && data.length === 0,
    jsonLd: breadcrumbJsonLd([{ name: 'Home', url: `${SITE_URL}/` }, { name: 'Guides', url: `${SITE_URL}/guides` }]),
  });
  return (
    <Shell>
      <div className="max-w-[900px]">
        <p className="text-[12px] font-bold tracking-[0.15em] uppercase text-brand-royal mb-1.5">Edudeen guides</p>
        <h1 className="font-serif font-normal text-[30px] md:text-[40px] leading-[1.15] text-carbon">Guides for parents and teachers</h1>
        <p className="text-[15.5px] text-graphite mt-2 max-w-[65ch]">Simple, practical advice on what to teach, when to start and which books help, from Qaida to maths. Each guide ends with picks from Edudeen sellers.</p>

        {error ? (
          <div className="mt-8 text-[14px] text-error">{error} <button type="button" onClick={() => void refetch()} className="underline bg-transparent border-0 cursor-pointer text-brand-orange">Try again</button></div>
        ) : loading && !data ? (
          <div className="mt-8 grid gap-3">{Array.from({ length: 4 }, (_, i) => <div key={i} className="h-24 bg-cream rounded-xl animate-pulse" />)}</div>
        ) : !data?.length ? (
          <div className="mt-10 text-center py-10 border border-dashed border-bone rounded-xl">
            <BookOpen size={28} className="text-slate mx-auto mb-2" aria-hidden />
            <p className="text-[14px] text-carbon font-semibold">New guides are on their way</p>
            <p className="text-[13px] text-slate mt-1"><Link to="/" className="text-brand-orange">Browse the shop</Link> in the meantime.</p>
          </div>
        ) : (
          <ul className="mt-8 grid gap-3 list-none p-0 m-0">
            {data.map(g => (
              <li key={g.slug}>
                <Link to={`/guides/${g.slug}`} className="group flex items-start justify-between gap-4 border border-bone rounded-xl px-5 py-4 no-underline hover:border-brand-orange bg-white">
                  <span className="min-w-0">
                    <span className="block font-serif text-[19px] md:text-[21px] text-carbon group-hover:text-brand-orange leading-snug">{g.title}</span>
                    {g.summary && <span className="block text-[14px] text-graphite mt-1 line-clamp-2">{plain(g.summary)}</span>}
                    <span className="block text-[12px] text-slate mt-1.5">{[g.classRange, g.updatedAt ? `Updated ${fmtGuideDate(g.updatedAt)}` : null].filter(Boolean).join(' · ')}</span>
                  </span>
                  <ChevronRight size={18} className="shrink-0 mt-1 text-slate group-hover:text-brand-orange" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Shell>
  );
}

/** /blog/:slug */
export function BlogPostPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const { data: g, loading, error } = useLoad(() => apiBlogPost(slug).then(r => r.data), [slug]);
  const url = `${SITE_URL}/blog/${slug}`;
  usePageMeta(g ? {
    title: g.metaTitle.replace(/\s*\|\s*Edudeen\s*$/i, ''),
    description: g.metaDescription || g.excerpt || plain(g.intro).slice(0, 160),
    canonical: `/blog/${g.slug}`,
    image: g.coverImage ?? null,
    type: 'article',
    jsonLd: [
      breadcrumbJsonLd([{ name: 'Home', url: `${SITE_URL}/` }, { name: 'Blog', url: `${SITE_URL}/blog` }, { name: g.title, url }]),
      {
        '@context': 'https://schema.org', '@type': 'BlogPosting', headline: g.title, description: g.metaDescription || g.excerpt, url, mainEntityOfPage: url,
        ...(g.coverImage ? { image: g.coverImage } : {}),
        ...(g.publishedAt ? { datePublished: g.publishedAt } : {}), ...(g.updatedAt ? { dateModified: g.updatedAt } : {}),
        author: g.authorName ? { '@type': 'Person', name: g.authorName } : { '@type': 'Organization', name: 'Edudeen', url: `${SITE_URL}/` },
        publisher: { '@type': 'Organization', name: 'Edudeen', logo: { '@type': 'ImageObject', url: `${SITE_URL}/edudeen-logo.png` } },
      },
    ],
  } : null);
  if (!loading && (error || !g)) return <NotFoundPage />;
  return (
    <Shell>
      {g ? <GuideView guide={g} /> : (
        <div className="max-w-[760px] animate-pulse">
          <div className="h-4 w-40 bg-bone rounded mb-4" />
          <div className="h-10 w-3/4 bg-bone rounded mb-3" />
          {Array.from({ length: 6 }, (_, i) => <div key={i} className="h-4 w-full bg-bone/70 rounded mb-2.5" />)}
        </div>
      )}
    </Shell>
  );
}

/** /blog */
export function BlogIndexPage() {
  const { data, loading, error, refetch } = useLoad(() => apiBlogPosts().then(r => r.data), []);
  usePageMeta({
    title: 'Edudeen Blog',
    description: 'News, tips and stories from Edudeen: learning ideas for parents and teachers, and updates for sellers.',
    canonical: '/blog',
    noindex: !!data && data.length === 0,
    jsonLd: breadcrumbJsonLd([{ name: 'Home', url: `${SITE_URL}/` }, { name: 'Blog', url: `${SITE_URL}/blog` }]),
  });
  return (
    <Shell>
      <div className="max-w-[1000px]">
        <p className="text-[12px] font-bold tracking-[0.15em] uppercase text-brand-royal mb-1.5">Edudeen blog</p>
        <h1 className="font-serif font-normal text-[30px] md:text-[40px] leading-[1.15] text-carbon">News, tips and stories</h1>
        <p className="text-[15.5px] text-graphite mt-2 max-w-[65ch]">Learning ideas for parents and teachers, and updates from the Edudeen team.</p>
        {error ? (
          <div className="mt-8 text-[14px] text-error">{error} <button type="button" onClick={() => void refetch()} className="underline bg-transparent border-0 cursor-pointer text-brand-orange">Try again</button></div>
        ) : loading && !data ? (
          <div className="mt-8 grid gap-4 sm:grid-cols-2">{Array.from({ length: 4 }, (_, i) => <div key={i} className="h-56 bg-cream rounded-xl animate-pulse" />)}</div>
        ) : !data?.length ? (
          <div className="mt-10 text-center py-10 border border-dashed border-bone rounded-xl">
            <BookOpen size={28} className="text-slate mx-auto mb-2" aria-hidden />
            <p className="text-[14px] text-carbon font-semibold">No posts yet</p>
            <p className="text-[13px] text-slate mt-1">Read our <Link to="/guides" className="text-brand-orange">guides</Link> or <Link to="/" className="text-brand-orange">browse the shop</Link>.</p>
          </div>
        ) : (
          <ul className="mt-8 grid gap-5 sm:grid-cols-2 list-none p-0 m-0">
            {data.map(p => (
              <li key={p.slug}>
                <Link to={`/blog/${p.slug}`} className="group block border border-bone rounded-xl overflow-hidden no-underline hover:border-brand-orange bg-white h-full">
                  {p.coverImage && <img src={imgUrl(p.coverImage, { w: 640 })} alt="" loading="lazy" className="w-full h-44 object-cover" />}
                  <span className="block px-5 py-4">
                    {p.category && <span className="block text-[11.5px] font-bold uppercase tracking-[0.1em] text-brand-royal mb-1">{p.category}</span>}
                    <span className="block font-serif text-[20px] text-carbon group-hover:text-brand-orange leading-snug">{p.title}</span>
                    {p.summary && <span className="block text-[14px] text-graphite mt-1 line-clamp-3">{plain(p.summary)}</span>}
                    <span className="block text-[12px] text-slate mt-2">{[p.authorName, p.publishedAt ? fmtGuideDate(p.publishedAt) : null].filter(Boolean).join(' · ')}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Shell>
  );
}
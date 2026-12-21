import { Link, useParams } from 'react-router-dom';
import { Briefcase, ChevronRight, MapPin, Mail } from 'lucide-react';
import { BuyerNavbar, Footer } from '@/components/comman/ui';
import { usePageMeta } from '@/hooks/usePageMeta';
import { useLoad } from '@/features/admin/pages/premium/useLoad';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';
import { breadcrumbJsonLd } from '@/utils/seoSchema';
import { SITE_URL } from '@/utils/seo';
import { apiCareer, apiCareers, JOB_TYPE_LABEL, type PublicJob } from '@/api/services/careers';
import { GuideText } from '@/features/buyer/pages/guides/GuideText';
import { NotFoundPage } from '@/features/buyer/pages/NotFoundPage';

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="bg-white min-h-full flex flex-col">
      <div className="sticky top-[var(--navbar-top,0px)] z-50"><BuyerNavbar /></div>
      <main className="flex-1 w-full max-w-[1000px] mx-auto px-[5%] md:px-[4%] pt-6 md:pt-10 pb-14">{children}</main>
      <Footer />
    </div>
  );
}

const applyHref = (j: { title: string; applyEmail: string }) => `mailto:${j.applyEmail}?subject=${encodeURIComponent(`Application: ${j.title}`)}`;
const metaLine = (j: PublicJob) => [j.department, j.location, j.remote ? 'Remote possible' : '', JOB_TYPE_LABEL[j.type]].filter(Boolean).join(' · ');

/** /careers */
export function CareersPage() {
  const { data, loading, error, refetch } = useLoad(() => apiCareers().then(r => r.data), []);
  useLiveRefresh(['careers'], () => { void refetch(); });
  usePageMeta({
    title: 'Careers at Edudeen',
    description: 'Join Edudeen and help families in Pakistan find trusted learning resources. See open roles and how to apply.',
    canonical: '/careers',
    jsonLd: breadcrumbJsonLd([{ name: 'Home', url: `${SITE_URL}/` }, { name: 'Careers', url: `${SITE_URL}/careers` }]),
  });
  const email = data?.applyEmail;
  return (
    <Shell>
      <p className="text-[12px] font-bold tracking-[0.15em] uppercase text-brand-royal mb-1.5">Careers</p>
      <h1 className="font-serif font-normal text-[30px] md:text-[40px] leading-[1.15] text-carbon">Build learning for Pakistan with us</h1>
      <p className="text-[15.5px] text-graphite mt-2 max-w-[65ch]">Edudeen is a marketplace for books, courses and learning resources. We are a small team, we care about good products and honest sellers, and we work on things that families use every day.</p>

      <h2 className="font-serif font-normal text-[24px] text-carbon mt-10 mb-3">Open roles</h2>
      {error ? (
        <div className="text-[14px] text-error">{error} <button type="button" onClick={() => void refetch()} className="underline bg-transparent border-0 cursor-pointer text-brand-orange">Try again</button></div>
      ) : loading && !data ? (
        <div className="grid gap-3">{Array.from({ length: 3 }, (_, i) => <div key={i} className="h-20 bg-cream rounded-xl animate-pulse" />)}</div>
      ) : !data?.jobs.length ? (
        <div className="text-center py-10 border border-dashed border-bone rounded-xl">
          <Briefcase size={28} className="text-slate mx-auto mb-2" aria-hidden />
          <p className="text-[14px] text-carbon font-semibold">No open roles right now</p>
          <p className="text-[13px] text-slate mt-1">You can still send us your CV{email ? <> at <a href={`mailto:${email}`} className="text-brand-orange">{email}</a></> : null} and tell us how you could help.</p>
        </div>
      ) : (
        <ul className="grid gap-3 list-none p-0 m-0">
          {data.jobs.map(j => (
            <li key={j.slug}>
              <Link to={`/careers/${j.slug}`} className="group flex items-start justify-between gap-4 border border-bone rounded-xl px-5 py-4 no-underline hover:border-brand-orange bg-white">
                <span className="min-w-0">
                  <span className="block font-serif text-[20px] text-carbon group-hover:text-brand-orange leading-snug">{j.title}</span>
                  <span className="block text-[13px] text-slate mt-1">{metaLine(j)}</span>
                </span>
                <ChevronRight size={18} className="shrink-0 mt-1 text-slate group-hover:text-brand-orange" aria-hidden />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Shell>
  );
}

/** /careers/:slug */
export function CareerJobPage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const { data: j, loading, error, refetch } = useLoad(() => apiCareer(slug).then(r => r.data), [slug]);
  useLiveRefresh(['careers'], () => { void refetch(); });
  const url = `${SITE_URL}/careers/${slug}`;
  usePageMeta(j ? {
    title: `${j.title} - Careers`,
    description: `${j.title} at Edudeen${j.location ? `, ${j.location}` : ''}. ${j.description.replace(/\s+/g, ' ').slice(0, 120)}`,
    canonical: `/careers/${j.slug}`,
    jsonLd: [
      breadcrumbJsonLd([{ name: 'Home', url: `${SITE_URL}/` }, { name: 'Careers', url: `${SITE_URL}/careers` }, { name: j.title, url }]),
      {
        '@context': 'https://schema.org', '@type': 'JobPosting', title: j.title, description: j.description, ...(j.publishedAt ? { datePosted: j.publishedAt } : {}),
        employmentType: ({ full_time: 'FULL_TIME', part_time: 'PART_TIME', contract: 'CONTRACTOR', internship: 'INTERN' } as const)[j.type],
        hiringOrganization: { '@type': 'Organization', name: 'Edudeen', sameAs: `${SITE_URL}/` },
        ...(j.location ? { jobLocation: { '@type': 'Place', address: { '@type': 'PostalAddress', addressLocality: j.location, addressCountry: 'PK' } } } : {}),
        ...(j.remote ? { jobLocationType: 'TELECOMMUTE' } : {}),
      },
    ],
  } : null);

  if (!loading && (error || !j)) return <NotFoundPage />;
  return (
    <Shell>
      {!j ? <div className="animate-pulse"><div className="h-10 w-2/3 bg-bone rounded mb-4" />{Array.from({ length: 5 }, (_, i) => <div key={i} className="h-4 w-full bg-bone/70 rounded mb-2.5" />)}</div> : (
        <article className="max-w-[760px]">
          <Link to="/careers" className="text-[13px] text-slate no-underline hover:underline">← All roles</Link>
          <h1 className="font-serif font-normal text-[30px] md:text-[38px] leading-[1.15] text-carbon mt-3">{j.title}</h1>
          <p className="text-[13.5px] text-slate mt-2 inline-flex items-center gap-1.5 flex-wrap">
            {j.location && <><MapPin size={13} aria-hidden /> {j.location} ·</>} {metaLine({ ...j, location: '' })}
          </p>
          <div className="mt-6 text-[16px] leading-[1.75] text-graphite"><GuideText body={j.description} /></div>
          {j.requirements && (
            <section className="mt-8">
              <h2 className="font-serif font-normal text-[23px] text-carbon">What we are looking for</h2>
              <div className="text-[16px] leading-[1.75] text-graphite"><GuideText body={j.requirements} /></div>
            </section>
          )}
          <div className="mt-10 border border-bone rounded-xl bg-cream px-5 py-5">
            <h2 className="text-[16px] font-semibold text-carbon m-0">How to apply</h2>
            <p className="text-[14px] text-graphite mt-1">Send your CV and a few lines about why you want this role by e-mail. Do not send ID documents or bank details.</p>
            <a href={applyHref(j)} className="mt-3 inline-flex items-center gap-2 min-h-[44px] px-5 rounded-lg bg-brand-orange text-white text-[14px] font-semibold no-underline"><Mail size={16} aria-hidden /> Apply by e-mail</a>
            <p className="text-[12.5px] text-slate mt-2">{j.applyEmail}</p>
          </div>
        </article>
      )}
    </Shell>
  );
}

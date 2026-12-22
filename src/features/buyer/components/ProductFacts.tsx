import { useT } from '@/contexts/languageCtx';
import { BINDINGS, PRODUCT_LANGUAGES } from '@/constants/learning';
import { classRangeLabel } from '@/constants/classLevels';
import { resourceTypeLabel } from '@/constants/resourceTypes';
import type { MarketplaceProduct } from '@/api/services/marketplace';

// "At a glance" row on the product page: Class, Subject, Format, Pages, Language
// (courses: Lessons + Duration). Empty items are hidden; nothing renders when all are empty.
// Physical products only show Class / Subject / Language.

type Fact = { label: string; value: string };

function durationText(totalMinutes: number): string {
  if (totalMinutes < 1) return `${Math.max(1, Math.round(totalMinutes * 60))}s`;
  const h = Math.floor(totalMinutes / 60);
  const m = Math.round(totalMinutes % 60);
  if (h && m) return `${h}h ${m}m`;
  return h ? `${h}h` : `${m}m`;
}

export function ProductFacts({ product, subject, className = 'mb-6' }: { product: Pick<MarketplaceProduct, 'classFrom' | 'classTo' | 'unit' | 'resourceType' | 'language' | 'author' | 'originalAuthor' | 'commentator' | 'translator' | 'publisher' | 'edition' | 'pages' | 'isbn' | 'binding' | 'digital' | 'courseSummary' | 'deliveryFormat' | 'type'>; subject?: string | null; className?: string }) {
  const t = useT();
  const isDigital = product.type === 'digital';
  const isCourse = isDigital && product.deliveryFormat === 'course';
  const facts: Fact[] = [];

  const cls = classRangeLabel(product.classFrom, product.classTo);
  if (cls) facts.push({ label: t('Class'), value: cls });
  if (subject) facts.push({ label: t('Subject'), value: subject });
  if (product.unit?.trim()) facts.push({ label: t('Chapter / unit'), value: product.unit.trim() });
  const rt = isDigital && !isCourse ? resourceTypeLabel(product.resourceType) : null;
  if (rt) facts.push({ label: t('Resource type'), value: t(rt) });

  if (isCourse) {
    const s = product.courseSummary;
    if (s && s.lessonCount > 0) {
      facts.push({ label: t('Lessons'), value: String(s.lessonCount) });
      if (s.totalMinutes > 0) facts.push({ label: t('Duration'), value: durationText(s.totalMinutes) });
    }
  } else if (isDigital) {
    const formats = product.digital?.fileFormats ?? [];
    if (formats.length) facts.push({ label: t('Format'), value: formats.join(' · ') });
    const pages = product.digital?.pageCount;
    if (pages && pages > 0) facts.push({ label: t('Pages'), value: String(pages) });
  }

  const lang = PRODUCT_LANGUAGES.find(l => l.value === product.language);
  if (lang) facts.push({ label: t('Language'), value: t(lang.label) });
  // Optional book details: shown only when the seller filled them in.
  if (product.author?.trim()) facts.push({ label: t('Author'), value: product.author.trim() });
  if (product.originalAuthor?.trim() && product.originalAuthor.trim() !== product.author?.trim()) facts.push({ label: t('Original author'), value: product.originalAuthor.trim() });
  if (product.commentator?.trim()) facts.push({ label: t('Sharh by'), value: product.commentator.trim() });
  if (product.translator?.trim()) facts.push({ label: t('Translator'), value: product.translator.trim() });
  if (product.publisher?.trim()) facts.push({ label: t('Publisher'), value: product.publisher.trim() });
  if (product.edition?.trim()) facts.push({ label: t('Edition'), value: product.edition.trim() });
  if (product.pages && product.pages > 0 && !facts.some(f => f.label === t('Pages'))) facts.push({ label: t('Pages'), value: String(product.pages) });
  const bind = BINDINGS.find(b => b.value === product.binding);
  if (bind) facts.push({ label: t('Binding'), value: t(bind.label) });
  if (product.isbn?.trim()) facts.push({ label: t('ISBN'), value: product.isbn.trim() });

  if (!facts.length) return null;
  return (
    <dl
      aria-label={t('Product facts')}
      className={`grid grid-cols-2 sm:grid-cols-[repeat(auto-fit,minmax(130px,1fr))] gap-px overflow-hidden rounded-2xl border border-bone bg-bone min-w-0 ${className}`}
    >
      {facts.map(f => (
        <div key={f.label} className="bg-white px-4 py-3 min-w-0">
          <dt className="text-[12px] font-semibold uppercase tracking-[0.06em] text-slate">{f.label}</dt>
          <dd className="m-0 mt-[2px] text-[13.5px] font-semibold text-carbon break-words">{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}

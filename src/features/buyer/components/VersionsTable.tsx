import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { apiGetBookVersions, type BookVersion } from '@/api/services/marketplace';
import { useCurrencyPreference } from '@/contexts/CurrencyPreferenceContext';
import { formatPrice } from '@/utils/formatPrice';

const LANG: Record<string, string> = { ur: 'Urdu', en: 'English', ar: 'Arabic', mixed: 'Urdu + English' };

function typeLabel(v: BookVersion): string {
  const lang = v.bookLanguage ? LANG[v.bookLanguage] : '';
  if (v.bookType === 'translation') return lang ? `${lang} translation` : 'Translation';
  if (v.bookType === 'commentary') return v.commentator ? `Sharh by ${v.commentator}` : 'Sharh (commentary)';
  if (v.bookType === 'summary') return 'Summary';
  return 'Original';
}

/**
 * "Other versions of this book" - the original, translations, sharh and summaries of the SAME book (linked by the
 * original title + author), from any store. Renders nothing when there is nothing to show; a failed load stays silent
 * so the buy box is never affected.
 */
export function VersionsTable({ productId }: { productId: string }) {
  const [rows, setRows] = useState<BookVersion[]>([]);
  const { convert, currency: displayCurrency } = useCurrencyPreference();

  useEffect(() => {
    let alive = true;
    setRows([]);
    apiGetBookVersions(productId)
      .then(r => { if (alive) setRows(r.data?.versions ?? []); })
      .catch(() => { if (alive) setRows([]); });
    return () => { alive = false; };
  }, [productId]);

  if (rows.length < 2) return null;

  return (
    <section aria-label="Other versions of this book" className="bg-white rounded-2xl border border-bone p-4 sm:p-6 min-w-0">
      <h2 className="text-[18px] font-bold text-carbon m-0 mb-3">Other versions of this book</h2>
      <div className="overflow-x-auto -mx-1 px-1">
        <table className="w-full min-w-[560px] text-[13px] text-start border-collapse">
          <thead>
            <tr className="text-[12px] text-slate uppercase tracking-[0.05em]">
              {['Version', 'Title', 'Translator', 'Price', ''].map(h => <th key={h || 'x'} scope="col" className="text-start font-semibold py-2 pe-3 whitespace-nowrap">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map(p => {
              const variants = p.variants ?? [];
              const v = variants.find(x => x.isDefault) ?? variants[0];
              const price = v?.price != null ? convert(v.price, v.currency) : null;
              return (
                <tr key={p._id} className={`border-t border-bone ${p.isCurrent ? 'bg-brand-pale-orange/40' : ''}`}>
                  <td className="py-2 pe-3 whitespace-nowrap font-semibold text-carbon">{typeLabel(p)}</td>
                  <td className="py-2 pe-3 text-carbon">
                    {p.isCurrent ? <span>{p.name} <span className="text-[12px] text-slate">(this book)</span></span> : <Link to={`/product/${p.slug || p._id}`} className="text-inherit hover:underline">{p.name}</Link>}
                  </td>
                  <td className="py-2 pe-3 whitespace-nowrap" translate="no">{p.translator || '—'}</td>
                  <td className="py-2 pe-3 whitespace-nowrap font-semibold">{price != null ? (price === 0 ? 'Free' : formatPrice(price, displayCurrency)) : '—'}</td>
                  <td className="py-2 text-end">{p.isCurrent ? null : <Link to={`/product/${p.slug || p._id}`} className="text-[12px] font-semibold text-brand-royal whitespace-nowrap">View</Link>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}

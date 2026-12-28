import { useId, useState } from 'react';
import { Info } from 'lucide-react';
import { formatPrice } from '@/utils/formatPrice';
import { useCurrencyPreference } from '@/contexts/CurrencyPreferenceContext';
import { useT } from '@/contexts/languageCtx';
import type { PublicFeeRule, PublicPlatformFees } from '@/api/services/publicPlatformConfig';

const SERIF = "Georgia, 'Times New Roman', serif";
type FeeType = 'digital' | 'physical';

const ROWS: { type: FeeType; title: string; sub: string }[] = [
  { type: 'digital', title: 'Digital products and courses', sub: 'Downloads, worksheets, notes, online courses' },
  { type: 'physical', title: 'Physical products', sub: 'Printed books, stationery, supplies' },
];

function ruleText(rule: PublicFeeRule | null | undefined, t: (s: string) => string): string {
  if (!rule) return t('Set by Edudeen');
  if (rule.mode === 'percentage') return `${rule.value}% ${t('of the item price')}`;
  return `${formatPrice(rule.value, 'USD')} ${t('per item')}`;
}

/**
 * Public, display-only fee information. Every number comes from the admin's Platform fees (public config);
 * nothing is calculated for a fixed fee (it is in US dollars and needs a rate) and an unset fee says "Set by Edudeen".
 * The calculator only appears when at least one product type has a percentage fee.
 */
export function SellerFeesSection({ fees }: { fees: PublicPlatformFees | null }) {
  const t = useT();
  const { currency } = useCurrencyPreference();
  const priceId = useId();
  const typeId = useId();
  const pctTypes = (['digital', 'physical'] as FeeType[]).filter(k => fees?.[k]?.mode === 'percentage');
  const [type, setType] = useState<FeeType | null>(null);
  const [priceText, setPriceText] = useState('');

  const active: FeeType | null = type && pctTypes.includes(type) ? type : pctTypes[0] ?? null;
  const rule = active ? fees?.[active] : null;
  const price = Number(priceText);
  const valid = priceText.trim() !== '' && Number.isFinite(price) && price > 0 && price <= 1_000_000_000;
  const fee = valid && rule?.mode === 'percentage' ? Math.round(price * rule.value) / 100 : null;
  const net = fee != null ? Math.max(0, price - fee) : null;

  return (
    <section id="fees" className="px-4 md:px-10 py-14 scroll-mt-16">
      <h2 className="text-[26px] md:text-[32px] font-bold text-carbon text-center mb-2" style={{ fontFamily: SERIF }}>{t('What Edudeen charges')}</h2>
      <p className="text-center text-[14px] text-slate max-w-[620px] mx-auto mb-8">{t('One fee, taken from the item price when a sale is made. Shipping is never part of it.')}</p>

      <div className="max-w-[900px] mx-auto grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-2xl bg-white border border-bone p-6">
          <dl className="m-0 flex flex-col gap-4">
            {ROWS.map(r => (
              <div key={r.type}>
                <dt className="text-[14px] font-bold text-carbon">{t(r.title)}</dt>
                <dd className="m-0 text-[12.5px] text-slate">{t(r.sub)}</dd>
                <dd className="m-0 mt-1 text-[20px] font-bold text-carbon" style={{ fontFamily: SERIF }}>{ruleText(fees?.[r.type], t)}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-4 mb-0 flex gap-2 text-[12px] text-slate leading-[1.6]">
            <Info size={14} className="shrink-0 mt-[2px]" aria-hidden />
            <span>{t('Card payments may also carry a small payment-processing fee.')}</span>
          </p>
        </div>

        {pctTypes.length > 0 && (
          <div className="rounded-2xl bg-white border border-bone p-6">
            <h3 className="text-[14px] font-bold text-carbon m-0 mb-3">{t('See what you would receive')}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {pctTypes.length > 1 && (
                <div className="flex flex-col gap-1">
                  <label htmlFor={typeId} className="text-[12px] text-slate">{t('Product type')}</label>
                  <select id={typeId} value={active ?? ''} onChange={e => setType(e.target.value as FeeType)} className="min-h-[44px] px-3 rounded-lg border border-bone bg-white text-[14px] text-carbon">
                    {pctTypes.map(k => <option key={k} value={k}>{k === 'digital' ? t('Digital') : t('Physical')}</option>)}
                  </select>
                </div>
              )}
              <div className={`flex flex-col gap-1 ${pctTypes.length > 1 ? '' : 'sm:col-span-2'}`}>
                <label htmlFor={priceId} className="text-[12px] text-slate">{t('Example sale price')}</label>
                <input id={priceId} type="number" inputMode="decimal" min={0} step="any" value={priceText} onChange={e => setPriceText(e.target.value)} placeholder="1500" className="min-h-[44px] px-3 rounded-lg border border-bone bg-white text-[14px] text-carbon" />
              </div>
            </div>
            <div className="mt-4 min-h-[60px]" aria-live="polite">
              {fee == null || net == null ? (
                <p className="m-0 text-[12.5px] text-slate">{priceText.trim() !== '' && !valid ? t('Enter a price above 0.') : t('Enter a price to see the fee.')}</p>
              ) : (
                <dl className="grid grid-cols-3 gap-3 m-0">
                  <div><dt className="text-[12px] text-slate">{t('Sale price')}</dt><dd className="m-0 text-[14px] font-bold text-carbon">{formatPrice(price, currency)}</dd></div>
                  <div><dt className="text-[12px] text-slate">{t('Platform fee')}</dt><dd className="m-0 text-[14px] font-bold text-error">- {formatPrice(fee, currency)}</dd></div>
                  <div><dt className="text-[12px] text-slate">{t('You receive')}</dt><dd className="m-0 text-[14px] font-bold text-success">{formatPrice(net, currency)}</dd></div>
                </dl>
              )}
            </div>
            <p className="mt-3 mb-0 text-[12px] text-slate">{t('This is an estimate before any payment-processing fee.')}</p>
          </div>
        )}
      </div>
    </section>
  );
}

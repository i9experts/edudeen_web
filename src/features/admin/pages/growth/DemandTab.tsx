import { useState } from 'react';
import { DateField } from '@/components/comman/ui/DateField';
import { apiGrowthDemand, fmtNum, fmtPct } from '@/api/services/growth';
import { BarList, Card, CollectingNote, ErrorLine, Loading } from './shared';
import { useLoad } from './growthKit';

const day = (offset: number) => new Date(Date.now() + 5 * 3600_000 - offset * 86400000).toISOString().slice(0, 10);

/** What buyers look for, what they cannot find, and where supply is thin: the list for sales to recruit from. */
export function DemandTab() {
  const [from, setFrom] = useState(day(29));
  const [to, setTo] = useState(day(0));
  const { data, error, loading } = useLoad(() => apiGrowthDemand({ from, to }), [from, to]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <DateField id="gd-from" label="From" value={from} onChange={setFrom} />
        <DateField id="gd-to" label="To" value={to} onChange={setTo} />
        <p className="m-0 pb-2 text-[12px] text-slate">Searches are counted on the server (type-ahead previews are not counted).</p>
      </div>
      {error && <ErrorLine text={error} />}
      {!data && loading && <Loading h={360} />}
      {data && (
        <>
          {(!data.trackingSince || data.trackingSince > data.from) && <CollectingNote since={data.trackingSince} />}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Searches that found nothing" subtitle="Demand Edudeen is missing: recruit sellers or add products for these">
              <BarList empty="No empty searches in this period." format={fmtNum}
                rows={data.zeroResultSearches.slice(0, 20).map(t => ({ label: t.term, value: t.zeroResults, sub: t.searches > t.zeroResults ? `${fmtNum(t.searches)} searches` : undefined }))} />
            </Card>
            <Card title="Top searches" subtitle="Share with no results in brackets">
              <BarList empty="No searches in this period." format={fmtNum}
                rows={data.topSearches.slice(0, 20).map(t => ({ label: t.term, value: t.searches, sub: t.zeroResults ? `${fmtPct(t.zeroShare, 0)} empty` : undefined }))} />
            </Card>
          </div>
          <Card title="Categories: demand against supply" subtitle="Product views per live product: high = buyers are looking but there is little to choose from">
            {data.categories.length === 0 ? <p className="m-0 text-[12.5px] text-slate">No product views tracked in this period.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] text-[12.5px] border-collapse">
                  <thead><tr className="text-slate"><th className="text-start font-medium pb-2">Category</th><th className="text-end font-medium pb-2">Product views</th><th className="text-end font-medium pb-2">Added to cart</th><th className="text-end font-medium pb-2">Live products</th><th className="text-end font-medium pb-2">Selling stores</th><th className="text-end font-medium pb-2">Views per product</th></tr></thead>
                  <tbody>
                    {data.categories.slice(0, 30).map(c => (
                      <tr key={c.categoryId} className="border-t border-bone">
                        <td className="py-1.5 pe-2">{c.name}</td>
                        <td className="py-1.5 text-end tabular-nums">{fmtNum(c.views)}</td>
                        <td className="py-1.5 text-end tabular-nums">{fmtNum(c.carts)} <span className="text-slate">({fmtPct(c.cartRate, 0)})</span></td>
                        <td className="py-1.5 text-end tabular-nums">{fmtNum(c.products)}</td>
                        <td className="py-1.5 text-end tabular-nums">{fmtNum(c.stores)}</td>
                        <td className="py-1.5 text-end tabular-nums font-semibold">{c.viewsPerProduct.toLocaleString('en-US', { maximumFractionDigits: 1 })}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
          <Card title="Searches by city" subtitle="Where buyers search from, and what they look for there">
            {data.cities.length === 0 ? <p className="m-0 text-[12.5px] text-slate">No searches with a known city yet.</p> : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {data.cities.map(c => (
                  <div key={c.city} className="rounded-lg border border-bone p-3">
                    <div className="flex justify-between text-[13px]"><span className="font-semibold text-carbon">{c.city}</span><span className="tabular-nums text-slate">{fmtNum(c.searches)} searches</span></div>
                    <ol className="m-0 mt-1.5 ps-4 text-[12.5px] text-charcoal">
                      {c.topTerms.map(t => <li key={t.term}>{t.term} <span className="text-slate">({fmtNum(t.n)})</span></li>)}
                    </ol>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

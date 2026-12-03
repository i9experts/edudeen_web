import { useState } from 'react';
import { Link } from 'react-router-dom';
import { apiGrowthChurn, apiGrowthCohorts, fmtNum, fmtPct, fmtUSD, monthLabel } from '@/api/services/growth';
import { Card, ErrorLine, Loading } from './shared';
import { useLoad } from './growthKit';

/** Sequential, one hue: more returning = darker. Text switches to white on the dark half so it stays readable. */
function cellStyle(v: number) {
  const a = 0.08 + 0.85 * Math.min(1, v / 0.6); // 60%+ retention already reads as "very good"
  return { background: `rgba(23, 71, 113, ${a.toFixed(3)})`, color: a > 0.5 ? '#FFFFFF' : 'var(--color-carbon, #0B1F44)' };
}

export function RetentionTab() {
  const [kind, setKind] = useState<'buyers' | 'sellers'>('buyers');
  const cohorts = useLoad(() => apiGrowthCohorts(kind, 12), [kind]);
  const churn = useLoad(() => apiGrowthChurn(), []);
  const c = cohorts.data;
  const width = c ? Math.max(1, ...c.matrix.map(r => r.cells.length)) : 0;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex gap-2" role="tablist" aria-label="Cohort type">
        {(['buyers', 'sellers'] as const).map(k => (
          <button key={k} type="button" role="tab" aria-selected={kind === k} onClick={() => setKind(k)}
            className={`rounded-full border px-3.5 py-1.5 text-[13px] font-semibold cursor-pointer ${kind === k ? 'bg-carbon text-white border-carbon' : 'bg-white text-charcoal border-bone'}`}>
            {k === 'buyers' ? 'Buyers' : 'Selling stores'}
          </button>
        ))}
      </div>
      {cohorts.error && <ErrorLine text={cohorts.error} />}
      {!c && cohorts.loading && <Loading h={320} />}
      {c && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {([['m1', 'Came back the next month'], ['m3', 'Active 3 months later'], ['m6', 'Active 6 months later']] as const).map(([k, label]) => (
              <div key={k} className="rounded-xl border border-bone bg-white p-4">
                <div className="text-[12.5px] text-slate">{label}</div>
                <div className="text-[26px] font-bold text-carbon leading-tight">{fmtPct(c.average[k], 0)}</div>
                <div className="text-[11.5px] text-slate">average across {kind === 'buyers' ? 'buyer' : 'store'} cohorts</div>
              </div>
            ))}
          </div>
          <Card title={kind === 'buyers' ? 'Buyers who order again' : 'Stores that keep selling'}
            subtitle={kind === 'buyers' ? 'Each row = buyers whose first order was in that month. Columns = share who ordered again N months later.' : 'Each row = stores whose first sale was in that month. Columns = share with a sale N months later.'}>
            {c.matrix.length === 0 ? <p className="m-0 text-[12.5px] text-slate">No orders yet.</p> : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[760px] text-[12px] border-separate" style={{ borderSpacing: 2 }}>
                  <thead>
                    <tr className="text-slate">
                      <th className="text-start font-medium px-1.5 pb-1">First month</th>
                      <th className="text-end font-medium px-1.5 pb-1">{kind === 'buyers' ? 'Buyers' : 'Stores'}</th>
                      {Array.from({ length: width }, (_, i) => <th key={i} className="font-medium px-1 pb-1 text-center">{i === 0 ? 'M0' : `+${i}`}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {c.matrix.map(r => (
                      <tr key={r.cohort}>
                        <td className="px-1.5 py-1 whitespace-nowrap">{monthLabel(r.cohort)}</td>
                        <td className="px-1.5 py-1 text-end tabular-nums">{fmtNum(r.size)}</td>
                        {r.cells.map((v, i) => v === null
                          ? <td key={i} className="rounded" />
                          : <td key={i} className="rounded text-center tabular-nums px-1 py-1.5" style={cellStyle(v)} title={`${monthLabel(r.cohort)} cohort, ${i} month(s) later: ${fmtPct(v, 1)}`}>{Math.round(v * 100)}%</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>
          {kind === 'buyers' && c.ltv.length > 0 && (
            <Card title="Value of a buyer over time" subtitle="Average spend per buyer of each cohort (USD, all orders), counted from their first month.">
              <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] text-[12.5px] border-collapse">
                  <thead><tr className="text-slate"><th className="text-start font-medium pb-2">First month</th><th className="text-end font-medium pb-2">Buyers</th><th className="text-end font-medium pb-2">First month</th><th className="text-end font-medium pb-2">3 months</th><th className="text-end font-medium pb-2">6 months</th><th className="text-end font-medium pb-2">12 months</th></tr></thead>
                  <tbody>
                    {c.ltv.map(r => (
                      <tr key={r.cohort} className="border-t border-bone">
                        <td className="py-1.5">{monthLabel(r.cohort)}</td><td className="py-1.5 text-end tabular-nums">{fmtNum(r.size)}</td>
                        <td className="py-1.5 text-end tabular-nums">{fmtUSD(r.m1)}</td><td className="py-1.5 text-end tabular-nums">{fmtUSD(r.m3)}</td>
                        <td className="py-1.5 text-end tabular-nums">{fmtUSD(r.m6)}</td><td className="py-1.5 text-end tabular-nums">{fmtUSD(r.m12)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}

      <Card title="Stores at risk" subtitle="Sold in the 2 months before but nothing in the last 30 days, or sales down by half or more. Call them first.">
        {churn.error && <ErrorLine text={churn.error} />}
        {!churn.data && churn.loading && <Loading h={120} />}
        {churn.data && (churn.data.length === 0 ? <p className="m-0 text-[12.5px] text-slate">No store at risk right now.</p> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-[12.5px] border-collapse">
              <thead><tr className="text-slate"><th className="text-start font-medium pb-2">Store</th><th className="text-start font-medium pb-2">Why</th><th className="text-end font-medium pb-2">Monthly before</th><th className="text-end font-medium pb-2">Last 30 days</th><th className="text-end font-medium pb-2">Last sale</th></tr></thead>
              <tbody>
                {churn.data.map(r => (
                  <tr key={r.storeId} className="border-t border-bone">
                    <td className="py-1.5 pe-2"><Link to={`/admin/stores?search=${encodeURIComponent(r.storeName)}`} className="text-brand-royal no-underline font-semibold">{r.storeName}</Link></td>
                    <td className="py-1.5">{r.reason === 'quiet' ? 'Gone quiet' : 'Sales down'}</td>
                    <td className="py-1.5 text-end tabular-nums">{fmtUSD(r.monthlyBeforeUSD)} <span className="text-slate">({fmtNum(r.ordersBefore / 2)} orders)</span></td>
                    <td className="py-1.5 text-end tabular-nums">{fmtUSD(r.last30USD)} <span className="text-slate">({fmtNum(r.ordersLast30)})</span></td>
                    <td className="py-1.5 text-end">{r.lastSaleAt.slice(0, 10)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </Card>
    </div>
  );
}

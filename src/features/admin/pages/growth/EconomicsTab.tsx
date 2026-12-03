import { useState } from 'react';
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { FilterDropdown } from '@/components/comman/ui';
import { CHART_GRID, CHART_TICK } from '@/components/comman/charts/chartTheme';
import { apiGrowthEconomics, fmtNum, fmtPct, fmtUSD, monthLabel } from '@/api/services/growth';
import { Card, ErrorLine, Loading } from './shared';
import { SERIES, useLoad } from './growthKit';

/** Revenue streams in a fixed order (= fixed colour slot), largest usually first. */
const STREAMS = [
  { key: 'commission', label: 'Commission' },
  { key: 'plans', label: 'Seller plans' },
  { key: 'premium', label: 'Premium' },
  { key: 'promotions', label: 'Promotions' },
  { key: 'ar', label: 'AR Studio' },
  { key: 'addons', label: 'Add-ons' },
] as const;

interface TipProps { active?: boolean; label?: string; payload?: { name: string; value: number; color: string }[] }
function StreamTooltip({ active, label, payload }: TipProps) {
  if (!active || !payload?.length) return null;
  const total = payload.reduce((s, p) => s + (p.value || 0), 0);
  return (
    <div className="bg-white border border-bone rounded-lg px-3 py-2 text-[12px] shadow-sm">
      <p className="m-0 mb-1 font-semibold text-carbon">{label} · {fmtUSD(total)}</p>
      {[...payload].reverse().filter(p => p.value > 0).map(p => (
        <p key={p.name} className="m-0 flex items-center gap-1.5 text-charcoal">
          <span className="inline-block size-2.5 rounded-sm" style={{ background: p.color }} aria-hidden />{p.name}: <b>{fmtUSD(p.value)}</b>
        </p>
      ))}
    </div>
  );
}

export function EconomicsTab() {
  const [months, setMonths] = useState('12');
  const { data, error, loading } = useLoad(() => apiGrowthEconomics(Number(months)), [months]);
  const rows = data?.rows ?? [];
  const chartRows = rows.map(r => ({ label: `${monthLabel(r.month)}${r.partial ? '*' : ''}`, ...Object.fromEntries(STREAMS.map(s => [s.label, r[s.key]])) }));

  const lines: { label: string; get: (r: (typeof rows)[number]) => string; strong?: boolean }[] = [
    { label: 'GMV before refunds', get: r => fmtUSD(r.gmvGross) },
    { label: 'Refunds', get: r => `−${fmtUSD(r.refunds)}` },
    { label: 'GMV (net)', get: r => fmtUSD(r.gmv), strong: true },
    { label: 'Orders', get: r => fmtNum(r.orders) },
    { label: 'Average order value', get: r => fmtUSD(r.aov) },
    { label: 'Buyers', get: r => fmtNum(r.buyers) },
    { label: 'of which new', get: r => fmtNum(r.newBuyers) },
    ...STREAMS.map(s => ({ label: s.label, get: (r: (typeof rows)[number]) => fmtUSD(r[s.key]) })),
    { label: 'Edudeen revenue', get: r => fmtUSD(r.platformRevenue), strong: true },
    { label: 'Take rate', get: r => fmtPct(r.takeRate) },
    { label: 'Platform-funded discounts', get: r => `−${fmtUSD(r.platformDiscounts)}` },
    { label: 'Payment costs', get: r => `−${fmtUSD(r.paymentCosts)}${r.paymentCostsEstimated ? '*' : ''}` },
    { label: 'Contribution', get: r => fmtUSD(r.contribution), strong: true },
    { label: 'Marketing spend', get: r => fmtUSD(r.spend) },
    { label: 'Cost per new buyer', get: r => fmtUSD(r.costPerBuyer) },
  ];

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <FilterDropdown options={[{ value: '6', label: 'Last 6 months' }, { value: '12', label: 'Last 12 months' }, { value: '24', label: 'Last 24 months' }]} value={months} onChange={setMonths} />
        <p className="m-0 text-[12px] text-slate">USD at today's rates. * this month so far{data?.rows.some(r => r.paymentCostsEstimated) ? '; payment costs marked * are estimated (no Stripe fee data synced)' : ''}.</p>
      </div>
      {error && <ErrorLine text={error} />}
      {!data && loading && <Loading h={360} />}
      {data && (
        <>
          <Card title="Edudeen revenue by source" subtitle="Commission, seller plans, Premium, promotions, AR Studio and add-ons, per month">
            <div style={{ height: 300 }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartRows} margin={{ top: 8, right: 8, left: 0, bottom: 0 }} barCategoryGap="28%">
                  <CartesianGrid {...CHART_GRID} vertical={false} />
                  <XAxis dataKey="label" tick={CHART_TICK} tickLine={false} axisLine={false} />
                  <YAxis tick={CHART_TICK} tickLine={false} axisLine={false} width={56} tickFormatter={v => fmtUSD(Number(v), true)} />
                  <Tooltip content={<StreamTooltip />} cursor={{ fill: 'rgba(23,71,113,0.06)' }} />
                  <Legend wrapperStyle={{ fontSize: 12 }} iconType="square" />
                  {STREAMS.map((s, i) => (
                    <Bar key={s.key} dataKey={s.label} stackId="rev" fill={SERIES[i]} stroke="#FFFFFF" strokeWidth={2}
                      radius={i === STREAMS.length - 1 ? [4, 4, 0, 0] : 0} maxBarSize={44} />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
          <Card title="Unit economics by month">
            <div className="overflow-x-auto">
              <table className="w-full text-[12.5px] border-collapse" style={{ minWidth: 160 + rows.length * 88 }}>
                <thead>
                  <tr className="text-slate"><th className="text-start font-medium pb-2 sticky left-0 bg-white pe-3">USD</th>{rows.map(r => <th key={r.month} className="text-end font-medium pb-2 px-1 whitespace-nowrap">{monthLabel(r.month)}{r.partial ? '*' : ''}</th>)}</tr>
                </thead>
                <tbody>
                  {lines.map(l => (
                    <tr key={l.label} className="border-t border-bone">
                      <td className={`py-1.5 pe-3 sticky left-0 bg-white whitespace-nowrap ${l.strong ? 'font-semibold text-carbon' : 'text-charcoal'}`}>{l.label}</td>
                      {rows.map(r => <td key={r.month} className={`py-1.5 px-1 text-end tabular-nums whitespace-nowrap ${l.strong ? 'font-semibold text-carbon' : ''}`}>{l.get(r)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="m-0 mt-3 text-[11.5px] text-slate">
              Card fees come from Stripe where synced; bank transfer and cash on delivery cost {data.assumptions.offlinePaymentCostPercent}% (set in Settings). Contribution = Edudeen revenue − platform-funded discounts − payment costs.
            </p>
          </Card>
        </>
      )}
    </div>
  );
}

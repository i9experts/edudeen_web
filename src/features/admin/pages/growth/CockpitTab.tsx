import { useState } from 'react';
import { Target } from 'lucide-react';
import { Button, Input } from '@/components/comman/ui';
import { Modal } from '@/components/comman/ui/Modal';
import { SparkLine } from '@/components/comman/charts/SparkLine';
import { useToast } from '@/contexts/ToastContext';
import {
  apiGrowthCockpit, apiGrowthSetTargets, fmtMetric, fmtUSD, fmtPct, monthLabel, thisMonth, type Kpi,
} from '@/api/services/growth';
import { BarList, Card, CollectingNote, Delta, ErrorLine, Loading, RagBadge } from './shared';
import { HUE, useLoad } from './growthKit';

/** The one page leadership opens in a strategy meeting: this month against targets, the trend, what moved. */
export function CockpitTab({ canManage }: { canManage: boolean }) {
  const [month, setMonth] = useState(thisMonth());
  const [editing, setEditing] = useState(false);
  const { data, error, loading, reload } = useLoad(() => apiGrowthCockpit(month), [month]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-[170px]"><Input label="Month" type="month" value={month} max={thisMonth()} onChange={e => e.target.value && setMonth(e.target.value)} /></div>
        {data && <p className="m-0 pb-2 text-[12.5px] text-slate">{data.isCurrent ? `Month to date (${Math.round(data.elapsed * 100)}% of the month gone), compared with the same days last month.` : 'Whole month, compared with the month before.'} Money in USD.</p>}
        {canManage && <Button className="ms-auto" size="sm" variant="outline" icon={<Target size={14} />} onClick={() => setEditing(true)}>Set targets</Button>}
      </div>
      {error && <ErrorLine text={error} />}
      {loading && !data && <Loading h={420} />}
      {data && (
        <>
          {data.trackingSince === null && <CollectingNote since={null} />}
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {data.kpis.map(k => <KpiTile key={k.metric} k={k} />)}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Where Edudeen's revenue came from" subtitle={`${monthLabel(data.month)} · take rate ${fmtPct(data.summary.takeRate)} of GMV`}>
              <BarList
                format={v => fmtUSD(v)}
                empty="No revenue this month yet."
                rows={[
                  { label: 'Commission on sales', value: data.summary.commission },
                  { label: 'Seller plans', value: data.summary.plans },
                  { label: 'Premium memberships', value: data.summary.premium },
                  { label: 'Promotions', value: data.summary.promotions },
                  { label: 'AR Studio', value: data.summary.ar },
                  { label: 'Add-ons', value: data.summary.addons },
                ].filter(r => r.value > 0).sort((a, b) => b.value - a.value)}
              />
              <dl className="m-0 mt-4 grid grid-cols-2 gap-x-4 gap-y-1 text-[12.5px]">
                <dt className="text-slate">Platform-funded discounts</dt><dd className="m-0 text-end tabular-nums">−{fmtUSD(data.summary.platformDiscounts)}</dd>
                <dt className="text-slate">Payment costs{data.summary.paymentCostsEstimated ? ' (estimated)' : ''}</dt><dd className="m-0 text-end tabular-nums">−{fmtUSD(data.summary.paymentCosts)}</dd>
                <dt className="font-semibold text-carbon">Contribution</dt><dd className="m-0 text-end tabular-nums font-semibold text-carbon">{fmtUSD(data.summary.contribution)}</dd>
              </dl>
            </Card>
            <Card title="Stores that moved the most" subtitle="GMV against the same days last month">
              {data.movers.length === 0 ? <p className="m-0 text-[12.5px] text-slate">No sales in either period.</p> : (
                <table className="w-full text-[12.5px] border-collapse">
                  <thead><tr className="text-slate"><th className="text-start font-medium pb-1.5">Store</th><th className="text-end font-medium pb-1.5">Before</th><th className="text-end font-medium pb-1.5">Now</th><th className="text-end font-medium pb-1.5">Change</th></tr></thead>
                  <tbody>
                    {data.movers.map(m => (
                      <tr key={m.storeId} className="border-t border-bone">
                        <td className="py-1.5 pe-2 truncate max-w-[180px]">{m.storeName}</td>
                        <td className="py-1.5 text-end tabular-nums text-slate">{fmtUSD(m.before)}</td>
                        <td className="py-1.5 text-end tabular-nums">{fmtUSD(m.now)}</td>
                        <td className={`py-1.5 text-end tabular-nums font-semibold ${m.change >= 0 ? 'text-success' : 'text-error'}`}>{m.change >= 0 ? '+' : '−'}{fmtUSD(Math.abs(m.change))}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
          </div>
          {data.unconverted.length > 0 && <p className="m-0 text-[12px] text-warning-text">Left out of the USD totals (no exchange rate): {data.unconverted.join(', ')}.</p>}
        </>
      )}
      {editing && data && <TargetsModal month={month} kpis={data.kpis} onClose={() => setEditing(false)} onSaved={() => { setEditing(false); reload(); }} />}
    </div>
  );
}

function KpiTile({ k }: { k: Kpi }) {
  const trend = k.trend.map(t => t.value ?? 0);
  const hasTrend = k.trend.some(t => t.value !== null && t.value !== 0);
  const progress = k.target && k.value !== null && !k.lowerIsBetter ? Math.min(1, k.value / k.target) : null;
  return (
    <div className="rounded-xl border border-bone bg-white p-4 flex flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <span className="text-[12.5px] text-slate">{k.label}</span>
        <RagBadge rag={k.rag} />
      </div>
      <div className="flex items-end justify-between gap-3">
        <span className="text-[26px] leading-none font-bold text-carbon">{fmtMetric(k.value, k.unit, true)}</span>
        {hasTrend && <span aria-label={`Last 6 months: ${k.trend.map(t => `${monthLabel(t.month)} ${fmtMetric(t.value, k.unit)}`).join(', ')}`}><SparkLine data={trend} color={HUE} width={96} height={34} /></span>}
      </div>
      <Delta value={k.change} lowerIsBetter={k.lowerIsBetter} suffix="vs same days last month" />
      {k.target !== null && (
        <div>
          {progress !== null && (
            <div className="h-1.5 rounded-full bg-cream overflow-hidden" aria-hidden><div className="h-full rounded-full" style={{ width: `${progress * 100}%`, background: HUE }} /></div>
          )}
          <p className="m-0 mt-1 text-[11.5px] text-slate">
            Target {fmtMetric(k.target, k.unit)}{k.projected !== null ? ` · on pace for ${fmtMetric(k.projected, k.unit)}` : ''}
          </p>
        </div>
      )}
      {k.note && <p className="m-0 text-[11.5px] text-slate">{k.note}</p>}
    </div>
  );
}

function TargetsModal({ month, kpis, onClose, onSaved }: { month: string; kpis: Kpi[]; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [vals, setVals] = useState<Record<string, string>>(() => Object.fromEntries(kpis.map(k => [k.metric, k.target === null ? '' : String(k.unit === 'percent' ? +(k.target * 100).toFixed(3) : k.target)])));
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await apiGrowthSetTargets(month, Object.fromEntries(Object.entries(vals).map(([m, v]) => [m, v.trim() === '' ? null : v])));
      toast.success('Targets saved');
      onSaved();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not save'); } finally { setBusy(false); }
  };
  return (
    <Modal title={`Targets for ${monthLabel(month)}`} onClose={onClose} width={560} mobileSheet fullHeightMobile footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={busy} onClick={() => { void save(); }}>Save targets</Button>
    </>}>
      <p className="m-0 mb-3 text-[12.5px] text-slate">Whole-month goals. Leave a box empty for no target. Money in USD; conversion in % (e.g. 2.5).</p>
      <div className="grid gap-3 sm:grid-cols-2">
        {kpis.map(k => (
          <Input key={k.metric} label={`${k.label}${k.unit === 'usd' ? ' (USD)' : k.unit === 'percent' ? ' (%)' : ''}${k.lowerIsBetter ? ' · at most' : ''}`}
            type="number" min={0} step="any" value={vals[k.metric] ?? ''} onChange={e => setVals(s => ({ ...s, [k.metric]: e.target.value }))} />
        ))}
      </div>
    </Modal>
  );
}


import { useState } from 'react';
import { Select } from '@/components/comman/ui';
import { apiTrustDashboard, pkr } from '@/api/services/trust';
import { BarList, Card, ErrorLine, Loading } from '../growth/shared';
import { useLoad } from '../growth/growthKit';
import { LevelBadge, Stat } from './parts';

const pct = (v: number | null) => (v === null ? '—' : `${(v * 100).toFixed(1)}%`);

/** How much cash-on-delivery is costing us in refused parcels, and what the checks are catching. */
export function OverviewTab() {
  const [days, setDays] = useState(30);
  const { data, error, loading } = useLoad(() => apiTrustDashboard(days), [days]);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className="w-[160px]">
          <Select aria-label="Period" value={String(days)} onChange={e => setDays(Number(e.target.value))}>
            {[7, 30, 90, 365].map(d => <option key={d} value={d}>Last {d} days</option>)}
          </Select>
        </div>
        <p className="m-0 text-[12px] text-slate">Refusals are learned from couriers, riders and the order console (failed delivery, return to sender).</p>
      </div>
      {error && <ErrorLine text={error} />}
      {!data && loading && <Loading h={320} />}
      {data && (
        <>
          <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
            <Stat label="COD refusal rate" value={pct(data.refusalRate)} sub={`${data.refused} refused or returned · ${data.delivered} delivered`} />
            <Stat label="Value of refused parcels" value={pkr(data.refusedValuePKR)} sub={`${data.failedAttempts} failed attempts not yet returned`} />
            <Stat label="Orders held for review" value={data.held.toLocaleString()} sub={`${data.heldApproved} approved · ${data.heldCancelled} cancelled (${pkr(data.cancelledValuePKR)})`} />
            <Stat label="Waiting now" value={((data.open.order ?? 0) + (data.open.payout ?? 0)).toLocaleString()} sub={`${data.open.order ?? 0} orders · ${data.open.payout ?? 0} payouts`} />
          </div>
          <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
            <Stat label="COD packages" value={data.codPackages.toLocaleString()} sub={`in the last ${data.days} days`} />
            <Stat label="Buyers blocked from COD" value={data.blockedBuyers.toLocaleString()} />
            <Stat label="Blocklist entries" value={data.blocklist.toLocaleString()} sub="phones, emails, addresses" />
            <div className="rounded-xl border border-bone bg-white p-4">
              <div className="text-[12.5px] text-slate mb-1.5">COD orders by risk</div>
              <div className="flex flex-wrap gap-1.5">
                {(['low', 'medium', 'high'] as const).map(l => (
                  <span key={l} className="inline-flex items-center gap-1"><LevelBadge level={l} /><span className="text-[13px] font-semibold tabular-nums">{data.levels[l] ?? 0}</span></span>
                ))}
              </div>
            </div>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Refusals by city" subtitle="Where parcels come back: consider advance payment or stricter rules there">
              <BarList rows={data.byCity.map(c => ({ label: c.city, value: c.refused }))} format={v => v.toLocaleString()} empty="No refused parcels in this period." />
            </Card>
            <Card title="Refusals by store" subtitle="A store with many refusals may have misleading listings or slow delivery">
              <BarList rows={data.byStore.map(s => ({ label: s.name, value: s.refused }))} format={v => v.toLocaleString()} empty="No refused parcels in this period." />
            </Card>
          </div>
        </>
      )}
    </div>
  );
}

import { useState } from 'react';
import { FilterDropdown } from '@/components/comman/ui';
import { DateField } from '@/components/comman/ui/DateField';
import { LineChart } from '@/components/comman/charts/LineChart';
import { apiGrowthFunnel, apiGrowthSellerFunnel, fmtNum, fmtPct, monthLabel, type FunnelRow } from '@/api/services/growth';
import { Card, CollectingNote, ErrorLine, Loading } from './shared';
import { HUE, useLoad } from './growthKit';

const STEP_LABEL: Record<string, string> = {
  visit: 'Visited', product_view: 'Viewed a product', add_to_cart: 'Added to cart', checkout_start: 'Started checkout', purchase: 'Placed an order',
};
const CHANNEL_OPTIONS = [
  ['', 'All channels'], ['google_search', 'Google search'], ['google_ads', 'Google Ads'], ['facebook', 'Facebook'], ['instagram', 'Instagram'],
  ['whatsapp', 'WhatsApp'], ['youtube', 'YouTube'], ['tiktok', 'TikTok'], ['email', 'Email'], ['sms', 'SMS'], ['other_search', 'Other search engines'],
  ['other_social', 'Other social'], ['referral', 'Other websites'], ['campaign', 'Other campaigns'], ['direct', 'Direct / unknown'],
].map(([value, label]) => ({ value, label }));
const day = (offset: number) => new Date(Date.now() + 5 * 3600_000 - offset * 86400000).toISOString().slice(0, 10);

/** One bar per step, as wide as its share of visits; the drop-off between steps is the number to act on. */
function FunnelBars({ steps }: { steps: FunnelRow[] }) {
  const first = steps[0]?.count || 0;
  return (
    <ol className="m-0 p-0 list-none flex flex-col gap-2.5">
      {steps.map((s, i) => (
        <li key={s.step}>
          <div className="flex justify-between gap-3 text-[13px]">
            <span className="text-charcoal font-semibold">{STEP_LABEL[s.step] ?? s.step}</span>
            <span className="tabular-nums text-carbon"><b>{fmtNum(s.count)}</b> <span className="text-slate">· {fmtPct(s.fromStart)} of visits</span></span>
          </div>
          <div className="mt-1 h-3 rounded-full bg-cream overflow-hidden" title={`${STEP_LABEL[s.step]}: ${fmtNum(s.count)}`}>
            <div className="h-full rounded-full" style={{ width: `${first ? (s.count / first) * 100 : 0}%`, background: HUE }} />
          </div>
          {i > 0 && <p className="m-0 mt-0.5 text-[11.5px] text-slate">{fmtPct(s.fromPrevious)} of the step before · {fmtNum(s.dropOff)} dropped off</p>}
        </li>
      ))}
    </ol>
  );
}

export function FunnelsTab() {
  const [from, setFrom] = useState(day(29));
  const [to, setTo] = useState(day(0));
  const [by, setBy] = useState('channel');
  const [channel, setChannel] = useState('');
  const [device, setDevice] = useState('');
  const buyer = useLoad(() => apiGrowthFunnel({ from, to, by, channel: channel || undefined, device: device || undefined }), [from, to, by, channel, device]);
  const seller = useLoad(() => apiGrowthSellerFunnel(12), []);
  const f = buyer.data;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <DateField id="gf-from" label="From" value={from} onChange={setFrom} />
        <DateField id="gf-to" label="To" value={to} onChange={setTo} />
        <FilterDropdown options={CHANNEL_OPTIONS} value={channel} onChange={setChannel} />
        <FilterDropdown options={[{ value: '', label: 'All devices' }, { value: 'mobile', label: 'Mobile' }, { value: 'desktop', label: 'Computer' }, { value: 'tablet', label: 'Tablet' }]} value={device} onChange={setDevice} />
        <p className="m-0 pb-2 text-[12px] text-slate">Up to 90 days. A visit = one session (30 minutes without activity ends it).</p>
      </div>
      {buyer.error && <ErrorLine text={buyer.error} />}
      {!f && buyer.loading && <Loading h={300} />}
      {f && (
        <>
          {(!f.trackingSince || f.trackingSince > f.from) && <CollectingNote since={f.trackingSince} />}
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Buyer funnel" subtitle={`${f.from} to ${f.to}. ${fmtPct(f.steps[4]?.fromStart)} of visits ended in an order.`}>
              {f.steps[0]?.count ? <FunnelBars steps={f.steps} /> : <p className="m-0 text-[12.5px] text-slate">No visits in this period yet.</p>}
            </Card>
            <Card title="Visit-to-order conversion by day">
              {f.byDay.length > 1 ? (
                <LineChart
                  data={f.byDay.map(d => ({ label: d.day.slice(5), rate: +(d.rate * 100).toFixed(2), sessions: d.sessions }))}
                  lines={[{ dataKey: 'rate', label: 'Conversion', color: HUE }]}
                  height={240} valueSuffix="%" showLegend={false}
                />
              ) : <p className="m-0 text-[12.5px] text-slate">Needs at least two days of visits.</p>}
            </Card>
          </div>
          <Card title="Where each group drops off" actions={
            <FilterDropdown options={[{ value: 'channel', label: 'By channel' }, { value: 'device', label: 'By device' }, { value: 'city', label: 'By city' }]} value={by} onChange={setBy} />
          }>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-[12.5px] border-collapse">
                <thead>
                  <tr className="text-slate">
                    <th className="text-start font-medium pb-2">{by === 'channel' ? 'Channel' : by === 'device' ? 'Device' : 'City'}</th>
                    <th className="text-end font-medium pb-2">Visits</th>
                    <th className="text-end font-medium pb-2">Viewed product</th>
                    <th className="text-end font-medium pb-2">Added to cart</th>
                    <th className="text-end font-medium pb-2">Checkout</th>
                    <th className="text-end font-medium pb-2">Orders</th>
                    <th className="text-end font-medium pb-2">Conversion</th>
                  </tr>
                </thead>
                <tbody>
                  {f.breakdown.length === 0 && <tr><td colSpan={7} className="py-6 text-center text-slate">No visits yet.</td></tr>}
                  {f.breakdown.map(r => (
                    <tr key={r.key} className="border-t border-bone">
                      <td className="py-2 pe-2">{r.label}</td>
                      {r.steps.map((s, i) => (
                        <td key={s.step} className="py-2 text-end tabular-nums">{fmtNum(s.count)}{i > 0 && <span className="block text-[11px] text-slate">{fmtPct(s.fromPrevious, 0)}</span>}</td>
                      ))}
                      <td className="py-2 text-end tabular-nums font-semibold">{fmtPct(r.steps[4]?.fromStart)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}

      <Card title="Seller funnel" subtitle="Sellers who signed up in the last 12 months: how far each got. From full history.">
        {seller.error && <ErrorLine text={seller.error} />}
        {!seller.data && seller.loading && <Loading h={200} />}
        {seller.data && (
          <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
            <ol className="m-0 p-0 list-none flex flex-col gap-2.5">
              {seller.data.steps.map((s, i) => (
                <li key={s.step}>
                  <div className="flex justify-between gap-3 text-[13px]"><span className="font-semibold text-charcoal">{s.label}</span><span className="tabular-nums"><b>{fmtNum(s.count)}</b> <span className="text-slate">· {fmtPct(s.fromStart, 0)}</span></span></div>
                  <div className="mt-1 h-3 rounded-full bg-cream overflow-hidden"><div className="h-full rounded-full" style={{ width: `${s.fromStart * 100}%`, background: HUE }} /></div>
                  {i > 0 && <p className="m-0 mt-0.5 text-[11.5px] text-slate">{fmtPct(s.fromPrevious, 0)} of the step before</p>}
                </li>
              ))}
            </ol>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-[12.5px] border-collapse">
                <thead><tr className="text-slate"><th className="text-start font-medium pb-2">Signed up</th>{seller.data.steps.map(s => <th key={s.step} className="text-end font-medium pb-2">{s.label}</th>)}</tr></thead>
                <tbody>
                  {seller.data.byMonth.map(m => (
                    <tr key={m.month} className="border-t border-bone">
                      <td className="py-1.5">{monthLabel(m.month)}</td>
                      {m.steps.map(s => <td key={s.step} className="py-1.5 text-end tabular-nums">{fmtNum(s.count)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Card>
    </div>
  );
}

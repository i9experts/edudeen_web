import { useMemo, useState } from 'react';
import { Copy, Plus, Trash2 } from 'lucide-react';
import { Button, Input, Select } from '@/components/comman/ui';
import { useToast } from '@/contexts/ToastContext';
import {
  SPEND_CHANNELS, apiGrowthAddSpend, apiGrowthDeleteSpend, apiGrowthMarketing, fmtNum, fmtPct, fmtUSD, monthLabel, thisMonth,
} from '@/api/services/growth';
import { Card, CollectingNote, ErrorLine, Loading } from './shared';
import { useLoad } from './growthKit';

/** Channels and campaigns: visits, orders, revenue, new buyers, and what each cost. */
export function MarketingTab({ canManage }: { canManage: boolean }) {
  const toast = useToast();
  const [month, setMonth] = useState(thisMonth());
  const { data, error, loading, reload } = useLoad(() => apiGrowthMarketing(month), [month]);
  const [form, setForm] = useState({ channel: 'facebook', amount: '', currency: 'PKR', campaign: '', note: '' });
  const [busy, setBusy] = useState(false);

  const addSpend = async () => {
    setBusy(true);
    try {
      await apiGrowthAddSpend({ month, channel: form.channel, amount: Number(form.amount), currency: form.currency, campaign: form.campaign, note: form.note });
      setForm(f => ({ ...f, amount: '', campaign: '', note: '' }));
      toast.success('Spend added');
      reload();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not add'); } finally { setBusy(false); }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-[170px]"><Input label="Month" type="month" value={month} max={thisMonth()} onChange={e => e.target.value && setMonth(e.target.value)} /></div>
        <p className="m-0 pb-2 text-[12px] text-slate">Orders and revenue are credited to the channel of the visit that placed them; new buyers to the channel that first brought them.</p>
      </div>
      {error && <ErrorLine text={error} />}
      {!data && loading && <Loading h={360} />}
      {data && (
        <>
          {(!data.trackingSince || data.trackingSince > `${data.month}-01`) && <CollectingNote since={data.trackingSince} />}
          <div className="grid gap-3 sm:grid-cols-4">
            {[
              ['Marketing spend', fmtUSD(data.totals.spendUSD)],
              ['New buyers', fmtNum(data.totals.newBuyers)],
              ['Cost per new buyer', fmtUSD(data.totals.costPerBuyer)],
              ['Revenue from tracked orders', fmtUSD(data.totals.revenueUSD)],
            ].map(([label, value]) => (
              <div key={label} className="rounded-xl border border-bone bg-white p-4">
                <div className="text-[12.5px] text-slate">{label}</div>
                <div className="text-[22px] font-bold text-carbon">{value}</div>
              </div>
            ))}
          </div>
          <Card title={`Channels · ${monthLabel(data.month)}`} subtitle={data.unattributedNewBuyers ? `${fmtNum(data.unattributedNewBuyers)} new buyer(s) joined before tracking began, so their channel is unknown.` : undefined}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[860px] text-[12.5px] border-collapse">
                <thead>
                  <tr className="text-slate">
                    {['Channel', 'Visits', 'Sign-ups', 'Orders', 'Conversion', 'Revenue', 'New buyers', 'Spend', 'Cost per buyer', 'Return on spend'].map((h, i) => (
                      <th key={h} className={`${i ? 'text-end' : 'text-start'} font-medium pb-2`}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {data.channels.length === 0 && <tr><td colSpan={10} className="py-6 text-center text-slate">No tracked visits this month yet.</td></tr>}
                  {data.channels.map(c => (
                    <tr key={c.channel} className="border-t border-bone">
                      <td className="py-1.5 pe-2 font-semibold text-carbon">{c.label}</td>
                      <td className="py-1.5 text-end tabular-nums">{fmtNum(c.sessions)}</td>
                      <td className="py-1.5 text-end tabular-nums">{fmtNum(c.signups)}</td>
                      <td className="py-1.5 text-end tabular-nums">{fmtNum(c.orders)}</td>
                      <td className="py-1.5 text-end tabular-nums">{fmtPct(c.conversion)}</td>
                      <td className="py-1.5 text-end tabular-nums">{fmtUSD(c.revenueUSD)}</td>
                      <td className="py-1.5 text-end tabular-nums">{fmtNum(c.newBuyers)}</td>
                      <td className="py-1.5 text-end tabular-nums">{c.spendUSD ? fmtUSD(c.spendUSD) : '—'}</td>
                      <td className="py-1.5 text-end tabular-nums">{fmtUSD(c.costPerBuyer)}</td>
                      <td className={`py-1.5 text-end tabular-nums font-semibold ${c.roas === null ? '' : c.roas >= 1 ? 'text-success' : 'text-error'}`}>{c.roas === null ? '—' : `${c.roas.toFixed(2)}×`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="m-0 mt-2 text-[11.5px] text-slate">Return on spend = revenue from the channel's orders ÷ its spend (1.00× = paid back the spend in sales).</p>
          </Card>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Campaigns" subtitle="Links tagged with utm_campaign">
              {data.campaigns.length === 0 ? <p className="m-0 text-[12.5px] text-slate">No tagged campaign visits this month. Use the link builder below.</p> : (
                <table className="w-full text-[12.5px] border-collapse">
                  <thead><tr className="text-slate"><th className="text-start font-medium pb-2">Campaign</th><th className="text-end font-medium pb-2">Visits</th><th className="text-end font-medium pb-2">Orders</th><th className="text-end font-medium pb-2">Revenue</th></tr></thead>
                  <tbody>
                    {data.campaigns.map(c => (
                      <tr key={`${c.campaign}-${c.channel}`} className="border-t border-bone">
                        <td className="py-1.5 pe-2"><span className="font-semibold text-carbon">{c.campaign}</span> <span className="text-slate">· {c.label}</span></td>
                        <td className="py-1.5 text-end tabular-nums">{fmtNum(c.sessions)}</td>
                        <td className="py-1.5 text-end tabular-nums">{fmtNum(c.orders)}</td>
                        <td className="py-1.5 text-end tabular-nums">{fmtUSD(c.revenueUSD)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </Card>
            <Card title={`Spend · ${monthLabel(data.month)}`} subtitle="What the team paid per channel this month (ads, boosts, influencers, SMS packs)">
              {data.spend.length === 0 ? <p className="m-0 mb-3 text-[12.5px] text-slate">No spend entered for this month.</p> : (
                <ul className="m-0 mb-3 p-0 list-none flex flex-col gap-1.5">
                  {data.spend.map(s => (
                    <li key={s._id} className="flex items-center gap-2 rounded-lg border border-bone px-3 py-2 text-[12.5px]">
                      <span className="flex-1 min-w-0"><b className="text-carbon">{s.label}</b>{s.campaign && <span className="text-slate"> · {s.campaign}</span>}{s.note && <span className="block text-slate truncate">{s.note}</span>}</span>
                      <span className="tabular-nums">{s.currency} {s.amount.toLocaleString('en-US')} <span className="text-slate">({fmtUSD(s.amountUSD)})</span></span>
                      {canManage && <button type="button" aria-label="Delete spend" className="bg-transparent border-0 text-slate cursor-pointer hover:text-error" onClick={async () => { await apiGrowthDeleteSpend(s._id); reload(); }}><Trash2 size={14} /></button>}
                    </li>
                  ))}
                </ul>
              )}
              {canManage && (
                <div className="grid gap-2 sm:grid-cols-2">
                  <Select label="Channel" value={form.channel} onChange={e => setForm(f => ({ ...f, channel: e.target.value }))}>
                    {SPEND_CHANNELS.map(c => <option key={c.id} value={c.id}>{c.label}</option>)}
                  </Select>
                  <div className="grid grid-cols-[1fr_88px] gap-2">
                    <Input label="Amount" type="number" min={0} value={form.amount} onChange={e => setForm(f => ({ ...f, amount: e.target.value }))} />
                    <Select label="Currency" value={form.currency} onChange={e => setForm(f => ({ ...f, currency: e.target.value }))}><option>PKR</option><option>USD</option></Select>
                  </div>
                  <Input label="Campaign (optional)" value={form.campaign} onChange={e => setForm(f => ({ ...f, campaign: e.target.value }))} maxLength={80} />
                  <Input label="Note (optional)" value={form.note} onChange={e => setForm(f => ({ ...f, note: e.target.value }))} maxLength={300} />
                  <div className="sm:col-span-2 flex justify-end"><Button size="sm" icon={<Plus size={13} />} loading={busy} disabled={!(Number(form.amount) > 0)} onClick={() => { void addSpend(); }}>Add spend</Button></div>
                </div>
              )}
            </Card>
          </div>
        </>
      )}
      <LinkBuilder />
    </div>
  );
}

/** Builds a campaign link with UTM tags so every ad, post and message is credited to the right channel. */
function LinkBuilder() {
  const toast = useToast();
  const [url, setUrl] = useState('https://www.edudeen.com/');
  const [source, setSource] = useState('facebook');
  const [medium, setMedium] = useState('social');
  const [campaign, setCampaign] = useState('');
  const link = useMemo(() => {
    try {
      const u = new URL(url);
      const slug = (v: string) => v.trim().toLowerCase().replace(/\s+/g, '-');
      if (source) u.searchParams.set('utm_source', slug(source));
      if (medium) u.searchParams.set('utm_medium', slug(medium));
      if (campaign) u.searchParams.set('utm_campaign', slug(campaign));
      return u.toString();
    } catch { return ''; }
  }, [url, source, medium, campaign]);
  return (
    <Card title="Campaign link builder" subtitle="Use a tagged link in every ad, post, WhatsApp broadcast and email, so its visits and orders show up under the right campaign">
      <div className="grid gap-2 sm:grid-cols-4">
        <Input label="Page" value={url} onChange={e => setUrl(e.target.value)} />
        <Select label="Source" value={source} onChange={e => setSource(e.target.value)}>
          {['facebook', 'instagram', 'whatsapp', 'google', 'youtube', 'tiktok', 'email', 'sms', 'flyer'].map(s => <option key={s} value={s}>{s}</option>)}
        </Select>
        <Select label="Medium" value={medium} onChange={e => setMedium(e.target.value)}>
          {[['social', 'Social post'], ['cpc', 'Paid ad (cpc)'], ['email', 'Email'], ['sms', 'SMS'], ['message', 'Message / broadcast'], ['print', 'Print / QR']].map(([v, l]) => <option key={v} value={v}>{l}</option>)}
        </Select>
        <Input label="Campaign name" value={campaign} onChange={e => setCampaign(e.target.value)} placeholder="back-to-school-2027" />
      </div>
      <div className="mt-3 flex items-center gap-2 rounded-lg bg-cream px-3 py-2">
        <code className="flex-1 min-w-0 truncate text-[12.5px] text-carbon">{link || 'Enter a full page address starting with https://'}</code>
        <Button size="xs" variant="outline" icon={<Copy size={12} />} disabled={!link} onClick={() => { void navigator.clipboard.writeText(link).then(() => toast.success('Link copied')); }}>Copy</Button>
      </div>
    </Card>
  );
}

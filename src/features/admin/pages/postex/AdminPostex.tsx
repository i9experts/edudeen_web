import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, FileText, Package, Printer, RefreshCw, Search, Warehouse, XCircle } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { Badge, Button, Input, Modal, TabBar, Textarea } from '@/components/comman/ui';
import { AdminStudioHeader, ADMIN_GUTTER } from '@/features/admin/components/studio';
import { useAdminAccess } from '@/hooks/admin/useAdminAccess';
import { useLoad, fmtDate, fmtDateTime } from '@/features/admin/pages/premium/useLoad';
import type { BadgeColor } from '@/types';
import {
  apiPostexAddresses, apiPostexAdminAdvice, apiPostexCancelBooking, apiPostexCheckPayouts, apiPostexCities, apiPostexCreateWarehouse,
  apiPostexParcels, apiPostexPayouts, apiPostexSetWarehouse, apiPostexSettings, apiPostexSync, apiPostexTest, printAdminAirwayBills, printLoadSheet,
  type PostexAddress, type PostexParcel,
} from '@/api/services/postex';

const pkr = (n: number) => `Rs ${Math.round(n || 0).toLocaleString()}`;
const errText = (e: unknown, f: string) => (e instanceof Error ? e.message : f);

const STATUS: Record<PostexParcel['status'], { label: string; color: BadgeColor }> = {
  booked: { label: 'Booked', color: 'gray' },
  picked_up: { label: 'Picked up', color: 'blue' },
  in_transit: { label: 'In transit', color: 'blue' },
  out_for_delivery: { label: 'Out for delivery', color: 'blue' },
  delivered: { label: 'Delivered', color: 'green' },
  failed: { label: 'Attempted', color: 'yellow' },
  returned: { label: 'Returned', color: 'red' },
  cancelled: { label: 'Cancelled', color: 'gray' },
  unknown: { label: 'Other', color: 'gray' },
};

/** PostEx: parcels (hand-over, printing, failed attempts), COD payouts and account setup. */
export function AdminPostex() {
  usePageTitle('PostEx');
  const { can } = useAdminAccess();
  const tabs = [
    ...(can('dispatch.view') || can('dispatch.manage') ? [{ id: 'parcels', label: 'Parcels' }] : []),
    ...(can('accounting.view') ? [{ id: 'payouts', label: 'COD payouts' }] : []),
    ...(can('config.view') ? [{ id: 'setup', label: 'Setup' }] : []),
  ];
  const [params, setParams] = useSearchParams();
  const tab = tabs.find(t => t.id === params.get('tab'))?.id ?? tabs[0]?.id ?? 'parcels';
  return (
    <div>
      <AdminStudioHeader
        eyebrow="Edudeen team workspace · Delivery"
        title="PostEx"
        subtitle="Parcels booked with PostEx from the Edudeen warehouse. Statuses update every hour; COD payouts are checked every morning."
      />
      <div className={`${ADMIN_GUTTER} pt-5 pb-10 flex flex-col gap-4`}>
        {tabs.length > 1 && <TabBar tabs={tabs} active={tab} onChange={id => setParams(id === tabs[0]?.id ? {} : { tab: id })} />}
        {tab === 'parcels' && <Parcels canAct={can('dispatch.manage')} />}
        {tab === 'payouts' && <Payouts canCheck={can('accounting.prepare') || can('accounting.approve')} />}
        {tab === 'setup' && <Setup canEdit={can('config.manage')} />}
      </div>
    </div>
  );
}

// ── parcels ─────────────────────────────────────────────────────────────────

const VIEWS = [
  { id: 'to_hand_over', label: 'To hand over', key: 'toHandOver' },
  { id: 'attention', label: 'Needs action', key: 'attention' },
  { id: 'active', label: 'On the way', key: 'active' },
  { id: 'all', label: 'All', key: 'all' },
] as const;

function Parcels({ canAct }: { canAct: boolean }) {
  const [view, setView] = useState<string>('to_hand_over');
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [advice, setAdvice] = useState<PostexParcel | null>(null);
  const list = useLoad(() => apiPostexParcels({ view, q: search || undefined, days: 60 }).then(r => r.data), [view, search]);
  const rows = list.data?.rows ?? [];
  const counts = list.data?.counts;

  async function run(key: string, fn: () => Promise<string | void>) {
    setBusy(key); setMsg(null);
    try { const t = await fn(); if (t) setMsg({ ok: true, text: t }); } catch (e) { setMsg({ ok: false, text: errText(e, 'PostEx did not accept this.') }); } finally { setBusy(''); }
  }
  const toggle = (tn: string) => setPicked(p => (p.includes(tn) ? p.filter(x => x !== tn) : [...p, tn]));
  const selectable = rows.filter(r => r.status !== 'cancelled');
  const allOn = selectable.length > 0 && selectable.every(r => picked.includes(r.trackingNumber));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {VIEWS.map(v => (
          <button key={v.id} type="button" onClick={() => { setView(v.id); setPicked([]); }}
            className={`px-3 py-1.5 rounded-full text-[12.5px] border cursor-pointer ${view === v.id ? 'bg-brand-orange text-white border-brand-orange font-semibold' : 'bg-white text-graphite border-bone hover:bg-fog'}`}>
            {v.label}{counts ? ` · ${counts[v.key]}` : ''}
          </button>
        ))}
        <span className="flex-1" />
        {canAct && <Button size="sm" variant="outline" icon={<RefreshCw size={13} />} loading={busy === 'sync'}
          onClick={() => void run('sync', async () => { const r = await apiPostexSync(); void list.refetch(); return `Checked ${r.data.checked} parcels: ${r.data.changed} changed${r.data.cancelled ? `, ${r.data.cancelled} bookings cancelled` : ''}.`; })}>Check PostEx now</Button>}
      </div>
      <form className="flex gap-2 max-w-[420px]" onSubmit={e => { e.preventDefault(); setSearch(q.trim()); }}>
        <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Order number or tracking number" aria-label="Search parcels" />
        <Button type="submit" variant="outline" icon={<Search size={14} />}>Search</Button>
      </form>

      {canAct && picked.length > 0 && (
        <div className="flex flex-wrap items-center gap-2 bg-cream border border-bone rounded-xl px-4 py-2.5 text-[12.5px]">
          <b className="text-carbon">{picked.length} selected</b>
          <Button size="sm" variant="outline" icon={<Printer size={13} />} loading={busy === 'awb'} disabled={picked.length > 10}
            onClick={() => void run('awb', () => printAdminAirwayBills(picked))}>Airway bills{picked.length > 10 ? ' (max 10)' : ''}</Button>
          <Button size="sm" icon={<FileText size={13} />} loading={busy === 'sheet'}
            onClick={() => void run('sheet', async () => { await printLoadSheet(picked); setPicked([]); void list.refetch(); return 'Load sheet ready. Give it to the PostEx rider with the parcels.'; })}>Load sheet for the rider</Button>
          <Button size="sm" variant="ghost" onClick={() => setPicked([])}>Clear</Button>
        </div>
      )}
      {msg && <p role={msg.ok ? 'status' : 'alert'} className={`text-[12.5px] m-0 ${msg.ok ? 'text-success' : 'text-error'}`}>{msg.text}</p>}

      {list.error ? (
        <div className="bg-white border border-bone rounded-xl px-4 py-6 text-center">
          <p className="text-[13px] text-error mb-2">{list.error}</p>
          <Button variant="outline" size="sm" onClick={() => void list.refetch()}>Try again</Button>
        </div>
      ) : (
        <div className="bg-white border border-bone rounded-xl overflow-x-auto">
          {list.loading && !list.data ? <p className="px-5 py-6 text-[13px] text-slate">Loading…</p>
            : !rows.length ? (
              <div className="px-5 py-10 text-center">
                <Package size={28} className="text-slate mx-auto mb-2" />
                <p className="text-[13px] font-semibold text-carbon">{view === 'to_hand_over' ? 'No parcels waiting for the PostEx rider' : view === 'attention' ? 'Nothing needs action' : 'No PostEx parcels'}</p>
                <p className="text-[12px] text-slate mt-1">Parcels show up here once a seller books PostEx.</p>
              </div>
            ) : (
              <table className="w-full text-[12.5px] border-collapse min-w-[760px]">
                <thead>
                  <tr className="text-start text-slate border-b border-bone">
                    {canAct && <th className="px-3 py-2 w-8"><input type="checkbox" aria-label="Select all" checked={allOn} onChange={() => setPicked(allOn ? [] : selectable.map(r => r.trackingNumber))} /></th>}
                    <th className="px-3 py-2 text-start font-semibold">Parcel</th>
                    <th className="px-3 py-2 text-start font-semibold">Buyer</th>
                    <th className="px-3 py-2 text-end font-semibold">COD</th>
                    <th className="px-3 py-2 text-start font-semibold">PostEx</th>
                    <th className="px-3 py-2 text-start font-semibold">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(r => (
                    <tr key={r.trackingNumber} className="border-b border-[#f0eee6] last:border-b-0 align-top">
                      {canAct && <td className="px-3 py-2.5">{r.status !== 'cancelled' && <input type="checkbox" aria-label={`Select ${r.trackingNumber}`} checked={picked.includes(r.trackingNumber)} onChange={() => toggle(r.trackingNumber)} />}</td>}
                      <td className="px-3 py-2.5">
                        <span className="block font-semibold text-carbon font-mono">{r.trackingNumber}</span>
                        <Link to={`/admin/orders?q=${encodeURIComponent(r.orderNumber)}`} className="text-brand-orange">#{r.orderNumber}</Link>
                        <span className="text-slate"> · {r.store || 'Store'} · booked {fmtDate(r.bookedAt)}</span>
                      </td>
                      <td className="px-3 py-2.5 text-carbon">{r.buyer}<span className="block text-slate">{r.city}</span></td>
                      <td className="px-3 py-2.5 text-end text-carbon whitespace-nowrap">{r.codAmount > 0 ? pkr(r.codAmount) : 'Prepaid'}</td>
                      <td className="px-3 py-2.5">
                        <Badge color={STATUS[r.status].color} dot>{STATUS[r.status].label}</Badge>
                        {r.postexStatus && r.status !== 'cancelled' && STATUS[r.status].label.toLowerCase() !== r.postexStatus.toLowerCase() && <span className="block text-slate mt-0.5">{r.postexStatus}</span>}
                        {r.loadSheetAt && r.status === 'booked' && <span className="block text-slate mt-0.5">On load sheet {fmtDate(r.loadSheetAt)}</span>}
                      </td>
                      <td className="px-3 py-2.5 max-w-[260px]">
                        {r.status === 'failed' && !r.attempt?.advice && (
                          <>
                            <span className="block text-carbon">{r.attempt?.reason ?? 'Delivery attempted'}</span>
                            {canAct && <Button size="xs" variant="outline" className="mt-1" onClick={() => setAdvice(r)}>Retry or return…</Button>}
                          </>
                        )}
                        {r.attempt?.advice && r.status === 'failed' && <span className="text-slate">Asked to {r.attempt.advice === 'retry' ? 'retry' : 'return'}{r.attempt.remarks ? `: ${r.attempt.remarks}` : ''}</span>}
                        {r.status === 'returned' && <span className="text-carbon">Back with Edudeen? Finish it in <Link to={`/admin/orders?q=${encodeURIComponent(r.orderNumber)}`} className="text-brand-orange">Orders → Return to sender</Link>.</span>}
                        {r.cancelError && <span className="block text-error">{r.cancelError}</span>}
                        {canAct && r.status === 'booked' && !r.cancelledAt && r.orderStatus !== 'cancelled' && (
                          <Button size="xs" variant="ghost" loading={busy === `c:${r.trackingNumber}`}
                            onClick={() => { if (window.confirm(`Cancel PostEx booking ${r.trackingNumber}? The seller can then book again.`)) void run(`c:${r.trackingNumber}`, async () => { await apiPostexCancelBooking(r.orderId, r.sellerOrderId); void list.refetch(); return `Booking ${r.trackingNumber} cancelled.`; }); }}>
                            Cancel booking
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
        </div>
      )}
      {advice && <AdviceModal parcel={advice} onClose={() => setAdvice(null)} onDone={() => { setAdvice(null); void list.refetch(); }} />}
    </div>
  );
}

function AdviceModal({ parcel, onClose, onDone }: { parcel: PostexParcel; onClose: () => void; onDone: () => void }) {
  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState<'' | 'retry' | 'return'>('');
  const [error, setError] = useState('');
  const ok = remarks.trim().length >= 3;
  async function send(advice: 'retry' | 'return') {
    setBusy(advice); setError('');
    try { await apiPostexAdminAdvice(parcel.orderId, { sellerOrderId: parcel.sellerOrderId, advice, remarks: remarks.trim() }); onDone(); } catch (e) { setError(errText(e, 'PostEx did not accept this.')); } finally { setBusy(''); }
  }
  return (
    <Modal mobileSheet title={`Parcel ${parcel.trackingNumber}`} width={480} onClose={onClose} footer={<>
      <Button variant="outline" icon={<XCircle size={14} />} loading={busy === 'return'} disabled={!ok || !!busy} onClick={() => void send('return')}>Return the parcel</Button>
      <Button icon={<RefreshCw size={14} />} loading={busy === 'retry'} disabled={!ok || !!busy} onClick={() => void send('retry')}>Try delivering again</Button>
    </>}>
      <div className="flex flex-col gap-3">
        <p className="text-[13px] text-carbon m-0">PostEx could not deliver order #{parcel.orderNumber} to {parcel.buyer} ({parcel.city}){parcel.attempt?.reason ? `: ${parcel.attempt.reason}` : '.'}</p>
        <Textarea label="Note for PostEx" rows={2} value={remarks} onChange={e => setRemarks(e.target.value)} maxLength={200}
          placeholder="Buyer confirmed on the phone, deliver after 5 pm" error={remarks && !ok ? 'Give at least 3 characters.' : undefined} />
        {error && <p role="alert" className="text-[12px] text-error m-0">{error}</p>}
      </div>
    </Modal>
  );
}

// ── COD payouts ─────────────────────────────────────────────────────────────

function Payouts({ canCheck }: { canCheck: boolean }) {
  const [days, setDays] = useState(60);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const list = useLoad(() => apiPostexPayouts(days).then(r => r.data), [days]);
  const t = list.data?.totals;
  const rows = [...(list.data?.rows ?? [])].sort((a, b) => Number(b.overdue) - Number(a.overdue) || Number(a.settled) - Number(b.settled));
  return (
    <div className="flex flex-col gap-3">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Tile label="Delivered COD parcels" value={t ? String(t.parcels) : '—'} />
        <Tile label="Paid out by PostEx" value={t ? pkr(t.settledPKR) : '—'} tone="good" />
        <Tile label="Not paid yet" value={t ? pkr(t.unpaidPKR) : '—'} />
        <Tile label={`Overdue (over 10 days)${t?.overdue ? ` · ${t.overdue}` : ''}`} value={t ? pkr(t.overduePKR) : '—'} tone={t?.overdue ? 'bad' : undefined} />
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <select aria-label="Period" value={days} onChange={e => setDays(Number(e.target.value))} className="py-[7px] px-2 text-[13px] border border-bone rounded-lg bg-white text-charcoal">
          <option value={30}>Delivered in the last 30 days</option><option value={60}>Last 60 days</option><option value={120}>Last 120 days</option>
        </select>
        <span className="flex-1" />
        {canCheck && <Button size="sm" variant="outline" icon={<RefreshCw size={13} />} loading={busy}
          onClick={async () => { setBusy(true); setMsg(''); try { const r = await apiPostexCheckPayouts(); setMsg(`Asked PostEx about ${r.data.checked} parcels: ${r.data.settled} paid.`); void list.refetch(); } catch (e) { setMsg(errText(e, 'Could not reach PostEx.')); } finally { setBusy(false); } }}>
          Check with PostEx now</Button>}
      </div>
      {msg && <p role="status" className="text-[12.5px] text-carbon m-0">{msg}</p>}
      <p className="text-[12px] text-slate m-0">When PostEx's payment arrives in the bank, record it in <Link to="/admin/accounting/cod" className="text-brand-orange">Accounting → COD remittances</Link>.</p>
      {list.error ? <p className="text-[13px] text-error">{list.error}</p> : (
        <div className="bg-white border border-bone rounded-xl overflow-x-auto">
          {list.loading && !list.data ? <p className="px-5 py-6 text-[13px] text-slate">Loading…</p> : !rows.length ? (
            <p className="px-5 py-8 text-center text-[13px] text-slate">No delivered cash-on-delivery PostEx parcels in this period.</p>
          ) : (
            <table className="w-full text-[12.5px] border-collapse min-w-[640px]">
              <thead><tr className="text-slate border-b border-bone">
                <th className="px-3 py-2 text-start font-semibold">Parcel</th>
                <th className="px-3 py-2 text-end font-semibold">COD</th>
                <th className="px-3 py-2 text-start font-semibold">Delivered</th>
                <th className="px-3 py-2 text-start font-semibold">PostEx payout</th>
              </tr></thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.trackingNumber} className="border-b border-[#f0eee6] last:border-b-0">
                    <td className="px-3 py-2.5"><span className="font-mono text-carbon">{r.trackingNumber}</span> <span className="text-slate">· #{r.orderNumber}</span></td>
                    <td className="px-3 py-2.5 text-end text-carbon whitespace-nowrap">{pkr(r.codAmount)}</td>
                    <td className="px-3 py-2.5 text-carbon">{fmtDate(r.deliveredAt)}</td>
                    <td className="px-3 py-2.5">
                      {r.settled
                        ? <span className="inline-flex items-center gap-1 text-success"><CheckCircle2 size={13} /> Paid{r.settlementDate ? ` ${r.settlementDate.slice(0, 10)}` : ''}{r.cprNumber ? ` · ${r.cprNumber}` : ''}</span>
                        : r.overdue
                          ? <span className="inline-flex items-center gap-1 text-error"><AlertTriangle size={13} /> Overdue: not paid after 10 days</span>
                          : <span className="text-slate">Not paid yet{r.checkedAt ? ` · checked ${fmtDateTime(r.checkedAt)}` : ''}</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </div>
  );
}

function Tile({ label, value, tone }: { label: string; value: string; tone?: 'good' | 'bad' }) {
  return (
    <div className="bg-white border border-bone rounded-xl px-4 py-3 h-full">
      <p className="text-[12px] text-slate m-0">{label}</p>
      <p className={`text-[20px] font-bold m-0 mt-1 ${tone === 'good' ? 'text-success' : tone === 'bad' ? 'text-error' : 'text-carbon'}`}>{value}</p>
    </div>
  );
}

// ── setup ───────────────────────────────────────────────────────────────────

function Setup({ canEdit }: { canEdit: boolean }) {
  const s = useLoad(() => apiPostexSettings().then(r => r.data), []);
  const [test, setTest] = useState<{ ok: boolean; message: string } | null>(null);
  const [testing, setTesting] = useState(false);
  const [addresses, setAddresses] = useState<PostexAddress[] | null>(null);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [cities, setCities] = useState<string[] | null>(null);
  const [cityError, setCityError] = useState('');
  const d = s.data;

  async function loadAddresses() {
    setBusy('addr'); setError('');
    try { setAddresses((await apiPostexAddresses()).data); } catch (e) { setError(errText(e, 'Could not read PostEx addresses.')); } finally { setBusy(''); }
  }

  return (
    <div className="flex flex-col gap-4 max-w-[760px]">
      <section className="bg-white border border-bone rounded-xl px-5 py-4 flex flex-col gap-2">
        <h2 className="text-[14px] font-semibold text-carbon m-0">Connection</h2>
        {s.loading && !d ? <p className="text-[13px] text-slate m-0">Loading…</p> : d && (
          <>
            <p className="text-[13px] m-0 flex items-center gap-1.5">
              {d.configured ? <><CheckCircle2 size={14} className="text-success" /> API token is set on the server.</> : <><AlertTriangle size={14} className="text-warning" /> Not connected: add <code>POSTEX_API_TOKEN</code> in Railway (API service → Variables). Never paste it here.</>}
            </p>
            <p className="text-[12px] text-slate m-0">Statuses read {d.lastTrackAt ? fmtDateTime(d.lastTrackAt) : 'not yet'} · payouts checked {d.lastPayoutAt ? fmtDateTime(d.lastPayoutAt) : 'not yet'}</p>
            {d.lastError && <p className="text-[12px] text-error m-0">Last problem: {d.lastError}</p>}
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" loading={testing} disabled={!d.configured}
                onClick={async () => { setTesting(true); try { setTest((await apiPostexTest()).data); } catch (e) { setTest({ ok: false, message: errText(e, 'Test failed.') }); } finally { setTesting(false); } }}>Test connection</Button>
              {test && <span className={`text-[12.5px] ${test.ok ? 'text-success' : 'text-error'}`}>{test.message}</span>}
            </div>
          </>
        )}
        {s.error && <p className="text-[12.5px] text-error m-0">{s.error}</p>}
      </section>

      <section className="bg-white border border-bone rounded-xl px-5 py-4 flex flex-col gap-2.5">
        <h2 className="text-[14px] font-semibold text-carbon m-0 flex items-center gap-1.5"><Warehouse size={15} /> Edudeen warehouse (pickup address)</h2>
        <p className="text-[12.5px] text-slate m-0">Every PostEx booking is picked up from here. Sellers are told to bring their parcels to this address.</p>
        {d?.pickupAddressCode
          ? <p className="text-[13px] text-carbon m-0"><b>{d.pickupAddress ?? 'Address'}</b>{d.pickupCity ? `, ${d.pickupCity}` : ''} <span className="text-slate">· code {d.pickupAddressCode}</span></p>
          : <p className="text-[13px] text-warning m-0">Not chosen yet: sellers cannot book PostEx until it is.</p>}
        {canEdit && d?.configured && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" loading={busy === 'addr'} onClick={() => void loadAddresses()}>Choose from PostEx addresses</Button>
            <Button size="sm" variant="ghost" onClick={() => setAdding(true)}>Register the warehouse with PostEx</Button>
          </div>
        )}
        {addresses && (
          addresses.length ? (
            <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
              {addresses.map(a => (
                <li key={a.addressCode} className="flex flex-wrap items-center justify-between gap-2 border border-bone rounded-lg px-3 py-2 text-[12.5px]">
                  <span><b className="text-carbon">{a.address}</b>, {a.cityName} <span className="text-slate">· {a.contactPersonName} {a.phone1} · code {a.addressCode}</span></span>
                  {a.addressCode === d?.pickupAddressCode ? <Badge color="green" dot>In use</Badge> : (
                    <Button size="xs" loading={busy === a.addressCode}
                      onClick={async () => { setBusy(a.addressCode); setError(''); try { await apiPostexSetWarehouse(a.addressCode); void s.refetch(); } catch (e) { setError(errText(e, 'Could not save.')); } finally { setBusy(''); } }}>Use this</Button>
                  )}
                </li>
              ))}
            </ul>
          ) : <p className="text-[12.5px] text-slate m-0">PostEx has no addresses on this account yet. Register the warehouse.</p>
        )}
        {error && <p role="alert" className="text-[12px] text-error m-0">{error}</p>}
      </section>

      <section className="bg-white border border-bone rounded-xl px-5 py-4 flex flex-col gap-2">
        <h2 className="text-[14px] font-semibold text-carbon m-0">Delivery cities</h2>
        <p className="text-[12.5px] text-slate m-0">
          {d ? `${d.cityCount} cities from PostEx${d.citiesAt ? `, updated ${fmtDateTime(d.citiesAt)}` : ''}. ` : ''}
          A booking to a city PostEx does not list stops with a clear message to the seller. Short forms like "Khi" are matched to Karachi.
        </p>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" loading={busy === 'cities'} disabled={!d?.configured}
            onClick={async () => { setBusy('cities'); setCityError(''); try { setCities((await apiPostexCities(canEdit)).data); void s.refetch(); } catch (e) { setCities(null); setCityError(errText(e, 'Could not read cities.')); } finally { setBusy(''); } }}>
            {canEdit ? 'Refresh from PostEx' : 'Show cities'}</Button>
        </div>
        {cities && <p className="text-[12px] text-carbon m-0 max-h-[160px] overflow-y-auto">{cities.join(', ') || 'No cities returned.'}</p>}
        {cityError && <p role="alert" className="text-[12px] text-error m-0">{cityError}</p>}
      </section>

      {adding && <NewWarehouse onClose={() => setAdding(false)} onDone={() => { setAdding(false); setAddresses(null); void s.refetch(); }} />}
    </div>
  );
}

function NewWarehouse({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [f, setF] = useState({ address: '', cityName: 'Karachi', contactPersonName: '', phone1: '', phone2: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ok = f.address.trim() && f.cityName.trim() && f.contactPersonName.trim() && f.phone1.trim();
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF(p => ({ ...p, [k]: e.target.value }));
  return (
    <Modal mobileSheet title="Register the warehouse with PostEx" width={520} onClose={onClose} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={busy} disabled={!ok} onClick={async () => { setBusy(true); setError(''); try { await apiPostexCreateWarehouse(f); onDone(); } catch (e) { setError(errText(e, 'PostEx did not save the address.')); } finally { setBusy(false); } }}>Save with PostEx</Button>
    </>}>
      <div className="flex flex-col gap-3">
        <Input label="Address" value={f.address} onChange={set('address')} placeholder="Plot, street, area" />
        <Input label="City (PostEx spelling)" value={f.cityName} onChange={set('cityName')} />
        <Input label="Contact person" value={f.contactPersonName} onChange={set('contactPersonName')} />
        <div className="grid grid-cols-2 gap-3">
          <Input label="Phone" value={f.phone1} onChange={set('phone1')} placeholder="03XXXXXXXXX" inputMode="tel" />
          <Input label="Second phone (optional)" value={f.phone2} onChange={set('phone2')} inputMode="tel" />
        </div>
        <p className="text-[12px] text-slate m-0">PostEx saves it as a pickup address and Edudeen starts using it for every booking.</p>
        {error && <p role="alert" className="text-[12px] text-error m-0">{error}</p>}
      </div>
    </Modal>
  );
}

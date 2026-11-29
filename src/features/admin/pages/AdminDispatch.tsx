import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { clsx } from 'clsx';
import { AlertTriangle, BellRing, Clock, Phone, RefreshCw, Settings2, Truck, Volume2, VolumeX } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { AdminPageHeader } from '@/components/comman/ui/AdminPageHeader';
import { Button } from '@/components/comman/ui/Button';
import { Modal } from '@/components/comman/ui/Modal';
import { Select } from '@/components/comman/ui/Input';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { useToast } from '@/contexts/ToastContext';
import { subscribeLive } from '@/api/realtime';
import { apiOpsManagers } from '@/api/services/operations';
import {
  CANNOT_FULFIL_CHOICES, STATUS_LABEL, apiAdminAcknowledge, apiAdminCannotFulfil, apiAdminMarkReady, apiDispatchBoard, apiSaveDispatchSettings,
  type BoardJob, type CannotFulfilReason, type DispatchBoard, type DispatchSettings, type ReadyPreset,
} from '@/api/services/dispatch';
import { columnOf, minutesSince, readyCountdown } from '@/features/dispatch/dispatchUtils';
import { ReadyTimePicker } from '@/features/dispatch/IncomingOrderAlert';
import { startAlarm, stopAlarm, unlockAlarm } from '@/features/dispatch/alarm';
import { enablePush, pushConfigured } from '@/features/dispatch/push';

const errMsg = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);
const SOUND_KEY = 'edudeen:dispatch-board-sound';

const COLUMNS: { id: 'new' | 'preparing' | 'ready' | 'problem'; title: string; hint: string }[] = [
  { id: 'new', title: 'New · not accepted', hint: 'Seller has not tapped Accept' },
  { id: 'preparing', title: 'Preparing', hint: 'Accepted, with a ready time' },
  { id: 'ready', title: 'Ready for pickup', hint: 'Waiting for a rider or courier' },
  { id: 'problem', title: "Can't fulfil", hint: 'Needs a decision' },
];

/** Live board of every order's way from "new" to pickup, for the dispatch team. */
export function AdminDispatch() {
  usePageTitle('Dispatch board');
  const toast = useToast();
  const [data, setData] = useState<DispatchBoard | null>(null);
  const [error, setError] = useState('');
  const [view, setView] = useState('open');
  const [manager, setManager] = useState('');
  const [managers, setManagers] = useState<{ adminId: string; name: string | null }[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [sound, setSound] = useState(() => { try { return localStorage.getItem(SOUND_KEY) === '1'; } catch { return false; } });
  const [acting, setActing] = useState<{ job: BoardJob; kind: 'accept' | 'problem' } | null>(null);
  const [preset, setPreset] = useState<ReadyPreset | null>(null);
  const [custom, setCustom] = useState('');
  const [reason, setReason] = useState<CannotFulfilReason>('out_of_stock');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [draft, setDraft] = useState<DispatchSettings | null>(null);
  const loading = useRef(false);

  const load = useCallback(() => {
    if (loading.current) return;
    loading.current = true;
    apiDispatchBoard({ view, manager: manager || undefined, limit: 300 })
      .then(r => { setData(r.data); setError(''); })
      .catch(e => setError(errMsg(e, 'Could not load the Dispatch board.')))
      .finally(() => { loading.current = false; });
  }, [view, manager]);

  useEffect(() => {
    load();
    const off = subscribeLive(['dispatch'], load);
    const poll = window.setInterval(load, 30_000);
    const tick = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => { off(); window.clearInterval(poll); window.clearInterval(tick); };
  }, [load]);
  useEffect(() => { apiOpsManagers().then(r => setManagers(r.data ?? [])).catch(() => { /* not every role can list managers */ }); }, []);

  // Optional sound for the team: rings while any order is escalated (not accepted after the escalation time).
  const escalated = useMemo(() => (data?.items ?? []).filter(j => j.status === 'new' && j.escalatedAt).length, [data]);
  useEffect(() => {
    if (sound && escalated) startAlarm(`(${escalated}) Not accepted`); else stopAlarm();
    return () => stopAlarm();
  }, [sound, escalated]);

  const toggleSound = async () => {
    const next = !sound;
    if (next) {
      await unlockAlarm();
      if (pushConfigured()) void enablePush();
    }
    setSound(next);
    try { localStorage.setItem(SOUND_KEY, next ? '1' : '0'); } catch { /* per visit */ }
  };

  const byColumn = useMemo(() => {
    const out: Record<string, BoardJob[]> = { new: [], preparing: [], ready: [], problem: [], done: [] };
    for (const j of data?.items ?? []) out[columnOf(j.status)].push(j);
    return out;
  }, [data]);

  const openAct = (job: BoardJob, kind: 'accept' | 'problem') => { setActing({ job, kind }); setPreset(null); setCustom(''); setReason('out_of_stock'); setNote(''); };

  const submitAct = async () => {
    if (!acting) return;
    const { job, kind } = acting;
    setBusy(true);
    try {
      if (kind === 'accept') {
        if (job.fulfillmentMode === 'platform' && !preset) { toast.error('Choose the ready time the seller gave you.'); return; }
        if (preset === 'custom' && !custom) { toast.error('Pick the ready time.'); return; }
        await apiAdminAcknowledge(job.id, preset ? { preset, readyBy: preset === 'custom' ? new Date(custom).toISOString() : null } : {});
        toast.success(`Order #${job.orderNumber ?? ''} accepted on behalf of ${job.storeName ?? 'the seller'}.`);
      } else {
        if (reason === 'other' && !note.trim()) { toast.error('Add a note.'); return; }
        await apiAdminCannotFulfil(job.id, { reason, note: note.trim() || undefined });
        toast.success('Recorded.');
      }
      setActing(null); load();
    } catch (e) { toast.error(errMsg(e, 'That did not work.')); } finally { setBusy(false); }
  };

  const markReady = async (job: BoardJob) => {
    try { await apiAdminMarkReady(job.id); toast.success('Marked ready.'); load(); } catch (e) { toast.error(errMsg(e, 'Could not mark it ready.')); }
  };

  const saveSettings = async () => {
    if (!draft) return;
    setBusy(true);
    try { await apiSaveDispatchSettings(draft); toast.success('Alert times saved.'); setSettingsOpen(false); load(); }
    catch (e) { toast.error(errMsg(e, 'Could not save.')); } finally { setBusy(false); }
  };

  const s = data?.settings;
  return (
    <>
      <AdminPageHeader title="Dispatch board" subtitle="New orders, ready times and pickups across stores, live." icon={<Truck size={18} />}
        actions={<div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" icon={sound ? <Volume2 size={13} /> : <VolumeX size={13} />} onClick={() => void toggleSound()}>{sound ? 'Sound on' : 'Sound off'}</Button>
          {data?.canManage && s && <Button size="sm" variant="outline" icon={<Settings2 size={13} />} onClick={() => { setDraft(s); setSettingsOpen(true); }}>Alert times</Button>}
          <Button size="sm" variant="outline" icon={<RefreshCw size={13} />} onClick={load}>Refresh</Button>
        </div>} />
      <div className="px-4 sm:px-7 py-5 flex flex-col gap-4">
        <div className="flex flex-wrap items-end gap-3">
          <Select label="Show" value={view} onChange={e => setView(e.target.value)}>
            <option value="open">All open orders</option>
            <option value="late_ack">Not accepted in time</option>
            <option value="late_ready">Past their ready time</option>
            <option value="waiting_pickup">Waiting for pickup</option>
            <option value="problem">Can't fulfil</option>
          </Select>
          {managers.length > 0 && (
            <Select label="Account manager" value={manager} onChange={e => setManager(e.target.value)}>
              <option value="">Everyone</option>
              {managers.map(m => <option key={m.adminId} value={m.adminId}>{m.name ?? m.adminId}</option>)}
            </Select>
          )}
          {s && <p className="m-0 text-[12px] text-slate pb-2">Reminder after {s.ackReminderMin} min · team alerted after {s.ackEscalateMin} min · late ready +{s.readyLateMin} min</p>}
        </div>

        {error && <p className="m-0 rounded-lg bg-error-bg text-error px-3 py-2 text-[13px]">{error}</p>}
        {!data && !error && <SkeletonBox className="h-64 w-full" />}

        {data && (
          <div className="grid gap-4 grid-cols-1 md:grid-cols-2 xl:grid-cols-4">
            {COLUMNS.map(col => (
              <section key={col.id} className="rounded-xl border border-bone bg-cream/50 flex flex-col min-h-[180px]">
                <header className="px-3.5 py-2.5 border-b border-bone">
                  <p className="m-0 text-[13.5px] font-bold text-carbon">{col.title} <span className="text-slate font-normal">({byColumn[col.id].length})</span></p>
                  <p className="m-0 text-[11.5px] text-slate">{col.hint}</p>
                </header>
                <ul className="m-0 p-2.5 list-none flex flex-col gap-2.5">
                  {byColumn[col.id].length === 0 && <li className="text-[12.5px] text-slate px-1 py-3 text-center">Nothing here</li>}
                  {byColumn[col.id].map(j => {
                    const waited = minutesSince(j.createdAt, now);
                    const cd = readyCountdown(j.readyBy, now);
                    const lateAck = j.status === 'new' && s && waited >= s.ackReminderMin;
                    return (
                      <li key={j.id} className={clsx('rounded-lg bg-white border p-3 flex flex-col gap-1.5', j.escalatedAt && j.status === 'new' ? 'border-error' : lateAck ? 'border-warning-border' : 'border-bone')}>
                        <div className="flex items-start justify-between gap-2">
                          <Link to={`/admin/orders?q=${encodeURIComponent(j.orderNumber ?? '')}`} className="text-[13.5px] font-semibold text-carbon no-underline hover:underline">#{j.orderNumber}</Link>
                          {j.fulfillmentMode === 'platform' ? <span className="text-[11px] font-semibold text-brand-orange inline-flex items-center gap-1"><Truck size={11} />Edudeen pickup</span> : <span className="text-[11px] text-slate">Seller ships</span>}
                        </div>
                        <p className="m-0 text-[12.5px] text-graphite">{j.storeName ?? 'Store'}{j.managed ? ' · Managed' : ''} · {j.itemCount} item{j.itemCount === 1 ? '' : 's'}{j.buyerCity ? ` · to ${j.buyerCity}` : ''}</p>
                        {j.status === 'new' && (
                          <p className={clsx('m-0 text-[12px] inline-flex items-center gap-1', j.escalatedAt ? 'text-error font-semibold' : lateAck ? 'text-warning-text font-semibold' : 'text-slate')}>
                            {j.escalatedAt ? <AlertTriangle size={12} /> : <BellRing size={12} />} Waiting {waited} min{j.escalatedAt ? ' · team alerted' : j.remindedAt ? ' · reminded' : ''}
                          </p>
                        )}
                        {cd && (j.status === 'preparing' || j.status === 'acknowledged') && <p className={clsx('m-0 text-[12px] inline-flex items-center gap-1', cd.late ? 'text-error font-semibold' : 'text-slate')}><Clock size={12} />{cd.text}</p>}
                        {j.status === 'ready' && j.readyAt && <p className="m-0 text-[12px] text-slate inline-flex items-center gap-1"><Clock size={12} />ready {minutesSince(j.readyAt, now)} min ago</p>}
                        {j.status === 'cannot_fulfil' && <p className="m-0 text-[12px] text-error">{CANNOT_FULFIL_CHOICES.find(c => c.value === j.cannotFulfilReason)?.label}{j.cannotFulfilNote ? `: ${j.cannotFulfilNote}` : ''}</p>}
                        <div className="flex flex-wrap gap-1.5 mt-1">
                          {j.phone && <a href={`tel:${j.phone}`} className="inline-flex items-center gap-1 rounded-md border border-bone px-2 py-1 text-[12px] text-carbon no-underline hover:bg-cream"><Phone size={12} />Call seller</a>}
                          {data.canManage && j.status === 'new' && <Button size="xs" variant="outline" onClick={() => openAct(j, 'accept')}>Accept for seller</Button>}
                          {data.canManage && (j.status === 'preparing' || j.status === 'acknowledged') && <Button size="xs" variant="outline" onClick={() => void markReady(j)}>Mark ready</Button>}
                          {data.canManage && j.status !== 'cannot_fulfil' && j.status !== 'ready' && <Button size="xs" variant="ghost" onClick={() => openAct(j, 'problem')}>Can't fulfil</Button>}
                        </div>
                        <p className="m-0 text-[11px] text-slate">{STATUS_LABEL[j.status]}</p>
                      </li>
                    );
                  })}
                </ul>
              </section>
            ))}
          </div>
        )}
      </div>

      {acting && (
        <Modal title={acting.kind === 'accept' ? `Accept #${acting.job.orderNumber ?? ''} for the seller` : `Can't fulfil #${acting.job.orderNumber ?? ''}`} onClose={() => setActing(null)} mobileSheet
          footer={<><Button variant="ghost" onClick={() => setActing(null)}>Cancel</Button><Button variant={acting.kind === 'accept' ? 'primary' : 'danger'} onClick={() => void submitAct()} loading={busy}>{acting.kind === 'accept' ? 'Accept' : 'Record'}</Button></>}>
          {acting.kind === 'accept' ? (
            <div className="flex flex-col gap-3">
              <p className="m-0 text-[13px] text-graphite">Use this after speaking to the seller. It is recorded under your name.</p>
              <ReadyTimePicker value={preset} custom={custom} onChange={setPreset} onCustom={setCustom} />
            </div>
          ) : (
            <div className="flex flex-col gap-3">
              <Select label="Reason" value={reason} onChange={e => setReason(e.target.value as CannotFulfilReason)}>
                {CANNOT_FULFIL_CHOICES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
              </Select>
              <textarea value={note} onChange={e => setNote(e.target.value)} rows={2} maxLength={500} placeholder="Note" className="w-full rounded-lg border border-bone px-3 py-2 text-[14px]" />
            </div>
          )}
        </Modal>
      )}

      {settingsOpen && draft && (
        <Modal title="Alert times" onClose={() => setSettingsOpen(false)} mobileSheet
          footer={<><Button variant="ghost" onClick={() => setSettingsOpen(false)}>Cancel</Button><Button onClick={() => void saveSettings()} loading={busy}>Save</Button></>}>
          <div className="flex flex-col gap-3 text-[13px]">
            {([
              ['ackReminderMin', 'Remind the seller again after (minutes without Accept)'],
              ['ackEscalateMin', 'Alert the account manager and dispatch team after (minutes without Accept)'],
              ['readyLateMin', 'Alert the team when an order is this many minutes past its ready time'],
            ] as const).map(([k, label]) => (
              <label key={k} className="flex flex-col gap-1">
                <span className="text-charcoal">{label}</span>
                <input type="number" min={0} max={240} value={draft[k]} onChange={e => setDraft({ ...draft, [k]: Number(e.target.value) })} className="w-32 rounded-lg border border-bone px-3 py-2" />
              </label>
            ))}
          </div>
        </Modal>
      )}
    </>
  );
}

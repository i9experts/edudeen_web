import { useCallback, useEffect, useState } from 'react';
import { Bike, Clock, KeyRound, PackageCheck, Phone, Truck } from 'lucide-react';
import { Button } from '@/components/comman/ui/Button';
import { Modal } from '@/components/comman/ui/Modal';
import { useToast } from '@/contexts/ToastContext';
import { subscribeLive } from '@/api/realtime';
import {
  STATUS_LABEL, apiSellerDispatchJobs, apiSellerMarkReady, apiSellerReadyTime, type DispatchJob, type ReadyPreset,
} from '@/api/services/dispatch';
import { RIDER_PROGRESS, RIDER_STATUS_LABEL, readyCountdown, riderProgressIndex, telLink } from './dispatchUtils';
import { ReadyTimePicker } from './IncomingOrderAlert';

const errMsg = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);
const MAX_CHANGES = 3;

/** Seller Orders page: accepted orders being prepared, with their ready-time countdown and "Order ready". */
export function SellerDispatchPanel({ storeId }: { storeId: string }) {
  const toast = useToast();
  const [jobs, setJobs] = useState<DispatchJob[]>([]);
  const [now, setNow] = useState(() => Date.now());
  const [busy, setBusy] = useState<string | null>(null);
  const [editing, setEditing] = useState<DispatchJob | null>(null);
  const [preset, setPreset] = useState<ReadyPreset | null>(null);
  const [custom, setCustom] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');

  const load = useCallback(() => { apiSellerDispatchJobs(storeId).then(r => setJobs(r.data ?? [])).catch(() => {}); }, [storeId]);
  useEffect(() => {
    load();
    const off = subscribeLive(['dispatch'], load);
    const t = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => { off(); window.clearInterval(t); };
  }, [load]);

  const open = jobs.filter(j => ['acknowledged', 'preparing', 'ready', 'cannot_fulfil'].includes(j.status));
  if (!open.length) return null;

  const markReady = async (j: DispatchJob) => {
    setBusy(j.id);
    try { await apiSellerMarkReady(storeId, j.id); toast.success(`Order #${j.orderNumber ?? ''} marked ready${j.fulfillmentMode === 'platform' ? '. A rider will be arranged.' : '.'}`); load(); }
    catch (e) { toast.error(errMsg(e, 'Could not mark it ready.')); } finally { setBusy(null); }
  };

  const saveTime = async () => {
    if (!editing || !preset) { setError('Choose the new ready time.'); return; }
    if (preset === 'custom' && !custom) { setError('Pick the ready time.'); return; }
    setBusy(editing.id); setError('');
    try {
      await apiSellerReadyTime(storeId, editing.id, { preset, readyBy: preset === 'custom' ? new Date(custom).toISOString() : null, reason: reason.trim() || undefined });
      toast.success('Ready time updated.');
      setEditing(null); load();
    } catch (e) { setError(errMsg(e, 'Could not change the ready time.')); } finally { setBusy(null); }
  };

  return (
    <section className="mb-4 rounded-xl border border-bone bg-white" aria-label="Orders to prepare">
      <header className="px-4 py-3 border-b border-bone flex items-center gap-2">
        <PackageCheck size={16} className="text-brand-orange" />
        <h2 className="m-0 text-[15px] font-bold text-carbon">Orders to prepare</h2>
        <span className="text-[12px] text-slate">({open.length})</span>
      </header>
      <ul className="m-0 p-0 list-none">
        {open.map(j => {
          const cd = readyCountdown(j.readyBy, now);
          return (
            <li key={j.id} className="px-4 py-3 border-b border-bone last:border-0 flex flex-wrap items-center gap-x-4 gap-y-2">
              <div className="min-w-0 flex-1">
                <p className="m-0 text-[14px] font-semibold text-carbon">#{j.orderNumber} · {j.itemCount} item{j.itemCount === 1 ? '' : 's'}</p>
                <p className="m-0 mt-0.5 text-[12.5px] text-slate flex flex-wrap items-center gap-x-2">
                  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${j.status === 'ready' ? 'bg-success-bg text-success-text' : j.status === 'cannot_fulfil' ? 'bg-error-bg text-error' : 'bg-info-bg text-info-text'}`}>{STATUS_LABEL[j.status]}</span>
                  {cd && j.status !== 'ready' && <span className={`inline-flex items-center gap-1 ${cd.late ? 'text-error font-semibold' : ''}`}><Clock size={12} />{cd.text}</span>}
                  {j.fulfillmentMode === 'platform' && <span className="inline-flex items-center gap-1"><Truck size={12} />Edudeen pickup</span>}
                </p>
              </div>
              {j.pickupMethod === 'rider' && j.riderName && <RiderPickupCard job={j} />}
              {j.pickupMethod === 'courier' && j.courier && (
                <p className="basis-full m-0 text-[12.5px] text-graphite inline-flex items-center gap-1"><Truck size={13} />Collected by {j.courier.courier.toUpperCase()}{j.courier.trackingNumber ? ` · ${j.courier.trackingNumber}` : ''}</p>
              )}
              {j.status !== 'cannot_fulfil' && (
                <div className="flex gap-2">
                  {j.status !== 'ready' && (
                    <Button size="sm" variant="outline" disabled={!!busy || j.readyByChanges >= MAX_CHANGES} title={j.readyByChanges >= MAX_CHANGES ? 'Changed 3 times already: contact the Edudeen team' : undefined}
                      onClick={() => { setEditing(j); setPreset(null); setCustom(''); setReason(''); setError(''); }}>Change time</Button>
                  )}
                  {j.status !== 'ready' && <Button size="sm" loading={busy === j.id} disabled={!!busy} onClick={() => void markReady(j)} icon={<PackageCheck size={14} />}>Order ready</Button>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {editing && (
        <Modal title={`Change ready time · #${editing.orderNumber ?? ''}`} onClose={() => setEditing(null)} mobileSheet
          footer={<><Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button><Button onClick={() => void saveTime()} loading={busy === editing.id}>Save</Button></>}>
          <div className="flex flex-col gap-3">
            <ReadyTimePicker value={preset} custom={custom} onChange={setPreset} onCustom={setCustom} />
            <input value={reason} onChange={e => setReason(e.target.value)} maxLength={300} placeholder="Reason (optional), e.g. waiting for stock"
              className="w-full rounded-lg border border-bone px-3 py-2 text-[14px]" />
            <p className="m-0 text-[12px] text-slate">You can change it {Math.max(0, MAX_CHANGES - editing.readyByChanges)} more time{MAX_CHANGES - editing.readyByChanges === 1 ? '' : 's'}.</p>
            {error && <p className="m-0 text-[13px] text-error" role="alert">{error}</p>}
          </div>
        </Modal>
      )}
    </section>
  );
}

/** Who is coming to collect the parcel, how far they are, and the code the seller reads out at pickup. */
function RiderPickupCard({ job }: { job: DispatchJob }) {
  const step = riderProgressIndex(job.riderStatus);
  const tel = telLink(job.riderPhone);
  return (
    <div className="basis-full rounded-lg border border-bone bg-cream/60 px-3 py-2.5 flex flex-wrap items-center gap-x-4 gap-y-2">
      <div className="min-w-0 flex-1">
        <p className="m-0 text-[13.5px] font-semibold text-carbon inline-flex items-center gap-1.5"><Bike size={14} />{job.riderName}{job.riderVehicle && <span className="font-normal text-slate">· {job.riderVehicle}</span>}</p>
        <p className="m-0 mt-0.5 text-[12.5px] text-graphite">{RIDER_STATUS_LABEL[job.riderStatus ?? ''] ?? 'Assigned'}</p>
        <ol className="m-0 mt-1.5 p-0 list-none flex gap-1" aria-label="Rider progress">
          {RIDER_PROGRESS.slice(0, 5).map((s, i) => (
            <li key={s} title={RIDER_STATUS_LABEL[s]} className={`h-1.5 w-8 rounded-full ${i <= step ? 'bg-brand-orange' : 'bg-bone'}`} />
          ))}
        </ol>
      </div>
      {job.pickupCode && (
        <div className="text-center">
          <p className="m-0 text-[11px] text-slate inline-flex items-center gap-1"><KeyRound size={11} />Pickup code</p>
          <p className="m-0 text-[22px] font-bold tracking-[0.2em] text-carbon tabular-nums">{job.pickupCode}</p>
          <p className="m-0 text-[10.5px] text-slate">Tell the rider when you hand over the parcel</p>
        </div>
      )}
      {tel && <a href={tel} className="inline-flex items-center gap-1 rounded-md border border-bone bg-white px-2.5 py-1.5 text-[12.5px] font-semibold text-carbon no-underline"><Phone size={13} />Call rider</a>}
    </div>
  );
}

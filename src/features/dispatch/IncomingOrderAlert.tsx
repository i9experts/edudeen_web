import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { BellRing,PackageCheck, Truck, Volume2, X } from 'lucide-react';
import { Modal } from '@/components/comman/ui/Modal';
import { Button } from '@/components/comman/ui/Button';
import { useToast } from '@/contexts/ToastContext';
import { useStoreWorkspace } from '@/components/layouts/StoreWorkspaceContext';
import { subscribeLive } from '@/api/realtime';
import { cloudinaryUrl } from '@/utils/cloudinaryImage';
import { formatMoney } from '@/utils/currency';
import {
  CANNOT_FULFIL_CHOICES, READY_CHOICES, apiSellerAcknowledge, apiSellerCannotFulfil, apiSellerDispatchJobs,
  type CannotFulfilReason, type DispatchJob, type ReadyPreset,
} from '@/api/services/dispatch';
import { alarmQueue, localInputValue, minutesSince, waitingTitle } from './dispatchUtils';
import { alertsEnabled, audioReady, setAlertsEnabled, startAlarm, stopAlarm, unlockAlarm } from './alarm';
import { enablePush, pushConfigured, pushPermission } from './push';

const POLL_MS = 30_000;
const errMsg = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

/** Ready-time chips + "pick a time". Shared by the alarm and the orders page. */
export function ReadyTimePicker({ value, custom, onChange, onCustom }: { value: ReadyPreset | null; custom: string; onChange: (v: ReadyPreset) => void; onCustom: (v: string) => void }) {
  const [minValue] = useState(() => localInputValue(new Date(Date.now() + 5 * 60_000)));
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {READY_CHOICES.map(c => (
          <button key={c.value} type="button" onClick={() => onChange(c.value)}
            className={`rounded-full border px-3 py-1.5 text-[13px] cursor-pointer transition ${value === c.value ? 'border-brand-orange bg-brand-pale-orange text-brand-orange font-semibold' : 'border-bone bg-white text-charcoal hover:border-border-hover'}`}>
            {c.label}
          </button>
        ))}
      </div>
      {value === 'custom' && (
        <input type="datetime-local" value={custom} onChange={e => onCustom(e.target.value)} min={minValue}
          className="mt-2 w-full rounded-lg border border-bone px-3 py-2 text-[14px]" aria-label="Ready time" />
      )}
    </div>
  );
}

/**
 * Seller dashboard: rings (sound, vibration, blinking tab) for every new order until someone taps Accept or
 * Can't fulfil. New orders arrive by realtime signal, a push message from the service worker, or a 30-second poll.
 */
export function IncomingOrderAlert() {
  const { storeId } = useStoreWorkspace();
  const toast = useToast();
  const [jobs, setJobs] = useState<DispatchJob[]>([]);
  const [enabled, setEnabled] = useState(alertsEnabled());
  const [soundOn, setSoundOn] = useState(audioReady());
  const [hideBar, setHideBar] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const loading = useRef(false);

  const load = useCallback(() => {
    if (!storeId || loading.current) return;
    loading.current = true;
    apiSellerDispatchJobs(storeId).then(r => setJobs(r.data ?? [])).catch(() => { /* next poll retries */ }).finally(() => { loading.current = false; });
  }, [storeId]);

  useEffect(() => {
    load();
    const poll = window.setInterval(load, POLL_MS);
    const tick = window.setInterval(() => setNow(Date.now()), 15_000);
    const off = subscribeLive(['dispatch'], load);
    const onSw = (e: MessageEvent) => { if ((e.data as { type?: string } | null)?.type === 'dispatch-push') load(); };
    navigator.serviceWorker?.addEventListener('message', onSw);
    return () => { window.clearInterval(poll); window.clearInterval(tick); off(); navigator.serviceWorker?.removeEventListener('message', onSw); };
  }, [load]);

  // "Later" hides the pop-up for this order so the seller can use other pages; a small chip brings it back.
  const [snoozed, setSnoozed] = useState<Set<string>>(() => new Set());
  const fullQueue = useMemo(() => alarmQueue(jobs), [jobs]);
  const queue = useMemo(() => fullQueue.filter(j => !snoozed.has(j.id)), [fullQueue, snoozed]);
  const snoozedCount = fullQueue.length - queue.length;
  const current = queue[0] ?? null;

  // Ring while anything waits; stop the moment the queue is empty.
  useEffect(() => {
    if (queue.length) startAlarm(waitingTitle(queue.length));
    else stopAlarm();
  }, [queue.length, soundOn]);
  useEffect(() => () => stopAlarm(), []);

  const turnOn = async () => {
    const ok = await unlockAlarm();
    setSoundOn(ok);
    setAlertsEnabled(true);
    setEnabled(true);
    if (pushConfigured() && pushPermission() !== 'granted') {
      const r = await enablePush();
      if (r === 'enabled') toast.success('Order alerts are on. This phone will also get a notification for new orders.');
      else if (r === 'denied') toast.error('Notifications are blocked in your browser settings. The alarm still rings while Edudeen is open.');
      else toast.success('Order alarm is on. Keep Edudeen open to hear new orders.');
    } else if (pushConfigured() && pushPermission() === 'granted') {
      void enablePush();
      toast.success('Order alerts are on.');
    } else {
      toast.success('Order alarm is on. Keep Edudeen open to hear new orders.');
    }
  };

  // Sit above any sticky Save / bulk-action bar (they mark themselves `data-chat-avoid`) so this card never covers a button.
  const [avoid, setAvoid] = useState(0);
  useEffect(() => {
    const measure = () => {
      let need = 0;
      document.querySelectorAll<HTMLElement>('[data-chat-avoid]').forEach(el => {
        const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
        if (r.height < 8 || cs.display === 'none' || cs.visibility === 'hidden') return;
        if (r.top >= window.innerHeight || r.bottom < window.innerHeight - 320) return;
        need = Math.max(need, window.innerHeight - r.top + 12);
      });
      setAvoid(prev => (Math.abs(prev - need) < 2 ? prev : Math.round(need)));
    };
    const id = window.setInterval(measure, 500);
    window.addEventListener('resize', measure);
    window.addEventListener('scroll', measure, { passive: true, capture: true });
    measure();
    return () => { window.clearInterval(id); window.removeEventListener('resize', measure); window.removeEventListener('scroll', measure, true); };
  }, []);

  // Product forms have Next / Save buttons low on the page: never cover them with this prompt.
  const onProductForm = /\/products\/(add|edit|bulk|import)/.test(useLocation().pathname);
  const bar = !hideBar && !onProductForm && (!enabled || !soundOn) && (
    <div style={avoid ? { bottom: avoid } : undefined} className="fixed z-[60] bottom-20 lg:bottom-5 right-4 left-4 sm:left-auto sm:w-[380px] rounded-xl border border-bone bg-white shadow-[0_12px_40px_-12px_rgba(21,45,67,0.35)] p-2.5 sm:p-3.5 flex items-start gap-2.5 sm:gap-3" role="region" aria-label="Order alerts">
      <span className="hidden sm:flex size-9 shrink-0 rounded-full bg-brand-pale-orange text-brand-orange items-center justify-center"><BellRing size={17} /></span>
      <div className="flex-1 min-w-0">
        <p className="m-0 text-[13.5px] font-semibold text-carbon">{enabled ? 'Tap to turn the order alarm back on' : 'Turn on order alerts'}</p>
        <p className="hidden sm:block m-0 mt-0.5 text-[12px] text-slate leading-snug">{enabled ? 'Your browser needs one tap after the page loads before it can ring.' : 'A loud alarm rings for each new order until you accept it.'}</p>
        <Button size="sm" className="mt-2" icon={<Volume2 size={14} />} onClick={() => void turnOn()}>{enabled ? 'Turn alarm on' : 'Turn on alerts'}</Button>
      </div>
      <button type="button" onClick={() => setHideBar(true)} aria-label="Hide" className="text-slate hover:text-carbon p-0.5 bg-transparent border-none cursor-pointer"><X size={15} /></button>
    </div>
  );

  return (
    <>
      {bar}
      {snoozedCount > 0 && !current && (
        <button type="button" onClick={() => setSnoozed(new Set())} style={avoid ? { bottom: avoid } : undefined}
          className="fixed z-[60] bottom-20 lg:bottom-5 left-4 lg:left-[272px] flex items-center gap-2 rounded-full bg-error text-white px-4 py-2.5 min-h-11 text-[13px] font-semibold shadow-lg border-none cursor-pointer">
          <BellRing size={15} /> {snoozedCount} new order{snoozedCount > 1 ? 's' : ''} waiting - review
        </button>
      )}
      {current && storeId && (
        <IncomingOrderModal key={current.id} job={current} storeId={storeId} waitingMore={queue.length - 1} now={now} soundOn={soundOn} onTurnOn={() => void turnOn()} onDone={load}
          onLater={() => setSnoozed(prev => new Set(prev).add(current.id))} />
      )}
    </>
  );
}

/** One order's alert: Accept with a ready time, or Can't fulfil. Keyed by job, so each order starts with an empty form. */
function IncomingOrderModal({ job: current, storeId, waitingMore, now, soundOn, onTurnOn, onDone, onLater }: {
  job: DispatchJob; storeId: string; waitingMore: number; now: number; soundOn: boolean; onTurnOn: () => void; onDone: () => void; onLater: () => void;
}) {
  const toast = useToast();
  const [preset, setPreset] = useState<ReadyPreset | null>(null);
  const [custom, setCustom] = useState('');
  const [mode, setMode] = useState<'accept' | 'problem'>('accept');
  const [reason, setReason] = useState<CannotFulfilReason>('out_of_stock');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const accept = async () => {
    if (current.fulfillmentMode === 'platform' && !preset) { setError('Choose when the order will be ready for pickup.'); return; }
    if (preset === 'custom' && !custom) { setError('Pick the ready time.'); return; }
    setBusy(true); setError('');
    try {
      await apiSellerAcknowledge(storeId, current.id, preset ? { preset, readyBy: preset === 'custom' ? new Date(custom).toISOString() : null } : {});
      toast.success(`Order #${current.orderNumber ?? ''} accepted.`);
      onDone();
    } catch (e) { setError(errMsg(e, 'Could not accept the order.')); } finally { setBusy(false); }
  };

  const refuse = async () => {
    if (reason === 'other' && !note.trim()) { setError('Tell us what the problem is.'); return; }
    setBusy(true); setError('');
    try {
      await apiSellerCannotFulfil(storeId, current.id, { reason, note: note.trim() || undefined });
      toast.success('Thanks, the Edudeen team has been told and will contact you.');
      onDone();
    } catch (e) { setError(errMsg(e, 'Could not send that.')); } finally { setBusy(false); }
  };

  const pickup = current.fulfillmentMode === 'platform';
  return (
      <Modal title={`New order #${current.orderNumber ?? ''}`} onClose={onLater} mobileSheet
        footer={mode === 'accept' ? <>
          <Button variant="ghost" onClick={onLater} disabled={busy}>Later</Button>
          <Button variant="ghost" onClick={() => setMode('problem')} disabled={busy}>Can't fulfil</Button>
          <Button variant="primary" onClick={() => void accept()} loading={busy} icon={<PackageCheck size={15} />}>Accept order</Button>
        </> : <>
          <Button variant="ghost" onClick={() => setMode('accept')} disabled={busy}>Back</Button>
          <Button variant="danger" onClick={() => void refuse()} loading={busy}>Send to Edudeen</Button>
        </>}>
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2 rounded-lg bg-error-bg text-error px-3 py-2 text-[13px] font-semibold animate-pulse">
            <BellRing size={15} /> Waiting {minutesSince(current.createdAt, now)} min{waitingMore > 0 ? ` · ${waitingMore} more after this` : ''}
          </div>
          {!soundOn && <button type="button" onClick={onTurnOn} className="text-left text-[12.5px] text-brand-royal underline bg-transparent border-none p-0 cursor-pointer">Tap here so the alarm can ring</button>}
          <ul className="m-0 p-0 list-none flex flex-col gap-2">
            {current.items.map((it, i) => (
              <li key={i} className="flex items-center gap-3">
                <span className="size-12 shrink-0 rounded-lg bg-cream overflow-hidden flex items-center justify-center">
                  {it.image ? <img src={cloudinaryUrl(it.image, 120)} alt="" className="w-full h-full object-contain" /> : <PackageCheck size={18} className="text-slate" />}
                </span>
                <span className="flex-1 min-w-0 text-[14px] text-carbon line-clamp-2">{it.name}</span>
                <span className="text-[14px] font-bold text-carbon tabular-nums">× {it.quantity}</span>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-graphite">
            {current.pickupPoint
              ? <span>Pickup point <strong className="text-carbon">{current.pickupPoint.courier ? `${current.pickupPoint.courier.toUpperCase()} · ` : ''}{current.pickupPoint.name}{current.pickupPoint.city ? `, ${current.pickupPoint.city}` : ''}</strong></span>
              : current.buyerCity && <span>Deliver to <strong className="text-carbon">{current.buyerCity}</strong></span>}
            <span>Value <strong className="text-carbon">{formatMoney(current.amount, current.currency)}</strong></span>
            {current.paymentType === 'cash_on_delivery' && <span>Cash on delivery</span>}
          </div>
          {pickup && (
            <p className="m-0 flex items-center gap-2 rounded-lg bg-brand-pale-orange text-brand-orange px-3 py-2 text-[13px]">
              <Truck size={15} /> An Edudeen rider will pick this order up from you.
            </p>
          )}
          {mode === 'accept' ? (
            <div>
              <p className="m-0 mb-2 text-[13px] font-semibold text-carbon">{pickup ? 'When will it be ready for pickup?' : 'When will it be packed? (optional)'}</p>
              <ReadyTimePicker value={preset} custom={custom} onChange={setPreset} onCustom={setCustom} />
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              <p className="m-0 text-[13px] font-semibold text-carbon">What's the problem?</p>
              <div className="flex flex-wrap gap-2">
                {CANNOT_FULFIL_CHOICES.map(c => (
                  <button key={c.value} type="button" onClick={() => setReason(c.value)}
                    className={`rounded-full border px-3 py-1.5 text-[13px] cursor-pointer ${reason === c.value ? 'border-error bg-error-bg text-error font-semibold' : 'border-bone bg-white text-charcoal'}`}>{c.label}</button>
                ))}
              </div>
              <textarea value={note} onChange={e => setNote(e.target.value)} maxLength={500} rows={2} placeholder={reason === 'other' ? 'Tell us what happened' : 'Anything the team should know (optional)'}
                className="w-full rounded-lg border border-bone px-3 py-2 text-[14px]" />
            </div>
          )}
          {error && <p className="m-0 text-[13px] text-error" role="alert">{error}</p>}
        </div>
      </Modal>
  );
}

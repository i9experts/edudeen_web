import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { clsx } from 'clsx';
import {
  ArrowLeft, BellRing, Camera, CheckCircle2, ChevronRight, KeyRound, LogOut, MapPin, Package, Phone, RefreshCw, Store, User, Wallet, X,
} from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useToast } from '@/contexts/ToastContext';
import { useLogout } from '@/hooks/auth/useLogout';
import { TokenStorage, type AppRole } from '@/api/services/auth';
import { apiUploadPublicFile } from '@/api/upload';
import {
  apiRiderJobs, apiRiderMe, apiRiderSetAvailability, apiRiderStep, apiRiderWallet,
  type Availability, type RiderActionName, type RiderJob, type StepBody, type Wallet as WalletData,
} from '@/api/services/dispatch';
import {
  RIDER_PROGRESS, RIDER_STATUS_LABEL, mapsLink, riderAlarmQueue, riderNextActions, riderProgressIndex, telLink,
} from '@/features/dispatch/dispatchUtils';
import { alertsEnabled, audioReady, setAlertsEnabled, startAlarm, stopAlarm, unlockAlarm } from '@/features/dispatch/alarm';
import { enablePush, pushConfigured } from '@/features/dispatch/push';

const errMsg = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);
const money = (v: number | null | undefined, cur?: string | null) => `${cur || 'Rs'} ${Number(v ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const fmtTime = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '');

type Me = Awaited<ReturnType<typeof apiRiderMe>>['data'];
type Tab = 'jobs' | 'done' | 'wallet';
type Dialog = { action: RiderActionName; job: RiderJob } | null;

/** Best-effort location snapshot for a step (5 s, never blocks the step). */
function snapshot(): Promise<{ lat?: number; lng?: number }> {
  return new Promise(resolve => {
    if (!('geolocation' in navigator)) return resolve({});
    const done = (v: { lat?: number; lng?: number }) => resolve(v);
    const timer = window.setTimeout(() => done({}), 5000);
    navigator.geolocation.getCurrentPosition(
      p => { window.clearTimeout(timer); done({ lat: p.coords.latitude, lng: p.coords.longitude }); },
      () => { window.clearTimeout(timer); done({}); },
      { enableHighAccuracy: true, timeout: 5000, maximumAge: 60_000 },
    );
  });
}

/** The Rider app: a phone-first page for Edudeen riders (installable with the site's PWA). */
export function RiderApp() {
  usePageTitle('Rider');
  const user = TokenStorage.getUser<{ role?: AppRole }>();
  if (!TokenStorage.isLoggedIn() || user?.role !== 'admin') return <Navigate to="/admin/login?redirect=%2Frider" replace />;
  return <RiderHome />;
}

function RiderHome() {
  const toast = useToast();
  const logoutTo = useLogout();
  const logout = () => logoutTo('/admin/login');
  const [me, setMe] = useState<Me | null>(null);
  const [meError, setMeError] = useState('');
  const [tab, setTab] = useState<Tab>('jobs');
  const [jobs, setJobs] = useState<RiderJob[] | null>(null);
  const [done, setDone] = useState<RiderJob[] | null>(null);
  const [wallet, setWallet] = useState<WalletData | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [alerts, setAlerts] = useState(() => alertsEnabled());
  const [busy, setBusy] = useState(false);
  const loading = useRef(false);

  const loadMe = useCallback(() => { apiRiderMe().then(r => { setMe(r.data); setMeError(''); }).catch(e => setMeError(errMsg(e, 'Could not load your rider profile.'))); }, []);
  const loadJobs = useCallback(() => {
    if (loading.current) return;
    loading.current = true;
    apiRiderJobs('open').then(r => setJobs(r.data)).catch(() => { /* keep the last list; retried by the poll */ }).finally(() => { loading.current = false; });
  }, []);
  useEffect(() => {
    loadMe(); loadJobs();
    const poll = window.setInterval(loadJobs, 20_000);
    const onVisible = () => { if (document.visibilityState === 'visible') loadJobs(); };
    document.addEventListener('visibilitychange', onVisible);
    return () => { window.clearInterval(poll); document.removeEventListener('visibilitychange', onVisible); };
  }, [loadMe, loadJobs]);
  useEffect(() => {
    if (tab === 'done') apiRiderJobs('done').then(r => setDone(r.data)).catch(() => setDone([]));
    if (tab === 'wallet') apiRiderWallet().then(r => setWallet(r.data)).catch(() => setWallet(null));
  }, [tab]);

  // New jobs ring until the rider opens and accepts them (the same alarm sellers get for new orders).
  const ringing = useMemo(() => riderAlarmQueue(jobs ?? []), [jobs]);
  useEffect(() => {
    if (alerts && ringing.length && audioReady()) startAlarm(`(${ringing.length}) New job${ringing.length === 1 ? '' : 's'}!`); else stopAlarm();
    return () => stopAlarm();
  }, [alerts, ringing.length]);

  const turnOnAlerts = async () => {
    const ok = await unlockAlarm();
    setAlertsEnabled(true); setAlerts(true);
    if (pushConfigured()) {
      const r = await enablePush();
      if (r === 'denied') toast.error('Notifications are blocked. Allow them in the browser settings to get jobs while the app is closed.');
    }
    if (!ok) toast.error('Sound could not start on this phone. Keep the app open and the volume up.');
  };

  const setAvailability = async (a: Availability) => {
    try { await apiRiderSetAvailability(a); loadMe(); } catch (e) { toast.error(errMsg(e, 'Could not change your status.')); }
  };

  const run = async (job: RiderJob, action: RiderActionName, body: StepBody = {}) => {
    setBusy(true);
    try {
      const geo = await snapshot();
      const res = await apiRiderStep(job.id, action, { ...geo, ...body });
      if ('declined' in res.data) { toast.success('Declined. The team will give it to someone else.'); setOpenId(null); }
      else toast.success(RIDER_STATUS_LABEL[res.data.riderStatus] ?? 'Saved');
      setDialog(null);
      loadJobs(); loadMe();
    } catch (e) { toast.error(errMsg(e, 'That step did not save. Try again.')); } finally { setBusy(false); }
  };

  const onAction = (job: RiderJob, action: RiderActionName) => {
    if (['pickup', 'deliver', 'fail', 'decline', 'return'].includes(action)) setDialog({ action, job });
    else void run(job, action);
  };

  const open = (jobs ?? []).find(j => j.id === openId) ?? null;

  if (meError) {
    return (
      <Shell>
        <div className="p-6 text-center">
          <p className="text-[15px] font-semibold text-carbon">{meError}</p>
          <p className="text-[13px] text-slate">If you are a rider, ask the Edudeen team to check your rider profile.</p>
          <button type="button" onClick={() => void logout()} className="mt-3 rounded-lg border border-bone bg-white px-4 py-2 text-[14px]">Sign out</button>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <header className="sticky top-0 z-10 bg-white border-b border-bone px-4 pt-3 pb-2">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="m-0 text-[12px] text-slate">Edudeen rider</p>
            <p className="m-0 text-[17px] font-bold text-carbon truncate">{me?.name ?? '…'}</p>
          </div>
          <div className="flex items-center gap-1">
            <button type="button" aria-label="Refresh" onClick={() => { loadJobs(); loadMe(); }} className="size-10 rounded-full border border-bone bg-white inline-flex items-center justify-center"><RefreshCw size={17} /></button>
            <button type="button" aria-label="Sign out" onClick={() => void logout()} className="size-10 rounded-full border border-bone bg-white inline-flex items-center justify-center"><LogOut size={17} /></button>
          </div>
        </div>
        {me && (
          <div className="mt-2 grid grid-cols-3 gap-1 rounded-xl bg-cream p-1" role="radiogroup" aria-label="Your status">
            {(['available', 'busy', 'offline'] as const).map(a => (
              <button key={a} type="button" role="radio" aria-checked={me.availability === a} onClick={() => void setAvailability(a)}
                className={clsx('rounded-lg py-2 text-[13.5px] font-semibold capitalize', me.availability === a ? (a === 'available' ? 'bg-success text-white' : a === 'busy' ? 'bg-warning-text text-white' : 'bg-graphite text-white') : 'text-graphite')}>{a}</button>
            ))}
          </div>
        )}
        {!alerts && (
          <button type="button" onClick={() => void turnOnAlerts()} className="mt-2 w-full rounded-xl bg-brand-orange text-white py-3 text-[15px] font-bold inline-flex items-center justify-center gap-2"><BellRing size={18} />Turn on job alerts</button>
        )}
        {alerts && !audioReady() && ringing.length > 0 && (
          <button type="button" onClick={() => void unlockAlarm()} className="mt-2 w-full rounded-xl bg-error text-white py-3 text-[15px] font-bold">Tap to hear new job alerts</button>
        )}
      </header>

      <main className="flex-1 px-4 py-3 pb-24">
        {open && tab === 'jobs' ? (
          <JobDetail job={open} busy={busy} onBack={() => setOpenId(null)} onAction={onAction} />
        ) : tab === 'jobs' ? (
          <JobList jobs={jobs} onOpen={id => setOpenId(id)} />
        ) : tab === 'done' ? (
          <JobList jobs={done} onOpen={() => { /* finished jobs are read-only */ }} finished />
        ) : (
          <WalletView wallet={wallet} />
        )}
      </main>

      <nav className="fixed bottom-0 inset-x-0 bg-white border-t border-bone grid grid-cols-3 pb-[env(safe-area-inset-bottom)]" aria-label="Rider">
        {([['jobs', 'Jobs', Package], ['done', 'Done', CheckCircle2], ['wallet', 'Cash', Wallet]] as const).map(([id, label, Icon]) => (
          <button key={id} type="button" onClick={() => { setTab(id); setOpenId(null); }} aria-current={tab === id ? 'page' : undefined}
            className={clsx('py-2.5 flex flex-col items-center gap-0.5 text-[12px] font-semibold', tab === id ? 'text-brand-orange' : 'text-slate')}>
            <span className="relative"><Icon size={20} />{id === 'jobs' && ringing.length > 0 && <span className="absolute -top-1 -right-2 rounded-full bg-error text-white text-[10px] px-1">{ringing.length}</span>}</span>{label}
          </button>
        ))}
      </nav>

      {dialog && <StepDialog dialog={dialog} busy={busy} onClose={() => setDialog(null)} onSubmit={(body) => void run(dialog.job, dialog.action, body)} />}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return <div className="min-h-dvh bg-[#faf9f6] flex flex-col max-w-xl mx-auto">{children}</div>;
}

function JobList({ jobs, onOpen, finished = false }: { jobs: RiderJob[] | null; onOpen: (id: string) => void; finished?: boolean }) {
  if (!jobs) return <p className="text-slate text-[14px]">Loading…</p>;
  if (!jobs.length) return <p className="mt-10 text-center text-slate text-[15px]">{finished ? 'No finished jobs in the last 7 days.' : 'No jobs right now. Stay available and keep this app open.'}</p>;
  return (
    <ul className="m-0 p-0 list-none flex flex-col gap-2.5">
      {jobs.map(j => (
        <li key={j.id}>
          <button type="button" onClick={() => onOpen(j.id)} disabled={finished}
            className={clsx('w-full text-left rounded-2xl border bg-white p-4 flex items-center gap-3', j.riderStatus === 'assigned' ? 'border-brand-orange ring-2 ring-brand-orange/20' : 'border-bone')}>
            <span className="flex-1 min-w-0">
              <span className="block text-[16px] font-bold text-carbon">#{j.orderNumber} · {j.itemCount} item{j.itemCount === 1 ? '' : 's'}</span>
              <span className="block text-[13.5px] text-graphite truncate">{j.seller.storeName ?? 'Store'} → {j.buyer.city ?? j.buyer.address ?? 'Buyer'}</span>
              <span className={clsx('mt-1 inline-block rounded-full px-2 py-0.5 text-[12px] font-semibold', j.riderStatus === 'assigned' ? 'bg-brand-orange text-white' : j.riderStatus === 'failed_delivery' ? 'bg-error-bg text-error' : 'bg-cream text-graphite')}>
                {j.riderStatus === 'assigned' ? 'New job: tap to accept' : RIDER_STATUS_LABEL[j.riderStatus]}
              </span>
              {j.codDue > 0 && <span className="ml-2 text-[13px] font-semibold text-carbon">Collect {money(j.codDue, j.currency)}</span>}
            </span>
            {!finished && <ChevronRight size={20} className="text-slate" />}
          </button>
        </li>
      ))}
    </ul>
  );
}

function Contact({ icon, title, name, phone, address, extra }: { icon: React.ReactNode; title: string; name: string | null; phone: string | null; address: string | null; extra?: string | null }) {
  const tel = telLink(phone);
  const map = mapsLink({ address: [address, extra].filter(Boolean).join(', ') });
  return (
    <section className="rounded-2xl border border-bone bg-white p-4">
      <p className="m-0 text-[12px] font-bold uppercase tracking-wide text-slate inline-flex items-center gap-1.5">{icon}{title}</p>
      <p className="m-0 mt-1 text-[16px] font-semibold text-carbon">{name ?? '—'}</p>
      {address && <p className="m-0 text-[14px] text-graphite">{address}{extra ? `, ${extra}` : ''}</p>}
      <div className="mt-3 grid grid-cols-2 gap-2">
        {tel ? <a href={tel} className="rounded-xl bg-success text-white py-3 text-[15px] font-bold inline-flex items-center justify-center gap-2 no-underline"><Phone size={18} />Call</a> : <span className="rounded-xl bg-cream py-3 text-center text-[13px] text-slate">No phone</span>}
        {map ? <a href={map} target="_blank" rel="noreferrer" className="rounded-xl border border-bone py-3 text-[15px] font-bold text-carbon inline-flex items-center justify-center gap-2 no-underline"><MapPin size={18} />Maps</a> : <span className="rounded-xl bg-cream py-3 text-center text-[13px] text-slate">No address</span>}
      </div>
    </section>
  );
}

function JobDetail({ job, busy, onBack, onAction }: { job: RiderJob; busy: boolean; onBack: () => void; onAction: (job: RiderJob, a: RiderActionName) => void }) {
  const step = riderProgressIndex(job.riderStatus);
  const actions = riderNextActions(job.riderStatus);
  const beforePickup = step < RIDER_PROGRESS.indexOf('picked_up');
  return (
    <div className="flex flex-col gap-3">
      <button type="button" onClick={onBack} className="self-start inline-flex items-center gap-1 text-[14px] text-graphite bg-transparent border-0 p-0"><ArrowLeft size={16} />All jobs</button>
      <div>
        <p className="m-0 text-[20px] font-bold text-carbon">Order #{job.orderNumber}</p>
        <p className="m-0 text-[14px] text-graphite">{RIDER_STATUS_LABEL[job.riderStatus]}{job.readyBy && beforePickup ? ` · ready by ${fmtTime(job.readyBy)}` : ''}{job.dispatchStatus === 'ready' && beforePickup ? ' · seller says it is ready' : ''}</p>
        <ol className="m-0 mt-2 p-0 list-none flex gap-1" aria-label="Progress">
          {RIDER_PROGRESS.map((s, i) => <li key={s} title={RIDER_STATUS_LABEL[s]} className={clsx('h-2 flex-1 rounded-full', i <= step ? 'bg-brand-orange' : 'bg-bone')} />)}
        </ol>
      </div>
      {job.codDue > 0 && (
        <div className="rounded-2xl bg-carbon text-white p-4">
          <p className="m-0 text-[13px] opacity-80">Cash to collect from the buyer</p>
          <p className="m-0 text-[26px] font-bold tabular-nums">{money(job.codDue, job.currency)}</p>
        </div>
      )}
      {job.sellerCash && !job.sellerCash.paid && beforePickup && (
        <div className="rounded-2xl bg-brand-orange/10 border-2 border-brand-orange p-4">
          <p className="m-0 text-[13px] text-graphite">Pay the seller in cash at pickup</p>
          <p className="m-0 text-[26px] font-bold tabular-nums text-carbon">{money(job.sellerCash.amount, job.sellerCash.currency)}</p>
        </div>
      )}
      {beforePickup
        ? <Contact icon={<Store size={13} />} title="Pick up from" name={job.seller.storeName} phone={job.seller.phone} address={job.seller.address} extra={null} />
        : <Contact icon={<User size={13} />} title="Deliver to" name={job.buyer.name} phone={job.buyer.phone} address={job.buyer.address} extra={job.buyer.city} />}
      <section className="rounded-2xl border border-bone bg-white p-4">
        <p className="m-0 text-[12px] font-bold uppercase tracking-wide text-slate">Items</p>
        <ul className="m-0 mt-1 p-0 list-none flex flex-col gap-1.5">
          {job.items.map((it, i) => (
            <li key={i} className="flex items-center gap-2 text-[14.5px] text-carbon">
              {it.image ? <img src={it.image} alt="" className="size-10 rounded-lg object-cover border border-bone" /> : <span className="size-10 rounded-lg bg-cream inline-flex items-center justify-center"><Package size={16} /></span>}
              <span className="flex-1">{it.name}</span><span className="font-bold">× {it.quantity}</span>
            </li>
          ))}
        </ul>
      </section>
      {beforePickup
        ? <Contact icon={<User size={13} />} title="Then deliver to" name={job.buyer.name} phone={job.buyer.phone} address={job.buyer.address} extra={job.buyer.city} />
        : <Contact icon={<Store size={13} />} title="Picked up from" name={job.seller.storeName} phone={job.seller.phone} address={job.seller.address} extra={null} />}

      <div className="sticky bottom-[72px] flex flex-col gap-2 bg-[#faf9f6] pt-2">
        {actions.map(a => (
          <button key={a.action} type="button" disabled={busy} onClick={() => onAction(job, a.action)}
            className={clsx('w-full rounded-2xl py-4 text-[17px] font-bold disabled:opacity-60', a.primary ? 'bg-brand-orange text-white' : a.action === 'fail' || a.action === 'return' ? 'bg-white border-2 border-error text-error' : 'bg-white border-2 border-bone text-carbon')}>
            {busy && a.primary ? 'Saving…' : a.label}
          </button>
        ))}
        {job.riderStatus === 'assigned' && (
          <button type="button" disabled={busy} onClick={() => onAction(job, 'decline')} className="w-full rounded-2xl py-3 text-[15px] font-semibold text-graphite bg-transparent border-0">Decline this job</button>
        )}
      </div>
    </div>
  );
}

/** Pickup (code or photo), delivery (who received it, photo, signature, cash), failure and decline reasons. */
function StepDialog({ dialog, busy, onClose, onSubmit }: { dialog: NonNullable<Dialog>; busy: boolean; onClose: () => void; onSubmit: (b: StepBody) => void }) {
  const toast = useToast();
  const { action, job } = dialog;
  const [code, setCode] = useState('');
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [signatureUrl, setSignatureUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [recipient, setRecipient] = useState(job.buyer.name ?? '');
  const [cash, setCash] = useState(job.codDue > 0 ? String(job.codDue) : '');
  // Phase 3: cash by rider — confirm the seller was paid before the parcel is marked picked up.
  const sellerCash = action === 'pickup' && job.sellerCash && !job.sellerCash.paid ? job.sellerCash : null;
  const [sellerPaid, setSellerPaid] = useState(false);
  const [sellerAmount, setSellerAmount] = useState(sellerCash ? String(sellerCash.amount) : '');
  const [reason, setReason] = useState('');
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);
  const [signed, setSigned] = useState(false);

  const upload = async (file: File | Blob, name: string) => {
    setUploading(true);
    try {
      const f = file instanceof File ? file : new File([file], name, { type: file.type || 'image/png' });
      const r = await apiUploadPublicFile(f);
      return r.data.url;
    } catch (e) { toast.error(errMsg(e, 'The photo did not upload. Try again.')); return null; } finally { setUploading(false); }
  };

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => { const r = e.currentTarget.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => { const c = canvas.current?.getContext('2d'); if (!c) return; drawing.current = true; const p = pos(e); c.beginPath(); c.moveTo(p.x, p.y); e.currentTarget.setPointerCapture(e.pointerId); };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => { if (!drawing.current) return; const c = canvas.current?.getContext('2d'); if (!c) return; const p = pos(e); c.lineWidth = 2.5; c.lineCap = 'round'; c.strokeStyle = '#111'; c.lineTo(p.x, p.y); c.stroke(); setSigned(true); };
  const up = () => { drawing.current = false; };
  const clearSig = () => { const c = canvas.current; c?.getContext('2d')?.clearRect(0, 0, c.width, c.height); setSigned(false); setSignatureUrl(null); };

  const submit = async () => {
    if (action === 'pickup') {
      if (!/^\d{4}$/.test(code.trim()) && !photoUrl) { toast.error('Enter the 4-digit code from the seller, or take a photo.'); return; }
      if (sellerCash && !sellerPaid) { toast.error(`Pay the seller ${money(sellerCash.amount, sellerCash.currency)} in cash, then tick the box.`); return; }
      if (sellerCash && !(Number(sellerAmount) > 0)) { toast.error('Enter the cash you paid the seller.'); return; }
      onSubmit({
        code: code.trim() || undefined, photoUrl: photoUrl ?? undefined,
        ...(sellerCash ? { sellerCashPaid: true, sellerCashAmount: Number(sellerAmount) } : {}),
      });
    } else if (action === 'deliver') {
      if (!recipient.trim() && !photoUrl) { toast.error('Add who received it, or a photo.'); return; }
      if (job.codDue > 0 && !(Number(cash) >= 0 && cash !== '')) { toast.error('Enter the cash you collected.'); return; }
      let sig = signatureUrl;
      if (signed && !sig && canvas.current) {
        const blob = await new Promise<Blob | null>(res => canvas.current?.toBlob(res, 'image/png'));
        if (blob) sig = await upload(blob, 'signature.png');
      }
      onSubmit({ recipientName: recipient.trim() || undefined, photoUrl: photoUrl ?? undefined, signatureUrl: sig ?? undefined, codCollected: job.codDue > 0 ? Number(cash) : undefined });
    } else {
      if (reason.trim().length < 3) { toast.error('Say what happened.'); return; }
      onSubmit(action === 'return' ? { note: reason.trim() } : { reason: reason.trim() });
    }
  };

  const title = { pickup: 'Pick up the parcel', deliver: 'Delivered', fail: 'Could not deliver', decline: 'Decline this job', return: 'Return to the seller' }[action as 'pickup'] ?? 'Step';
  const short = job.codDue > 0 && cash !== '' && Math.abs(Number(cash) - job.codDue) > 1;

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-end justify-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="w-full max-w-xl bg-white rounded-t-3xl p-5 pb-[calc(20px+env(safe-area-inset-bottom))] flex flex-col gap-3 max-h-[92dvh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <p className="m-0 text-[18px] font-bold text-carbon">{title}</p>
          <button type="button" aria-label="Close" onClick={onClose} className="size-9 rounded-full bg-cream inline-flex items-center justify-center border-0"><X size={18} /></button>
        </div>

        {action === 'pickup' && (
          <>
            <label className="flex flex-col gap-1">
              <span className="text-[14px] text-graphite inline-flex items-center gap-1"><KeyRound size={14} />Pickup code (the seller sees it on their order screen)</span>
              <input value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 4))} inputMode="numeric" autoComplete="one-time-code" placeholder="0000"
                className="w-full rounded-xl border-2 border-bone px-4 py-3 text-center text-[28px] font-bold tracking-[0.4em] tabular-nums" />
            </label>
            <p className="m-0 text-center text-[13px] text-slate">or</p>
          </>
        )}

        {(action === 'pickup' || action === 'deliver') && (
          <label className={clsx('rounded-xl border-2 border-dashed px-4 py-3 flex items-center gap-3 cursor-pointer', photoUrl ? 'border-success' : 'border-bone')}>
            <Camera size={22} />
            <span className="flex-1 text-[15px] font-semibold text-carbon">{uploading ? 'Uploading…' : photoUrl ? 'Photo added (tap to retake)' : action === 'pickup' ? 'Take a photo of the parcel' : 'Photo of the delivery (optional)'}</span>
            {photoUrl && <img src={photoUrl} alt="" className="size-12 rounded-lg object-cover" />}
            <input type="file" accept="image/*" capture="environment" className="hidden"
              onChange={async e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) { const u = await upload(f, f.name); if (u) setPhotoUrl(u); } }} />
          </label>
        )}

        {sellerCash && (
          <div className="rounded-2xl border-2 border-brand-orange bg-brand-orange/5 p-4 flex flex-col gap-2">
            <p className="m-0 text-[15px] font-bold text-carbon">Pay the seller {money(sellerCash.amount, sellerCash.currency)} in cash</p>
            <label className="flex flex-col gap-1">
              <span className="text-[13px] text-graphite">Cash you paid the seller</span>
              <input value={sellerAmount} onChange={e => setSellerAmount(e.target.value.replace(/[^\d.]/g, ''))} inputMode="decimal"
                className="w-full rounded-xl border-2 border-bone px-4 py-3 text-[20px] font-bold tabular-nums" />
            </label>
            <label className="flex items-center gap-3 text-[15px] text-carbon">
              <input type="checkbox" checked={sellerPaid} onChange={e => setSellerPaid(e.target.checked)} className="size-6" />
              I paid the seller this cash
            </label>
            <p className="m-0 text-[12.5px] text-slate">It comes out of the cash you are carrying (your wallet).</p>
          </div>
        )}

        {action === 'deliver' && (
          <>
            <label className="flex flex-col gap-1"><span className="text-[14px] text-graphite">Received by</span>
              <input value={recipient} onChange={e => setRecipient(e.target.value)} maxLength={80} className="w-full rounded-xl border-2 border-bone px-4 py-3 text-[16px]" /></label>
            {job.codDue > 0 && (
              <label className="flex flex-col gap-1"><span className="text-[14px] text-graphite">Cash collected (due {money(job.codDue, job.currency)})</span>
                <input value={cash} onChange={e => setCash(e.target.value.replace(/[^\d.]/g, ''))} inputMode="decimal" className={clsx('w-full rounded-xl border-2 px-4 py-3 text-[22px] font-bold tabular-nums', short ? 'border-error' : 'border-bone')} />
                {short && <span className="text-[13px] text-error">This is not the amount due. The team will be told.</span>}
              </label>
            )}
            <div className="flex flex-col gap-1">
              <span className="text-[14px] text-graphite flex justify-between">Signature (optional){signed && <button type="button" onClick={clearSig} className="text-[13px] text-brand-royal bg-transparent border-0 p-0">Clear</button>}</span>
              <canvas ref={canvas} width={520} height={160} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerLeave={up}
                className="w-full h-[140px] rounded-xl border-2 border-bone bg-white touch-none" />
            </div>
          </>
        )}

        {(action === 'fail' || action === 'decline' || action === 'return') && (
          <>
            {action === 'fail' && (
              <div className="flex flex-wrap gap-2">
                {['Buyer not answering', 'Buyer not at home', 'Wrong address', 'Buyer refused the parcel', 'Buyer has no cash'].map(r => (
                  <button key={r} type="button" onClick={() => setReason(r)} className={clsx('rounded-full border px-3 py-1.5 text-[13.5px]', reason === r ? 'border-brand-orange bg-brand-orange/10' : 'border-bone bg-white')}>{r}</button>
                ))}
              </div>
            )}
            <textarea value={reason} onChange={e => setReason(e.target.value)} rows={3} maxLength={200} placeholder={action === 'decline' ? 'Why can you not take it?' : 'What happened?'}
              className="w-full rounded-xl border-2 border-bone px-4 py-3 text-[16px]" />
          </>
        )}

        <button type="button" disabled={busy || uploading} onClick={() => void submit()} className="w-full rounded-2xl bg-brand-orange text-white py-4 text-[17px] font-bold disabled:opacity-60">
          {busy ? 'Saving…' : action === 'decline' ? 'Decline' : action === 'fail' ? 'Report failed delivery' : action === 'return' ? 'Returning to seller' : 'Confirm'}
        </button>
      </div>
    </div>
  );
}

function WalletView({ wallet }: { wallet: WalletData | null }) {
  if (!wallet) return <p className="text-slate text-[14px]">Loading…</p>;
  const label: Record<string, string> = { cod_collected: 'Collected', seller_payment: 'Paid to seller', handover: 'Handed in', adjustment: 'Adjustment' };
  return (
    <div className="flex flex-col gap-3">
      <div className="rounded-2xl bg-carbon text-white p-4">
        <p className="m-0 text-[13px] opacity-80">Cash you hold</p>
        <p className="m-0 text-[28px] font-bold tabular-nums">{money(wallet.balance)}</p>
        {wallet.pendingHandover > 0 && <p className="m-0 text-[13px] opacity-80">{money(wallet.pendingHandover)} handed in, waiting for the office to confirm</p>}
      </div>
      <section className="rounded-2xl border border-bone bg-white p-4">
        <p className="m-0 text-[12px] font-bold uppercase tracking-wide text-slate">By day</p>
        {wallet.daily.length === 0 ? <p className="m-0 mt-1 text-[14px] text-slate">Nothing yet.</p> : (
          <ul className="m-0 mt-1 p-0 list-none flex flex-col gap-1.5">
            {wallet.daily.slice(0, 14).map(d => (
              <li key={d.day} className="text-[14px] text-carbon flex flex-wrap justify-between gap-x-3">
                <span className="font-semibold">{d.day}</span>
                <span className="text-graphite">+{money(d.collected)}{d.paidToSellers ? ` −${money(d.paidToSellers)}` : ''}{d.handedOver ? ` −${money(d.handedOver)} in` : ''}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section className="rounded-2xl border border-bone bg-white p-4">
        <p className="m-0 text-[12px] font-bold uppercase tracking-wide text-slate">Entries</p>
        <ul className="m-0 mt-1 p-0 list-none flex flex-col gap-1.5">
          {wallet.entries.slice(0, 60).map(e => (
            <li key={e.id} className="text-[14px] flex justify-between gap-3">
              <span className="text-carbon">{label[e.type]}{e.orderNumber ? ` · #${e.orderNumber}` : ''}{e.status !== 'posted' ? <span className={e.status === 'rejected' ? ' text-error' : ' text-warning-text'}> · {e.status}</span> : null}</span>
              <span className={clsx('tabular-nums font-semibold', e.type === 'cod_collected' || e.direction === 'in' ? 'text-success' : 'text-carbon')}>{e.type === 'cod_collected' || e.direction === 'in' ? '+' : '−'}{money(e.amount, e.currency)}</span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

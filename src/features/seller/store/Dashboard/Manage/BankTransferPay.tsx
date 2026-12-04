import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, Clock, Landmark, Loader2, UploadCloud, XCircle } from 'lucide-react';
import { Modal } from '@/components/comman/ui/Modal';
import { Button } from '@/components/comman/ui/Button';
import { Input } from '@/components/comman/ui';
import { BankDetailsCard, type BankDetailsLike } from '@/features/buyer/components/BankDetailsCard';
import {
  apiBankCancel, apiBankCreate, apiBankSendProof, type BankOverview, type BankPayment, type BankTarget,
} from '@/api/services/bankPayments';

const pkr = (n: number) => `PKR ${Math.round(n).toLocaleString()}`;
const fmtDate = (d: string) => new Date(d).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const fmtDateTime = (d: string) => new Date(d).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

function whatFor(p: BankPayment): string {
  return p.kind === 'plan'
    ? `${p.planName ?? 'Plan'} (${p.billingInterval === 'yearly' ? 'yearly' : 'monthly'}${p.renewal ? ' renewal' : ''})`
    : `${(p.quantity * 500).toLocaleString()} AI credits`;
}

/**
 * Pay Edudeen by bank transfer: the exact PKR amount (held 48 hours), the QR and account, then the receipt.
 * The receipt is read at once: a match gives access straight away, anything else goes to the Edudeen team.
 */
export function BankPayModal({ storeId, target, resume, bank: knownBank, onClose, onDone }: {
  storeId: string;
  target?: BankTarget | null;
  resume?: BankPayment | null;
  bank?: BankDetailsLike | null;
  onClose: () => void;
  onDone: (activated: boolean) => void;
}) {
  const [payment, setPayment] = useState<BankPayment | null>(resume ?? null);
  const [bank, setBank] = useState<BankDetailsLike | null>(knownBank ?? null);
  const [error, setError] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [reference, setReference] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ activated: boolean; message: string } | null>(null);
  const started = useRef(false);

  useEffect(() => {
    if (resume || !target || started.current) return;
    started.current = true;
    apiBankCreate(storeId, target)
      .then((res) => { setPayment(res.data.payment); setBank(res.data.bank); })
      .catch((err) => setError(err instanceof Error ? err.message : 'Bank transfer is not available right now.'));
  }, [storeId, target, resume]);

  async function send() {
    if (!payment || !file) { setError('Choose a screenshot or photo of your transfer receipt.'); return; }
    setBusy(true); setError('');
    try {
      const res = await apiBankSendProof(storeId, payment._id, file, reference);
      setPayment(res.data.payment);
      setResult({ activated: res.data.activated, message: res.message ?? '' });
      onDone(res.data.activated);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not upload the receipt. Please try again.');
    } finally { setBusy(false); }
  }

  async function cancel() {
    if (payment && (payment.status === 'awaiting_proof' || payment.status === 'rejected')) {
      await apiBankCancel(storeId, payment._id).catch(() => undefined);
      onDone(false);
    }
    onClose();
  }

  const title = result ? (result.activated ? 'Payment received' : 'Receipt received') : 'Pay by bank transfer';
  return (
    <Modal
      title={title}
      width={480}
      mobileSheet
      onClose={() => !busy && onClose()}
      footer={result ? (
        <Button onClick={onClose}>Done</Button>
      ) : (
        <div className="flex flex-wrap justify-between items-center gap-2 w-full">
          {payment && !busy ? <button type="button" onClick={() => void cancel()} className="text-[12px] text-slate underline bg-transparent border-none cursor-pointer">Cancel this payment</button> : <span />}
          <Button onClick={() => void send()} loading={busy} disabled={!payment || !file} icon={!busy ? <UploadCloud size={14} /> : undefined}>
            {busy ? 'Checking your receipt…' : "I've paid — send receipt"}
          </Button>
        </div>
      )}
    >
      {result ? (
        <div className="flex flex-col items-center text-center gap-2 py-3">
          {result.activated
            ? <span className="size-12 rounded-full bg-success-bg flex items-center justify-center"><CheckCircle2 size={24} className="text-success" /></span>
            : <span className="size-12 rounded-full bg-[#fdf2da] flex items-center justify-center"><Clock size={22} className="text-[#946200]" /></span>}
          <p className="text-[15px] font-bold text-carbon">{result.activated ? 'Thank you — you are all set' : 'We are checking your transfer'}</p>
          <p className="text-[13px] text-slate max-w-[360px]">{result.message || (result.activated ? 'Your payment matched.' : 'The Edudeen team will confirm shortly. We will notify you.')}</p>
        </div>
      ) : !payment ? (
        error ? <p role="alert" className="text-[13px] text-error">{error}</p>
          : <p className="flex items-center gap-2 text-[13px] text-slate py-4"><Loader2 size={15} className="animate-spin" /> Getting today's amount in PKR…</p>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="text-[13px] text-charcoal m-0">For <strong>{whatFor(payment)}</strong></p>
          {payment.status === 'rejected' && payment.rejectionReason && (
            <p className="flex items-start gap-1.5 text-[12.5px] text-error bg-error-bg border border-error-border rounded-lg px-3 py-2 m-0">
              <XCircle size={14} className="mt-[1px] flex-shrink-0" />Not confirmed: {payment.rejectionReason}. Upload a clearer receipt.
            </p>
          )}
          {bank ? (
            <BankDetailsCard
              bankDetails={bank}
              amountText={pkr(payment.amountPKR)}
              note={<p className="text-[11.5px] text-slate m-0">Transfer this exact amount. It is held until {fmtDateTime(payment.quoteExpiresAt)} (USD {payment.amountUSD.toFixed(2)} at {payment.fxRateUsed.toFixed(2)}).</p>}
            />
          ) : <p className="text-[12.5px] text-error m-0">Edudeen's account details are not available right now.</p>}
          <div>
            <p className="text-[12px] font-medium text-charcoal mb-1.5">Receipt (screenshot or photo)</p>
            <label className="flex items-center gap-2 border border-dashed border-bone rounded-[8px] px-3 py-3 cursor-pointer hover:border-brand-orange/50 transition-colors">
              <UploadCloud size={16} className="text-slate flex-shrink-0" />
              <span className="text-[12px] text-slate truncate">{file ? file.name : 'Choose the receipt image…'}</span>
              <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="hidden" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            </label>
            <p className="text-[11.5px] text-slate mt-1">A clear screenshot from your bank app is checked automatically — a matching receipt gives access straight away.</p>
          </div>
          <Input label="Transaction ID (optional)" value={reference} maxLength={80} onChange={(e) => setReference(e.target.value)} placeholder="e.g. 0123456789" />
          {error && <p role="alert" className="text-[12px] text-error m-0">{error}</p>}
        </div>
      )}
    </Modal>
  );
}

/** Where the store stands with bank-transfer payments: a receipt being checked, a rejected one, or a bank-paid plan's renewal. */
export function BankStatusCard({ overview, onPay, onResume }: {
  overview: BankOverview;
  onPay: (target: BankTarget) => void;
  onResume: (p: BankPayment) => void;
}) {
  const { open, renewal } = overview;
  if (!open && !renewal) return null;
  return (
    <div className="flex flex-col gap-3">
      {open?.status === 'pending_review' && (
        <div className="flex items-start gap-2 px-4 py-3 rounded-lg border border-[#f5dfa6] bg-[#fdf2da] text-[12.5px] text-[#946200]">
          <Clock size={15} className="mt-[1px] flex-shrink-0" />
          <span>Your bank transfer of <strong>{pkr(open.amountPKR)}</strong> for {whatFor(open)} is being checked by the Edudeen team{open.submittedAt ? ` (sent ${fmtDateTime(open.submittedAt)})` : ''}. We will notify you.</span>
        </div>
      )}
      {open && (open.status === 'awaiting_proof' || open.status === 'rejected') && open.proofWindowOpen && (
        <div className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-lg border ${open.status === 'rejected' ? 'border-error-border bg-error-bg text-error' : 'border-[#bfdcf3] bg-info-bg text-[#1a5a8a]'}`}>
          <span className="flex items-start gap-2 text-[12.5px]">
            {open.status === 'rejected' ? <XCircle size={15} className="mt-[1px] flex-shrink-0" /> : <Landmark size={15} className="mt-[1px] flex-shrink-0" />}
            <span>{open.status === 'rejected'
              ? <>Your transfer for {whatFor(open)} was not confirmed{open.rejectionReason ? `: ${open.rejectionReason}` : ''}.</>
              : <>Waiting for your receipt: <strong>{pkr(open.amountPKR)}</strong> for {whatFor(open)}.</>}</span>
          </span>
          <Button size="sm" variant="outline" onClick={() => onResume(open)}>{open.status === 'rejected' ? 'Upload again' : 'Upload receipt'}</Button>
        </div>
      )}
      {renewal && !(open && ['pending_review'].includes(open.status)) && (() => {
        const urgent = renewal.ended || renewal.daysLeft <= 7;
        const tone = renewal.ended ? 'border-error-border bg-error-bg text-error' : urgent ? 'border-[#f5dfa6] bg-[#fdf2da] text-[#946200]' : 'border-bone bg-white text-graphite';
        const text = renewal.ended
          ? <>Your {renewal.planName ?? ''} plan ended on {fmatSafe(renewal.periodEnd)}. Your store keeps working until <strong>{fmatSafe(renewal.graceEndsAt)}</strong>, then moves to the free plan.</>
          : urgent
            ? <>Your {renewal.planName ?? ''} plan renews in {renewal.daysLeft} day{renewal.daysLeft === 1 ? '' : 's'} ({fmatSafe(renewal.periodEnd)}). You pay by bank transfer — pay now so nothing stops.</>
            : <>Paid by bank transfer · your next payment is due {fmatSafe(renewal.periodEnd)}.</>;
        return (
          <div className={`flex flex-wrap items-center justify-between gap-3 px-4 py-3 rounded-lg border ${tone}`}>
            <span className="flex items-start gap-2 text-[12.5px]">
              {renewal.ended ? <AlertTriangle size={15} className="mt-[1px] flex-shrink-0" /> : <Landmark size={15} className="mt-[1px] flex-shrink-0" />}
              <span>{text}</span>
            </span>
            <Button size="sm" variant={urgent ? 'primary' : 'outline'} onClick={() => onPay({ kind: 'plan', planId: renewal.planId, interval: renewal.interval, label: renewal.planName ?? 'Plan' })}>
              {renewal.amountPKR ? `Pay ${pkr(renewal.amountPKR)}` : 'Pay now'}
            </Button>
          </div>
        );
      })()}
    </div>
  );
}

function fmatSafe(d: string): string {
  try { return fmtDate(d); } catch { return d; }
}

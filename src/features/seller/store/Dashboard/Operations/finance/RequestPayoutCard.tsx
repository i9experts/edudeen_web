import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Banknote } from 'lucide-react';
import { Button } from '@/components/comman/ui/Button';
import { Modal } from '@/components/comman/ui/Modal';
import { apiRequestPayout, type EarningsSummary, type Payout } from '@/api/services/finance';
import { apiGetMyKyc, type KycStatus } from '@/api/services/kyc';
import { formatPrice } from '@/utils/formatPrice';
import { METHOD_LABEL } from './EarningsParts';
import { useSellerPasswordPrompt } from '@/hooks/auth/useSellerPasswordPrompt';

type Kyc = KycStatus | 'unknown' | null; // null = still loading, 'unknown' = could not be checked (the server still decides)

/** Why the button is off right now, in the order a seller can fix things. null = ready. */
function blockReason(s: EarningsSummary, kyc: Kyc, inFlight: boolean): { text: string; to?: string; link?: string } | null {
  if (kyc === 'not_started' || kyc === 'rejected') return { text: 'Verify your identity (KYC) first. Payouts wait for an approved verification.', link: 'Verify now' };
  if (kyc === 'pending') return { text: 'Your identity verification (KYC) is being reviewed. You can withdraw once it is approved.' };
  if (!s.defaultMethod) return { text: 'Add a payout method first so Edudeen knows where to send the money.' };
  if (s.defaultMethod.status === 'pending_verification') return { text: 'Your payout method is waiting for Edudeen to verify it. You can withdraw after that.' };
  if (s.defaultMethod.status !== 'active') return { text: 'Your payout method is not active. Choose another one.' };
  if (inFlight) return { text: 'You already have a payout being processed. Request another one after it is done.' };
  if (!(s.available > 0)) return { text: 'Nothing is available to withdraw yet. Money that is still clearing becomes available soon.' };
  return null;
}

/**
 * "Request payout": the seller asks for their available balance to be sent to their default payout method.
 * It creates the same payout request the admin already sees in Finance -> Payouts (Pay to / Approve / Reject);
 * the server enforces KYC, method verification, the minimum amount and the balance, this card only explains.
 */
export function RequestPayoutCard({ s, storeId, inFlight, onDone }: {
  s: EarningsSummary; storeId: string; inFlight: boolean; onDone: () => void;
}) {
  const [kyc, setKyc] = useState<Kyc>(null);
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState('');
  useEffect(() => {
    let alive = true;
    apiGetMyKyc().then(r => { if (alive) setKyc(r.data.status); }).catch(() => { if (alive) setKyc('unknown'); });
    return () => { alive = false; };
  }, []);

  const block = kyc === null ? { text: '' } : blockReason(s, kyc, inFlight);
  const m = s.defaultMethod;
  const where = m ? `${METHOD_LABEL[m.type as keyof typeof METHOD_LABEL] ?? m.type}${m.bankName ? ` · ${m.bankName}` : ''}${m.last4 ? ` ••${m.last4}` : ''}` : null;

  return (
    <section aria-labelledby="request-payout-h" className="bg-white border border-bone rounded-xl px-5 py-4">
      <div className="flex items-start sm:items-center justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <h2 id="request-payout-h" className="text-[14px] font-bold text-carbon m-0 flex items-center gap-2"><Banknote size={15} className="text-brand-royal" />Withdraw earnings</h2>
          <p className="text-[12.5px] text-slate mt-1 mb-0">
            Available now: <strong className="text-carbon">{formatPrice(s.available, s.currency)}</strong>
            {where && <> · Sent to {where}</>}
          </p>
        </div>
        <Button size="sm" variant="primary" disabled={kyc === null || !!block} onClick={() => { setDone(''); setOpen(true); }}>Request payout</Button>
      </div>
      {block?.text && (
        <p className="text-[12.5px] text-slate mt-2 mb-0">
          {block.text}{' '}
          {block.link && <Link to={`/store/${storeId}/verification`} className="font-semibold text-brand-orange underline whitespace-nowrap">{block.link}</Link>}
        </p>
      )}
      {done && <p role="status" className="text-[12.5px] text-success mt-2 mb-0">{done}</p>}
      {open && !block && (
        <RequestModal s={s} storeId={storeId} where={where} onClose={() => setOpen(false)}
          onSent={(amt: Payout['amount']) => { setOpen(false); setDone(`Payout of ${formatPrice(amt, s.currency)} requested. The Edudeen team will review it and send the money.`); onDone(); }} />
      )}
    </section>
  );
}

function RequestModal({ s, storeId, where, onClose, onSent }: {
  s: EarningsSummary; storeId: string; where: string | null; onClose: () => void; onSent: (amount: number) => void;
}) {
  const isPkr = s.currency === 'PKR';
  const [value, setValue] = useState(String(s.available));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const amount = Number(value);
  const fieldError = !value.trim() || !Number.isFinite(amount) || amount <= 0 ? 'Enter an amount.'
    : amount > s.available ? `You can withdraw up to ${formatPrice(s.available, s.currency)}.`
    : isPkr && !Number.isInteger(amount) ? 'Enter whole rupees.'
    : '';

  const { ask, dialog: passwordDialog } = useSellerPasswordPrompt();

  async function send() {
    if (busyRef.current || fieldError || !s.defaultMethod) return;
    busyRef.current = true; setBusy(true); setError('');
    try {
      // Money moves: the password is asked again (cancelled = nothing is sent).
      const password = await ask('Confirm payout request');
      if (password === null) return;
      await apiRequestPayout(storeId, amount, s.defaultMethod.id, undefined, password || undefined);
      onSent(amount);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not request the payout. Please try again.');
    } finally {
      busyRef.current = false; setBusy(false);
    }
  }

  return (
    <>
    {passwordDialog}
    <Modal title="Request payout" width={400} onClose={onClose} footer={
      <>
        <Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button>
        <Button variant="primary" onClick={send} loading={busy} disabled={!!fieldError}>Request payout</Button>
      </>
    }>
      <div className="flex flex-col gap-3">
        <p className="text-[12.5px] text-slate m-0">Available: <strong className="text-carbon">{formatPrice(s.available, s.currency)}</strong>{where && <> · Sent to {where}</>}</p>
        <div>
          <label htmlFor="payout-amount" className="block text-[12px] font-medium text-charcoal mb-1">Amount ({s.currency})</label>
          <input id="payout-amount" inputMode="decimal" value={value} onChange={e => { setValue(e.target.value); setError(''); }}
            aria-invalid={!!fieldError} aria-describedby={fieldError ? 'payout-amount-err' : undefined}
            className={`w-full px-3 py-2 border rounded-lg text-[14px] outline-none ${fieldError ? 'border-error' : 'border-bone'}`} />
          {fieldError && <p id="payout-amount-err" className="text-[11.5px] text-error mt-1 mb-0">{fieldError}</p>}
          {s.available > 0 && amount !== s.available && (
            <button type="button" onClick={() => setValue(String(s.available))} className="text-[12px] font-semibold text-brand-orange cursor-pointer bg-transparent border-none p-0 mt-1.5">Withdraw everything</button>
          )}
        </div>
        <p className="text-[12px] text-slate m-0">The Edudeen team checks every payout before sending it. A minimum amount may apply.</p>
        {error && <p role="alert" className="text-[12.5px] text-error m-0">{error}</p>}
      </div>
    </Modal>
    </>
  );
}

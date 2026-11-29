import { useEffect, useState } from 'react';
import { clsx } from 'clsx';
import { Bike, MapPin, Truck } from 'lucide-react';
import { Modal } from '@/components/comman/ui/Modal';
import { Button } from '@/components/comman/ui/Button';
import { Input, Select } from '@/components/comman/ui/Input';
import { useToast } from '@/contexts/ToastContext';
import {
  apiDispatchAssign, apiDispatchRiderSuggestions, apiDispatchSellerPayment, type AssignBody, type BoardJob, type RiderSuggestion,
  type SellerPayMethod, type SellerPaymentPreview,
} from '@/api/services/dispatch';
import { PAY_METHOD_LABEL, creditNote, fmtAmount, payMethodsFor } from './sellerPayUtils';

const errMsg = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);
const AVAIL: Record<string, { label: string; cls: string }> = {
  available: { label: 'Available', cls: 'bg-success-bg text-success' },
  busy: { label: 'Busy', cls: 'bg-warning-bg text-warning-text' },
  offline: { label: 'Offline', cls: 'bg-cream text-slate' },
};

/** Board action: give a pickup to an Edudeen rider (same-city, available riders first) or book a courier. */
export function AssignPickupModal({ job, onClose, onDone }: { job: BoardJob; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [method, setMethod] = useState<'rider' | 'courier'>('rider');
  const [riders, setRiders] = useState<RiderSuggestion[] | null>(null);
  const [riderId, setRiderId] = useState(job.riderId ?? '');
  const [courier, setCourier] = useState<'tcs' | 'leopards' | 'postex'>('tcs');
  const [weight, setWeight] = useState('');
  const [address, setAddress] = useState(job.pickupAddress ?? '');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [pay, setPay] = useState<SellerPaymentPreview | null>(null);
  const [payPick, setPayMethod] = useState<SellerPayMethod>('wallet');
  const [overrideReason, setOverrideReason] = useState('');
  const [payError, setPayError] = useState('');

  useEffect(() => {
    apiDispatchSellerPayment(job.id)
      .then(r => { setPay(r.data); setPayMethod(r.data.defaultMethod); })
      .catch(e => setPayError(errMsg(e, 'Could not load the seller payment.')));
  }, [job.id]);
  const payChoices = payMethodsFor(method, !!pay?.connectSettled);
  // Cash is handed over by an Edudeen rider only: booking a courier falls back to credit.
  const payMethod: SellerPayMethod = payChoices.includes(payPick) ? payPick : payChoices.includes('credit') ? 'credit' : 'wallet';
  const est = pay?.estimate ?? null;
  const credit = payMethod === 'credit' && est ? creditNote(pay?.credit, est.currency) : null;
  const paidSoFar = pay?.existing && pay.existing.status !== 'void' ? pay.existing.paidAmount : 0;

  useEffect(() => {
    apiDispatchRiderSuggestions(job.id)
      .then(r => { setRiders(r.data); if (!job.riderId && r.data[0]) setRiderId(r.data[0].adminId); })
      .catch(e => { setRiders([]); setError(errMsg(e, 'Could not load riders.')); });
  }, [job.id, job.riderId]);

  const submit = async () => {
    const body: AssignBody = method === 'rider'
      ? { method, riderId, pickupAddress: address.trim() || undefined, note: note.trim() || undefined }
      : { method, courier, weightKg: Number(weight) > 0 ? Number(weight) : undefined, pickupAddress: address.trim() || undefined };
    if (method === 'rider' && !riderId) { toast.error('Choose a rider.'); return; }
    if (pay) body.sellerPayment = payMethod;
    if (credit?.tone === 'block') {
      if (!overrideReason.trim()) { toast.error('This is over the seller\'s credit limit. Give a reason, or choose another payment method.'); return; }
      body.creditOverrideReason = overrideReason.trim();
    }
    setBusy(true);
    try {
      await apiDispatchAssign(job.id, body);
      toast.success(method === 'rider' ? 'Rider assigned and alerted.' : 'Courier booked.');
      onDone();
    } catch (e) { toast.error(errMsg(e, 'That did not work.')); } finally { setBusy(false); }
  };

  return (
    <Modal title={`Pickup for #${job.orderNumber ?? ''}`} onClose={onClose} mobileSheet
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={() => void submit()} loading={busy}>{method === 'rider' ? 'Assign rider' : 'Book courier'}</Button></>}>
      <div className="flex flex-col gap-3">
        <p className="m-0 text-[12.5px] text-graphite">{job.storeName ?? 'Store'} · {job.itemCount} item{job.itemCount === 1 ? '' : 's'}{job.buyerCity ? ` · to ${job.buyerCity}` : ''}{job.paymentType === 'cash_on_delivery' ? ' · cash on delivery' : ''}</p>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Who collects it">
          {([['rider', 'Edudeen rider', Bike], ['courier', 'Courier', Truck]] as const).map(([v, label, Icon]) => (
            <button key={v} type="button" role="radio" aria-checked={method === v} onClick={() => setMethod(v)}
              className={clsx('flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-[13.5px] font-semibold cursor-pointer', method === v ? 'border-brand-orange bg-brand-orange/5 text-carbon' : 'border-bone bg-white text-graphite')}>
              <Icon size={15} />{label}
            </button>
          ))}
        </div>

        {method === 'rider' ? (
          <div className="flex flex-col gap-1.5 max-h-[300px] overflow-y-auto">
            {error && <p className="m-0 text-[12.5px] text-error">{error}</p>}
            {riders === null && <p className="m-0 text-[12.5px] text-slate">Loading riders…</p>}
            {riders?.length === 0 && !error && <p className="m-0 text-[12.5px] text-slate">No active riders yet. Add one on the Riders page.</p>}
            {riders?.map(r => (
              <label key={r.adminId} className={clsx('flex items-center gap-3 rounded-lg border px-3 py-2 cursor-pointer', riderId === r.adminId ? 'border-brand-orange bg-brand-orange/5' : 'border-bone')}>
                <input type="radio" name="rider" checked={riderId === r.adminId} onChange={() => setRiderId(r.adminId)} />
                <span className="flex-1 min-w-0">
                  <span className="block text-[13.5px] font-semibold text-carbon">{r.name}{job.riderId === r.adminId ? ' (current)' : ''}</span>
                  <span className="block text-[12px] text-slate">{r.city ?? 'No city'}{r.sameCity ? ' · same city' : ''} · {r.openJobs} open job{r.openJobs === 1 ? '' : 's'}{r.vehicleNumber ? ` · ${r.vehicleNumber}` : ''}</span>
                </span>
                <span className={clsx('rounded-full px-2 py-0.5 text-[11px] font-semibold', AVAIL[r.availability]?.cls)}>{AVAIL[r.availability]?.label}</span>
              </label>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3">
            <Select label="Courier" value={courier} onChange={e => setCourier(e.target.value as typeof courier)}>
              <option value="tcs">TCS</option>
              <option value="leopards">Leopards</option>
              <option value="postex">PostEx</option>
            </Select>
            <Input label="Weight (kg, optional)" type="number" min={0} step="0.1" value={weight} onChange={e => setWeight(e.target.value)} />
            <p className="col-span-2 m-0 text-[12px] text-slate">Books the parcel with the courier in the seller's name, like the seller's own Book courier button.</p>
          </div>
        )}

        <div className="rounded-lg border border-bone p-3 flex flex-col gap-2">
          <Select label="How the seller is paid for the goods" value={payMethod} disabled={!pay || paidSoFar !== 0}
            onChange={e => setPayMethod(e.target.value as SellerPayMethod)}>
            {payChoices.map(m => <option key={m} value={m}>{PAY_METHOD_LABEL[m]}</option>)}
          </Select>
          {payError && <p className="m-0 text-[12px] text-error">{payError}</p>}
          {pay?.connectSettled && <p className="m-0 text-[12px] text-slate">The buyer's card payment already went to the seller's own Stripe account.</p>}
          {paidSoFar !== 0 && pay?.existing && <p className="m-0 text-[12px] text-slate">Already paid {fmtAmount(paidSoFar, pay.existing.currency)} ({pay.existing.methodLabel}); the method can't change now.</p>}
          {est && payMethod !== 'wallet' && (
            <dl className="m-0 grid grid-cols-[1fr_auto] gap-x-3 gap-y-0.5 text-[12.5px]">
              <dt className="text-slate">Order items</dt><dd className="m-0 text-right">{fmtAmount(est.itemsTotal, est.currency)}</dd>
              <dt className="text-slate">Commission ({Math.round(est.commissionRate * 1000) / 10}%{est.commissionSource === 'managed_mou' ? ', MOU' : ''})</dt><dd className="m-0 text-right">− {fmtAmount(est.commission, est.currency)}</dd>
              {est.processingFee > 0 && <><dt className="text-slate">Card processing</dt><dd className="m-0 text-right">− {fmtAmount(est.processingFee, est.currency)}</dd></>}
              {est.shippingCredit > 0 && <><dt className="text-slate">Shipping to the seller</dt><dd className="m-0 text-right">+ {fmtAmount(est.shippingCredit, est.currency)}</dd></>}
              <dt className="font-semibold text-carbon">Seller's share</dt><dd className="m-0 text-right font-semibold text-carbon">{fmtAmount(est.share, est.currency)}</dd>
            </dl>
          )}
          {payMethod === 'wallet' && pay && !pay.connectSettled && <p className="m-0 text-[12px] text-slate">As today: the share is credited to the seller's wallet and paid out with their payouts.</p>}
          {payMethod === 'cash' && est && <p className="m-0 text-[12px] text-slate">The rider pays the seller {fmtAmount(est.share, est.currency)} in cash at pickup and confirms it in the Rider app.</p>}
          {(payMethod === 'bank_transfer' || payMethod === 'online') && <p className="m-0 text-[12px] text-slate">Record the payment with its reference under Sellers → Seller credit (or from the order card) once it is made.</p>}
          {payMethod === 'credit' && pay && <p className="m-0 text-[12px] text-slate">Due {pay.terms.termsDays} day{pay.terms.termsDays === 1 ? '' : 's'} after pickup. Pay it under Sellers → Seller credit.</p>}
          {credit?.text && (
            <p className={clsx('m-0 text-[12px] rounded-md px-2 py-1.5', credit.tone === 'block' ? 'bg-error-bg text-error' : credit.tone === 'warn' ? 'bg-warning-bg text-warning-text' : 'bg-success-bg text-success')}>{credit.text}</p>
          )}
          {credit?.tone === 'block' && (
            <Input label="Reason to go over the limit (dispatch manager)" value={overrideReason} onChange={e => setOverrideReason(e.target.value)} maxLength={300} />
          )}
        </div>

        <Input label="Pickup address" value={address} onChange={e => setAddress(e.target.value)} maxLength={300} placeholder="Seller's address (from their KYC if empty)" rightIcon={<MapPin size={14} />} />
        {method === 'rider' && <Input label="Note for the rider (optional)" value={note} onChange={e => setNote(e.target.value)} maxLength={200} />}
      </div>
    </Modal>
  );
}

import { useRef, useState } from 'react';
import { Button, Input, Modal } from '@/components/comman/ui';
import { CARRIERS, OTHER_CARRIER, SELF_CARRIER, carrierChoiceFor, shipFormErrors, type ShipForm } from '@/utils/carriers';

const selectCls = 'w-full min-h-[44px] px-3 rounded-lg text-[13px] border border-bone bg-bone text-charcoal outline-none box-border';
// The buyer sends the parcel with a courier, so "I deliver myself" is not offered.
const OPTIONS = CARRIERS.filter(c => c.value !== SELF_CARRIER);

export interface ReturnShipmentValues { carrier: string; trackingNumber: string; note?: string }

/**
 * "I sent it back": the buyer records the carrier and tracking number of an approved return.
 * Record only - the seller still confirms when the parcel arrives. The same modal serves item returns and refund requests.
 */
export function ReturnShipmentModal({ existing, onClose, onSubmit }: {
  /** Current values when the buyer is correcting what they entered earlier. */
  existing?: { carrier: string; trackingNumber: string; note?: string | null } | null;
  onClose: () => void;
  onSubmit: (v: ReturnShipmentValues) => Promise<void>;
}) {
  const choice = carrierChoiceFor(existing?.carrier);
  const [form, setForm] = useState<ShipForm>({
    carrier: choice && choice !== SELF_CARRIER ? choice : '',
    otherName: choice === OTHER_CARRIER ? (existing?.carrier ?? '') : '',
    number: existing?.trackingNumber ?? '',
    url: '', expected: '',
    note: existing?.note ?? '',
  });
  const [errors, setErrors] = useState<Partial<Record<keyof ShipForm, string>>>({});
  const [apiError, setApiError] = useState('');
  const [busy, setBusy] = useState(false);
  const guard = useRef(false);

  const edit = (patch: Partial<ShipForm>) => { setForm(f => ({ ...f, ...patch })); setErrors({}); setApiError(''); };

  const submit = async () => {
    const errs = shipFormErrors(form);
    if (Object.keys(errs).length) { setErrors(errs); return; }
    if (guard.current) return;
    guard.current = true; setBusy(true); setApiError('');
    try {
      await onSubmit({
        carrier: (form.carrier === OTHER_CARRIER ? form.otherName : form.carrier).trim(),
        trackingNumber: form.number.trim(),
        ...(form.note.trim() ? { note: form.note.trim() } : {}),
      });
      onClose();
    } catch (e) {
      setApiError(e instanceof Error ? e.message : 'Could not save the tracking details. Please try again.');
    } finally { guard.current = false; setBusy(false); }
  };

  return (
    <Modal
      title="I sent it back"
      onClose={() => { if (!busy) onClose(); }}
      footer={
        <>
          <Button variant="outline" className="min-h-[44px] sm:min-h-0" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button className="min-h-[44px] sm:min-h-0" onClick={submit} loading={busy}>Save tracking</Button>
        </>
      }
    >
      <p className="text-[13px] text-slate mb-3">
        Tell the seller which courier you used and the tracking number. They will mark the item received when it arrives.
      </p>
      <div className="flex flex-col gap-2.5">
        <div>
          <label htmlFor="rs-carrier" className="text-[12px] font-semibold text-charcoal block mb-1.5">Courier *</label>
          <select id="rs-carrier" className={selectCls} value={form.carrier} aria-invalid={!!errors.carrier} onChange={e => edit({ carrier: e.target.value })}>
            <option value="" disabled>Choose the courier you used…</option>
            {OPTIONS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
          {errors.carrier && <p role="alert" className="text-[12px] text-error mt-1">{errors.carrier}</p>}
        </div>
        {form.carrier === OTHER_CARRIER && (
          <Input label="Courier name *" value={form.otherName} maxLength={60} onChange={e => edit({ otherName: e.target.value })} error={errors.otherName} />
        )}
        <Input label="Tracking number *" value={form.number} maxLength={60} onChange={e => edit({ number: e.target.value })} placeholder="e.g. LE123456789PK" error={errors.number} />
        <Input label="Note for the seller (optional)" value={form.note} maxLength={300} onChange={e => edit({ note: e.target.value })} error={errors.note} />
        {apiError && <p role="alert" className="text-[12px] text-error">{apiError}</p>}
      </div>
    </Modal>
  );
}

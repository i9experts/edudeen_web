import { useState } from 'react';
import { Flag, CheckCircle } from 'lucide-react';
import { Modal } from '@/components/comman/ui/Modal';
import { Button } from '@/components/comman/ui/Button';
import { useAuthGate } from '@/contexts/AuthGateContext';
import { apiReportProduct, PRODUCT_REPORT_REASONS, type ProductReportReason } from '@/api/services/productReport';

const MIN_NOTE = 10;
const MAX_NOTE = 500;

function ReportModal({ productId, onClose }: { productId: string; onClose: () => void }) {
  const [reason, setReason] = useState<ProductReportReason | ''>('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  async function submit() {
    if (busy) return;
    if (!reason) { setError('Choose a reason.'); return; }
    if (note.trim().length < MIN_NOTE) { setError('Please describe the problem (at least 10 characters).'); return; }
    setBusy(true); setError('');
    try {
      await apiReportProduct(productId, reason, note.trim());
      setDone(true);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'Could not send your report. Please try again.');
    } finally { setBusy(false); }
  }

  return (
    <Modal
      title="Report this resource"
      onClose={onClose}
      mobileSheet
      footer={done ? (
        <Button variant="primary" className="min-h-[44px]" onClick={onClose}>Close</Button>
      ) : (
        <>
          <Button variant="ghost" className="min-h-[44px]" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="danger" className="min-h-[44px]" onClick={submit} loading={busy}>Send report</Button>
        </>
      )}
    >
      {done ? (
        <div className="flex flex-col items-center gap-2 py-3 text-center" role="status">
          <CheckCircle size={32} className="text-success" />
          <p className="m-0 text-[14px] font-semibold text-charcoal">Thank you. Your report was sent.</p>
          <p className="m-0 text-[12.5px] text-slate">The Edudeen team will review this resource.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="m-0 text-[12.5px] text-slate">Tell us what is wrong. The resource stays available until Edudeen decides.</p>
          <fieldset className="flex flex-col gap-1 border-0 p-0 m-0">
            <legend className="sr-only">Reason</legend>
            {PRODUCT_REPORT_REASONS.map(r => (
              <label key={r.code} className="flex items-center gap-2 text-[13px] text-charcoal cursor-pointer min-h-[44px]">
                <input type="radio" name="product-report-reason" checked={reason === r.code} onChange={() => { setReason(r.code); setError(''); }} />
                <span>{r.label}</span>
              </label>
            ))}
          </fieldset>
          <div>
            <textarea
              value={note}
              onChange={e => { setNote(e.target.value.slice(0, MAX_NOTE)); setError(''); }}
              rows={4}
              maxLength={MAX_NOTE}
              aria-label="Details"
              placeholder="Describe the problem (10 to 500 characters)"
              className="w-full border border-bone rounded-lg px-3 py-2 text-[13px] text-charcoal outline-none box-border focus:border-brand-royal resize-y"
            />
            <p className="m-0 mt-0.5 text-[12px] text-slate text-end">{note.length}/{MAX_NOTE}</p>
          </div>
          {error && <p role="alert" className="m-0 text-[12px] text-error">{error}</p>}
        </div>
      )}
    </Modal>
  );
}

/** Small "Report this resource" text button for the product page. Signed-out visitors get the sign-in prompt first. */
export function ReportResourceButton({ productId }: { productId: string }) {
  const { requireAuth } = useAuthGate();
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => { requireAuth(() => setOpen(true), 'Sign in to report this resource.'); }}
        className="flex items-center justify-center gap-[6px] min-h-[44px] sm:min-h-0 py-2 text-[12px] text-slate hover:text-error transition-colors cursor-pointer bg-transparent border-none"
      >
        <Flag size={12} />
        Report this resource
      </button>
      {open && <ReportModal productId={productId} onClose={() => setOpen(false)} />}
    </>
  );
}

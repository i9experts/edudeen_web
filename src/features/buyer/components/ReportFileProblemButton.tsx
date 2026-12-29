import { useState } from 'react';
import { CheckCircle, FileWarning } from 'lucide-react';
import { Modal } from '@/components/comman/ui/Modal';
import { Button } from '@/components/comman/ui/Button';
import { apiReportFileProblem, FILE_PROBLEM_REASONS, type FileProblemReason } from '@/api/services/productReport';

const MIN_NOTE = 10;
const MAX_NOTE = 500;

function FileProblemModal({ productId, onClose }: { productId: string; onClose: () => void }) {
  const [reason, setReason] = useState<FileProblemReason | ''>('');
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
      await apiReportFileProblem(productId, reason, note.trim());
      setDone(true);
    } catch (err) {
      setError(err instanceof Error && err.message ? err.message : 'Could not send your report. Please try again.');
    } finally { setBusy(false); }
  }

  return (
    <Modal
      title="Report a file problem"
      onClose={onClose}
      mobileSheet
      footer={done ? (
        <Button variant="primary" className="min-h-[44px]" onClick={onClose}>Close</Button>
      ) : (
        <>
          <Button variant="ghost" className="min-h-[44px]" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="primary" className="min-h-[44px]" onClick={submit} loading={busy}>Send report</Button>
        </>
      )}
    >
      {done ? (
        <div className="flex flex-col items-center gap-2 py-3 text-center" role="status">
          <CheckCircle size={32} className="text-success" />
          <p className="m-0 text-[14px] font-semibold text-charcoal">Thank you. The seller and Edudeen have been told.</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <p className="m-0 text-[12.5px] text-slate">The seller and the Edudeen team will be told. This does not change your order or payment.</p>
          <fieldset className="flex flex-col gap-1 border-0 p-0 m-0">
            <legend className="sr-only">Reason</legend>
            {FILE_PROBLEM_REASONS.map(r => (
              <label key={r.code} className="flex items-center gap-2 text-[13px] text-charcoal cursor-pointer min-h-[44px]">
                <input type="radio" name="file-problem-reason" checked={reason === r.code} onChange={() => { setReason(r.code); setError(''); }} />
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

/** My Library: "Report a file problem" under a downloaded resource. */
export function ReportFileProblemButton({ productId }: { productId: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-0 py-1 text-[12px] text-slate hover:text-error transition-colors cursor-pointer bg-transparent border-none px-0"
      >
        <FileWarning size={13} />
        Report a file problem
      </button>
      {open && <FileProblemModal productId={productId} onClose={() => setOpen(false)} />}
    </>
  );
}

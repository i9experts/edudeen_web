import { useRef, useState } from 'react';
import { PackageCheck, PackageX } from 'lucide-react';
import { Button, Modal, Textarea } from '@/components/comman/ui';
import { useToast } from '@/contexts/ToastContext';
import { apiConfirmReceived, apiReportNotReceived, type OrderStoreGroup } from '@/api/services/orders';
import { localeDate } from '@/utils/localeTime';

const MIN = 10;
const MAX = 500;

/**
 * "Did your package arrive?" for ONE delivered package. Whether to show the buttons comes from the API
 * (canConfirmReceived / canReportNotReceived), so the web never guesses the rule. Record only: it changes
 * no order status and moves no money.
 */
export function DeliveryFeedback({
  orderId, pkg, onChanged, title,
}: {
  orderId: string;
  pkg: Pick<OrderStoreGroup, 'storeId' | 'canConfirmReceived' | 'canReportNotReceived' | 'buyerConfirmedAt' | 'notReceivedAt' | 'notReceivedOpen' | 'autoCompleteAt'>;
  onChanged: () => void;
  /** Shown when the order has several packages ("Package 1 of 2"). */
  title?: string;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const guard = useRef(false); // a double tap sends one request

  const canConfirm = !!pkg.canConfirmReceived;
  const canReport = !!pkg.canReportNotReceived;
  if (!canConfirm && !canReport && !pkg.buyerConfirmedAt && !pkg.notReceivedOpen) return null;

  const confirm = async () => {
    if (guard.current) return;
    guard.current = true; setBusy(true);
    try {
      const res = await apiConfirmReceived(orderId, pkg.storeId);
      toast.success(res?.data?.completed ? 'Thanks! Your order is complete' : 'Thanks for confirming');
      onChanged();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save your answer. Please try again.');
    } finally { guard.current = false; setBusy(false); }
  };

  const submitReport = async () => {
    const text = reason.trim();
    if (text.length < MIN) { setError(`Please tell us what happened (at least ${MIN} characters).`); return; }
    if (guard.current) return;
    guard.current = true; setBusy(true); setError('');
    try {
      await apiReportNotReceived(orderId, { storeId: pkg.storeId, reason: text });
      toast.success('We have told the seller and the Edudeen team');
      setOpen(false); setReason('');
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send your report. Please try again.');
    } finally { guard.current = false; setBusy(false); }
  };

  return (
    <div className="mt-4 pt-3 border-t border-bone">
      {title && <p className="text-[12px] font-bold uppercase tracking-[0.08em] text-slate mb-2">{title}</p>}

      {pkg.notReceivedOpen ? (
        <div className="rounded-[10px] border border-[#FDDFA0] bg-[#FFF4DC] px-3 py-3" role="status">
          <p className="text-[13px] font-semibold text-[#B36200]">You reported that this package did not arrive</p>
          <p className="text-[12.5px] text-[#8A5200] mt-0.5">
            {pkg.notReceivedAt ? <><span>Reported on</span> <span>{localeDate(new Date(pkg.notReceivedAt), { dateStyle: 'medium' })}.</span>{' '}</> : null}
            <span>The seller and the Edudeen team have been told.</span>
          </p>
          {canConfirm && (
            <Button size="sm" variant="outline" className="mt-2 min-h-[44px] sm:min-h-0" onClick={confirm} loading={busy}>
              <PackageCheck size={14} /> It arrived
            </Button>
          )}
        </div>
      ) : pkg.buyerConfirmedAt ? (
        <p className="text-[12.5px] text-[#1A6B35] inline-flex items-center gap-1.5" role="status">
          <PackageCheck size={14} /> <span>You confirmed receipt on</span> <span>{localeDate(new Date(pkg.buyerConfirmedAt), { dateStyle: 'medium' })}</span>
        </p>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[13px] font-semibold text-carbon w-full sm:w-auto sm:me-2">Did your package arrive?</p>
          {canConfirm && (
            <Button size="sm" className="min-h-[44px] sm:min-h-0" onClick={confirm} loading={busy}>
              <PackageCheck size={14} /> Yes, I received it
            </Button>
          )}
          {canReport && (
            <Button size="sm" variant="outline" className="min-h-[44px] sm:min-h-0" onClick={() => { setError(''); setOpen(true); }} disabled={busy}>
              <PackageX size={14} /> Not received
            </Button>
          )}
          {canConfirm && pkg.autoCompleteAt && (
            <p className="text-[12px] text-slate w-full">
              <span>If you do nothing, this order completes on</span>{' '}
              <span>{localeDate(new Date(pkg.autoCompleteAt), { dateStyle: 'medium' })}</span>
            </p>
          )}
        </div>
      )}

      {open && (
        <Modal
          title="Package not received"
          onClose={() => { if (!busy) setOpen(false); }}
          footer={
            <>
              <Button variant="outline" onClick={() => setOpen(false)} disabled={busy}>Cancel</Button>
              <Button onClick={submitReport} loading={busy}>Send report</Button>
            </>
          }
        >
          <p className="text-[13px] text-slate mb-3">
            Tell us what happened. The seller and the Edudeen team will look into it. This does not cancel or refund your order by itself.
          </p>
          <Textarea
            label="What happened?"
            rows={4}
            maxLength={MAX}
            placeholder="For example: the courier marked it delivered but nobody came."
            value={reason}
            onChange={e => { setReason(e.target.value); setError(''); }}
          />
          <p className="text-[12px] text-slate mt-1">{reason.trim().length}/{MAX}</p>
          {error && <p className="text-[12px] text-error mt-2" role="alert">{error}</p>}
        </Modal>
      )}
    </div>
  );
}

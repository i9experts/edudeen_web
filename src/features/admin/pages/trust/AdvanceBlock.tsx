import { useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { Button, Input, Select } from '@/components/comman/ui';
import { useToast } from '@/contexts/ToastContext';
import { localeDateTime } from '@/utils/localeTime';
import {
  ADVANCE_STATUS_LABEL, apiAdvanceConfirm, apiAdvanceProofUrl, apiAdvanceRefunded, apiAdvanceRejectProof, apiAdvanceWaive, type AdminAdvance,
} from '@/api/services/trust';
import { Card } from '../growth/shared';

const OUTCOME: Record<string, string> = { applied: 'Settled with the package', refunded: 'Refunded', refund_due: 'To refund by hand', kept: 'Kept (parcel refused)' };

/** The advance on a held order: status, receipt check, confirm / waive, and manual refunds. */
export function AdvanceBlock({ adv, canManage, onChanged }: { adv: AdminAdvance; canManage: boolean; onChanged: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState('');
  const [text, setText] = useState('');
  const [method, setMethod] = useState('bank');
  const money = (n: number) => `${adv.currency} ${n.toLocaleString('en-US')}`;
  const refundDue = adv.packages.filter(p => p.outcome === 'refund_due').reduce((s, p) => s + p.amount, 0);
  const waiting = adv.status === 'requested' || adv.status === 'proof_submitted';

  const run = async (key: string, fn: () => Promise<unknown>, ok: string) => {
    setBusy(key);
    try { await fn(); toast.success(ok); setText(''); onChanged(); } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed'); } finally { setBusy(''); }
  };

  return (
    <Card title={`Advance: ${money(adv.amount)}`} subtitle={`${ADVANCE_STATUS_LABEL[adv.status]}${adv.status === 'requested' ? ` · due ${localeDateTime(new Date(adv.dueBy))}` : ''}${adv.paidAt ? ` · paid ${localeDateTime(new Date(adv.paidAt))}${adv.method ? ` by ${adv.method}` : ''}` : ''}`}>
      <p className="m-0 text-[12.5px] text-slate">Cash on delivery after the advance: {money(adv.onDelivery)}. Unpaid by the deadline, the order is cancelled automatically.</p>
      {adv.packages.some(p => p.outcome) && (
        <ul className="m-0 mt-2 ps-4 text-[12.5px] text-charcoal">
          {adv.packages.filter(p => p.outcome).map(p => <li key={p.sellerOrderId}>{money(p.amount)}: {OUTCOME[p.outcome as string] ?? p.outcome}</li>)}
        </ul>
      )}
      {adv.hasProof && (
        <button type="button" className="mt-2 inline-flex items-center gap-1 bg-transparent border-0 p-0 text-[13px] font-semibold text-brand-royal cursor-pointer"
          onClick={async () => { try { window.open((await apiAdvanceProofUrl(adv._id)).data.url, '_blank', 'noopener'); } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not open'); } }}>
          Open the bank receipt <ExternalLink size={12} aria-hidden />
        </button>
      )}
      {adv.proof?.reference && <p className="m-0 mt-1 text-[12.5px]">Transaction ID: <b>{adv.proof.reference}</b></p>}

      {canManage && waiting && (
        <div className="mt-3 flex flex-col gap-2">
          <Input label={adv.status === 'proof_submitted' ? 'Note, or what is wrong with the receipt' : 'Note'} value={text} maxLength={300} onChange={e => setText(e.target.value)} />
          <div className="flex flex-wrap items-end gap-2">
            {adv.status === 'proof_submitted' ? (
              <>
                <Button size="sm" loading={busy === 'ok'} onClick={() => run('ok', () => apiAdvanceConfirm(adv._id, { note: text }), 'Advance confirmed: the order is released')}>Receipt is correct</Button>
                <Button size="sm" variant="outline" loading={busy === 'no'} disabled={!text.trim()} onClick={() => run('no', () => apiAdvanceRejectProof(adv._id, text), 'The buyer was asked to send it again')}>Not received</Button>
              </>
            ) : (
              <>
                <div className="w-[150px]">
                  <Select label="Received by" value={method} onChange={e => setMethod(e.target.value)}>
                    <option value="bank">Bank transfer</option><option value="jazzcash">JazzCash</option><option value="easypaisa">Easypaisa</option><option value="cash">Cash</option>
                  </Select>
                </div>
                <Button size="sm" variant="outline" loading={busy === 'man'} onClick={() => run('man', () => apiAdvanceConfirm(adv._id, { method, note: text }), 'Advance recorded: the order is released')}>Record payment</Button>
              </>
            )}
            <Button size="sm" variant="ghost" loading={busy === 'waive'} onClick={() => run('waive', () => apiAdvanceWaive(adv._id, text), 'Released without an advance')}>Waive the advance</Button>
          </div>
        </div>
      )}

      {canManage && refundDue > 0 && (
        <div className="mt-3 rounded-lg border border-[#f1d9a3] bg-[#fff8ea] p-3 flex flex-wrap items-end gap-2">
          <p className="m-0 w-full text-[13px] font-semibold text-carbon">Send {money(refundDue)} back to the buyer ({adv.method}), then record it.</p>
          <div className="flex-1 min-w-[200px]"><Input label="Refund transaction ID" value={text} maxLength={120} onChange={e => setText(e.target.value)} /></div>
          <Button size="sm" loading={busy === 'ref'} disabled={!text.trim()} onClick={() => run('ref', () => apiAdvanceRefunded(adv._id, text), 'Refund recorded')}>Mark refunded</Button>
        </div>
      )}
    </Card>
  );
}

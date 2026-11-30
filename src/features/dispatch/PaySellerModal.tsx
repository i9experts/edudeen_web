import { useState } from 'react';
import { Modal } from '@/components/comman/ui/Modal';
import { Button } from '@/components/comman/ui/Button';
import { Input, Select } from '@/components/comman/ui/Input';
import { useToast } from '@/contexts/ToastContext';
import { apiPaySeller, apiRecoverFromSeller, type PickupPayment } from '@/api/services/dispatch';
import { fmtAmount } from './sellerPayUtils';

const errMsg = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

/**
 * "Pay seller" for goods picked up (bank transfer, office cash or online; partial allowed) or, with `recover`, money
 * back from an overpaid seller. With `settlementId` it pays that one order; without, the oldest due first.
 * Staff payments above the auto-approve amount wait for a second person.
 */
export function PaySellerModal({ storeId, storeName, currency, owed, settlementId, orderNumber, recover, onClose, onDone }: {
  storeId: string; storeName: string | null; currency: string; owed: number; settlementId?: string; orderNumber?: string | null;
  recover?: boolean; onClose: () => void; onDone: (p: PickupPayment) => void;
}) {
  const toast = useToast();
  const [method, setMethod] = useState<string>(recover ? 'wallet_deduction' : 'bank_transfer');
  const [amount, setAmount] = useState(String(owed));
  const [reference, setReference] = useState('');
  const [account, setAccount] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const needsRef = method === 'bank_transfer' || method === 'online';

  const submit = async () => {
    const n = Number(amount.replace(/,/g, ''));
    if (!(n > 0)) { toast.error('Enter an amount above 0.'); return; }
    if (n - owed > 0.005) { toast.error(`At most ${fmtAmount(owed, currency)}.`); return; }
    if (needsRef && !reference.trim()) { toast.error('Add the transfer or transaction reference.'); return; }
    setBusy(true);
    try {
      const common = { amount: n, reference: reference.trim() || undefined, account: account.trim() || undefined, note: note.trim() || undefined };
      const r = recover
        ? await apiRecoverFromSeller(storeId, { settlementId: settlementId as string, method: method as 'wallet_deduction', ...common })
        : await apiPaySeller(storeId, { method: method as 'bank_transfer', currency, settlementId, ...common });
      toast.success(r.data.status === 'pending' ? 'Recorded. It posts once someone else approves it.' : recover ? 'Recovery recorded.' : 'Payment recorded and posted.');
      onDone(r.data);
    } catch (e) { toast.error(errMsg(e, 'That did not work.')); } finally { setBusy(false); }
  };

  return (
    <Modal title={`${recover ? 'Recover from' : 'Pay'} ${storeName ?? 'the seller'}${orderNumber ? ` · #${orderNumber}` : ''}`} onClose={onClose} mobileSheet
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={() => void submit()} loading={busy}>{recover ? 'Record recovery' : 'Record payment'}</Button></>}>
      <div className="flex flex-col gap-3">
        <p className="m-0 text-[13px] text-graphite">
          {recover ? `The seller was overpaid ${fmtAmount(owed, currency)} for this order.` : `Edudeen owes ${fmtAmount(owed, currency)}${settlementId ? ' for this order' : ' for picked-up goods'}.`}
          {!recover && !settlementId && ' A part payment goes to the oldest due orders first.'}
        </p>
        <div className="grid grid-cols-2 gap-3">
          <Select label="How" value={method} onChange={e => setMethod(e.target.value)}>
            {recover && <option value="wallet_deduction">Deduct from the seller's wallet</option>}
            <option value="bank_transfer">Bank transfer</option>
            <option value="online">Online (JazzCash, Easypaisa, Raast)</option>
            <option value="cash">Cash (office)</option>
          </Select>
          <Input label={`Amount (${currency})`} inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} />
        </div>
        {method !== 'wallet_deduction' && (
          <div className="grid grid-cols-2 gap-3">
            <Input label={needsRef ? 'Reference' : 'Reference (optional)'} value={reference} onChange={e => setReference(e.target.value)} maxLength={120} />
            <Input label="Account code (optional)" placeholder={method === 'cash' ? '1000 Cash in hand' : '1010 Bank — main'} value={account} onChange={e => setAccount(e.target.value)} maxLength={4} />
          </div>
        )}
        <Input label="Note (optional)" value={note} onChange={e => setNote(e.target.value)} maxLength={300} />
      </div>
    </Modal>
  );
}

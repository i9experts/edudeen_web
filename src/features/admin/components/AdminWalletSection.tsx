import { useCallback, useEffect, useRef, useState } from 'react';
import { Wallet } from 'lucide-react';
import { Button, Input, Modal, Textarea } from '@/components/comman/ui';
import { useToast } from '@/contexts/ToastContext';
import {
  apiAdminCreditWallet, apiAdminGetWallet,
  type WalletBalance, type WalletCurrency, type WalletTxn,
} from '@/api/services/wallet';
import { formatPrice } from '@/utils/formatPrice';

const MAX: Record<WalletCurrency, number> = { PKR: 100000, USD: 500 };
const newKey = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `k-${Date.now()}-${Math.random().toString(36).slice(2)}`);

function CreditModal({ userId, onClose, onDone }: { userId: string; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [currency, setCurrency] = useState<WalletCurrency>('PKR');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const key = useRef(newKey()); // one key per opened dialog: a double click or retry can never credit twice
  const inFlight = useRef(false);

  const num = Number(amount);
  const amountError = amount === '' ? '' : !Number.isFinite(num) || num <= 0 ? 'Enter an amount above 0.' : num > MAX[currency] ? `Maximum is ${MAX[currency]} ${currency} at a time.` : '';
  const noteError = note.length > 0 && note.trim().length < 10 ? 'Write at least 10 characters so the reason is clear later.' : '';
  const ok = amount !== '' && !amountError && note.trim().length >= 10;

  const submit = async () => {
    if (!ok || inFlight.current) return;
    inFlight.current = true;
    setBusy(true);
    setError('');
    try {
      await apiAdminCreditWallet({ userId, currency, amount: num, note: note.trim() }, key.current);
      toast.success('Wallet credited');
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not credit the wallet.');
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  return (
    <Modal onClose={onClose} title="Credit buyer wallet" mobileSheet stacked>
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-[13px] font-medium text-carbon">
            Currency
            <select
              value={currency}
              onChange={e => setCurrency(e.target.value as WalletCurrency)}
              className="h-11 rounded-lg border border-bone bg-white px-3 text-[14px]"
            >
              <option value="PKR">PKR (Rs)</option>
              <option value="USD">USD ($)</option>
            </select>
          </label>
          <Input label="Amount" type="number" inputMode="decimal" min={0} step="any" value={amount} onChange={e => setAmount(e.target.value)} error={amountError} />
        </div>
        <Textarea label="Reason (kept in the audit log)" rows={3} maxLength={300} value={note} onChange={e => setNote(e.target.value)} error={noteError} />
        <p className="text-[12px] text-slate m-0">The buyer can spend this on any order in the same currency. It cannot be paid out as cash.</p>
        {error && <p className="text-[12.5px] text-error m-0" role="alert">{error}</p>}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button variant="primary" onClick={submit} disabled={!ok} loading={busy}>Credit wallet</Button>
        </div>
      </div>
    </Modal>
  );
}

/** Buyer accounts: wallet balances + last movements, and a "Credit wallet" action (asks the admin password). */
export function AdminWalletSection({ userId }: { userId: string }) {
  const [balances, setBalances] = useState<WalletBalance[] | null>(null);
  const [recent, setRecent] = useState<WalletTxn[]>([]);
  const [error, setError] = useState('');
  const [open, setOpen] = useState(false);

  const load = useCallback(() => {
    setError('');
    apiAdminGetWallet(userId)
      .then(r => { setBalances(r.data.balances); setRecent(r.data.transactions.slice(0, 5)); })
      .catch(e => { setBalances([]); setError(e instanceof Error ? e.message : 'Could not load the wallet.'); });
  }, [userId]);
  useEffect(() => { setBalances(null); load(); }, [load]);

  return (
    <div className="col-span-2 rounded-xl border border-bone bg-cream/60 p-3">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <p className="text-[13px] font-semibold text-carbon flex items-center gap-1.5 m-0"><Wallet size={14} className="text-brand-royal" aria-hidden /> Wallet</p>
        <Button size="xs" variant="primary" onClick={() => setOpen(true)}>Credit wallet</Button>
      </div>
      {balances === null ? (
        <p className="text-[12px] text-slate mt-1.5 mb-0">Checking…</p>
      ) : (
        <p className="text-[13px] text-carbon mt-1.5 mb-0">
          {balances.length ? balances.map(b => formatPrice(b.balance, b.currency)).join('  ·  ') : 'No balance'}
        </p>
      )}
      {recent.length > 0 && (
        <ul className="list-none m-0 mt-2 p-0 text-[12px] text-slate flex flex-col gap-0.5">
          {recent.map(t => (
            <li key={t.id} className="flex justify-between gap-2">
              <span className="truncate">{t.note ?? t.type.replace(/_/g, ' ')}</span>
              <span className="shrink-0">{t.amount > 0 ? '+' : '−'}{formatPrice(Math.abs(t.amount), t.currency)}</span>
            </li>
          ))}
        </ul>
      )}
      {error && (
        <p role="alert" className="text-[12px] text-error mt-1 mb-0">
          {error}{' '}
          <button type="button" onClick={load} className="underline bg-transparent border-0 p-0 text-error cursor-pointer text-[12px]">Retry</button>
        </p>
      )}
      {open && <CreditModal userId={userId} onClose={() => setOpen(false)} onDone={() => { setOpen(false); setBalances(null); load(); }} />}
    </div>
  );
}

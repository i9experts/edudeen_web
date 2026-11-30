import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/comman/ui/Button';
import { Input, Select } from '@/components/comman/ui/Input';
import { useToast } from '@/contexts/ToastContext';
import { apiSaveSellerTerms, apiSellerTerms, type SellerPayMethod, type SellerTerms } from '@/api/services/dispatch';
import { PAY_METHOD_LABEL, parseCreditLimit } from './sellerPayUtils';

const errMsg = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);
const METHODS: SellerPayMethod[] = ['wallet', 'credit', 'cash', 'bank_transfer', 'online'];

/** Stores drawer: how this seller is paid for goods Edudeen picks up (default method, credit limit, terms). Hidden
 *  for roles that cannot see seller credit. */
export function SellerPayTermsSection({ storeId, currency }: { storeId: string; currency?: string | null }) {
  const toast = useToast();
  const [terms, setTerms] = useState<SellerTerms | null>(null);
  const [hidden, setHidden] = useState(false);
  const [method, setMethod] = useState<SellerPayMethod>('wallet');
  const [limit, setLimit] = useState('');
  const [days, setDays] = useState('15');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    apiSellerTerms(storeId)
      .then(t => { setTerms(t); setMethod(t.defaultMethod); setLimit(t.creditLimit === null ? '' : String(t.creditLimit)); setDays(String(t.termsDays)); })
      .catch(() => setHidden(true));
  }, [storeId]);
  if (hidden) return null;

  const save = async () => {
    const l = parseCreditLimit(limit);
    if (l.error) { toast.error(l.error); return; }
    const d = Number(days);
    if (!Number.isInteger(d) || d < 0 || d > 180) { toast.error('Credit terms are 0 to 180 days.'); return; }
    setBusy(true);
    try {
      const r = await apiSaveSellerTerms(storeId, { defaultMethod: method, creditLimit: l.value, termsDays: d });
      setTerms(r.data);
      toast.success('Seller payment terms saved.');
    } catch (e) { toast.error(errMsg(e, 'Could not save.')); } finally { setBusy(false); }
  };

  return (
    <section className="rounded-xl border border-bone p-4 flex flex-col gap-3">
      <h3 className="m-0 text-[14px] font-bold text-carbon">Seller payment at pickup</h3>
      <p className="m-0 text-[12px] text-slate">
        How the seller is paid for goods Edudeen picks up: their share is the sale minus the commission. The dispatch team can change it per order when assigning the pickup.
        Seller wallet = today's way (credited to the wallet, paid by payouts).
      </p>
      {!terms ? <p className="m-0 text-slate">Loading…</p> : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select label="Default method" value={method} onChange={e => setMethod(e.target.value as SellerPayMethod)}>
              {METHODS.map(m => <option key={m} value={m}>{PAY_METHOD_LABEL[m]}</option>)}
            </Select>
            <Input label={`Credit limit${currency ? ` (${currency})` : ''}`} inputMode="decimal" placeholder="No limit" value={limit} onChange={e => setLimit(e.target.value)} />
            <Input label="Credit terms (days)" type="number" min={0} max={180} value={days} onChange={e => setDays(e.target.value)} />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button size="sm" onClick={() => void save()} loading={busy}>Save</Button>
            <Link to={`/admin/seller-credit?store=${storeId}`} className="text-[12px] text-brand-royal no-underline hover:underline">Statement and payments</Link>
          </div>
        </>
      )}
    </section>
  );
}

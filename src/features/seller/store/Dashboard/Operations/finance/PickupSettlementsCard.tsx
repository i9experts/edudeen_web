import { useEffect, useState } from 'react';
import { clsx } from 'clsx';
import { HandCoins } from 'lucide-react';
import { apiSellerSettlements, type SellerSettlementsView } from '@/api/services/dispatch';
import { dueText, fmtAmount } from '@/features/dispatch/sellerPayUtils';

const day = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : '—');
const STATUS: Record<string, { label: string; cls: string }> = {
  planned: { label: 'At pickup', cls: 'bg-cream text-graphite' },
  open: { label: 'Owed to you', cls: 'bg-warning-bg text-warning-text' },
  paid: { label: 'Paid', cls: 'bg-success-bg text-success' },
  overpaid: { label: 'Overpaid', cls: 'bg-error-bg text-error' },
};

/**
 * Earnings: orders Edudeen picked up and paid for directly (credit, cash by rider, bank or online) instead of through
 * the wallet — they are not part of the balance or payouts — and what Edudeen still owes. Hidden when there are none.
 */
export function PickupSettlementsCard({ storeId }: { storeId: string }) {
  const [v, setV] = useState<SellerSettlementsView | null>(null);
  const [now] = useState(() => Date.now());
  useEffect(() => { apiSellerSettlements(storeId).then(r => setV(r.data)).catch(() => setV(null)); }, [storeId]);
  if (!v || v.settlements.length === 0) return null;
  return (
    <section className="rounded-xl border border-bone bg-white p-4 flex flex-col gap-3">
      <div className="flex items-start gap-2">
        <HandCoins size={18} className="text-brand-orange shrink-0 mt-0.5" />
        <div>
          <h2 className="m-0 text-[15px] font-bold text-carbon">Paid at pickup</h2>
          <p className="m-0 text-[12.5px] text-slate">Edudeen pays you for these orders directly (your share: the sale minus commission). They are not added to your balance or payouts.</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {v.totals.map(t => (
          <div key={t.currency} className="rounded-lg bg-cream px-3 py-2">
            <p className="m-0 text-[11.5px] text-slate">Edudeen owes you</p>
            <p className="m-0 text-[17px] font-bold tabular-nums text-carbon">{fmtAmount(t.owed, t.currency)}</p>
            {t.overdue > 0 && <p className="m-0 text-[11.5px] text-error font-semibold">{fmtAmount(t.overdue, t.currency)} past due</p>}
            {t.overpaid > 0 && <p className="m-0 text-[11.5px] text-warning-text">{fmtAmount(t.overpaid, t.currency)} paid for cancelled orders</p>}
          </div>
        ))}
      </div>
      <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
        {v.settlements.slice(0, 20).map(s => {
          const st = STATUS[s.status] ?? STATUS.open;
          const due = s.status === 'open' ? dueText(s.dueAt, now) : null;
          return (
            <li key={s.id} className="flex flex-wrap items-center gap-2 text-[13px] border-t border-bone pt-1.5">
              <span className="flex-1 min-w-[200px]">
                <strong className="text-carbon">#{s.orderNumber ?? '—'}</strong> · {s.methodLabel}
                <span className="block text-[11.5px] text-slate">{fmtAmount(s.itemsTotal, s.currency)} − commission {fmtAmount(s.commission, s.currency)} = {fmtAmount(s.owed, s.currency)} · paid {fmtAmount(s.paidAmount, s.currency)} · picked up {day(s.pickedUpAt)}{due ? ` · ${due.text}` : ''}</span>
              </span>
              <span className={clsx('rounded-full px-2 py-0.5 text-[11px] font-semibold', st.cls, due?.overdue && 'bg-error-bg text-error')}>{st.label}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

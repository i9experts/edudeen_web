import { Link } from 'react-router-dom';
import { useLoad } from '@/features/admin/pages/premium/useLoad';
import { apiPostexPayouts } from '@/api/services/postex';

const pkr = (n: number) => `Rs ${Math.round(n || 0).toLocaleString()}`;

/** One line for Accounting → COD remittances: what PostEx still owes. Hidden when it cannot load. */
export function PostexPayoutStrip() {
  const p = useLoad(() => apiPostexPayouts(60).then(r => r.data.totals), []);
  const t = p.data;
  if (!t || !t.parcels) return null;
  return (
    <Link to="/admin/postex?tab=payouts" className="no-underline">
      <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border px-4 py-2.5 text-[12.5px] ${t.overdue ? 'border-error/30 bg-error-bg' : 'border-bone bg-white'}`}>
        <b className="text-carbon">PostEx COD (last 60 days)</b>
        <span className="text-success">Paid {pkr(t.settledPKR)}</span>
        <span className="text-carbon">Not paid yet {pkr(t.unpaidPKR)}</span>
        {t.overdue > 0 && <span className="text-error font-semibold">{t.overdue} overdue ({pkr(t.overduePKR)})</span>}
        <span className="text-brand-orange ms-auto">See parcels →</span>
      </div>
    </Link>
  );
}

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Clock, ShieldCheck } from 'lucide-react';
import { formatPrice } from '@/utils/formatPrice';
import { apiGetAdvance, type CodAdvanceSummary } from '@/api/services/trust';

/** "Pay the advance to confirm" prompt on the order success and order detail pages (risky cash-on-delivery orders). */
export function AdvanceDueCard({ orderId, orderNumber, advance }: { orderId: string; orderNumber?: string | number; advance: CodAdvanceSummary | null | undefined }) {
  if (!advance || !['requested', 'proof_submitted', 'paid'].includes(advance.status)) return null;
  if (advance.status === 'paid') {
    return (
      <div className="rounded-[10px] border border-[#a3d9b5] bg-[#e3f4ea] px-4 py-3 text-[13px] text-[#1a6b35] flex items-center gap-2">
        <ShieldCheck size={15} aria-hidden />Advance of {formatPrice(advance.amount, advance.currency)} received{orderNumber ? ` for order #${String(orderNumber).replace(/^#/, '')}` : ''}. Pay the rest in cash on delivery.
      </div>
    );
  }
  const due = new Date(advance.dueBy);
  const offer = advance.purpose === 'delivery_offer';
  const checking = advance.status === 'proof_submitted';
  return (
    <div className="rounded-[10px] border border-[#f1d9a3] bg-[#fff8ea] px-4 py-3.5 flex flex-wrap items-center gap-3" role="status">
      <div className="flex-1 min-w-[220px]">
        <p className="m-0 text-[14px] font-bold text-carbon">
          {checking ? 'We are checking your bank transfer' : offer
            ? `Pay ${formatPrice(advance.amount, advance.currency)} now for free delivery`
            : `Pay ${formatPrice(advance.amount, advance.currency)} to confirm${orderNumber ? ` order #${String(orderNumber).replace(/^#/, '')}` : ' your order'}`}
        </p>
        <p className="m-0 mt-0.5 text-[12.5px] text-charcoal flex items-center gap-1">
          <Clock size={12} aria-hidden />
          {checking
            ? 'Your order is released as soon as the transfer is confirmed.'
            : offer
              ? `Pay by ${due.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })} to keep free delivery. You pay the rest in cash on delivery.`
              : `Pay by ${due.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}, or the order is cancelled. You pay the rest in cash on delivery.`}
        </p>
      </div>
      {!checking && (
        <Link to={`/pay-advance/${orderId}`} className="inline-flex items-center rounded-lg bg-brand-orange px-4 py-2 text-[13px] font-bold text-white no-underline hover:opacity-90">
          Pay the advance
        </Link>
      )}
    </div>
  );
}

/** Order success page: the placed-order snapshot predates the advance, so ask for it (no advance = renders nothing). */
export function AdvanceDueLoader({ orderId, orderNumber }: { orderId: string; orderNumber?: string | number }) {
  const [adv, setAdv] = useState<CodAdvanceSummary | null>(null);
  useEffect(() => {
    let alive = true;
    apiGetAdvance(orderId)
      .then(r => { if (alive && r.data) setAdv({ advanceId: r.data._id, status: r.data.status, amount: r.data.amount, currency: r.data.currency, dueBy: r.data.dueBy, paidAt: r.data.paidAt, purpose: r.data.purpose }); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [orderId]);
  return <AdvanceDueCard orderId={orderId} orderNumber={orderNumber} advance={adv} />;
}

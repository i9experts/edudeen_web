import { PauseCircle } from 'lucide-react';
import type { SellerOrderHold } from '@/api/services/product';

/** Edudeen is checking this order: shown on the seller's order row and detail; shipping is blocked until released. */
export function OrderHoldBanner({ hold, compact = false }: { hold: SellerOrderHold | null | undefined; compact?: boolean }) {
  if (!hold) return null;
  if (compact) {
    return (
      <span title={hold.note ?? 'Edudeen is checking this order. Do not ship it yet.'}
        className="inline-flex items-center gap-1 rounded-full bg-warning/10 text-warning text-[11px] font-semibold px-2 py-0.5">
        <PauseCircle size={11} /> On hold — don't ship
      </span>
    );
  }
  return (
    <section role="alert" className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/10 px-3 py-2 text-[13px]">
      <PauseCircle size={16} className="text-warning shrink-0 mt-px" />
      <div>
        <p className="font-semibold text-carbon m-0">On hold by Edudeen — don't ship this order</p>
        <p className="text-charcoal m-0">{hold.note || 'Edudeen is checking this order. You will be notified when you can ship it.'}</p>
        <p className="text-[11.5px] text-slate m-0">Since {new Date(hold.since).toLocaleString('en-PK', { dateStyle: 'medium', timeStyle: 'short' })}. Shipping and courier booking are paused until it is released.</p>
      </div>
    </section>
  );
}

import { Clock, MapPin, Phone, Store } from 'lucide-react';
import { clsx } from 'clsx';

export interface PickupPointView {
  name: string;
  address?: string;
  city?: string;
  phone?: string;
  hours?: string;
  /** tcs | leopards | postex for a courier office; absent for Edudeen partner points and older orders. */
  courier?: string | null;
}

const COURIER_NAME: Record<string, string> = { tcs: 'TCS', leopards: 'Leopards', postex: 'PostEx' };

/** True for an order that is collected from a pickup point (older orders have no deliveryType = home delivery). */
export const isPickupOrder = (o: { deliveryType?: string | null } | null | undefined) => o?.deliveryType === 'pickup';

/**
 * "Collect from <point>" box for buyer order pages (list, detail, success) and the invoice.
 * `compact` = one short line for order list rows.
 */
export function PickupCollectFrom({ point, compact, className }: { point: PickupPointView | null | undefined; compact?: boolean; className?: string }) {
  if (!point?.name) return null;
  const addr = [point.address, point.city].filter(Boolean).join(', ');
  if (compact) {
    return (
      <p className={clsx('flex items-center gap-1.5 text-[12px] text-slate m-0', className)}>
        <Store size={12} className="shrink-0" />
        <span><span>Collect from </span><span translate="no" className="font-medium text-carbon">{point.name}</span></span>
      </p>
    );
  }
  return (
    <div className={clsx('rounded-[10px] border border-bone bg-cream px-4 py-3 text-[12.5px]', className)}>
      <p className="flex items-center gap-1.5 font-semibold text-carbon m-0"><Store size={14} className="text-brand-orange shrink-0" /><span>Collect from</span> <span translate="no">{point.name}</span>{point.courier && COURIER_NAME[point.courier] && <span translate="no" className="text-[11px] font-bold px-1.5 py-[1px] rounded bg-[#eaf2f8] text-brand-royal">{COURIER_NAME[point.courier]}</span>}</p>
      {addr && <p className="flex items-start gap-1.5 text-carbon mt-1.5 mb-0"><MapPin size={12} className="text-slate mt-[2px] shrink-0" /><span translate="no">{addr}</span></p>}
      {point.hours && <p className="flex items-start gap-1.5 text-slate mt-1 mb-0"><Clock size={12} className="mt-[2px] shrink-0" /><span translate="no">{point.hours}</span></p>}
      {point.phone && <p className="flex items-start gap-1.5 text-slate mt-1 mb-0"><Phone size={12} className="mt-[2px] shrink-0" /><span translate="no">{point.phone}</span></p>}
      <p className="text-slate mt-2 mb-0"><span>When your parcel is ready you get a 6-digit pickup code. Show it when you collect.</span></p>
    </div>
  );
}

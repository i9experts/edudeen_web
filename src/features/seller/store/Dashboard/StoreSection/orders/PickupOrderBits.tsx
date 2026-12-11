import { Clock, MapPin, Phone, Store } from 'lucide-react';

interface Point { name?: string; address?: string; city?: string; phone?: string; hours?: string }

/** Small "Pickup point" tag for order list rows. */
export function PickupOrderChip({ deliveryType, point }: { deliveryType?: string | null; point?: { name?: string; city?: string } | null }) {
  if (deliveryType !== 'pickup') return null;
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full border border-[#c9d8ea] bg-[#eef4fb] px-2 py-[2px] text-[12px] font-semibold text-[#1f4f82] whitespace-nowrap"
      title={point?.name ? `Ship to pickup point: ${point.name}${point.city ? `, ${point.city}` : ''}` : undefined}
    >
      <Store size={11} aria-hidden /> <span>Pickup point</span>
    </span>
  );
}

/** Order detail banner: ship the parcel to the point (no buyer home address on these orders). */
export function PickupOrderBanner({ point, buyerName, buyerPhone }: { point?: Point | null; buyerName?: string | null; buyerPhone?: string | null }) {
  return (
    <div role="note" className="rounded-[10px] border border-[#c9d8ea] bg-[#eef4fb] px-3 py-2.5 text-[12.5px] text-carbon">
      <p className="m-0 flex items-center gap-1.5 font-bold text-[#1f4f82]"><Store size={14} aria-hidden /> <span>Pickup point order — ship to:</span></p>
      {point?.name && <p className="m-0 mt-1 font-semibold" translate="no">{point.name}</p>}
      {(point?.address || point?.city) && (
        <p className="m-0 mt-0.5 flex items-start gap-1.5"><MapPin size={12} className="mt-[2px] shrink-0 text-slate" aria-hidden /><span translate="no">{[point?.address, point?.city].filter(Boolean).join(', ')}</span></p>
      )}
      {point?.hours && <p className="m-0 mt-0.5 flex items-start gap-1.5 text-slate"><Clock size={12} className="mt-[2px] shrink-0" aria-hidden /><span translate="no">{point.hours}</span></p>}
      {point?.phone && <p className="m-0 mt-0.5 flex items-start gap-1.5 text-slate"><Phone size={12} className="mt-[2px] shrink-0" aria-hidden /><span translate="no">{point.phone}</span></p>}
      {(buyerName || buyerPhone) && (
        <p className="m-0 mt-1.5 text-slate"><span>Collected by </span><span translate="no">{[buyerName, buyerPhone].filter(Boolean).join(' · ')}</span></p>
      )}
    </div>
  );
}

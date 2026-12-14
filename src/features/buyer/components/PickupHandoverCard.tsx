import { KeyRound, MapPin, PackageCheck } from 'lucide-react';
import type { OrderStoreGroup } from '@/api/services/orders';
import { localeDate } from '@/utils/localeTime';

type Point = { name?: string; address?: string; city?: string; hours?: string } | null | undefined;

const day = (iso?: string | null) => (iso ? localeDate(new Date(iso), { dateStyle: 'medium' }) : '');

/**
 * Where the parcel is waiting and the 6-digit collection code. The API sends the code only while the parcel
 * is ready, only to its buyer. Shows nothing until the parcel reached the point.
 */
export function PickupHandoverCard({ pkg, point, title }: { pkg: Pick<OrderStoreGroup, 'pickup'>; point: Point; title?: string }) {
  const p = pkg.pickup;
  if (!p || p.state === 'none') return null;

  return (
    <div className="mt-4 pt-3 border-t border-bone">
      {title && <p className="text-[12px] font-bold uppercase tracking-[0.08em] text-slate mb-2">{title}</p>}

      {p.state === 'ready' && (
        <div className="rounded-[10px] border border-[#BBD3EA] bg-[#EEF5FB] px-3 py-3" role="status">
          <p className="text-[13px] font-semibold text-carbon inline-flex items-center gap-1.5">
            <KeyRound size={14} /> <span>Your parcel is ready for collection</span>
          </p>
          {point?.name && (
            <p className="text-[12.5px] text-slate mt-1 inline-flex items-start gap-1.5">
              <MapPin size={13} className="mt-0.5 shrink-0" />
              <span className="min-w-0 break-words">{[point.name, point.address, point.city].filter(Boolean).join(', ')}{point.hours ? ` · ${point.hours}` : ''}</span>
            </p>
          )}
          {p.code && (
            <div className="mt-2.5">
              <p className="text-[12px] text-slate">Show this code at the point</p>
              <p className="text-[26px] font-bold tracking-[0.32em] text-carbon tabular-nums" dir="ltr" translate="no" aria-label={`Collection code ${p.code.split('').join(' ')}`}>{p.code}</p>
            </div>
          )}
          <p className="text-[12.5px] text-slate mt-1">{`Collect it before ${day(p.deadlineAt)} and bring your ID. Do not share this code with anyone else.`}</p>
        </div>
      )}

      {p.state === 'collected' && (
        <p className="text-[12.5px] text-[#1A6B35] inline-flex items-center gap-1.5" role="status">
          <PackageCheck size={14} /> <span>{`You collected this parcel on ${day(p.collectedAt)}`}</span>
        </p>
      )}

      {p.state === 'expired' && (
        <div className="rounded-[10px] border border-[#FDDFA0] bg-[#FFF4DC] px-3 py-3" role="status">
          <p className="text-[13px] font-semibold text-[#B36200]">This parcel was not collected in time</p>
          <p className="text-[12.5px] text-[#8A5200] mt-0.5">It goes back to the seller. Please contact support if you still want it.</p>
        </div>
      )}

      {p.state === 'returned' && (
        <p className="text-[12.5px] text-slate" role="status">This parcel went back to the seller. Contact support if you need help with this order.</p>
      )}
    </div>
  );
}

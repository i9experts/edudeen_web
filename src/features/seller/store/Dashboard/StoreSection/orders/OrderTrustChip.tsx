import { ShieldAlert } from 'lucide-react';
import type { OrderTrust } from '@/api/services/trust';

/** Cash-on-delivery risk on the seller's order row (medium and up only; the reasons are in the tooltip and the order detail). */
export function OrderTrustChip({ trust }: { trust: OrderTrust | null | undefined }) {
  if (!trust || trust.level === 'low') return null;
  const tone = trust.level === 'medium' ? 'bg-warning/10 text-warning-text' : 'bg-error/10 text-error';
  return (
    <span title={trust.reasons.join(' · ') || trust.label}
      className={`inline-flex items-center gap-1 rounded-full text-[11px] font-semibold px-2 py-0.5 ${tone}`}>
      <ShieldAlert size={11} aria-hidden /> {trust.label}{trust.phoneVerified ? ' · phone confirmed' : ''}
    </span>
  );
}

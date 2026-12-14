import { useRef, useState } from 'react';
import { PackageCheck } from 'lucide-react';
import { Button } from '@/components/comman/ui';
import { apiMarkPickupReady, apiPickupReturned, type PickupHandoverView } from '@/api/services/orders';
import { localeDate } from '@/utils/localeTime';

const when = (iso?: string | null) => (iso ? localeDate(new Date(iso), { dateStyle: 'medium' }) : '');

/**
 * Seller side of a pickup-point parcel: say when it reached the point (the buyer then gets a collection code),
 * and record "returned to me" once the collection deadline passed. The Edudeen team checks the code at the
 * point, never the seller. Record only: no status change, refund or stock change.
 */
export function PickupHandoverControls({
  orderId, storeId, pickup, onDone,
}: {
  orderId: string;
  storeId: string;
  pickup: PickupHandoverView;
  onDone: () => void;
}) {
  const [busy, setBusy] = useState<'ready' | 'returned' | null>(null);
  const [error, setError] = useState('');
  const guard = useRef(false);

  const act = async (kind: 'ready' | 'returned') => {
    if (guard.current) return;
    guard.current = true; setBusy(kind); setError('');
    try {
      if (kind === 'ready') await apiMarkPickupReady(orderId, storeId);
      else await apiPickupReturned(orderId, storeId);
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed.');
    } finally { guard.current = false; setBusy(null); }
  };

  if (pickup.state === 'none' && !pickup.canMarkReady) return null;

  return (
    <section>
      <p className="text-[12px] font-bold uppercase tracking-[0.08em] text-slate mb-1">Pickup handover</p>
      <div className="rounded-[10px] border border-bone bg-[#F8FAFC] px-3 py-3 text-[13px] text-carbon">
        {pickup.state === 'none' && (
          <>
            <p>Once the parcel reaches the pickup point, mark it ready. The buyer gets a collection code and {`a deadline.`}</p>
            <Button size="sm" className="mt-2 min-h-[44px] sm:min-h-0" onClick={() => act('ready')} loading={busy === 'ready'} disabled={!!busy} icon={<PackageCheck size={13} />}>
              Parcel is at the pickup point
            </Button>
          </>
        )}
        {pickup.state === 'ready' && (
          <p>{`Waiting for the buyer. Collect by ${when(pickup.deadlineAt)}. The Edudeen team checks the buyer's code at the point.`}</p>
        )}
        {pickup.state === 'collected' && (
          <p className="text-[#1A6B35] font-semibold">{`Collected by the buyer on ${when(pickup.collectedAt)}. You can mark the order delivered.`}</p>
        )}
        {pickup.state === 'expired' && (
          <>
            <p className="font-semibold text-[#B36200]">{`Not collected before ${when(pickup.deadlineAt)}.`}</p>
            <p className="mt-0.5">Take the parcel back, then record it here. Edudeen support settles the order.</p>
            {pickup.canRecordReturn && (
              <Button size="sm" variant="outline" className="mt-2 min-h-[44px] sm:min-h-0" onClick={() => act('returned')} loading={busy === 'returned'} disabled={!!busy}>
                Returned to me
              </Button>
            )}
          </>
        )}
        {pickup.state === 'returned' && <p>{`Returned to you on ${when(pickup.returnedAt)}. Contact Edudeen support to settle the order.`}</p>}
        {error && <p className="text-[12px] text-error mt-2" role="alert">{error}</p>}
      </div>
    </section>
  );
}

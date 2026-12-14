import { useRef, useState } from 'react';
import { Button, Input } from '@/components/comman/ui';
import { apiCollectPickup, apiMarkPickupReady, type PickupHandoverView } from '@/api/services/orders';
import { localeDate } from '@/utils/localeTime';

const when = (iso?: string | null) => (iso ? localeDate(new Date(iso), { dateStyle: 'medium' }) : '');

/**
 * Edudeen team side of a pickup-point parcel: mark it ready when it reaches the point, and check the buyer's
 * 6-digit code when they collect it. The code itself is never shown here: the buyer tells it. Record only.
 */
export function PickupHandoverAdmin({
  orderId, storeId, pickup, onDone,
}: {
  orderId: string;
  storeId: string;
  pickup: PickupHandoverView;
  onDone: (message: string) => void;
}) {
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'ready' | 'collect' | null>(null);
  const [error, setError] = useState('');
  const guard = useRef(false);

  const run = async (kind: 'ready' | 'collect') => {
    if (kind === 'collect' && !/^\d{6}$/.test(code.trim())) { setError('Enter the 6-digit code the buyer shows.'); return; }
    if (guard.current) return;
    guard.current = true; setBusy(kind); setError('');
    try {
      if (kind === 'ready') await apiMarkPickupReady(orderId, storeId);
      else await apiCollectPickup(orderId, { storeId, code: code.trim() });
      setCode('');
      onDone(kind === 'ready' ? 'Marked ready. The buyer has their collection code.' : 'Code accepted. Parcel marked as collected.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed.');
    } finally { guard.current = false; setBusy(null); }
  };

  if (pickup.state === 'none' && !pickup.canMarkReady) return null;

  return (
    <div className="border-t border-bone bg-[#F8FAFC] px-3 py-2.5 text-[13px] text-carbon">
      <p className="text-[12px] font-bold uppercase tracking-[0.06em] text-slate mb-1">Pickup handover</p>
      {pickup.state === 'none' && (
        <>
          <p>The buyer collects this parcel at the pickup point. Mark it ready when it arrives there.</p>
          <Button size="xs" className="mt-2" onClick={() => void run('ready')} loading={busy === 'ready'} disabled={!!busy}>Mark ready for collection</Button>
        </>
      )}
      {pickup.state === 'ready' && (
        <>
          <p>{`Ready since ${when(pickup.readyAt)}. Collect by ${when(pickup.deadlineAt)}.`}</p>
          <div className="mt-2 flex flex-wrap items-end gap-2">
            <div className="w-40">
              <Input label="Buyer's 6-digit code" value={code} inputMode="numeric" maxLength={6} onChange={e => { setCode(e.target.value.replace(/\D/g, '')); setError(''); }} />
            </div>
            <Button size="sm" onClick={() => void run('collect')} loading={busy === 'collect'} disabled={!!busy}>Check code and mark collected</Button>
          </div>
        </>
      )}
      {pickup.state === 'collected' && <p className="text-success font-semibold">{`Collected on ${when(pickup.collectedAt)}`}</p>}
      {pickup.state === 'expired' && <p className="text-warning font-semibold">{`Not collected before ${when(pickup.deadlineAt)}. The seller takes it back and records the return.`}</p>}
      {pickup.state === 'returned' && <p>{`Returned to the seller on ${when(pickup.returnedAt)}. Settle the order with the existing refund / return tools.`}</p>}
      {error && <p className="text-[12px] text-error mt-1.5" role="alert">{error}</p>}
    </div>
  );
}

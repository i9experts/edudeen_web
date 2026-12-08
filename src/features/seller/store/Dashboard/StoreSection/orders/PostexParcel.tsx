import { useEffect, useState } from 'react';
import { Printer, RotateCcw, Undo2, Warehouse } from 'lucide-react';
import { Button } from '@/components/comman/ui';
import { apiPostexDropOff, apiSellerPostexAdvice, needsAdvice, printSellerAirwayBill, type PostexShipment } from '@/api/services/postex';

/** Where PostEx parcels go: the Edudeen warehouse (PostEx picks up from there). Cached per page load. */
let dropOffCache: Promise<string | null> | null = null;
function useDropOff(enabled: boolean) {
  const [address, setAddress] = useState<string | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    dropOffCache ??= apiPostexDropOff().then(r => r.data?.address ?? null).catch(() => null);
    void dropOffCache.then(a => { if (alive) setAddress(a); });
    return () => { alive = false; };
  }, [enabled]);
  return address;
}

export function PrintAirwayBill({ storeId, orderId, trackingNumber }: { storeId: string; orderId: string; trackingNumber: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <span className="inline-flex flex-col gap-1">
      <Button variant="outline" size="sm" loading={busy} icon={<Printer size={13} />}
        onClick={async () => {
          setBusy(true);
          setError('');
          try { await printSellerAirwayBill(storeId, orderId, trackingNumber); } catch (e) { setError(e instanceof Error ? e.message : 'Could not print.'); } finally { setBusy(false); }
        }}>
        Print airway bill
      </Button>
      {error && <span role="alert" className="text-[12px] text-error">{error}</span>}
    </span>
  );
}

export function DropOffNote({ address }: { address: string | null }) {
  return (
    <p className="text-[12.5px] text-carbon flex gap-1.5 items-start">
      <Warehouse size={14} className="mt-[2px] shrink-0 text-brand-orange" aria-hidden />
      <span>Stick the airway bill on the parcel and bring it to the Edudeen warehouse{address ? <>: <b>{address}</b></> : ''}. PostEx collects it from there.</span>
    </p>
  );
}

const STATUS_TEXT: Record<string, string> = {
  booked: 'Booked, waiting at the Edudeen warehouse',
};

/** The seller's view of a PostEx parcel: status, airway bill, and what to do after a failed delivery attempt. */
export function PostexParcel({ storeId, orderId, shipment, onChanged }: { storeId: string; orderId: string; shipment: PostexShipment; onChanged?: () => void }) {
  const tn = shipment.trackingNumber ?? '';
  const status = shipment.lastStatus || 'Booked';
  const waiting = /^(un)?booked$/i.test(status) && !shipment.cancelledAt;
  const address = useDropOff(waiting);
  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState<'' | 'retry' | 'return'>('');
  const [error, setError] = useState('');
  const [sent, setSent] = useState<'' | 'retry' | 'return'>('');
  const ask = needsAdvice(shipment) && !sent;

  const send = async (advice: 'retry' | 'return') => {
    if (remarks.trim().length < 3) { setError('Write a short note for PostEx first.'); return; }
    setBusy(advice);
    setError('');
    try {
      await apiSellerPostexAdvice({ storeId, orderId, advice, remarks: remarks.trim() });
      setSent(advice);
      onChanged?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send this to PostEx.');
    } finally {
      setBusy('');
    }
  };

  const advice = sent || shipment.attempt?.advice || '';
  return (
    <section className="rounded-lg border border-bone bg-cream px-3 py-3 flex flex-col gap-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12.5px] text-carbon">
          <b>PostEx</b> · {tn} · {shipment.cancelledAt ? 'Booking cancelled' : (STATUS_TEXT[status.toLowerCase()] ?? status)}
        </p>
        {!shipment.cancelledAt && tn && <PrintAirwayBill storeId={storeId} orderId={orderId} trackingNumber={tn} />}
      </div>
      {waiting && <DropOffNote address={address} />}
      {ask && (
        <div className="rounded-lg border border-warning/40 bg-warning-bg px-3 py-2.5 flex flex-col gap-2">
          <p className="text-[12.5px] text-carbon">
            <b>PostEx could not deliver</b>{shipment.attempt?.reason ? `: ${shipment.attempt.reason.replace(/\.$/, '')}.` : '.'} What should PostEx do?
          </p>
          <label className="text-[12px] text-slate flex flex-col gap-1">
            Note for PostEx (for example a better time, or the buyer's other number)
            <textarea value={remarks} maxLength={200} rows={2} onChange={e => setRemarks(e.target.value)}
              className="py-[7px] px-2 text-[13px] border border-bone rounded-lg bg-white text-charcoal" />
          </label>
          <div className="flex flex-wrap gap-2">
            <Button variant="primary" size="sm" loading={busy === 'retry'} disabled={!!busy} icon={<RotateCcw size={13} />} onClick={() => send('retry')}>Try delivering again</Button>
            <Button variant="outline" size="sm" loading={busy === 'return'} disabled={!!busy} icon={<Undo2 size={13} />} onClick={() => send('return')}>Return the parcel</Button>
          </div>
        </div>
      )}
      {!ask && advice && (
        <p className="text-[12.5px] text-carbon">
          PostEx was asked to {advice === 'retry' ? 'try delivering again' : 'return the parcel'}{shipment.attempt?.remarks && !sent ? ` (${shipment.attempt.remarks})` : ''}.
        </p>
      )}
      {error && <p role="alert" className="text-[12px] text-error">{error}</p>}
    </section>
  );
}

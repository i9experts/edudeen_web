import { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button, Input, Select, Textarea } from '@/components/comman/ui';
import { Modal } from '@/components/comman/ui/Modal';
import { useToast } from '@/contexts/ToastContext';
import { localeDateTime } from '@/utils/localeTime';
import { RATE_UNIT_LABEL, apiAdminArRateCard, apiAdminArSaveRateCard, type RateCard, type RateUnit } from '@/api/services/ar';

interface Row { id: string; label: string; unit: RateUnit; pricePKR: string; priceUSD: string; auto: boolean }

const toRow = (i: RateCard['items'][number]): Row => ({
  id: i.id, label: i.label, unit: i.unit, pricePKR: i.pricePKR === null ? '' : String(i.pricePKR), priceUSD: i.priceUSD === null ? '' : String(i.priceUSD), auto: i.auto,
});

/** Edudeen's standard AR prices. New quotes start from the items marked "every quote", in the quote's currency. */
export function RateCardModal({ canManage, onClose }: { canManage: boolean; onClose: () => void }) {
  const toast = useToast();
  const [card, setCard] = useState<RateCard | null>(null);
  const [rows, setRows] = useState<Row[]>([]);
  const [advance, setAdvance] = useState('50');
  const [validDays, setValidDays] = useState('14');
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    apiAdminArRateCard()
      .then(r => {
        if (!live) return;
        setCard(r.data); setRows(r.data.items.map(toRow));
        setAdvance(String(r.data.advancePercent)); setValidDays(String(r.data.validDays)); setNote(r.data.note);
      })
      .catch(e => { if (live) setError(e instanceof Error ? e.message : 'Could not load the rate card'); });
    return () => { live = false; };
  }, []);

  const set = (i: number, patch: Partial<Row>) => setRows(rs => rs.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const d = !canManage;

  const save = async () => {
    setBusy(true); setError('');
    try {
      await apiAdminArSaveRateCard({
        items: rows.map(r => ({ id: r.id, label: r.label, unit: r.unit, pricePKR: r.pricePKR === '' ? null : Number(r.pricePKR), priceUSD: r.priceUSD === '' ? null : Number(r.priceUSD), auto: r.auto })),
        advancePercent: Number(advance) || 0, validDays: Number(validDays) || 14, note,
      });
      toast.success('Rate card saved. New quotes will use it.');
      onClose();
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save'); } finally { setBusy(false); }
  };

  return (
    <Modal title="AR rate card" onClose={onClose} width={860} mobileSheet fullHeightMobile footer={<>
      <Button variant="ghost" onClick={onClose}>{canManage ? 'Cancel' : 'Close'}</Button>
      {canManage && <Button loading={busy} disabled={!card || rows.some(r => !r.label.trim())} onClick={() => { void save(); }}>Save rate card</Button>}
    </>}>
      <div className="flex flex-col gap-4">
        <p className="m-0 text-[13px] text-slate">
          Your standard prices. A new quote starts with the items ticked <b className="text-charcoal">Every quote</b>, priced in the quote's currency;
          the others can be added from the quote with one click. Leave a price blank if you do not quote that currency. You can still change any line on a quote.
        </p>
        {card && !card.saved && canManage && <p className="m-0 rounded-lg bg-cream px-3 py-2 text-[12.5px] text-charcoal">This is a starter list. Fill in your prices and save.</p>}
        {card?.saved && card.updatedAt && <p className="m-0 text-[12px] text-slate">Last saved {localeDateTime(new Date(card.updatedAt))}</p>}
        {!card && !error && <div className="h-40 rounded-lg bg-cream animate-pulse" />}
        {card && (
          <div className="flex flex-col gap-2">
            <div className="hidden md:grid grid-cols-[minmax(0,1fr)_150px_110px_100px_92px_32px] gap-2 text-[12px] font-medium text-slate">
              <span>Item</span><span>Counted</span><span>PKR price</span><span>USD price</span><span>Every quote</span><span />
            </div>
            {rows.map((r, i) => (
              <div key={`${r.id}-${i}`} className="grid grid-cols-2 md:grid-cols-[minmax(0,1fr)_150px_110px_100px_92px_32px] gap-2 items-center rounded-lg border border-bone md:border-0 p-2 md:p-0">
                <div className="col-span-2 md:col-span-1"><Input aria-label="Item" value={r.label} disabled={d} maxLength={120} onChange={e => set(i, { label: e.target.value })} /></div>
                <div className="col-span-2 md:col-span-1">
                  <Select aria-label="Counted" value={r.unit} disabled={d} onChange={e => set(i, { unit: e.target.value as RateUnit })}>
                    {(Object.keys(RATE_UNIT_LABEL) as RateUnit[]).map(u => <option key={u} value={u}>{RATE_UNIT_LABEL[u]}</option>)}
                  </Select>
                </div>
                <Input aria-label="PKR price" placeholder="PKR" type="number" min={0} step="1" value={r.pricePKR} disabled={d} onChange={e => set(i, { pricePKR: e.target.value })} />
                <Input aria-label="USD price" placeholder="USD" type="number" min={0} step="0.01" value={r.priceUSD} disabled={d} onChange={e => set(i, { priceUSD: e.target.value })} />
                <label className="flex items-center gap-2 text-[12.5px] md:justify-center">
                  <input type="checkbox" checked={r.auto} disabled={d} onChange={e => set(i, { auto: e.target.checked })} />
                  <span className="md:sr-only">Add to every quote</span>
                </label>
                {canManage ? (
                  <button type="button" aria-label={`Remove ${r.label || 'item'}`} onClick={() => setRows(rs => rs.filter((_, j) => j !== i))}
                    className="h-10 justify-self-end rounded-md flex items-center justify-center bg-transparent border-0 text-slate hover:bg-cream hover:text-error cursor-pointer"><Trash2 size={14} /></button>
                ) : <span />}
              </div>
            ))}
            {canManage && rows.length < 30 && (
              <button type="button" onClick={() => setRows(rs => [...rs, { id: `item${Date.now().toString(36)}`, label: '', unit: 'item', pricePKR: '', priceUSD: '', auto: false }])}
                className="self-start inline-flex items-center gap-1 bg-transparent border-0 p-0 text-[13px] font-semibold text-brand-royal cursor-pointer"><Plus size={13} />Add item</button>
            )}
          </div>
        )}
        {card && (
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Default advance % (0 = pay in full upfront)" type="number" min={0} max={99} value={advance} disabled={d} onChange={e => setAdvance(e.target.value)} />
            <Input label="Quotes valid for (days)" type="number" min={1} max={180} value={validDays} disabled={d} onChange={e => setValidDays(e.target.value)} />
            <div className="sm:col-span-2">
              <Textarea label="Default note on quotes (optional)" rows={3} value={note} disabled={d} maxLength={2000} onChange={e => setNote(e.target.value)}
                placeholder="What is included, delivery time, number of revisions…" />
            </div>
          </div>
        )}
        {error && <p role="alert" className="m-0 text-[13px] text-error">{error}</p>}
      </div>
    </Modal>
  );
}

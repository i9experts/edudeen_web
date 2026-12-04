import { useEffect, useState } from 'react';
import { Toggle, Input, Button } from '@/components/comman/ui';
import { apiAdminDeliveryOffer, apiSaveDeliveryOffer, type DeliveryOfferReport, type DeliveryOfferSettings } from '@/api/services/deliveryOffer';

const pkr = (n: number) => `PKR ${Math.round(n).toLocaleString()}`;

/** Free delivery offer: where, from what order value, the advance share, and what it cost in the last 30 days. */
export function DeliveryOfferCard() {
  const [form, setForm] = useState<DeliveryOfferSettings | null>(null);
  const [citiesText, setCitiesText] = useState('');
  const [report, setReport] = useState<DeliveryOfferReport | null>(null);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    let live = true;
    apiAdminDeliveryOffer()
      .then((r) => { if (!live) return; setForm(r.data.settings); setCitiesText(r.data.settings.cities.join(', ')); setReport(r.data.report); })
      .catch((e) => { if (live) setLoadError(e instanceof Error ? e.message : 'Could not load the offer.'); });
    return () => { live = false; };
  }, []);

  if (loadError) return <p className="text-[12px] text-error">{loadError}</p>;
  if (!form) return <p className="text-[12px] text-slate">Loading…</p>;

  const set = <K extends keyof DeliveryOfferSettings>(k: K, v: DeliveryOfferSettings[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  async function save() {
    if (!form) return;
    setSaving(true); setMsg(null);
    try {
      const cities = citiesText.split(',').map((c) => c.trim()).filter(Boolean);
      const r = await apiSaveDeliveryOffer({ ...form, cities });
      setForm(r.data); setCitiesText(r.data.cities.join(', '));
      setMsg({ ok: true, text: 'Saved' });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not save.' });
    } finally { setSaving(false); }
  }

  return (
    <div className="bg-white border border-bone rounded-xl px-[22px] py-5 flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="font-serif text-[19px] sm:text-[21px] text-carbon leading-[1.25]">Free delivery offer</p>
          <p className="text-[12px] text-slate">At checkout, buyers in these cities with a big enough order are offered free delivery when they pay part online first (rest cash on delivery) or pay everything online. Edudeen pays the delivery: the seller is still credited the fee once the parcel is delivered.</p>
        </div>
        <Toggle label="Offer on" checked={form.enabled} onChange={(v) => set('enabled', v)} />
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-[14px]">
        <Input label="Cities (comma separated)" value={citiesText} onChange={(e) => setCitiesText(e.target.value)} placeholder="Karachi" />
        <Input label="Minimum order (PKR, items after discounts)" type="number" min={0} value={String(form.minOrderPKR)} onChange={(e) => set('minOrderPKR', Number(e.target.value))} />
        <Input label="Paid online first (%)" type="number" min={10} max={100} value={String(form.advancePercent)} onChange={(e) => set('advancePercent', Number(e.target.value))} />
        <Input label="Time to pay it (hours)" type="number" min={1} max={168} value={String(form.payWithinHours)} onChange={(e) => set('payWithinHours', Number(e.target.value))} />
      </div>
      <p className="text-[12px] text-slate -mt-1">If the part payment is not made in time, the order still goes ahead as normal cash on delivery with the delivery charge added.</p>
      {report && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            ['Free deliveries (30 days)', report.freeOrders.toLocaleString()],
            ['Cost to Edudeen', pkr(report.costPKR)],
            ['Waiting for the part payment', report.waitingForAdvance.toLocaleString()],
            ['Part payment not made', report.advanceNotPaid.toLocaleString()],
          ].map(([k, v]) => (
            <div key={k} className="rounded-lg bg-cream border border-bone px-3 py-2">
              <p className="m-0 text-[11.5px] text-slate">{k}</p>
              <p className="m-0 text-[16px] font-bold text-carbon">{v}</p>
            </div>
          ))}
        </div>
      )}
      <div className="flex items-center gap-3">
        <Button size="sm" onClick={() => void save()} loading={saving}>Save offer</Button>
        {msg && <span className={`text-[12px] ${msg.ok ? 'text-success' : 'text-error'}`}>{msg.text}</span>}
      </div>
    </div>
  );
}

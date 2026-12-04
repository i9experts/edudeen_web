import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Button, Input, Select, Toggle } from '@/components/comman/ui';
import { useToast } from '@/contexts/ToastContext';
import { apiGetStoreCodRules, apiSaveStoreCodRules, type StoreCodRules } from '@/api/services/trust';

/**
 * The store's own cash-on-delivery rules, on top of Edudeen's Trust & Safety check
 * (which already hides COD for blocked buyers and asks risky buyers to confirm their phone).
 */
export function CodRulesCard({ storeId }: { storeId: string }) {
  const toast = useToast();
  const [saved, setSaved] = useState<StoreCodRules | null>(null);
  const [max, setMax] = useState('');
  const [blockFrom, setBlockFrom] = useState<'' | 'medium' | 'high'>('');
  const [alwaysOtp, setAlwaysOtp] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    apiGetStoreCodRules(storeId).then(r => {
      if (!live) return;
      setSaved(r.data); setMax(r.data.maxCodPKR ? String(r.data.maxCodPKR) : ''); setBlockFrom(r.data.blockFrom ?? ''); setAlwaysOtp(r.data.alwaysOtp);
    }).catch(() => undefined);
    return () => { live = false; };
  }, [storeId]);

  if (!saved) return null;
  const dirty = (saved.maxCodPKR ? String(saved.maxCodPKR) : '') !== max || (saved.blockFrom ?? '') !== blockFrom || saved.alwaysOtp !== alwaysOtp;

  const save = async () => {
    setBusy(true);
    try {
      const r = await apiSaveStoreCodRules(storeId, { maxCodPKR: max ? Number(max) : null, blockFrom: blockFrom || null, alwaysOtp });
      setSaved(r.data);
      toast.success('Cash-on-delivery rules saved');
    } catch (err) { toast.error(err instanceof Error ? err.message : 'Could not save'); } finally { setBusy(false); }
  };

  return (
    <div className="mt-3 px-[14px] py-3 rounded-[9px] border border-bone bg-cream">
      <p className="m-0 text-[13px] font-medium text-charcoal flex items-center gap-1.5"><ShieldCheck size={14} className="text-brand-royal" aria-hidden />Cash-on-delivery safety</p>
      <p className="m-0 mt-0.5 text-[12px] text-slate">
        Edudeen already hides COD for buyers who refuse parcels and asks risky buyers to confirm their phone. Add your own rules if you want to be stricter.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Input label="Most I accept in cash per order (PKR)" type="number" min={0} placeholder="No limit" value={max} onChange={e => setMax(e.target.value)} />
        <Select label="Online payment only for" value={blockFrom} onChange={e => setBlockFrom(e.target.value as '' | 'medium' | 'high')}>
          <option value="">Nobody extra (Edudeen's check only)</option>
          <option value="high">High-risk buyers</option>
          <option value="medium">Medium and high-risk buyers</option>
        </Select>
      </div>
      <div className="mt-3 flex items-center justify-between gap-3">
        <div>
          <p className="m-0 text-[13px] text-charcoal">Every COD buyer confirms their phone</p>
          <p className="m-0 text-[12px] text-slate">A one-time code on WhatsApp/SMS before the order is placed. Fewer fake orders, slightly more steps.</p>
        </div>
        <Toggle label="Every COD buyer confirms their phone" checked={alwaysOtp} onChange={setAlwaysOtp} />
      </div>
      {dirty && <div className="mt-3 flex justify-end"><Button size="sm" loading={busy} onClick={() => { void save(); }}>Save COD rules</Button></div>}
    </div>
  );
}

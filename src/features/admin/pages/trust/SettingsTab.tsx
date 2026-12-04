import { useState } from 'react';
import { Button, Input, Toggle } from '@/components/comman/ui';
import { useToast } from '@/contexts/ToastContext';
import { apiTrustBackfill, apiTrustSaveSettings, apiTrustSettings, type TrustSettings } from '@/api/services/trust';
import { Card, ErrorLine, Loading } from '../growth/shared';
import { useLoad } from '../growth/growthKit';

const WEIGHTS: { key: keyof TrustSettings['weights']; label: string }[] = [
  { key: 'refusal', label: 'Each refused / returned parcel (up to 2)' },
  { key: 'unverifiedPhone', label: 'Phone not verified' },
  { key: 'newAccount', label: 'New account' },
  { key: 'firstOrder', label: 'First order' },
  { key: 'largeOrder', label: 'Unusually large order' },
  { key: 'sharedPhone', label: 'Phone shared by several accounts' },
  { key: 'velocity', label: 'Many COD orders in 24 hours' },
  { key: 'weakAddress', label: 'Incomplete address' },
];

/** How strict the cash-on-delivery checks are, payout checks, and the two-person rule for money. */
export function SettingsTab({ canManage }: { canManage: boolean }) {
  const toast = useToast();
  const { data, error, loading, setData } = useLoad(() => apiTrustSettings(), []);
  const [draft, setDraft] = useState<TrustSettings | null>(null);
  const [busy, setBusy] = useState(false);
  const [importing, setImporting] = useState(false);
  const s = draft ?? data;
  if (error) return <ErrorLine text={error} />;
  if (!s) return loading ? <Loading h={400} /> : null;
  const d = !canManage;
  const set = (patch: Partial<TrustSettings>) => setDraft({ ...s, ...patch });
  const num = (v: string) => (v === '' ? 0 : Number(v));
  const act = (lvl: 'medium' | 'high', k: 'otp' | 'hold', v: boolean) => set({ actions: { ...s.actions, [lvl]: { ...s.actions[lvl], [k]: v } } });

  return (
    <div className="flex flex-col gap-4 max-w-[920px]">
      <Card title="Cash-on-delivery checks" subtitle="Every COD checkout gets a risk score from 0 to 100 from the points below.">
        <div className="flex items-center justify-between gap-3 mb-4">
          <p className="m-0 text-[13px] text-charcoal">Check cash-on-delivery orders</p>
          <Toggle label="Check cash-on-delivery orders" checked={s.enabled} disabled={d} onChange={v => set({ enabled: v })} />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px] border-collapse min-w-[560px]">
            <thead><tr className="text-slate"><th className="text-start font-medium pb-2">Level</th><th className="text-start font-medium pb-2">From score</th><th className="text-start font-medium pb-2">Buyer confirms phone with a code</th><th className="text-start font-medium pb-2">Hold for the team to review</th></tr></thead>
            <tbody>
              <tr className="border-t border-bone"><td className="py-2">Low</td><td className="py-2 text-slate">below {s.thresholds.medium}</td><td className="py-2 text-slate">No</td><td className="py-2 text-slate">No</td></tr>
              {(['medium', 'high'] as const).map(l => (
                <tr key={l} className="border-t border-bone">
                  <td className="py-2 font-semibold">{l === 'medium' ? 'Medium' : 'High'}</td>
                  <td className="py-2 w-[110px]"><Input aria-label={`${l} from score`} type="number" min={1} max={100} disabled={d} value={String(s.thresholds[l])} onChange={e => set({ thresholds: { ...s.thresholds, [l]: num(e.target.value) } })} /></td>
                  <td className="py-2"><input type="checkbox" aria-label={`${l}: phone code`} disabled={d} checked={s.actions[l].otp} onChange={e => act(l, 'otp', e.target.checked)} /></td>
                  <td className="py-2"><input type="checkbox" aria-label={`${l}: hold`} disabled={d} checked={s.actions[l].hold} onChange={e => act(l, 'hold', e.target.checked)} /></td>
                </tr>
              ))}
              <tr className="border-t border-bone"><td className="py-2 font-semibold">Blocked</td><td className="py-2 text-slate" colSpan={3}>Blocklist, staff block, or automatic block: cash on delivery is hidden; online payment still works.</td></tr>
            </tbody>
          </table>
        </div>
        <h3 className="m-0 mt-5 mb-2 text-[13px] font-semibold text-carbon">Points</h3>
        <div className="grid gap-2 sm:grid-cols-2">
          {WEIGHTS.map(w => (
            <Input key={w.key} label={w.label} type="number" min={0} max={100} disabled={d} value={String(s.weights[w.key])} onChange={e => set({ weights: { ...s.weights, [w.key]: num(e.target.value) } })} />
          ))}
        </div>
        <h3 className="m-0 mt-5 mb-2 text-[13px] font-semibold text-carbon">Limits</h3>
        <div className="grid gap-2 sm:grid-cols-2">
          <Input label="Block COD automatically after this many refusals (0 = never)" type="number" min={0} max={20} disabled={d} value={String(s.autoBlockRefusals)} onChange={e => set({ autoBlockRefusals: num(e.target.value) })} />
          <Input label="Account counts as new for (days)" type="number" min={0} disabled={d} value={String(s.newAccountDays)} onChange={e => set({ newAccountDays: num(e.target.value) })} />
          <Input label="First order counts as large from (PKR)" type="number" min={0} disabled={d} value={String(s.largeFirstOrderPKR)} onChange={e => set({ largeFirstOrderPKR: num(e.target.value) })} />
          <Input label="Phone shared when on this many accounts" type="number" min={0} disabled={d} value={String(s.sharedPhoneAccounts)} onChange={e => set({ sharedPhoneAccounts: num(e.target.value) })} />
          <Input label="Too many COD orders in 24 hours (from)" type="number" min={0} disabled={d} value={String(s.velocityOrders)} onChange={e => set({ velocityOrders: num(e.target.value) })} />
          <Input label="Remind the team about held cases after (hours)" type="number" min={0} disabled={d} value={String(s.holdReminderHours)} onChange={e => set({ holdReminderHours: num(e.target.value) })} />
        </div>
      </Card>

      {canManage && (
        <Card title="Past refused parcels" subtitle="Counts refused, returned and failed cash-on-delivery parcels recorded before Trust & Safety (order console, courier updates, riders), so buyer scores include them. Safe to run again: each package counts once.">
          <Button size="sm" variant="outline" loading={importing} onClick={async () => {
            setImporting(true);
            try {
              const r = await apiTrustBackfill();
              toast.success(`${r.data.added} past parcel(s) added from ${r.data.packagesFound} found. Buyers blocked automatically now: ${r.data.autoBlockedBuyers}.`);
            } catch (e) { toast.error(e instanceof Error ? e.message : 'Import failed'); } finally { setImporting(false); }
          }}>Count past refused parcels</Button>
        </Card>
      )}

      <Card title="Advance payment" subtitle="Risky cash-on-delivery buyers pay part online after placing the order; the rider or courier collects the rest. Paid → the order is released by itself.">
        <div className="flex items-center justify-between gap-3 mb-3">
          <p className="m-0 text-[13px] text-charcoal">Ask for an advance</p>
          <Toggle label="Ask for an advance" checked={s.advance.enabled} disabled={d} onChange={v => set({ advance: { ...s.advance, enabled: v } })} />
        </div>
        <div className="flex flex-wrap gap-4 mb-3 text-[13px]">
          <span className="text-slate">For:</span>
          {(['medium', 'high'] as const).map(l => (
            <label key={l} className="flex items-center gap-1.5">
              <input type="checkbox" disabled={d} checked={s.advance.levels.includes(l)}
                onChange={e => set({ advance: { ...s.advance, levels: e.target.checked ? [...new Set([...s.advance.levels, l])] : s.advance.levels.filter(x => x !== l) } })} />
              {l === 'medium' ? 'Medium-risk orders' : 'High-risk orders'}
            </label>
          ))}
        </div>
        <div className="grid gap-2 sm:grid-cols-3">
          <Input label="Advance (% of the order, 5–50)" type="number" min={5} max={50} disabled={d} value={String(s.advance.percent)} onChange={e => set({ advance: { ...s.advance, percent: num(e.target.value) } })} />
          <Input label="At least (PKR)" type="number" min={0} disabled={d} value={String(s.advance.minPKR)} onChange={e => set({ advance: { ...s.advance, minPKR: num(e.target.value) } })} />
          <Input label="Pay within (hours), then cancelled" type="number" min={1} max={168} disabled={d} value={String(s.advance.payWithinHours)} onChange={e => set({ advance: { ...s.advance, payWithinHours: num(e.target.value) } })} />
        </div>
        <div className="flex items-center justify-between gap-3 mt-3">
          <div>
            <p className="m-0 text-[13px] text-charcoal">Keep the advance when the buyer refuses the parcel</p>
            <p className="m-0 text-[12px] text-slate">It covers the delivery and return: Edudeen keeps it when Edudeen ships, the seller gets it when the seller ships. Off = refunded.</p>
          </div>
          <Toggle label="Keep the advance on refusal" checked={s.advance.keepOnRefusal} disabled={d} onChange={v => set({ advance: { ...s.advance, keepOnRefusal: v } })} />
        </div>
        <p className="m-0 mt-2 text-[12px] text-slate">Buyers pay by card, JazzCash, Easypaisa (when set up) or bank transfer with a receipt your team checks. With no way to pay online, high-risk orders are held for a call instead.</p>
      </Card>

      <Card title="Payout checks" subtitle="A flagged payout cannot be marked paid until Trust & Safety clears it in the review queue.">
        <div className="grid gap-2 sm:grid-cols-2">
          <Input label="Bank details changed within (days)" type="number" min={0} disabled={d} value={String(s.payout.bankChangeDays)} onChange={e => set({ payout: { ...s.payout, bankChangeDays: num(e.target.value) } })} />
          <Input label="Refunded orders in 30 days (%)" type="number" min={0} max={100} disabled={d} value={String(Math.round(s.payout.refundRate * 100))} onChange={e => set({ payout: { ...s.payout, refundRate: num(e.target.value) / 100 } })} />
          <Input label="Cancelled orders in 30 days (%)" type="number" min={0} max={100} disabled={d} value={String(Math.round(s.payout.cancelRate * 100))} onChange={e => set({ payout: { ...s.payout, cancelRate: num(e.target.value) / 100 } })} />
          <Input label="…only once the store has this many orders" type="number" min={0} disabled={d} value={String(s.payout.minOrders)} onChange={e => set({ payout: { ...s.payout, minOrders: num(e.target.value) } })} />
        </div>
        <p className="m-0 mt-2 text-[12px] text-slate">Also flagged: the same bank account on another store, and orders placed with the seller's own phone.</p>
      </Card>

      <Card title="Two people for money" subtitle="The person who asks cannot approve. They repeat the action once it is approved (Collaboration → Approvals).">
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <p className="m-0 text-[13px] text-charcoal">Every seller payout needs a second person</p>
            <Toggle label="Every payout needs a second person" checked={s.approvals.payoutAll} disabled={d} onChange={v => set({ approvals: { ...s.approvals, payoutAll: v } })} />
          </div>
          <div className="max-w-[320px]">
            <Input label="Refunds from this amount need a second person (PKR, 0 = every refund)" type="number" min={0} disabled={d} value={String(s.approvals.refundMinPKR)} onChange={e => set({ approvals: { ...s.approvals, refundMinPKR: num(e.target.value) } })} />
          </div>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="m-0 text-[13px] text-charcoal">Owners too</p>
              <p className="m-0 text-[12px] text-slate">Applies only when another owner, or staff allowed to decide approvals, can approve, so nobody is ever locked out.</p>
            </div>
            <Toggle label="Owners too" checked={s.approvals.ownersToo} disabled={d} onChange={v => set({ approvals: { ...s.approvals, ownersToo: v } })} />
          </div>
        </div>
      </Card>

      {canManage && (
        <div className="flex justify-end gap-2">
          {draft && <Button variant="ghost" onClick={() => setDraft(null)}>Discard changes</Button>}
          <Button loading={busy} disabled={!draft} onClick={async () => {
            if (!draft) return;
            setBusy(true);
            try { const r = await apiTrustSaveSettings(draft); setData(r.data); setDraft(null); toast.success('Settings saved'); }
            catch (e) { toast.error(e instanceof Error ? e.message : 'Could not save'); } finally { setBusy(false); }
          }}>Save settings</Button>
        </div>
      )}
    </div>
  );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Gift } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { AdminPageHeader } from '@/components/comman/ui/AdminPageHeader';
import { Button } from '@/components/comman/ui/Button';
import { Modal } from '@/components/comman/ui/Modal';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { useToast } from '@/contexts/ToastContext';
import { fmtAmount, fmtDay } from '@/api/services/accounting';
import { apiApplyGiftCardSettlements, apiGiftCardSettlements, type GiftCardSettlements } from '@/api/services/settlements';
import { Card, DateField, ErrorBox, Tile } from './acctShared';
import { errMsg, useAcctRights } from './acctUtils';

const money = (n: number, cur: string) => `${cur} ${fmtAmount(n)}`;

/** Past packages paid with a bought gift card whose gift card part was never credited to the seller. New packages are credited automatically when they complete. */
export function AdminGiftCardSettlements() {
  usePageTitle('Gift card settlements');
  const toast = useToast();
  const { canApprove } = useAcctRights();
  const [since, setSince] = useState('2026-07-01');
  const [data, setData] = useState<GiftCardSettlements | null>(null);
  const [error, setError] = useState('');
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    apiGiftCardSettlements(since)
      .then(r => { setData(r.data); setPicked(new Set()); setError(''); })
      .catch(e => setError(errMsg(e, 'Could not load gift card settlements.')));
  }, [since]);
  useEffect(load, [load]);

  const totals = useMemo(() => {
    const by = new Map<string, { gross: number; fee: number; net: number }>();
    for (const s of data?.stores ?? []) {
      if (picked.size && !picked.has(s.storeId)) continue;
      const t = by.get(s.currency) ?? { gross: 0, fee: 0, net: 0 };
      t.gross += s.gross; t.fee += s.fee; t.net += s.net;
      by.set(s.currency, t);
    }
    return [...by.entries()];
  }, [data, picked]);
  const packages = (data?.stores ?? []).filter(s => !picked.size || picked.has(s.storeId)).reduce((n, s) => n + s.packages, 0);

  const toggle = (id: string) => setPicked(p => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const apply = async () => {
    setBusy(true);
    try {
      const r = await apiApplyGiftCardSettlements({ since, storeIds: picked.size ? [...picked] : undefined });
      const d = r.data;
      toast.success(`${d.credited} package${d.credited === 1 ? '' : 's'} credited${d.failed ? `, ${d.failed} failed` : ''}${d.already ? `, ${d.already} already credited` : ''}.`);
      setConfirm(false);
      load();
    } catch (e) { toast.error(errMsg(e, 'Could not credit the sellers.')); } finally { setBusy(false); }
  };

  return (
    <>
      <AdminPageHeader
        icon={<Gift size={18} />}
        title="Gift card settlements"
        subtitle="Packages paid with a bought gift card are credited to the seller automatically when they complete. This page lists older ones that were never credited."
      />
      <div className="px-4 sm:px-7 py-5 flex flex-col gap-4">
      {error && <ErrorBox message={error} onRetry={load} />}

      <Card>
        <div className="px-4 py-3 flex flex-wrap items-end gap-3">
          <DateField label="Orders placed since" value={since} onChange={setSince} />
          <p className="m-0 text-[12.5px] text-slate max-w-[560px]">
            Each seller is credited the gift card part minus the same commission as a card sale (MOU rate for managed stores). It moves to their balance like a sale and clears with it.
          </p>
        </div>
      </Card>

      {!data && !error && <SkeletonBox className="h-40 w-full" />}
      {data && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Tile label="Stores" value={data.stores.length} />
            <Tile label="Packages" value={data.packages.length} />
            {totals.slice(0, 2).map(([cur, t]) => <Tile key={cur} label={`To credit (${cur})`} value={money(t.net, cur)} sub={`${money(t.gross, cur)} − fee ${money(t.fee, cur)}`} />)}
          </div>
          {data.truncated && <p className="m-0 text-[12.5px] text-warning-text">Only the first 2,000 orders are shown. Credit these, then reload to see the rest.</p>}

          <Card
            title="Not yet credited, by store"
            actions={canApprove && data.stores.length > 0 ? (
              <Button onClick={() => setConfirm(true)}>{picked.size ? `Credit ${picked.size} selected store${picked.size === 1 ? '' : 's'}` : 'Credit all'}</Button>
            ) : undefined}
          >
            {data.stores.length === 0 ? (
              <p className="m-0 px-4 py-3 text-[13px] text-slate">Nothing to credit: every completed package paid with a bought gift card has been credited.</p>
            ) : (
              <div className="overflow-x-auto px-4 py-2">
                <table className="w-full text-[13px]">
                  <thead><tr className="text-left text-slate border-b border-bone">
                    {canApprove && <th className="py-2 pr-2 w-8"><span className="sr-only">Select</span></th>}
                    <th className="py-2 pr-3">Store</th><th className="py-2 pr-3 text-right">Packages</th>
                    <th className="py-2 pr-3 text-right">Gift card part</th><th className="py-2 pr-3 text-right">Fee</th><th className="py-2 text-right">To credit</th>
                  </tr></thead>
                  <tbody>
                    {data.stores.map(s => (
                      <tr key={`${s.storeId}:${s.currency}`} className="border-b border-bone/60">
                        {canApprove && <td className="py-2 pr-2"><input type="checkbox" aria-label={`Select ${s.storeName ?? s.storeId}`} checked={picked.has(s.storeId)} onChange={() => toggle(s.storeId)} className="size-[15px] accent-brand-orange cursor-pointer" /></td>}
                        <td className="py-2 pr-3 text-carbon">{s.storeName ?? s.storeId}</td>
                        <td className="py-2 pr-3 text-right">{s.packages}</td>
                        <td className="py-2 pr-3 text-right whitespace-nowrap">{money(s.gross, s.currency)}</td>
                        <td className="py-2 pr-3 text-right whitespace-nowrap">{money(s.fee, s.currency)}</td>
                        <td className="py-2 text-right whitespace-nowrap font-semibold">{money(s.net, s.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {!canApprove && data.stores.length > 0 && <p className="m-0 px-4 pb-3 text-[12.5px] text-slate">Crediting sellers needs approver rights.</p>}
          </Card>

          {data.packages.length > 0 && (
            <Card title="Packages">
              <div className="overflow-x-auto px-4 py-2">
                <table className="w-full text-[13px]">
                  <thead><tr className="text-left text-slate border-b border-bone">
                    <th className="py-2 pr-3">Order</th><th className="py-2 pr-3">Store</th><th className="py-2 pr-3">Completed</th>
                    <th className="py-2 pr-3 text-right">Gift card part</th><th className="py-2 pr-3 text-right">Fee</th><th className="py-2 text-right">To credit</th>
                  </tr></thead>
                  <tbody>
                    {data.packages.slice(0, 200).map(p => (
                      <tr key={`${p.orderId}:${p.storeId}`} className="border-b border-bone/60">
                        <td className="py-2 pr-3">#{p.orderNumber ?? p.orderId}</td>
                        <td className="py-2 pr-3">{p.storeName ?? p.storeId}</td>
                        <td className="py-2 pr-3 whitespace-nowrap">{fmtDay(p.completedAt)}</td>
                        <td className="py-2 pr-3 text-right whitespace-nowrap">{money(p.gross, p.currency)}</td>
                        <td className="py-2 pr-3 text-right whitespace-nowrap">{money(p.fee, p.currency)}</td>
                        <td className="py-2 text-right whitespace-nowrap">{money(p.net, p.currency)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {data.packages.length > 200 && <p className="m-0 mt-2 text-[12px] text-slate">Showing 200 of {data.packages.length}.</p>}
              </div>
            </Card>
          )}
        </>
      )}

      {confirm && (
        <Modal title="Credit sellers for gift card payments" onClose={() => !busy && setConfirm(false)} footer={<>
          <Button variant="ghost" onClick={() => setConfirm(false)} disabled={busy}>Cancel</Button>
          <Button onClick={() => void apply()} loading={busy}>Credit {packages} package{packages === 1 ? '' : 's'}</Button>
        </>}>
          <p className="m-0 text-[13.5px] text-charcoal">
            {picked.size ? `${picked.size} store${picked.size === 1 ? '' : 's'}` : 'Every listed store'} will be credited {totals.map(([c, t]) => money(t.net, c)).join(' + ')} in total, as pending balance that clears like a sale. Each package is credited once, even if you run this again. This is logged.
          </p>
        </Modal>
      )}
      </div>
    </>
  );
}

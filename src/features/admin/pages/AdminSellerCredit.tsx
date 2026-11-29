import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { clsx } from 'clsx';
import { Check, HandCoins, RefreshCw, Settings2, X } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useAdminAccess } from '@/hooks/admin/useAdminAccess';
import { AdminPageHeader } from '@/components/comman/ui/AdminPageHeader';
import { Button } from '@/components/comman/ui/Button';
import { Modal } from '@/components/comman/ui/Modal';
import { Input } from '@/components/comman/ui/Input';
import { SearchInput } from '@/components/comman/ui/SearchInput';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { useToast } from '@/contexts/ToastContext';
import {
  apiApproveSellerPay, apiRejectSellerPay, apiSaveSellerPaySettings, apiSellerCredit, apiSellerPayPending, apiSellerPaySettings, apiSellerStatement,
  type PickupPayment, type SellerCreditRow, type SellerStatement, type Settlement,
} from '@/api/services/dispatch';
import { PAY_METHOD_SHORT, dueText, fmtAmount } from '@/features/dispatch/sellerPayUtils';
import { PaySellerModal } from '@/features/dispatch/PaySellerModal';
import { SellerPayTermsSection } from '@/features/dispatch/SellerPayTermsSection';

const errMsg = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);
const day = (iso: string | null | undefined) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');
const BUCKETS = ['0-7', '8-15', '16-30', '30+'] as const;
const PAY_LABEL: Record<string, string> = { cash_rider: 'Cash by rider', cash: 'Office cash', bank_transfer: 'Bank transfer', online: 'Online', wallet_deduction: 'From wallet' };
const STATUS_CLS: Record<string, string> = {
  planned: 'bg-cream text-graphite', open: 'bg-warning-bg text-warning-text', paid: 'bg-success-bg text-success', overpaid: 'bg-error-bg text-error', void: 'bg-cream text-slate',
  pending: 'bg-warning-bg text-warning-text', posted: 'bg-success-bg text-success', rejected: 'bg-error-bg text-error',
};

/** Sellers → Seller credit: what Edudeen owes sellers for goods picked up and paid outside the wallet. */
export function AdminSellerCredit() {
  usePageTitle('Seller credit');
  const toast = useToast();
  const { can } = useAdminAccess();
  const canPay = can(['dispatch.manage', 'managed.manage', 'accounting.prepare']);
  const canApprove = can('accounting.approve');
  const [params, setParams] = useSearchParams();
  const [q, setQ] = useState('');
  const [rows, setRows] = useState<SellerCreditRow[] | null>(null);
  const [pending, setPending] = useState<PickupPayment[]>([]);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [rejecting, setRejecting] = useState<PickupPayment | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [autoApprove, setAutoApprove] = useState('');
  const openStore = params.get('store');

  const load = useCallback(() => {
    apiSellerCredit(q.trim() || undefined).then(r => { setError(''); setRows(r.data); }).catch(e => setError(errMsg(e, 'Could not load seller credit.')));
    apiSellerPayPending().then(r => setPending(r.data)).catch(() => setPending([]));
  }, [q]);
  useEffect(() => { load(); }, [load]);

  const decide = async (p: PickupPayment, approve: boolean) => {
    if (!approve && !rejectReason.trim()) { toast.error('Give a reason.'); return; }
    setBusyId(p.id);
    try {
      if (approve) await apiApproveSellerPay(p.id); else await apiRejectSellerPay(p.id, rejectReason.trim());
      toast.success(approve ? 'Approved and posted.' : 'Rejected.');
      setRejecting(null); setRejectReason('');
      load();
    } catch (e) { toast.error(errMsg(e, 'That did not work.')); } finally { setBusyId(null); }
  };
  const openSettings = async () => {
    try { const r = await apiSellerPaySettings(); setAutoApprove(String(r.data.sellerPayAutoApproveUpTo)); setSettingsOpen(true); }
    catch (e) { toast.error(errMsg(e, 'Could not load settings.')); }
  };
  const saveSettings = async () => {
    const n = Number(autoApprove);
    if (!Number.isFinite(n) || n < 0) { toast.error('Enter 0 or more.'); return; }
    try { await apiSaveSellerPaySettings(n); toast.success('Saved.'); setSettingsOpen(false); }
    catch (e) { toast.error(errMsg(e, 'Could not save.')); }
  };

  return (
    <>
      <AdminPageHeader title="Seller credit" subtitle="Goods Edudeen picked up and pays for outside the seller wallet: on credit, cash by rider, bank or online."
        actions={<div className="flex gap-2">
          {canApprove && <Button size="sm" variant="ghost" icon={<Settings2 size={14} />} onClick={() => void openSettings()}>Approvals</Button>}
          <Button size="sm" variant="ghost" icon={<RefreshCw size={14} />} onClick={load}>Refresh</Button>
        </div>} />
      <div className="px-4 sm:px-6 pb-8 flex flex-col gap-4">
        {pending.length > 0 && (
          <section className="rounded-xl border border-warning-border bg-warning-bg/40 p-4 flex flex-col gap-2">
            <h2 className="m-0 text-[14px] font-bold text-carbon">Waiting for approval ({pending.length})</h2>
            <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
              {pending.map(p => (
                <li key={p.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-white border border-bone px-3 py-2 text-[13px]">
                  <span className="flex-1 min-w-[200px]"><strong>{p.storeName ?? 'Store'}</strong> · {p.kind === 'recovery' ? 'recover' : 'pay'} {fmtAmount(p.amount, p.currency)} · {PAY_LABEL[p.method]}{p.reference ? ` · ${p.reference}` : ''}{p.postingError ? <span className="text-error"> · {p.postingError}</span> : null}</span>
                  {canApprove && <>
                    <Button size="xs" icon={<Check size={12} />} loading={busyId === p.id} onClick={() => void decide(p, true)}>Approve</Button>
                    <Button size="xs" variant="ghost" icon={<X size={12} />} onClick={() => { setRejecting(p); setRejectReason(''); }}>Reject</Button>
                  </>}
                </li>
              ))}
            </ul>
          </section>
        )}

        <SearchInput value={q} onChange={setQ} placeholder="Search stores" />
        {error && <p role="alert" className="m-0 text-[13px] text-error">{error}</p>}
        {!rows ? <SkeletonBox height={240} /> : rows.length === 0 ? (
          <p className="m-0 text-[13px] text-slate">No seller is paid outside the wallet yet. Set a store's default under Stores, or choose a method when assigning a pickup.</p>
        ) : (
          <div className="bg-white border border-bone rounded-xl overflow-x-auto">
            <table className="w-full text-[13px] border-collapse min-w-[860px]">
              <thead><tr className="text-left text-slate bg-cream">
                <th className="px-3 py-2 font-semibold">Store</th><th className="px-3 py-2 font-semibold">Default</th>
                <th className="px-3 py-2 font-semibold text-right">Owed</th><th className="px-3 py-2 font-semibold text-right">Overdue</th>
                {BUCKETS.map(b => <th key={b} className="px-3 py-2 font-semibold text-right">{b} d</th>)}
                <th className="px-3 py-2 font-semibold text-right">Limit / left</th><th className="px-3 py-2" />
              </tr></thead>
              <tbody>
                {rows.map(r => (
                  <tr key={`${r.storeId}-${r.currency}`} className="border-t border-bone">
                    <td className="px-3 py-2"><button type="button" className="bg-transparent border-0 p-0 text-brand-royal font-semibold cursor-pointer text-left" onClick={() => setParams({ store: r.storeId })}>{r.storeName ?? 'Store'}</button>
                      <span className="block text-[11.5px] text-slate">{r.currency} · {r.termsDays} days{r.pendingPayments ? ` · ${r.pendingPayments} waiting` : ''}{r.overpaid ? ` · overpaid ${fmtAmount(r.overpaid, r.currency)}` : ''}</span></td>
                    <td className="px-3 py-2">{PAY_METHOD_SHORT[r.defaultMethod]}</td>
                    <td className="px-3 py-2 text-right tabular-nums font-semibold">{fmtAmount(r.outstanding, '')}{r.planned ? <span className="block text-[11px] font-normal text-slate">+{fmtAmount(r.planned, '')} planned</span> : null}</td>
                    <td className={clsx('px-3 py-2 text-right tabular-nums', r.overdue > 0 && 'text-error font-semibold')}>{fmtAmount(r.overdue, '')}</td>
                    {BUCKETS.map(b => <td key={b} className="px-3 py-2 text-right tabular-nums text-graphite">{r.buckets[b] ? fmtAmount(r.buckets[b], '') : '—'}</td>)}
                    <td className={clsx('px-3 py-2 text-right tabular-nums', r.available !== null && r.available < 0 && 'text-error')}>{r.creditLimit === null ? 'No limit' : `${fmtAmount(r.creditLimit, '')} / ${fmtAmount(r.available ?? 0, '')}`}</td>
                    <td className="px-3 py-2 text-right">{canPay && r.outstanding > 0 && <PayButton row={r} onDone={load} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {openStore && <StatementDrawer storeId={openStore} canPay={canPay} onClose={() => setParams({})} onChanged={load} />}

      {rejecting && (
        <Modal title="Reject payment" onClose={() => setRejecting(null)} mobileSheet
          footer={<><Button variant="ghost" onClick={() => setRejecting(null)}>Cancel</Button><Button variant="danger" loading={busyId === rejecting.id} onClick={() => void decide(rejecting, false)}>Reject</Button></>}>
          <Input label="Reason" value={rejectReason} onChange={e => setRejectReason(e.target.value)} maxLength={300} />
        </Modal>
      )}
      {settingsOpen && (
        <Modal title="Seller payment approvals" onClose={() => setSettingsOpen(false)} mobileSheet
          footer={<><Button variant="ghost" onClick={() => setSettingsOpen(false)}>Cancel</Button><Button onClick={() => void saveSettings()}>Save</Button></>}>
          <div className="flex flex-col gap-2 text-[13px]">
            <p className="m-0 text-graphite">Staff payments and recoveries above this amount wait for someone else with the approve right. 0 = every staff payment needs approval. The owner's payments post at once; cash paid by riders posts at once (it is checked at the rider's handover).</p>
            <Input label="Post without approval up to" type="number" min={0} value={autoApprove} onChange={e => setAutoApprove(e.target.value)} />
          </div>
        </Modal>
      )}
    </>
  );
}

function PayButton({ row, onDone }: { row: SellerCreditRow; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="xs" icon={<HandCoins size={12} />} onClick={() => setOpen(true)}>Pay seller</Button>
      {open && <PaySellerModal storeId={row.storeId} storeName={row.storeName} currency={row.currency} owed={row.outstanding}
        onClose={() => setOpen(false)} onDone={() => { setOpen(false); onDone(); }} />}
    </>
  );
}

/** One store: aging, orders (with Record payment / Recover), payments and the running statement. */
function StatementDrawer({ storeId, canPay, onClose, onChanged }: { storeId: string; canPay: boolean; onClose: () => void; onChanged: () => void }) {
  const [st, setSt] = useState<SellerStatement | null>(null);
  const [error, setError] = useState('');
  const [modal, setModal] = useState<{ kind: 'pay' | 'recover'; s?: Settlement; currency: string; owed: number } | null>(null);
  const [now] = useState(() => Date.now());
  const load = useCallback(() => {
    apiSellerStatement(storeId).then(r => setSt(r.data)).catch(e => setError(errMsg(e, 'Could not load the statement.')));
  }, [storeId]);
  useEffect(() => { load(); }, [load]);
  const done = () => { setModal(null); load(); onChanged(); };
  const currencies = st ? [...new Set(st.settlements.filter(s => s.status === 'open').map(s => s.currency))] : [];

  return (
    <Modal title={st?.store.name ?? 'Seller statement'} onClose={onClose} width={860} drawer>
      {error ? <p role="alert" className="m-0 text-[13px] text-error">{error}</p> : !st ? <SkeletonBox height={300} /> : (
        <div className="flex flex-col gap-4 text-[13px]">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {[['Owed', st.aging.total], ['Overdue', st.aging.overdue], ['Overpaid', st.aging.overpaid], ['Open orders', st.aging.openCount]].map(([l, v]) => (
              <div key={l as string} className="rounded-lg bg-cream px-3 py-2"><p className="m-0 text-[11.5px] text-slate">{l}</p><p className="m-0 text-[16px] font-bold tabular-nums text-carbon">{typeof v === 'number' && l !== 'Open orders' ? fmtAmount(v, '') : v}</p></div>
            ))}
          </div>
          {canPay && currencies.map(c => {
            const owed = Math.round(st.settlements.filter(s => s.status === 'open' && s.currency === c).reduce((a, s) => a + Math.max(0, s.outstanding), 0) * 100) / 100;
            return <div key={c}><Button size="sm" icon={<HandCoins size={13} />} onClick={() => setModal({ kind: 'pay', currency: c, owed })}>Pay seller {fmtAmount(owed, c)}</Button></div>;
          })}

          <section>
            <h3 className="m-0 mb-1.5 text-[14px] font-bold text-carbon">Orders</h3>
            {st.settlements.length === 0 ? <p className="m-0 text-slate">None yet.</p> : (
              <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
                {st.settlements.map(s => {
                  const due = s.status === 'open' ? dueText(s.dueAt, now) : null;
                  return (
                    <li key={s.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-bone px-3 py-2">
                      <span className="flex-1 min-w-[220px]">
                        <strong className="text-carbon">#{s.orderNumber ?? s.orderId.slice(-6)}</strong> · {s.methodLabel} · {fmtAmount(s.owed, s.currency)}
                        <span className="block text-[11.5px] text-slate">items {fmtAmount(s.itemsTotal, s.currency)} − commission {fmtAmount(s.commission, s.currency)} · paid {fmtAmount(s.paidAmount, s.currency)} · picked up {day(s.pickedUpAt)}{due ? ` · ${due.text}` : ''}{s.creditOverride ? ` · over limit: ${s.creditOverride.reason}` : ''}</span>
                      </span>
                      <span className={clsx('rounded-full px-2 py-0.5 text-[11.5px] font-semibold', STATUS_CLS[s.status], due?.overdue && 'bg-error-bg text-error')}>{s.status}</span>
                      {canPay && s.status === 'open' && <Button size="xs" variant="outline" onClick={() => setModal({ kind: 'pay', s, currency: s.currency, owed: s.outstanding })}>Record payment</Button>}
                      {canPay && s.status === 'overpaid' && <Button size="xs" variant="outline" onClick={() => setModal({ kind: 'recover', s, currency: s.currency, owed: -s.outstanding })}>Recover</Button>}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          <section>
            <h3 className="m-0 mb-1.5 text-[14px] font-bold text-carbon">Statement</h3>
            {st.lines.length === 0 ? <p className="m-0 text-slate">Nothing collected yet.</p> : (
              <table className="w-full border-collapse text-[12.5px]">
                <thead><tr className="text-left text-slate"><th className="py-1">Date</th><th className="py-1">Detail</th><th className="py-1 text-right">Owed</th><th className="py-1 text-right">Paid</th><th className="py-1 text-right">Balance</th></tr></thead>
                <tbody>{st.lines.map((l, i) => (
                  <tr key={i} className="border-t border-bone"><td className="py-1">{day(l.at)}</td><td className="py-1">{l.text}</td>
                    <td className="py-1 text-right tabular-nums">{l.owed ? fmtAmount(l.owed, '') : ''}</td><td className="py-1 text-right tabular-nums">{l.paid ? fmtAmount(l.paid, '') : ''}</td>
                    <td className="py-1 text-right tabular-nums font-semibold">{fmtAmount(l.balance, l.currency)}</td></tr>
                ))}</tbody>
              </table>
            )}
          </section>

          <section>
            <h3 className="m-0 mb-1.5 text-[14px] font-bold text-carbon">Payments</h3>
            {st.payments.length === 0 ? <p className="m-0 text-slate">None yet.</p> : (
              <ul className="m-0 p-0 list-none flex flex-col gap-1 text-[12.5px]">
                {st.payments.map(p => (
                  <li key={p.id} className="flex flex-wrap gap-2 items-center"><span className="text-slate">{day(p.createdAt)}</span>
                    <span>{p.kind === 'recovery' ? 'Recovered' : 'Paid'} {fmtAmount(p.amount, p.currency)} · {PAY_LABEL[p.method]}{p.reference ? ` · ${p.reference}` : ''}</span>
                    <span className={clsx('rounded-full px-2 py-0.5 text-[11px] font-semibold', STATUS_CLS[p.status])}>{p.status}</span>
                    {p.rejectReason && <span className="text-error">{p.rejectReason}</span>}</li>
                ))}
              </ul>
            )}
          </section>

          <SellerPayTermsSection storeId={storeId} currency={st.store.baseCurrency} />
        </div>
      )}
      {modal && st && (
        <PaySellerModal storeId={storeId} storeName={st.store.name} currency={modal.currency} owed={modal.owed} settlementId={modal.s?.id}
          orderNumber={modal.s?.orderNumber} recover={modal.kind === 'recover'} onClose={() => setModal(null)} onDone={done} />
      )}
    </Modal>
  );
}

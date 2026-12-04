import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, ExternalLink, Phone, X } from 'lucide-react';
import { Button, Input, SearchInput, Select, Textarea } from '@/components/comman/ui';
import { Modal } from '@/components/comman/ui/Modal';
import { useToast } from '@/contexts/ToastContext';
import { localeDateTime } from '@/utils/localeTime';
import {
  CALL_OUTCOMES, apiTrustApprove, apiTrustCase, apiTrustCaseNote, apiTrustCases, apiTrustReject, pkr, type CaseDetail,
} from '@/api/services/trust';
import { Card, ErrorLine, Loading } from '../growth/shared';
import { useLoad } from '../growth/growthKit';
import { Chips, LevelBadge } from './parts';
import { AdvanceBlock } from './AdvanceBlock';

const ago = (iso: string) => {
  const h = (Date.now() - new Date(iso).getTime()) / 3600_000;
  return h < 1 ? `${Math.max(1, Math.round(h * 60))} min` : h < 48 ? `${Math.round(h)} h` : `${Math.round(h / 24)} days`;
};

/** Held cash-on-delivery orders and flagged payouts, oldest first: call, then approve or cancel. */
export function QueueTab({ canManage, openId, onOpen, initialSearch = '' }: { canManage: boolean; openId: string | null; onOpen: (id: string | null) => void; initialSearch?: string }) {
  const [status, setStatus] = useState<'open' | 'approved' | 'rejected'>('open');
  const [kind, setKind] = useState<'' | 'order' | 'payout'>('');
  const [search, setSearch] = useState(initialSearch);
  const { data, error, loading, reload } = useLoad(() => apiTrustCases({ status, kind: kind || undefined, search: search || undefined, limit: 50 }), [status, kind, search]);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <Chips label="Status" value={status} onChange={setStatus} options={[
          { id: 'open', label: 'Waiting', count: (data?.open.order ?? 0) + (data?.open.payout ?? 0) },
          { id: 'approved', label: 'Approved' }, { id: 'rejected', label: 'Cancelled / kept blocked' },
        ]} />
        <div className="w-[160px]">
          <Select aria-label="Kind" value={kind} onChange={e => setKind(e.target.value as '' | 'order' | 'payout')}>
            <option value="">Orders and payouts</option><option value="order">Orders</option><option value="payout">Payouts</option>
          </Select>
        </div>
        <SearchInput value={search} onChange={setSearch} placeholder="Order #, buyer, store, phone…" className="ms-auto w-[240px]" />
      </div>
      {error && <ErrorLine text={error} />}
      {!data && loading && <Loading h={240} />}
      {data && (
        <div className="rounded-xl border border-bone bg-white overflow-x-auto">
          <table className="w-full text-[13px] border-collapse min-w-[820px]">
            <thead>
              <tr className="text-slate bg-cream/60">
                <th className="text-start font-medium px-4 py-2.5">{status === 'open' ? 'Waiting' : 'Decided'}</th>
                <th className="text-start font-medium px-4 py-2.5">Order / payout</th>
                <th className="text-start font-medium px-4 py-2.5">Buyer / store</th>
                <th className="text-end font-medium px-4 py-2.5">Amount</th>
                <th className="text-start font-medium px-4 py-2.5">Risk</th>
                <th className="text-start font-medium px-4 py-2.5">Main reason</th>
              </tr>
            </thead>
            <tbody>
              {data.rows.length === 0 && <tr><td colSpan={6} className="px-4 py-10 text-center text-slate">{status === 'open' ? 'Nothing waiting. Risky COD orders and flagged payouts appear here.' : 'Nothing here yet.'}</td></tr>}
              {data.rows.map(c => (
                <tr key={c._id} className="border-t border-bone hover:bg-cream/50 cursor-pointer" onClick={() => onOpen(c._id)}>
                  <td className="px-4 py-2.5 whitespace-nowrap">{status === 'open' ? ago(c.createdAt) : c.decidedAt ? localeDateTime(new Date(c.decidedAt)) : '—'}</td>
                  <td className="px-4 py-2.5 font-semibold text-carbon">{c.kind === 'order' ? `Order #${c.orderNumber}` : 'Payout'}</td>
                  <td className="px-4 py-2.5">{c.kind === 'order' ? <>{c.buyerName ?? 'Buyer'}<span className="text-slate">{c.city ? ` · ${c.city}` : ''}</span></> : c.storeName ?? 'Store'}</td>
                  <td className="px-4 py-2.5 text-end tabular-nums whitespace-nowrap">{c.currency} {c.amount.toLocaleString('en-US')}</td>
                  <td className="px-4 py-2.5">
                    {c.kind === 'order' ? <LevelBadge level={c.level} score={c.score} /> : <span className="text-[12px] font-semibold text-error">Payout check</span>}
                    {c.waitingFor === 'advance' && c.status === 'open' && <span className="block mt-0.5 text-[11.5px] font-semibold text-warning-text">Waiting for advance</span>}
                  </td>
                  <td className="px-4 py-2.5 text-charcoal max-w-[320px] truncate" title={c.reasons.map(r => r.text).join(' · ')}>{c.reasons[0]?.text ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {openId && <CaseModal id={openId} canManage={canManage} onClose={() => onOpen(null)} onChanged={reload} />}
    </div>
  );
}

function CaseModal({ id, canManage, onClose, onChanged }: { id: string; canManage: boolean; onClose: () => void; onChanged: () => void }) {
  const toast = useToast();
  const { data: c, error, setData, reload } = useLoad(() => apiTrustCase(id), [id]);
  const [outcome, setOutcome] = useState('');
  const [note, setNote] = useState('');
  const [decision, setDecision] = useState<'' | 'approve' | 'reject'>('');
  const [flags, setFlags] = useState({ trustBuyer: false, blockBuyer: false, blockPhone: false });
  const [busy, setBusy] = useState('');

  const run = async (key: string, fn: () => Promise<{ data: CaseDetail }>, ok: string) => {
    setBusy(key);
    try { const r = await fn(); setData(r.data); toast.success(ok); onChanged(); return true; } catch (e) { toast.error(e instanceof Error ? e.message : 'Failed'); return false; } finally { setBusy(''); }
  };

  const open = c?.status === 'open';
  const isOrder = c?.kind === 'order';
  return (
    <Modal title={c ? (isOrder ? `Order #${c.orderNumber}` : `Payout: ${c.storeName ?? 'store'}`) : 'Case'} onClose={onClose} width={760} mobileSheet fullHeightMobile
      footer={<Button variant="ghost" onClick={onClose}>Close</Button>}>
      {error && <ErrorLine text={error} />}
      {!c && !error && <Loading h={300} />}
      {c && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            {isOrder ? <LevelBadge level={c.level} score={c.score} /> : <span className="text-[12px] font-semibold text-error">Payout check</span>}
            <span className="text-[13px] font-semibold text-carbon">{c.currency} {c.amount.toLocaleString('en-US')}</span>
            {c.amountPKR > 0 && c.currency !== 'PKR' && <span className="text-[12px] text-slate">({pkr(c.amountPKR)})</span>}
            <span className="text-[12px] text-slate">· {localeDateTime(new Date(c.createdAt))}</span>
            {!open && <span className="ms-auto text-[12px] font-semibold">{c.status === 'approved' ? 'Approved' : isOrder ? 'Cancelled' : 'Kept blocked'}{c.decidedByName ? ` by ${c.decidedByName}` : ''}</span>}
          </div>

          {c.advance && <AdvanceBlock adv={c.advance} canManage={canManage} onChanged={() => { reload(); onChanged(); }} />}

          <Card title="Why it was stopped">
            <ul className="m-0 ps-4 text-[13px] text-charcoal flex flex-col gap-1">
              {c.reasons.map(r => <li key={r.code}>{r.text}{r.points ? <span className="text-slate"> (+{r.points})</span> : null}</li>)}
            </ul>
          </Card>

          {isOrder && c.order && (
            <div className="grid gap-3 sm:grid-cols-2">
              <Card title="Delivery">
                <p className="m-0 text-[13px] font-semibold text-carbon">{c.order.shippingAddress?.recipientName}</p>
                <p className="m-0 text-[13px] text-charcoal">{[c.order.shippingAddress?.addressLine1, c.order.shippingAddress?.addressLine2, c.order.shippingAddress?.city].filter(Boolean).join(', ')}</p>
                {c.order.shippingAddress?.phoneNumber && (
                  <a href={`tel:${c.order.shippingAddress.phoneNumber}`} className="mt-1.5 inline-flex items-center gap-1 text-[13px] font-semibold text-brand-royal"><Phone size={13} aria-hidden />{c.order.shippingAddress.phoneNumber}</a>
                )}
                <ul className="m-0 mt-2 ps-4 text-[12.5px] text-slate">
                  {c.order.sellerOrders.flatMap(so => so.items).slice(0, 6).map((i, k) => <li key={k}>{i.quantity} × {i.name}</li>)}
                </ul>
                <Link to={`/admin/orders?q=${encodeURIComponent(c.order.orderNumber)}`} className="mt-2 inline-flex items-center gap-1 text-[12.5px] font-semibold text-brand-royal">Open in orders <ExternalLink size={12} aria-hidden /></Link>
              </Card>
              <Card title="Buyer">
                {c.buyer ? (
                  <div className="text-[13px] flex flex-col gap-1">
                    <p className="m-0 font-semibold text-carbon">{c.buyer.name} <span className="font-normal text-slate">{c.buyer.email}</span></p>
                    <p className="m-0 text-charcoal">{c.buyer.codOrders} COD orders · {c.buyer.deliveredCod} delivered · <b className={c.buyer.refused ? 'text-error' : ''}>{c.buyer.refused} refused/returned</b></p>
                    <p className="m-0 text-slate">Account since {new Date(c.buyer.createdAt).toLocaleDateString()} · phone {c.buyer.phoneVerified ? 'verified' : 'not verified'}</p>
                    {c.buyer.status !== 'none' && <p className="m-0 font-semibold">{c.buyer.status === 'trusted' ? 'Marked trusted' : `Blocked${c.buyer.statusReason ? `: ${c.buyer.statusReason}` : ''}`}</p>}
                  </div>
                ) : <p className="m-0 text-[13px] text-slate">No buyer record.</p>}
              </Card>
            </div>
          )}

          {(c.notes.length > 0 || (c.order?.codConfirmations.length ?? 0) > 0) && (
            <Card title="Calls and notes">
              <ul className="m-0 p-0 list-none flex flex-col gap-1.5 text-[12.5px]">
                {c.notes.map((n, i) => (
                  <li key={i}><span className="font-semibold text-carbon">{n.byName}</span> <span className="text-slate">{localeDateTime(new Date(n.at))}</span>
                    {n.outcome && <span className="ms-1 rounded bg-cream px-1.5 py-px font-semibold">{CALL_OUTCOMES.find(o => o.id === n.outcome)?.label ?? n.outcome}</span>}
                    {n.text && <span className="block text-charcoal">{n.text}</span>}
                  </li>
                ))}
              </ul>
            </Card>
          )}

          {canManage && open && (
            <Card title="Act on it">
              {isOrder && (
                <div className="grid gap-2 sm:grid-cols-[200px_1fr_auto] items-end mb-4">
                  <Select label="Call outcome" value={outcome} onChange={e => setOutcome(e.target.value)}>
                    <option value="">Just a note</option>
                    {CALL_OUTCOMES.map(o => <option key={o.id} value={o.id}>{o.label}</option>)}
                  </Select>
                  <Input label="Note" value={note} maxLength={500} onChange={e => setNote(e.target.value)} placeholder="e.g. Buyer confirmed, asked for evening delivery" />
                  <Button size="sm" variant="outline" loading={busy === 'note'} disabled={!outcome && !note.trim()} onClick={async () => {
                    if (await run('note', () => apiTrustCaseNote(id, { outcome: outcome || undefined, text: note }), 'Saved')) { setOutcome(''); setNote(''); }
                  }}>Save</Button>
                </div>
              )}
              <div className="flex flex-wrap gap-2">
                <Button size="sm" icon={<Check size={14} />} onClick={() => setDecision('approve')}>{isOrder ? 'Approve: seller can ship' : 'Clear payout'}</Button>
                <Button size="sm" variant="outline" icon={<X size={14} />} onClick={() => setDecision('reject')}>{isOrder ? 'Cancel order' : 'Keep blocked'}</Button>
              </div>
              {decision && (
                <div className="mt-3 rounded-lg border border-bone bg-cream p-3 flex flex-col gap-2">
                  <Textarea label={decision === 'approve' ? 'Note (optional)' : 'Reason'} rows={2} value={note} maxLength={300} onChange={e => setNote(e.target.value)}
                    placeholder={decision === 'approve' ? 'e.g. Confirmed on call' : isOrder ? 'e.g. Buyer did not answer 3 calls' : 'e.g. Bank details not confirmed'} />
                  {isOrder && decision === 'approve' && (
                    <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={flags.trustBuyer} onChange={e => setFlags(f => ({ ...f, trustBuyer: e.target.checked }))} />Mark this buyer as trusted (no more checks)</label>
                  )}
                  {isOrder && decision === 'reject' && (
                    <>
                      <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={flags.blockBuyer} onChange={e => setFlags(f => ({ ...f, blockBuyer: e.target.checked }))} />Block this buyer from cash on delivery</label>
                      <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" checked={flags.blockPhone} onChange={e => setFlags(f => ({ ...f, blockPhone: e.target.checked }))} />Add the phone number to the blocklist</label>
                    </>
                  )}
                  <div className="flex gap-2 justify-end">
                    <Button size="sm" variant="ghost" onClick={() => setDecision('')}>Back</Button>
                    <Button size="sm" loading={busy === 'decide'} variant={decision === 'reject' ? 'danger' : 'primary'} onClick={async () => {
                      const ok = await run('decide', () => decision === 'approve'
                        ? apiTrustApprove(id, { note, trustBuyer: flags.trustBuyer })
                        : apiTrustReject(id, { note, blockBuyer: flags.blockBuyer, blockPhone: flags.blockPhone }),
                      decision === 'approve' ? (isOrder ? 'Approved: the seller can ship' : 'Payout cleared') : (isOrder ? 'Order cancelled' : 'Payout kept blocked'));
                      if (ok) { setDecision(''); setNote(''); }
                    }}>{decision === 'approve' ? 'Confirm approval' : isOrder ? 'Cancel the order' : 'Keep blocked'}</Button>
                  </div>
                  {!isOrder && decision === 'approve' && <p className="m-0 text-[12px] text-slate">Then approve the payout in Finance as usual.</p>}
                </div>
              )}
            </Card>
          )}
        </div>
      )}
    </Modal>
  );
}

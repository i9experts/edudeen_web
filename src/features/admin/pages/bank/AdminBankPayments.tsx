import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, ExternalLink, Landmark, Search, XCircle } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { Badge, Button, Input, Modal, TabBar, Textarea } from '@/components/comman/ui';
import { AdminStudioHeader, ADMIN_GUTTER } from '@/features/admin/components/studio';
import { useAdminAccess } from '@/hooks/admin/useAdminAccess';
import { useLoad, fmtDateTime } from '@/features/admin/pages/premium/useLoad';
import { safeHttpUrl } from '@/utils/safeRedirect';
import type { BadgeColor } from '@/types';
import {
  apiAdminBankConfirm, apiAdminBankList, apiAdminBankProof, apiAdminBankReject, apiAdminBankReverse, apiAdminBankSummary,
  type BankPayment, type BankPaymentStatus,
} from '@/api/services/bankPayments';

const TABS = [
  { id: 'to_confirm', label: 'Accepted · to confirm' },
  { id: 'to_check', label: 'To check' },
  { id: 'all', label: 'All' },
];

const STATUS: Record<BankPaymentStatus, { label: string; color: BadgeColor }> = {
  awaiting_proof: { label: 'Waiting for receipt', color: 'gray' },
  pending_review: { label: 'To check', color: 'yellow' },
  active: { label: 'Accepted · confirm', color: 'blue' },
  confirmed: { label: 'Confirmed', color: 'green' },
  rejected: { label: 'Rejected', color: 'red' },
  reversed: { label: 'Reversed', color: 'red' },
  expired: { label: 'Expired', color: 'gray' },
  cancelled: { label: 'Cancelled', color: 'gray' },
};

const HOLD: Record<string, string> = {
  check_off: 'Automatic reading is off or the file is not an image',
  duplicate: 'Same receipt used for another payment',
  mismatch: 'Receipt does not match',
  unreadable: 'Receipt could not be read',
  payee: 'Edudeen account not visible on the receipt',
  date: 'Receipt date missing or not recent',
  activation_failed: 'Matched, but giving access failed — approve to retry',
};

const pkr = (n: number) => `PKR ${Math.round(n).toLocaleString()}`;
const whatFor = (p: BankPayment) => p.kind === 'plan'
  ? `${p.planName ?? 'Plan'} · ${p.billingInterval}${p.renewal ? ' · renewal' : ''}`
  : `${(p.quantity * 500).toLocaleString()} AI credits`;

/** Sellers paying Edudeen by bank transfer (plans, AI credits): confirm automatic acceptances, check the rest. */
export function AdminBankPayments() {
  usePageTitle('Plan payments');
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(t => t.id === params.get('tab')) ? (params.get('tab') as string) : 'to_confirm';
  const [q, setQ] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState<BankPayment | null>(null);
  const { can } = useAdminAccess();
  const canAct = can('payments.approve');
  const summary = useLoad(() => apiAdminBankSummary().then(r => r.data), []);
  const list = useLoad(() => apiAdminBankList({ status: tab, q: search || undefined, page }).then(r => r.data), [tab, search, page]);
  const s = summary.data;
  const refresh = () => { void list.refetch(); void summary.refetch(); };

  return (
    <div>
      <AdminStudioHeader
        eyebrow="Edudeen team workspace · Finance"
        title="Plan payments"
        subtitle="Sellers paying their plan or AI credits by bank transfer. A matching receipt gives access at once — confirm the money arrived, or reverse it."
      />
      <div className={`${ADMIN_GUTTER} pt-5 pb-10 flex flex-col gap-4`}>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Stat label="Accepted · to confirm" value={s?.toConfirm} tone="blue" />
          <Stat label="Receipts to check" value={s?.toCheck} tone="amber" />
          <Link to="/admin/premium?tab=payments" className="no-underline"><Stat label="Premium · to confirm" value={s?.premiumToConfirm} tone="blue" link /></Link>
          <Link to="/admin/premium?tab=payments" className="no-underline"><Stat label="Premium · to check" value={s?.premiumToCheck} tone="amber" link /></Link>
        </div>
        <TabBar tabs={TABS} active={tab} onChange={id => { setPage(1); setParams(id === 'to_confirm' ? {} : { tab: id }); }} />
        <form className="flex gap-2 max-w-[420px]" onSubmit={e => { e.preventDefault(); setPage(1); setSearch(q.trim()); }}>
          <Input value={q} onChange={e => setQ(e.target.value)} placeholder="Store name" aria-label="Search by store name" />
          <Button type="submit" variant="outline" icon={<Search size={14} />}>Search</Button>
        </form>

        {list.error ? (
          <div className="bg-white border border-bone rounded-xl px-4 py-6 text-center">
            <p className="text-[13px] text-error mb-2">{list.error}</p>
            <Button variant="outline" size="sm" onClick={() => void list.refetch()}>Try again</Button>
          </div>
        ) : (
          <div className="bg-white border border-bone rounded-xl overflow-hidden">
            {list.loading && !list.data ? <p className="px-5 py-6 text-[13px] text-slate">Loading…</p>
              : !list.data?.payments.length ? (
                <div className="px-5 py-10 text-center">
                  <Landmark size={28} className="text-slate mx-auto mb-2" />
                  <p className="text-[13px] font-semibold text-carbon">{tab === 'to_confirm' ? 'Nothing to confirm' : tab === 'to_check' ? 'No receipts waiting' : 'No bank payments yet'}</p>
                  <p className="text-[12px] text-slate mt-1">Bank-transfer payments for seller plans and AI credits show up here.</p>
                </div>
              ) : (
                <ul className="m-0 p-0 list-none">
                  {list.data.payments.map(p => (
                    <li key={p._id}>
                      <button type="button" onClick={() => setOpen(p)} className="w-full text-start bg-transparent border-0 border-b border-[#f0eee6] last:border-b-0 px-5 py-3 cursor-pointer hover:bg-cream/60 flex flex-wrap items-center justify-between gap-3">
                        <span className="min-w-0">
                          <span className="block text-[13px] font-semibold text-carbon truncate">{p.storeName ?? 'Store'} · {whatFor(p)}</span>
                          <span className="block text-[12px] text-slate">
                            {pkr(p.amountPKR)} (${p.amountUSD.toFixed(2)}){p.submittedAt ? ` · sent ${fmtDateTime(p.submittedAt)}` : ` · created ${fmtDateTime(p.createdAt)}`}
                            {p.holdReason && p.status === 'pending_review' ? ` · ${HOLD[p.holdReason] ?? p.holdReason}` : ''}
                          </span>
                        </span>
                        <Badge color={STATUS[p.status].color} dot>{STATUS[p.status].label}</Badge>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            {(list.data?.pages ?? 1) > 1 && (
              <div className="flex items-center justify-between px-5 py-3 border-t border-bone text-[12px] text-slate">
                <span>Page {page} of {list.data?.pages}</span>
                <span className="flex gap-2">
                  <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
                  <Button size="sm" variant="outline" disabled={page >= (list.data?.pages ?? 1)} onClick={() => setPage(p => p + 1)}>Next</Button>
                </span>
              </div>
            )}
          </div>
        )}
      </div>
      {open && <BankPaymentModal payment={open} canAct={canAct} onClose={() => setOpen(null)} onDone={() => { setOpen(null); refresh(); }} />}
    </div>
  );
}

function Stat({ label, value, tone, link }: { label: string; value: number | undefined; tone: 'blue' | 'amber'; link?: boolean }) {
  return (
    <div className="bg-white border border-bone rounded-xl px-4 py-3 h-full">
      <p className="text-[12px] text-slate m-0 flex items-center gap-1">{label}{link && <ExternalLink size={11} />}</p>
      <p className={`text-[22px] font-bold m-0 mt-1 ${value ? (tone === 'blue' ? 'text-[#1a5a8a]' : 'text-[#946200]') : 'text-carbon'}`}>{value ?? '—'}</p>
    </div>
  );
}

function BankPaymentModal({ payment: p, canAct, onClose, onDone }: { payment: BankPayment; canAct: boolean; onClose: () => void; onDone: () => void }) {
  const [mode, setMode] = useState<'view' | 'reject' | 'reverse'>('view');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [proofUrl, setProofUrl] = useState<string | null>(null);
  const [proofState, setProofState] = useState<'idle' | 'loading' | 'error'>('idle');
  const reasonOk = reason.trim().length >= 3;
  const rc = p.receiptCheck;

  async function loadProof() {
    setProofState('loading');
    try {
      const r = await apiAdminBankProof(p._id);
      if (!r.data.url) throw new Error('none');
      setProofUrl(r.data.url); setProofState('idle');
    } catch { setProofState('error'); }
  }

  async function run(fn: () => Promise<unknown>) {
    setBusy(true); setError('');
    try { await fn(); onDone(); } catch (err) { setError(err instanceof Error ? err.message : 'The action failed.'); } finally { setBusy(false); }
  }

  const back = <Button variant="ghost" onClick={() => setMode('view')}>Back</Button>;
  const footer = !canAct ? <Button variant="outline" onClick={onClose}>Close</Button>
    : mode === 'reject' ? <>{back}<Button variant="danger" loading={busy} disabled={!reasonOk} onClick={() => void run(() => apiAdminBankReject(p._id, reason.trim()))}>Reject receipt</Button></>
    : mode === 'reverse' ? <>{back}<Button variant="danger" loading={busy} disabled={!reasonOk} onClick={() => void run(() => apiAdminBankReverse(p._id, reason.trim()))}>Reverse payment</Button></>
    : p.status === 'active' ? <>
        <Button variant="outline" icon={<XCircle size={14} />} onClick={() => setMode('reverse')}>Money not received</Button>
        <Button icon={<CheckCircle2 size={14} />} loading={busy} onClick={() => void run(() => apiAdminBankConfirm(p._id))}>Money received</Button>
      </>
    : p.status === 'pending_review' ? <>
        <Button variant="outline" icon={<XCircle size={14} />} onClick={() => setMode('reject')}>Reject</Button>
        <Button icon={<CheckCircle2 size={14} />} loading={busy} onClick={() => void run(() => apiAdminBankConfirm(p._id))}>Approve · give access</Button>
      </>
    : p.status === 'confirmed' ? <>
        <Button variant="outline" onClick={onClose}>Close</Button>
        <Button variant="danger" onClick={() => setMode('reverse')}>Reverse</Button>
      </>
    : <Button variant="outline" onClick={onClose}>Close</Button>;

  return (
    <Modal mobileSheet title="Bank transfer" width={560} onClose={onClose} footer={footer}>
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-charcoal truncate m-0">{p.storeName ?? 'Store'}</p>
            <p className="text-[12px] text-slate m-0">{whatFor(p)}</p>
          </div>
          <Badge color={STATUS[p.status].color} dot>{STATUS[p.status].label}</Badge>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-cream border border-bone rounded-[8px] px-3 py-3 text-[12.5px]">
          <div><span className="text-slate">Amount</span><p className="font-semibold text-carbon m-0">{pkr(p.amountPKR)} <span className="text-slate font-normal">· ${p.amountUSD.toFixed(2)} at {p.fxRateUsed.toFixed(2)}</span></p></div>
          <div><span className="text-slate">Transaction ID</span><p className="font-medium text-carbon font-mono break-all m-0">{p.transactionReference || '—'}</p></div>
          <div><span className="text-slate">Receipt sent</span><p className="font-medium text-carbon m-0">{p.submittedAt ? fmtDateTime(p.submittedAt) : '—'}</p></div>
          <div><span className="text-slate">{p.autoApproved ? 'Access given automatically' : 'Reviewed'}</span><p className="font-medium text-carbon m-0">{p.activatedAt ? fmtDateTime(p.activatedAt) : p.reviewedAt ? fmtDateTime(p.reviewedAt) : '—'}</p></div>
        </div>

        {rc && (
          <div className={`text-[12px] rounded-md px-2.5 py-2 ${rc.status === 'match' && !rc.duplicate ? 'bg-success-bg text-success' : 'bg-warning-bg text-warning'}`}>
            <p className="m-0 font-semibold flex items-center gap-1.5">
              {rc.status === 'match' && !rc.duplicate ? <CheckCircle2 size={13} /> : <AlertTriangle size={13} />}
              Automatic check: {rc.duplicate ? 'receipt already used for another payment' : rc.status}
            </p>
            {rc.note && <p className="m-0 mt-1">{rc.note}</p>}
            <p className="m-0 mt-1 text-charcoal">
              Read: {rc.amountRead != null ? `PKR ${rc.amountRead.toLocaleString()}` : 'no amount'}
              {rc.payeeRead ? ` · paid to ${rc.payeeRead}` : ''}{rc.dateRead ? ` · ${rc.dateRead}` : ''}{rc.referenceRead ? ` · ref ${rc.referenceRead}` : ''}
            </p>
          </div>
        )}
        {p.status === 'pending_review' && p.holdReason && <p className="text-[12px] text-charcoal m-0">Waiting because: {HOLD[p.holdReason] ?? p.holdReason}.</p>}
        {p.status === 'active' && <p className="text-[12px] text-charcoal bg-cream border border-bone rounded-md px-2.5 py-2 m-0">The receipt matched, so the seller already has access. Check {pkr(p.amountPKR)} reached Edudeen's account, then confirm. If it never arrived, reverse it: {p.kind === 'plan' ? 'the plan change is undone' : 'the unspent credits are removed'}.</p>}
        {p.rejectionReason && (p.status === 'rejected' || p.status === 'reversed') && <p className="text-[12px] text-error bg-error-bg rounded-md px-2 py-1.5 m-0">{p.status === 'rejected' ? 'Rejected' : 'Reversed'}: {p.rejectionReason}</p>}

        {p.hasProof && (safeHttpUrl(proofUrl) ? (
          <a href={safeHttpUrl(proofUrl)} target="_blank" rel="noreferrer" className="block rounded-[8px] overflow-hidden border border-bone">
            <img src={safeHttpUrl(proofUrl)} alt="Transfer receipt" className="w-full max-h-[340px] object-contain bg-cream" />
          </a>
        ) : (
          <div>
            <Button variant="outline" size="sm" loading={proofState === 'loading'} onClick={() => void loadProof()}>View receipt</Button>
            {proofState === 'error' && <p role="alert" className="text-[12px] text-error mt-1">Could not load the receipt. Try again.</p>}
          </div>
        ))}

        {(mode === 'reject' || mode === 'reverse') && (
          <Textarea label="Why (shown to the seller)" rows={2} value={reason} onChange={e => setReason(e.target.value)}
            placeholder={mode === 'reject' ? 'Amount on the receipt is less than the plan price' : 'No matching transfer in the bank statement'}
            error={reason && !reasonOk ? 'Give at least 3 characters.' : undefined} />
        )}
        {error && <p role="alert" className="text-[12px] text-error m-0">{error}</p>}
      </div>
    </Modal>
  );
}

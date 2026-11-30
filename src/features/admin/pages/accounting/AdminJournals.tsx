import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { clsx } from 'clsx';
import { BookOpen, Plus, RefreshCw } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { AdminPageHeader } from '@/components/comman/ui/AdminPageHeader';
import { Button } from '@/components/comman/ui/Button';
import { Input, Select } from '@/components/comman/ui/Input';
import { Modal } from '@/components/comman/ui/Modal';
import { TabBar } from '@/components/comman/ui/TabBar';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { useToast } from '@/contexts/ToastContext';
import { apiAcctJournal, apiAcctJournalAction, apiAcctJournals, fmtAmount, fmtDay, todayStr, type JournalEntry } from '@/api/services/accounting';
import { DateField, ErrorBox, StatusPill } from './acctShared';
import { accountLabel, errMsg, useAccounts, useAcctRights } from './acctUtils';
import { JournalEditor } from './JournalEditor';

const TABS = [
  { id: '', label: 'All' }, { id: 'submitted', label: 'Waiting approval' }, { id: 'draft', label: 'Drafts' }, { id: 'posted', label: 'Posted' }, { id: 'void', label: 'Void' },
];
const SOURCE_LABEL: Record<string, string> = {
  seller_tx: 'Seller ledger', payout_completed: 'Payout paid', platform_plan_invoice: 'Plan invoice', platform_plan_refund: 'Plan refund',
  addon_purchase: 'Add-on', premium_payment: 'Premium', depreciation: 'Depreciation', asset_purchase: 'Asset purchase', asset_disposal: 'Asset disposal',
  opening_balance: 'Opening balances', reversal: 'Reversal', payroll: 'Payroll', gift_card_tx: 'Gift card', gift_card_breakage: 'Gift card expiry',
  platform_shipping: 'Shipping income', platform_shipping_reversal: 'Shipping reversed', courier_invoice: 'Courier invoice', courier_invoice_payment: 'Courier invoice paid', reclass_bank_transfer: 'Bank transfer reclassified',
  rider_cod: 'Rider COD collected', rider_seller_payment: 'Rider paid seller', rider_handover: 'Rider cash handed in', rider_adjustment: 'Rider cash adjustment',
  pickup_payment: 'Seller paid at pickup',
};

/** Journal entries: every posted (automatic and manual) entry, plus drafts and those waiting for approval. */
export function AdminJournals() {
  usePageTitle('Journal entries');
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  const [kind, setKind] = useState('');
  const [search, setSearch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: JournalEntry[]; total: number; limit: number } | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  // ?open=<journal id> (links from Stripe settlements / COD remittances) opens that entry straight away.
  const [open, setOpen] = useState<string | null>(() => params.get('open'));
  const [editing, setEditing] = useState<JournalEntry | 'new' | null>(null);
  const { canPrepare } = useAcctRights();

  const load = useCallback(() => {
    setLoading(true);
    apiAcctJournals({ status, kind, search: search.trim(), from, to, page, limit: 50 })
      .then(r => { setData(r.data); setError(''); })
      .catch(e => setError(errMsg(e, 'Could not load journal entries.')))
      .finally(() => setLoading(false));
  }, [status, kind, search, from, to, page]);
  useEffect(() => { const t = setTimeout(load, search ? 300 : 0); return () => clearTimeout(t); }, [load, search]);

  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  return (
    <>
      <AdminPageHeader title="Journal entries" subtitle="Automatic postings from sales, payouts and subscriptions, and manual entries prepared by finance. Amounts in PKR." icon={<BookOpen size={18} />}
        actions={<>
          <Button size="sm" variant="ghost" icon={<RefreshCw size={13} />} onClick={load}>Refresh</Button>
          {canPrepare && <Button size="sm" icon={<Plus size={14} />} onClick={() => setEditing('new')}>New entry</Button>}
        </>} />
      <div className="px-4 sm:px-7 py-5 flex flex-col gap-4">
        <TabBar tabs={TABS.map(t => ({ id: t.id || 'all', label: t.label }))} active={status || 'all'} onChange={id => { setPage(1); setParams(id === 'all' ? {} : { status: id }, { replace: true }); }} />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_160px_160px_160px] gap-3 items-end">
          <Input label="Search" placeholder="Entry number, description, reference or party" value={search} onChange={e => { setPage(1); setSearch(e.target.value); }} />
          <Select label="Type" value={kind} onChange={e => { setPage(1); setKind(e.target.value); }}>
            <option value="">All</option><option value="auto">Automatic</option><option value="manual">Manual</option><option value="opening">Opening balances</option>
          </Select>
          <DateField label="From" value={from} onChange={v => { setPage(1); setFrom(v); }} />
          <DateField label="To" value={to} onChange={v => { setPage(1); setTo(v); }} />
        </div>
        {error && <ErrorBox message={error} onRetry={load} />}
        {!data && loading ? (
          <div className="flex flex-col gap-2">{[0, 1, 2, 3].map(i => <SkeletonBox key={i} className="h-12 w-full" />)}</div>
        ) : data && data.items.length === 0 ? (
          <div className="rounded-xl border border-bone bg-white px-4 py-10 text-center text-[13px] text-slate">No journal entries match these filters.</div>
        ) : data && (
          <div className={clsx('rounded-xl border border-bone bg-white overflow-x-auto', loading && 'opacity-60')}>
            <table className="w-full text-[13px] min-w-[720px]">
              <thead>
                <tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-bone">
                  <th className="px-3 py-2.5 font-semibold">Date</th>
                  <th className="px-3 py-2.5 font-semibold">Entry</th>
                  <th className="px-3 py-2.5 font-semibold">Description</th>
                  <th className="px-3 py-2.5 font-semibold">Source</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Amount</th>
                  <th className="px-3 py-2.5 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody>
                {data.items.map(j => (
                  <tr key={j._id} onClick={() => setOpen(j._id)} className="border-b border-bone last:border-0 hover:bg-fog cursor-pointer">
                    <td className="px-3 py-2.5 whitespace-nowrap">{fmtDay(j.date)}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap font-mono text-[12px]">{j.number.startsWith('DRAFT-') ? '—' : j.number}</td>
                    <td className="px-3 py-2.5 max-w-[360px]"><span className="line-clamp-2">{j.memo || '—'}</span>{j.flags.length > 0 && <span className="block text-[11.5px] text-warning-text line-clamp-1">{j.flags[0]}</span>}</td>
                    <td className="px-3 py-2.5 whitespace-nowrap text-graphite">{j.source ? SOURCE_LABEL[j.source.type] ?? j.source.type : j.kind === 'opening' ? 'Opening balances' : 'Manual'}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums whitespace-nowrap">{fmtAmount(j.total)}</td>
                    <td className="px-3 py-2.5"><StatusPill status={j.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {data && pages > 1 && (
          <div className="flex items-center justify-between text-[13px] text-slate">
            <span>{data.total} entries · page {page} of {pages}</span>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
              <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(p => p + 1)}>Next</Button>
            </div>
          </div>
        )}
      </div>
      {open && <JournalDetail id={open} onClose={() => setOpen(null)} onChanged={load} onEdit={j => { setOpen(null); setEditing(j); }} />}
      {editing && <JournalEditor entry={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </>
  );
}

/** One entry with its lines and the actions this person may take on it. */
export function JournalDetail({ id, onClose, onChanged, onEdit }: { id: string; onClose: () => void; onChanged: () => void; onEdit: (j: JournalEntry) => void }) {
  const toast = useToast();
  const accounts = useAccounts();
  const { canPrepare, canApprove, isOwner, myId } = useAcctRights();
  const [j, setJ] = useState<JournalEntry | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [reverseDate, setReverseDate] = useState(todayStr());
  useEffect(() => { apiAcctJournal(id).then(r => setJ(r.data)).catch(e => setError(errMsg(e, 'Could not load the entry.'))); }, [id]);

  const act = async (action: 'submit' | 'approve' | 'reject' | 'void' | 'reverse', body: Record<string, unknown> = {}, done = 'Done.') => {
    setBusy(action);
    try {
      await apiAcctJournalAction(id, action, body);
      toast.success(done);
      onChanged();
      onClose();
    } catch (e) {
      toast.error(errMsg(e, 'That did not work.'));
    } finally {
      setBusy(null);
    }
  };
  const mine = !!j && j.preparedBy === myId;
  const dr = j ? j.lines.reduce((s, l) => s + l.debit, 0) : 0;
  const cr = j ? j.lines.reduce((s, l) => s + l.credit, 0) : 0;

  return (
    <Modal title={j ? (j.number.startsWith('DRAFT-') ? 'Draft entry' : j.number) : 'Journal entry'} onClose={onClose} width={860} fullHeightMobile
      footer={j && <div className="flex flex-wrap gap-2 justify-end w-full">
        {j.status === 'draft' && (mine || isOwner) && canPrepare && <Button variant="outline" onClick={() => onEdit(j)}>Edit</Button>}
        {j.status === 'draft' && canPrepare && <Button loading={busy === 'submit'} disabled={!!busy} onClick={() => void act('submit', {}, 'Sent for approval.')}>Send for approval</Button>}
        {j.status === 'submitted' && canApprove && <Button variant="outline" loading={busy === 'reject'} disabled={!!busy} onClick={() => void act('reject', {}, 'Sent back to draft.')}>Send back</Button>}
        {j.status === 'submitted' && canApprove && (!mine || isOwner) && <Button loading={busy === 'approve'} disabled={!!busy} onClick={() => void act('approve', {}, 'Approved and posted.')}>Approve & post</Button>}
        {(j.status === 'draft' || j.status === 'submitted') && (canApprove || mine) && <Button variant="danger" loading={busy === 'void'} disabled={!!busy} onClick={() => void act('void', {}, 'Entry voided.')}>Void</Button>}
        {j.status === 'posted' && canApprove && !j.reversedBy && j.source?.type !== 'reversal' && (
          <div className="flex items-end gap-2">
            <DateField label="Reversal date" value={reverseDate} onChange={setReverseDate} />
            <Button variant="outline" loading={busy === 'reverse'} disabled={!!busy} onClick={() => void act('reverse', { date: reverseDate }, 'Reversal posted.')}>Reverse</Button>
          </div>
        )}
      </div>}>
      {error && <ErrorBox message={error} />}
      {!j && !error && <SkeletonBox className="h-40 w-full" />}
      {j && (
        <div className="flex flex-col gap-3 text-[13px]">
          <div className="flex flex-wrap gap-x-6 gap-y-1 text-graphite">
            <span>Date <strong className="text-carbon">{fmtDay(j.date)}</strong></span>
            <span>Period <strong className="text-carbon">{j.period}</strong> · FY {j.fiscalYear}</span>
            <span><StatusPill status={j.status} /></span>
            {j.source && <span>Source <strong className="text-carbon">{SOURCE_LABEL[j.source.type] ?? j.source.type}</strong>{j.source.ref ? ` · ${j.source.ref}` : ''}</span>}
          </div>
          {j.memo && <p className="m-0 text-carbon">{j.memo}</p>}
          {j.flags.map(f => <p key={f} className="m-0 rounded-md bg-warning-bg px-3 py-2 text-[12.5px] text-warning-text">{f}</p>)}
          {j.reversedBy && <p className="m-0 text-[12.5px] text-slate">This entry has been reversed.</p>}
          {j.voidReason && <p className="m-0 text-[12.5px] text-slate">Note: {j.voidReason}</p>}
          <div className="rounded-lg border border-bone overflow-x-auto">
            <table className="w-full text-[13px] min-w-[620px]">
              <thead>
                <tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-bone bg-cream/60">
                  <th className="px-3 py-2 font-semibold">Account</th><th className="px-3 py-2 font-semibold">Party / note</th>
                  <th className="px-3 py-2 font-semibold text-right">Debit</th><th className="px-3 py-2 font-semibold text-right">Credit</th>
                </tr>
              </thead>
              <tbody>
                {j.lines.map((l, i) => (
                  <tr key={i} className="border-b border-bone last:border-0 align-top">
                    <td className="px-3 py-2">{accountLabel(accounts, l.accountCode)}</td>
                    <td className="px-3 py-2 text-graphite">
                      {l.party?.name && <span className="block text-carbon">{l.party.name} <span className="text-slate">({l.party.type})</span></span>}
                      {l.description}
                      {l.currency && l.currency !== 'PKR' && l.amountOriginal != null && <span className="block text-[11.5px] text-slate">{l.currency} {l.amountOriginal.toFixed(2)} @ {Number(l.fxRate).toFixed(4)}</span>}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{l.debit ? fmtAmount(l.debit) : ''}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{l.credit ? fmtAmount(l.credit) : ''}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot><tr className="font-semibold bg-cream/60"><td className="px-3 py-2" colSpan={2}>Total (PKR)</td><td className="px-3 py-2 text-right tabular-nums">{fmtAmount(dr)}</td><td className="px-3 py-2 text-right tabular-nums">{fmtAmount(cr)}</td></tr></tfoot>
            </table>
          </div>
          {j.status === 'submitted' && mine && !isOwner && <p className="m-0 text-[12.5px] text-slate">You prepared this entry, so someone else must approve it.</p>}
        </div>
      )}
    </Modal>
  );
}

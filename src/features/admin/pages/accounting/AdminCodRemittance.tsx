import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Plus, Trash2, Truck } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { AdminPageHeader } from '@/components/comman/ui/AdminPageHeader';
import { Button } from '@/components/comman/ui/Button';
import { Input, Select } from '@/components/comman/ui/Input';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { useToast } from '@/contexts/ToastContext';
import { fmtAmount, fmtDay } from '@/api/services/accounting';
import { apiCodAction, apiCodGet, apiCodUpdate, COD_LINE_LABEL, courierLabel, type CodLineStatus, type CodRemittance } from '@/api/services/settlements';
import { AccountSelect, Card, DateField, ErrorBox, Tile } from './acctShared';
import { accountLabel, errMsg, useAccounts, useAcctRights } from './acctUtils';
import { LineStatusPill, RemittanceStatusPill } from './codShared';

/** One courier statement: parcels matched to our shipments, totals, and the prepare -> approve steps. */
export function AdminCodRemittance() {
  const { id = '' } = useParams();
  usePageTitle('COD remittance');
  const toast = useToast();
  const accounts = useAccounts();
  const { canPrepare, canApprove, isOwner, myId } = useAcctRights();
  const [rem, setRem] = useState<CodRemittance | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<'' | CodLineStatus>('');
  const [header, setHeader] = useState<{ remittanceDate: string; statementRef: string; bankAccount: string; netReceived: string; otherDeductions: string; otherDeductionsAccount: string } | null>(null);
  const [add, setAdd] = useState({ trackingNumber: '', codCollected: '', charges: '' });

  const load = useCallback(() => {
    apiCodGet(id).then(r => {
      setRem(r.data); setError('');
      setHeader({
        remittanceDate: fmtDay(r.data.remittanceDate), statementRef: r.data.statementRef ?? '', bankAccount: r.data.bankAccount, netReceived: String(r.data.netReceived),
        otherDeductions: String(r.data.otherDeductions || ''), otherDeductionsAccount: r.data.otherDeductionsAccount || '6900',
      });
    }).catch(e => setError(errMsg(e, 'Could not load the remittance.')));
  }, [id]);
  useEffect(load, [load]);

  const counts = useMemo(() => {
    const c: Partial<Record<CodLineStatus, number>> = {};
    for (const l of rem?.lines ?? []) c[l.status] = (c[l.status] ?? 0) + 1;
    return c;
  }, [rem]);
  const shown = (rem?.lines ?? []).filter(l => !filter || l.status === filter);
  const draft = rem?.status === 'draft';
  const editable = draft && canPrepare;
  const mine = !!rem && (rem.preparedBy === myId || rem.submittedBy === myId);

  const act = async (fn: () => Promise<{ data: CodRemittance }>, ok: string) => {
    setBusy(true);
    try { const r = await fn(); setRem(r.data); toast.success(ok); load(); } catch (e) { toast.error(errMsg(e, 'That did not work.')); } finally { setBusy(false); }
  };
  const saveHeader = () => header && void act(() => apiCodUpdate(id, {
    remittanceDate: header.remittanceDate, statementRef: header.statementRef, bankAccount: header.bankAccount, netReceived: Number(header.netReceived) || 0,
    otherDeductions: Number(header.otherDeductions) || 0, otherDeductionsAccount: header.otherDeductionsAccount,
  }), 'Saved.');
  const addLine = () => {
    if (!add.trackingNumber.trim()) return;
    void act(() => apiCodUpdate(id, { upsertLines: [{ trackingNumber: add.trackingNumber.trim(), codCollected: Number(add.codCollected) || 0, charges: Number(add.charges) || 0 }] }), 'Parcel saved.');
    setAdd({ trackingNumber: '', codCollected: '', charges: '' });
  };
  const reject = () => { const reason = window.prompt('Why is it going back to the preparer?') ?? ''; void act(() => apiCodAction(id, 'reject', reason), 'Sent back to draft.'); };

  return (
    <>
      <AdminPageHeader title={rem ? `${courierLabel(rem.courier)} remittance ${rem.statementRef ?? ''}`.trim() : 'COD remittance'} subtitle={rem ? `${fmtDay(rem.remittanceDate)} · ${rem.lines.length} parcels` : undefined} icon={<Truck size={18} />}
        actions={<Link to="/admin/accounting/cod" className="inline-flex items-center gap-1 text-[13px] text-brand-royal no-underline"><ArrowLeft size={14} /> All remittances</Link>} />
      <div className="px-4 sm:px-7 py-5 flex flex-col gap-4">
        {error && <ErrorBox message={error} onRetry={load} />}
        {!rem && !error && <SkeletonBox className="h-48 w-full" />}
        {rem && header && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <RemittanceStatusPill status={rem.status} />
              {rem.rejectReason && rem.status === 'draft' && <span className="text-[12.5px] text-warning-text">Sent back: {rem.rejectReason}</span>}
              {rem.journalIds[0] && <Link to={`/admin/accounting/journals?open=${rem.journalIds[0]}`} className="text-[12.5px] text-brand-royal">Open the journal entry</Link>}
              <span className="flex-1" />
              {editable && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void act(() => apiCodAction(id, 'void'), 'Discarded.')}>Discard</Button>}
              {editable && <Button size="sm" loading={busy} disabled={!rem.lines.length || !!counts.duplicate} onClick={() => void act(() => apiCodAction(id, 'submit'), 'Submitted for approval.')}>Submit for approval</Button>}
              {rem.status === 'submitted' && canApprove && <Button size="sm" variant="ghost" disabled={busy} onClick={reject}>Send back</Button>}
              {rem.status === 'submitted' && canApprove && (isOwner || !mine) && <Button size="sm" loading={busy} onClick={() => void act(() => apiCodAction(id, 'approve'), 'Approved and posted to the books.')}>Approve &amp; post</Button>}
              {rem.status === 'submitted' && canApprove && !isOwner && mine && <span className="text-[12px] text-slate">Someone else must approve what you prepared.</span>}
            </div>

            {rem.totals && (
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <Tile label="Collected" value={fmtAmount(rem.totals.gross)} sub="PKR, excluding duplicates" />
                <Tile label="Courier charges" value={fmtAmount(rem.totals.charges)} />
                <Tile label="Statement net" value={fmtAmount(rem.totals.expectedNet)} sub={rem.otherDeductions ? `after ${fmtAmount(rem.otherDeductions)} other deductions` : undefined} />
                <Tile label="Received in bank" value={fmtAmount(rem.netReceived)} sub={accountLabel(accounts, rem.bankAccount)} />
                <Tile label="Difference" value={fmtAmount(rem.totals.difference)} tone={Math.abs(rem.totals.difference) >= 1 ? 'bad' : 'good'} sub={Math.abs(rem.totals.difference) >= 1 ? 'Goes to Suspense' : 'Adds up'} />
              </div>
            )}
            {!!counts.duplicate && <div role="alert" className="rounded-lg border border-error-border bg-error-bg px-4 py-3 text-[13px] text-error">{counts.duplicate} parcel{counts.duplicate === 1 ? ' is' : 's are'} already remitted or listed twice. Remove them before submitting.</div>}

            {editable && (
              <Card title="Statement details">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4">
                  <DateField label="Date received" value={header.remittanceDate} onChange={v => setHeader({ ...header, remittanceDate: v })} />
                  <Input label="Statement / invoice no." value={header.statementRef} maxLength={80} onChange={e => setHeader({ ...header, statementRef: e.target.value })} />
                  <AccountSelect label="Paid into" value={header.bankAccount} onChange={v => setHeader({ ...header, bankAccount: v })} filter={a => a.type === 'asset' && (a.subtype === 'bank' || a.subtype === 'cash')} />
                  <Input label="Net received (PKR)" type="number" inputMode="decimal" value={header.netReceived} onChange={e => setHeader({ ...header, netReceived: e.target.value })} />
                  <Input label="Other deductions (PKR)" type="number" inputMode="decimal" value={header.otherDeductions} onChange={e => setHeader({ ...header, otherDeductions: e.target.value })} />
                  <AccountSelect label="Book other deductions to" value={header.otherDeductionsAccount} onChange={v => setHeader({ ...header, otherDeductionsAccount: v })} filter={a => a.type === 'expense' || a.subtype === 'tax_payable' || a.subtype === 'receivable'} />
                </div>
                <div className="px-4 pb-4"><Button size="sm" variant="outline" loading={busy} onClick={saveHeader}>Save details</Button></div>
              </Card>
            )}

            <Card title="Parcels" actions={
              <Select aria-label="Show" value={filter} onChange={e => setFilter(e.target.value as '' | CodLineStatus)}>
                <option value="">All ({rem.lines.length})</option>
                {(Object.keys(COD_LINE_LABEL) as CodLineStatus[]).filter(s => counts[s]).map(s => <option key={s} value={s}>{COD_LINE_LABEL[s]} ({counts[s]})</option>)}
              </Select>
            }>
              <div className="overflow-x-auto max-h-[560px]">
                <table className="w-full text-[13px] min-w-[760px]">
                  <thead className="sticky top-0 bg-white"><tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-bone">
                    <th className="px-4 py-2.5 font-semibold">Tracking</th><th className="px-4 py-2.5 font-semibold">Order</th><th className="px-4 py-2.5 font-semibold text-right">Booked COD</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Collected</th><th className="px-4 py-2.5 font-semibold text-right">Charges</th><th className="px-4 py-2.5 font-semibold">Check</th>{editable && <th className="px-2 py-2.5" />}
                  </tr></thead>
                  <tbody>
                    {shown.map(l => (
                      <tr key={l.trackingNumber + l.status + (l.duplicateOf ?? '')} className="border-b border-bone last:border-0 align-top">
                        <td className="px-4 py-2 font-mono text-[12px]">{l.trackingNumber}</td>
                        <td className="px-4 py-2">{l.orderNumber ? `#${l.orderNumber}` : '—'}{l.customerName && <span className="block text-[11.5px] text-slate">{l.customerName}</span>}</td>
                        <td className="px-4 py-2 text-right tabular-nums text-graphite">{fmtAmount(l.codExpected)}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{fmtAmount(l.codCollected)}</td>
                        <td className="px-4 py-2 text-right tabular-nums text-graphite">{l.charges ? fmtAmount(l.charges) : '—'}</td>
                        <td className="px-4 py-2"><LineStatusPill status={l.status} />{l.note && <span className="block text-[11.5px] text-slate mt-0.5">{l.note}</span>}</td>
                        {editable && <td className="px-2 py-2"><Button size="sm" variant="ghost" aria-label={`Remove ${l.trackingNumber}`} icon={<Trash2 size={13} />} disabled={busy} onClick={() => void act(() => apiCodUpdate(id, { removeTrackings: [l.trackingNumber] }), 'Removed.')} /></td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {editable && (
                <div className="flex flex-wrap items-end gap-2 px-4 py-3 border-t border-bone">
                  <div className="w-[180px]"><Input label="Tracking no." value={add.trackingNumber} onChange={e => setAdd({ ...add, trackingNumber: e.target.value })} /></div>
                  <div className="w-[140px]"><Input label="Collected" type="number" inputMode="decimal" value={add.codCollected} onChange={e => setAdd({ ...add, codCollected: e.target.value })} /></div>
                  <div className="w-[120px]"><Input label="Charges" type="number" inputMode="decimal" value={add.charges} onChange={e => setAdd({ ...add, charges: e.target.value })} /></div>
                  <Button size="sm" variant="outline" icon={<Plus size={13} />} disabled={busy || !add.trackingNumber.trim()} onClick={addLine}>Add / update parcel</Button>
                </div>
              )}
            </Card>
            <p className="m-0 text-[12px] text-slate">
              On approval: the bank is debited with the net received, courier charges go to Courier &amp; shipping expense, each matched parcel clears the buyer's COD receivable,
              and parcels that aren't ours (and any difference) go to Suspense for review. A parcel can only ever be remitted once.
            </p>
          </>
        )}
      </div>
    </>
  );
}

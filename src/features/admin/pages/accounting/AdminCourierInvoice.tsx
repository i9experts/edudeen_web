import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Package, Plus, Trash2 } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { AdminPageHeader } from '@/components/comman/ui/AdminPageHeader';
import { Button } from '@/components/comman/ui/Button';
import { Input, Select } from '@/components/comman/ui/Input';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { useToast } from '@/contexts/ToastContext';
import { fmtAmount, fmtDay, todayStr } from '@/api/services/accounting';
import {
  apiInvoiceAction, apiInvoiceGet, apiInvoiceRecordPayment, apiInvoiceUpdate, courierLabel, INVOICE_LINE_LABEL,
  type CourierInvoice, type InvoiceLineStatus,
} from '@/api/services/settlements';
import { AccountSelect, Card, DateField, ErrorBox, Tile } from './acctShared';
import { accountLabel, errMsg, useAccounts, useAcctRights } from './acctUtils';
import { InvoiceLineStatusPill, PaymentStatusPill, RemittanceStatusPill } from './codShared';

/** One courier invoice: parcels matched to our shipments, prepare -> approve, then record -> approve the payment. */
export function AdminCourierInvoice() {
  const { id = '' } = useParams();
  usePageTitle('Courier invoice');
  const toast = useToast();
  const accounts = useAccounts();
  const { canPrepare, canApprove, isOwner, myId } = useAcctRights();
  const [inv, setInv] = useState<CourierInvoice | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [filter, setFilter] = useState<'' | InvoiceLineStatus>('');
  const [header, setHeader] = useState<{ invoiceDate: string; dueDate: string; invoiceRef: string; invoiceTotal: string; otherCharges: string; otherChargesAccount: string } | null>(null);
  const [add, setAdd] = useState({ trackingNumber: '', charge: '' });
  const [pay, setPay] = useState({ date: todayStr(), amount: '', bankAccount: '1010', reference: '' });

  const load = useCallback(() => {
    apiInvoiceGet(id).then(r => {
      setInv(r.data); setError('');
      setHeader({
        invoiceDate: fmtDay(r.data.invoiceDate), dueDate: r.data.dueDate ? fmtDay(r.data.dueDate) : '', invoiceRef: r.data.invoiceRef ?? '',
        invoiceTotal: String(r.data.invoiceTotal || ''), otherCharges: String(r.data.otherCharges || ''), otherChargesAccount: r.data.otherChargesAccount || '5010',
      });
    }).catch(e => setError(errMsg(e, 'Could not load the invoice.')));
  }, [id]);
  useEffect(load, [load]);

  const counts = useMemo(() => {
    const c: Partial<Record<InvoiceLineStatus, number>> = {};
    for (const l of inv?.lines ?? []) c[l.status] = (c[l.status] ?? 0) + 1;
    return c;
  }, [inv]);
  const shown = (inv?.lines ?? []).filter(l => !filter || l.status === filter);
  const editable = inv?.status === 'draft' && canPrepare;
  const mine = !!inv && (inv.preparedBy === myId || inv.submittedBy === myId);
  const payMine = !!inv?.pendingPayment && inv.pendingPayment.preparedBy === myId;

  const act = async (fn: () => Promise<{ data: CourierInvoice }>, ok: string) => {
    setBusy(true);
    try { const r = await fn(); setInv(r.data); toast.success(ok); load(); } catch (e) { toast.error(errMsg(e, 'That did not work.')); } finally { setBusy(false); }
  };
  const saveHeader = () => header && void act(() => apiInvoiceUpdate(id, {
    invoiceDate: header.invoiceDate, dueDate: header.dueDate || undefined, invoiceRef: header.invoiceRef, invoiceTotal: Number(header.invoiceTotal) || 0,
    otherCharges: Number(header.otherCharges) || 0, otherChargesAccount: header.otherChargesAccount,
  }), 'Saved.');
  const addLine = () => {
    if (!add.trackingNumber.trim()) return;
    void act(() => apiInvoiceUpdate(id, { upsertLines: [{ trackingNumber: add.trackingNumber.trim(), charge: Number(add.charge) || 0 }] }), 'Parcel saved.');
    setAdd({ trackingNumber: '', charge: '' });
  };
  const reject = () => { const reason = window.prompt('Why is it going back to the preparer?') ?? ''; void act(() => apiInvoiceAction(id, 'reject', reason), 'Sent back to draft.'); };
  const recordPayment = () => void act(() => apiInvoiceRecordPayment(id, {
    date: pay.date, bankAccount: pay.bankAccount, reference: pay.reference.trim() || undefined, ...(pay.amount ? { amount: Number(pay.amount) } : {}),
  }), 'Payment recorded. Someone else approves it to post it.');

  return (
    <>
      <AdminPageHeader title={inv ? `${courierLabel(inv.courier)} invoice ${inv.invoiceRef ?? ''}`.trim() : 'Courier invoice'} subtitle={inv ? `${fmtDay(inv.invoiceDate)} · ${inv.lines.length} parcels` : undefined} icon={<Package size={18} />}
        actions={<Link to="/admin/accounting/courier-invoices" className="inline-flex items-center gap-1 text-[13px] text-brand-royal no-underline"><ArrowLeft size={14} /> All invoices</Link>} />
      <div className="px-4 sm:px-7 py-5 flex flex-col gap-4">
        {error && <ErrorBox message={error} onRetry={load} />}
        {!inv && !error && <SkeletonBox className="h-48 w-full" />}
        {inv && header && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <RemittanceStatusPill status={inv.status} />
              {inv.status === 'approved' && <PaymentStatusPill status={inv.paymentStatus} />}
              {inv.rejectReason && inv.status === 'draft' && <span className="text-[12.5px] text-warning-text">Sent back: {inv.rejectReason}</span>}
              {inv.journalIds[0] && <Link to={`/admin/accounting/journals?open=${inv.journalIds[0]}`} className="text-[12.5px] text-brand-royal">Open the journal entry</Link>}
              <span className="flex-1" />
              {editable && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void act(() => apiInvoiceAction(id, 'void'), 'Discarded.')}>Discard</Button>}
              {editable && <Button size="sm" loading={busy} disabled={!inv.lines.length || !!counts.duplicate} onClick={() => void act(() => apiInvoiceAction(id, 'submit'), 'Submitted for approval.')}>Submit for approval</Button>}
              {inv.status === 'submitted' && canApprove && <Button size="sm" variant="ghost" disabled={busy} onClick={reject}>Send back</Button>}
              {inv.status === 'submitted' && canApprove && (isOwner || !mine) && <Button size="sm" loading={busy} onClick={() => void act(() => apiInvoiceAction(id, 'approve'), 'Approved and posted to the books.')}>Approve &amp; post</Button>}
              {inv.status === 'submitted' && canApprove && !isOwner && mine && <span className="text-[12px] text-slate">Someone else must approve what you prepared.</span>}
            </div>

            {inv.totals && (
              <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
                <Tile label="Parcel charges" value={fmtAmount(inv.totals.parcels)} sub="PKR, excluding duplicates" />
                <Tile label="Other charges" value={fmtAmount(inv.totals.otherCharges)} />
                <Tile label="Invoice total" value={fmtAmount(inv.invoiceTotal)} sub={inv.dueDate ? `due ${fmtDay(inv.dueDate)}` : undefined} />
                <Tile label="Difference" value={fmtAmount(inv.totals.difference)} tone={Math.abs(inv.totals.difference) >= 1 ? 'bad' : 'good'} sub={Math.abs(inv.totals.difference) >= 1 ? 'Goes to Suspense' : 'Adds up'} />
                <Tile label="Left to pay" value={inv.status === 'approved' ? fmtAmount(inv.remaining) : '—'} sub={inv.paid ? `${fmtAmount(inv.paid)} paid` : undefined} />
              </div>
            )}
            {!!counts.duplicate && <div role="alert" className="rounded-lg border border-error-border bg-error-bg px-4 py-3 text-[13px] text-error">{counts.duplicate} parcel{counts.duplicate === 1 ? ' is' : 's are'} already charged on another invoice or listed twice. Remove them before submitting.</div>}

            {inv.status === 'approved' && (
              <Card title="Payment">
                <div className="p-4 flex flex-col gap-3">
                  {inv.payments.map((p, i) => (
                    <p key={i} className="m-0 text-[13px] text-carbon">Paid <strong>{fmtAmount(p.amount)}</strong> on {fmtDay(p.date)} from {accountLabel(accounts, p.bankAccount)}{p.reference ? ` · ${p.reference}` : ''}</p>
                  ))}
                  {inv.pendingPayment && (
                    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-warning-border bg-warning-bg px-3 py-2.5 text-[13px] text-warning-text">
                      <span><strong>{fmtAmount(inv.pendingPayment.amount)}</strong> recorded for {fmtDay(inv.pendingPayment.date)} from {accountLabel(accounts, inv.pendingPayment.bankAccount)}{inv.pendingPayment.reference ? ` · ${inv.pendingPayment.reference}` : ''}, waiting approval.</span>
                      <span className="flex-1" />
                      {canApprove && <Button size="sm" variant="ghost" disabled={busy} onClick={() => void act(() => apiInvoiceAction(id, 'payment/reject'), 'Payment sent back.')}>Send back</Button>}
                      {canApprove && (isOwner || !payMine) && <Button size="sm" loading={busy} onClick={() => void act(() => apiInvoiceAction(id, 'payment/approve'), 'Payment approved and posted.')}>Approve payment</Button>}
                      {canApprove && !isOwner && payMine && <span className="text-[12px]">Someone else must approve the payment you recorded.</span>}
                    </div>
                  )}
                  {inv.paymentStatus === 'unpaid' && inv.remaining > 0 && canPrepare && (
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                      <DateField label="Paid on" value={pay.date} onChange={v => setPay({ ...pay, date: v })} />
                      <Input label="Amount (PKR)" type="number" inputMode="decimal" value={pay.amount} placeholder={String(inv.remaining)} onChange={e => setPay({ ...pay, amount: e.target.value })} />
                      <AccountSelect label="Paid from" value={pay.bankAccount} onChange={v => setPay({ ...pay, bankAccount: v })} filter={a => a.type === 'asset' && (a.subtype === 'bank' || a.subtype === 'cash')} />
                      <Input label="Cheque / transfer ref. (optional)" value={pay.reference} maxLength={80} onChange={e => setPay({ ...pay, reference: e.target.value })} />
                      <div className="sm:col-span-4"><Button size="sm" variant="outline" loading={busy} onClick={recordPayment}>Record payment</Button></div>
                    </div>
                  )}
                  {inv.paymentStatus === 'paid' && <p className="m-0 text-[12.5px] text-success-text">This invoice is fully paid.</p>}
                </div>
              </Card>
            )}

            {editable && (
              <Card title="Invoice details">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4">
                  <DateField label="Invoice date" value={header.invoiceDate} onChange={v => setHeader({ ...header, invoiceDate: v })} />
                  <DateField label="Due date" value={header.dueDate} onChange={v => setHeader({ ...header, dueDate: v })} />
                  <Input label="Invoice no." value={header.invoiceRef} maxLength={80} onChange={e => setHeader({ ...header, invoiceRef: e.target.value })} />
                  <Input label="Invoice total (PKR)" type="number" inputMode="decimal" value={header.invoiceTotal} onChange={e => setHeader({ ...header, invoiceTotal: e.target.value })} />
                  <Input label="Other charges (PKR)" type="number" inputMode="decimal" value={header.otherCharges} onChange={e => setHeader({ ...header, otherCharges: e.target.value })} />
                  <AccountSelect label="Book other charges to" value={header.otherChargesAccount} onChange={v => setHeader({ ...header, otherChargesAccount: v })} filter={a => a.type === 'expense' || a.subtype === 'tax_payable'} />
                </div>
                <div className="px-4 pb-4"><Button size="sm" variant="outline" loading={busy} onClick={saveHeader}>Save details</Button></div>
              </Card>
            )}

            <Card title="Parcels" actions={
              <Select aria-label="Show" value={filter} onChange={e => setFilter(e.target.value as '' | InvoiceLineStatus)}>
                <option value="">All ({inv.lines.length})</option>
                {(Object.keys(INVOICE_LINE_LABEL) as InvoiceLineStatus[]).filter(s => counts[s]).map(s => <option key={s} value={s}>{INVOICE_LINE_LABEL[s]} ({counts[s]})</option>)}
              </Select>
            }>
              <div className="overflow-x-auto max-h-[560px]">
                <table className="w-full text-[13px] min-w-[640px]">
                  <thead className="sticky top-0 bg-white"><tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-bone">
                    <th className="px-4 py-2.5 font-semibold">Tracking</th><th className="px-4 py-2.5 font-semibold">Order</th><th className="px-4 py-2.5 font-semibold">Shipping kept by</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Charge</th><th className="px-4 py-2.5 font-semibold">Check</th>{editable && <th className="px-2 py-2.5" />}
                  </tr></thead>
                  <tbody>
                    {shown.map(l => (
                      <tr key={l.trackingNumber + l.status + (l.duplicateOf ?? '')} className="border-b border-bone last:border-0 align-top">
                        <td className="px-4 py-2 font-mono text-[12px]">{l.trackingNumber}</td>
                        <td className="px-4 py-2">{l.orderNumber ? `#${l.orderNumber}` : '—'}</td>
                        <td className="px-4 py-2 text-graphite">{l.status === 'unknown' ? '—' : l.platformShipping ? 'Edudeen' : 'Seller'}</td>
                        <td className="px-4 py-2 text-right tabular-nums">{fmtAmount(l.charge)}</td>
                        <td className="px-4 py-2"><InvoiceLineStatusPill status={l.status} />{l.note && <span className="block text-[11.5px] text-slate mt-0.5">{l.note}</span>}</td>
                        {editable && <td className="px-2 py-2"><Button size="sm" variant="ghost" aria-label={`Remove ${l.trackingNumber}`} icon={<Trash2 size={13} />} disabled={busy} onClick={() => void act(() => apiInvoiceUpdate(id, { removeTrackings: [l.trackingNumber] }), 'Removed.')} /></td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {editable && (
                <div className="flex flex-wrap items-end gap-2 px-4 py-3 border-t border-bone">
                  <div className="w-[180px]"><Input label="Tracking no." value={add.trackingNumber} onChange={e => setAdd({ ...add, trackingNumber: e.target.value })} /></div>
                  <div className="w-[140px]"><Input label="Charge (PKR)" type="number" inputMode="decimal" value={add.charge} onChange={e => setAdd({ ...add, charge: e.target.value })} /></div>
                  <Button size="sm" variant="outline" icon={<Plus size={13} />} disabled={busy || !add.trackingNumber.trim()} onClick={addLine}>Add / update parcel</Button>
                </div>
              )}
            </Card>
            <p className="m-0 text-[12px] text-slate">
              On approval each matched parcel&apos;s charge goes to Courier &amp; shipping expense and the invoice total to Courier payables; parcels that aren&apos;t ours
              (and any difference) go to Suspense for review. A parcel can only ever be charged on one invoice. Paying it clears Courier payables from the bank.
            </p>
          </>
        )}
      </div>
    </>
  );
}

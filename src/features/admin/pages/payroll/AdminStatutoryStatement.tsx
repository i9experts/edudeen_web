import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { clsx } from 'clsx';
import { ArrowLeft, Check, Download, FileText, Landmark, Paperclip, Trash2, Upload, X } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { AdminPageHeader } from '@/components/comman/ui/AdminPageHeader';
import { Button } from '@/components/comman/ui/Button';
import { Input } from '@/components/comman/ui/Input';
import { Modal } from '@/components/comman/ui/Modal';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { useToast } from '@/contexts/ToastContext';
import { fmtAmount, fmtDay, todayStr } from '@/api/services/accounting';
import {
  apiApproveStatutoryPayment, apiRecordStatutoryPayment, apiRejectStatutoryPayment, apiRemoveStatutoryPayment, apiStatement, apiStatutoryExport,
  apiStatutoryReceiptUrl, apiUploadStatutoryReceipt, apiVoidStatement, authorityShort,
  type FilingKind, type Statement, type StatutoryPaymentRecord,
} from '@/api/services/statutory';
import { AccountSelect, Card, DateField, ErrorBox, Tile } from '../accounting/acctShared';
import { errMsg } from '../accounting/acctUtils';
import { Pill } from './payrollShared';
import { DuePill, StatementStatusPill } from './statutoryShared';
import { daysUntil, monthLabel, useStatutoryRights } from './statutoryUtils';

const FILING_FOR: Partial<Record<string, FilingKind>> = { fbr_salary: 'salary-tax', fbr_withholding: 'contractor-withholding', eobi: 'eobi' };

/** One authority's liability for one month: per-person lines, payments (PSID / CPR, receipt) and approval. */
export function AdminStatutoryStatement() {
  const { id = '' } = useParams();
  const toast = useToast();
  const { canPrepare, canApprove, isOwner, myId } = useStatutoryRights();
  const [s, setS] = useState<Statement | null>(null);
  const [error, setError] = useState('');
  const [paying, setPaying] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  usePageTitle(s ? `${authorityShort(s.authority)} ${s.month}` : 'Tax & EOBI payment');
  const load = useCallback(() => { apiStatement(id).then(r => { setS(r.data); setError(''); }).catch(e => setError(errMsg(e, 'Could not load the statement.'))); }, [id]);
  useEffect(load, [load]);

  const act = async (key: string, fn: () => Promise<{ data: Statement }>, done: string) => {
    setBusy(key);
    try { const r = await fn(); setS(r.data); toast.success(done); } catch (e) { toast.error(errMsg(e, 'That did not work.')); } finally { setBusy(null); }
  };
  const openReceipt = async (p: StatutoryPaymentRecord) => {
    try { const r = await apiStatutoryReceiptUrl(id, p._id); window.open(r.data.url, '_blank', 'noopener,noreferrer'); } catch (e) { toast.error(errMsg(e, 'Could not open the receipt.')); }
  };
  const exportFile = async (format: 'xlsx' | 'csv') => {
    if (!s) return;
    const kind = FILING_FOR[s.authority];
    if (!kind) return;
    setBusy(`export-${format}`);
    try { await apiStatutoryExport(kind, s.month, format, false); } catch (e) { toast.error(errMsg(e, 'Could not download.')); } finally { setBusy(null); }
  };

  const back = <Link to="/admin/statutory-payments" className="inline-flex items-center gap-1 text-[12.5px] text-brand-royal no-underline hover:underline"><ArrowLeft size={13} /> Tax & EOBI payments</Link>;
  if (error) return <div className="px-4 sm:px-7 py-6 flex flex-col gap-3">{back}<ErrorBox message={error} onRetry={load} /></div>;
  if (!s) return <div className="px-4 sm:px-7 py-6"><SkeletonBox className="h-48 w-full" /></div>;

  const t = s.totals;
  const lines = s.lines ?? [];
  const showShares = lines.some(l => l.employerShare > 0);
  const showTaxable = lines.some(l => l.taxableIncome != null);
  const showEobi = s.authority === 'eobi';
  const settled = s.status === 'paid' || s.status === 'void';

  return (
    <>
      <AdminPageHeader title={`${s.authorityLabel} · ${monthLabel(s.month)}`} icon={<Landmark size={18} />}
        subtitle={s.origin === 'payroll_run' ? 'Created from approved payroll' : s.title ?? 'Added by hand'}
        actions={<>
          {FILING_FOR[s.authority] && <Button size="sm" variant="outline" icon={<Download size={13} />} loading={busy === 'export-xlsx'} onClick={() => void exportFile('xlsx')}>Working file</Button>}
          {canPrepare && !settled && t.unclaimed > 0 && <Button size="sm" icon={<Check size={14} />} onClick={() => setPaying(true)}>Record payment</Button>}
        </>} />
      <div className="px-4 sm:px-7 py-4 flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">{back}<StatementStatusPill status={s.status} /><DuePill state={s.dueState} days={daysUntil(s.dueDate)} /></div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <Tile label="Owed" value={fmtAmount(t.amount)} sub={`Account ${s.liabilityAccount}`} />
          <Tile label="Paid" value={fmtAmount(t.paid)} sub={t.penalties > 0 ? `+ ${fmtAmount(t.penalties)} penalties` : undefined} tone={t.paid > 0 ? 'good' : undefined} />
          <Tile label="Left to pay" value={fmtAmount(t.remaining)} sub={t.pending > 0 ? `${fmtAmount(t.pending)} waiting approval` : undefined} tone={s.dueState === 'overdue' ? 'bad' : undefined} />
          <Tile label="Due" value={fmtDay(s.dueDate)} sub={s.origin === 'payroll_run' ? 'From approved payroll' : 'Added by hand'} />
        </div>

        {s.ledgerAccrued != null && (
          <div className={clsx('rounded-lg border px-4 py-2.5 text-[12.5px]', s.ledgerDifference != null && Math.abs(s.ledgerDifference) >= 0.01 ? 'border-warning-border bg-warning-bg text-warning-text' : 'border-success-border bg-success-bg text-success-text')}>
            {s.ledgerDifference != null && Math.abs(s.ledgerDifference) >= 0.01
              ? <>The payroll journal accrued {fmtAmount(s.ledgerAccrued)} on account {s.liabilityAccount}, {fmtAmount(Math.abs(s.ledgerDifference))} {s.ledgerDifference > 0 ? 'less' : 'more'} than this statement. Check the payroll run before paying.</>
              : <>Matches the payroll journal: {fmtAmount(s.ledgerAccrued)} accrued on account {s.liabilityAccount}.</>}
            {s.accrualJournalId && <> <Link to={`/admin/accounting/journals?open=${s.accrualJournalId}`} className="underline">Open journal</Link></>}
          </div>
        )}

        <Card title="Payments" actions={canPrepare && !settled && t.unclaimed > 0 && <Button size="sm" variant="outline" onClick={() => setPaying(true)}>Record payment</Button>}>
          {s.payments.length === 0
            ? <p className="m-0 px-4 py-5 text-[13px] text-slate">No payment recorded yet. Pay through your bank with the {s.authority === 'eobi' ? 'EOBI challan' : 'PSID from IRIS'}, then record the CPR here.</p>
            : (
              <ul className="m-0 p-0 list-none divide-y divide-bone">
                {s.payments.map(p => {
                  const mine = p.preparedBy === myId;
                  const canDecide = canApprove && p.status === 'submitted' && (isOwner || !mine);
                  return (
                    <li key={p._id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center gap-3">
                      <div className="flex-1 min-w-0">
                        <p className="m-0 flex flex-wrap items-center gap-2 text-[13.5px] text-carbon">
                          <strong className="tabular-nums">{fmtAmount(p.amount)}</strong>
                          {p.penalty > 0 && <span className="text-[12px] text-error">+ {fmtAmount(p.penalty)} penalty</span>}
                          <Pill tone={p.status === 'approved' ? 'good' : p.status === 'rejected' ? 'bad' : 'warn'}>{p.status === 'approved' ? 'Posted' : p.status === 'rejected' ? 'Rejected' : 'Waiting approval'}</Pill>
                        </p>
                        <p className="m-0 mt-0.5 text-[12.5px] text-graphite">
                          {fmtDay(p.paymentDate)} · CPR {p.cprNumber}{p.psid ? ` · PSID ${p.psid}` : ''} · from {p.bankAccount}
                          {p.preparedByName ? ` · recorded by ${p.preparedByName}` : ''}{p.approvedByName ? ` · approved by ${p.approvedByName}` : ''}
                        </p>
                        {p.rejectReason && <p className="m-0 mt-0.5 text-[12px] text-error">Sent back: {p.rejectReason}</p>}
                        {p.note && <p className="m-0 mt-0.5 text-[12px] text-slate">{p.note}</p>}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {p.receipt
                          ? <Button size="sm" variant="ghost" icon={<Paperclip size={13} />} onClick={() => void openReceipt(p)}>Receipt</Button>
                          : p.status === 'approved' && <span className="text-[12px] text-warning-text">No receipt</span>}
                        {canPrepare && p.status === 'submitted' && (
                          <label className="relative inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border border-bone text-[12.5px] text-graphite cursor-pointer hover:bg-fog">
                            <Upload size={13} /> {p.receipt ? 'Replace' : 'Attach CPR'}
                            <input type="file" accept="image/*,application/pdf" className="absolute inset-0 opacity-0 cursor-pointer"
                              onChange={e => { const f = e.target.files?.[0]; if (f) void act(`rc-${p._id}`, () => apiUploadStatutoryReceipt(id, p._id, f), 'Receipt attached.'); }} />
                          </label>
                        )}
                        {canPrepare && p.status === 'submitted' && mine && (
                          <Button size="sm" variant="ghost" aria-label="Remove payment" icon={<Trash2 size={13} />} loading={busy === `rm-${p._id}`}
                            onClick={() => { if (window.confirm('Remove this payment?')) void act(`rm-${p._id}`, () => apiRemoveStatutoryPayment(id, p._id), 'Payment removed.'); }} />
                        )}
                        {canDecide && <>
                          <Button size="sm" variant="outline" icon={<X size={13} />} loading={busy === `rj-${p._id}`}
                            onClick={() => { const r = window.prompt('Why is it being sent back?') ?? null; if (r !== null) void act(`rj-${p._id}`, () => apiRejectStatutoryPayment(id, p._id, r), 'Sent back.'); }}>Reject</Button>
                          <Button size="sm" icon={<Check size={13} />} loading={busy === `ap-${p._id}`}
                            onClick={() => { if (window.confirm(`Approve and post ${fmtAmount(p.amount + p.penalty)} from ${p.bankAccount}?`)) void act(`ap-${p._id}`, () => apiApproveStatutoryPayment(id, p._id), 'Approved and posted to the books.'); }}>Approve</Button>
                        </>}
                        {canApprove && p.status === 'submitted' && mine && !isOwner && <span className="text-[12px] text-slate">Someone else must approve</span>}
                        {p.journalId && <Link to={`/admin/accounting/journals?open=${p.journalId}`} className="text-[12px] text-brand-royal">Journal</Link>}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
        </Card>

        <Card title={`People (${lines.length})`}>
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] min-w-[560px]">
              <thead><tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-bone">
                <th className="px-4 py-2.5 font-semibold">Name</th><th className="px-4 py-2.5 font-semibold">CNIC</th>
                {showEobi ? <th className="px-4 py-2.5 font-semibold">EOBI no.</th> : <th className="px-4 py-2.5 font-semibold">NTN</th>}
                {showTaxable && <th className="px-4 py-2.5 font-semibold text-right">{s.authority === 'fbr_salary' ? 'Taxable income' : 'Amount paid on'}</th>}
                {showEobi && <th className="px-4 py-2.5 font-semibold text-right">Wage base</th>}
                {showShares && <><th className="px-4 py-2.5 font-semibold text-right">Employee</th><th className="px-4 py-2.5 font-semibold text-right">Employer</th></>}
                <th className="px-4 py-2.5 font-semibold text-right">Amount</th>
              </tr></thead>
              <tbody>
                {lines.map((l, i) => (
                  <tr key={i} className="border-b border-bone last:border-0">
                    <td className="px-4 py-2.5">{l.name}{l.description && <span className="block text-[11.5px] text-slate">{l.description}</span>}</td>
                    <td className="px-4 py-2.5 text-graphite">{l.cnicLast4 ? `•••••${l.cnicLast4}` : <span className="text-warning-text">missing</span>}</td>
                    {showEobi ? <td className="px-4 py-2.5 text-graphite">{l.eobiNumber ?? <span className="text-warning-text">missing</span>}</td> : <td className="px-4 py-2.5 text-graphite">{l.ntnLast4 ? `•••••${l.ntnLast4}` : '—'}</td>}
                    {showTaxable && <td className="px-4 py-2.5 text-right tabular-nums">{fmtAmount(l.taxableIncome)}</td>}
                    {showEobi && <td className="px-4 py-2.5 text-right tabular-nums">{fmtAmount(l.wageBase)}</td>}
                    {showShares && <><td className="px-4 py-2.5 text-right tabular-nums">{fmtAmount(l.employeeShare)}</td><td className="px-4 py-2.5 text-right tabular-nums">{fmtAmount(l.employerShare)}</td></>}
                    <td className="px-4 py-2.5 text-right tabular-nums font-semibold">{fmtAmount(l.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {lines.some(l => !l.cnicLast4 || (showEobi && !l.eobiNumber)) && (
            <p className="m-0 px-4 py-2.5 border-t border-bone text-[12px] text-warning-text">Some identity numbers are missing. Add them on the person's pay profile so the filing files are complete.</p>
          )}
        </Card>

        {s.history && s.history.length > 0 && (
          <Card title="History">
            <ul className="m-0 px-4 py-3 list-none flex flex-col gap-1.5 text-[12.5px] text-graphite">
              {[...s.history].reverse().map((h, i) => (
                <li key={i} className="flex gap-2"><FileText size={13} className="shrink-0 mt-0.5 text-slate" /><span>{new Date(h.at).toLocaleString('en-GB')} · {h.action.replace(/_/g, ' ')}{h.note ? ` — ${h.note}` : ''}</span></li>
              ))}
            </ul>
          </Card>
        )}

        {!settled && t.paid === 0 && t.pending === 0 && (canApprove || (canPrepare && s.origin === 'manual')) && (
          <div>
            <Button size="sm" variant="ghost" loading={busy === 'void'}
              onClick={() => { const r = window.prompt('Why is this statement void? (e.g. entered twice)'); if (r !== null) void act('void', () => apiVoidStatement(id, r), 'Statement voided.'); }}>Void this statement</Button>
          </div>
        )}
      </div>
      {paying && <RecordPayment statement={s} onClose={() => setPaying(false)} onSaved={st => { setS(st); setPaying(false); }} />}
    </>
  );
}

function RecordPayment({ statement, onClose, onSaved }: { statement: Statement; onClose: () => void; onSaved: (s: Statement) => void }) {
  const toast = useToast();
  const [amount, setAmount] = useState(String(statement.totals.unclaimed));
  const [date, setDate] = useState(todayStr());
  const [psid, setPsid] = useState('');
  const [cpr, setCpr] = useState('');
  const [bank, setBank] = useState('1010');
  const [penalty, setPenalty] = useState('');
  const [note, setNote] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const isEobi = statement.authority === 'eobi' || statement.authority === 'pf';
  const save = async () => {
    if (!(Number(amount) > 0)) { setError('Enter the amount paid.'); return; }
    if (!cpr.trim()) { setError(isEobi ? 'Enter the challan number.' : 'Enter the CPR number from the bank receipt.'); return; }
    if (!bank) { setError('Choose the bank account.'); return; }
    setBusy(true); setError('');
    try {
      let r = await apiRecordStatutoryPayment(statement._id, { amount: Number(amount), paymentDate: date, psid: psid.trim() || undefined, cprNumber: cpr.trim(), bankAccount: bank, penalty: Number(penalty) || 0, note: note.trim() || undefined });
      if (file) {
        const added = r.data.payments[r.data.payments.length - 1];
        try { r = await apiUploadStatutoryReceipt(statement._id, added._id, file); } catch (e) { toast.error(errMsg(e, 'Payment saved, but the receipt did not upload. Attach it again.')); }
      }
      toast.success('Payment recorded. An approver posts it to the books.');
      onSaved(r.data);
    } catch (e) { setError(errMsg(e, 'Could not record the payment.')); } finally { setBusy(false); }
  };
  return (
    <Modal title="Record payment" onClose={onClose} width={560} mobileSheet
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={() => void save()}>Submit for approval</Button></>}>
      <div className="flex flex-col gap-3">
        <p className="m-0 text-[12.5px] text-slate">{statement.authorityLabel} · {monthLabel(statement.month)} · {fmtAmount(statement.totals.unclaimed)} left to record</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Input label="Amount paid (PKR)" type="number" inputMode="decimal" value={amount} onChange={e => setAmount(e.target.value)} />
          <DateField label="Payment date" value={date} onChange={setDate} />
          {!isEobi && <Input label="PSID (optional)" value={psid} maxLength={40} onChange={e => setPsid(e.target.value)} />}
          <Input label={isEobi ? 'Challan number' : 'CPR number'} value={cpr} maxLength={60} onChange={e => setCpr(e.target.value)} />
          <AccountSelect label="Paid from" value={bank} onChange={setBank} filter={a => a.type === 'asset' && (a.subtype === 'bank' || a.subtype === 'cash')} />
          <Input label="Late penalty / default surcharge (optional)" type="number" inputMode="decimal" value={penalty} onChange={e => setPenalty(e.target.value)} />
        </div>
        <Input label="Note (optional)" value={note} maxLength={300} onChange={e => setNote(e.target.value)} />
        <label className="flex flex-col gap-1.5 text-[12px] font-medium text-charcoal">
          {isEobi ? 'Paid challan' : 'CPR'} (photo or PDF, optional now)
          <span className="relative flex items-center gap-2 h-[38px] rounded-lg border border-dashed border-bone bg-cream/60 px-3 text-[13px] text-graphite">
            <Upload size={14} /> <span className="truncate">{file ? file.name : 'Choose file'}</span>
            <input type="file" accept="image/*,application/pdf" className="absolute inset-0 opacity-0 cursor-pointer" onChange={e => setFile(e.target.files?.[0] ?? null)} />
          </span>
        </label>
        {error && <p className="m-0 text-[12.5px] text-error">{error}</p>}
      </div>
    </Modal>
  );
}

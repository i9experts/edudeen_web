import { Fragment, useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Banknote, CheckCircle2, ChevronDown, ChevronRight, Download, FileDown, Plus, RefreshCw, Send, Trash2, Undo2, Wallet, XCircle } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { AdminPageHeader } from '@/components/comman/ui/AdminPageHeader';
import { Button } from '@/components/comman/ui/Button';
import { Input, Select } from '@/components/comman/ui/Input';
import { Modal } from '@/components/comman/ui/Modal';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { useToast } from '@/contexts/ToastContext';
import { fmtAmount, fmtDay, todayStr } from '@/api/services/accounting';
import {
  apiDownloadPayslip, apiDownloadPayslips, apiPayRun, apiPayrollRun, apiPayrollRunAction, apiUpdateRunLine, metricLabel,
  type ManualLine, type PayrollRun, type RunLine,
} from '@/api/services/payroll';
import { AccountSelect, DateField, ErrorBox, Tile } from '../accounting/acctShared';
import { errMsg } from '../accounting/acctUtils';
import { Pill, RunStatusPill } from './payrollShared';
import { personName, usePayRights } from './payrollUtils';

/** One month's payroll: review every payslip, adjust, submit, approve, record payments. */
export function AdminPayrollRun() {
  const { id = '' } = useParams();
  const toast = useToast();
  const { canPrepare, canApprove, canView, isOwner, myId } = usePayRights();
  const [run, setRun] = useState<PayrollRun | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [adjusting, setAdjusting] = useState<RunLine | null>(null);
  const [paying, setPaying] = useState(false);
  usePageTitle(run ? `Payroll ${run.month}` : 'Payroll');
  const load = useCallback(() => { apiPayrollRun(id).then(r => { setRun(r.data); setError(''); }).catch(e => setError(errMsg(e, 'Could not load this payroll.'))); }, [id]);
  useEffect(load, [load]);

  const act = async (action: 'recalculate' | 'submit' | 'approve' | 'reject' | 'cancel') => {
    let reason: string | undefined;
    if (action === 'reject') { reason = window.prompt('What should be fixed?') ?? undefined; if (reason === undefined) return; }
    if (action === 'cancel' && !window.confirm('Cancel this payroll? You can prepare the month again afterwards.')) return;
    if (action === 'approve' && !window.confirm(`Approve payroll ${run?.month}? It is locked and posted to the books.`)) return;
    setBusy(action);
    try {
      const r = await apiPayrollRunAction(id, action, { reason });
      setRun(r.data);
      toast.success({ recalculate: 'Recalculated.', submit: 'Sent for approval.', approve: 'Approved and posted to the books.', reject: 'Sent back to the preparer.', cancel: 'Cancelled.' }[action]);
    } catch (e) { toast.error(errMsg(e, 'That did not work.')); } finally { setBusy(null); }
  };
  const toggleExclude = async (l: RunLine) => {
    setBusy(`ex-${l.adminId}`);
    try { const r = await apiUpdateRunLine(id, l.adminId, { excluded: !l.excluded }); setRun(r.data); }
    catch (e) { toast.error(errMsg(e, 'Could not update.')); } finally { setBusy(null); }
  };
  const payslip = async (l: RunLine) => {
    setBusy(`ps-${l.adminId}`);
    try { await apiDownloadPayslip(id, l.adminId, `${run?.month}-${personName(l).replace(/\s+/g, '-').toLowerCase()}`); }
    catch (e) { toast.error(errMsg(e, 'Could not download the payslip.')); } finally { setBusy(null); }
  };
  const zip = async () => {
    setBusy('zip');
    try { await apiDownloadPayslips(id, run?.month ?? 'month'); } catch (e) { toast.error(errMsg(e, 'Could not download payslips.')); } finally { setBusy(null); }
  };

  if (error) return <div className="px-4 sm:px-7 py-5"><ErrorBox message={error} onRetry={load} /></div>;
  if (!run) return <div className="px-4 sm:px-7 py-5"><SkeletonBox className="h-64 w-full" /></div>;

  const draft = run.status === 'draft';
  const mineToApprove = !isOwner && (run.preparedBy === myId || run.submittedBy === myId);
  const unpaid = run.lines.filter(l => !l.excluded && !l.paid).length;
  const t = run.totals;

  return (
    <>
      <AdminPageHeader title={`Payroll ${run.month}`} subtitle={`Tax year ${run.taxYear} · prepared by ${run.preparedByName ?? '—'}${run.approvedByName ? ` · approved by ${run.approvedByName}` : ''}`} icon={<Wallet size={18} />}
        actions={<>
          <Link to="/admin/payroll" className="inline-flex items-center gap-1 text-[13px] text-slate no-underline hover:text-carbon"><ArrowLeft size={14} /> All months</Link>
          <RunStatusPill status={run.status} />
        </>} />
      <div className="px-4 sm:px-7 py-5 flex flex-col gap-4">
        {run.taxYearNeedsVerification && (
          <div role="alert" className="rounded-lg border border-warning-border bg-warning-bg px-4 py-3 text-[13px] text-warning-text">
            The {run.taxYear} tax slabs are not verified yet ({run.taxYearSource ?? 'copied from the previous year'}). Salary tax below uses them; the payroll cannot be approved until they are verified in <Link to="/admin/payroll/tax" className="font-semibold underline text-warning-text">Tax settings</Link>.
          </div>
        )}
        {draft && run.rejectionReason && <div className="rounded-lg border border-error-border bg-error-bg px-4 py-3 text-[13px] text-error">Sent back: {run.rejectionReason}</div>}

        <div className="flex flex-wrap gap-2">
          {draft && canPrepare && <>
            <Button size="sm" variant="outline" icon={<RefreshCw size={13} />} loading={busy === 'recalculate'} onClick={() => void act('recalculate')}>Recalculate</Button>
            <Button size="sm" icon={<Send size={13} />} loading={busy === 'submit'} onClick={() => void act('submit')}>Submit for approval</Button>
          </>}
          {run.status === 'submitted' && canApprove && <>
            <Button size="sm" icon={<CheckCircle2 size={13} />} loading={busy === 'approve'} disabled={mineToApprove} title={mineToApprove ? 'Someone other than the preparer must approve' : undefined} onClick={() => void act('approve')}>Approve</Button>
            <Button size="sm" variant="outline" icon={<Undo2 size={13} />} loading={busy === 'reject'} onClick={() => void act('reject')}>Send back</Button>
          </>}
          {(run.status === 'approved' || run.status === 'paid') && canApprove && unpaid > 0 && (
            <Button size="sm" icon={<Banknote size={13} />} onClick={() => setPaying(true)}>Record payments ({unpaid})</Button>
          )}
          {canView && run.lines.length > 0 && <Button size="sm" variant="outline" icon={<FileDown size={13} />} loading={busy === 'zip'} onClick={() => void zip()}>All payslips (.zip)</Button>}
          {(draft || run.status === 'submitted') && canPrepare && <Button size="sm" variant="ghost" icon={<XCircle size={13} />} loading={busy === 'cancel'} onClick={() => void act('cancel')}>Cancel payroll</Button>}
        </div>

        {t && (
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <Tile label="People" value={t.people} />
            <Tile label="Gross pay (PKR)" value={fmtAmount(t.gross)} />
            <Tile label="Income tax" value={fmtAmount(t.incomeTax)} />
            <Tile label="Net pay" value={fmtAmount(t.net)} />
            <Tile label="Employer cost" value={fmtAmount(t.employerCost)} sub="EOBI + PF on top of gross" />
          </div>
        )}

        <div className="rounded-xl border border-bone bg-white overflow-x-auto">
          <table className="w-full text-[13px] min-w-[760px]">
            <thead><tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-bone">
              <th className="px-3 py-2.5 w-8" /><th className="px-3 py-2.5 font-semibold">Team member</th><th className="px-3 py-2.5 font-semibold">Type</th>
              <th className="px-3 py-2.5 font-semibold text-right">Days</th><th className="px-3 py-2.5 font-semibold text-right">Gross</th>
              <th className="px-3 py-2.5 font-semibold text-right">Deductions</th><th className="px-3 py-2.5 font-semibold text-right">Net pay</th>
              <th className="px-3 py-2.5 font-semibold">Paid</th><th className="px-3 py-2.5" />
            </tr></thead>
            <tbody>
              {run.lines.map(l => {
                const isOpen = open.has(l.adminId);
                return (
                  <Fragment key={l.adminId}>
                    <tr className={`border-b border-bone ${l.excluded ? 'opacity-50' : ''}`}>
                      <td className="px-3 py-2.5">
                        <button type="button" aria-label={isOpen ? 'Hide breakdown' : 'Show breakdown'} className="bg-transparent border-none cursor-pointer text-slate p-0"
                          onClick={() => setOpen(prev => { const n = new Set(prev); if (n.has(l.adminId)) n.delete(l.adminId); else n.add(l.adminId); return n; })}>
                          {isOpen ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                        </button>
                      </td>
                      <td className="px-3 py-2.5"><p className="m-0 font-semibold">{personName(l)}</p>{l.designation && <p className="m-0 text-[12px] text-slate">{l.designation}</p>}</td>
                      <td className="px-3 py-2.5">{l.workerType === 'contractor' ? <Pill tone="info">Contractor</Pill> : <Pill tone="muted">Employee</Pill>}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{l.daysWorked}/{l.daysInMonth}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{fmtAmount(l.gross)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{fmtAmount(l.totalDeductions)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums font-semibold">{fmtAmount(l.net)}</td>
                      <td className="px-3 py-2.5">{l.excluded ? <Pill tone="muted">Excluded</Pill> : l.paid ? <Pill tone="good">{fmtDay(l.paid.at)}</Pill> : '—'}</td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        {draft && canPrepare && <>
                          <Button size="sm" variant="ghost" onClick={() => setAdjusting(l)}>Adjust</Button>
                          <Button size="sm" variant="ghost" loading={busy === `ex-${l.adminId}`} onClick={() => void toggleExclude(l)}>{l.excluded ? 'Include' : 'Exclude'}</Button>
                        </>}
                        {!l.excluded && <Button size="sm" variant="ghost" icon={<Download size={12} />} loading={busy === `ps-${l.adminId}`} onClick={() => void payslip(l)}>Payslip</Button>}
                      </td>
                    </tr>
                    {isOpen && (
                      <tr className="border-b border-bone bg-cream/40">
                        <td colSpan={9} className="px-4 py-3"><Breakdown line={l} /></td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {!run.lines.length && <tr><td colSpan={9} className="px-3 py-8 text-center text-slate">Nobody has a pay profile active in {run.month}. Add pay profiles, then recalculate.</td></tr>}
            </tbody>
          </table>
        </div>

        {run.history.length > 0 && (
          <div className="text-[12px] text-slate">
            {run.history.slice().reverse().map((h, i) => <p key={i} className="m-0">{fmtDay(h.at)} · {h.action.replace(/_/g, ' ')}{h.note ? ` — ${h.note}` : ''}</p>)}
          </div>
        )}
      </div>

      {adjusting && <AdjustModal runId={id} line={adjusting} onClose={() => setAdjusting(null)} onSaved={r => { setRun(r); setAdjusting(null); }} />}
      {paying && <PayModal run={run} onClose={() => setPaying(false)} onSaved={r => { setRun(r); setPaying(false); }} />}
    </>
  );
}

function Col({ title, items, total }: { title: string; items: { label: string; amount: number; note?: string }[]; total?: number }) {
  return (
    <div className="min-w-0">
      <p className="m-0 mb-1.5 text-[11.5px] uppercase tracking-wide text-slate font-semibold">{title}</p>
      {items.length ? items.map((x, i) => (
        <div key={i} className="flex justify-between gap-3 text-[12.5px] py-0.5">
          <span className="min-w-0">{x.label}{x.note && <span className="text-slate"> · {x.note}</span>}</span>
          <span className="tabular-nums shrink-0">{fmtAmount(x.amount)}</span>
        </div>
      )) : <p className="m-0 text-[12.5px] text-slate">None</p>}
      {total != null && <div className="flex justify-between gap-3 text-[12.5px] font-semibold border-t border-bone mt-1 pt-1"><span>Total</span><span className="tabular-nums">{fmtAmount(total)}</span></div>}
    </div>
  );
}

function Breakdown({ line }: { line: RunLine }) {
  const metrics = Object.entries(line.metrics ?? {}).filter(([, v]) => v);
  return (
    <div className="grid gap-4 md:grid-cols-3">
      <Col title="Earnings" total={line.gross} items={line.earnings.map(e => ({
        label: e.label, amount: e.amount,
        note: e.kind === 'incentive' && e.meta ? `${String(e.meta.count)} × ${String(e.meta.rate)}${e.meta.unit === 'percent' ? '%' : ''}` : !e.taxable ? 'tax-free' : undefined,
      }))} />
      <Col title="Deductions" total={line.totalDeductions} items={line.deductions.map(d => ({ label: d.label, amount: d.amount }))} />
      <div className="flex flex-col gap-3">
        <Col title="Employer contributions" items={line.employer.map(e => ({ label: e.label, amount: e.amount }))} />
        {line.tax && (
          <p className="m-0 text-[12px] text-slate leading-relaxed">
            Taxable this month {fmtAmount(line.taxableIncome)} (regular {fmtAmount(line.tax.regular)}, one-off {fmtAmount(line.tax.irregular)}). Earlier this tax year: {fmtAmount(line.tax.ytdTaxable)} taxable, {fmtAmount(line.tax.ytdTax)} tax. Projected annual {fmtAmount(line.tax.projectedAnnual)} → tax {fmtAmount(line.tax.annualTax)}, {line.tax.remaining} month{line.tax.remaining === 1 ? '' : 's'} left.
          </p>
        )}
        {metrics.length > 0 && <p className="m-0 text-[12px] text-slate">Activity: {metrics.map(([k, v]) => `${metricLabel(k)} ${v}`).join(' · ')}</p>}
      </div>
    </div>
  );
}

function AdjustModal({ runId, line, onClose, onSaved }: { runId: string; line: RunLine; onClose: () => void; onSaved: (r: PayrollRun) => void }) {
  const toast = useToast();
  const [rows, setRows] = useState<ManualLine[]>(line.manual ?? []);
  const [busy, setBusy] = useState(false);
  const set = (i: number, patch: Partial<ManualLine>) => setRows(prev => prev.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const save = async () => {
    setBusy(true);
    try { const r = await apiUpdateRunLine(runId, line.adminId, { manual: rows.map(r => ({ ...r, amount: Number(r.amount) })) }); toast.success('Saved and recalculated.'); onSaved(r.data); }
    catch (e) { toast.error(errMsg(e, 'Could not save.')); } finally { setBusy(false); }
  };
  return (
    <Modal title={`Adjust ${personName(line)}`} width={560} onClose={onClose} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={busy} onClick={() => void save()}>Save & recalculate</Button>
    </>}>
      <p className="mt-0 text-[12.5px] text-slate">One-off additions (arrears, a special bonus) or deductions (absence, a penalty). Additions are taxable unless you untick it. Deductions never take net pay below zero.</p>
      <div className="flex flex-col gap-2.5">
        {rows.map((r, i) => (
          <div key={i} className="grid grid-cols-[110px_1fr_110px_auto] gap-2 items-end">
            <Select label={i === 0 ? 'Type' : undefined} value={r.type} onChange={e => set(i, { type: e.target.value as ManualLine['type'] })} aria-label="Type">
              <option value="addition">Addition</option><option value="deduction">Deduction</option>
            </Select>
            <Input label={i === 0 ? 'Description' : undefined} value={r.label} maxLength={80} onChange={e => set(i, { label: e.target.value })} aria-label="Description" />
            <Input label={i === 0 ? 'Amount (PKR)' : undefined} type="number" min={0} value={String(r.amount ?? '')} onChange={e => set(i, { amount: Number(e.target.value) })} aria-label="Amount" />
            <div className="flex items-center gap-1 pb-1.5">
              {r.type === 'addition' && <label className="flex items-center gap-1 text-[12px] text-slate"><input type="checkbox" checked={r.taxable !== false} onChange={e => set(i, { taxable: e.target.checked })} /> Taxable</label>}
              <button type="button" aria-label="Remove" className="bg-transparent border-none cursor-pointer text-slate p-1" onClick={() => setRows(prev => prev.filter((_, j) => j !== i))}><Trash2 size={14} /></button>
            </div>
          </div>
        ))}
        <Button size="sm" variant="outline" icon={<Plus size={13} />} onClick={() => setRows(prev => [...prev, { type: 'addition', label: '', amount: 0, taxable: true }])}>Add a line</Button>
      </div>
    </Modal>
  );
}

function PayModal({ run, onClose, onSaved }: { run: PayrollRun; onClose: () => void; onSaved: (r: PayrollRun) => void }) {
  const toast = useToast();
  const unpaid = run.lines.filter(l => !l.excluded && !l.paid);
  const [date, setDate] = useState(todayStr());
  const [account, setAccount] = useState('1010');
  const [picked, setPicked] = useState<Set<string>>(new Set(unpaid.map(l => l.adminId)));
  const [busy, setBusy] = useState(false);
  const total = unpaid.filter(l => picked.has(l.adminId)).reduce((s, l) => s + l.net, 0);
  const save = async () => {
    setBusy(true);
    try { const r = await apiPayRun(run._id, { date, account, adminIds: [...picked] }); toast.success('Payments recorded in the books.'); onSaved(r.data); }
    catch (e) { toast.error(errMsg(e, 'Could not record payments.')); } finally { setBusy(false); }
  };
  return (
    <Modal title={`Record salary payments — ${run.month}`} width={560} onClose={onClose} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={busy} disabled={!picked.size || !account} onClick={() => void save()}>Record {fmtAmount(total)} PKR</Button>
    </>}>
      <div className="grid sm:grid-cols-2 gap-3">
        <DateField label="Paid on" value={date} onChange={setDate} />
        <AccountSelect label="Paid from" value={account} onChange={setAccount} filter={a => a.type === 'asset' && (a.subtype === 'bank' || a.subtype === 'cash')} />
      </div>
      <div className="mt-3 max-h-[300px] overflow-y-auto rounded-lg border border-bone">
        {unpaid.map(l => (
          <label key={l.adminId} className="flex items-center gap-2.5 px-3 py-2 border-b border-bone last:border-0 text-[13px] cursor-pointer">
            <input type="checkbox" checked={picked.has(l.adminId)} onChange={() => setPicked(prev => { const n = new Set(prev); if (n.has(l.adminId)) n.delete(l.adminId); else n.add(l.adminId); return n; })} />
            <span className="flex-1">{personName(l)}</span><span className="tabular-nums">{fmtAmount(l.net)}</span>
          </label>
        ))}
      </div>
      <p className="mb-0 mt-3 text-[12px] text-slate">Each payment posts Dr Salaries payable / Cr the chosen account. Pay the tax withheld and EOBI to the government with a journal entry.</p>
    </Modal>
  );
}

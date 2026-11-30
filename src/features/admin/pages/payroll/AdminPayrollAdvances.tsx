import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, HandCoins, Plus, XCircle } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { AdminPageHeader } from '@/components/comman/ui/AdminPageHeader';
import { Button } from '@/components/comman/ui/Button';
import { Input, Select } from '@/components/comman/ui/Input';
import { Modal } from '@/components/comman/ui/Modal';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { useToast } from '@/contexts/ToastContext';
import { fmtAmount, fmtDay, todayStr } from '@/api/services/accounting';
import { apiAdvances, apiCreateAdvance, apiDecideAdvance, type Advance } from '@/api/services/payroll';
import { AccountSelect, DateField, ErrorBox } from '../accounting/acctShared';
import { errMsg } from '../accounting/acctUtils';
import { Pill } from './payrollShared';
import { personName, usePayRights, usePeople } from './payrollUtils';

/** Salary advances and staff loans: paid from the bank, recovered from payroll each month until cleared. */
export function AdminPayrollAdvances() {
  usePageTitle('Advances');
  const toast = useToast();
  const { canPrepare, canApprove, isOwner, myId } = usePayRights();
  const [rows, setRows] = useState<Advance[] | null>(null);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => { apiAdvances().then(r => { setRows(r.data); setError(''); }).catch(e => setError(errMsg(e, 'Could not load advances.'))); }, []);
  useEffect(load, [load]);

  const decide = async (a: Advance, approve: boolean) => {
    let reason: string | undefined;
    if (!approve) { reason = window.prompt('Why is it rejected?') ?? undefined; if (reason === undefined) return; }
    else if (!window.confirm(`Approve the advance of ${fmtAmount(a.amount)} PKR? It is posted to the books as paid from ${a.paidFromAccount}.`)) return;
    setBusy(a._id);
    try { await apiDecideAdvance(a._id, approve, reason); toast.success(approve ? 'Advance approved and posted.' : 'Advance rejected.'); load(); }
    catch (e) { toast.error(errMsg(e, 'That did not work.')); } finally { setBusy(null); }
  };

  return (
    <>
      <AdminPageHeader title="Advances & loans" subtitle="Prepared by finance, approved by someone else, then recovered automatically from payroll." icon={<HandCoins size={18} />}
        actions={canPrepare ? <Button size="sm" icon={<Plus size={13} />} onClick={() => setAdding(true)}>New advance</Button> : undefined} />
      <div className="px-4 sm:px-7 py-5 flex flex-col gap-4">
        {error && <ErrorBox message={error} onRetry={load} />}
        {!rows && !error && <SkeletonBox className="h-40 w-full" />}
        {rows && (
          <div className="rounded-xl border border-bone bg-white overflow-x-auto">
            <table className="w-full text-[13px] min-w-[720px]">
              <thead><tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-bone">
                <th className="px-3 py-2.5 font-semibold">Date</th><th className="px-3 py-2.5 font-semibold">Team member</th>
                <th className="px-3 py-2.5 font-semibold text-right">Amount</th><th className="px-3 py-2.5 font-semibold text-right">Per month</th>
                <th className="px-3 py-2.5 font-semibold text-right">Outstanding</th><th className="px-3 py-2.5 font-semibold">Status</th><th className="px-3 py-2.5" />
              </tr></thead>
              <tbody>
                {rows.map(a => (
                  <tr key={a._id} className="border-b border-bone last:border-0">
                    <td className="px-3 py-2.5">{fmtDay(a.date)}</td>
                    <td className="px-3 py-2.5"><p className="m-0 font-semibold">{personName(a)}</p>{a.reason && <p className="m-0 text-[12px] text-slate">{a.reason}</p>}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{fmtAmount(a.amount)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{a.monthlyRecovery ? fmtAmount(a.monthlyRecovery) : 'All at once'}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums font-semibold">{fmtAmount(a.status === 'approved' ? a.outstanding : a.status === 'cleared' ? 0 : a.amount)}</td>
                    <td className="px-3 py-2.5">{{ submitted: <Pill tone="warn">Waiting approval</Pill>, approved: <Pill tone="info">Recovering</Pill>, cleared: <Pill tone="good">Cleared</Pill>, rejected: <Pill tone="bad">Rejected</Pill> }[a.status]}</td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      {a.status === 'submitted' && canApprove && (isOwner || a.preparedBy !== myId) && <>
                        <Button size="sm" variant="ghost" icon={<CheckCircle2 size={12} />} loading={busy === a._id} onClick={() => void decide(a, true)}>Approve</Button>
                        <Button size="sm" variant="ghost" icon={<XCircle size={12} />} disabled={busy === a._id} onClick={() => void decide(a, false)}>Reject</Button>
                      </>}
                    </td>
                  </tr>
                ))}
                {!rows.length && <tr><td colSpan={7} className="px-3 py-8 text-center text-slate">No advances.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {adding && <NewAdvance onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load(); }} />}
    </>
  );
}

function NewAdvance({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const people = usePeople();
  const [f, setF] = useState({ adminId: '', amount: '', date: todayStr(), monthlyRecovery: '', reason: '', paidFromAccount: '1010' });
  const [busy, setBusy] = useState(false);
  const save = async () => {
    setBusy(true);
    try {
      await apiCreateAdvance({ adminId: f.adminId, amount: Number(f.amount), date: f.date, monthlyRecovery: Number(f.monthlyRecovery || 0), reason: f.reason, paidFromAccount: f.paidFromAccount });
      toast.success('Advance prepared. Someone else must approve it.');
      onSaved();
    } catch (e) { toast.error(errMsg(e, 'Could not save.')); } finally { setBusy(false); }
  };
  return (
    <Modal title="New advance" width={520} onClose={onClose} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={busy} disabled={!f.adminId || !Number(f.amount)} onClick={() => void save()}>Prepare</Button>
    </>}>
      <div className="grid sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2">
          <Select label="Team member" value={f.adminId} onChange={e => setF({ ...f, adminId: e.target.value })}>
            <option value="">Choose…</option>
            {(people ?? []).map(p => <option key={p.adminId} value={p.adminId}>{personName(p)}</option>)}
          </Select>
        </div>
        <Input label="Amount (PKR)" type="number" min={1} value={f.amount} onChange={e => setF({ ...f, amount: e.target.value })} />
        <DateField label="Paid on" value={f.date} onChange={x => setF({ ...f, date: x })} />
        <Input label="Recover per month (0 = all next payroll)" type="number" min={0} value={f.monthlyRecovery} onChange={e => setF({ ...f, monthlyRecovery: e.target.value })} />
        <AccountSelect label="Paid from" value={f.paidFromAccount} onChange={x => setF({ ...f, paidFromAccount: x })} filter={a => a.type === 'asset' && (a.subtype === 'bank' || a.subtype === 'cash')} />
        <div className="sm:col-span-2"><Input label="Reason" value={f.reason} maxLength={300} onChange={e => setF({ ...f, reason: e.target.value })} /></div>
      </div>
    </Modal>
  );
}

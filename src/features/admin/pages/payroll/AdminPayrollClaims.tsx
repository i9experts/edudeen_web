import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Paperclip, Receipt, XCircle } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { AdminPageHeader } from '@/components/comman/ui/AdminPageHeader';
import { Button } from '@/components/comman/ui/Button';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { useToast } from '@/contexts/ToastContext';
import { fmtAmount, fmtDay } from '@/api/services/accounting';
import { apiClaimReceipt, apiDecideClaim, apiReviewClaims, CLAIM_TYPES, type Claim, type ClaimStatus } from '@/api/services/payroll';
import { ErrorBox } from '../accounting/acctShared';
import { errMsg } from '../accounting/acctUtils';
import { Pill } from './payrollShared';
import { personName, usePayRights } from './payrollUtils';

const TABS: { id: ClaimStatus | ''; label: string }[] = [{ id: 'submitted', label: 'Waiting' }, { id: 'approved', label: 'Approved' }, { id: 'rejected', label: 'Rejected' }, { id: '', label: 'All' }];

/** Petrol, lunch, visit and travel claims. Managers see their own team; payroll approvers see everyone. */
export function AdminPayrollClaims() {
  usePageTitle('Claims');
  const toast = useToast();
  const { myId, isOwner } = usePayRights();
  const [tab, setTab] = useState<ClaimStatus | ''>('submitted');
  const [rows, setRows] = useState<Claim[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => {
    apiReviewClaims({ status: tab }).then(r => { setRows(r.data); setError(''); }).catch(e => setError(errMsg(e, 'Could not load claims.')));
  }, [tab]);
  useEffect(load, [load]);

  const decide = async (c: Claim, approve: boolean) => {
    let note: string | undefined;
    let taxable: boolean | undefined;
    if (!approve) { note = window.prompt('Why is this claim rejected?') ?? undefined; if (!note) return; }
    else taxable = c.type === 'other' ? window.confirm('Is this claim taxable pay (not a reimbursement)? OK = taxable, Cancel = tax-free.') : undefined;
    setBusy(c._id);
    try { await apiDecideClaim(c._id, approve, { note, taxable }); toast.success(approve ? 'Claim approved. It will be paid with the next payroll.' : 'Claim rejected.'); load(); }
    catch (e) { toast.error(errMsg(e, 'That did not work.')); } finally { setBusy(null); }
  };
  const receipt = async (c: Claim) => {
    try { const r = await apiClaimReceipt(c._id); window.open(r.data.url, '_blank', 'noopener,noreferrer'); } catch (e) { toast.error(errMsg(e, 'Could not open the receipt.')); }
  };
  const typeLabel = (t: string) => CLAIM_TYPES.find(x => x.value === t)?.label ?? t;

  return (
    <>
      <AdminPageHeader title="Claims" subtitle="Approved claims are paid with the next payroll run (tax-free reimbursements unless marked taxable)." icon={<Receipt size={18} />} />
      <div className="px-4 sm:px-7 py-5 flex flex-col gap-4">
        <div className="flex gap-1.5 flex-wrap">
          {TABS.map(t => (
            <button key={t.id || 'all'} type="button" onClick={() => { setRows(null); setTab(t.id); }}
              className={`rounded-full border px-3 py-1 text-[12.5px] cursor-pointer ${tab === t.id ? 'border-brand-orange bg-brand-pale-orange text-brand-orange font-semibold' : 'border-bone bg-white text-charcoal'}`}>{t.label}</button>
          ))}
        </div>
        {error && <ErrorBox message={/review/i.test(error) ? 'You don’t review anyone’s claims. Claims are approved by the person’s manager or a payroll approver.' : error} onRetry={/review/i.test(error) ? undefined : load} />}
        {!rows && !error && <SkeletonBox className="h-40 w-full" />}
        {rows && (
          <div className="rounded-xl border border-bone bg-white overflow-x-auto">
            <table className="w-full text-[13px] min-w-[760px]">
              <thead><tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-bone">
                <th className="px-3 py-2.5 font-semibold">Date</th><th className="px-3 py-2.5 font-semibold">Team member</th><th className="px-3 py-2.5 font-semibold">Claim</th>
                <th className="px-3 py-2.5 font-semibold text-right">Amount (PKR)</th><th className="px-3 py-2.5 font-semibold">Status</th><th className="px-3 py-2.5" />
              </tr></thead>
              <tbody>
                {rows.map(c => (
                  <tr key={c._id} className="border-b border-bone last:border-0 align-top">
                    <td className="px-3 py-2.5 whitespace-nowrap">{fmtDay(c.date)}</td>
                    <td className="px-3 py-2.5">{personName(c)}</td>
                    <td className="px-3 py-2.5">
                      <p className="m-0 font-semibold">{typeLabel(c.type)}{c.quantity ? ` × ${c.quantity}` : ''}{c.rate ? ` @ ${fmtAmount(c.rate)}` : ''}</p>
                      {(c.visitedName || c.description) && <p className="m-0 text-[12px] text-slate">{[c.visitedName, c.description].filter(Boolean).join(' — ')}</p>}
                      {c.decisionNote && <p className="m-0 text-[12px] text-slate">Note: {c.decisionNote}</p>}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums font-semibold">{fmtAmount(c.amount)}</td>
                    <td className="px-3 py-2.5">
                      {c.status === 'submitted' ? <Pill tone="warn">Waiting</Pill> : c.status === 'approved' ? <Pill tone="good">{c.payrollMonth ? `Paid ${c.payrollMonth}` : 'Approved'}</Pill> : <Pill tone="bad">Rejected</Pill>}
                      {c.decidedByName && <p className="m-0 mt-1 text-[11.5px] text-slate">by {c.decidedByName}</p>}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      {c.receipt && <Button size="sm" variant="ghost" icon={<Paperclip size={12} />} onClick={() => void receipt(c)}>Receipt</Button>}
                      {c.status === 'submitted' && (c.adminId !== myId || isOwner) && <>
                        <Button size="sm" variant="ghost" icon={<CheckCircle2 size={12} />} loading={busy === c._id} onClick={() => void decide(c, true)}>Approve</Button>
                        <Button size="sm" variant="ghost" icon={<XCircle size={12} />} disabled={busy === c._id} onClick={() => void decide(c, false)}>Reject</Button>
                      </>}
                    </td>
                  </tr>
                ))}
                {!rows.length && <tr><td colSpan={6} className="px-3 py-8 text-center text-slate">No claims here.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { CalendarCheck, Lock, Unlock } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { AdminPageHeader } from '@/components/comman/ui/AdminPageHeader';
import { Button } from '@/components/comman/ui/Button';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { useToast } from '@/contexts/ToastContext';
import { apiAcctPeriodAction, apiAcctPeriods, fmtDay, type Period } from '@/api/services/accounting';
import { ErrorBox } from './acctShared';
import { errMsg, useAcctRights } from './acctUtils';

/** Month close: a closed month takes no new postings. Only the owner can reopen one. */
export function AdminAcctPeriods() {
  usePageTitle('Accounting periods');
  const toast = useToast();
  const { canApprove, isOwner } = useAcctRights();
  const [rows, setRows] = useState<Period[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => { apiAcctPeriods().then(r => { setRows(r.data); setError(''); }).catch(e => setError(errMsg(e, 'Could not load periods.'))); }, []);
  useEffect(load, [load]);
  const current = new Date().toISOString().slice(0, 7);

  const act = async (p: string, action: 'close' | 'reopen') => {
    let reason: string | undefined;
    if (action === 'reopen') { reason = window.prompt(`Why reopen ${p}?`) ?? undefined; if (reason === undefined) return; }
    else if (!window.confirm(`Close ${p}? No entry can be posted into it afterwards (automatic postings move to the next open month).`)) return;
    setBusy(p);
    try { await apiAcctPeriodAction(p, action, reason); toast.success(action === 'close' ? `${p} closed.` : `${p} reopened.`); load(); }
    catch (e) { toast.error(errMsg(e, 'That did not work.')); } finally { setBusy(null); }
  };

  return (
    <>
      <AdminPageHeader title="Periods" subtitle="Close each month once its bank reconciliation is done. Fiscal year July–June." icon={<CalendarCheck size={18} />} />
      <div className="px-4 sm:px-7 py-5 flex flex-col gap-4">
        {error && <ErrorBox message={error} onRetry={load} />}
        {!rows && !error && <SkeletonBox className="h-48 w-full" />}
        {rows && (
          <div className="rounded-xl border border-bone bg-white overflow-x-auto">
            <table className="w-full text-[13px] min-w-[520px]">
              <thead><tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-bone">
                <th className="px-3 py-2.5 font-semibold">Month</th><th className="px-3 py-2.5 font-semibold">Fiscal year</th><th className="px-3 py-2.5 font-semibold">Entries</th>
                <th className="px-3 py-2.5 font-semibold">Status</th><th className="px-3 py-2.5" />
              </tr></thead>
              <tbody>
                {rows.map(p => (
                  <tr key={p.period} className="border-b border-bone last:border-0">
                    <td className="px-3 py-2.5 font-semibold">{p.period}</td>
                    <td className="px-3 py-2.5">{p.fiscalYear}</td>
                    <td className="px-3 py-2.5 tabular-nums">{p.entries}</td>
                    <td className="px-3 py-2.5">{p.status === 'closed' ? <span className="inline-flex items-center gap-1 text-graphite"><Lock size={12} /> Closed {fmtDay(p.closedAt)}</span> : <span className="text-success">Open</span>}</td>
                    <td className="px-3 py-2.5 text-right">
                      {p.status === 'open' && canApprove && p.period < current && <Button size="sm" variant="outline" icon={<Lock size={12} />} loading={busy === p.period} onClick={() => void act(p.period, 'close')}>Close month</Button>}
                      {p.status === 'closed' && isOwner && <Button size="sm" variant="ghost" icon={<Unlock size={12} />} loading={busy === p.period} onClick={() => void act(p.period, 'reopen')}>Reopen</Button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="m-0 text-[12px] text-slate leading-relaxed">Year end needs no closing entry: the balance sheet shows earlier years' profit as retained earnings and this fiscal year's as current year earnings.</p>
      </div>
    </>
  );
}

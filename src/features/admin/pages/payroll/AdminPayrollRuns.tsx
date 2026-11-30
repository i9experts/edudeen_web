import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Plus, Wallet } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { AdminPageHeader } from '@/components/comman/ui/AdminPageHeader';
import { Button } from '@/components/comman/ui/Button';
import { Modal } from '@/components/comman/ui/Modal';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { useToast } from '@/contexts/ToastContext';
import { fmtAmount } from '@/api/services/accounting';
import { apiCreatePayrollRun, apiPayrollRuns, prevMonth, type PayrollRun } from '@/api/services/payroll';
import { ErrorBox } from '../accounting/acctShared';
import { errMsg } from '../accounting/acctUtils';
import { RunStatusPill, TaxVerificationBanner } from './payrollShared';
import { usePayRights } from './payrollUtils';

/** Monthly payroll runs: prepare, review, approve, pay. */
export function AdminPayrollRuns() {
  usePageTitle('Payroll');
  const toast = useToast();
  const navigate = useNavigate();
  const { canPrepare } = usePayRights();
  const [rows, setRows] = useState<PayrollRun[] | null>(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [month, setMonth] = useState(prevMonth());
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => { apiPayrollRuns().then(r => { setRows(r.data); setError(''); }).catch(e => setError(errMsg(e, 'Could not load payroll.'))); }, []);
  useEffect(load, [load]);

  const create = async () => {
    setBusy(true);
    try { const r = await apiCreatePayrollRun(month); toast.success(`Payroll for ${month} prepared.`); navigate(`/admin/payroll/runs/${r.data._id}`); }
    catch (e) { toast.error(errMsg(e, 'Could not prepare the payroll.')); } finally { setBusy(false); }
  };

  return (
    <>
      <AdminPageHeader title="Payroll" subtitle="One run per month: salary, allowances, incentives, claims, tax, EOBI and provident fund. Approved runs post to the books." icon={<Wallet size={18} />}
        actions={canPrepare ? <Button size="sm" icon={<Plus size={13} />} onClick={() => setCreating(true)}>Prepare payroll</Button> : undefined} />
      <div className="px-4 sm:px-7 py-5 flex flex-col gap-4">
        <TaxVerificationBanner />
        {error && <ErrorBox message={error} onRetry={load} />}
        {!rows && !error && <SkeletonBox className="h-48 w-full" />}
        {rows && (
          <div className="rounded-xl border border-bone bg-white overflow-x-auto">
            <table className="w-full text-[13px] min-w-[640px]">
              <thead><tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-bone">
                <th className="px-3 py-2.5 font-semibold">Month</th><th className="px-3 py-2.5 font-semibold">Status</th>
                <th className="px-3 py-2.5 font-semibold text-right">People</th><th className="px-3 py-2.5 font-semibold text-right">Gross (PKR)</th>
                <th className="px-3 py-2.5 font-semibold text-right">Income tax</th><th className="px-3 py-2.5 font-semibold text-right">Net pay</th>
                <th className="px-3 py-2.5 font-semibold text-right">Employer cost</th>
              </tr></thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r._id} className="border-b border-bone last:border-0 hover:bg-fog cursor-pointer" onClick={() => navigate(`/admin/payroll/runs/${r._id}`)}>
                    <td className="px-3 py-2.5 font-semibold">{r.month}</td>
                    <td className="px-3 py-2.5"><RunStatusPill status={r.status} /></td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.totals?.people ?? 0}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{fmtAmount(r.totals?.gross ?? 0)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{fmtAmount(r.totals?.incomeTax ?? 0)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums font-semibold">{fmtAmount(r.totals?.net ?? 0)}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{fmtAmount(r.totals?.employerCost ?? 0)}</td>
                  </tr>
                ))}
                {!rows.length && <tr><td colSpan={7} className="px-3 py-8 text-center text-slate">No payroll yet. Set up pay profiles first, then prepare a month.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {creating && (
        <Modal title="Prepare payroll" onClose={() => setCreating(false)} footer={<>
          <Button variant="ghost" onClick={() => setCreating(false)}>Cancel</Button>
          <Button loading={busy} onClick={() => void create()}>Prepare</Button>
        </>}>
          <label className="flex flex-col gap-1.5 text-[12px] font-medium text-charcoal">
            Month
            <input type="month" value={month} min="2026-07" onChange={e => setMonth(e.target.value)}
              className="h-[38px] rounded-lg border border-bone bg-white px-3 text-[13px] text-carbon focus:outline-none focus:border-brand-royal" />
          </label>
          <p className="mt-3 mb-0 text-[12.5px] text-slate leading-relaxed">
            Everyone with a pay profile active in that month is included. Incentives are counted from their work in the stores, approved claims and advances are picked up, and tax is worked out from earlier approved months. You can adjust and recalculate before submitting.
          </p>
        </Modal>
      )}
    </>
  );
}

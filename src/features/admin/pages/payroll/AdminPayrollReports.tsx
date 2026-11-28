import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Download, FileBarChart } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { AdminPageHeader } from '@/components/comman/ui/AdminPageHeader';
import { Button } from '@/components/comman/ui/Button';
import { Select } from '@/components/comman/ui/Input';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { useToast } from '@/contexts/ToastContext';
import { todayStr } from '@/api/services/accounting';
import { PAYROLL_REPORTS, apiPayrollExport, apiPayrollReport, prevMonth, type PayrollReportId, type ReportTable } from '@/api/services/payroll';
import { DateField, ErrorBox } from '../accounting/acctShared';
import { errMsg } from '../accounting/acctUtils';
import { ReportTableView } from './payrollShared';

const currentTaxYear = () => {
  const d = new Date();
  const y = d.getUTCMonth() + 1 >= 7 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  return `${y}-${String((y + 1) % 100).padStart(2, '0')}`;
};

/** Payroll register, tax deducted (for FBR statements), EOBI, incentives and claims. Excel / PDF / CSV. */
export function AdminPayrollReports() {
  usePageTitle('Payroll reports');
  const toast = useToast();
  const [sp, setSp] = useSearchParams();
  const name = (PAYROLL_REPORTS.find(r => r.id === sp.get('r'))?.id ?? 'register') as PayrollReportId;
  const meta = PAYROLL_REPORTS.find(r => r.id === name)!;
  const [month, setMonth] = useState(sp.get('month') ?? prevMonth());
  const [taxYear, setTaxYear] = useState(sp.get('taxYear') ?? currentTaxYear());
  const [from, setFrom] = useState(() => sp.get('from') ?? new Date(Date.now() - 90 * 86_400_000).toISOString().slice(0, 10));
  const [to, setTo] = useState(() => sp.get('to') ?? todayStr());
  const [status, setStatus] = useState(sp.get('status') ?? '');
  const [table, setTable] = useState<ReportTable | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const params = meta.needs === 'month' ? { month } : meta.needs === 'taxYear' ? { taxYear } : { from, to, status };

  const load = useCallback(() => {
    apiPayrollReport(name, params).then(r => { setTable(r.data); setError(''); }).catch(e => setError(errMsg(e, 'Could not load the report.')));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- params is derived from the fields listed
  }, [name, month, taxYear, from, to, status]);
  useEffect(load, [load]);

  const exportAs = async (format: 'csv' | 'xlsx' | 'pdf') => {
    setBusy(format);
    try { await apiPayrollExport(name, format, params); } catch (e) { toast.error(errMsg(e, 'Could not download.')); } finally { setBusy(null); }
  };

  return (
    <>
      <AdminPageHeader title="Payroll reports" subtitle="From approved payroll runs. The tax report lists CNIC/NTN for annual withholding statements." icon={<FileBarChart size={18} />} />
      <div className="px-4 sm:px-7 py-5 flex flex-col gap-4">
        <div className="flex gap-1.5 flex-wrap">
          {PAYROLL_REPORTS.map(r => (
            <button key={r.id} type="button" onClick={() => setSp(p => { p.set('r', r.id); return p; })}
              className={`rounded-full border px-3 py-1 text-[12.5px] cursor-pointer ${name === r.id ? 'border-brand-orange bg-brand-pale-orange text-brand-orange font-semibold' : 'border-bone bg-white text-charcoal'}`}>{r.label}</button>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          {meta.needs === 'month' && (
            <label className="flex flex-col gap-1.5 text-[12px] font-medium text-charcoal">
              Month
              <input type="month" value={month} onChange={e => setMonth(e.target.value)} className="h-[38px] rounded-lg border border-bone bg-white px-3 text-[13px] focus:outline-none focus:border-brand-royal" />
            </label>
          )}
          {meta.needs === 'taxYear' && (
            <label className="flex flex-col gap-1.5 text-[12px] font-medium text-charcoal">
              Tax year
              <input value={taxYear} onChange={e => setTaxYear(e.target.value)} placeholder="2026-27" className="h-[38px] w-28 rounded-lg border border-bone bg-white px-3 text-[13px] focus:outline-none focus:border-brand-royal" />
            </label>
          )}
          {meta.needs === 'range' && <>
            <DateField label="From" value={from} onChange={setFrom} />
            <DateField label="To" value={to} onChange={setTo} />
            <div className="w-40"><Select label="Status" value={status} onChange={e => setStatus(e.target.value)}>
              <option value="">All</option><option value="submitted">Waiting</option><option value="approved">Approved</option><option value="rejected">Rejected</option>
            </Select></div>
          </>}
          <div className="flex items-center gap-1.5 ml-auto">
            {(['xlsx', 'pdf', 'csv'] as const).map(f => (
              <Button key={f} size="sm" variant="outline" icon={<Download size={13} />} loading={busy === f} disabled={!!busy} onClick={() => void exportAs(f)}>{f === 'xlsx' ? 'Excel' : f.toUpperCase()}</Button>
            ))}
          </div>
        </div>
        {error && <ErrorBox message={error} onRetry={load} />}
        {!table && !error && <SkeletonBox className="h-48 w-full" />}
        {table && <ReportTableView table={table} />}
      </div>
    </>
  );
}

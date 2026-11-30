import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, UserCog } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { AdminPageHeader } from '@/components/comman/ui/AdminPageHeader';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { fmtAmount, fmtDay } from '@/api/services/accounting';
import { apiPayProfiles, type ProfileRow } from '@/api/services/payroll';
import { ErrorBox } from '../accounting/acctShared';
import { errMsg } from '../accounting/acctUtils';
import { Pill } from './payrollShared';
import { personName } from './payrollUtils';

/** Everyone on the admin panel, with their pay profile (or "not set up"). */
export function AdminPayProfiles() {
  usePageTitle('Pay profiles');
  const navigate = useNavigate();
  const [rows, setRows] = useState<ProfileRow[] | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const load = () => { apiPayProfiles().then(r => { setRows(r.data); setError(''); }).catch(e => setError(errMsg(e, 'Could not load pay profiles.'))); };
  useEffect(load, []);
  const shown = (rows ?? []).filter(r => !q || `${r.name ?? ''} ${r.email ?? ''} ${r.designation ?? ''}`.toLowerCase().includes(q.toLowerCase()));
  const names = new Map((rows ?? []).map(r => [r.adminId, personName(r)]));

  return (
    <>
      <AdminPageHeader title="Pay profiles" subtitle="Salary, allowances, incentive rules and bonus tiers per person. Changes apply from a month you choose; approved months never change." icon={<UserCog size={18} />} />
      <div className="px-4 sm:px-7 py-5 flex flex-col gap-4">
        <label className="relative max-w-sm">
          <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate" />
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Search team members" aria-label="Search team members"
            className="h-[38px] w-full rounded-lg border border-bone bg-white pl-8 pr-3 text-[13px] focus:outline-none focus:border-brand-royal" />
        </label>
        {error && <ErrorBox message={error} onRetry={load} />}
        {!rows && !error && <SkeletonBox className="h-48 w-full" />}
        {rows && (
          <div className="rounded-xl border border-bone bg-white overflow-x-auto">
            <table className="w-full text-[13px] min-w-[760px]">
              <thead><tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-bone">
                <th className="px-3 py-2.5 font-semibold">Team member</th><th className="px-3 py-2.5 font-semibold">Type</th>
                <th className="px-3 py-2.5 font-semibold text-right">Basic</th><th className="px-3 py-2.5 font-semibold text-right">Retainer</th>
                <th className="px-3 py-2.5 font-semibold text-right">Allowances</th><th className="px-3 py-2.5 font-semibold">Incentives</th>
                <th className="px-3 py-2.5 font-semibold">Manager</th><th className="px-3 py-2.5 font-semibold">Status</th>
              </tr></thead>
              <tbody>
                {shown.map(r => (
                  <tr key={r.adminId} className="border-b border-bone last:border-0 hover:bg-fog cursor-pointer" onClick={() => navigate(`/admin/payroll/profiles/${r.adminId}`)}>
                    <td className="px-3 py-2.5"><p className="m-0 font-semibold">{personName(r)}</p><p className="m-0 text-[12px] text-slate">{r.designation ?? r.email}</p></td>
                    <td className="px-3 py-2.5">{r.current ? (r.current.workerType === 'contractor' ? <Pill tone="info">Contractor</Pill> : <Pill tone="muted">Employee</Pill>) : '—'}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.current ? fmtAmount(r.current.baseMonthlySalary) : '—'}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.current ? fmtAmount(r.current.monthlyRetainer) : '—'}</td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{r.current ? fmtAmount(r.current.allowancesTotal) : '—'}</td>
                    <td className="px-3 py-2.5 text-[12.5px]">{r.current ? `${r.current.incentiveRules} rule${r.current.incentiveRules === 1 ? '' : 's'} · ${r.current.bonusTiers} bonus tier${r.current.bonusTiers === 1 ? '' : 's'}` : '—'}</td>
                    <td className="px-3 py-2.5 text-[12.5px]">{r.managerId ? names.get(r.managerId) ?? '—' : '—'}</td>
                    <td className="px-3 py-2.5">
                      {!r.hasProfile ? <Pill tone="warn">Not set up</Pill> : r.exitDate && new Date(r.exitDate) < new Date() ? <Pill tone="muted">Left {fmtDay(r.exitDate)}</Pill> : r.active ? <Pill tone="good">On payroll</Pill> : <Pill tone="muted">Paused</Pill>}
                    </td>
                  </tr>
                ))}
                {!shown.length && <tr><td colSpan={8} className="px-3 py-8 text-center text-slate">No team members match.</td></tr>}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}

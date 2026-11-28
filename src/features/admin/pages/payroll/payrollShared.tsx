import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { clsx } from 'clsx';
import { AlertTriangle } from 'lucide-react';
import { fmtAmount } from '@/api/services/accounting';
import { apiTaxYears, RUN_STATUS_LABEL, type ReportTable, type RunStatus, type TaxYear } from '@/api/services/payroll';

const RUN_STYLE: Record<RunStatus, string> = {
  draft: 'bg-mist text-graphite', submitted: 'bg-warning-bg text-warning-text', approved: 'bg-info-bg text-info-text', paid: 'bg-success-bg text-success-text', cancelled: 'bg-error-bg text-error',
};
export function RunStatusPill({ status }: { status: RunStatus }) {
  return <span className={clsx('inline-flex rounded-full px-2 py-0.5 text-[11.5px] font-semibold whitespace-nowrap', RUN_STYLE[status])}>{RUN_STATUS_LABEL[status]}</span>;
}

export function Pill({ tone, children }: { tone: 'muted' | 'warn' | 'good' | 'bad' | 'info'; children: ReactNode }) {
  const style = { muted: 'bg-mist text-graphite', warn: 'bg-warning-bg text-warning-text', good: 'bg-success-bg text-success-text', bad: 'bg-error-bg text-error', info: 'bg-info-bg text-info-text' }[tone];
  return <span className={clsx('inline-flex rounded-full px-2 py-0.5 text-[11.5px] font-semibold whitespace-nowrap', style)}>{children}</span>;
}

/** Shown wherever payroll is run: a tax year whose slabs nobody has verified yet blocks approval. */
export function TaxVerificationBanner({ years }: { years?: TaxYear[] | null }) {
  const [fetched, setFetched] = useState<TaxYear[] | null>(null);
  const own = years === undefined;
  useEffect(() => {
    if (!own) return;
    let alive = true;
    apiTaxYears().then(r => { if (alive) setFetched(r.data); }).catch(() => { if (alive) setFetched([]); });
    return () => { alive = false; };
  }, [own]);
  const list = own ? fetched : years;
  const pending = (list ?? []).filter(y => y.needsVerification);
  if (!pending.length) return null;
  return (
    <div role="alert" className="flex items-start gap-2.5 rounded-lg border border-warning-border bg-warning-bg px-4 py-3 text-[13px] text-warning-text">
      <AlertTriangle size={16} className="shrink-0 mt-0.5" />
      <p className="m-0">
        <strong>Verify the tax slabs before running payroll.</strong> {pending.map(y => y.year).join(', ')} {pending.length === 1 ? 'is' : 'are'} not verified
        {pending.some(y => y.year === '2026-27') ? ' (2026-27 is a copy of 2025-26: check it against the Finance Act 2026)' : ''}. Payroll in an unverified year can be prepared but not approved.{' '}
        <Link to="/admin/payroll/tax" className="font-semibold underline text-warning-text">Open tax settings</Link>
      </p>
    </div>
  );
}

/** Renders a server report table (same shape the Excel/PDF export uses). */
export function ReportTableView({ table }: { table: ReportTable }) {
  return (
    <div className="rounded-xl border border-bone bg-white overflow-x-auto">
      <div className="px-4 py-3 border-b border-bone">
        <p className="m-0 text-[14px] font-semibold text-carbon">{table.title}</p>
        <p className="m-0 text-[12px] text-slate">{table.subtitle}</p>
      </div>
      <table className="w-full text-[13px] min-w-[640px]">
        <thead>
          <tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-bone">
            {table.columns.map(c => <th key={c.key} className={clsx('px-3 py-2.5 font-semibold', c.align === 'right' && 'text-right')}>{c.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((r, i) => (
            <tr key={i} className={clsx('border-b border-bone last:border-0', r._bold ? 'font-semibold bg-cream/60' : '')}>
              {table.columns.map(c => {
                const v = r[c.key];
                return <td key={c.key} className={clsx('px-3 py-2', c.align === 'right' && 'text-right tabular-nums')}>{typeof v === 'number' ? (c.align === 'right' ? fmtAmount(v) : v) : (v ?? '')}</td>;
              })}
            </tr>
          ))}
          {!table.rows.length && <tr><td colSpan={table.columns.length} className="px-3 py-6 text-center text-slate">Nothing to show.</td></tr>}
        </tbody>
      </table>
    </div>
  );
}


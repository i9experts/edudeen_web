import { useState, type ReactNode } from 'react';
import { clsx } from 'clsx';
import { Download, RefreshCw } from 'lucide-react';
import { Button } from '@/components/comman/ui/Button';
import { Select } from '@/components/comman/ui/Input';
import { useToast } from '@/contexts/ToastContext';
import { ACCOUNT_TYPES, apiAcctExport, type Account, type JournalStatus, type ReportId } from '@/api/services/accounting';
import { errMsg, useAccounts } from './acctUtils';

/** Account picker grouped by type. */
export function AccountSelect({ value, onChange, label, includeInactive = false, filter, ...rest }: {
  value: string; onChange: (code: string) => void; label?: string; includeInactive?: boolean; filter?: (a: Account) => boolean; 'aria-label'?: string;
}) {
  const list = useAccounts() ?? [];
  const usable = list.filter(a => (includeInactive || a.isActive) && a.subtype !== 'current_earnings' && (!filter || filter(a)));
  return (
    <Select label={label} value={value} onChange={e => onChange(e.target.value)} aria-label={rest['aria-label'] ?? label}>
      <option value="">Choose an account…</option>
      {ACCOUNT_TYPES.map(t => {
        const items = usable.filter(a => a.type === t.value);
        return items.length ? (
          <optgroup key={t.value} label={t.label}>
            {items.map(a => <option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}
          </optgroup>
        ) : null;
      })}
    </Select>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-center gap-3 rounded-lg border border-error-border bg-error-bg px-4 py-3 text-[13px] text-error">
      <span className="flex-1">{message}</span>
      {onRetry && <button type="button" onClick={onRetry} className="inline-flex items-center gap-1 font-semibold underline bg-transparent border-none cursor-pointer text-error"><RefreshCw size={12} /> Retry</button>}
    </div>
  );
}

export function Tile({ label, value, sub, tone }: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'good' | 'bad' | 'muted' }) {
  return (
    <div className="rounded-xl border border-bone bg-white px-4 py-3 min-w-0">
      <p className="m-0 text-[11.5px] uppercase tracking-wide text-slate">{label}</p>
      <p className={clsx('m-0 mt-1 text-[20px] font-semibold tabular-nums truncate', tone === 'bad' ? 'text-error' : tone === 'good' ? 'text-success' : 'text-carbon')}>{value}</p>
      {sub && <p className="m-0 mt-0.5 text-[12px] text-slate">{sub}</p>}
    </div>
  );
}

export function Card({ title, actions, children, className }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={clsx('rounded-xl border border-bone bg-white', className)}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-2 flex-wrap px-4 py-3 border-b border-bone">
          {title && <h2 className="m-0 text-[14px] font-semibold text-carbon">{title}</h2>}
          {actions && <div className="flex items-center gap-2 flex-wrap">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

const STATUS_STYLE: Record<JournalStatus, string> = {
  draft: 'bg-mist text-graphite', submitted: 'bg-warning-bg text-warning-text', posted: 'bg-success-bg text-success-text', void: 'bg-error-bg text-error',
};
const STATUS_LABEL: Record<JournalStatus, string> = { draft: 'Draft', submitted: 'Waiting approval', posted: 'Posted', void: 'Void' };
export function StatusPill({ status }: { status: JournalStatus }) {
  return <span className={clsx('inline-flex rounded-full px-2 py-0.5 text-[11.5px] font-semibold whitespace-nowrap', STATUS_STYLE[status])}>{STATUS_LABEL[status]}</span>;
}

export function DateField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-1.5 text-[12px] font-medium text-charcoal">
      {label}
      <input type="date" value={value} onChange={e => onChange(e.target.value)}
        className="h-[38px] rounded-lg border border-bone bg-white px-3 text-[13px] text-carbon focus:outline-none focus:border-brand-royal" />
    </label>
  );
}

/** CSV / Excel / PDF download of a report with the same filters as on screen. */
export function ExportButtons({ name, params }: { name: ReportId; params: Record<string, string | number | boolean | undefined | null> }) {
  const toast = useToast();
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (format: 'csv' | 'xlsx' | 'pdf') => {
    setBusy(format);
    try { await apiAcctExport(name, format, params); } catch (e) { toast.error(errMsg(e, 'Could not download the report.')); } finally { setBusy(null); }
  };
  return (
    <div className="flex items-center gap-1.5">
      {(['xlsx', 'pdf', 'csv'] as const).map(f => (
        <Button key={f} size="sm" variant="outline" icon={<Download size={13} />} loading={busy === f} disabled={!!busy} onClick={() => void run(f)}>
          {f === 'xlsx' ? 'Excel' : f.toUpperCase()}
        </Button>
      ))}
    </div>
  );
}

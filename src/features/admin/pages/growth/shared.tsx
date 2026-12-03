import { type ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, CircleDashed, XCircle } from 'lucide-react';
import type { Rag } from '@/api/services/growth';
import { HUE } from './growthKit';

export function Card({ title, subtitle, actions, children, className = '' }: { title?: string; subtitle?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-bone bg-white p-4 sm:p-5 ${className}`}>
      {(title || actions) && (
        <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
          <div>
            {title && <h2 className="m-0 text-[15px] font-bold text-carbon">{title}</h2>}
            {subtitle && <p className="m-0 mt-0.5 text-[12.5px] text-slate">{subtitle}</p>}
          </div>
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export function RagBadge({ rag }: { rag: Rag }) {
  if (rag === 'none') return <span className="inline-flex items-center gap-1 text-[11.5px] text-slate"><CircleDashed size={12} aria-hidden />No target</span>;
  const map = {
    green: { Icon: CheckCircle2, text: 'On track', cls: 'text-success bg-success-bg' },
    amber: { Icon: AlertTriangle, text: 'Slightly behind', cls: 'text-warning-text bg-warning-bg' },
    red: { Icon: XCircle, text: 'Behind', cls: 'text-error bg-error-bg' },
  } as const;
  const { Icon, text, cls } = map[rag];
  return <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-semibold ${cls}`}><Icon size={12} aria-hidden />{text}</span>;
}

/** Signed change with an arrow; green/red only when there is a "good" direction, always with the sign in words. */
export function Delta({ value, lowerIsBetter = false, suffix = 'vs last month' }: { value: number | null; lowerIsBetter?: boolean; suffix?: string }) {
  if (value === null || !Number.isFinite(value)) return <span className="text-[12px] text-slate">No comparison yet</span>;
  const up = value > 0, flat = Math.abs(value) < 0.005;
  const good = flat ? null : lowerIsBetter ? !up : up;
  return (
    <span className={`text-[12px] ${good === null ? 'text-slate' : good ? 'text-success' : 'text-error'}`}>
      {flat ? '±0%' : `${up ? '▲ +' : '▼ −'}${Math.abs(value * 100).toFixed(0)}%`} <span className="text-slate">{suffix}</span>
    </span>
  );
}

export function Loading({ h = 160 }: { h?: number }) {
  return <div className="rounded-xl bg-cream animate-pulse" style={{ height: h }} role="status" aria-label="Loading" />;
}
export function ErrorLine({ text }: { text: string }) {
  return <p role="alert" className="m-0 text-[13px] text-error">{text}</p>;
}
export function CollectingNote({ since }: { since: string | null }) {
  return (
    <p className="m-0 rounded-lg bg-info-bg/60 px-3 py-2 text-[12.5px] text-info">
      {since ? `Visit tracking started on ${since}. Earlier days have no visit, search or campaign data.` : 'Visit tracking has just started: these numbers fill in as people use the site.'}
    </p>
  );
}

/** Ranked horizontal bars, one hue, value at the tip; the name sits on its own line above the bar. */
export function BarList({ rows, format, empty }: { rows: { label: string; value: number; sub?: string }[]; format: (v: number) => string; empty: string }) {
  const max = Math.max(1, ...rows.map(r => r.value));
  if (!rows.length) return <p className="m-0 text-[12.5px] text-slate">{empty}</p>;
  return (
    <ul className="m-0 p-0 list-none flex flex-col gap-2">
      {rows.map(r => (
        <li key={r.label} title={`${r.label}: ${format(r.value)}`}>
          <div className="flex justify-between gap-3 text-[12.5px]">
            <span className="truncate text-charcoal">{r.label}{r.sub && <span className="text-slate"> · {r.sub}</span>}</span>
            <span className="tabular-nums font-semibold text-carbon">{format(r.value)}</span>
          </div>
          <div className="mt-1 h-2 rounded-full bg-cream overflow-hidden" aria-hidden>
            <div className="h-full rounded-full" style={{ width: `${(r.value / max) * 100}%`, background: HUE }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

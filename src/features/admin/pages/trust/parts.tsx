import { ShieldAlert, ShieldCheck, ShieldX, ShieldQuestion } from 'lucide-react';
import { RISK_LABEL, type RiskLevel } from '@/api/services/trust';

/** Risk level with an icon and words (never colour alone). */
export function LevelBadge({ level, score }: { level: RiskLevel; score?: number }) {
  const meta = {
    low: { Icon: ShieldCheck, cls: 'bg-success-bg text-success' },
    medium: { Icon: ShieldQuestion, cls: 'bg-warning-bg text-warning-text' },
    high: { Icon: ShieldAlert, cls: 'bg-error-bg text-error' },
    blocked: { Icon: ShieldX, cls: 'bg-carbon text-white' },
  }[level] ?? { Icon: ShieldQuestion, cls: 'bg-cream text-charcoal' };
  return (
    <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11.5px] font-semibold whitespace-nowrap ${meta.cls}`}>
      <meta.Icon size={12} aria-hidden />{RISK_LABEL[level] ?? level}{score !== undefined ? ` · ${score}` : ''}
    </span>
  );
}

export function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-xl border border-bone bg-white p-4">
      <div className="text-[12.5px] text-slate">{label}</div>
      <div className="text-[22px] font-bold text-carbon tabular-nums">{value}</div>
      {sub && <div className="text-[11.5px] text-slate">{sub}</div>}
    </div>
  );
}

export function Chips<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: string; count?: number }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
      {options.map(o => (
        <button key={o.id} type="button" aria-pressed={value === o.id} onClick={() => onChange(o.id)}
          className={`rounded-full border px-3 py-1.5 text-[12.5px] font-semibold cursor-pointer ${value === o.id ? 'bg-carbon text-white border-carbon' : 'bg-white text-charcoal border-bone hover:bg-cream'}`}>
          {o.label}{o.count !== undefined && <span className={value === o.id ? 'opacity-80' : 'text-slate'}> {o.count}</span>}
        </button>
      ))}
    </div>
  );
}

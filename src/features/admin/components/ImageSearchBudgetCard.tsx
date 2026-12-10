import { useCallback, useEffect, useState } from 'react';
import { Toggle } from '@/components/comman/ui/Toggle';
import { Button } from '@/components/comman/ui/Button';
import { Input } from '@/components/comman/ui/Input';
import { apiAdminImageSearchBudget, apiAdminSetImageSearchBudget, type ImageSearchBudget } from '@/api/services/aiFeatures';

const usd = (n: number, d = 4) => `$${n.toFixed(d)}`;

/** Search by photo: what it has cost this month, the monthly limit, auto-off, and a manual on/off. */
export function ImageSearchBudgetCard() {
  const [b, setB] = useState<ImageSearchBudget | null>(null);
  const [limit, setLimit] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState<'save' | 'toggle' | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await apiAdminImageSearchBudget();
      setB(r.data); setLimit(String(r.data.limitUsd)); setError('');
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load the photo-search spending.'); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  const parsed = Number(limit);
  const limitError = limit.trim() === '' || !Number.isFinite(parsed) ? 'Enter an amount in USD.' : parsed < 0.5 ? 'Minimum is $0.50.' : parsed > 1000 ? 'Maximum is $1000.' : '';

  const run = async (kind: 'save' | 'toggle', body: Parameters<typeof apiAdminSetImageSearchBudget>[0], done: string) => {
    setBusy(kind); setError(''); setNote('');
    try { const r = await apiAdminSetImageSearchBudget(body); setB(r.data); setLimit(String(r.data.limitUsd)); setNote(done); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not save.'); }
    finally { setBusy(null); }
  };

  if (!b) {
    return error
      ? <div className="rounded-lg border border-bone p-3 flex items-center justify-between gap-3"><p className="text-[12px] text-error">{error}</p><Button size="sm" variant="outline" onClick={() => void load()}>Retry</Button></div>
      : <div className="rounded-lg border border-bone p-3 h-[132px] animate-pulse bg-cream" aria-busy="true" aria-label="Loading photo-search spending" />;
  }

  const barColor = b.reached ? 'bg-error' : b.percent >= 80 ? 'bg-amber-500' : 'bg-brand-royal';
  const status = b.enabled ? { text: 'On', cls: 'bg-green-50 text-green-700' } : b.reached ? { text: 'Off — limit reached', cls: 'bg-red-50 text-error' } : { text: 'Off', cls: 'bg-cream text-slate' };
  const changed = !limitError && parsed !== b.limitUsd;

  return (
    <div className="rounded-lg border border-bone p-3 sm:p-4 flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <p className="text-[13px] font-semibold text-carbon">Search by photo — spending this month</p>
          <p className="text-[11px] text-slate">Estimated from the AI calls made in {b.month}. The exact bill is in the Anthropic console.</p>
        </div>
        <span className={`text-[11px] font-semibold rounded-full px-2.5 py-1 ${status.cls}`}>{status.text}</span>
      </div>

      <div>
        <div className="flex items-baseline justify-between gap-2 mb-1.5">
          <p className="text-[18px] font-semibold text-carbon m-0">{usd(b.spentUsd)} <span className="text-[12px] font-normal text-slate">of {usd(b.limitUsd, 2)}</span></p>
          <p className="text-[11px] text-slate m-0">{b.searches.toLocaleString()} searches · {b.percent}%</p>
        </div>
        <div className="h-2 rounded-full bg-cream overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={b.percent} aria-label="Share of the monthly limit used">
          <div className={`h-full rounded-full ${barColor}`} style={{ width: `${Math.max(b.percent, b.spentUsd > 0 ? 2 : 0)}%` }} />
        </div>
      </div>

      {b.reached && !b.enabled && (
        <p className="text-[12px] text-error bg-red-50 rounded-md px-3 py-2 m-0" role="alert">
          The monthly limit was reached{b.autoOffAt ? ` on ${new Date(b.autoOffAt).toLocaleString()}` : ''}, so Search by photo was switched off and the camera button is hidden for buyers. Raise the limit below, then press “Turn on”.
        </p>
      )}

      <div className="flex flex-col sm:flex-row sm:items-end gap-3">
        <div className="sm:w-48">
          <Input label="Monthly limit (USD)" type="number" inputMode="decimal" min={0.5} max={1000} step={0.5} value={limit} onChange={(e) => setLimit(e.target.value)} error={limit !== String(b.limitUsd) ? limitError || undefined : undefined} />
        </div>
        <Button size="sm" variant="outline" disabled={!changed} loading={busy === 'save'} onClick={() => void run('save', { monthlyLimitUsd: parsed }, `Monthly limit set to $${parsed.toFixed(2)}.`)}>Save limit</Button>
        <div className="flex items-center gap-2 sm:ms-auto">
          <span className="text-[12px] text-graphite">Switch off automatically at the limit</span>
          <Toggle label="Switch Search by photo off automatically at the monthly limit" checked={b.autoOff} disabled={busy !== null} onChange={(v) => void run('save', { autoOff: v }, v ? 'It will switch itself off at the limit.' : 'Auto-off is disabled: it will keep running past the limit.')} />
        </div>
      </div>

      <div className="flex items-center gap-3 flex-wrap">
        {b.enabled
          ? <Button size="sm" variant="outline" loading={busy === 'toggle'} onClick={() => void run('toggle', { enable: false }, 'Search by photo is off.')}>Turn off</Button>
          : <Button size="sm" loading={busy === 'toggle'} onClick={() => void run('toggle', { enable: true }, 'Search by photo is on.')}>Turn on</Button>}
        <p className="text-[11px] text-slate m-0">When the limit is reached you get an e-mail and an alert in the Activity Log.</p>
      </div>

      {error && <p className="text-[12px] text-error m-0" role="alert">{error}</p>}
      {note && !error && <p className="text-[12px] text-green-700 m-0" role="status">{note}</p>}
    </div>
  );
}

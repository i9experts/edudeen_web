import { useState } from 'react';
import { AlertTriangle, BellRing, CheckCircle2, Eye, Mail, RefreshCw, XCircle } from 'lucide-react';
import { Button, Input } from '@/components/comman/ui';
import { Modal } from '@/components/comman/ui/Modal';
import { useToast } from '@/contexts/ToastContext';
import { localeDateTime } from '@/utils/localeTime';
import {
  apiGrowthAlerts, apiGrowthReportPreview, apiGrowthResolveAlert, apiGrowthRunAlertCheck, apiGrowthSendReport, apiGrowthSettings, apiGrowthUpdateSettings,
  type GrowthSettings,
} from '@/api/services/growth';
import { Card, ErrorLine, Loading } from './shared';
import { useLoad } from './growthKit';

export function AlertsTab({ canManage }: { canManage: boolean }) {
  const toast = useToast();
  const [status, setStatus] = useState<'open' | 'resolved'>('open');
  const { data, error, loading, reload } = useLoad(() => apiGrowthAlerts(status), [status]);
  const [checking, setChecking] = useState(false);
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2">
        {(['open', 'resolved'] as const).map(s => (
          <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)}
            className={`rounded-full border px-3.5 py-1.5 text-[13px] font-semibold cursor-pointer ${status === s ? 'bg-carbon text-white border-carbon' : 'bg-white text-charcoal border-bone'}`}>{s === 'open' ? 'Open' : 'Resolved'}</button>
        ))}
        {canManage && <Button className="ms-auto" size="sm" variant="outline" icon={<RefreshCw size={13} />} loading={checking} onClick={async () => {
          setChecking(true);
          try { const r = await apiGrowthRunAlertCheck(); toast.success(r.data.raised ? `${r.data.raised} new alert(s)` : 'Checked: nothing new'); reload(); } catch (e) { toast.error(e instanceof Error ? e.message : 'Check failed'); } finally { setChecking(false); }
        }}>Check now</Button>}
      </div>
      <p className="m-0 text-[12.5px] text-slate">Checked every hour against the usual level for that day and hour over the last 4 weeks. An alert closes by itself when things recover.</p>
      {error && <ErrorLine text={error} />}
      {!data && loading && <Loading h={160} />}
      {data && (data.length === 0 ? (
        <div className="rounded-xl border border-bone bg-white p-6 text-center text-[13.5px] text-slate"><CheckCircle2 size={20} className="mx-auto mb-2 text-success" />{status === 'open' ? 'All clear: no open alerts.' : 'No resolved alerts yet.'}</div>
      ) : (
        <ul className="m-0 p-0 list-none flex flex-col gap-2">
          {data.map(a => (
            <li key={a._id} className="rounded-xl border border-bone bg-white p-4 flex gap-3 items-start">
              {a.severity === 'critical' ? <XCircle size={18} className="text-error shrink-0 mt-0.5" aria-label="Critical" /> : <AlertTriangle size={18} className="text-warning-text shrink-0 mt-0.5" aria-label="Warning" />}
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-carbon text-[13.5px]">{a.title}</div>
                <div className="text-[12.5px] text-charcoal">{a.detail}</div>
                <div className="text-[11.5px] text-slate mt-1">
                  {a.severity === 'critical' ? 'Critical' : 'Warning'} · since {localeDateTime(new Date(a.firstAt))}
                  {a.status === 'resolved' && a.resolvedAt ? ` · resolved ${localeDateTime(new Date(a.resolvedAt))}${a.resolvedBy === 'system' ? ' (recovered)' : ''}` : ` · last seen ${localeDateTime(new Date(a.lastAt))}`}
                </div>
              </div>
              {canManage && a.status === 'open' && <Button size="xs" variant="ghost" onClick={async () => { await apiGrowthResolveAlert(a._id); reload(); }}>Resolve</Button>}
            </li>
          ))}
        </ul>
      ))}
    </div>
  );
}

const THRESHOLD_LABEL: Record<string, { label: string; percent?: boolean }> = {
  ordersDropPct: { label: 'Orders drop by (%)', percent: true }, ordersMinBaseline: { label: '…when usually at least (orders in 3 h)' },
  signupsDropPct: { label: 'Sign-ups drop by (%)', percent: true }, signupsMinBaseline: { label: '…when usually at least (sign-ups in 3 h)' },
  paymentFailureRate: { label: 'Card payments failing (%)', percent: true }, paymentMinAttempts: { label: '…out of at least (attempts in 6 h)' },
  refundsRisePct: { label: 'Refund requests rise by (%)', percent: true }, refundsMinBaseline: { label: '…when usually at least (per day)' },
  quietSellerHours: { label: 'Top seller without orders for (hours)' }, dbPingMs: { label: 'Database slower than (ms)' },
};

export function SettingsTab({ canManage }: { canManage: boolean }) {
  const toast = useToast();
  const { data, error, loading, setData } = useLoad(() => apiGrowthSettings(), []);
  const [draft, setDraft] = useState<GrowthSettings | null>(null);
  const [busy, setBusy] = useState('');
  const [preview, setPreview] = useState<{ subject: string; html: string } | null>(null);
  const s = draft ?? data?.settings ?? null;
  const set = (patch: Partial<GrowthSettings>) => s && setDraft({ ...s, ...patch });
  const toggleId = (key: 'reportRecipients' | 'alertRecipients', id: string) => s && set({ [key]: s[key].includes(id) ? s[key].filter(x => x !== id) : [...s[key], id] } as Partial<GrowthSettings>);

  const save = async () => {
    if (!s) return;
    setBusy('save');
    try {
      const r = await apiGrowthUpdateSettings({
        reportRecipients: s.reportRecipients, alertRecipients: s.alertRecipients, weeklyReport: s.weeklyReport, alertsEnabled: s.alertsEnabled, alertEmails: s.alertEmails,
        offlinePaymentCostPercent: Number(s.offlinePaymentCostPercent), cardPaymentCostPercent: Number(s.cardPaymentCostPercent), thresholds: s.thresholds,
      });
      setData(r.data); setDraft(null); toast.success('Settings saved');
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not save'); } finally { setBusy(''); }
  };

  if (error) return <ErrorLine text={error} />;
  if (!data || !s) return loading ? <Loading h={300} /> : null;
  const d = !canManage;
  return (
    <div className="flex flex-col gap-4 max-w-[900px]">
      <Card title="Weekly report" subtitle="Every Monday at 9 am (Pakistan time): last week against the week before, this month against targets, the biggest changes and open alerts"
        actions={<div className="flex gap-2">
          <Button size="sm" variant="outline" icon={<Eye size={13} />} loading={busy === 'preview'} onClick={async () => { setBusy('preview'); try { setPreview((await apiGrowthReportPreview()).data); } catch (e) { toast.error(e instanceof Error ? e.message : 'Preview failed'); } finally { setBusy(''); } }}>Preview</Button>
          {canManage && <Button size="sm" variant="outline" icon={<Mail size={13} />} loading={busy === 'test'} onClick={async () => { setBusy('test'); try { await apiGrowthSendReport(true); toast.success('Sent to your email'); } catch (e) { toast.error(e instanceof Error ? e.message : 'Send failed'); } finally { setBusy(''); } }}>Send me a test</Button>}
        </div>}>
        <label className="flex items-center gap-2 text-[13px] mb-3"><input type="checkbox" disabled={d} checked={s.weeklyReport} onChange={e => set({ weeklyReport: e.target.checked })} />Send the weekly report</label>
        <People team={data.team} chosen={s.reportRecipients} disabled={d} onToggle={id => toggleId('reportRecipients', id)} emptyNote="Nobody chosen: owner accounts get it." />
      </Card>
      <Card title="Alerts" subtitle="Who is told when something goes wrong (in the admin bell, and by email if switched on)">
        <div className="flex flex-wrap gap-4 mb-3">
          <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" disabled={d} checked={s.alertsEnabled} onChange={e => set({ alertsEnabled: e.target.checked })} /><BellRing size={14} />Hourly alert check</label>
          <label className="flex items-center gap-2 text-[13px]"><input type="checkbox" disabled={d} checked={s.alertEmails} onChange={e => set({ alertEmails: e.target.checked })} /><Mail size={14} />Also email alerts</label>
        </div>
        <People team={data.team} chosen={s.alertRecipients} disabled={d} onToggle={id => toggleId('alertRecipients', id)} emptyNote="Nobody chosen: owner accounts get them." />
        <h3 className="m-0 mt-4 mb-2 text-[13px] font-semibold text-carbon">Sensitivity</h3>
        <div className="grid gap-2 sm:grid-cols-2">
          {Object.entries(THRESHOLD_LABEL).map(([k, meta]) => (
            <Input key={k} label={meta.label} type="number" min={0} step="any" disabled={d}
              value={String(meta.percent ? Math.round((s.thresholds[k] ?? 0) * 100) : s.thresholds[k] ?? '')}
              onChange={e => set({ thresholds: { ...s.thresholds, [k]: meta.percent ? Number(e.target.value) / 100 : Number(e.target.value) } })} />
          ))}
        </div>
      </Card>
      <Card title="Payment cost assumptions" subtitle="Used for contribution in Economics. Card fees come from Stripe when synced; this is the fallback.">
        <div className="grid gap-2 sm:grid-cols-2">
          <Input label="Card fee when no Stripe data (% of card GMV)" type="number" min={0} max={20} step="0.1" disabled={d} value={String(s.cardPaymentCostPercent)} onChange={e => set({ cardPaymentCostPercent: Number(e.target.value) })} />
          <Input label="Bank transfer / wallets / COD cost (% of their GMV)" type="number" min={0} max={20} step="0.1" disabled={d} value={String(s.offlinePaymentCostPercent)} onChange={e => set({ offlinePaymentCostPercent: Number(e.target.value) })} />
        </div>
      </Card>
      {canManage && <div className="flex justify-end gap-2">
        {draft && <Button variant="ghost" onClick={() => setDraft(null)}>Discard changes</Button>}
        <Button loading={busy === 'save'} disabled={!draft} onClick={() => { void save(); }}>Save settings</Button>
      </div>}
      {preview && (
        <Modal title={preview.subject} onClose={() => setPreview(null)} width={760} footer={<Button onClick={() => setPreview(null)}>Close</Button>}>
          <iframe title="Weekly report preview" sandbox="" srcDoc={preview.html} className="w-full h-[70dvh] border border-bone rounded-lg bg-white" />
        </Modal>
      )}
    </div>
  );
}

function People({ team, chosen, disabled, onToggle, emptyNote }: { team: { _id: string; name: string; email: string; owner: boolean }[]; chosen: string[]; disabled: boolean; onToggle: (id: string) => void; emptyNote: string }) {
  return (
    <div>
      <div className="flex flex-wrap gap-2">
        {team.map(p => {
          const on = chosen.includes(p._id);
          return (
            <button key={p._id} type="button" disabled={disabled} aria-pressed={on} onClick={() => onToggle(p._id)}
              className={`rounded-full border px-3 py-1 text-[12.5px] cursor-pointer disabled:cursor-default ${on ? 'bg-carbon text-white border-carbon' : 'bg-white text-charcoal border-bone'}`}>
              {p.name}{p.owner ? ' (owner)' : ''}
            </button>
          );
        })}
      </div>
      {!chosen.length && <p className="m-0 mt-1.5 text-[11.5px] text-slate">{emptyNote}</p>}
    </div>
  );
}

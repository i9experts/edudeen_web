import { useCallback, useEffect, useState } from 'react';
import { MetricCard, Button, Toggle, Input, Modal } from '@/components/comman/ui';
import { AnalyticsErrorState } from '@/components/comman/analytics/AnalyticsErrorState';
import { formatDate, formatNumber } from '@/components/comman/analytics/format';
import { useToast } from '@/contexts/ToastContext';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';
import { apiGetAlertOverview, apiGetDigestPreview, apiUpdateAlertSettings, type AlertOverview, type AlertSettings, type DigestPreview } from '@/api/services/adminEmailAlerts';

const SWITCHES: { key: 'buyerSearchAlerts' | 'subscriberDigest' | 'sellerDigest'; title: string; text: string }[] = [
  { key: 'buyerSearchAlerts', title: 'Buyer search alerts', text: 'E-mail a buyer when a new product matches something they searched for. Links straight to the product.' },
  { key: 'subscriberDigest', title: 'Weekly digest (newsletter subscribers)', text: 'Every Friday 10:00 AM Pakistan time: new arrivals, deals and bestsellers. Not sent in a quiet week (fewer than 3 items).' },
  { key: 'sellerDigest', title: 'Seller weekly summary', text: 'Every Friday: store visits, orders, what buyers search for, and how many buyers were told about a new listing.' },
];

const KIND_LABEL: Record<string, string> = {
  search_alert: 'Search alerts', subscriber_digest: 'Subscriber digest', buyer_digest: 'Buyer digest', seller_digest: 'Seller summary',
};

/** Admin -> Email alerts -> Settings & queue. Switches, daily limit and what is waiting to be sent. */
export function SettingsTab() {
  const toast = useToast();
  const [data, setData] = useState<AlertOverview | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [limits, setLimits] = useState<Record<string, string>>({});
  const [preview, setPreview] = useState<DigestPreview | null>(null);
  const [previewing, setPreviewing] = useState(false);

  async function openPreview() {
    setPreviewing(true);
    try { setPreview((await apiGetDigestPreview()).data); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Could not build the preview.'); }
    finally { setPreviewing(false); }
  }

  const load = useCallback((quiet = false) => {
    if (!quiet) setError('');
    apiGetAlertOverview()
      .then((r) => { setData(r.data); setLimits({ dailyCap: String(r.data.settings.dailyCap), transactionalReserve: String(r.data.settings.transactionalReserve), maxPerUserPerDay: String(r.data.settings.maxPerUserPerDay), maxProductsPerEmail: String(r.data.settings.maxProductsPerEmail), searchWindowDays: String(r.data.settings.searchWindowDays) }); })
      .catch((e) => { if (!quiet) setError(e instanceof Error ? e.message : 'Could not load email alert settings.'); });
  }, []);
  useEffect(() => { load(); }, [load]);
  useLiveRefresh(['email-alerts'], () => load(true));

  async function save(patch: Partial<AlertSettings>, okText = 'Saved') {
    setSaving(true);
    try {
      await apiUpdateAlertSettings(patch);
      toast.success(okText);
      load(true);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save.');
    } finally { setSaving(false); }
  }

  if (error) return <AnalyticsErrorState message={error} onRetry={() => load()} />;
  if (!data) return <div className="h-40 rounded-xl bg-bone/60 animate-pulse" aria-busy="true" />;
  const { settings, stats } = data;
  const dirty = (['dailyCap', 'transactionalReserve', 'maxPerUserPerDay', 'maxProductsPerEmail', 'searchWindowDays'] as const).some((k) => limits[k] !== String(settings[k]));

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <MetricCard label="Can still be sent today" value={formatNumber(stats.budget.remaining)} sub={`of ${formatNumber(stats.budget.allowed)} for alerts`} />
        <MetricCard label="Waiting to be sent" value={formatNumber(stats.totals.pending + stats.totals.sending)} sub={stats.oldestPendingAt ? `Oldest from ${formatDate(stats.oldestPendingAt)}` : 'Nothing waiting'} />
        <MetricCard label="Sent in the last 24 h" value={formatNumber(stats.budget.sent24h)} />
        <MetricCard label="Failed / expired" value={`${formatNumber(stats.totals.failed)} / ${formatNumber(stats.totals.expired)}`} sub="Expired = too old to be useful, or the person opted out" />
      </div>

      <section className="bg-white border border-bone rounded-xl p-4 sm:p-5">
        <h2 className="text-[15px] font-bold text-carbon m-0">Automatic e-mails</h2>
        <p className="text-[12.5px] text-slate mt-1 mb-4">Switching one off pauses it: mail already waiting stays in the queue and goes out when you switch it back on.</p>
        <div className="flex flex-col gap-4">
          {SWITCHES.map((s) => (
            <div key={s.key} className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-[13.5px] font-semibold text-charcoal m-0">{s.title}</p>
                <p className="text-[12.5px] text-slate m-0 mt-0.5 leading-normal">{s.text}</p>
              </div>
              <Toggle checked={settings[s.key]} disabled={saving} label={s.title} onChange={(v) => save({ [s.key]: v }, v ? 'Switched on' : 'Switched off')} />
            </div>
          ))}
        </div>
      </section>

      <section className="bg-white border border-bone rounded-xl p-4 sm:p-5 flex items-center justify-between gap-4 flex-wrap">
        <div className="min-w-0">
          <h2 className="text-[15px] font-bold text-carbon m-0">Preview this week&apos;s digest</h2>
          <p className="text-[12.5px] text-slate mt-1 mb-0">Shows exactly what subscribers would get now. Nothing is sent.</p>
        </div>
        <Button variant="outline" loading={previewing} onClick={openPreview}>Preview digest</Button>
      </section>

      <section className="bg-white border border-bone rounded-xl p-4 sm:p-5">
        <h2 className="text-[15px] font-bold text-carbon m-0">Limits</h2>
        <p className="text-[12.5px] text-slate mt-1 mb-4">Brevo&apos;s free plan allows 300 e-mails in any 24 hours. Alerts only use the daily limit minus the reserve, so OTP and order e-mails always get through. Over the limit, alerts wait in the queue and are sent as soon as there is room.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {([
            ['dailyCap', 'Provider limit (per 24 h)', '1-100000'],
            ['transactionalReserve', 'Reserved for order / OTP mail', 'Not used by alerts'],
            ['maxPerUserPerDay', 'Search alerts per person per day', '1-5'],
            ['maxProductsPerEmail', 'Products in one e-mail', '1-10'],
            ['searchWindowDays', 'How long a search counts (days)', '1-60'],
          ] as const).map(([k, label, hint]) => (
            <div key={k}>
              <Input label={label} type="number" inputMode="numeric" value={limits[k] ?? ''} onChange={(e) => setLimits((l) => ({ ...l, [k]: e.target.value }))} />
              <p className="text-[12px] text-slate mt-1 mb-0">{hint}</p>
            </div>
          ))}
        </div>
        <div className="mt-4 flex justify-end">
          <Button loading={saving} disabled={!dirty} onClick={() => save({
            dailyCap: Number(limits.dailyCap), transactionalReserve: Number(limits.transactionalReserve), maxPerUserPerDay: Number(limits.maxPerUserPerDay),
            maxProductsPerEmail: Number(limits.maxProductsPerEmail), searchWindowDays: Number(limits.searchWindowDays),
          })}>Save limits</Button>
        </div>
      </section>

      <section className="bg-white border border-bone rounded-xl p-4 sm:p-5">
        <h2 className="text-[15px] font-bold text-carbon m-0 mb-3">Queue by type</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-[13px]">
            <thead><tr className="text-start text-slate"><th className="text-start font-medium py-1.5 pe-3">Type</th><th className="text-end font-medium px-3">Waiting</th><th className="text-end font-medium px-3">Sent</th><th className="text-end font-medium px-3">Failed</th><th className="text-end font-medium ps-3">Expired</th></tr></thead>
            <tbody>
              {Object.entries(stats.perKind).map(([kind, c]) => (
                <tr key={kind} className="border-t border-bone">
                  <td className="py-2 pe-3 text-charcoal">{KIND_LABEL[kind] ?? kind}</td>
                  <td className="text-end px-3">{formatNumber(c.pending ?? 0)}</td>
                  <td className="text-end px-3">{formatNumber(c.sent ?? 0)}</td>
                  <td className="text-end px-3">{formatNumber(c.failed ?? 0)}</td>
                  <td className="text-end ps-3">{formatNumber(c.expired ?? 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {preview && (
        <Modal title="Weekly digest preview" onClose={() => setPreview(null)} width={680} mobileSheet>
          <p className="text-[12.5px] text-slate mt-0 mb-2">
            Subject: <strong className="text-charcoal">{preview.subject}</strong> · {preview.itemCount} item(s) · {preview.wouldSend ? 'would be sent' : 'quiet week: would NOT be sent (needs at least 3 items)'}
          </p>
          <iframe title="Digest preview" sandbox="" srcDoc={preview.html} className="w-full h-[60dvh] border border-bone rounded-lg bg-white" />
        </Modal>
      )}
    </div>
  );
}

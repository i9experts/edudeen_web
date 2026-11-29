import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Play, Workflow } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { AdminPageHeader } from '@/components/comman/ui/AdminPageHeader';
import { Button } from '@/components/comman/ui/Button';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { useToast } from '@/contexts/ToastContext';
import { apiAcctBackfill, apiAcctPostingStatus, apiAcctRunPosting, fmtAmount, type PostingStatus } from '@/api/services/accounting';
import { Card, DateField, ErrorBox } from './acctShared';
import { errMsg, useAcctRights } from './acctUtils';

const LABEL: Record<string, string> = {
  seller_tx: 'Seller ledger (sales, fees, refunds, payouts requested)', payout_completed: 'Payouts paid from the bank', platform_plan_invoice: 'Seller plan invoices',
  platform_plan_refund: 'Seller plan refunds', addon_purchase: 'Platform add-ons', premium_payment: 'Premium payments', depreciation: 'Depreciation',
  gift_card_tx: 'Gift cards (bought, spent, restored)', gift_card_breakage: 'Gift cards expired with a balance',
  platform_shipping: 'Shipping Edudeen keeps (parcels it ships, booked on delivery)',
};
const when = (d: string | null) => (d ? new Date(d).toLocaleString() : '—');

/** What the automatic posting engine has done, what it skipped and what failed. */
export function AdminAcctPosting() {
  usePageTitle('Posting status');
  const toast = useToast();
  const { canPrepare, canApprove } = useAcctRights();
  const [data, setData] = useState<PostingStatus | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'run' | 'backfill' | null>(null);
  const [from, setFrom] = useState('2026-07-01');
  const load = useCallback(() => { apiAcctPostingStatus().then(r => { setData(r.data); setError(''); }).catch(e => setError(errMsg(e, 'Could not load posting status.'))); }, []);
  useEffect(load, [load]);

  const run = async (kind: 'run' | 'backfill') => {
    setBusy(kind);
    try {
      const r = kind === 'run' ? await apiAcctRunPosting() : await apiAcctBackfill(from);
      const d = r.data as Record<string, unknown>;
      toast.success(d && 'skipped' in d ? 'Another run is in progress. Try again in a minute.' : 'Posting finished.');
      load();
    } catch (e) { toast.error(errMsg(e, 'Posting failed.')); } finally { setBusy(null); }
  };

  return (
    <>
      <AdminPageHeader title="Posting status" subtitle="Platform activity posts to the books automatically every 15 minutes." icon={<Workflow size={18} />}
        actions={canPrepare && <Button size="sm" icon={<Play size={13} />} loading={busy === 'run'} disabled={!!busy} onClick={() => void run('run')}>Run now</Button>} />
      <div className="px-4 sm:px-7 py-5 flex flex-col gap-4">
        {error && <ErrorBox message={error} onRetry={load} />}
        {!data && !error && <SkeletonBox className="h-48 w-full" />}
        {data && (
          <>
            <div className="rounded-xl border border-bone bg-white overflow-x-auto">
              <table className="w-full text-[13px] min-w-[760px]">
                <thead><tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-bone">
                  <th className="px-3 py-2.5 font-semibold">Source</th><th className="px-3 py-2.5 font-semibold text-right">Journals</th><th className="px-3 py-2.5 font-semibold text-right">PKR posted</th>
                  <th className="px-3 py-2.5 font-semibold text-right">Skipped</th><th className="px-3 py-2.5 font-semibold text-right">Failing</th><th className="px-3 py-2.5 font-semibold">Last run</th>
                </tr></thead>
                <tbody>
                  {data.sources.map(s => (
                    <tr key={s.source} className="border-b border-bone last:border-0">
                      <td className="px-3 py-2.5"><Link to={`/admin/accounting/journals?status=posted`} className="text-carbon no-underline hover:underline">{LABEL[s.source] ?? s.source}</Link></td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{s.posted}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums">{fmtAmount(s.totalPkr)}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate">{s.skipped}</td>
                      <td className={`px-3 py-2.5 text-right tabular-nums ${s.errors ? 'text-error font-semibold' : 'text-slate'}`}>{s.errors}</td>
                      <td className="px-3 py-2.5 text-graphite whitespace-nowrap">{when(s.lastRunAt)}{s.lastRun ? ` · +${s.lastRun.posted}` : ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {data.errors.length > 0 && (
              <Card title={`Failing records (${data.errors.length})`}>
                <ul className="m-0 p-0 list-none">
                  {data.errors.map(e => (
                    <li key={`${e.source}:${e.id}`} className="px-4 py-2.5 border-b border-bone last:border-0 text-[13px]">
                      <span className="font-mono text-[12px] text-graphite">{e.source} · {e.id}</span>
                      <span className="block text-error">{e.reason}</span>
                      <span className="block text-[11.5px] text-slate">Tried {e.attempts} time{e.attempts === 1 ? '' : 's'}; retried on every run.</span>
                    </li>
                  ))}
                </ul>
              </Card>
            )}
            {canApprove && (
              <Card title="Backfill">
                <div className="px-4 py-3 flex flex-wrap items-end gap-3">
                  <DateField label="Post everything since" value={from} onChange={setFrom} />
                  <Button variant="outline" loading={busy === 'backfill'} disabled={!!busy} onClick={() => void run('backfill')}>Run backfill</Button>
                  <p className="m-0 basis-full text-[12px] text-slate">Safe to repeat: a record is never posted twice. Nothing before {data.booksStart} is posted; those amounts belong in the opening balances.</p>
                </div>
              </Card>
            )}
          </>
        )}
      </div>
    </>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { clsx } from 'clsx';
import { CreditCard, RefreshCw } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { AdminPageHeader } from '@/components/comman/ui/AdminPageHeader';
import { Button } from '@/components/comman/ui/Button';
import { Select } from '@/components/comman/ui/Input';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { useToast } from '@/contexts/ToastContext';
import { fmtAmount, fmtDay } from '@/api/services/accounting';
import {
  apiStripeReconciliation, apiStripeRepairGiftCards, apiStripeSettings, apiStripeStatus, apiStripeSync, apiStripeTransactions, CLASSIFICATION_LABEL,
  type BtxStatus, type GiftCardRepair, type StripeBtx, type StripeReconciliation, type StripeStatus,
} from '@/api/services/settlements';
import { AccountSelect, Card, DateField, ErrorBox, Tile } from './acctShared';
import { accountLabel, errMsg, useAccounts, useAcctRights } from './acctUtils';

const when = (d: string | null) => (d ? new Date(d).toLocaleString() : '—');
const money = (n: number | null | undefined, cur: string) => (n == null ? '—' : `${cur} ${fmtAmount(n)}`);
const STATUS_STYLE: Record<BtxStatus, string> = {
  posted: 'bg-success-bg text-success-text', skipped: 'bg-mist text-graphite', error: 'bg-error-bg text-error', pending: 'bg-warning-bg text-warning-text',
};
const STATUS_LABEL: Record<BtxStatus, string> = { posted: 'Posted', skipped: 'Already in books', error: 'Failed', pending: 'Waiting' };

function BtxPill({ status }: { status: BtxStatus }) {
  return <span className={clsx('inline-flex rounded-full px-2 py-0.5 text-[11.5px] font-semibold whitespace-nowrap', STATUS_STYLE[status])}>{STATUS_LABEL[status]}</span>;
}

/** Stripe payouts, fees and disputes posted from the platform account, and how the books compare with Stripe. */
export function AdminStripeSettlements() {
  usePageTitle('Stripe settlements');
  const toast = useToast();
  const { canPrepare, canApprove } = useAcctRights();
  const accounts = useAccounts();
  const [status, setStatus] = useState<StripeStatus | null>(null);
  const [recon, setRecon] = useState<StripeReconciliation | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'sync' | 'backfill' | 'bank' | 'repair' | null>(null);
  const [repair, setRepair] = useState<GiftCardRepair | null>(null);
  const [from, setFrom] = useState('2026-07-01');
  const [bank, setBank] = useState('');
  const load = useCallback(() => {
    Promise.all([apiStripeStatus(), apiStripeReconciliation()])
      .then(([s, r]) => { setStatus(s.data); setRecon(r.data); setBank(s.data.payoutBank); setError(''); })
      .catch(e => setError(errMsg(e, 'Could not load Stripe settlements.')));
  }, []);
  useEffect(load, [load]);

  const sync = async (backfill: boolean) => {
    setBusy(backfill ? 'backfill' : 'sync');
    try {
      const r = await apiStripeSync(backfill ? from : undefined);
      const d = r.data;
      if (d.skipped === 'locked') toast.success('A sync is already running. Try again in a minute.');
      else if (d.skipped === 'not_configured') toast.error('Stripe is not set up on the server (no secret key).');
      else toast.success(`Synced: ${d.fetched ?? 0} read from Stripe, ${d.posted ?? 0} posted${d.errors ? `, ${d.errors} failed` : ''}.`);
      load();
    } catch (e) { toast.error(errMsg(e, 'Sync failed.')); } finally { setBusy(null); }
  };
  const runRepair = async (apply: boolean) => {
    setBusy('repair');
    try {
      const r = await apiStripeRepairGiftCards(apply);
      setRepair(r.data);
      if (apply) { toast.success(`${r.data.reversed} Suspense entr${r.data.reversed === 1 ? 'y' : 'ies'} reversed.`); load(); }
    } catch (e) { toast.error(errMsg(e, 'Could not check gift card receipts.')); } finally { setBusy(null); }
  };
  const saveBank = async () => {
    setBusy('bank');
    try { await apiStripeSettings(bank); toast.success('Saved. New payouts post to this account.'); load(); }
    catch (e) { toast.error(errMsg(e, 'Could not save.')); } finally { setBusy(null); }
  };

  return (
    <>
      <AdminPageHeader title="Stripe settlements" subtitle="Payouts to your bank, Stripe fees, disputes and Connect transfers post automatically every day." icon={<CreditCard size={18} />}
        actions={canPrepare && <Button size="sm" icon={<RefreshCw size={13} />} loading={busy === 'sync'} disabled={!!busy || status?.configured === false} onClick={() => void sync(false)}>Sync now</Button>} />
      <div className="px-4 sm:px-7 py-5 flex flex-col gap-4">
        {error && <ErrorBox message={error} onRetry={load} />}
        {!status && !error && <SkeletonBox className="h-48 w-full" />}
        {status && !status.configured && (
          <div role="alert" className="rounded-lg border border-warning-border bg-warning-bg px-4 py-3 text-[13px] text-warning-text">Stripe is not set up on the server, so nothing can be synced. Card payments are still booked from orders, invoices and add-ons.</div>
        )}
        {status && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <Tile label="Last sync" value={<span className="text-[15px]">{when(status.lastRunAt)}</span>} sub={status.lastRun ? `+${status.lastRun.posted} posted` : 'Not run yet'} />
              <Tile label="Posted" value={status.counts.posted ?? 0} sub="Payouts, fees, disputes, Connect" />
              <Tile label="Already in books" value={status.counts.skipped ?? 0} sub="Card payments booked from orders and invoices" tone="muted" />
              <Tile label="Failed" value={status.counts.error ?? 0} tone={status.counts.error ? 'bad' : undefined} sub={status.counts.error ? 'Retried on every sync' : 'None'} />
            </div>
            {recon && <Reconciliation data={recon} />}
            <TransactionsCard />
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card title="Recent payouts">
                {status.payouts.length === 0 ? <p className="m-0 px-4 py-4 text-[13px] text-slate">No payouts yet.</p> : (
                  <ul className="m-0 p-0 list-none">
                    {status.payouts.map(p => (
                      <li key={p.btxId} className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-bone last:border-0 text-[13px]">
                        <span className="min-w-0"><span className="text-carbon">{p.type === 'payout' ? 'Payout to bank' : 'Payout returned'}</span><span className="block text-[11.5px] text-slate">{fmtDay(p.created)}</span></span>
                        <span className="flex items-center gap-2 tabular-nums">{money(Math.abs(p.amount), p.currency)} <BtxPill status={p.status} /></span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
              <Card title="Stripe fees by day">
                {status.feeDays.length === 0 ? <p className="m-0 px-4 py-4 text-[13px] text-slate">A day's fees post once the day is over.</p> : (
                  <ul className="m-0 p-0 list-none">
                    {status.feeDays.map(f => (
                      <li key={f.id} className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-bone last:border-0 text-[13px]">
                        <span>{fmtDay(f.date)}</span>
                        <span className="tabular-nums">{f.amountOriginal != null && f.currency !== 'PKR' ? `${money(f.amountOriginal, f.currency)} · ` : ''}PKR {fmtAmount(f.totalPkr)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card title="Where Stripe payouts land">
                <div className="px-4 py-3 flex flex-col gap-3">
                  {canApprove ? (
                    <>
                      <AccountSelect label="Bank account" value={bank} onChange={setBank} filter={a => a.type === 'asset' && (a.subtype === 'bank' || a.subtype === 'cash')} />
                      <div><Button size="sm" variant="outline" loading={busy === 'bank'} disabled={!bank || bank === status.payoutBank || !!busy} onClick={() => void saveBank()}>Save</Button></div>
                    </>
                  ) : <p className="m-0 text-[13px] text-carbon">{accountLabel(accounts, status.payoutBank)}</p>}
                  <p className="m-0 text-[12px] text-slate">Applies to payouts posted from now on. Add one account per bank account in the chart of accounts.</p>
                </div>
              </Card>
              {canApprove && (status.byClassification ?? []).some(c => c.classification === 'gift_card') && (
                <Card title="Gift card receipts in Suspense">
                  <div className="px-4 py-3 flex flex-col gap-2.5 text-[13px]">
                    <p className="m-0 text-slate">Gift card purchases are now booked from the gift card itself (Gift cards outstanding, 2410). Receipts posted to Suspense before that would count twice; this reverses those Suspense entries. Check first: nothing changes until you confirm.</p>
                    {repair && (
                      <p className="m-0 text-carbon">
                        {repair.apply ? `${repair.reversed} reversed` : repair.toReverse ? `${repair.toReverse} to reverse (${repair.byCurrency.map(c => `${c.currency} ${fmtAmount(c.amount)}`).join(', ')})` : 'Nothing to reverse'}
                        {repair.unissued ? ` · ${repair.unissued} paid with no card issued (stay in Suspense for review)` : ''}
                        {repair.errors.length ? ` · ${repair.errors.length} failed: ${repair.errors[0].error}` : ''}
                      </p>
                    )}
                    <div className="flex flex-wrap gap-2">
                      <Button size="sm" variant="outline" loading={busy === 'repair' && !repair} disabled={!!busy} onClick={() => void runRepair(false)}>Check</Button>
                      {repair && !repair.apply && repair.toReverse > 0 && (
                        <Button size="sm" loading={busy === 'repair'} disabled={!!busy} onClick={() => void runRepair(true)}>Reverse {repair.toReverse} entr{repair.toReverse === 1 ? 'y' : 'ies'}</Button>
                      )}
                    </div>
                  </div>
                </Card>
              )}
              {canApprove && (
                <Card title="Re-read Stripe">
                  <div className="px-4 py-3 flex flex-wrap items-end gap-3">
                    <DateField label="From" value={from} onChange={setFrom} />
                    <Button variant="outline" loading={busy === 'backfill'} disabled={!!busy || !status.configured} onClick={() => void sync(true)}>Sync from this day</Button>
                    <p className="m-0 basis-full text-[12px] text-slate">Safe to repeat: a Stripe transaction is never posted twice. Nothing before {status.booksStart} is posted.</p>
                  </div>
                </Card>
              )}
            </div>
          </>
        )}
      </div>
    </>
  );
}

function Reconciliation({ data }: { data: StripeReconciliation }) {
  return (
    <Card title="Books vs Stripe">
      {data.stripeError && <p className="m-0 px-4 pt-3 text-[13px] text-error">Stripe balance unavailable: {data.stripeError}</p>}
      <div className="overflow-x-auto">
        <table className="w-full text-[13px] min-w-[640px]">
          <thead><tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-bone">
            <th className="px-4 py-2.5 font-semibold">Currency</th><th className="px-4 py-2.5 font-semibold text-right">Stripe clearing (books)</th>
            <th className="px-4 py-2.5 font-semibold text-right">Stripe available</th><th className="px-4 py-2.5 font-semibold text-right">Stripe pending</th><th className="px-4 py-2.5 font-semibold text-right">Difference</th>
          </tr></thead>
          <tbody>
            {data.rows.length === 0 && <tr><td colSpan={5} className="px-4 py-4 text-slate">Nothing booked to Stripe clearing yet.</td></tr>}
            {data.rows.map(r => (
              <tr key={r.currency} className="border-b border-bone last:border-0">
                <td className="px-4 py-2.5 font-semibold text-carbon">{r.currency}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{fmtAmount(r.books)}{r.currency !== 'PKR' && <span className="block text-[11.5px] text-slate">PKR {fmtAmount(r.booksPkr)}</span>}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{fmtAmount(r.stripeAvailable)}</td>
                <td className="px-4 py-2.5 text-right tabular-nums">{fmtAmount(r.stripePending)}</td>
                <td className={clsx('px-4 py-2.5 text-right tabular-nums font-semibold', r.difference && Math.abs(r.difference) >= 1 ? 'text-warning-text' : 'text-success-text')}>{fmtAmount(r.difference)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="m-0 px-4 py-3 text-[12px] text-slate border-t border-bone">
        Usual reasons for a difference: card payments for orders that aren't completed yet (Stripe has the money, the sale posts when the order completes), exchange-rate rounding, and items waiting for review.
        Suspense from Stripe: <strong className="text-carbon">PKR {fmtAmount(data.suspensePkr)}</strong>. <Link to="/admin/accounting/reports/general-ledger?account=1990" className="text-brand-royal">Open Suspense ledger</Link>
      </p>
      {data.review.length > 0 && (
        <div className="border-t border-bone">
          <p className="m-0 px-4 pt-3 text-[12.5px] font-semibold text-carbon">To review ({data.review.length})</p>
          <ul className="m-0 p-0 list-none">
            {data.review.slice(0, 20).map(t => (
              <li key={t.btxId} className="flex items-start justify-between gap-3 px-4 py-2 border-b border-bone last:border-0 text-[12.5px]">
                <span className="min-w-0">
                  <span className="text-carbon">{t.classification ? CLASSIFICATION_LABEL[t.classification] ?? t.classification : t.type.replace(/_/g, ' ')}</span>
                  <span className="block text-slate">{fmtDay(t.created)} · <span className="font-mono">{t.btxId}</span>{t.reason ? ` · ${t.reason}` : ''}</span>
                </span>
                <span className="flex items-center gap-2 tabular-nums shrink-0">{money(t.amount, t.currency)} <BtxPill status={t.status} /></span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Card>
  );
}

function TransactionsCard() {
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: StripeBtx[]; total: number; limit: number } | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let alive = true;
    apiStripeTransactions({ status: status || undefined, page, limit: 25 })
      .then(r => { if (alive) { setData(r.data); setError(''); } })
      .catch(e => { if (alive) setError(errMsg(e, 'Could not load transactions.')); });
    return () => { alive = false; };
  }, [status, page]);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  return (
    <Card title="Stripe transactions" actions={
      <Select aria-label="Filter by status" value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>
        <option value="">All</option><option value="posted">Posted</option><option value="skipped">Already in books</option><option value="error">Failed</option><option value="pending">Waiting</option>
      </Select>
    }>
      {error && <div className="px-4 py-3"><ErrorBox message={error} /></div>}
      {!data && !error && <div className="p-4"><SkeletonBox className="h-24 w-full" /></div>}
      {data && (
        <>
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] min-w-[720px]">
              <thead><tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-bone">
                <th className="px-4 py-2.5 font-semibold">Date</th><th className="px-4 py-2.5 font-semibold">Type</th><th className="px-4 py-2.5 font-semibold text-right">Amount</th>
                <th className="px-4 py-2.5 font-semibold text-right">Stripe fee</th><th className="px-4 py-2.5 font-semibold">Status</th>
              </tr></thead>
              <tbody>
                {data.items.length === 0 && <tr><td colSpan={5} className="px-4 py-4 text-slate">Nothing here yet.</td></tr>}
                {data.items.map(t => (
                  <tr key={t.btxId} className="border-b border-bone last:border-0 align-top">
                    <td className="px-4 py-2.5 whitespace-nowrap">{fmtDay(t.created)}</td>
                    <td className="px-4 py-2.5">
                      <span className="text-carbon">{t.type.replace(/_/g, ' ')}</span>
                      {t.classification && <span className="block text-[11.5px] text-slate">{CLASSIFICATION_LABEL[t.classification] ?? t.classification}</span>}
                      {t.reason && <span className="block text-[11.5px] text-slate">{t.reason}</span>}
                    </td>
                    <td className="px-4 py-2.5 text-right tabular-nums whitespace-nowrap">{money(t.amount, t.currency)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums text-slate">{t.fee ? fmtAmount(t.fee) : '—'}</td>
                    <td className="px-4 py-2.5">{t.journalId ? <Link to={`/admin/accounting/journals?open=${t.journalId}`} className="no-underline"><BtxPill status={t.status} /></Link> : <BtxPill status={t.status} />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <div className="flex items-center justify-end gap-2 px-4 py-2.5 border-t border-bone text-[12.5px] text-slate">
              <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
              <span>Page {page} of {pages}</span>
              <Button size="sm" variant="ghost" disabled={page >= pages} onClick={() => setPage(p => p + 1)}>Next</Button>
            </div>
          )}
        </>
      )}
    </Card>
  );
}

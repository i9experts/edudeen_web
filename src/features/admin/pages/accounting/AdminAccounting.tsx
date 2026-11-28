import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Calculator, RefreshCw } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { AdminPageHeader } from '@/components/comman/ui/AdminPageHeader';
import { Button } from '@/components/comman/ui/Button';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { apiAcctSummary, fmtAmount, type AcctSummary } from '@/api/services/accounting';
import { Card, ErrorBox, Tile } from './acctShared';
import { errMsg } from './acctUtils';

const LINKS = [
  { to: '/admin/accounting/reports/profit-loss', label: 'Profit & loss' },
  { to: '/admin/accounting/reports/balance-sheet', label: 'Balance sheet' },
  { to: '/admin/accounting/reports/trial-balance', label: 'Trial balance' },
  { to: '/admin/accounting/reports/general-ledger', label: 'General ledger' },
  { to: '/admin/accounting/reports/party-ledger', label: 'Customer & seller ledgers' },
  { to: '/admin/accounting/reports/aging', label: 'Receivables & payables aging' },
  { to: '/admin/accounting/reports/payouts', label: 'Payouts' },
  { to: '/admin/accounting/reports/subscribers', label: 'Subscribers' },
];

/** Accounting home: cash position, this month and year to date, and what is waiting for approval. */
export function AdminAccounting() {
  usePageTitle('Accounting');
  const [data, setData] = useState<AcctSummary | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    apiAcctSummary().then(r => { setData(r.data); setError(''); }).catch(e => setError(errMsg(e, 'Could not load the books.')));
  }, []);
  useEffect(load, [load]);

  return (
    <>
      <AdminPageHeader title="Accounting" subtitle={data ? `Company books in PKR · FY ${data.fiscalYear} (July–June)` : 'Company books in PKR · fiscal year July–June'} icon={<Calculator size={18} />}
        actions={<Button size="sm" variant="ghost" icon={<RefreshCw size={13} />} onClick={load}>Refresh</Button>} />
      <div className="px-4 sm:px-7 py-5 flex flex-col gap-4">
        {error && <ErrorBox message={error} onRetry={load} />}
        {!data && !error && <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{[0, 1, 2, 3].map(i => <SkeletonBox key={i} className="h-20" />)}</div>}
        {data && (
          <>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <Tile label="Cash, bank & clearing" value={fmtAmount(data.cashTotal)} sub="PKR, all cash-like accounts" />
              <Tile label={`Net profit · ${data.period}`} value={fmtAmount(data.month.net)} tone={data.month.net < 0 ? 'bad' : 'good'} sub={`Income ${fmtAmount(data.month.income)} · Expenses ${fmtAmount(data.month.expenses)}`} />
              <Tile label={`Net profit · FY ${data.fiscalYear} to date`} value={fmtAmount(data.fiscalYearToDate.net)} tone={data.fiscalYearToDate.net < 0 ? 'bad' : 'good'} sub={`Income ${fmtAmount(data.fiscalYearToDate.income)}`} />
              <Tile label="Owed to sellers" value={fmtAmount(data.sellerPayables)} sub={data.payoutsInTransit ? `+ ${fmtAmount(data.payoutsInTransit)} payouts in transit` : 'Seller payables'} />
            </div>
            {(data.pendingApprovals > 0 || data.drafts > 0) && (
              <div className="rounded-lg border border-warning-border bg-warning-bg px-4 py-3 text-[13px] text-warning-text flex flex-wrap gap-x-4 gap-y-1">
                {data.pendingApprovals > 0 && <Link to="/admin/accounting/journals?status=submitted" className="font-semibold text-warning-text">{data.pendingApprovals} journal {data.pendingApprovals === 1 ? 'entry is' : 'entries are'} waiting for approval →</Link>}
                {data.drafts > 0 && <Link to="/admin/accounting/journals?status=draft" className="text-warning-text">{data.drafts} draft{data.drafts === 1 ? '' : 's'}</Link>}
              </div>
            )}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Card title="Cash and bank balances (PKR)">
                {data.cash.length === 0 ? <p className="m-0 px-4 py-6 text-[13px] text-slate">Nothing posted yet. Enter the opening balances to start.</p> : (
                  <ul className="m-0 p-0 list-none">
                    {data.cash.map(c => (
                      <li key={c.code} className="flex items-center justify-between px-4 py-2.5 border-b border-bone last:border-0 text-[13px]">
                        <Link to={`/admin/accounting/reports/general-ledger?account=${c.code}`} className="text-carbon no-underline hover:underline">{c.code} · {c.name}</Link>
                        <span className="tabular-nums font-semibold">{fmtAmount(c.balance)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
              <Card title="Reports">
                <ul className="m-0 p-0 list-none grid grid-cols-1 sm:grid-cols-2">
                  {LINKS.map(l => <li key={l.to}><Link to={l.to} className="block px-4 py-2.5 text-[13px] text-brand-royal no-underline hover:bg-fog">{l.label} →</Link></li>)}
                </ul>
              </Card>
            </div>
            <p className="m-0 text-[12px] text-slate leading-relaxed">
              Sales, commissions, refunds, seller payouts, plan and Premium payments post automatically every 15 minutes (see <Link to="/admin/accounting/posting" className="text-brand-royal">Posting status</Link>).
              Rent, bills, bank settlements, loans and capital are entered as journal entries and approved before they post.
            </p>
          </>
        )}
      </div>
    </>
  );
}

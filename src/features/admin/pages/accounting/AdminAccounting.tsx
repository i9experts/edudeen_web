import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Calculator, Download, Mail, RefreshCw } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { AdminPageHeader } from '@/components/comman/ui/AdminPageHeader';
import { Button } from '@/components/comman/ui/Button';
import { Input, Textarea } from '@/components/comman/ui/Input';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { DonutChart, LineChart } from '@/components/comman/charts';
import { COLORS } from '@/constants/tokens';
import { useToast } from '@/contexts/ToastContext';
import {
  apiAcctDashboard, apiAcctSettings, apiDownloadFinancePack, apiSaveAcctSettings, fmtAmount, fmtDay, type AcctDashboard, type AcctSettings,
} from '@/api/services/accounting';
import { Card, ErrorBox, Tile } from './acctShared';
import { errMsg, useAcctRights } from './acctUtils';

const LINKS = [
  { to: '/admin/accounting/reports/profit-loss', label: 'Profit & loss' },
  { to: '/admin/accounting/reports/balance-sheet', label: 'Balance sheet' },
  { to: '/admin/accounting/reports/trial-balance', label: 'Trial balance' },
  { to: '/admin/accounting/reports/general-ledger', label: 'General ledger' },
  { to: '/admin/accounting/reports/party-ledger', label: 'Customer & seller ledgers' },
  { to: '/admin/accounting/reports/aging', label: 'Receivables & payables aging' },
  { to: '/admin/accounting/reports/payouts', label: 'Payouts' },
  { to: '/admin/accounting/reports/subscribers', label: 'Subscribers' },
  { to: '/admin/accounting/reports/gift-cards', label: 'Gift cards' },
  { to: '/admin/accounting/courier-invoices?tab=pnl', label: 'Shipping P&L' },
];

const SOURCE_LABEL: Record<string, string> = {
  seller_tx: 'Seller transactions', payout_completed: 'Payouts paid', platform_plan_invoice: 'Plan invoices', platform_plan_refund: 'Plan refunds',
  addon_purchase: 'Add-ons', premium_payment: 'Premium payments', depreciation: 'Depreciation',
  gift_card_tx: 'Gift cards', gift_card_breakage: 'Gift card expiry', platform_shipping: 'Shipping income',
  rider_cod: 'Rider COD', rider_handover: 'Rider handovers',
};

const prevMonth = () => { const d = new Date(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 7); };
const short = (period: string) => new Date(`${period}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'short', timeZone: 'UTC' });
const compact = (v: number) => { const a = Math.abs(v); const s = a >= 1e6 ? `${(a / 1e6).toFixed(1)}M` : a >= 1e3 ? `${Math.round(a / 1e3)}k` : String(Math.round(a)); return v < 0 ? `-${s}` : s; };
const rs = (v: number) => `Rs ${fmtAmount(v)}`;

/** Finance dashboard: cash, revenue and profit, the year so far, what needs approval, alerts, and the monthly finance pack. */
export function AdminAccounting() {
  usePageTitle('Accounting');
  const [params] = useSearchParams();
  const [data, setData] = useState<AcctDashboard | null>(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback((refresh = false) => (
    apiAcctDashboard(refresh).then(r => { setData(r.data); setError(''); }).catch(e => setError(errMsg(e, 'Could not load the books.')))
  ), []);
  useEffect(() => { void load(); }, [load]);
  const refresh = () => { setRefreshing(true); void load(true).finally(() => setRefreshing(false)); };

  const payoutsWaiting = (data?.payoutsDue ?? []).reduce<Record<string, number>>((acc, p) => { acc[p.currency] = (acc[p.currency] ?? 0) + p.amount; return acc; }, {});
  const payoutsCount = (data?.payoutsDue ?? []).reduce((s, p) => s + p.count, 0);

  return (
    <>
      <AdminPageHeader title="Accounting" subtitle={data ? `Company books in PKR · FY ${data.fiscalYear} (July–June)` : 'Company books in PKR · fiscal year July–June'} icon={<Calculator size={18} />}
        actions={<Button size="sm" variant="ghost" icon={<RefreshCw size={13} />} loading={refreshing} onClick={refresh}>Refresh</Button>} />
      <div className="px-4 sm:px-7 py-5 flex flex-col gap-4">
        {error && <ErrorBox message={error} onRetry={refresh} />}
        {!data && !error && <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{Array.from({ length: 8 }, (_, i) => <SkeletonBox key={i} className="h-20" />)}</div>}
        {data && (
          <>
            <Alerts data={data} />
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <Tile label="Cash, bank & clearing" value={fmtAmount(data.cash.total)} sub="PKR, incl. COD with couriers" />
              <Tile label={`Revenue · ${data.period}`} value={fmtAmount(data.revenueMonth.total)}
                sub={`Commission ${fmtAmount((data.revenueMonth.lines.find(l => l.key === 'commission_self')?.amount ?? 0) + (data.revenueMonth.lines.find(l => l.key === 'commission_mou')?.amount ?? 0))} (MOU ${fmtAmount(data.revenueMonth.lines.find(l => l.key === 'commission_mou')?.amount ?? 0)})`} />
              <Tile label={`Net profit · ${data.period}`} value={fmtAmount(data.profit.month.net)} tone={data.profit.month.net < 0 ? 'bad' : 'good'} sub={`Expenses ${fmtAmount(data.profit.month.expenses)}`} />
              <Tile label={`Net profit · FY ${data.fiscalYear}`} value={fmtAmount(data.profit.fiscalYearToDate.net)} tone={data.profit.fiscalYearToDate.net < 0 ? 'bad' : 'good'} sub={`Income ${fmtAmount(data.profit.fiscalYearToDate.income)}`} />
              <Tile label={`Orders placed (GMV) · ${data.period}`} value={fmtAmount(data.gmvMonth.pkr)}
                sub={`${data.gmvMonth.orders} order${data.gmvMonth.orders === 1 ? '' : 's'}${data.gmvMonth.unconverted.length ? ` · not converted: ${data.gmvMonth.unconverted.join(', ')}` : ''}`} />
              <Tile label="Owed to sellers" value={fmtAmount(data.sellerPayables)} sub={data.payoutsInTransit ? `+ ${fmtAmount(data.payoutsInTransit)} payouts in transit` : 'Seller payables'} />
              <Tile label="Payouts waiting" value={Object.keys(payoutsWaiting).length ? Object.entries(payoutsWaiting).map(([c, a]) => `${c} ${fmtAmount(a)}`).join(' · ') : '0'} sub={`${payoutsCount} request${payoutsCount === 1 ? '' : 's'} pending or processing`} />
              <Tile label={`Payroll cost · ${data.period}`} value={fmtAmount(data.payrollCost.month)} sub={`FY to date ${fmtAmount(data.payrollCost.fiscalYearToDate)}`} />
            </div>
            {data.subscribers && (
              <p className="m-0 text-[13px] text-charcoal">
                <strong>{data.subscribers.sellerPlans}</strong> seller plan subscriber{data.subscribers.sellerPlans === 1 ? '' : 's'} · <strong>{data.subscribers.premiumMembers}</strong> Premium member{data.subscribers.premiumMembers === 1 ? '' : 's'} ·
                MRR <strong>USD {data.subscribers.mrrUSD.toFixed(2)}</strong>{data.subscribers.mrrPKR != null ? ` (≈ ${rs(data.subscribers.mrrPKR)})` : ''} · <Link to="/admin/accounting/reports/subscribers" className="text-brand-royal">Subscribers →</Link>
              </p>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              <div className="lg:col-span-2">
                <LineChart title={`Income and expenses · FY ${data.fiscalYear}`} subtitle="Posted entries by month, PKR"
                  data={data.series.map(s => ({ label: short(s.period), income: s.income, expenses: s.expenses }))}
                  lines={[{ dataKey: 'income', label: 'Income', color: COLORS.orange }, { dataKey: 'expenses', label: 'Expenses', color: COLORS.warning }]}
                  yTickFormatter={compact} tooltipFormatter={rs} height={220} />
              </div>
              <DonutChart title={`Revenue mix · FY ${data.fiscalYear}`} subtitle={`Total ${rs(data.revenueYear.total)}`} size={180}
                data={data.revenueYear.lines.filter(l => l.amount > 0).map(l => ({ label: l.label, value: Math.round(l.amount) }))} />
            </div>
            <LineChart title="Cash, bank & clearing at month end" subtitle="Opening balance plus every posted cash movement, PKR" showLegend={false}
              data={data.series.map(s => ({ label: short(s.period), cash: s.cash }))} lines={[{ dataKey: 'cash', label: 'Cash', color: COLORS.success }]}
              yTickFormatter={compact} tooltipFormatter={rs} height={180} />

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <Approvals data={data} />
              <Card title="Cash and bank balances (PKR)">
                {data.cash.accounts.length === 0 ? <p className="m-0 px-4 py-6 text-[13px] text-slate">Nothing posted yet. Enter the opening balances to start.</p> : (
                  <ul className="m-0 p-0 list-none">
                    {data.cash.accounts.map(c => (
                      <li key={c.code} className="flex items-center justify-between px-4 py-2.5 border-b border-bone last:border-0 text-[13px]">
                        <Link to={`/admin/accounting/reports/general-ledger?account=${c.code}`} className="text-carbon no-underline hover:underline">{c.code} · {c.name}</Link>
                        <span className="tabular-nums font-semibold">{fmtAmount(c.balance)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <FinancePack initialMonth={/^\d{4}-\d{2}$/.test(params.get('pack') ?? '') ? params.get('pack')! : prevMonth()} />
              <Card title="Reports">
                <ul className="m-0 p-0 list-none grid grid-cols-1 sm:grid-cols-2">
                  {LINKS.map(l => <li key={l.to}><Link to={l.to} className="block px-4 py-2.5 text-[13px] text-brand-royal no-underline hover:bg-fog">{l.label} →</Link></li>)}
                </ul>
                <p className="m-0 px-4 pb-3 text-[12px] text-slate">Every report exports to Excel, PDF or CSV from its page.</p>
              </Card>
            </div>
            <ShareSettings />
            <p className="m-0 text-[12px] text-slate leading-relaxed">
              Sales, commissions, refunds, seller payouts, plan and Premium payments post automatically every 15 minutes (see <Link to="/admin/accounting/posting" className="text-brand-royal">Posting status</Link>).
              Rent, bills, bank settlements, loans and capital are entered as journal entries and approved before they post. Figures refresh every 2 minutes.
            </p>
          </>
        )}
      </div>
    </>
  );
}

function Alerts({ data }: { data: AcctDashboard }) {
  const items: { key: string; node: ReactNode }[] = [];
  if (data.alerts.unverifiedTaxYears.length) items.push({ key: 'tax', node: <>Tax slabs for <strong>{data.alerts.unverifiedTaxYears.join(', ')}</strong> are not verified, so payroll can’t be approved. <Link to="/admin/payroll/tax" className="font-semibold text-warning-text underline">Tax settings</Link></> });
  for (const m of data.alerts.mou) items.push({ key: `mou-${m.storeId}`, node: <>MOU for <strong>{m.name}</strong> {m.status === 'expired' ? 'ended' : 'ends'} on {fmtDay(m.endDate)}. <Link to="/admin/stores" className="font-semibold text-warning-text underline">Stores</Link></> });
  if (data.alerts.codOverdue?.count) items.push({ key: 'cod', node: <><strong>{fmtAmount(data.alerts.codOverdue.amount)}</strong> PKR of cash on delivery ({data.alerts.codOverdue.count} parcel{data.alerts.codOverdue.count === 1 ? '' : 's'}) is still with couriers more than 15 days after delivery. <Link to="/admin/accounting/cod?tab=outstanding" className="font-semibold text-warning-text underline">Outstanding COD</Link></> });
  if (data.alerts.stripeReview) items.push({ key: 'stripe', node: <><strong>{data.alerts.stripeReview}</strong> Stripe transaction{data.alerts.stripeReview === 1 ? '' : 's'} failed to post or went to Suspense for review. <Link to="/admin/accounting/stripe" className="font-semibold text-warning-text underline">Stripe settlements</Link></> });
  const gc = data.alerts.giftCardMismatch ?? [];
  if (gc.length) items.push({ key: 'giftcards', node: <>Gift card balances and the books disagree ({gc.map(g => `${g.currency} ${fmtAmount(g.difference)}`).join(', ')}). <Link to="/admin/accounting/reports/gift-cards" className="font-semibold text-warning-text underline">Gift card liability</Link></> });
  const sco = data.alerts.sellerCreditOverdue;
  if (sco && sco.stores > 0) items.push({ key: 'seller-credit', node: <>Seller credit overdue: <strong>{sco.byCurrency.map(c => `${c.currency} ${c.amount.toLocaleString()}`).join(', ')}</strong> owed to {sco.stores} seller{sco.stores === 1 ? '' : 's'} for picked-up goods, past their credit terms. <Link to="/admin/seller-credit" className="font-semibold text-warning-text underline">Seller credit</Link></> });
  if (data.alerts.shippingUncosted) items.push({ key: 'ship-cost', node: <><strong>{data.alerts.shippingUncosted}</strong> parcel{data.alerts.shippingUncosted === 1 ? '' : 's'} Edudeen shipped more than 30 days ago {data.alerts.shippingUncosted === 1 ? 'has' : 'have'} no courier cost recorded yet. <Link to="/admin/accounting/courier-invoices?tab=pnl" className="font-semibold text-warning-text underline">Shipping P&amp;L</Link></> });
  if (data.alerts.giftCardUncreditedPkr) items.push({ key: 'giftcard-credit', node: <><strong>{fmtAmount(data.alerts.giftCardUncreditedPkr)}</strong> PKR of gift card payments spent at stores is not yet credited to the sellers. <Link to="/admin/accounting/gift-card-settlements" className="font-semibold text-warning-text underline">Gift card settlements</Link></> });
  const st = data.alerts.statutory;
  if (st?.overdue.count) items.push({ key: 'stat-late', node: <><strong>{fmtAmount(st.overdue.amount)}</strong> PKR of tax / EOBI ({st.overdue.count} statement{st.overdue.count === 1 ? '' : 's'}) is <strong>overdue</strong>. <Link to="/admin/statutory-payments" className="font-semibold text-warning-text underline">Tax &amp; EOBI payments</Link></> });
  if (st?.dueSoon.count) items.push({ key: 'stat-soon', node: <><strong>{fmtAmount(st.dueSoon.amount)}</strong> PKR of tax / EOBI ({st.dueSoon.count} statement{st.dueSoon.count === 1 ? '' : 's'}) is due within 5 days. <Link to="/admin/statutory-payments" className="font-semibold text-warning-text underline">Tax &amp; EOBI payments</Link></> });
  if (data.postingErrors?.count) items.push({ key: 'posting', node: <><strong>{data.postingErrors.count}</strong> record{data.postingErrors.count === 1 ? '' : 's'} could not be posted automatically ({[...new Set(data.postingErrors.latest.map(e => SOURCE_LABEL[e.source] ?? e.source))].join(', ')}). <Link to="/admin/accounting/posting" className="font-semibold text-warning-text underline">Posting status</Link></> });
  if (!items.length) return null;
  return (
    <div role="alert" className="flex flex-col gap-1.5 rounded-lg border border-warning-border bg-warning-bg px-4 py-3 text-[13px] text-warning-text">
      {items.map(i => <p key={i.key} className="m-0 flex items-start gap-2"><AlertTriangle size={14} className="shrink-0 mt-0.5" /><span>{i.node}</span></p>)}
    </div>
  );
}

function Approvals({ data }: { data: AcctDashboard }) {
  const a = data.approvals;
  const rows: { key: string; label: string; to: string; count: number }[] = [
    { key: 'journals', label: 'Journal entries waiting for approval', to: '/admin/accounting/journals?status=submitted', count: a.journals.count },
  ];
  if (a.payrollRuns) rows.push({ key: 'runs', label: `Payroll runs submitted${a.payrollRuns.length ? ` (${a.payrollRuns.map(r => r.month).join(', ')})` : ''}`, to: '/admin/payroll', count: a.payrollRuns.length });
  if (a.advances != null) rows.push({ key: 'adv', label: 'Staff advances to approve', to: '/admin/payroll/advances', count: a.advances });
  if (a.claims != null) rows.push({ key: 'claims', label: 'Claims waiting', to: '/admin/payroll/claims', count: a.claims });
  if (a.statutoryPayments != null) rows.push({ key: 'stat', label: 'Tax / EOBI payments waiting for approval', to: '/admin/statutory-payments?status=submitted', count: a.statutoryPayments });
  if (a.codRemittances != null) rows.push({ key: 'cod', label: 'COD remittances waiting for approval', to: '/admin/accounting/cod?status=submitted', count: a.codRemittances });
  if (a.courierInvoices != null) rows.push({ key: 'cinv', label: 'Courier invoices waiting for approval', to: '/admin/accounting/courier-invoices?status=submitted', count: a.courierInvoices });
  if (a.courierInvoicePayments != null) rows.push({ key: 'cpay', label: 'Courier invoice payments waiting for approval', to: '/admin/accounting/courier-invoices?payment=pending', count: a.courierInvoicePayments });
  return (
    <Card title="Needs approval">
      <ul className="m-0 p-0 list-none">
        {rows.map(r => (
          <li key={r.key} className="flex items-center justify-between gap-3 px-4 py-2.5 border-b border-bone last:border-0 text-[13px]">
            <Link to={r.to} className="text-carbon no-underline hover:underline">{r.label}</Link>
            <span className={r.count ? 'inline-flex rounded-full px-2 py-0.5 text-[11.5px] font-semibold bg-warning-bg text-warning-text' : 'text-slate'}>{r.count}</span>
          </li>
        ))}
        {a.journals.latest.map(j => (
          <li key={j.id} className="px-4 py-2 border-b border-bone last:border-0 text-[12.5px] text-slate flex items-center justify-between gap-3">
            <span className="truncate">{fmtDay(j.date)} · {j.memo || j.number}</span>
            {j.total != null && <span className="tabular-nums">{fmtAmount(j.total)}</span>}
          </li>
        ))}
      </ul>
    </Card>
  );
}

function FinancePack({ initialMonth }: { initialMonth: string }) {
  const toast = useToast();
  const [month, setMonth] = useState(initialMonth);
  const [busy, setBusy] = useState(false);
  const download = async () => {
    setBusy(true);
    try { await apiDownloadFinancePack(month); } catch (e) { toast.error(errMsg(e, 'Could not build the finance pack.')); } finally { setBusy(false); }
  };
  return (
    <Card title="Monthly finance pack">
      <div className="px-4 py-3 flex flex-col gap-3">
        <p className="m-0 text-[13px] text-slate">One zip of Excel files for the month: profit & loss, balance sheet, trial balance, general ledger (all accounts), seller ledger, payouts and subscribers. Share it with your accountant or auditor.</p>
        <div className="flex items-end gap-2 flex-wrap">
          <div className="w-44"><Input label="Month" type="month" value={month} max={new Date().toISOString().slice(0, 7)} onChange={e => setMonth(e.target.value)} /></div>
          <Button icon={<Download size={14} />} loading={busy} disabled={!/^\d{4}-\d{2}$/.test(month)} onClick={() => void download()}>Download pack</Button>
        </div>
      </div>
    </Card>
  );
}

/** Who gets the "finance pack is ready" e-mail on the 3rd of each month (a sign-in link only, never the statements). */
function ShareSettings() {
  const toast = useToast();
  const { canApprove } = useAcctRights();
  const [s, setS] = useState<AcctSettings | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [recipients, setRecipients] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let alive = true;
    apiAcctSettings().then(r => { if (!alive) return; setS(r.data); setEnabled(r.data.financePackEmailEnabled); setRecipients(r.data.financePackRecipients.join(', ')); }).catch(() => undefined);
    return () => { alive = false; };
  }, []);
  if (!s) return null;
  const save = async () => {
    setSaving(true);
    try {
      const list = recipients.split(/[\s,;]+/).map(x => x.trim()).filter(Boolean);
      const r = await apiSaveAcctSettings({ financePackEmailEnabled: enabled, financePackRecipients: list });
      setS(r.data); setRecipients(r.data.financePackRecipients.join(', ')); toast.success('Saved.');
    } catch (e) { toast.error(errMsg(e, 'Could not save.')); } finally { setSaving(false); }
  };
  return (
    <Card title={<span className="inline-flex items-center gap-2"><Mail size={14} /> Monthly e-mail to the finance team</span>}>
      <div className="px-4 py-3 flex flex-col gap-3 text-[13px]">
        <p className="m-0 text-slate">On the 3rd of each month the people below get an e-mail that last month’s pack is ready, with a sign-in link. The statements are never attached: they need an admin account with accounting access to download it.{s.financePackLastSent ? ` Last sent for ${s.financePackLastSent}.` : ''}</p>
        <label className="inline-flex items-center gap-2 cursor-pointer">
          <input type="checkbox" checked={enabled} disabled={!canApprove} onChange={e => setEnabled(e.target.checked)} className="size-4 accent-brand-orange" />
          Send the monthly e-mail
        </label>
        <Textarea label="Recipients (comma separated, up to 10)" rows={2} value={recipients} disabled={!canApprove} onChange={e => setRecipients(e.target.value)} placeholder="accounts@yourfirm.com, cfo@edudeen.com" />
        {canApprove ? <Button className="self-start" size="sm" loading={saving} onClick={() => void save()}>Save</Button> : <p className="m-0 text-[12px] text-slate">Only an accounting approver can change this.</p>}
      </div>
    </Card>
  );
}

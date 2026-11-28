import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { clsx } from 'clsx';
import { FileBarChart } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { AdminPageHeader } from '@/components/comman/ui/AdminPageHeader';
import { Select } from '@/components/comman/ui/Input';
import { TabBar } from '@/components/comman/ui/TabBar';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { PARTY_TYPES, REPORTS, apiAcctReport, fmtAmount, fmtDay, todayStr, type ReportId } from '@/api/services/accounting';
import { AccountSelect, DateField, ErrorBox, ExportButtons, Tile } from './acctShared';
import { errMsg } from './acctUtils';

const fyStart = () => { const d = new Date(); const y = d.getUTCMonth() + 1 >= 7 ? d.getUTCFullYear() : d.getUTCFullYear() - 1; return `${y}-07-01`; };
const isReport = (s: string | undefined): s is ReportId => !!s && REPORTS.some(r => r.id === s);

/** All accounting reports: filters live in the URL so a report can be bookmarked or shared with the finance team. */
export function AdminAcctReports() {
  const { name } = useParams();
  const navigate = useNavigate();
  const report: ReportId = isReport(name) ? name : 'profit-loss';
  usePageTitle(REPORTS.find(r => r.id === report)?.label ?? 'Reports');
  const [sp, setSp] = useSearchParams();
  const get = (k: string, d = '') => sp.get(k) ?? d;
  const set = (k: string, v: string) => { const n = new URLSearchParams(sp); if (v) n.set(k, v); else n.delete(k); setSp(n, { replace: true }); };

  const params = useMemo(() => {
    switch (report) {
      case 'profit-loss': return { from: get('from', fyStart()), to: get('to', todayStr()), byMonth: get('byMonth') === '1' ? 'true' : undefined };
      case 'balance-sheet': case 'trial-balance': return { asOf: get('asOf', todayStr()) };
      case 'general-ledger': return { account: get('account', '1010'), from: get('from', '2026-07-01'), to: get('to', todayStr()) };
      case 'party-ledger': return { partyType: get('partyType', 'seller'), partyId: get('partyId') || undefined, from: get('from', '2026-07-01'), to: get('to', todayStr()) };
      case 'aging': return { kind: get('kind', 'payables'), asOf: get('asOf', todayStr()) };
      case 'payouts': return { from: get('from', fyStart()), to: get('to', todayStr()), status: get('status') || undefined };
      default: return {};
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `sp` covers every get()
  }, [report, sp]);

  const [data, setData] = useState<{ key: string; value: unknown } | null>(null);
  const [error, setError] = useState('');
  const key = `${report}:${JSON.stringify(params)}`;
  useEffect(() => {
    let alive = true;
    apiAcctReport(report, params)
      .then(r => { if (alive) { setData({ key, value: r.data }); setError(''); } })
      .catch(e => { if (alive) setError(errMsg(e, 'Could not load the report.')); });
    return () => { alive = false; };
  }, [report, params, key]);
  const loading = data?.key !== key;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- each report renderer knows its own shape
  const d = data?.value as any;

  return (
    <>
      <AdminPageHeader title="Accounting reports" subtitle="Amounts in PKR. Export any report to Excel, PDF or CSV for the finance team." icon={<FileBarChart size={18} />}
        actions={<ExportButtons name={report} params={params} />} />
      <div className="px-4 sm:px-7 py-5 flex flex-col gap-4">
        <TabBar tabs={REPORTS.map(r => ({ id: r.id, label: r.label }))} active={report} onChange={id => navigate(`/admin/accounting/reports/${id}`)} />
        <div className="flex flex-wrap items-end gap-3">
          {(report === 'profit-loss' || report === 'general-ledger' || report === 'party-ledger' || report === 'payouts') && <>
            <DateField label="From" value={String((params as Record<string, unknown>).from ?? '')} onChange={v => set('from', v)} />
            <DateField label="To" value={String((params as Record<string, unknown>).to ?? '')} onChange={v => set('to', v)} />
          </>}
          {(report === 'balance-sheet' || report === 'trial-balance' || report === 'aging') && <DateField label="As of" value={get('asOf', todayStr())} onChange={v => set('asOf', v)} />}
          {report === 'profit-loss' && <label className="flex items-center gap-2 text-[13px] text-graphite cursor-pointer h-[38px]"><input type="checkbox" checked={get('byMonth') === '1'} onChange={e => set('byMonth', e.target.checked ? '1' : '')} /> Month by month</label>}
          {report === 'general-ledger' && <div className="min-w-[280px]"><AccountSelect label="Account" includeInactive value={get('account', '1010')} onChange={c => set('account', c)} /></div>}
          {report === 'party-ledger' && <div className="w-[200px]"><Select label="Ledger" value={get('partyType', 'seller')} onChange={e => { const n = new URLSearchParams(sp); n.set('partyType', e.target.value); n.delete('partyId'); setSp(n, { replace: true }); }}>
            {PARTY_TYPES.map(p => <option key={p.value} value={p.value}>{p.label}</option>)}
          </Select></div>}
          {report === 'aging' && <div className="w-[200px]"><Select label="Show" value={get('kind', 'payables')} onChange={e => set('kind', e.target.value)}><option value="payables">Payables (sellers, vendors)</option><option value="receivables">Receivables</option></Select></div>}
          {report === 'payouts' && <div className="w-[180px]"><Select label="Status" value={get('status')} onChange={e => set('status', e.target.value)}><option value="">All</option><option value="pending">Pending</option><option value="processing">Processing</option><option value="completed">Completed</option><option value="failed">Failed</option></Select></div>}
        </div>
        {error && <ErrorBox message={error} />}
        {!d && !error && <SkeletonBox className="h-64 w-full" />}
        {d && <div className={clsx(loading && 'opacity-60')}>{renderReport(report, d, params as Record<string, string | undefined>, set)}</div>}
      </div>
    </>
  );
}

// ── Renderers ───────────────────────────────────────────────────────────────
const Th = ({ children, right }: { children?: ReactNode; right?: boolean }) => <th className={clsx('px-3 py-2.5 font-semibold', right && 'text-right')}>{children}</th>;
const Td = ({ children, right, bold, muted }: { children?: ReactNode; right?: boolean; bold?: boolean; muted?: boolean }) => (
  <td className={clsx('px-3 py-2', right && 'text-right tabular-nums whitespace-nowrap', bold && 'font-semibold', muted && 'text-slate')}>{children}</td>
);
function Table({ head, children, min = 560 }: { head: ReactNode; children: ReactNode; min?: number }) {
  return (
    <div className="rounded-xl border border-bone bg-white overflow-x-auto">
      <table className="w-full text-[13px]" style={{ minWidth: min }}>
        <thead><tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-bone">{head}</tr></thead>
        <tbody className="[&>tr]:border-b [&>tr]:border-bone [&>tr:last-child]:border-0">{children}</tbody>
      </table>
    </div>
  );
}
const glLink = (code: string, label: ReactNode) => <Link to={`/admin/accounting/reports/general-ledger?account=${code}`} className="text-carbon no-underline hover:underline">{label}</Link>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- report payloads are typed on the server; rendered defensively here
function renderReport(report: ReportId, d: any, p: Record<string, string | undefined>, set: (k: string, v: string) => void): ReactNode {
  switch (report) {
    case 'profit-loss': {
      const prev = d.previous?.byCode ?? {};
      const section = (title: string, lines: { code: string; name: string; amount: number }[], total: number, prevTotal: number | null) => (<>
        <tr className="bg-cream/60"><Td bold>{title}</Td><Td /><Td /></tr>
        {lines.map(l => <tr key={l.code}><Td>{glLink(l.code, `${l.code} · ${l.name}`)}</Td><Td right>{fmtAmount(l.amount)}</Td><Td right muted>{d.previous ? fmtAmount(prev[l.code] ?? 0) : ''}</Td></tr>)}
        <tr><Td bold>Total {title.toLowerCase()}</Td><Td right bold>{fmtAmount(total)}</Td><Td right muted>{prevTotal == null ? '' : fmtAmount(prevTotal)}</Td></tr>
      </>);
      return (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Tile label="Income" value={fmtAmount(d.totalIncome)} />
            <Tile label="Expenses" value={fmtAmount(d.totalExpenses)} />
            <Tile label="Net profit" value={fmtAmount(d.netProfit)} tone={d.netProfit < 0 ? 'bad' : 'good'} sub={d.previous ? `Previous period ${fmtAmount(d.previous.netProfit)}` : undefined} />
          </div>
          <Table head={<><Th>Account</Th><Th right>{fmtDay(d.from)} – {fmtDay(d.to)}</Th><Th right>Previous period</Th></>}>
            {section('Income', d.income, d.totalIncome, d.previous?.totalIncome ?? null)}
            {section('Expenses', d.expenses, d.totalExpenses, d.previous?.totalExpenses ?? null)}
            <tr className="bg-cream/60"><Td bold>Net profit</Td><Td right bold>{fmtAmount(d.netProfit)}</Td><Td right muted>{d.previous ? fmtAmount(d.previous.netProfit) : ''}</Td></tr>
          </Table>
          {d.months && <Table head={<><Th>Month</Th><Th right>Income</Th><Th right>Expenses</Th><Th right>Net</Th></>}>
            {d.months.map((m: { period: string; income: number; expenses: number; net: number }) => <tr key={m.period}><Td>{m.period}</Td><Td right>{fmtAmount(m.income)}</Td><Td right>{fmtAmount(m.expenses)}</Td><Td right bold>{fmtAmount(m.net)}</Td></tr>)}
          </Table>}
        </div>
      );
    }
    case 'balance-sheet': {
      const sec = (title: string, lines: { code: string; name: string; amount: number }[], total: number) => (<>
        <tr className="bg-cream/60"><Td bold>{title}</Td><Td /></tr>
        {lines.map(l => <tr key={`${title}${l.code}`}><Td>{l.code === '3200' || l.code === '3100' ? `${l.code} · ${l.name}` : glLink(l.code, `${l.code} · ${l.name}`)}</Td><Td right>{fmtAmount(l.amount)}</Td></tr>)}
        <tr><Td bold>Total {title.toLowerCase()}</Td><Td right bold>{fmtAmount(total)}</Td></tr>
      </>);
      return (
        <div className="flex flex-col gap-3">
          {!d.balanced && <ErrorBox message="Assets do not equal liabilities plus equity. Check for unposted opening balances or journal errors." />}
          <Table head={<><Th>As of {fmtDay(d.asOf)} · FY {d.fiscalYear}</Th><Th right>PKR</Th></>}>
            {sec('Assets', d.assets, d.totalAssets)}
            {sec('Liabilities', d.liabilities, d.totalLiabilities)}
            {sec('Equity', d.equity, d.totalEquity)}
            <tr className="bg-cream/60"><Td bold>Liabilities + equity</Td><Td right bold>{fmtAmount(d.totalLiabilities + d.totalEquity)}</Td></tr>
          </Table>
        </div>
      );
    }
    case 'trial-balance':
      return (
        <div className="flex flex-col gap-3">
          {!d.balanced && <ErrorBox message="The trial balance does not balance." />}
          <Table head={<><Th>Account</Th><Th>Type</Th><Th right>Debit</Th><Th right>Credit</Th></>}>
            {d.items.map((r: { code: string; name: string; type: string; debit: number; credit: number }) => <tr key={r.code}><Td>{glLink(r.code, `${r.code} · ${r.name}`)}</Td><Td muted>{r.type}</Td><Td right>{r.debit ? fmtAmount(r.debit) : ''}</Td><Td right>{r.credit ? fmtAmount(r.credit) : ''}</Td></tr>)}
            <tr className="bg-cream/60"><Td bold>Total</Td><Td /><Td right bold>{fmtAmount(d.totalDebit)}</Td><Td right bold>{fmtAmount(d.totalCredit)}</Td></tr>
          </Table>
        </div>
      );
    case 'general-ledger':
      return (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <Tile label="Opening" value={fmtAmount(d.opening)} /><Tile label="Debits" value={fmtAmount(d.debit)} /><Tile label="Credits" value={fmtAmount(d.credit)} /><Tile label="Closing" value={fmtAmount(d.closing)} />
          </div>
          <Table min={760} head={<><Th>Date</Th><Th>Entry</Th><Th>Description</Th><Th>Party</Th><Th right>Debit</Th><Th right>Credit</Th><Th right>Balance</Th></>}>
            {d.lines.length === 0 && <tr><Td muted>No movements in this period.</Td></tr>}
            {d.lines.map((l: { journalId: string; number: string; date: string; memo: string; party: string | null; debit: number; credit: number; balance: number }, i: number) => (
              <tr key={`${l.journalId}${i}`}><Td>{fmtDay(l.date)}</Td><Td><span className="font-mono text-[12px]">{l.number}</span></Td><Td>{l.memo}</Td><Td muted>{l.party}</Td><Td right>{l.debit ? fmtAmount(l.debit) : ''}</Td><Td right>{l.credit ? fmtAmount(l.credit) : ''}</Td><Td right bold>{fmtAmount(l.balance)}</Td></tr>
            ))}
          </Table>
          {d.truncated && <p className="m-0 text-[12px] text-slate">Showing the first 5,000 lines. Narrow the dates or export.</p>}
        </div>
      );
    case 'party-ledger':
      if (p.partyId) {
        return (
          <div className="flex flex-col gap-3">
            <button type="button" onClick={() => set('partyId', '')} className="self-start text-[13px] text-brand-royal bg-transparent border-none cursor-pointer p-0">← All {p.partyType}s</button>
            <div className="grid grid-cols-2 gap-3"><Tile label={`${d.name ?? d.partyId} · opening`} value={fmtAmount(d.opening)} /><Tile label="Closing" value={fmtAmount(d.closing)} /></div>
            <Table min={720} head={<><Th>Date</Th><Th>Entry</Th><Th>Description</Th><Th>Reference</Th><Th right>Debit</Th><Th right>Credit</Th><Th right>Balance</Th></>}>
              {d.lines.map((l: { journalId: string; number: string; date: string; memo: string; ref: string | null; debit: number; credit: number; balance: number }, i: number) => (
                <tr key={`${l.journalId}${i}`}><Td>{fmtDay(l.date)}</Td><Td><span className="font-mono text-[12px]">{l.number}</span></Td><Td>{l.memo}</Td><Td muted>{l.ref}</Td><Td right>{l.debit ? fmtAmount(l.debit) : ''}</Td><Td right>{l.credit ? fmtAmount(l.credit) : ''}</Td><Td right bold>{fmtAmount(l.balance)}</Td></tr>
              ))}
            </Table>
          </div>
        );
      }
      return (
        <div className="flex flex-col gap-3">
          <p className="m-0 text-[12.5px] text-slate">Balance = {d.balanceMeaning}. Click a name for the full statement.</p>
          <Table head={<><Th>Name</Th><Th right>Opening</Th><Th right>Debit</Th><Th right>Credit</Th><Th right>Closing</Th></>}>
            {d.parties.length === 0 && <tr><Td muted>Nothing posted for this ledger yet.</Td></tr>}
            {d.parties.map((r: { partyId: string; name: string | null; opening: number; debit: number; credit: number; closing: number }) => (
              <tr key={r.partyId}><Td><button type="button" onClick={() => set('partyId', r.partyId)} className="text-carbon bg-transparent border-none p-0 cursor-pointer hover:underline text-left">{r.name ?? r.partyId}</button></Td>
                <Td right>{fmtAmount(r.opening)}</Td><Td right>{fmtAmount(r.debit)}</Td><Td right>{fmtAmount(r.credit)}</Td><Td right bold>{fmtAmount(r.closing)}</Td></tr>
            ))}
            {d.parties.length > 0 && <tr className="bg-cream/60"><Td bold>Total</Td><Td right bold>{fmtAmount(d.totals.opening)}</Td><Td right bold>{fmtAmount(d.totals.debit)}</Td><Td right bold>{fmtAmount(d.totals.credit)}</Td><Td right bold>{fmtAmount(d.totals.closing)}</Td></tr>}
          </Table>
        </div>
      );
    case 'aging':
      return (
        <Table min={720} head={<><Th>Party</Th><Th>Type</Th><Th right>0–30 days</Th><Th right>31–60</Th><Th right>61–90</Th><Th right>90+</Th><Th right>Total</Th></>}>
          {d.items.length === 0 && <tr><Td muted>Nothing outstanding.</Td></tr>}
          {d.items.map((r: { key: string; name: string | null; partyId: string; partyType: string; current: number; d31_60: number; d61_90: number; over90: number; total: number }) => (
            <tr key={r.key}><Td>{r.name ?? r.partyId}</Td><Td muted>{r.partyType}</Td><Td right>{fmtAmount(r.current)}</Td><Td right>{fmtAmount(r.d31_60)}</Td><Td right>{fmtAmount(r.d61_90)}</Td><Td right>{r.over90 ? <span className="text-error">{fmtAmount(r.over90)}</span> : fmtAmount(0)}</Td><Td right bold>{fmtAmount(r.total)}</Td></tr>
          ))}
          {d.items.length > 0 && <tr className="bg-cream/60"><Td bold>Total</Td><Td /><Td right bold>{fmtAmount(d.totals.current)}</Td><Td right bold>{fmtAmount(d.totals.d31_60)}</Td><Td right bold>{fmtAmount(d.totals.d61_90)}</Td><Td right bold>{fmtAmount(d.totals.over90)}</Td><Td right bold>{fmtAmount(d.totals.total)}</Td></tr>}
        </Table>
      );
    case 'payouts':
      return (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-3">
            {Object.entries(d.totals as Record<string, Record<string, number>>).map(([cur, byStatus]) => (
              <div key={cur} className="rounded-xl border border-bone bg-white px-4 py-3 text-[13px]"><p className="m-0 font-semibold">{cur}</p>{Object.entries(byStatus).map(([s, v]) => <p key={s} className="m-0 text-graphite">{s}: <span className="tabular-nums">{fmtAmount(v)}</span></p>)}</div>
            ))}
          </div>
          <Table min={720} head={<><Th>Requested</Th><Th>Store</Th><Th>Type</Th><Th>Method</Th><Th>Status</Th><Th right>Amount</Th></>}>
            {d.items.length === 0 && <tr><Td muted>No payouts in this period.</Td></tr>}
            {d.items.map((r: { id: string; date: string; store: string; managed: boolean; method: string | null; status: string; currency: string; amount: number }) => (
              <tr key={r.id}><Td>{fmtDay(r.date)}</Td><Td>{r.store}</Td><Td muted>{r.managed ? 'Managed' : 'Self'}</Td><Td muted>{r.method}</Td><Td>{r.status}</Td><Td right>{r.currency} {fmtAmount(r.amount)}</Td></tr>
            ))}
          </Table>
        </div>
      );
    case 'subscribers':
      return (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Tile label="Seller plan subscribers" value={d.sellerPlans.count} sub={`MRR USD ${fmtAmount(d.sellerPlans.mrrUSD)}`} />
            <Tile label="Premium members" value={d.premium.members} sub={`MRR USD ${fmtAmount(d.premium.mrrUSD)}`} />
            <Tile label="Total MRR" value={`USD ${fmtAmount(d.totalMrrUSD)}`} sub={d.totalMrrPKR != null ? `≈ PKR ${fmtAmount(d.totalMrrPKR)}` : undefined} />
          </div>
          <Table min={760} head={<><Th>Store</Th><Th>Plan</Th><Th>Status</Th><Th>Billing</Th><Th right>Price USD</Th><Th right>MRR USD</Th><Th>Next bill</Th></>}>
            {d.sellerPlans.items.length === 0 && <tr><Td muted>No active seller plans.</Td></tr>}
            {d.sellerPlans.items.map((s: { id: string; store: string; plan: string; status: string; interval: string; amountUSD: number; mrrUSD: number; nextBillingDate: string | null; complimentary: boolean }) => (
              <tr key={s.id}><Td>{s.store}</Td><Td>{s.plan}{s.complimentary ? ' (free)' : ''}</Td><Td>{s.status}</Td><Td muted>{s.interval}</Td><Td right>{fmtAmount(s.amountUSD)}</Td><Td right bold>{fmtAmount(s.mrrUSD)}</Td><Td>{fmtDay(s.nextBillingDate)}</Td></tr>
            ))}
          </Table>
          {d.premium.byPlan.length > 0 && <Table head={<><Th>Premium plan</Th><Th right>Members</Th><Th right>MRR USD</Th></>}>
            {d.premium.byPlan.map((b: { plan: string; members: number; mrrUSD: number }) => <tr key={b.plan}><Td>{b.plan}</Td><Td right>{b.members}</Td><Td right bold>{fmtAmount(b.mrrUSD)}</Td></tr>)}
          </Table>}
        </div>
      );
    case 'gift-cards': {
      const recon = d.reconciliation as { currency: string; outstanding: number; expected: number; ledger: number; difference: number; suggestedOpening: number; cards: number }[];
      return (
        <div className="flex flex-col gap-4">
          <p className="m-0 text-[12.5px] text-slate">Store gift cards bought by buyers: Edudeen holds the money until the card is spent or expires. Seller-issued cards cost Edudeen nothing and are listed for information. Card codes are masked.</p>
          {recon.length === 0 && <p className="m-0 text-[13px] text-slate">No gift cards bought yet.</p>}
          {recon.length > 0 && <Table min={720} head={<><Th>Currency</Th><Th right>Unspent on cards</Th><Th right>Books should hold</Th><Th right>Books hold (2410)</Th><Th right>Difference</Th><Th right>Opening balance to enter</Th></>}>
            {recon.map(r => (
              <tr key={r.currency}><Td bold>{r.currency}</Td><Td right>{fmtAmount(r.outstanding)}</Td><Td right>{fmtAmount(r.expected)}</Td><Td right>{fmtAmount(r.ledger)}</Td>
                <Td right bold>{Math.abs(r.difference) > 0.01 ? <span className="text-error">{fmtAmount(r.difference)}</span> : fmtAmount(0)}</Td><Td right muted>{r.suggestedOpening ? fmtAmount(r.suggestedOpening) : '—'}</Td></tr>
            ))}
          </Table>}
          {recon.some(r => r.suggestedOpening > 0) && <p className="m-0 text-[12.5px] text-slate">Cards bought before {fmtDay(d.booksStart)}: enter their balance on that day on account 2410 in the opening balances (entered so far: PKR {fmtAmount(d.openingEnteredPkr)}).</p>}
          {d.aging.length > 0 && <Table head={<><Th>Unspent by age</Th><Th right>0–90 days</Th><Th right>91–180</Th><Th right>181–365</Th><Th right>365+</Th><Th right>Total</Th></>}>
            {d.aging.map((a: Record<string, number | string>) => <tr key={String(a.currency)}><Td bold>{a.currency}</Td><Td right>{fmtAmount(Number(a['0-90']))}</Td><Td right>{fmtAmount(Number(a['91-180']))}</Td><Td right>{fmtAmount(Number(a['181-365']))}</Td><Td right>{fmtAmount(Number(a['365+']))}</Td><Td right bold>{fmtAmount(Number(a.total))}</Td></tr>)}
          </Table>}
          <div className="flex flex-col gap-2">
            <p className="m-0 text-[13px] font-semibold text-carbon">Owed to stores for goods paid by gift card (2420)</p>
            <p className="m-0 text-[12.5px] text-slate">A store's sale credit leaves out the gift card part, while Edudeen kept the card money. Settle with the seller, then clear 2420 by journal.</p>
            <Table head={<><Th>Store</Th><Th right>PKR</Th></>}>
              {d.owedToSellers.length === 0 && <tr><Td muted>Nothing owed.</Td></tr>}
              {d.owedToSellers.map((o: { storeId: string | null; name: string | null; pkr: number }) => <tr key={o.storeId ?? o.name ?? ''}><Td>{o.name ?? o.storeId}</Td><Td right bold>{fmtAmount(o.pkr)}</Td></tr>)}
            </Table>
          </div>
          {d.storeIssued.length > 0 && <p className="m-0 text-[12.5px] text-slate">Seller-issued cards still unspent (store-funded, not in the books): {d.storeIssued.map((m: { currency: string; balance: number; cards: number }) => `${m.currency} ${fmtAmount(m.balance)} on ${m.cards} card${m.cards === 1 ? '' : 's'}`).join(' · ')}.</p>}
          <Table min={860} head={<><Th>Card</Th><Th>Store</Th><Th>Holder</Th><Th>Bought</Th><Th>Expires</Th><Th>Status</Th><Th right>Initial</Th><Th right>Balance</Th></>}>
            {d.items.length === 0 && <tr><Td muted>No unspent bought cards.</Td></tr>}
            {d.items.map((c: { id: string; code: string; store: string; holder: string | null; purchasedAt: string; expiresAt: string | null; status: string; currency: string; initialValue: number; balance: number; beforeBooks: boolean }) => (
              <tr key={c.id}><Td><span className="font-mono text-[12px]">{c.code}</span></Td><Td>{c.store}</Td><Td muted>{c.holder}</Td><Td>{fmtDay(c.purchasedAt)}{c.beforeBooks ? ' *' : ''}</Td><Td>{fmtDay(c.expiresAt)}</Td><Td muted>{c.status}</Td>
                <Td right muted>{c.currency} {fmtAmount(c.initialValue)}</Td><Td right bold>{c.currency} {fmtAmount(c.balance)}</Td></tr>
            ))}
          </Table>
          {d.truncated && <p className="m-0 text-[12px] text-slate">Showing the 500 largest balances of {d.totalOpenCards}. Export for the full list.</p>}
        </div>
      );
    }
    case 'loyalty':
      return (
        <div className="flex flex-col gap-3">
          <p className="m-0 text-[12.5px] text-slate">{d.note}</p>
          <Table min={760} head={<><Th>Store</Th><Th right>Members</Th><Th right>Points</Th><Th right>Value / point</Th><Th right>Est. value</Th><Th right>Active vouchers</Th><Th right>Voucher value</Th></>}>
            {d.items.length === 0 && <tr><Td muted>No points outstanding.</Td></tr>}
            {d.items.map((i: { storeId: string; store: string; currency: string; members: number; points: number; valuePerPoint: number | null; estimatedValue: number | null; activeVouchers: number; voucherValue: number }) => (
              <tr key={i.storeId}><Td>{i.store}</Td><Td right>{i.members}</Td><Td right>{i.points.toLocaleString()}</Td><Td right muted>{i.valuePerPoint == null ? '—' : `${i.currency} ${i.valuePerPoint}`}</Td>
                <Td right>{i.estimatedValue == null ? '—' : `${i.currency} ${fmtAmount(i.estimatedValue)}`}</Td><Td right>{i.activeVouchers}</Td><Td right>{i.currency} {fmtAmount(i.voucherValue)}</Td></tr>
            ))}
            {d.totals.map((t: { currency: string; estimatedValue: number; voucherValue: number }) => <tr key={t.currency} className="bg-cream/60"><Td bold>Total {t.currency}</Td><Td /><Td /><Td /><Td right bold>{fmtAmount(t.estimatedValue)}</Td><Td /><Td right bold>{fmtAmount(t.voucherValue)}</Td></tr>)}
          </Table>
        </div>
      );
    default:
      return null;
  }
}

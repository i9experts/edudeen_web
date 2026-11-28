import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { clsx } from 'clsx';
import { Coins, Download, Paperclip, Pencil, Plus, Trash2, Users } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useAdminAccess } from '@/hooks/admin/useAdminAccess';
import { AdminPageHeader } from '@/components/comman/ui/AdminPageHeader';
import { Button } from '@/components/comman/ui/Button';
import { Modal } from '@/components/comman/ui/Modal';
import { Input, Select, Textarea } from '@/components/comman/ui/Input';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { useToast } from '@/contexts/ToastContext';
import { fmtAmount, fmtDay, todayStr } from '@/api/services/accounting';
import {
  apiCreateMyClaim, apiDeleteMyClaim, apiDownloadMyPayslip, apiMyClaims, apiMyPay, apiMyPayEstimate, apiMyPayslips, apiUpdateMyClaim, apiUploadClaimReceipt,
  BONUS_METRICS, CLAIM_TYPES, metricLabel, type Claim, type ClaimType, type MyEstimate, type MyPayslipRow, type MyPaySummary,
} from '@/api/services/payroll';
import { Card, ErrorBox, Tile } from '../accounting/acctShared';
import { errMsg } from '../accounting/acctUtils';
import { Pill } from './payrollShared';
import { bonusProgress, claimPreview, incentiveProgress, taxYearOfMonth, ytdTotals } from './myPayUtils';

type Tab = 'month' | 'claims' | 'payslips' | 'profile';
const TABS: { id: Tab; label: string }[] = [
  { id: 'month', label: 'This month' }, { id: 'claims', label: 'My claims' }, { id: 'payslips', label: 'Payslips' }, { id: 'profile', label: 'My pay details' },
];
const bonusLabel = (m: string) => BONUS_METRICS.find(b => b.value === m)?.label ?? m;
const claimTypeLabel = (t: string) => CLAIM_TYPES.find(x => x.value === t)?.label ?? t;
const monthLabel = (m: string) => new Date(`${m}-01T00:00:00Z`).toLocaleDateString('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' });
const rs = (n: number | null | undefined) => `Rs ${fmtAmount(n ?? 0)}`;

/** Self-service for a team member on payroll: this month's estimate, claims, payslips and their own pay details. */
export function AdminMyPay() {
  usePageTitle('My pay');
  const { pay } = useAdminAccess();
  const [params, setParams] = useSearchParams();
  const tab = (TABS.some(t => t.id === params.get('tab')) ? params.get('tab') : 'month') as Tab;
  const [summary, setSummary] = useState<MyPaySummary | null>(null);
  const [error, setError] = useState('');
  const loadSummary = useCallback(() => { apiMyPay().then(r => { setSummary(r.data); setError(''); }).catch(e => setError(errMsg(e, 'Could not load your pay.'))); }, []);
  useEffect(loadSummary, [loadSummary]);

  const reports = summary?.reports ?? pay?.reports ?? 0;
  const waiting = summary?.pendingClaims ?? pay?.pendingClaims ?? 0;

  return (
    <>
      <AdminPageHeader title="My pay" subtitle="Your incentives so far this month, your claims and your payslips. Only you (and payroll) can see this." icon={<Coins size={18} />}
        actions={reports > 0 ? (
          <Link to="/admin/payroll/claims" className="inline-flex items-center gap-1.5 rounded-lg border border-bone bg-white px-3 py-1.5 text-[12.5px] font-semibold text-brand-royal no-underline hover:bg-fog">
            <Users size={13} /> Team claims{waiting ? ` · ${waiting} waiting` : ''}
          </Link>
        ) : undefined} />
      <div className="px-4 sm:px-7 py-5 flex flex-col gap-4">
        <div role="tablist" aria-label="My pay" className="flex gap-1.5 flex-wrap">
          {TABS.map(t => (
            <button key={t.id} role="tab" type="button" aria-selected={tab === t.id} onClick={() => setParams(p => { p.set('tab', t.id); return p; }, { replace: true })}
              className={clsx('rounded-full border px-3 py-1 text-[12.5px] cursor-pointer', tab === t.id ? 'border-brand-orange bg-brand-pale-orange text-brand-orange font-semibold' : 'border-bone bg-white text-charcoal')}>{t.label}</button>
          ))}
        </div>
        {error && <ErrorBox message={error} onRetry={loadSummary} />}
        {tab === 'month' && <MonthTab summary={summary} />}
        {tab === 'claims' && <ClaimsTab summary={summary} />}
        {tab === 'payslips' && <PayslipsTab />}
        {tab === 'profile' && <ProfileTab summary={summary} />}
      </div>
    </>
  );
}

function Bar({ pct, tone = 'brand' }: { pct: number; tone?: 'brand' | 'good' }) {
  return (
    <div className="h-1.5 w-full rounded-full bg-mist overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className={clsx('h-full rounded-full', tone === 'good' ? 'bg-success' : 'bg-brand-orange')} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    </div>
  );
}

function Row({ label, value, sub, strong }: { label: ReactNode; value: ReactNode; sub?: ReactNode; strong?: boolean }) {
  return (
    <li className="flex items-start justify-between gap-3 px-4 py-2.5 border-b border-bone last:border-0 text-[13px]">
      <div className="min-w-0"><p className={clsx('m-0', strong && 'font-semibold')}>{label}</p>{sub && <p className="m-0 text-[12px] text-slate">{sub}</p>}</div>
      <span className={clsx('tabular-nums whitespace-nowrap', strong && 'font-semibold')}>{value}</span>
    </li>
  );
}

// ── This month ────────────────────────────────────────────────────────────────
function MonthTab({ summary }: { summary: MyPaySummary | null }) {
  const [data, setData] = useState<MyEstimate | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => { apiMyPayEstimate().then(r => { setData(r.data); setError(''); }).catch(e => setError(errMsg(e, 'Could not work out this month.'))); }, []);
  useEffect(load, [load]);
  const rules = useMemo(() => summary?.pay?.incentiveRules ?? [], [summary]);
  const tiers = useMemo(() => summary?.pay?.bonusTiers ?? [], [summary]);
  const incentives = useMemo(() => (data ? incentiveProgress(rules, data.metrics as unknown as Record<string, number>, metricLabel) : []), [data, rules]);
  const bonuses = useMemo(() => (data ? bonusProgress(tiers, data.perf, bonusLabel) : []), [data, tiers]);

  if (error) return <ErrorBox message={error} onRetry={load} />;
  if (!data) return <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">{[0, 1, 2, 3].map(i => <SkeletonBox key={i} className="h-20" />)}</div>;
  const est = data.estimate;
  const incentiveTotal = (est?.earnings ?? []).filter(e => e.kind === 'incentive' || e.kind === 'bonus').reduce((s, e) => s + e.amount, 0);
  return (
    <>
      <p className="m-0 text-[12.5px] text-warning-text bg-warning-bg border border-warning-border rounded-lg px-3 py-2">
        <strong>Estimate</strong> for {monthLabel(data.month)} so far{data.asOf ? ` (as of ${new Date(data.asOf).toLocaleString()})` : ''}. Final pay is worked out in the monthly payroll run and can change (late claims, adjustments, tax).
      </p>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Tile label="Estimated gross" value={rs(est?.gross)} sub={est && est.daysWorked < est.daysInMonth ? `${est.daysWorked} of ${est.daysInMonth} days` : 'Full month'} />
        <Tile label="Incentives & bonuses" value={rs(incentiveTotal)} tone={incentiveTotal > 0 ? 'good' : 'muted'} sub="Counted from your work so far" />
        <Tile label="Estimated deductions" value={rs(est?.totalDeductions)} sub="Tax, EOBI, PF, advances" />
        <Tile label="Estimated net pay" value={rs(est?.net)} sub={data.pendingClaims ? `${data.pendingClaims} claim${data.pendingClaims === 1 ? '' : 's'} waiting approval` : 'Approved claims included'} />
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card title="Incentives this month">
          {incentives.length === 0 ? <p className="m-0 px-4 py-6 text-[13px] text-slate">No incentive rules on your pay profile.</p> : (
            <ul className="m-0 p-0 list-none">
              {incentives.map(i => (
                <li key={i.metric + i.label} className="px-4 py-3 border-b border-bone last:border-0 text-[13px] flex flex-col gap-1.5">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-semibold">{i.label}</span>
                    <span className="tabular-nums font-semibold">{rs(i.amount)}</span>
                  </div>
                  <p className="m-0 text-[12px] text-slate">
                    {i.metric === 'managed_store_commission' ? `Commission base ${rs(i.count)}` : `${i.count} so far`}
                    {i.toThreshold > 0 ? ` · ${i.toThreshold} more to start earning` : ''}
                    {i.capReached ? ' · monthly cap reached' : ''}
                  </p>
                  {i.progressPct != null && <Bar pct={i.progressPct} tone={i.capReached ? 'good' : 'brand'} />}
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Performance bonuses">
          {bonuses.length === 0 ? <p className="m-0 px-4 py-6 text-[13px] text-slate">No performance bonus tiers on your pay profile.</p> : (
            <ul className="m-0 p-0 list-none">
              {bonuses.map(b => {
                const pct = b.metric.endsWith('_pct');
                const fmtV = (v: number | null) => (v == null ? '—' : pct ? `${v}%` : String(v));
                return (
                  <li key={b.metric} className="px-4 py-3 border-b border-bone last:border-0 text-[13px] flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-3">
                      <span className="font-semibold">{b.label}: {fmtV(b.value)}</span>
                      <span className="tabular-nums font-semibold">{b.reached ? rs(b.reached.bonus) : rs(0)}</span>
                    </div>
                    <p className="m-0 text-[12px] text-slate">
                      {b.next ? `Next: ${fmtV(b.next.threshold)} pays ${rs(b.next.bonus)}` : 'Top tier reached'}
                      {b.needsSample && b.minSample ? ` · needs at least ${b.minSample} (now ${b.sample ?? 0}) to count` : ''}
                    </p>
                    <Bar pct={b.progressPct} tone={b.next ? 'brand' : 'good'} />
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>
      {est && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card title="Estimated earnings">
            <ul className="m-0 p-0 list-none">
              {est.earnings.map((e, k) => <Row key={k} label={e.label} value={fmtAmount(e.amount)} sub={e.kind === 'claim' ? 'Approved claim' : undefined} />)}
              <Row label="Gross" value={fmtAmount(est.gross)} strong />
            </ul>
          </Card>
          <Card title="Estimated deductions">
            <ul className="m-0 p-0 list-none">
              {est.deductions.length === 0 && <Row label="No deductions" value="—" />}
              {est.deductions.map((d, k) => <Row key={k} label={d.label} value={fmtAmount(d.amount)} />)}
              <Row label="Net pay (estimate)" value={fmtAmount(est.net)} strong />
            </ul>
          </Card>
        </div>
      )}
    </>
  );
}

// ── Claims ────────────────────────────────────────────────────────────────────
function ClaimsTab({ summary }: { summary: MyPaySummary | null }) {
  const toast = useToast();
  const [rows, setRows] = useState<Claim[] | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<Claim | 'new' | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => { apiMyClaims().then(r => { setRows(r.data); setError(''); }).catch(e => setError(errMsg(e, 'Could not load your claims.'))); }, []);
  useEffect(load, [load]);
  const remove = async (c: Claim) => {
    if (!window.confirm('Delete this claim?')) return;
    setBusy(c._id);
    try { await apiDeleteMyClaim(c._id); toast.success('Claim deleted.'); load(); } catch (e) { toast.error(errMsg(e, 'Could not delete the claim.')); } finally { setBusy(null); }
  };
  return (
    <Card title="My claims" actions={<Button size="sm" icon={<Plus size={13} />} onClick={() => setEditing('new')}>New claim</Button>}>
      {error && <div className="p-4"><ErrorBox message={error} onRetry={load} /></div>}
      {!rows && !error && <div className="p-4"><SkeletonBox className="h-32 w-full" /></div>}
      {rows && (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px] min-w-[640px]">
            <thead><tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-bone">
              <th className="px-3 py-2.5 font-semibold">Date</th><th className="px-3 py-2.5 font-semibold">Claim</th>
              <th className="px-3 py-2.5 font-semibold text-right">Amount (PKR)</th><th className="px-3 py-2.5 font-semibold">Status</th><th className="px-3 py-2.5" />
            </tr></thead>
            <tbody>
              {rows.map(c => (
                <tr key={c._id} className="border-b border-bone last:border-0 align-top">
                  <td className="px-3 py-2.5 whitespace-nowrap">{fmtDay(c.date)}</td>
                  <td className="px-3 py-2.5">
                    <p className="m-0 font-semibold">{claimTypeLabel(c.type)}{c.quantity ? ` × ${c.quantity}` : ''}{c.rate ? ` @ ${fmtAmount(c.rate)}` : ''}</p>
                    {(c.visitedName || c.description) && <p className="m-0 text-[12px] text-slate">{[c.visitedName, c.description].filter(Boolean).join(' — ')}</p>}
                    {c.receipt && <p className="m-0 text-[12px] text-slate inline-flex items-center gap-1"><Paperclip size={11} /> {c.receipt.fileName}</p>}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums font-semibold">{fmtAmount(c.amount)}</td>
                  <td className="px-3 py-2.5">
                    {c.status === 'submitted' ? <Pill tone="warn">Waiting</Pill> : c.status === 'approved' ? <Pill tone="good">{c.payrollMonth ? `Paid ${c.payrollMonth}` : 'Approved'}</Pill> : <Pill tone="bad">Rejected</Pill>}
                    {c.decisionNote && <p className="m-0 mt-1 text-[12px] text-slate">“{c.decisionNote}”{c.decidedByName ? ` — ${c.decidedByName}` : ''}</p>}
                  </td>
                  <td className="px-3 py-2.5 text-right whitespace-nowrap">
                    {c.status === 'submitted' && <>
                      <Button size="sm" variant="ghost" icon={<Pencil size={12} />} onClick={() => setEditing(c)}>Edit</Button>
                      <Button size="sm" variant="ghost" icon={<Trash2 size={12} />} loading={busy === c._id} onClick={() => void remove(c)}>Delete</Button>
                    </>}
                  </td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={5} className="px-3 py-8 text-center text-slate">No claims yet. Add petrol, lunch, visits or travel with a receipt; your manager approves them and they are paid with the next payroll.</td></tr>}
            </tbody>
          </table>
        </div>
      )}
      {editing && <ClaimForm claim={editing === 'new' ? null : editing} rates={summary?.pay?.claimRates ?? []} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </Card>
  );
}

function ClaimForm({ claim, rates, onClose, onSaved }: { claim: Claim | null; rates: { type: ClaimType; rate: number }[]; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [type, setType] = useState<ClaimType>(claim?.type ?? 'petrol');
  const [date, setDate] = useState(claim ? fmtDay(claim.date) : todayStr());
  const [quantity, setQuantity] = useState(claim?.quantity != null ? String(claim.quantity) : '');
  const [amount, setAmount] = useState(claim && claim.rate == null ? String(claim.amount) : '');
  const [description, setDescription] = useState(claim?.description ?? '');
  const [visitedName, setVisitedName] = useState(claim?.visitedName ?? '');
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const rate = rates.find(r => r.type === type)?.rate ?? null;
  const preview = claimPreview(type, rates, quantity ? Number(quantity) : null, amount ? Number(amount) : null);

  const submit = async () => {
    setError('');
    if (file && file.size > 10 * 1024 * 1024) { setError('The receipt must be 10 MB or smaller.'); return; }
    setSaving(true);
    try {
      const body = {
        type, date, description: description.trim(), visitedName: type === 'visit' ? visitedName.trim() || null : null,
        quantity: rate != null && quantity ? Number(quantity) : type === 'visit' && quantity ? Number(quantity) : null,
        amount: rate != null && quantity ? null : amount ? Number(amount) : null,
      };
      const saved = claim ? (await apiUpdateMyClaim(claim._id, body)).data : (await apiCreateMyClaim(body)).data;
      if (file) {
        try { await apiUploadClaimReceipt(saved._id, file); } catch (e) { toast.error(errMsg(e, 'The claim was saved but the receipt did not upload. Edit the claim to try again.')); }
      }
      toast.success(claim ? 'Claim updated.' : 'Claim submitted to your manager.');
      onSaved();
    } catch (e) {
      setError(errMsg(e, 'Could not save the claim.'));
    } finally { setSaving(false); }
  };

  return (
    <Modal title={claim ? 'Edit claim' : 'New claim'} onClose={onClose} mobileSheet width={480}
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button onClick={() => void submit()} loading={saving}>{claim ? 'Save' : 'Submit claim'}</Button></>}>
      <div className="flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          <Select label="Type" value={type} onChange={e => setType(e.target.value as ClaimType)}>
            {CLAIM_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
          </Select>
          <Input label="Date" type="date" value={date} max={todayStr()} onChange={e => setDate(e.target.value)} />
        </div>
        {rate != null ? (
          <Input label={`${type === 'visit' ? 'Number of visits' : 'Quantity'} (Rs ${fmtAmount(rate)} each)`} type="number" min={0} step="1" value={quantity} onChange={e => setQuantity(e.target.value)} />
        ) : (
          <>
            {type === 'visit' && <Input label="Number of visits" type="number" min={0} step="1" value={quantity} onChange={e => setQuantity(e.target.value)} />}
            <Input label="Amount (PKR)" type="number" min={0} step="0.01" value={amount} onChange={e => setAmount(e.target.value)} />
          </>
        )}
        {type === 'visit' && <Input label="Seller or customer visited" value={visitedName} maxLength={120} onChange={e => setVisitedName(e.target.value)} />}
        <Textarea label="Description" value={description} maxLength={500} rows={2} onChange={e => setDescription(e.target.value)} placeholder="e.g. Fuel for seller visits in Gulberg" />
        <div>
          <label htmlFor="claim-receipt" className="block text-[12px] font-medium text-charcoal mb-1.5">Receipt or photo (JPG, PNG, WebP or PDF, up to 10 MB){claim?.receipt ? ' — replaces the current one' : ''}</label>
          <input id="claim-receipt" type="file" accept="image/jpeg,image/png,image/webp,image/heic,application/pdf" onChange={e => setFile(e.target.files?.[0] ?? null)} className="block w-full text-[13px]" />
        </div>
        <p className="m-0 text-[13px]">Claim amount: <strong className="tabular-nums">{rs(preview.amount)}</strong>{preview.usesRate ? ' (quantity × rate)' : ''}</p>
        {error && <p className="m-0 text-[12.5px] text-error">{error}</p>}
      </div>
    </Modal>
  );
}

// ── Payslips ──────────────────────────────────────────────────────────────────
function PayslipsTab() {
  const toast = useToast();
  const [rows, setRows] = useState<MyPayslipRow[] | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback(() => { apiMyPayslips().then(r => { setRows(r.data); setError(''); }).catch(e => setError(errMsg(e, 'Could not load your payslips.'))); }, []);
  useEffect(load, [load]);
  const taxYears = useMemo(() => [...new Set((rows ?? []).map(r => taxYearOfMonth(r.month)))], [rows]);
  const [year, setYear] = useState('');
  const shownYear = year || taxYears[0] || taxYearOfMonth(todayStr().slice(0, 7));
  const ytd = ytdTotals(rows ?? [], shownYear);
  const download = async (r: MyPayslipRow) => {
    setBusy(r.runId);
    try { await apiDownloadMyPayslip(r.runId, r.month); } catch (e) { toast.error(errMsg(e, 'Could not download the payslip.')); } finally { setBusy(null); }
  };
  if (error) return <ErrorBox message={error} onRetry={load} />;
  if (!rows) return <SkeletonBox className="h-40 w-full" />;
  return (
    <>
      <div className="flex items-end gap-3 flex-wrap">
        {taxYears.length > 1 && (
          <div className="w-40"><Select label="Tax year" value={shownYear} onChange={e => setYear(e.target.value)}>{taxYears.map(y => <option key={y} value={y}>{y}</option>)}</Select></div>
        )}
      </div>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Tile label={`Gross · tax year ${shownYear}`} value={rs(ytd.gross)} sub={`${ytd.months} payslip${ytd.months === 1 ? '' : 's'}`} />
        <Tile label="Tax withheld" value={rs(ytd.tax)} />
        <Tile label="All deductions" value={rs(ytd.deductions)} />
        <Tile label="Net paid" value={rs(ytd.net)} tone="good" />
      </div>
      <Card title="Payslips">
        <div className="overflow-x-auto">
          <table className="w-full text-[13px] min-w-[560px]">
            <thead><tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-bone">
              <th className="px-3 py-2.5 font-semibold">Month</th><th className="px-3 py-2.5 font-semibold text-right">Gross</th><th className="px-3 py-2.5 font-semibold text-right">Deductions</th>
              <th className="px-3 py-2.5 font-semibold text-right">Net</th><th className="px-3 py-2.5 font-semibold">Status</th><th className="px-3 py-2.5" />
            </tr></thead>
            <tbody>
              {rows.map(r => (
                <tr key={r.runId} className="border-b border-bone last:border-0">
                  <td className="px-3 py-2.5 whitespace-nowrap">{monthLabel(r.month)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{fmtAmount(r.gross)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{fmtAmount(r.totalDeductions)}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums font-semibold">{fmtAmount(r.net)}</td>
                  <td className="px-3 py-2.5">{r.paid ? <Pill tone="good">Paid {fmtDay(r.paidAt)}</Pill> : <Pill tone="info">Approved</Pill>}</td>
                  <td className="px-3 py-2.5 text-right"><Button size="sm" variant="ghost" icon={<Download size={12} />} loading={busy === r.runId} onClick={() => void download(r)}>PDF</Button></td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={6} className="px-3 py-8 text-center text-slate">No payslips yet. They appear here once a payroll run is approved.</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

// ── My pay details ────────────────────────────────────────────────────────────
function ProfileTab({ summary }: { summary: MyPaySummary | null }) {
  if (!summary) return <SkeletonBox className="h-40 w-full" />;
  const p = summary.pay;
  if (!summary.hasProfile || !p) return <p className="m-0 text-[13px] text-slate">You don’t have a pay profile yet.</p>;
  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
      <Card title="About you">
        <ul className="m-0 p-0 list-none">
          <Row label="Worker type" value={p.workerType === 'contractor' ? 'Contractor' : 'Employee'} sub={p.workerType === 'contractor' ? (p.withholdingPct ? `${p.withholdingPct}% withholding tax on pay` : 'No salary tax, EOBI or PF') : [p.eobiEnabled ? 'EOBI' : null, p.pfEnabled ? `Provident fund ${p.pfEmployeePct}%` : null].filter(Boolean).join(' · ') || 'Salary tax'} />
          {summary.designation && <Row label="Designation" value={summary.designation} />}
          {summary.joiningDate && <Row label="Joined" value={fmtDay(summary.joiningDate)} />}
          {summary.managerName && <Row label="Manager (approves your claims)" value={summary.managerName} />}
          <Row label="Salary paid to" value={summary.bankAccount ? `${summary.bankName ?? 'Bank'} ${summary.bankAccount}` : 'Not set'} />
          {!!summary.advancesOutstanding && <Row label="Advances still to recover" value={rs(summary.advancesOutstanding)} />}
          <Row label="Pay effective from" value={p.effectiveFrom} />
        </ul>
      </Card>
      <Card title="Monthly pay">
        <ul className="m-0 p-0 list-none">
          <Row label="Basic salary" value={fmtAmount(p.baseMonthlySalary)} />
          {p.monthlyRetainer > 0 && <Row label="Monthly retainer" value={fmtAmount(p.monthlyRetainer)} />}
          {p.allowances.map((a, k) => <Row key={k} label={a.name} value={fmtAmount(a.amount)} sub={a.taxable ? 'Taxable allowance' : 'Tax-free allowance'} />)}
        </ul>
      </Card>
      <Card title="Incentive rules">
        <ul className="m-0 p-0 list-none">
          {p.incentiveRules.length === 0 && <Row label="None" value="—" />}
          {p.incentiveRules.map((r, k) => (
            <Row key={k} label={r.label || metricLabel(r.metric)} value={r.unit === 'percent' ? `${r.rate}%` : `Rs ${fmtAmount(r.rate)} each`}
              sub={[r.minThreshold ? `from ${r.minThreshold}` : null, r.cap != null ? `up to Rs ${fmtAmount(r.cap)} a month` : null].filter(Boolean).join(' · ') || undefined} />
          ))}
        </ul>
      </Card>
      <Card title="Bonus tiers and claim rates">
        <ul className="m-0 p-0 list-none">
          {p.bonusTiers.map((t, k) => <Row key={`b${k}`} label={t.label || `${bonusLabel(t.metric)} ≥ ${t.threshold}`} value={rs(t.bonus)} sub={t.minSample ? `needs at least ${t.minSample}` : undefined} />)}
          {p.claimRates.map((c, k) => <Row key={`c${k}`} label={`${claimTypeLabel(c.type)} rate`} value={`Rs ${fmtAmount(c.rate)} each`} />)}
          {!p.bonusTiers.length && !p.claimRates.length && <Row label="None" value="—" />}
        </ul>
      </Card>
    </div>
  );
}

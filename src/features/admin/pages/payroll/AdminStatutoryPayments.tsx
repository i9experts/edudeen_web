import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { clsx } from 'clsx';
import { AlertTriangle, CalendarClock, Download, Landmark, Plus, RefreshCw, Save, Trash2 } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { AdminPageHeader } from '@/components/comman/ui/AdminPageHeader';
import { Button } from '@/components/comman/ui/Button';
import { Input, Select } from '@/components/comman/ui/Input';
import { Modal } from '@/components/comman/ui/Modal';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { useToast } from '@/contexts/ToastContext';
import { fmtAmount, fmtDay } from '@/api/services/accounting';
import {
  AGING_LABEL, AUTHORITIES, FILING_KINDS, apiCreateStatement, apiGenerateStatements, apiSalaryCertificate, apiSaveStatutorySettings, apiStatements,
  apiStatutoryExport, apiStatutoryOverview, apiStatutorySettings, authorityShort,
  type Aging, type Authority, type FilingKind, type Overview, type Statement, type StatementList, type StatutorySettings,
} from '@/api/services/statutory';
import { AccountSelect, Card, ErrorBox, Tile } from '../accounting/acctShared';
import { errMsg } from '../accounting/acctUtils';
import { personName, usePeople } from './payrollUtils';
import { DuePill, StatementStatusPill } from './statutoryShared';
import { daysUntil, monthLabel, useStatutoryRights } from './statutoryUtils';

const TABS = [
  { id: 'statements', label: 'Statements' },
  { id: 'overview', label: 'Liability overview' },
  { id: 'filing', label: 'Filing files' },
  { id: 'settings', label: 'Due dates' },
] as const;
type TabId = (typeof TABS)[number]['id'];

const currentTaxYear = () => {
  const d = new Date();
  const start = d.getUTCMonth() >= 6 ? d.getUTCFullYear() : d.getUTCFullYear() - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
};
const lastMonth = () => {
  const d = new Date();
  const m = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 1, 1));
  return `${m.getUTCFullYear()}-${String(m.getUTCMonth() + 1).padStart(2, '0')}`;
};

/** FBR salary tax, contractor withholding, EOBI and PF owed from payroll: due dates, payments (PSID / CPR) and filing files. */
export function AdminStatutoryPayments() {
  usePageTitle('Tax & EOBI payments');
  const [sp, setSp] = useSearchParams();
  const tab = (TABS.find(t => t.id === sp.get('tab'))?.id ?? 'statements') as TabId;
  const { canPrepare } = useStatutoryRights();
  const [adding, setAdding] = useState(false);
  const setTab = (t: TabId) => { const n = new URLSearchParams(sp); if (t === 'statements') n.delete('tab'); else n.set('tab', t); setSp(n, { replace: true }); };
  return (
    <>
      <AdminPageHeader title="Tax & EOBI payments" icon={<Landmark size={18} />}
        subtitle="What payroll withheld for FBR, EOBI and provident fund, when it is due, and the payments made (PSID / CPR). Paying is done through your bank; record it here."
        actions={canPrepare && tab === 'statements' && <Button size="sm" icon={<Plus size={14} />} onClick={() => setAdding(true)}>Other tax payment</Button>} />
      <div className="px-4 sm:px-7 pt-4 overflow-x-auto">
        <div role="tablist" className="inline-flex rounded-lg border border-bone bg-white p-0.5">
          {TABS.map(t => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
              className={clsx('px-3 py-1.5 rounded-md text-[13px] cursor-pointer border-none whitespace-nowrap', tab === t.id ? 'bg-brand-orange text-white font-semibold' : 'bg-transparent text-graphite hover:bg-fog')}>{t.label}</button>
          ))}
        </div>
      </div>
      <div className="px-4 sm:px-7 py-4 flex flex-col gap-4">
        {tab === 'statements' && <Statements />}
        {tab === 'overview' && <LiabilityOverview />}
        {tab === 'filing' && <FilingFiles />}
        {tab === 'settings' && <DueSettings />}
      </div>
      {adding && <NewStatement onClose={() => setAdding(false)} />}
    </>
  );
}

// ── Statements ─────────────────────────────────────────────────────────────────
function Statements() {
  const { canPrepare } = useStatutoryRights();
  const toast = useToast();
  const [sp] = useSearchParams();
  const [authority, setAuthority] = useState('');
  const [status, setStatus] = useState(sp.get('status') ?? 'open');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<StatementList | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    apiStatements({ authority: authority || undefined, status: status || undefined, page }).then(r => { setData(r.data); setError(''); }).catch(e => setError(errMsg(e, 'Could not load the statements.')));
  }, [authority, status, page]);
  useEffect(load, [load]);
  const generate = async () => {
    setBusy(true);
    try { const r = await apiGenerateStatements(); toast.success(r.data.created ? `${r.data.created} statement(s) created from approved payroll.` : 'Everything from approved payroll is already here.'); load(); }
    catch (e) { toast.error(errMsg(e, 'Could not check payroll.')); } finally { setBusy(false); }
  };
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  const overdue = data?.upcoming.filter(s => s.dueState === 'overdue') ?? [];
  const soon = data?.upcoming.filter(s => s.dueState === 'due_soon') ?? [];
  const sum = (l: Statement[]) => l.reduce((s, x) => s + x.totals.remaining, 0);

  return (
    <>
      {data && (overdue.length > 0 || soon.length > 0) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
          {[{ list: overdue, title: 'Overdue', tone: 'border-error-border bg-error-bg', icon: <AlertTriangle size={15} className="text-error" /> },
            { list: soon, title: 'Due within 5 days', tone: 'border-warning-border bg-warning-bg', icon: <CalendarClock size={15} className="text-warning-text" /> }]
            .filter(g => g.list.length).map(g => (
              <section key={g.title} className={clsx('rounded-xl border px-4 py-3', g.tone)}>
                <h2 className="m-0 flex items-center gap-2 text-[13.5px] font-semibold text-carbon">{g.icon}{g.title} · {fmtAmount(sum(g.list))}</h2>
                <ul className="m-0 mt-2 p-0 list-none flex flex-col gap-1.5">
                  {g.list.map(s => (
                    <li key={s._id} className="flex items-center justify-between gap-3 text-[13px]">
                      <Link to={`/admin/statutory-payments/${s._id}`} className="text-carbon no-underline hover:underline truncate">{authorityShort(s.authority)} · {monthLabel(s.month)}</Link>
                      <span className="tabular-nums whitespace-nowrap text-graphite">{fmtAmount(s.totals.remaining)} · due {fmtDay(s.dueDate)}</span>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
        </div>
      )}
      <Card title="Statements" actions={<>
        <Select aria-label="Authority" value={authority} onChange={e => { setAuthority(e.target.value); setPage(1); }}>
          <option value="">All authorities</option>{AUTHORITIES.map(a => <option key={a.value} value={a.value}>{a.short}</option>)}
        </Select>
        <Select aria-label="Status" value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>
          <option value="open">Not fully paid</option><option value="">All</option><option value="paid">Paid</option><option value="submitted">Payment waiting approval</option><option value="void">Void</option>
        </Select>
        {canPrepare && <Button size="sm" variant="outline" icon={<RefreshCw size={13} />} loading={busy} onClick={() => void generate()}>Check payroll</Button>}
      </>}>
        {error && <div className="px-4 py-3"><ErrorBox message={error} onRetry={load} /></div>}
        {!data && !error && <div className="p-4"><SkeletonBox className="h-24 w-full" /></div>}
        {data && data.items.length === 0 && (
          <p className="m-0 px-4 py-6 text-center text-[13px] text-slate">Nothing here. Statements appear automatically once a payroll run is approved.</p>
        )}
        {data && data.items.length > 0 && (
          <>
            {/* Phones: cards */}
            <ul className="sm:hidden m-0 p-0 list-none divide-y divide-bone">
              {data.items.map(s => (
                <li key={s._id}>
                  <Link to={`/admin/statutory-payments/${s._id}`} className="flex flex-col gap-1 px-4 py-3 no-underline text-carbon">
                    <span className="flex items-center justify-between gap-2"><strong className="text-[13.5px]">{authorityShort(s.authority)}</strong><StatementStatusPill status={s.status} /></span>
                    <span className="text-[12.5px] text-graphite">{monthLabel(s.month)} · due {fmtDay(s.dueDate)} <DuePill state={s.dueState} days={daysUntil(s.dueDate)} /></span>
                    <span className="text-[12.5px] tabular-nums">Owed {fmtAmount(s.amount)} · left {fmtAmount(s.totals.remaining)}</span>
                  </Link>
                </li>
              ))}
            </ul>
            {/* Larger screens: table */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-[13px] min-w-[760px]">
                <thead><tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-bone">
                  <th className="px-4 py-2.5 font-semibold">Authority</th><th className="px-4 py-2.5 font-semibold">Month</th><th className="px-4 py-2.5 font-semibold">Due</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Owed</th><th className="px-4 py-2.5 font-semibold text-right">Paid</th><th className="px-4 py-2.5 font-semibold text-right">Left</th><th className="px-4 py-2.5 font-semibold">Status</th>
                </tr></thead>
                <tbody>
                  {data.items.map(s => (
                    <tr key={s._id} className="border-b border-bone last:border-0 hover:bg-fog/60">
                      <td className="px-4 py-2.5"><Link to={`/admin/statutory-payments/${s._id}`} className="text-carbon no-underline hover:underline font-medium">{authorityShort(s.authority)}</Link>{s.origin === 'manual' && <span className="block text-[11.5px] text-slate">{s.title}</span>}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">{monthLabel(s.month)}</td>
                      <td className="px-4 py-2.5 whitespace-nowrap">{fmtDay(s.dueDate)} <DuePill state={s.dueState} days={daysUntil(s.dueDate)} /></td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{fmtAmount(s.amount)}{s.ledgerDifference != null && Math.abs(s.ledgerDifference) >= 0.01 && <span className="block text-[11.5px] text-warning-text">differs from books</span>}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{fmtAmount(s.totals.paid)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums font-semibold">{fmtAmount(s.totals.remaining)}</td>
                      <td className="px-4 py-2.5"><StatementStatusPill status={s.status} /></td>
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
    </>
  );
}

// ── Manual statement ───────────────────────────────────────────────────────────
interface DraftLine { name: string; cnic: string; ntn: string; taxableIncome: string; amount: string; description: string }
const emptyLine = (): DraftLine => ({ name: '', cnic: '', ntn: '', taxableIncome: '', amount: '', description: '' });

function NewStatement({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const navigate = useNavigate();
  const [authority, setAuthority] = useState<Authority>('fbr_other');
  const [month, setMonth] = useState(lastMonth());
  const [account, setAccount] = useState('2210');
  const [title, setTitle] = useState('');
  const [lines, setLines] = useState<DraftLine[]>([emptyLine()]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (i: number, patch: Partial<DraftLine>) => setLines(l => l.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const total = lines.reduce((s, l) => s + (Number(l.amount) || 0), 0);
  const save = async () => {
    const used = lines.filter(l => l.name.trim() || Number(l.amount) > 0);
    if (!used.length) { setError('Add at least one line.'); return; }
    if (used.some(l => !(Number(l.amount) > 0))) { setError('Every line needs an amount above 0.'); return; }
    setBusy(true); setError('');
    try {
      const r = await apiCreateStatement({
        authority, month, liabilityAccount: account, title: title.trim() || undefined,
        lines: used.map(l => ({ name: l.name.trim(), cnic: l.cnic.trim() || undefined, ntn: l.ntn.trim() || undefined, taxableIncome: l.taxableIncome ? Number(l.taxableIncome) : null, amount: Number(l.amount), description: l.description.trim() || undefined })),
      });
      toast.success('Statement created.');
      navigate(`/admin/statutory-payments/${r.data._id}`);
    } catch (e) { setError(errMsg(e, 'Could not create the statement.')); } finally { setBusy(false); }
  };
  return (
    <Modal title="Other tax payment" onClose={onClose} width={720} mobileSheet fullHeightMobile
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} onClick={() => void save()}>Create</Button></>}>
      <div className="flex flex-col gap-4">
        <p className="m-0 text-[12.5px] text-slate">For tax withheld outside payroll, e.g. from a vendor or landlord. Payroll tax, EOBI and PF are created automatically.</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select label="Authority" value={authority} onChange={e => { const a = e.target.value as Authority; setAuthority(a); setAccount(AUTHORITIES.find(x => x.value === a)?.account ?? '2210'); }}>
            {AUTHORITIES.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
          </Select>
          <label className="flex flex-col gap-1.5 text-[12px] font-medium text-charcoal">
            Month the tax was deducted
            <input type="month" value={month} onChange={e => setMonth(e.target.value)} className="h-[38px] rounded-lg border border-bone bg-white px-3 text-[13px] text-carbon focus:outline-none focus:border-brand-royal" />
          </label>
          <AccountSelect label="Liability account" value={account} onChange={setAccount} filter={a => a.type === 'liability'} />
          <Input label="Title (optional)" value={title} maxLength={120} onChange={e => setTitle(e.target.value)} placeholder="e.g. Rent withholding — October" />
        </div>
        <div className="flex flex-col gap-2">
          {lines.map((l, i) => (
            <div key={i} className="rounded-lg border border-bone p-3 grid grid-cols-2 sm:grid-cols-6 gap-2 items-end">
              <div className="col-span-2"><Input label="Name" value={l.name} maxLength={120} onChange={e => set(i, { name: e.target.value })} /></div>
              <Input label="CNIC (optional)" value={l.cnic} maxLength={20} onChange={e => set(i, { cnic: e.target.value })} />
              <Input label="NTN (optional)" value={l.ntn} maxLength={20} onChange={e => set(i, { ntn: e.target.value })} />
              <Input label="Amount paid on" type="number" inputMode="decimal" value={l.taxableIncome} onChange={e => set(i, { taxableIncome: e.target.value })} />
              <Input label="Tax (PKR)" type="number" inputMode="decimal" value={l.amount} onChange={e => set(i, { amount: e.target.value })} />
              <div className="col-span-2 sm:col-span-5"><Input label="Description (optional)" value={l.description} maxLength={200} onChange={e => set(i, { description: e.target.value })} /></div>
              <Button size="sm" variant="ghost" aria-label="Remove line" icon={<Trash2 size={14} />} disabled={lines.length === 1} onClick={() => setLines(x => x.filter((_, j) => j !== i))} />
            </div>
          ))}
          <div className="flex items-center justify-between">
            <Button size="sm" variant="outline" icon={<Plus size={13} />} onClick={() => setLines(x => [...x, emptyLine()])}>Add line</Button>
            <span className="text-[13px] text-carbon">Total <strong className="tabular-nums">{fmtAmount(total)}</strong></span>
          </div>
        </div>
        {error && <p className="m-0 text-[12.5px] text-error">{error}</p>}
      </div>
    </Modal>
  );
}

// ── Liability overview ─────────────────────────────────────────────────────────
function LiabilityOverview() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => { apiStatutoryOverview().then(r => { setData(r.data); setError(''); }).catch(e => setError(errMsg(e, 'Could not load the overview.'))); }, []);
  useEffect(load, [load]);
  if (error) return <ErrorBox message={error} onRetry={load} />;
  if (!data) return <SkeletonBox className="h-40 w-full" />;
  const agingKeys = Object.keys(AGING_LABEL) as Aging[];
  return (
    <>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {data.byAuthority.filter(a => a.authority !== 'fbr_other' || a.months.length).map(a => (
          <Tile key={a.authority} label={authorityShort(a.authority)} value={fmtAmount(a.outstanding)} tone={a.aging.overdue_0_30 + a.aging.overdue_31_60 + a.aging.overdue_60_plus > 0 ? 'bad' : undefined}
            sub={`still owed · ${fmtAmount(a.paid)} paid of ${fmtAmount(a.accrued)}`} />
        ))}
      </div>
      <Card title="Ledger check">
        <div className="overflow-x-auto">
          <table className="w-full text-[13px] min-w-[560px]">
            <thead><tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-bone">
              <th className="px-4 py-2.5 font-semibold">Account</th><th className="px-4 py-2.5 font-semibold text-right">Balance in books</th><th className="px-4 py-2.5 font-semibold text-right">Unpaid on statements</th><th className="px-4 py-2.5 font-semibold text-right">Difference</th>
            </tr></thead>
            <tbody>
              {data.reconciliation.map(r => (
                <tr key={r.account} className="border-b border-bone last:border-0">
                  <td className="px-4 py-2.5">{r.account} · {r.name}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{fmtAmount(r.ledgerBalance)}</td>
                  <td className="px-4 py-2.5 text-right tabular-nums">{fmtAmount(r.statementsOutstanding)}</td>
                  <td className={clsx('px-4 py-2.5 text-right tabular-nums', r.matches ? 'text-success' : 'text-error font-semibold')}>{r.matches ? 'Matches' : fmtAmount(r.difference)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="m-0 px-4 py-2.5 border-t border-bone text-[12px] text-slate">A difference usually means a manual journal touched the account, an opening balance was entered for it, or a statement was voided. Check the account in the general ledger.</p>
      </Card>
      {data.byAuthority.filter(a => a.months.length).map(a => (
        <Card key={a.authority} title={`${a.label} (${a.account})`}>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 px-4 pt-3">
            {agingKeys.map(k => <div key={k} className="text-[12px] text-slate">{AGING_LABEL[k]}<span className={clsx('block text-[14px] tabular-nums', k !== 'not_due' && a.aging[k] > 0 ? 'text-error font-semibold' : 'text-carbon')}>{fmtAmount(a.aging[k])}</span></div>)}
          </div>
          <div className="overflow-x-auto mt-2">
            <table className="w-full text-[13px] min-w-[560px]">
              <thead><tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-t border-bone">
                <th className="px-4 py-2 font-semibold">Month</th><th className="px-4 py-2 font-semibold">Due</th><th className="px-4 py-2 font-semibold text-right">Owed</th><th className="px-4 py-2 font-semibold text-right">Paid</th><th className="px-4 py-2 font-semibold text-right">Left</th><th className="px-4 py-2 font-semibold">Status</th>
              </tr></thead>
              <tbody>
                {a.months.map(m => (
                  <tr key={m.id} className="border-b border-bone last:border-0">
                    <td className="px-4 py-2"><Link to={`/admin/statutory-payments/${m.id}`} className="text-carbon no-underline hover:underline">{monthLabel(m.month)}</Link></td>
                    <td className="px-4 py-2 whitespace-nowrap">{fmtDay(m.dueDate)}{m.aging && m.aging !== 'not_due' && <span className="ml-1 text-[11.5px] text-error">{AGING_LABEL[m.aging]}</span>}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{fmtAmount(m.accrued)}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{fmtAmount(m.paid)}</td>
                    <td className="px-4 py-2 text-right tabular-nums font-semibold">{fmtAmount(m.outstanding)}</td>
                    <td className="px-4 py-2"><StatementStatusPill status={m.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      ))}
    </>
  );
}

// ── Filing working files ───────────────────────────────────────────────────────
function FilingFiles() {
  const toast = useToast();
  const { canFullIds } = useStatutoryRights();
  const [kind, setKind] = useState<FilingKind>('salary-tax');
  const [scope, setScope] = useState<'month' | 'year'>('month');
  const [month, setMonth] = useState(lastMonth());
  const [year, setYear] = useState(currentTaxYear());
  const [full, setFull] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const people = usePeople();
  const [person, setPerson] = useState('');
  const [certYear, setCertYear] = useState(currentTaxYear());
  const period = scope === 'month' ? month : year;
  const download = async (format: 'xlsx' | 'csv' | 'pdf') => {
    setBusy(format);
    try { await apiStatutoryExport(kind, period, format, full); } catch (e) { toast.error(errMsg(e, 'Could not download the file.')); } finally { setBusy(null); }
  };
  const cert = async () => {
    if (!person) { toast.error('Choose a team member.'); return; }
    setBusy('cert');
    try { await apiSalaryCertificate(person, certYear); } catch (e) { toast.error(errMsg(e, 'Could not create the certificate.')); } finally { setBusy(null); }
  };
  return (
    <>
      <Card title="Filing working files">
        <div className="p-4 flex flex-col gap-3">
          <p className="m-0 rounded-lg border border-warning-border bg-warning-bg px-3 py-2 text-[12.5px] text-warning-text">
            These are working files to prepare your filings. Check the columns against the current IRIS (Section 149) and EOBI templates before uploading anything.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Select label="File" value={kind} onChange={e => setKind(e.target.value as FilingKind)}>
              {FILING_KINDS.map(k => <option key={k.value} value={k.value}>{k.label}</option>)}
            </Select>
            <Select label="Period" value={scope} onChange={e => setScope(e.target.value as 'month' | 'year')}>
              <option value="month">One month</option><option value="year">Whole tax year</option>
            </Select>
            {scope === 'month'
              ? <label className="flex flex-col gap-1.5 text-[12px] font-medium text-charcoal">Month<input type="month" value={month} onChange={e => setMonth(e.target.value)} className="h-[38px] rounded-lg border border-bone bg-white px-3 text-[13px] text-carbon focus:outline-none focus:border-brand-royal" /></label>
              : <Input label="Tax year (July–June)" value={year} maxLength={7} onChange={e => setYear(e.target.value)} placeholder="2026-27" />}
          </div>
          <p className="m-0 text-[12px] text-slate">{FILING_KINDS.find(k => k.value === kind)?.hint}</p>
          {canFullIds
            ? <label className="flex items-center gap-2 text-[13px] text-carbon cursor-pointer select-none"><input type="checkbox" checked={full} onChange={e => setFull(e.target.checked)} className="size-4 accent-brand-orange" /> Include full CNIC and NTN (logged)</label>
            : <p className="m-0 text-[12px] text-slate">CNIC and NTN are masked. A payroll approver can download them in full.</p>}
          <div className="flex flex-wrap gap-2">
            {(['xlsx', 'csv', 'pdf'] as const).map(f => (
              <Button key={f} size="sm" variant={f === 'xlsx' ? 'primary' : 'outline'} icon={<Download size={13} />} loading={busy === f} disabled={!!busy} onClick={() => void download(f)}>{f === 'xlsx' ? 'Excel' : f.toUpperCase()}</Button>
            ))}
          </div>
        </div>
      </Card>
      <Card title="Annual salary certificate">
        <div className="p-4 grid grid-cols-1 sm:grid-cols-[1fr_160px_auto] gap-3 items-end">
          <Select label="Team member" value={person} onChange={e => setPerson(e.target.value)}>
            <option value="">{people ? 'Choose…' : 'Loading…'}</option>
            {(people ?? []).filter(p => p.hasProfile).map(p => <option key={p.adminId} value={p.adminId}>{personName(p)}</option>)}
          </Select>
          <Input label="Tax year" value={certYear} maxLength={7} onChange={e => setCertYear(e.target.value)} placeholder="2026-27" />
          <Button icon={<Download size={14} />} loading={busy === 'cert'} disabled={!!busy} onClick={() => void cert()}>PDF</Button>
        </div>
        <p className="m-0 px-4 pb-3 text-[12px] text-slate">Gross pay, taxable income and tax deducted per month of the tax year, with the CPR numbers recorded for each month.</p>
      </Card>
    </>
  );
}

// ── Due dates & reminders ──────────────────────────────────────────────────────
function DueSettings() {
  const toast = useToast();
  const { canApprove } = useStatutoryRights();
  const [s, setS] = useState<StatutorySettings | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => { apiStatutorySettings().then(r => { setS(r.data); setError(''); }).catch(e => setError(errMsg(e, 'Could not load the settings.'))); }, []);
  useEffect(load, [load]);
  if (error) return <ErrorBox message={error} onRetry={load} />;
  if (!s) return <SkeletonBox className="h-40 w-full" />;
  const save = async () => {
    setBusy(true);
    try { const r = await apiSaveStatutorySettings({ dueDays: s.dueDays, remindersEnabled: s.remindersEnabled }); setS(r.data); toast.success('Saved. Unpaid statements now use the new due dates.'); }
    catch (e) { toast.error(errMsg(e, 'Could not save.')); } finally { setBusy(false); }
  };
  return (
    <Card title="Due dates and reminders" actions={canApprove && <Button size="sm" icon={<Save size={13} />} loading={busy} onClick={() => void save()}>Save</Button>}>
      <div className="p-4 flex flex-col gap-4">
        <p className="m-0 rounded-lg border border-info-border bg-info-bg px-3 py-2 text-[12.5px] text-info-text">{s.note}</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {AUTHORITIES.map(a => (
            <Input key={a.value} label={`${a.short}: day of the following month`} type="number" min={1} max={28} disabled={!canApprove}
              value={String(s.dueDays[a.value])} onChange={e => setS({ ...s, dueDays: { ...s.dueDays, [a.value]: Number(e.target.value) } })} />
          ))}
        </div>
        <label className="flex items-center gap-2 text-[13px] text-carbon cursor-pointer select-none">
          <input type="checkbox" disabled={!canApprove} checked={s.remindersEnabled} onChange={e => setS({ ...s, remindersEnabled: e.target.checked })} className="size-4 accent-brand-orange" />
          E-mail reminders 5 days before the due date and when a payment is overdue
        </label>
        <p className="m-0 text-[12.5px] text-slate">
          {s.recipients.length ? <>Sent to: {s.recipients.join(', ')}. </> : <>No recipients yet. </>}
          Recipients are the finance team set in <Link to="/admin/accounting" className="text-brand-royal">Accounting → Finance pack e-mail</Link>.
        </p>
        {!canApprove && <p className="m-0 text-[12px] text-slate">Only a payroll or accounting approver can change these.</p>}
      </div>
    </Card>
  );
}

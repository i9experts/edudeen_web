import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Eye, Plus, Save, Trash2, UserCog } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { AdminPageHeader } from '@/components/comman/ui/AdminPageHeader';
import { Button } from '@/components/comman/ui/Button';
import { Input, Select } from '@/components/comman/ui/Input';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { useToast } from '@/contexts/ToastContext';
import { fmtAmount, fmtDay } from '@/api/services/accounting';
import {
  BONUS_METRICS, CLAIM_TYPES, INCENTIVE_METRICS, apiPayIdentity, apiPayProfile, apiSavePayProfile, metricLabel,
  type Allowance, type BonusTier, type ClaimRate, type IncentiveRule, type PayVersion, type ProfileDetail,
} from '@/api/services/payroll';
import { Card, DateField, ErrorBox } from '../accounting/acctShared';
import { errMsg } from '../accounting/acctUtils';
import { Pill } from './payrollShared';
import { personName, usePayRights, usePeople } from './payrollUtils';

const thisMonth = () => new Date().toISOString().slice(0, 7);
const nextMonth = (m: string) => { const [y, mo] = m.split('-').map(Number); return mo === 12 ? `${y + 1}-01` : `${y}-${String(mo + 1).padStart(2, '0')}`; };
const blankVersion = (from: string): PayVersion => ({
  effectiveFrom: from, workerType: 'employee', baseMonthlySalary: 0, monthlyRetainer: 0, allowances: [], incentiveRules: [], bonusTiers: [], claimRates: [],
  eobiEnabled: true, pfEnabled: false, pfEmployeePct: 0, pfEmployerPct: 0, withholdingPct: 0, note: '',
});
const n = (v: string) => (v === '' ? 0 : Number(v));
const optN = (v: string) => (v === '' ? null : Number(v));

/** One person's pay profile: identity/bank (encrypted), manager, and versioned pay with incentives and bonuses. */
export function AdminPayProfile() {
  const { adminId = '' } = useParams();
  const toast = useToast();
  const { canPrepare, canApprove } = usePayRights();
  const people = usePeople();
  const [data, setData] = useState<ProfileDetail | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [person, setPerson] = useState({ designation: '', joiningDate: '', exitDate: '', managerId: '', active: true, bankName: '', accountTitle: '', eobiNumber: '' });
  const [secrets, setSecrets] = useState({ cnic: '', ntn: '', bankAccount: '' });
  const [v, setV] = useState<PayVersion>(blankVersion(thisMonth()));
  const [identity, setIdentity] = useState<Record<string, string | null> | null>(null);
  usePageTitle(data ? `Pay — ${personName(data)}` : 'Pay profile');

  const load = useCallback(() => {
    apiPayProfile(adminId).then(r => {
      const d = r.data;
      setData(d);
      setError('');
      const p = d.profile;
      setPerson({
        designation: p?.designation ?? '', joiningDate: p?.joiningDate?.slice(0, 10) ?? '', exitDate: p?.exitDate?.slice(0, 10) ?? '',
        managerId: p?.managerId ?? '', active: p?.active ?? true, bankName: p?.bankName ?? '', accountTitle: p?.accountTitle ?? '', eobiNumber: p?.eobiNumber ?? '',
      });
      const latest = p?.versions?.[0];
      const from = d.lockedThrough ? (nextMonth(d.lockedThrough) > thisMonth() ? nextMonth(d.lockedThrough) : thisMonth()) : (latest?.effectiveFrom ?? thisMonth());
      setV(latest ? { ...latest, effectiveFrom: d.lockedThrough && latest.effectiveFrom <= d.lockedThrough ? from : latest.effectiveFrom } : blankVersion(from));
    }).catch(e => setError(errMsg(e, 'Could not load this pay profile.')));
  }, [adminId]);
  useEffect(load, [load]);

  const save = async () => {
    setSaving(true);
    try {
      const r = await apiSavePayProfile(adminId, {
        designation: person.designation || null, joiningDate: person.joiningDate || null, exitDate: person.exitDate || null,
        managerId: person.managerId || null, active: person.active, bankName: person.bankName || null, accountTitle: person.accountTitle || null, eobiNumber: person.eobiNumber.trim() || null,
        ...(secrets.cnic ? { cnic: secrets.cnic } : {}), ...(secrets.ntn ? { ntn: secrets.ntn } : {}), ...(secrets.bankAccount ? { bankAccount: secrets.bankAccount } : {}),
        version: v,
      });
      setData(r.data);
      setSecrets({ cnic: '', ntn: '', bankAccount: '' });
      toast.success('Pay profile saved.');
      load();
    } catch (e) { toast.error(errMsg(e, 'Could not save.')); } finally { setSaving(false); }
  };
  const reveal = async () => {
    try { const r = await apiPayIdentity(adminId); setIdentity(r.data); } catch (e) { toast.error(errMsg(e, 'Could not load the details.')); }
  };

  if (error) return <div className="px-4 sm:px-7 py-5"><ErrorBox message={error} onRetry={load} /></div>;
  if (!data) return <div className="px-4 sm:px-7 py-5"><SkeletonBox className="h-64 w-full" /></div>;
  const p = data.profile;
  const contractor = v.workerType === 'contractor';
  const ro = !canPrepare;
  const setList = <K extends 'allowances' | 'incentiveRules' | 'bonusTiers' | 'claimRates'>(key: K, list: PayVersion[K]) => setV(prev => ({ ...prev, [key]: list }));

  return (
    <>
      <AdminPageHeader title={personName(data)} subtitle={data.email ?? ''} icon={<UserCog size={18} />}
        actions={<>
          <Link to="/admin/payroll/profiles" className="inline-flex items-center gap-1 text-[13px] text-slate no-underline hover:text-carbon"><ArrowLeft size={14} /> Pay profiles</Link>
          {canPrepare && <Button size="sm" icon={<Save size={13} />} loading={saving} onClick={() => void save()}>Save</Button>}
        </>} />
      <div className="px-4 sm:px-7 py-5 flex flex-col gap-4 max-w-5xl">
        {!p && <div className="rounded-lg border border-info-border bg-info-bg px-4 py-3 text-[13px] text-info-text">No pay profile yet. Fill in the details below and save to put {personName(data)} on payroll.</div>}

        <Card title="Person">
          <div className="p-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <Input label="Designation" value={person.designation} disabled={ro} onChange={e => setPerson({ ...person, designation: e.target.value })} placeholder="e.g. Store operator" />
            <DateField label="Joining date" value={person.joiningDate} onChange={x => setPerson({ ...person, joiningDate: x })} />
            <DateField label="Exit date (if leaving)" value={person.exitDate} onChange={x => setPerson({ ...person, exitDate: x })} />
            <Select label="Manager (approves their claims)" value={person.managerId} disabled={ro} onChange={e => setPerson({ ...person, managerId: e.target.value })}>
              <option value="">No manager</option>
              {(people ?? []).filter(x => x.adminId !== adminId).map(x => <option key={x.adminId} value={x.adminId}>{personName(x)}</option>)}
            </Select>
            <label className="flex items-center gap-2 text-[13px] text-charcoal self-end pb-2">
              <input type="checkbox" checked={person.active} disabled={ro} onChange={e => setPerson({ ...person, active: e.target.checked })} /> On payroll
            </label>
          </div>
        </Card>

        <Card title="Identity & bank (stored encrypted)" actions={canApprove && p ? <Button size="sm" variant="ghost" icon={<Eye size={13} />} onClick={() => void reveal()}>Show full details</Button> : undefined}>
          <div className="p-4 grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <Input label="CNIC" value={secrets.cnic} disabled={ro} onChange={e => setSecrets({ ...secrets, cnic: e.target.value })} placeholder={p?.cnic ?? '35202-1234567-1'} />
            <Input label="NTN (if any)" value={secrets.ntn} disabled={ro} onChange={e => setSecrets({ ...secrets, ntn: e.target.value })} placeholder={p?.ntn ?? 'Optional'} />
            <Input label="Bank name" value={person.bankName} disabled={ro} onChange={e => setPerson({ ...person, bankName: e.target.value })} />
            <Input label="EOBI number (optional)" value={person.eobiNumber} maxLength={30} disabled={ro} onChange={e => setPerson({ ...person, eobiNumber: e.target.value })} />
            <Input label="Account title" value={person.accountTitle} disabled={ro} onChange={e => setPerson({ ...person, accountTitle: e.target.value })} />
            <Input label="Account number / IBAN" value={secrets.bankAccount} disabled={ro} onChange={e => setSecrets({ ...secrets, bankAccount: e.target.value })} placeholder={p?.bankAccount ?? 'PK..'} />
          </div>
          <p className="px-4 pb-3 m-0 text-[12px] text-slate">Saved values only show their last 4 characters. Leave a field empty to keep it.</p>
          {identity && <p className="px-4 pb-3 m-0 text-[12.5px] text-carbon">CNIC {identity.cnic ?? '—'} · NTN {identity.ntn ?? '—'} · Account {identity.bankAccount ?? '—'}</p>}
        </Card>

        <Card title="Pay" actions={data.lockedThrough ? <Pill tone="muted">Approved through {data.lockedThrough}</Pill> : undefined}>
          <div className="p-4 flex flex-col gap-4">
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <label className="flex flex-col gap-1.5 text-[12px] font-medium text-charcoal">
                Applies from (month)
                <input type="month" value={v.effectiveFrom} disabled={ro} onChange={e => setV({ ...v, effectiveFrom: e.target.value })}
                  className="h-[38px] rounded-lg border border-bone bg-white px-3 text-[13px] text-carbon focus:outline-none focus:border-brand-royal" />
              </label>
              <Select label="Engaged as" value={v.workerType} disabled={ro} onChange={e => setV({ ...v, workerType: e.target.value as PayVersion['workerType'] })}>
                <option value="employee">Employee (salary tax, EOBI)</option><option value="contractor">Contractor (no salary tax)</option>
              </Select>
              <Input label="Basic salary / month" type="number" min={0} value={String(v.baseMonthlySalary)} disabled={ro} onChange={e => setV({ ...v, baseMonthlySalary: n(e.target.value) })} />
              <Input label="Monthly retainer" type="number" min={0} value={String(v.monthlyRetainer)} disabled={ro} onChange={e => setV({ ...v, monthlyRetainer: n(e.target.value) })} />
            </div>
            {contractor ? (
              <div className="grid sm:grid-cols-4 gap-3">
                <Input label="Withholding tax %" type="number" min={0} max={100} value={String(v.withholdingPct)} disabled={ro} onChange={e => setV({ ...v, withholdingPct: n(e.target.value) })} />
              </div>
            ) : (
              <div className="flex flex-wrap items-end gap-4">
                <label className="flex items-center gap-2 text-[13px] pb-2"><input type="checkbox" checked={v.eobiEnabled} disabled={ro} onChange={e => setV({ ...v, eobiEnabled: e.target.checked })} /> EOBI</label>
                <label className="flex items-center gap-2 text-[13px] pb-2"><input type="checkbox" checked={v.pfEnabled} disabled={ro} onChange={e => setV({ ...v, pfEnabled: e.target.checked })} /> Provident fund</label>
                {v.pfEnabled && <>
                  <div className="w-36"><Input label="PF employee %" type="number" min={0} max={100} value={String(v.pfEmployeePct)} disabled={ro} onChange={e => setV({ ...v, pfEmployeePct: n(e.target.value) })} /></div>
                  <div className="w-36"><Input label="PF employer %" type="number" min={0} max={100} value={String(v.pfEmployerPct)} disabled={ro} onChange={e => setV({ ...v, pfEmployerPct: n(e.target.value) })} /></div>
                </>}
              </div>
            )}

            <ListEditor title="Fixed allowances (every month, prorated)" ro={ro} items={v.allowances} onChange={l => setList('allowances', l)}
              blank={(): Allowance => ({ name: '', amount: 0, taxable: true })}
              row={(a, set) => <>
                <Input aria-label="Allowance" placeholder="Petrol, Lunch, Mobile…" value={a.name} disabled={ro} onChange={e => set({ name: e.target.value })} />
                <Input aria-label="Amount" type="number" min={0} value={String(a.amount)} disabled={ro} onChange={e => set({ amount: n(e.target.value) })} />
                <label className="flex items-center gap-1.5 text-[12px] text-slate whitespace-nowrap"><input type="checkbox" checked={a.taxable} disabled={ro} onChange={e => set({ taxable: e.target.checked })} /> Taxable</label>
              </>} cols="grid-cols-[1fr_140px_90px]" />

            <ListEditor title="Incentives (counted automatically each month)" ro={ro} items={v.incentiveRules} onChange={l => setList('incentiveRules', l)}
              blank={(): IncentiveRule => ({ metric: 'products_listed', rate: 0, minThreshold: null, cap: null })}
              row={(r, set) => <>
                <Select aria-label="Counts" value={r.metric} disabled={ro} onChange={e => set({ metric: e.target.value as IncentiveRule['metric'] })}>
                  {INCENTIVE_METRICS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                </Select>
                <Input aria-label={r.metric === 'managed_store_commission' ? 'Percent' : 'PKR per unit'} type="number" min={0} placeholder={r.metric === 'managed_store_commission' ? '% of commission' : 'PKR each'} value={String(r.rate)} disabled={ro} onChange={e => set({ rate: n(e.target.value) })} />
                <Input aria-label="Minimum" type="number" min={0} placeholder="Min to qualify" value={r.minThreshold == null ? '' : String(r.minThreshold)} disabled={ro} onChange={e => set({ minThreshold: optN(e.target.value) })} />
                <Input aria-label="Cap" type="number" min={0} placeholder="Max PKR" value={r.cap == null ? '' : String(r.cap)} disabled={ro} onChange={e => set({ cap: optN(e.target.value) })} />
              </>} cols="grid-cols-[1.4fr_110px_110px_110px]"
              hint="Rate is PKR per unit (or % for managed-store commission). Nothing is paid below the minimum; at or above it every unit counts. The cap limits the payout." />

            <ListEditor title="Performance bonus tiers" ro={ro} items={v.bonusTiers} onChange={l => setList('bonusTiers', l)}
              blank={(): BonusTier => ({ metric: 'on_time_pct', threshold: 95, bonus: 0, minSample: 10 })}
              row={(t, set) => <>
                <Select aria-label="Measure" value={t.metric} disabled={ro} onChange={e => set({ metric: e.target.value as BonusTier['metric'] })}>
                  {BONUS_METRICS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
                </Select>
                <Input aria-label="At least" type="number" min={0} placeholder="At least" value={String(t.threshold)} disabled={ro} onChange={e => set({ threshold: n(e.target.value) })} />
                <Input aria-label="Bonus" type="number" min={0} placeholder="Bonus PKR" value={String(t.bonus)} disabled={ro} onChange={e => set({ bonus: n(e.target.value) })} />
                <Input aria-label="Minimum sample" type="number" min={0} placeholder="Min sample" value={t.minSample == null ? '' : String(t.minSample)} disabled={ro} onChange={e => set({ minSample: optN(e.target.value) })} />
              </>} cols="grid-cols-[1.4fr_110px_110px_110px]"
              hint="Per measure, only the highest tier reached pays. % measures need the minimum sample (e.g. 10 shipments) to count." />

            <ListEditor title="Claim rates (optional)" ro={ro} items={v.claimRates} onChange={l => setList('claimRates', l)}
              blank={(): ClaimRate => ({ type: 'visit', rate: 0 })}
              row={(c, set) => <>
                <Select aria-label="Claim type" value={c.type} disabled={ro} onChange={e => set({ type: e.target.value as ClaimRate['type'] })}>
                  {CLAIM_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                </Select>
                <Input aria-label="Rate" type="number" min={0} placeholder="PKR per unit" value={String(c.rate)} disabled={ro} onChange={e => set({ rate: n(e.target.value) })} />
              </>} cols="grid-cols-[1fr_140px]"
              hint="With a rate, a claim is quantity × rate (e.g. a visit = PKR 500). Without one, the person enters the amount and attaches a receipt." />

            <Input label="Note about this change" value={v.note ?? ''} disabled={ro} onChange={e => setV({ ...v, note: e.target.value })} placeholder="e.g. Annual increment" />
          </div>
        </Card>

        {p && p.versions.length > 0 && (
          <Card title="Pay history">
            <div className="divide-y divide-bone">
              {p.versions.map(x => (
                <div key={x.effectiveFrom} className="px-4 py-2.5 text-[12.5px] flex flex-wrap gap-x-4 gap-y-1">
                  <strong>From {x.effectiveFrom}</strong>
                  <span>{x.workerType === 'contractor' ? 'Contractor' : 'Employee'}</span>
                  <span>Basic {fmtAmount(x.baseMonthlySalary)}</span>
                  {x.monthlyRetainer > 0 && <span>Retainer {fmtAmount(x.monthlyRetainer)}</span>}
                  {x.allowances.length > 0 && <span>Allowances {x.allowances.map(a => `${a.name} ${fmtAmount(a.amount)}`).join(', ')}</span>}
                  {x.incentiveRules.length > 0 && <span>Incentives: {x.incentiveRules.map(r => metricLabel(r.metric)).join(', ')}</span>}
                  {x.note && <span className="text-slate">{x.note}</span>}
                </div>
              ))}
            </div>
            {p.history.length > 0 && (
              <div className="px-4 py-3 border-t border-bone text-[12px] text-slate">
                {p.history.slice().reverse().slice(0, 15).map((h, i) => <p key={i} className="m-0">{fmtDay(h.at)} · {h.action}: {h.fields.join(', ')}</p>)}
              </div>
            )}
          </Card>
        )}
      </div>
    </>
  );
}

function ListEditor<T>({ title, items, onChange, blank, row, cols, hint, ro }: {
  title: string; items: T[]; onChange: (l: T[]) => void; blank: () => T; row: (item: T, set: (patch: Partial<T>) => void) => ReactNode; cols: string; hint?: string; ro: boolean;
}) {
  return (
    <div>
      <p className="m-0 mb-1.5 text-[12.5px] font-semibold text-charcoal">{title}</p>
      {hint && <p className="m-0 mb-2 text-[12px] text-slate">{hint}</p>}
      <div className="flex flex-col gap-2">
        {items.map((it, i) => (
          <div key={i} className="flex items-center gap-2">
            <div className={`grid ${cols} gap-2 items-center flex-1 min-w-0`}>{row(it, patch => onChange(items.map((x, j) => (j === i ? { ...x, ...patch } : x))))}</div>
            {!ro && <button type="button" aria-label="Remove" className="bg-transparent border-none cursor-pointer text-slate p-1" onClick={() => onChange(items.filter((_, j) => j !== i))}><Trash2 size={14} /></button>}
          </div>
        ))}
        {!items.length && <p className="m-0 text-[12.5px] text-slate">None.</p>}
        {!ro && <div><Button size="sm" variant="outline" icon={<Plus size={13} />} onClick={() => onChange([...items, blank()])}>Add</Button></div>}
      </div>
    </div>
  );
}

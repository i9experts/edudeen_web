import { useCallback, useEffect, useState } from 'react';
import { BadgeCheck, Landmark, Plus, Save, Trash2 } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { AdminPageHeader } from '@/components/comman/ui/AdminPageHeader';
import { Button } from '@/components/comman/ui/Button';
import { Input } from '@/components/comman/ui/Input';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { useToast } from '@/contexts/ToastContext';
import { fmtAmount, fmtDay } from '@/api/services/accounting';
import { apiSaveTaxYear, apiTaxYears, apiVerifyTaxYear, type TaxSlab, type TaxYear } from '@/api/services/payroll';
import { Card, ErrorBox } from '../accounting/acctShared';
import { errMsg } from '../accounting/acctUtils';
import { Pill, TaxVerificationBanner } from './payrollShared';
import { usePayRights } from './payrollUtils';

const nextYear = (y: string) => { const s = Number(y.slice(0, 4)) + 1; return `${s}-${String((s + 1) % 100).padStart(2, '0')}`; };

/** Salaried tax slabs, surcharge and EOBI per tax year (July–June). Any edit needs re-verification before payroll approval. */
export function AdminPayrollTax() {
  usePageTitle('Tax settings');
  const toast = useToast();
  const { canPrepare, canApprove } = usePayRights();
  const [years, setYears] = useState<TaxYear[] | null>(null);
  const [error, setError] = useState('');
  const [sel, setSel] = useState('');
  const [draft, setDraft] = useState<TaxYear | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = useCallback((pick?: string) => {
    apiTaxYears().then(r => {
      setYears(r.data);
      setError('');
      const y = r.data.find(x => x.year === (pick ?? sel)) ?? r.data[0];
      if (y) { setSel(y.year); setDraft(JSON.parse(JSON.stringify(y)) as TaxYear); }
    }).catch(e => setError(errMsg(e, 'Could not load tax settings.')));
  }, [sel]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- first load only; later loads pass the year to keep
  useEffect(() => load(), []);

  const pick = (y: string) => { const t = years?.find(x => x.year === y); if (t) { setSel(y); setDraft(JSON.parse(JSON.stringify(t)) as TaxYear); } };
  const setSlab = (i: number, patch: Partial<TaxSlab>) => setDraft(d => (d ? { ...d, slabs: d.slabs.map((s, j) => (j === i ? { ...s, ...patch } : s)) } : d));
  const addYear = () => {
    const latest = years?.[0];
    if (!latest) return;
    const y = nextYear(latest.year);
    if (years?.some(x => x.year === y)) { pick(y); return; }
    setSel(y);
    setDraft({ ...JSON.parse(JSON.stringify(latest)) as TaxYear, _id: '', year: y, needsVerification: true, source: `Copy of ${latest.year}`, verifiedAt: null, verifiedBy: null });
  };
  const save = async () => {
    if (!draft) return;
    setBusy('save');
    try { await apiSaveTaxYear(draft.year, { slabs: draft.slabs, surcharge: draft.surcharge, eobi: draft.eobi, notes: draft.notes, source: draft.source }); toast.success('Saved. Mark the year verified once it is checked.'); load(draft.year); }
    catch (e) { toast.error(errMsg(e, 'Could not save.')); } finally { setBusy(null); }
  };
  const verify = async () => {
    if (!draft || !window.confirm(`Confirm the ${draft.year} slabs, surcharge and EOBI figures match the Finance Act and EOBI rules for that year?`)) return;
    setBusy('verify');
    try { await apiVerifyTaxYear(draft.year); toast.success(`${draft.year} verified.`); load(draft.year); }
    catch (e) { toast.error(errMsg(e, 'Could not verify.')); } finally { setBusy(null); }
  };

  const num = (v: string) => (v === '' ? 0 : Number(v));
  return (
    <>
      <AdminPageHeader title="Tax settings" subtitle="Salaried income tax slabs, surcharge and EOBI per tax year. These change every budget: check them each July." icon={<Landmark size={18} />}
        actions={canPrepare ? <Button size="sm" variant="outline" icon={<Plus size={13} />} onClick={addYear}>Next tax year</Button> : undefined} />
      <div className="px-4 sm:px-7 py-5 flex flex-col gap-4 max-w-4xl">
        <TaxVerificationBanner years={years} />
        {error && <ErrorBox message={error} onRetry={() => load()} />}
        {!years && !error && <SkeletonBox className="h-48 w-full" />}
        {years && draft && (
          <>
            <div className="flex gap-1.5 flex-wrap">
              {[...years.map(y => y.year), ...(years.some(y => y.year === draft.year) ? [] : [draft.year])].map(y => (
                <button key={y} type="button" onClick={() => pick(y)}
                  className={`rounded-full border px-3 py-1 text-[12.5px] cursor-pointer ${sel === y ? 'border-brand-orange bg-brand-pale-orange text-brand-orange font-semibold' : 'border-bone bg-white text-charcoal'}`}>{y}</button>
              ))}
            </div>
            <Card title={`Tax year ${draft.year}`} actions={<>
              {draft.needsVerification ? <Pill tone="warn">Needs verification</Pill> : <Pill tone="good">Verified {fmtDay(draft.verifiedAt)}</Pill>}
              {canApprove && draft._id && draft.needsVerification && <Button size="sm" icon={<BadgeCheck size={13} />} loading={busy === 'verify'} onClick={() => void verify()}>Mark verified</Button>}
              {canPrepare && <Button size="sm" variant="outline" icon={<Save size={13} />} loading={busy === 'save'} onClick={() => void save()}>Save</Button>}
            </>}>
              <div className="p-4 flex flex-col gap-4">
                {draft.source && <p className="m-0 text-[12.5px] text-slate">Source: {draft.source}</p>}
                <div className="overflow-x-auto">
                  <table className="w-full text-[13px] min-w-[560px]">
                    <thead><tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-bone">
                      <th className="py-2 pr-2 font-semibold">Income above (PKR)</th><th className="py-2 pr-2 font-semibold">Up to</th><th className="py-2 pr-2 font-semibold">Fixed tax</th><th className="py-2 pr-2 font-semibold">% of amount above</th><th />
                    </tr></thead>
                    <tbody>
                      {draft.slabs.map((s, i) => (
                        <tr key={i} className="border-b border-bone last:border-0">
                          <td className="py-1.5 pr-2"><Input aria-label="From" type="number" min={0} value={String(s.from)} disabled={!canPrepare} onChange={e => setSlab(i, { from: num(e.target.value) })} /></td>
                          <td className="py-1.5 pr-2"><Input aria-label="To" type="number" min={0} placeholder="No limit" value={s.to == null ? '' : String(s.to)} disabled={!canPrepare} onChange={e => setSlab(i, { to: e.target.value === '' ? null : Number(e.target.value) })} /></td>
                          <td className="py-1.5 pr-2"><Input aria-label="Fixed" type="number" min={0} value={String(s.fixed)} disabled={!canPrepare} onChange={e => setSlab(i, { fixed: num(e.target.value) })} /></td>
                          <td className="py-1.5 pr-2"><Input aria-label="Rate" type="number" min={0} max={100} value={String(s.rate)} disabled={!canPrepare} onChange={e => setSlab(i, { rate: num(e.target.value) })} /></td>
                          <td className="py-1.5 text-right">{canPrepare && <button type="button" aria-label="Remove slab" className="bg-transparent border-none cursor-pointer text-slate p-1" onClick={() => setDraft({ ...draft, slabs: draft.slabs.filter((_, j) => j !== i) })}><Trash2 size={14} /></button>}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                {canPrepare && <div><Button size="sm" variant="outline" icon={<Plus size={13} />} onClick={() => setDraft({ ...draft, slabs: [...draft.slabs, { from: draft.slabs[draft.slabs.length - 1]?.to ?? 0, to: null, fixed: 0, rate: 0 }] })}>Add slab</Button></div>}
                <p className="m-0 text-[12px] text-slate">Example: “above 600,000 up to 1,200,000, fixed 0, 1%” means 1% of the amount exceeding 600,000. Each slab must start where the previous one ends; the last has no upper limit.</p>
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <Input label="Surcharge when income above" type="number" min={0} value={String(draft.surcharge?.threshold ?? '')} disabled={!canPrepare}
                    onChange={e => setDraft({ ...draft, surcharge: { threshold: num(e.target.value), pct: draft.surcharge?.pct ?? 0 } })} />
                  <Input label="Surcharge % of tax" type="number" min={0} max={100} value={String(draft.surcharge?.pct ?? '')} disabled={!canPrepare}
                    onChange={e => setDraft({ ...draft, surcharge: { threshold: draft.surcharge?.threshold ?? 0, pct: num(e.target.value) } })} />
                </div>
                <div className="grid sm:grid-cols-3 gap-3">
                  <Input label="EOBI minimum wage (PKR)" type="number" min={0} value={String(draft.eobi.minimumWage)} disabled={!canPrepare} onChange={e => setDraft({ ...draft, eobi: { ...draft.eobi, minimumWage: num(e.target.value) } })} />
                  <Input label="EOBI employee %" type="number" min={0} max={100} value={String(draft.eobi.employeePct)} disabled={!canPrepare} onChange={e => setDraft({ ...draft, eobi: { ...draft.eobi, employeePct: num(e.target.value) } })} />
                  <Input label="EOBI employer %" type="number" min={0} max={100} value={String(draft.eobi.employerPct)} disabled={!canPrepare} onChange={e => setDraft({ ...draft, eobi: { ...draft.eobi, employerPct: num(e.target.value) } })} />
                </div>
                <p className="m-0 text-[12px] text-slate">
                  EOBI is a flat monthly amount on the minimum wage: employee {fmtAmount((draft.eobi.minimumWage * draft.eobi.employeePct) / 100)}, employer {fmtAmount((draft.eobi.minimumWage * draft.eobi.employerPct) / 100)} PKR.
                  Saving any change marks the year “needs verification” again.
                </p>
              </div>
            </Card>
          </>
        )}
      </div>
    </>
  );
}

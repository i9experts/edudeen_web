import { useState } from 'react';
import { clsx } from 'clsx';
import { GraduationCap, Loader2 } from 'lucide-react';
import { apiEditProfile, type InstituteInfo, type ProfileData } from '@/api/services/auth';
import { Card } from '@/components/comman/ui';
import { useToast } from '@/contexts/ToastContext';

const INPUT_CLS = 'w-full py-[11px] px-[14px] text-[13px] border border-bone rounded-[10px] outline-none text-charcoal bg-white box-border focus:border-brand-orange focus:ring-2 focus:ring-brand-orange/10 transition-colors';
const LABEL_CLS = 'text-[12px] font-medium text-graphite mb-[6px] block';
const ERR_CLS = 'text-[12px] text-error mt-1';
const NTN_RE = /^[0-9A-Za-z-]{5,20}$/;

const EMPTY: InstituteInfo = { name: '', city: '', contactPerson: '', ntn: '' };

/** Optional school / institute details. Used to fill "Billed to" on invoices. Buyers only. */
export function InstituteCard({ profile, onSaved }: { profile: ProfileData | null; onSaved: () => void }) {
  const toast = useToast();
  const saved = profile?.institute ?? null;
  // Parent mounts this only once the profile is loaded; re-keyed on save so the form restarts from the stored values.
  const [form, setForm] = useState<InstituteInfo>({ ...EMPTY, ...(saved ?? {}) });
  const [errors, setErrors] = useState<{ name?: string; ntn?: string }>({});
  const [busy, setBusy] = useState(false);

  const set = (k: keyof InstituteInfo, v: string) => { setForm(f => ({ ...f, [k]: v })); setErrors(e => ({ ...e, [k]: undefined })); };
  const clean = (): InstituteInfo => ({ name: form.name.trim(), city: form.city.trim(), contactPerson: form.contactPerson.trim(), ntn: form.ntn.trim() });
  const isEmpty = (v: InstituteInfo) => !v.name && !v.city && !v.contactPerson && !v.ntn;

  const dirty = JSON.stringify(clean()) !== JSON.stringify({ ...EMPTY, ...(saved ?? {}) });

  const save = async () => {
    const v = clean();
    const next: { name?: string; ntn?: string } = {};
    if (!isEmpty(v) && v.name.length < 2) next.name = 'Institute name is required.';
    if (/[<>]/.test(v.name + v.city + v.contactPerson)) next.name = next.name ?? 'Text cannot contain < or >.';
    if (v.ntn && !NTN_RE.test(v.ntn)) next.ntn = 'NTN can have letters, numbers and dashes only (5-20 characters).';
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      await apiEditProfile({ institute: isEmpty(v) ? null : v });
      toast.success(isEmpty(v) ? 'Institute details removed' : 'Institute details saved');
      onSaved();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save institute details.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card padding="none" className="rounded-2xl overflow-hidden">
      <div className="p-6">
        <div className="flex items-center gap-2.5 mb-1">
          <div className="w-8 h-8 rounded-[9px] bg-brand-pale-orange flex items-center justify-center shrink-0">
            <GraduationCap size={15} className="text-brand-orange" />
          </div>
          <p className="text-[13px] font-bold text-charcoal">School or institute (optional)</p>
        </div>
        <p className="text-[12.5px] text-slate mb-4">Buying for a school, academy or madrasa? Save its details once and we fill them in on your invoices.</p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2">
            <label htmlFor="inst-name" className={LABEL_CLS}>Institute name</label>
            <input id="inst-name" value={form.name} maxLength={120} onChange={e => set('name', e.target.value)} aria-invalid={!!errors.name} className={clsx(INPUT_CLS, errors.name && 'border-error')} />
            {errors.name && <p role="alert" className={ERR_CLS}>{errors.name}</p>}
          </div>
          <div>
            <label htmlFor="inst-city" className={LABEL_CLS}>City</label>
            <input id="inst-city" value={form.city} maxLength={60} onChange={e => set('city', e.target.value)} className={INPUT_CLS} />
          </div>
          <div>
            <label htmlFor="inst-person" className={LABEL_CLS}>Contact person</label>
            <input id="inst-person" value={form.contactPerson} maxLength={80} onChange={e => set('contactPerson', e.target.value)} className={INPUT_CLS} />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="inst-ntn" className={LABEL_CLS}>NTN (optional)</label>
            <input id="inst-ntn" value={form.ntn} maxLength={20} onChange={e => set('ntn', e.target.value)} aria-invalid={!!errors.ntn} className={clsx(INPUT_CLS, errors.ntn && 'border-error')} />
            {errors.ntn && <p role="alert" className={ERR_CLS}>{errors.ntn}</p>}
          </div>
        </div>

        <button
          type="button"
          onClick={save}
          disabled={busy || !dirty}
          className={clsx(
            'mt-5 px-7 py-[11px] min-h-[44px] bg-brand-orange border-none rounded-[10px] text-[13px] font-semibold text-white inline-flex items-center gap-2',
            busy || !dirty ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:bg-brand-deep-orange transition-colors',
          )}
        >
          {busy && <Loader2 size={13} className="animate-spin" />}
          {busy ? 'Saving…' : 'Save institute details'}
        </button>
      </div>
    </Card>
  );
}

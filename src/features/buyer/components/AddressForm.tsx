import { lazy, Suspense, useId, useRef, useState, type HTMLAttributes } from 'react';
import { clsx } from 'clsx';
import { Loader2 } from 'lucide-react';
const LocationPickerMap = lazy(() => import('@/components/comman/ui/LocationPickerMap').then(m => ({ default: m.LocationPickerMap })));
import { apiAddAddress, type Address, type AddressPayload } from '@/api/services/address';

export const INPUT_CLS = 'w-full py-[10px] px-[13px] text-[13px] border border-bone rounded-[9px] outline-none text-charcoal bg-white box-border focus:border-brand-orange focus:ring-2 focus:ring-brand-orange/10 transition-colors';
export const LABEL_CLS = 'text-[12px] font-medium text-graphite mb-[6px] block';

export const EMPTY_ADDRESS_FORM: AddressPayload = {
  label: 'Home', recipientName: '', phoneNumber: '',
  addressLine1: '', addressLine2: '', state: '', city: '', zipCode: '',
  latitude: null, longitude: null,
  isDefault: false,
};

// Province for Pakistan's main cities — lets an address typed as one line at
// sign-up ("House 5, Street 2, Gulshan, Karachi") pre-fill City and State.
const PK_CITY_STATE: Record<string, string> = {
  karachi: 'Sindh', hyderabad: 'Sindh', sukkur: 'Sindh', larkana: 'Sindh',
  lahore: 'Punjab', faisalabad: 'Punjab', rawalpindi: 'Punjab', multan: 'Punjab', gujranwala: 'Punjab',
  sialkot: 'Punjab', bahawalpur: 'Punjab', sargodha: 'Punjab', sahiwal: 'Punjab', gujrat: 'Punjab',
  islamabad: 'Islamabad Capital Territory',
  peshawar: 'Khyber Pakhtunkhwa', abbottabad: 'Khyber Pakhtunkhwa', mardan: 'Khyber Pakhtunkhwa', swat: 'Khyber Pakhtunkhwa',
  quetta: 'Balochistan', gwadar: 'Balochistan',
  gilgit: 'Gilgit-Baltistan', muzaffarabad: 'Azad Kashmir', mirpur: 'Azad Kashmir',
};

/** A new address pre-filled from the account's sign-up details — the one-line
 *  address goes into Address Line 1, and a recognised city name at its end
 *  fills City/State. */
export function addressFromProfile(profile: { name?: string; phone?: string | null; address?: string | null } | null | undefined): AddressPayload {
  const form: AddressPayload = {
    ...EMPTY_ADDRESS_FORM,
    recipientName: profile?.name ?? '',
    phoneNumber: profile?.phone ?? '',
    isDefault: true,
  };
  const raw = (profile?.address ?? '').trim();
  if (!raw) return form;
  const parts = raw.split(',').map(s => s.trim()).filter(Boolean);
  const zip = parts.length > 1 && /^\d{5}$/.test(parts[parts.length - 1]) ? parts.pop()! : '';
  const last = parts[parts.length - 1]?.toLowerCase() ?? '';
  const state = PK_CITY_STATE[last];
  if (state && parts.length > 1) {
    form.city = parts.pop()!;
    form.state = state;
  }
  form.addressLine1 = parts.join(', ');
  form.zipCode = zip;
  return form;
}

const REQUIRED: { key: keyof AddressPayload; label: string }[] = [
  { key: 'recipientName', label: 'Recipient name' },
  { key: 'phoneNumber', label: 'Phone number' },
  { key: 'addressLine1', label: 'Address line 1' },
  { key: 'city', label: 'City' },
  { key: 'state', label: 'State' },
  { key: 'zipCode', label: 'Zip code' },
];

/** Names the required fields still empty, or null when the form is complete. */
export function missingAddressFields(form: AddressPayload): string | null {
  const missing = REQUIRED.filter(f => !String(form[f.key] ?? '').trim()).map(f => f.label);
  return missing.length ? `Please fill in: ${missing.join(', ')}` : null;
}

/** Saves a new address. The API answers a failed save with a bare message and
 *  no data (not an HTTP error), so that case is turned into a thrown error. */
export async function saveNewAddress(form: AddressPayload): Promise<Address> {
  const res = await apiAddAddress(form);
  if (!res?.data?._id) throw new Error(res?.message || 'Failed to save address.');
  return res.data;
}

export const PK_PROVINCES = ['Sindh', 'Punjab', 'Khyber Pakhtunkhwa', 'Balochistan', 'Islamabad Capital Territory', 'Gilgit-Baltistan', 'Azad Kashmir'] as const;

/** Per-field errors (empty object = valid). Mirrors the API rules in address.service.ts. */
export function validateAddress(form: AddressPayload): Partial<Record<keyof AddressPayload, string>> {
  const e: Partial<Record<keyof AddressPayload, string>> = {};
  if (!form.recipientName.trim()) e.recipientName = 'Enter the recipient name';
  if (!/^(?:\+92|92|0)3\d{9}$/.test(form.phoneNumber.replace(/[\s-]/g, ''))) e.phoneNumber = 'Enter a valid mobile number (03XXXXXXXXX or +923XXXXXXXXX)';
  if (form.addressLine1.trim().length < 5) e.addressLine1 = 'Address must be at least 5 characters';
  const city = form.city.trim();
  if (!city) e.city = 'City is required';
  else if (city.length < 2 || !/^[\p{L}][\p{L} ]*$/u.test(city)) e.city = 'Letters and spaces only, at least 2 characters';
  if (!(PK_PROVINCES as readonly string[]).includes(form.state)) e.state = 'Select a province';
  if (!/^\d{5}$/.test(form.zipCode.trim())) e.zipCode = 'Postal code must be exactly 5 digits';
  return e;
}

export function AddrField({ label, value, onChange, placeholder, half, required, error, options, selectPlaceholder = 'Select province', optionLabels, inputMode, autoComplete, type, hint }: {
  label: string; value: string; onChange: (v: string) => void; placeholder?: string; half?: boolean; required?: boolean;
  error?: string; options?: readonly string[];
  /** Select only: the empty first option and the label shown for each value (defaults to the value itself). */
  selectPlaceholder?: string; optionLabels?: Record<string, string>;
  inputMode?: HTMLAttributes<HTMLInputElement>['inputMode']; autoComplete?: string; type?: 'text' | 'tel' | 'email';
  /** Short help under the field, shown while there is no error. */
  hint?: string;
}) {
  const cls = clsx(INPUT_CLS, error && 'border-error focus:border-error focus:ring-error/10');
  const id = useId();
  return (
    <div className={half ? '' : 'sm:col-span-2'}>
      <label htmlFor={id} className={LABEL_CLS}>{label}{required && <span className="text-brand-orange"> *</span>}</label>
      {options ? (
        <select id={id} value={value} onChange={e => onChange(e.target.value)} className={cls} aria-invalid={!!error}>
          <option value="">{selectPlaceholder}</option>
          {options.map(o => <option key={o} value={o}>{optionLabels?.[o] ?? o}</option>)}
        </select>
      ) : (
        <input id={id} type={type ?? 'text'} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} className={cls} aria-invalid={!!error} inputMode={inputMode} autoComplete={autoComplete} />
      )}
      {error ? <p role="alert" className="text-[12px] text-error mt-1">{error}</p> : hint ? <p className="text-[12px] text-slate mt-1">{hint}</p> : null}
    </div>
  );
}

export function AddressForm({ initial, onSave, onCancel, saving, submitLabel = 'Save Address', cancelLabel = 'Discard', note }: {
  initial: AddressPayload; onSave: (d: AddressPayload) => void; onCancel?: () => void; saving: boolean;
  submitLabel?: string; cancelLabel?: string;
  /** Shown above the fields (e.g. "We filled this in from your sign-up"). */
  note?: string;
}) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [form, setForm] = useState<AddressPayload>(initial);
  const [errors, setErrors] = useState<Partial<Record<keyof AddressPayload, string>>>({});
  const set = (k: keyof AddressPayload, v: string | boolean | number | null) => {
    setForm(p => ({ ...p, [k]: v }));
    setErrors(p => (p[k] ? { ...p, [k]: undefined } : p));
  };

  const submit = () => {
    const found = validateAddress(form);
    setErrors(found);
    if (Object.keys(found).length) {
      // Scroll to and focus the first invalid field once the error state has rendered.
      window.setTimeout(() => {
        const el = boxRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
        el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        el?.focus({ preventScroll: true });
      }, 0);
      return;
    }
    onSave(form);
  };

  return (
    <div ref={boxRef} className="border-[1.5px] border-brand-orange rounded-[12px] px-5 py-5 bg-[#fffaf7]">
      {note && <p className="text-[12.5px] text-charcoal bg-white border border-bone rounded-lg px-3 py-2 mb-4">{note}</p>}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2">
          <label className={LABEL_CLS}>Label</label>
          <div className="flex gap-2">
            {(['Home', 'Work', 'Other'] as const).map(l => (
              <button
                key={l} type="button" onClick={() => set('label', l)}
                className={clsx(
                  'px-4 py-[6px] rounded-lg text-[12px] font-semibold cursor-pointer border',
                  form.label === l
                    ? 'border-brand-orange bg-brand-pale-orange text-brand-deep-orange'
                    : 'border-bone bg-white text-slate',
                )}
              >{l}</button>
            ))}
          </div>
        </div>
        <AddrField label="Recipient Name"            value={form.recipientName}      onChange={v => set('recipientName', v)}  placeholder="Full name"        half required error={errors.recipientName} />
        <AddrField label="Phone Number"              value={form.phoneNumber}        onChange={v => set('phoneNumber', v)}    placeholder="e.g. 03001234567" half required error={errors.phoneNumber} />
        <AddrField label="Address Line 1"            value={form.addressLine1}       onChange={v => set('addressLine1', v)}   placeholder="House no, Street" required error={errors.addressLine1} />
        <AddrField label="Address Line 2 (Optional)" value={form.addressLine2 ?? ''} onChange={v => set('addressLine2', v)}   placeholder="Landmark, Area"   />
        <AddrField label="City"                      value={form.city}               onChange={v => set('city', v)}           placeholder="e.g. Karachi"     half required error={errors.city} />
        <AddrField label="State / Province"          value={form.state}              onChange={v => set('state', v)}          half required error={errors.state} options={PK_PROVINCES} />
        <AddrField label="Zip Code"                  value={form.zipCode}            onChange={v => set('zipCode', v)}        placeholder="e.g. 75300"       half required error={errors.zipCode} />
        <div className="sm:col-span-2">
          <Suspense fallback={<div className="h-[220px] rounded-xl bg-cream animate-pulse" aria-hidden />}>
            <LocationPickerMap
              latitude={form.latitude ?? null}
              longitude={form.longitude ?? null}
              onChange={(lat, lng) => setForm(p => ({ ...p, latitude: lat, longitude: lng }))}
            />
          </Suspense>
        </div>
        <label htmlFor="addr-default" className="sm:col-span-2 flex items-center gap-2 min-h-11 cursor-pointer -mx-3 px-3">
          <input
            type="checkbox" id="addr-default"
            checked={form.isDefault ?? false}
            onChange={e => set('isDefault', e.target.checked)}
            className="w-[15px] h-[15px] cursor-pointer accent-brand-orange"
          />
          <span className="text-[12px] text-graphite">
            Set as default address
          </span>
        </label>
      </div>
      <div className="flex gap-[10px] mt-[18px]">
        <button
          type="button" onClick={submit} disabled={saving}
          className={clsx(
            'px-6 min-h-11 rounded-[9px] text-[13px] font-semibold bg-brand-orange text-white border-none flex items-center gap-[6px]',
            saving ? 'cursor-not-allowed opacity-70' : 'cursor-pointer hover:bg-brand-deep-orange transition-colors',
          )}
        >
          {saving && <Loader2 size={13} className="animate-spin" />}
          {saving ? 'Saving…' : submitLabel}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} className="px-[18px] min-h-11 rounded-[9px] text-[13px] border border-bone bg-white text-slate cursor-pointer">
            {cancelLabel}
          </button>
        )}
      </div>
    </div>
  );
}

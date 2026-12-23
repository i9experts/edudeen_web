import { dispatchDaysError } from '@/features/seller/dashboard/shippingRules';
import { FieldErrorsContext } from './fieldErrorsContext';

/** A product's optional video (see API product-video.util). frontFirst = it is the first slide of the product page gallery. */
export interface ProductVideoValue { url: string; posterUrl: string | null; frontFirst: boolean }
import { useState, useEffect, useContext, isValidElement, cloneElement, type ReactNode } from 'react';
import { ChevronDown, Plus, X } from 'lucide-react';
import type { VariantOption } from '@/api/services/product';
import type { PrivateUploadData } from '@/components/comman/ui';
import type { LicenseTierValue } from '@/features/seller/components/products/LearningFields';

/** Shared building blocks of the seller Add / Edit product forms (fields, section card, tag + variant inputs). */

export const inp = 'w-full px-3 py-[10px] text-[14px] border border-bone rounded-lg text-carbon bg-white placeholder:text-[#9aa6ad] outline-none focus:border-brand-royal focus:ring-2 focus:ring-brand-royal/15 transition-[border-color,box-shadow]';
export const ta  = `${inp} resize-y min-h-[110px]`;

export type ProductType = 'physical' | 'digital';
export type ProductStatus = 'draft' | 'active' | 'scheduled';
export type LicenseType = 'personal' | 'single_classroom' | 'school' | 'commercial';
export interface PhysForm {
  name: string; description: string; price: string; compareAtPrice: string;
  stock: string; options: VariantOption[]; shippingWeight: string; subCategoryId: string;
  parcelType: ParcelType; pkgL: string; pkgW: string; pkgH: string;
  /** Optional per-product dispatch time in working days (1-7). '' = use the store's. */
  dispatchDays?: string;
  status: ProductStatus; isListedOnEdudeen: boolean;
  scheduledAt: string; tagInput: string; tags: string[]; images: string[]; descriptionImages: string[]; samplePages: string[]; video: ProductVideoValue | null;
}
/** Error for the optional per-product dispatch days box ('' is fine = store value). */
export function dispatchOverrideError(s: string | undefined): string | null {
  return (s ?? '').trim() === '' ? null : dispatchDaysError(s as string);
}
/** API value: whole days, or null to use the store's. */
export function dispatchOverridePayload(s: string | undefined): number | null {
  const t = (s ?? '').trim();
  return t === '' ? null : Number(t);
}
export type ParcelType = 'document' | 'standard' | 'fragile' | 'bulky';
/** Packed size (cm): all three or none, each 1-200. Returns an error text, or null when fine. */
export function packageSizeError(l: string, w: string, h: string): string | null {
  const vals = [l, w, h].map(v => v.trim());
  if (vals.every(v => v === '')) return null;
  if (vals.some(v => v === '')) return 'Fill length, width and height, or leave all three empty.';
  if (vals.some(v => !Number.isFinite(Number(v)) || Number(v) < 1 || Number(v) > 200)) return 'Each size must be between 1 and 200 cm.';
  return null;
}
export function packageCmPayload(l: string, w: string, h: string): { l: number; w: number; h: number } | null {
  if (packageSizeError(l, w, h) || l.trim() === '') return null;
  return { l: Number(l), w: Number(w), h: Number(h) };
}
export interface DigForm {
  name: string; description: string; price: string; compareAtPrice: string; subCategoryId: string;
  status: ProductStatus; isListedOnEdudeen: boolean;
  scheduledAt: string; tagInput: string; tags: string[]; images: string[]; descriptionImages: string[]; samplePages: string[]; video: ProductVideoValue | null;
  files: PrivateUploadData[]; sampleFile: PrivateUploadData | null; tiers: LicenseTierValue[];
  downloadLimit: string; linkExpiryDays: string; pdfStampingEnabled: boolean; licenseType: LicenseType;
  buyerDeliveryMessage: string; previewEnabled: boolean;
  /** Online practice questions (download products only). Empty list = none. */
  practice: import('./PracticeBuilder').PracticeValue;
}
export const isDigitalFamilyType = (t: ProductType) => t === 'digital';

export function L({ children, req, htmlFor }: { children: ReactNode; req?: boolean; htmlFor?: string }) {
  return (
    <label htmlFor={htmlFor} className="text-[13px] font-bold text-carbon flex items-center gap-1.5 mb-1.5">
      {children}
      {req
        ? <><span aria-hidden className="text-error -ms-0.5">*</span><span className="text-[12px] font-bold text-brand-orange bg-brand-pale-orange rounded-full px-1.5 py-px leading-4">Required</span></>
        : <span className="text-[12px] font-normal text-slate">(optional)</span>}
    </label>
  );
}


export function F({ label, req, hint, htmlFor, children }: { label: string; req?: boolean; hint?: string; htmlFor?: string; children: ReactNode }) {
  const errors = useContext(FieldErrorsContext);
  const error = htmlFor ? errors[htmlFor] : undefined;
  const errId = htmlFor ? `${htmlFor}-err` : undefined;
  // wire a11y attributes onto the control this label points to
  const control = htmlFor && isValidElement<Record<string, unknown>>(children) && children.props.id === htmlFor
    ? cloneElement(children, {
        'aria-required': req || undefined,
        'aria-invalid': error ? true : undefined,
        'aria-describedby': error ? errId : undefined,
        ...(error && typeof children.type === 'string'
          ? { className: `${String(children.props.className ?? '')} !border-error focus:!ring-error/20` }
          : {}),
      })
    : children;
  return (
    <div>
      <L req={req} htmlFor={htmlFor}>{label}</L>
      {control}
      {error && <p id={errId} role="alert" className="text-[12px] text-error mt-1.5">{error}</p>}
      {hint && <p className="text-[12px] text-slate mt-1.5 leading-relaxed">{hint}</p>}
    </div>
  );
}

export type StepNeed = 'required' | 'optional' | 'recommended';
const NEED_STYLE: Record<StepNeed, string> = {
  required:    'bg-brand-pale-orange text-brand-orange',
  recommended: 'bg-[#eaf3e3] text-[#3b6720]',
  optional:    'bg-mist text-slate',
};

/** A titled block inside a step: serif heading, optional required/optional tag and a one-line hint. `id` lets issue links scroll to it. */
export function Block({ title, need, hint, id, children }: { title: string; need?: StepNeed; hint?: string; id?: string; children: ReactNode }) {
  const blockError = useContext(FieldErrorsContext)[id ?? ''];
  return (
    <section id={id} className="bg-white border border-bone rounded-xl px-5 py-5 sm:px-[27px] sm:py-[24px] scroll-mt-32">
      <div className="mb-4">
        <div className="flex items-center gap-2 flex-wrap">
          <h2 className="font-serif font-normal text-[19px] sm:text-[21px] text-carbon leading-tight">{title}</h2>
          {need && <span className={`text-[12px] font-bold uppercase tracking-[0.08em] px-2 py-[2px] rounded-full ${NEED_STYLE[need]}`}>{need}</span>}
        </div>
        {hint && <p className="text-[13px] text-slate mt-1 leading-relaxed">{hint}</p>}
      </div>
      <div>{children}</div>
      {blockError && <p role="alert" className="text-[12px] text-error mt-3">{blockError}</p>}
    </section>
  );
}

/**
 * Collapsed "More options" block for optional / advanced fields. The content stays MOUNTED while collapsed (hidden, not removed)
 * so nothing typed there is lost. Never put a required field in here.
 */
export function MoreOptions({ title = 'More options', hint, children, defaultOpen = false }: { title?: string; hint?: string; children: ReactNode; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(defaultOpen);
  // Content that arrives after mount (an edited product's saved tags) opens the section instead of hiding it.
  useEffect(() => { if (defaultOpen) setOpen(true); }, [defaultOpen]);
  return (
    <div className="border border-bone rounded-xl bg-white">
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open}
        className="w-full flex items-center justify-between gap-3 px-5 py-3.5 bg-transparent border-none cursor-pointer text-start">
        <span className="min-w-0">
          <span className="block text-[14px] font-bold text-carbon">{title} <span className="text-[12px] font-normal text-slate">(optional)</span></span>
          {hint && <span className="block text-[12px] text-slate mt-0.5">{hint}</span>}
        </span>
        <ChevronDown size={18} className={`text-slate shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      <div hidden={!open} className="px-5 pb-5 pt-1 border-t border-bone">
        <div className="flex flex-col gap-4 pt-4">{children}</div>
      </div>
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button type="button" onClick={() => onChange(!checked)}
      role="switch" aria-checked={checked} aria-label={label}
      className="w-10 h-[22px] rounded-[11px] border-none cursor-pointer p-0 relative shrink-0 transition-colors duration-[180ms] before:content-[''] before:absolute before:-inset-y-[10px] before:-inset-x-1"
      style={{ background: checked ? '#174771' : '#C5D2DB' }}>
      <span className="absolute top-[3px] w-4 h-4 rounded-full bg-white border border-charcoal/10 transition-[left] duration-[180ms]"
        style={{ left: checked ? 21 : 3 }} />
    </button>
  );
}

/** Tags plus whatever is still typed in the tag box (comma separated), so a tag the seller typed but didn't confirm isn't lost on save. */
export function withPendingTags(tags: string[], pending: string): string[] {
  const extra = pending.split(',').map(s => s.trim()).filter(Boolean).filter(t => !tags.includes(t));
  return [...tags, ...extra].slice(0, 30);
}

export function TagInput({ tags, input, onInput, onAdd, onRemove }: {
  tags: string[]; input: string;
  onInput: (v: string) => void; onAdd: () => void; onRemove: (i: number) => void;
}) {
  return (
    <div className="border border-bone rounded-lg px-[10px] py-[7px] flex flex-wrap gap-[6px] bg-white min-h-[42px]">
      {tags.map((t, i) => (
        <span key={i} className="bg-brand-pale-orange text-brand-orange border border-brand-orange/20 rounded-[6px] px-2 py-[2px] text-[12px] font-medium flex items-center gap-1">
          {t}
          <button type="button" onClick={() => onRemove(i)} aria-label={`Remove tag ${t}`} data-compact className="bg-transparent border-none cursor-pointer px-1.5 py-1 -my-1 -me-1 text-brand-orange/50 text-[14px] leading-none hover:text-brand-orange">×</button>
        </span>
      ))}
      <input value={input} onChange={e => onInput(e.target.value)} aria-label="Add a tag"
        onKeyDown={e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); onAdd(); } }}
        onBlur={() => { if (input.trim()) onAdd(); }}
        placeholder={tags.length === 0 ? 'Type a tag and press Enter…' : ''}
        className="border-none outline-none text-[12px] flex-[1_1_80px] min-w-[80px] bg-transparent text-charcoal placeholder:text-[#b5b3ac]"
      />
    </div>
  );
}

const MAX_VARIANT_OPTIONS = 10;
const OTHER_ATTR = '__other_attr__';
const MAX_OPTION_VALUE = 40;
export const VARIANT_PRESETS: Record<string, string[]> = {
  Size: ['A4', 'A5', 'A3', 'Small', 'Medium', 'Large', 'Pocket', 'Jumbo'],
  Color: ['Black & White', 'Full Color', 'Red', 'Blue', 'Green', 'Yellow', 'White', 'Black'],
  Format: ['Paperback', 'Hardcover', 'Spiral', 'PDF', 'EPUB', 'Audio', 'Printed + Digital'],
  Language: ['Urdu', 'English', 'Arabic', 'Urdu + English', 'Arabic + Urdu'],
};

/** Seller-defined variant attributes (Color, Size, Material…), up to 10 — same rules the variant API accepts. */
export function VariantOptionsField({ options, onChange }: { options: VariantOption[]; onChange: (next: VariantOption[]) => void }) {
  const [attrSel, setAttrSel] = useState('');
  const [customName, setCustomName] = useState('');
  const name = attrSel === OTHER_ATTR ? customName.trim() : attrSel;
  const nameTaken = !!name && options.some(o => o.name.trim().toLowerCase() === name.toLowerCase());
  const [picks, setPicks] = useState<string[]>([]);
  const [otherOn, setOtherOn] = useState(false);
  const [custom, setCustom] = useState('');
  // several ticked values are saved together in one option, e.g. "Red, Blue, Black" (API limit: 40 characters)
  const customValues = otherOn ? custom.split(/[,،]/).map(s => s.trim()).filter(Boolean) : [];
  const value = [...new Set([...picks, ...customValues].map(v => v.trim()))].join(', ');
  const attrNames = Object.keys(VARIANT_PRESETS).filter(n => !options.some(o => o.name.toLowerCase() === n.toLowerCase()));
  const tooLong = value.length > MAX_OPTION_VALUE;
  const reset = () => { setPicks([]); setOtherOn(false); setCustom(''); };

  function add() {
    if (!canAdd || options.length >= MAX_VARIANT_OPTIONS) return;
    onChange([...options, { name, value }]);
    setAttrSel(''); setCustomName(''); reset();
  }
  const canAdd = !!name && !nameTaken && !!value.trim() && !tooLong;

  return (
    <div className="flex flex-col gap-2">
      {options.length > 0 && (
        <div className="flex flex-col gap-[6px]">
          {options.map((o, i) => (
            <div key={i} className="flex items-center gap-2 bg-brand-pale-orange border border-brand-orange/20 rounded-lg ps-3 pe-2 py-[7px]">
              <span className="flex-1 min-w-0 text-[12px] text-charcoal truncate">
                <span className="font-semibold text-brand-deep-orange">{o.name}</span>
                <span className="text-brand-orange/40 mx-[6px]">/</span>
                {o.value}
              </span>
              <button type="button" onClick={() => onChange(options.filter((_, idx) => idx !== i))}
                aria-label={`Remove ${o.name} ${o.value}`}
                className="bg-transparent border-none cursor-pointer p-1 rounded-md text-brand-orange/50 shrink-0 flex items-center hover:text-brand-orange hover:bg-white/70 transition-colors">
                <X size={12} />
              </button>
            </div>
          ))}
        </div>
      )}
      {options.length < MAX_VARIANT_OPTIONS && (
        <div className="flex flex-col gap-[7px] p-2.5 rounded-lg border border-dashed border-[#d9d6cc] bg-cream/50">
          <div className="grid grid-cols-2 gap-[7px]">
            <select value={attrSel} onChange={e => { setAttrSel(e.target.value); setCustomName(''); reset(); }} aria-label="Variant attribute name"
              className={`${inp} px-2.5 py-[7px] min-h-[40px] text-[12px] bg-white`}>
              <option value="">Choose attribute</option>
              {attrNames.map(n => <option key={n} value={n}>{n}</option>)}
              <option value={OTHER_ATTR}>Other…</option>
            </select>
            {attrSel === OTHER_ATTR ? (
              <input value={customName} onChange={e => setCustomName(e.target.value)} placeholder="Type the attribute (e.g. Edition)" aria-label="Custom attribute name" maxLength={40}
                onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
                className={`${inp} px-2.5 py-[7px] min-h-[40px] text-[12px] bg-white`} />
            ) : (
              <div className="flex items-center text-[12px] text-slate">{name ? 'Tick one or more values' : 'Choose attribute first'}</div>
            )}
          </div>
          {nameTaken && <p role="alert" className="text-[12px] text-error">“{name}” is already added.</p>}
          {attrSel === OTHER_ATTR && !name && <p className="text-[12px] text-slate">Type the attribute name, then add its values below.</p>}          {name && (
            <div role="group" aria-label="Variant attribute values" className="flex flex-wrap gap-[6px]">
              {(VARIANT_PRESETS[name] ?? []).map(v => {
                const on = picks.includes(v);
                return (
                  <label key={v} className={`flex items-center gap-1.5 px-2.5 min-h-[36px] rounded-md border text-[12px] cursor-pointer select-none ${on ? 'border-[#174771] bg-[#174771]/10 text-charcoal font-semibold' : 'border-[#d9d6cc] bg-white text-charcoal'}`}>
                    <input type="checkbox" checked={on} onChange={() => setPicks(p => on ? p.filter(x => x !== v) : [...p, v])} className="accent-[#174771]" />
                    {v}
                  </label>
                );
              })}
              <label className={`flex items-center gap-1.5 px-2.5 min-h-[36px] rounded-md border text-[12px] cursor-pointer select-none ${otherOn ? 'border-[#174771] bg-[#174771]/10 font-semibold' : 'border-[#d9d6cc] bg-white'}`}>
                <input type="checkbox" checked={otherOn} onChange={e => setOtherOn(e.target.checked)} className="accent-[#174771]" />
                Other…
              </label>
            </div>
          )}
          {otherOn && (
            <input value={custom} onChange={e => setCustom(e.target.value)} placeholder={`Type one or more ${name.toLowerCase()} values, separated by commas (e.g. Pink, Orange)`} aria-label="Custom variant values" maxLength={60}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }}
              className={`${inp} px-2.5 py-[7px] min-h-[40px] text-[12px] bg-white`} />
          )}
          {tooLong && <p role="alert" className="text-[12px] text-error">Too long ({value.length}/{MAX_OPTION_VALUE} characters). Untick a value or add the rest as a second attribute.</p>}
          <button type="button" onClick={add} disabled={!canAdd}
            className="flex items-center justify-center gap-1.5 py-[7px] min-h-[40px] rounded-md border-none text-[12px] font-semibold transition-colors"
            style={{ background: canAdd ? '#174771' : '#E8E6DC', color: canAdd ? '#fff' : '#A8A6A0', cursor: canAdd ? 'pointer' : 'not-allowed' }}>
            <Plus size={13} /> Add Attribute
          </button>
        </div>
      )}
      <p className="text-[12px] text-slate">Optional — leave empty for a single plain variant, or add up to 10 like Size, Color, Format, Language.</p>
    </div>
  );
}

/** Find a category (any depth) by id, for the review summary. */
export function findCategoryName(nodes: { _id: string; name: string; children?: unknown[] }[] | undefined, id: string): string {
  for (const n of nodes ?? []) {
    if (n._id === id) return n.name;
    const sub = findCategoryName(n.children as { _id: string; name: string; children?: unknown[] }[] | undefined, id);
    if (sub) return sub;
  }
  return '';
}

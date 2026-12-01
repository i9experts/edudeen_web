import { useRef, useState } from 'react';
import { ImagePlus, Link2, Loader2, Plus, Trash2, X } from 'lucide-react';
import { apiUploadPublicFile } from '@/api/upload';
import { safeHttpUrl } from '@/utils/safeRedirect';
import { inp, Toggle, VARIANT_PRESETS } from './ProductFormKit';
import {
  EMPTY_VARIANTS, MAX_ATTR_VALUES, MAX_OPTION_TEXT, MAX_VARIANT_ATTRS, MAX_VARIANT_ROWS, rowError, rowLabel, syncRows,
  type VariantAttr, type VariantRow, type VariantsState,
} from './variantUtils';

const OTHER = '__other__';
const small = `${inp} !py-[7px] !px-2 !text-[13px]`;

/** Photo of one variant: click to upload, or paste a link. Shows the first image. */
function VariantPhoto({ value, onChange, disabled }: { value: string[]; onChange: (urls: string[]) => void; disabled?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [link, setLink] = useState<string | null>(null);
  const img = value[0];
  async function pick(f?: File) {
    if (!f) return;
    if (!/^image\/(png|jpe?g|webp)$/i.test(f.type)) { setErr('Use PNG, JPG or WebP'); return; }
    if (f.size > 10 * 1024 * 1024) { setErr('Max 10 MB'); return; }
    setBusy(true); setErr('');
    try {
      const res = await apiUploadPublicFile(f);
      if (!res.data?.url) throw new Error('Upload failed');
      onChange([res.data.url, ...value.slice(1)]);
    } catch (e) { setErr(e instanceof Error && e.message ? e.message : 'Upload failed'); }
    finally { setBusy(false); }
  }
  function addLink() {
    const u = safeHttpUrl((link ?? '').trim());
    if (!u) { setErr('Enter a link starting with https://'); return; }
    onChange([u, ...value.slice(1)]); setLink(null); setErr('');
  }
  return (
    <div className="flex flex-col gap-1 items-start">
      <div className="relative flex items-center gap-1.5">
        <button type="button" disabled={disabled || busy} onClick={() => ref.current?.click()} aria-label={img ? 'Change variant photo' : 'Add variant photo'}
          className="size-11 shrink-0 rounded-lg border border-dashed border-bone bg-white overflow-hidden flex items-center justify-center cursor-pointer hover:border-brand-royal disabled:opacity-50">
          {busy ? <Loader2 size={16} className="animate-spin text-slate" /> : img ? <img src={img} alt="" className="size-full object-cover" /> : <ImagePlus size={16} className="text-slate" />}
        </button>
        {img && <button type="button" disabled={disabled} onClick={() => onChange(value.slice(1))} aria-label="Remove variant photo" className="absolute -top-1.5 -end-1.5 size-5 rounded-full bg-white border border-bone shadow-sm flex items-center justify-center cursor-pointer text-slate hover:text-error p-0"><X size={11} /></button>}
        {!img && <button type="button" disabled={disabled} onClick={() => setLink(link === null ? '' : null)} aria-label="Paste a photo link" className="absolute -bottom-1.5 -end-1.5 size-5 rounded-full bg-white border border-bone shadow-sm flex items-center justify-center cursor-pointer text-slate hover:text-brand-royal p-0"><Link2 size={11} /></button>}
        <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={e => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
      {link !== null && !img && (
        <div className="flex gap-1">
          <input value={link} onChange={e => { setLink(e.target.value); setErr(''); }} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addLink(); } }} placeholder="https://..." aria-label="Variant photo link" data-no-live-validate className={`${small} w-[150px]`} />
          <button type="button" onClick={addLink} className="px-2 rounded-md bg-brand-royal text-white text-[12px] font-bold border-none cursor-pointer">Add</button>
        </div>
      )}
      {err && <span role="alert" className="text-[11px] text-error">{err}</span>}
    </div>
  );
}

/** Chip input for the values of one option (Enter or comma adds; presets are one tap). */
function ValueChips({ name, values, onChange, disabled }: { name: string; values: string[]; onChange: (v: string[]) => void; disabled?: boolean }) {
  const [text, setText] = useState('');
  const add = (raw: string) => {
    const parts = raw.split(/[,،\n]/).map(s => s.trim().replace(/\s+/g, ' ')).filter(Boolean);
    if (!parts.length) return;
    const next = [...values];
    for (const p of parts) { if (p.length > MAX_OPTION_TEXT) continue; if (!next.some(x => x.toLowerCase() === p.toLowerCase()) && next.length < MAX_ATTR_VALUES) next.push(p); }
    onChange(next); setText('');
  };
  const presets = (VARIANT_PRESETS[name] ?? []).filter(p => !values.some(v => v.toLowerCase() === p.toLowerCase()));
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap gap-1.5 items-center rounded-lg border border-bone bg-white px-2 py-1.5 min-h-[40px]">
        {values.map(v => (
          <span key={v} className="inline-flex items-center gap-1 rounded-md bg-info-bg text-carbon text-[12.5px] ps-2 pe-1 py-0.5">
            {v}
            <button type="button" disabled={disabled} onClick={() => onChange(values.filter(x => x !== v))} aria-label={`Remove ${v}`} className="p-0.5 bg-transparent border-none cursor-pointer text-slate hover:text-error"><X size={12} /></button>
          </span>
        ))}
        <input value={text} disabled={disabled} onChange={e => setText(e.target.value)} onBlur={() => add(text)} data-no-live-validate
          onKeyDown={e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(text); } else if (e.key === 'Backspace' && !text && values.length) onChange(values.slice(0, -1)); }}
          placeholder={values.length ? 'Add another…' : `Type a value and press Enter (e.g. ${name === 'Size' ? 'A4' : name === 'Color' ? 'Red' : 'Large'})`}
          aria-label={`Values for ${name || 'option'}`} maxLength={MAX_OPTION_TEXT}
          className="flex-1 min-w-[140px] border-none outline-none text-[13px] bg-transparent py-1" />
      </div>
      {presets.length > 0 && !disabled && (
        <div className="flex flex-wrap gap-1.5" aria-label="Quick values">
          {presets.slice(0, 8).map(p => (
            <button key={p} type="button" onClick={() => add(p)} className="px-2 py-0.5 rounded-full border border-bone bg-white text-[12px] text-graphite cursor-pointer hover:bg-cream">+ {p}</button>
          ))}
        </div>
      )}
    </div>
  );
}

export interface VariantsEditorProps {
  value: VariantsState;
  onChange: (next: VariantsState) => void;
  currencySymbol: string;
  currency?: string | null;
  /** Edit page: option NAMES of an existing product cannot change (values / new combinations can). */
  lockAttrNames?: boolean;
  disabled?: boolean;
  /** Show the on/off switch (default true). The bulk-upload modal always shows the table. */
  showToggle?: boolean;
  idPrefix?: string;
}

/** Optional "this product comes in options" block: option names + values -> one row (photo, price, stock, SKU) per combination. */
export function VariantsEditor({ value, onChange, currencySymbol, currency, lockAttrNames, disabled, showToggle = true, idPrefix = 'vr' }: VariantsEditorProps) {
  const { enabled, attrs, rows } = value;
  const set = (p: Partial<VariantsState>) => onChange({ ...value, ...p });
  const setAttrs = (next: VariantAttr[], removed = value.removed) => onChange({ ...value, attrs: next, removed, rows: syncRows(next, rows, removed) });
  const patchRow = (key: string, p: Partial<VariantRow>) => set({ rows: rows.map(r => (r.key === key ? { ...r, ...p } : r)) });
  const [bulkPrice, setBulkPrice] = useState('');
  const [bulkStock, setBulkStock] = useState('');
  const customNames = useRef(new Set<number>());

  const toggle = (on: boolean) => {
    if (!on) { onChange({ ...value, enabled: false }); return; }
    const first = attrs.length ? attrs : [{ name: '', values: [] }];
    onChange({ ...value, enabled: true, attrs: first });
  };
  const nameOptions = Object.keys(VARIANT_PRESETS);

  return (
    <div className="flex flex-col gap-3" data-testid="variants-editor">
      {showToggle && (
        <div className="flex items-center gap-3">
          <Toggle checked={enabled} onChange={toggle} label="This product comes in options (size, colour, format…)" />
          <span className="text-[13.5px] font-semibold text-carbon">This product comes in options (size, colour, format…)</span>
        </div>
      )}
      {!showToggle || enabled ? (
        <>
          {enabled && (
            <>
              <div className="flex flex-col gap-3">
                {attrs.map((a, i) => {
                  const preset = nameOptions.includes(a.name);
                  const isOther = customNames.current.has(i) || (!!a.name && !preset);
                  const used = attrs.filter((_, j) => j !== i).map(x => x.name.toLowerCase());
                  return (
                    <div key={i} className="rounded-xl border border-bone bg-cream/40 p-3 flex flex-col gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <label className="text-[12px] font-bold text-carbon" htmlFor={`${idPrefix}-attr-${i}`}>Option {i + 1}</label>
                        <select id={`${idPrefix}-attr-${i}`} disabled={disabled || lockAttrNames} value={isOther ? OTHER : a.name}
                          onChange={e => {
                            const v = e.target.value;
                            if (v === OTHER) { customNames.current.add(i); setAttrs(attrs.map((x, j) => (j === i ? { ...x, name: '' } : x))); }
                            else { customNames.current.delete(i); setAttrs(attrs.map((x, j) => (j === i ? { ...x, name: v } : x))); }
                          }}
                          className={`${small} w-auto min-w-[150px] cursor-pointer`}>
                          <option value="">Choose option</option>
                          {nameOptions.filter(n => !used.includes(n.toLowerCase()) || n === a.name).map(n => <option key={n} value={n}>{n}</option>)}
                          <option value={OTHER}>Other (type your own)…</option>
                        </select>
                        {isOther && (
                          <input value={a.name} disabled={disabled || lockAttrNames} maxLength={MAX_OPTION_TEXT} aria-label="Your own option name" placeholder="e.g. Edition, Material, Pack of"
                            onChange={e => setAttrs(attrs.map((x, j) => (j === i ? { ...x, name: e.target.value } : x)))} className={`${small} flex-1 min-w-[160px]`} />
                        )}
                        {!lockAttrNames && attrs.length > 1 && (
                          <button type="button" disabled={disabled} onClick={() => { customNames.current.clear(); setAttrs(attrs.filter((_, j) => j !== i)); }} className="ms-auto inline-flex items-center gap-1 text-[12px] text-slate bg-transparent border-none cursor-pointer hover:text-error"><Trash2 size={13} /> Remove option</button>
                        )}
                      </div>
                      {a.name.trim() ? (
                        <ValueChips name={a.name} values={a.values} disabled={disabled} onChange={vals => setAttrs(attrs.map((x, j) => (j === i ? { ...x, values: vals } : x)))} />
                      ) : (
                        <p className="m-0 text-[12.5px] text-slate">Step 1: choose or type the option name. The values box opens next.</p>
                      )}
                    </div>
                  );
                })}
              </div>
              {!lockAttrNames && attrs.length < MAX_VARIANT_ATTRS && (attrs[attrs.length - 1]?.values.length ?? 0) > 0 && (
                <button type="button" disabled={disabled} onClick={() => setAttrs([...attrs, { name: '', values: [] }])}
                  className="self-start inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-[13px] font-bold text-brand-royal bg-white border border-brand-royal cursor-pointer disabled:opacity-50"><Plus size={14} /> Add another option</button>
              )}
            </>
          )}

          {rows.length > 0 && (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-end gap-2">
                <p className="m-0 text-[13px] font-bold text-carbon me-auto" aria-live="polite">{rows.length} variant{rows.length === 1 ? '' : 's'}{rows.length > MAX_VARIANT_ROWS ? ` - too many (max ${MAX_VARIANT_ROWS})` : ''}</p>
                <div className="flex items-center gap-1">
                  <input value={bulkPrice} onChange={e => setBulkPrice(e.target.value)} inputMode="decimal" placeholder={`Price (${currencySymbol})`} aria-label="Price for all variants" data-no-live-validate className={`${small} w-[110px]`} />
                  <button type="button" disabled={disabled || !bulkPrice.trim()} onClick={() => { set({ rows: rows.map(r => ({ ...r, price: bulkPrice.trim() })) }); setBulkPrice(''); }} className="px-2 py-1.5 rounded-md border border-bone bg-white text-[12px] font-bold text-brand-royal cursor-pointer disabled:opacity-50 whitespace-nowrap">Set all</button>
                </div>
                <div className="flex items-center gap-1">
                  <input value={bulkStock} onChange={e => setBulkStock(e.target.value)} inputMode="numeric" placeholder="Stock" aria-label="Stock for all variants" data-no-live-validate className={`${small} w-[80px]`} />
                  <button type="button" disabled={disabled || !bulkStock.trim()} onClick={() => { set({ rows: rows.map(r => ({ ...r, stock: bulkStock.trim(), unlimited: false })) }); setBulkStock(''); }} className="px-2 py-1.5 rounded-md border border-bone bg-white text-[12px] font-bold text-brand-royal cursor-pointer disabled:opacity-50 whitespace-nowrap">Set all</button>
                </div>
              </div>

              <div className="rounded-xl border border-bone bg-white overflow-hidden">
                <div className="hidden lg:grid grid-cols-[48px_minmax(90px,1fr)_92px_92px_104px_92px_32px] gap-2 px-3 py-2 bg-cream/70 text-[11.5px] font-bold uppercase tracking-wide text-slate">
                  <span>Photo</span><span>Variant</span><span>Price ({currencySymbol})</span><span>Compare-at</span><span>Stock</span><span>SKU</span><span />
                </div>
                {rows.map((r, idx) => {
                  const err = rowError(r, { currency });
                  const k = `${idPrefix}-${idx}`;
                  return (
                    <div key={r.key} data-testid="variant-row" className="border-t border-bone first:border-t-0 px-3 py-2.5 grid gap-2 lg:grid-cols-[48px_minmax(90px,1fr)_92px_92px_104px_92px_32px] lg:items-start">
                      <VariantPhoto value={r.images} disabled={disabled} onChange={images => patchRow(r.key, { images })} />
                      <div className="min-w-0 flex lg:flex-col items-center lg:items-start gap-2 lg:gap-0">
                        <span className="text-[13.5px] font-semibold text-carbon break-words">{rowLabel(r)}</span>
                        {idx === 0 && <span className="text-[11px] text-slate">Shown first on the product page</span>}
                      </div>
                      <input id={`${k}-price`} value={r.price} disabled={disabled} inputMode="decimal" aria-label={`Price of ${rowLabel(r)}`} aria-invalid={!!err && !r.price.trim() || undefined} placeholder="0" data-no-live-validate onChange={e => patchRow(r.key, { price: e.target.value })} className={small} />
                      <input value={r.compareAt} disabled={disabled} inputMode="decimal" aria-label={`Compare-at price of ${rowLabel(r)}`} placeholder="Optional" data-no-live-validate onChange={e => patchRow(r.key, { compareAt: e.target.value })} className={small} />
                      <div className="flex flex-col gap-1">
                        <input value={r.unlimited ? '' : r.stock} disabled={disabled || r.unlimited} inputMode="numeric" aria-label={`Stock of ${rowLabel(r)}`} placeholder={r.unlimited ? 'Unlimited' : '0'} data-no-live-validate onChange={e => patchRow(r.key, { stock: e.target.value })} className={small} />
                        <label className="inline-flex items-center gap-1 text-[11.5px] text-slate cursor-pointer"><input type="checkbox" checked={r.unlimited} disabled={disabled} onChange={e => patchRow(r.key, { unlimited: e.target.checked })} className="accent-brand-royal" /> Unlimited</label>
                      </div>
                      <input value={r.sku} disabled={disabled || !!r.id} title={r.id ? 'The SKU of a saved variant cannot be changed here' : undefined} maxLength={60} aria-label={`SKU of ${rowLabel(r)}`} placeholder="Auto" data-no-live-validate onChange={e => patchRow(r.key, { sku: e.target.value })} className={small} />
                      <button type="button" disabled={disabled || rows.length <= 1} onClick={() => set({ rows: rows.filter(x => x.key !== r.key), removed: [...value.removed, r.key] })} aria-label={`Remove ${rowLabel(r)}`} className="size-9 flex items-center justify-center rounded-md bg-transparent border-none cursor-pointer text-slate hover:text-error disabled:opacity-30"><Trash2 size={15} /></button>
                      {err && <p role="alert" className="m-0 lg:col-span-7 text-[12px] text-error">{err}</p>}
                    </div>
                  );
                })}
              </div>
              <p className="m-0 text-[12px] text-slate">Buyers pick a variant on the product page and see its photo and price. The first variant is the one shown by default. Delete a row to remove that combination.</p>
            </div>
          )}
        </>
      ) : (
        <p className="m-0 text-[12px] text-slate">Optional. Leave this off if your product has just one version.</p>
      )}
    </div>
  );
}

export { EMPTY_VARIANTS };

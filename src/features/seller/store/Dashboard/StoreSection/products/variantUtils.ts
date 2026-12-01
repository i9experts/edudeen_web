import type { VariantOption } from '@/api/services/product';
import { validatePrices, stockError } from './priceRules';

/**
 * Pure helpers for the seller "options / variants" editor (Add product, Edit product, Bulk upload).
 * Model (same as Shopify / Etsy / Amazon): the seller names up to 3 options (Size, Colour, Format ...), lists the values of each,
 * and every combination becomes one variant row with its own photo, price, stock and SKU. The API already stores this
 * (ProductVariant: options[], price, compareAtPrice, stock, unlimitedStock, sku, images) and the product page already shows it.
 */

export const MAX_VARIANT_ATTRS = 3;
export const MAX_VARIANT_ROWS = 60;
export const MAX_ATTR_VALUES = 30;
export const MAX_OPTION_TEXT = 40; // API limit for an option name / value

export interface VariantAttr { name: string; values: string[] }

export interface VariantRow {
  /** Stable local key (the combination), used for React keys and to keep typed data when options change. */
  key: string;
  /** Server variant id when the row already exists (Edit). */
  id?: string;
  options: VariantOption[];
  price: string;
  compareAt: string;
  stock: string;
  unlimited: boolean;
  sku: string;
  /** Photo(s) of this variant. The editor shows / sets the first one. */
  images: string[];
}

export interface VariantsState {
  enabled: boolean;
  attrs: VariantAttr[];
  rows: VariantRow[];
  /** Combination keys the seller removed on purpose (so they do not come back when another value is added). */
  removed: string[];
}

export const EMPTY_VARIANTS: VariantsState = { enabled: false, attrs: [], rows: [], removed: [] };

const norm = (s: string) => s.trim().replace(/\s+/g, ' ');
export const comboKey = (opts: VariantOption[]) => opts.map(o => `${o.name.trim().toLowerCase()}=${o.value.trim().toLowerCase()}`).join('|');

/** Every combination of the attribute values, in the order the seller typed them. Attributes without values are ignored. */
export function combinations(attrs: VariantAttr[]): VariantOption[][] {
  const live = attrs.filter(a => norm(a.name) && a.values.some(v => norm(v)));
  if (!live.length) return [];
  let acc: VariantOption[][] = [[]];
  for (const a of live) {
    const vals = [...new Set(a.values.map(norm).filter(Boolean))];
    acc = acc.flatMap(prefix => vals.map(v => [...prefix, { name: norm(a.name), value: v }]));
    if (acc.length > 400) break;
  }
  return acc;
}

export function blankRow(options: VariantOption[], seed?: Partial<VariantRow>): VariantRow {
  return { key: comboKey(options), options, price: seed?.price ?? '', compareAt: seed?.compareAt ?? '', stock: seed?.stock ?? '', unlimited: seed?.unlimited ?? false, sku: '', images: [] };
}

/** Rebuild the rows after the options changed: keep what was typed for combinations that still exist, add new ones (copying the first row's price / stock). */
export function syncRows(attrs: VariantAttr[], rows: VariantRow[], removed: string[]): VariantRow[] {
  const byKey = new Map(rows.map(r => [r.key, r]));
  const first = rows[0];
  const seed = first ? { price: first.price, compareAt: first.compareAt, stock: first.stock, unlimited: first.unlimited } : undefined;
  return combinations(attrs)
    .filter(o => !removed.includes(comboKey(o)))
    .map(o => { const k = comboKey(o); const old = byKey.get(k); return old ? { ...old, options: o } : blankRow(o, seed); });
}

export const rowLabel = (r: Pick<VariantRow, 'options'>) => r.options.map(o => o.value).join(' / ');

export interface VariantCtx { currency?: string | null; }

/** One problem text for a row, or null. */
export function rowError(r: VariantRow, ctx: VariantCtx): string | null {
  const pc = validatePrices({ price: r.price, compareAt: r.compareAt, currency: ctx.currency, free: false });
  if (pc.price) return pc.price;
  if (pc.compareAt) return pc.compareAt;
  const s = stockError(r.stock, r.unlimited);
  if (s) return s;
  return null;
}

/** First problem in the whole variants block (for Next / Save), or null. Only checked when the block is switched on. */
export function variantsError(v: VariantsState, ctx: VariantCtx): string | null {
  if (!v.enabled) return null;
  const named = v.attrs.filter(a => norm(a.name) || a.values.some(x => norm(x)));
  if (!named.length) return 'Add at least one option (for example Size or Colour), or switch options off.';
  const names = named.map(a => norm(a.name).toLowerCase());
  for (const a of named) {
    if (!norm(a.name)) return 'Give every option a name.';
    if (norm(a.name).length > MAX_OPTION_TEXT) return `Option name "${a.name}" is too long (max ${MAX_OPTION_TEXT} characters).`;
    if (!a.values.some(x => norm(x))) return `Add at least one value for "${a.name}".`;
    if (a.values.some(x => norm(x).length > MAX_OPTION_TEXT)) return `A value of "${a.name}" is longer than ${MAX_OPTION_TEXT} characters.`;
  }
  if (new Set(names).size !== names.length) return 'Two options have the same name.';
  if (v.rows.length === 0) return 'No variants left. Add a value or switch options off.';
  if (v.rows.length > MAX_VARIANT_ROWS) return `At most ${MAX_VARIANT_ROWS} variants. Remove some values.`;
  for (const r of v.rows) {
    const e = rowError(r, ctx);
    if (e) return `${rowLabel(r)}: ${e}`;
  }
  return null;
}

/** API `variants[]` for create. `weight` = already formatted shipping weight ("0.5 kg"), shared by every variant. */
export function variantsPayload(v: VariantsState, weight: string) {
  return v.rows.map((r, i) => ({
    price: Number(r.price),
    compareAtPrice: r.compareAt.trim() ? Number(r.compareAt) : null,
    options: r.options,
    stock: r.unlimited ? 0 : Number(r.stock),
    ...(r.unlimited ? { unlimitedStock: true } : {}),
    shippingWeight: weight,
    ...(r.sku.trim() ? { sku: r.sku.trim() } : {}),
    images: r.images,
    isDefault: i === 0,
  }));
}

/** Restore the editor state from stored variants (Edit page). Option names come from the first variant. */
export function stateFromVariants(vs: { _id?: string; options?: VariantOption[]; price?: number | string; compareAtPrice?: number | null; stock?: number; unlimitedStock?: boolean; sku?: string; images?: string[]; isDefault?: boolean }[]): VariantsState {
  const withOpts = vs.filter(v => (v.options ?? []).length > 0);
  if (withOpts.length < 2) return EMPTY_VARIANTS;
  const sorted = [...withOpts].sort((a, b) => Number(!!b.isDefault) - Number(!!a.isDefault));
  const names = (sorted[0].options ?? []).map(o => o.name);
  const attrs: VariantAttr[] = names.map(n => ({ name: n, values: [] }));
  for (const v of sorted) (v.options ?? []).forEach(o => { const a = attrs.find(x => x.name.toLowerCase() === o.name.toLowerCase()); if (a && !a.values.includes(o.value)) a.values.push(o.value); });
  const rows: VariantRow[] = sorted.map(v => ({
    key: comboKey(v.options ?? []), id: v._id, options: v.options ?? [], price: String(v.price ?? ''), compareAt: v.compareAtPrice ? String(v.compareAtPrice) : '',
    stock: String(v.stock ?? 0), unlimited: !!v.unlimitedStock, sku: v.sku ?? '', images: v.images ?? [],
  }));
  return { enabled: true, attrs, rows, removed: [] };
}

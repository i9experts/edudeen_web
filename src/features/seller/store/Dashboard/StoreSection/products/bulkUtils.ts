import type { PrivateUploadData } from '@/api/upload';
import { classIndex } from '@/constants/classLevels';
import { titleError, classRangeError, qualityWarnings, contactWarning } from './productQuality';
import { descriptionError, effectiveSellerPercent, premiumConflict, stockError, validatePrices, weightError, type PremiumConflict, type WeightUnit } from './priceRules';
import type { VariantOption } from '@/api/services/product';
import type { ProductLanguage, Binding } from '@/constants/learning';
import type { CoverStyle } from '@/constants/coverStyle';
import type { ImageFit } from '@/constants/imageFit';
import { isbnError, pagesError, tiersError, EMPTY_TIERS, BOOK_DETAIL_LIMITS, UNIT_MAX, bookVersionError, type BookType, type LicenseTierValue } from '@/features/seller/components/products/LearningFields';
import { premiumPercentError } from './PremiumPriceField';
import { packageSizeError, dispatchOverrideError, type ProductVideoValue, type ParcelType } from './ProductFormKit';
import type { AttributeValuesState } from './attributeFormUtils';
import { EMPTY_VARIANTS, variantsError, type VariantsState } from './variantUtils';

/** Pure helpers + types for the seller bulk upload (kept UI-free so they are easy to test). */

export const MAX_BULK_FILES = 500; // products (rows) per batch
export const MAX_BULK_PHOTOS = 100;
export const MAX_DOC_BYTES = 500 * 1024 * 1024; // same cap as the digital product upload endpoint
export const MAX_PHOTO_BYTES = 10 * 1024 * 1024; // same cap as the product photo uploader
export const MAX_ROW_PHOTOS = 20;

// Mirror of the API's private upload allow-list (edudeen_api upload.service.ts) minus video/audio, which make no sense as a product file here.
export const DOC_EXTENSIONS = ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx', 'zip', 'epub', 'txt', 'csv', 'rtf', 'odt', 'ods', 'odp', 'key', 'pages', 'numbers'];
// Same types the product photo uploader accepts.
export const PHOTO_EXTENSIONS = ['png', 'jpg', 'jpeg', 'webp'];


export type BulkType = 'digital' | 'physical';
/** 'none' = a row without a file (manual row, or a physical product). */
export type UploadState = 'none' | 'queued' | 'uploading' | 'done' | 'failed';
export type CreateState = 'idle' | 'creating' | 'created' | 'failed';
export type DetailGroup =
  | 'price' | 'photos' | 'tags' | 'inventory' | 'download' | 'age' | 'series'
  | 'descImages' | 'samplePages' | 'video' | 'board' | 'book' | 'cardStyle' | 'attrs'
  | 'offers' | 'publishing' | 'parcel' | 'license' | 'extraFiles' | 'variants' | 'resource';
/** Groups edited in BulkExtraDetailModal (the older ones keep their own modal). */
export const EXTRA_GROUPS: DetailGroup[] = ['variants', 'descImages', 'samplePages', 'video', 'board', 'book', 'cardStyle', 'attrs', 'offers', 'publishing', 'parcel', 'license', 'extraFiles'];

export interface BulkRow {
  id: string;
  fileName: string;
  fileSize: number;
  upload: PrivateUploadData | null;
  uploadState: UploadState;
  uploadPct: number;
  uploadError: string;
  /** Optional free sample (a few pages) shown to Edudeen and used for the buyer preview. */
  sample?: PrivateUploadData | null;
  title: string;
  description: string;
  price: string;
  /** Seller explicitly chose a free product (the only way a price of 0 is accepted). */
  free: boolean;
  /** Last price / stock typed before Free / Unlimited was switched on, so switching it off brings it back. */
  savedPrice: string;
  savedStock: string;
  compareAt: string;
  categoryId: string;
  subCategoryId: string;
  classFrom: string;
  classTo: string;
  /** Optional suitable age range in years (whole numbers 0-99, as typed). */
  ageMin: string;
  ageMax: string;
  /** Optional product series (a name from the store's series list) and the position in it. */
  series: string;
  seriesOrder: string;
  /** Optional resource type (digital only; value of constants/resourceTypes) and chapter / unit (max 80 characters). */
  resourceType: string;
  unit: string;
  images: string[];
  // Physical
  stock: string;
  unlimitedStock: boolean;
  sku: string;
  /** Shipping weight as typed (number) + its unit; stored on the product normalized to kg. */
  weight: string;
  weightUnit: WeightUnit;
  /** Seller confirmed a stock of 0 on purpose (the product will show as out of stock). */
  zeroStockOk: boolean;
  // Digital
  downloadLimit: string;
  linkExpiryDays: string;
  buyerMessage: string;
  tags: string[];
  // ── Same optional fields as the single Add product form ──
  descriptionImages: string[];
  samplePages: string[];
  video: ProductVideoValue | null;
  curricula: string[];
  language: '' | ProductLanguage;
  author: string; publisher: string; edition: string; pages: string; isbn: string; binding: '' | Binding;
  bookType: '' | BookType; originalTitle: string; originalAuthor: string; translator: string; commentator: string;
  /** '' = chosen automatically from the category (as before). */
  coverStyle: '' | CoverStyle;
  imageFit: ImageFit;
  /** Offers: Premium % ('' = store default), Premium off for this product, platform sales. All empty = untouched. */
  premiumPct: string;
  premiumOptOut: boolean;
  campaignIds: string[];
  /** Pakistan wall-clock 'YYYY-MM-DDTHH:mm' - used as the go-live time when the batch is published. '' = live straight away. */
  scheduledAt: string;
  listed: boolean;
  // Physical
  parcelType: ParcelType;
  pkgL: string; pkgW: string; pkgH: string;
  dispatchDays: string;
  options: VariantOption[];
  // Digital
  licenseType: 'personal' | 'single_classroom' | 'school' | 'commercial';
  tiers: LicenseTierValue[];
  pdfStamping: boolean;
  previewEnabled: boolean;
  extraFiles: PrivateUploadData[];
  /** Category attribute values (attributeDefinitionId -> values). */
  attrs: AttributeValuesState;
  /** Physical only, optional: options (Size, Colour...) -> one variant per combination with its own photo, price and stock. */
  variants: VariantsState;
  /** From an Excel template: false = save this row as a draft even when the batch is published. undefined = follow the batch button. */
  sheetPublish?: boolean;
  /** Row number in the uploaded template (for messages). */
  sheetRow?: number;
  createState: CreateState;
  createError: string;
  productId: string;
  /** Status the server gave the new product (draft / pending_review / active ...). */
  createdStatus: string;
}

export interface TrayPhoto {
  id: string;
  name: string;
  url: string;
  state: 'queued' | 'uploading' | 'done' | 'failed';
  pct: number;
  error: string;
}

export const extOf = (name: string) => {
  const i = name.lastIndexOf('.');
  return i < 0 ? '' : name.slice(i + 1).toLowerCase();
};
export const baseOf = (name: string) => {
  const i = name.lastIndexOf('.');
  return (i <= 0 ? name : name.slice(0, i)).trim().toLowerCase();
};
export const isPhotoName = (name: string) => PHOTO_EXTENSIONS.includes(extOf(name));
export const isDocName = (name: string) => DOC_EXTENSIONS.includes(extOf(name));

const SMALL_WORDS = new Set(['for', 'and', 'of', 'the', 'in', 'to', 'a', 'an']);

/** "grade_5-maths_worksheet.pdf" -> "Grade 5 Maths Worksheet"; "Islamic-Manners-for-Kids.pdf" -> "Islamic Manners for Kids". */
export function titleFromFileName(name: string): string {
  const i = name.lastIndexOf('.');
  const base = i <= 0 ? name : name.slice(0, i);
  return base
    .replace(/[_\-.]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .map((w, idx) => {
      const lower = w.toLowerCase();
      return idx > 0 && SMALL_WORDS.has(lower) ? lower : w ? w.charAt(0).toUpperCase() + lower.slice(1) : w;
    })
    .join(' ')
    .slice(0, 200);
}

export function newId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** A new row. With a file name the title is prefilled from it; without one it is a blank manual row. */
export function blankRow(file?: { name: string; size: number }, hasFile = true): BulkRow {
  return {
    id: newId(), fileName: file?.name ?? '', fileSize: file?.size ?? 0, upload: null,
    uploadState: file && hasFile ? 'queued' : 'none', uploadPct: 0, uploadError: '',
    title: file ? titleFromFileName(file.name) : '', description: '', price: '', free: false, savedPrice: '', savedStock: '', compareAt: '', categoryId: '', subCategoryId: '',
    classFrom: '', classTo: '', ageMin: '', ageMax: '', series: '', seriesOrder: '', resourceType: '', unit: '', images: [],
    stock: '', unlimitedStock: false, sku: '', weight: '', weightUnit: 'kg', zeroStockOk: false,
    downloadLimit: 'unlimited', linkExpiryDays: '', buyerMessage: '', tags: [],
    descriptionImages: [], samplePages: [], video: null, curricula: [], language: '',
    author: '', publisher: '', edition: '', pages: '', isbn: '', binding: '', bookType: '', originalTitle: '', originalAuthor: '', translator: '', commentator: '', coverStyle: '', imageFit: 'cover',
    premiumPct: '', premiumOptOut: false, campaignIds: [], scheduledAt: '', listed: true,
    parcelType: 'standard', pkgL: '', pkgW: '', pkgH: '', dispatchDays: '', options: [],
    licenseType: 'personal', tiers: EMPTY_TIERS, pdfStamping: true, previewEnabled: true, extraFiles: [], attrs: {}, variants: EMPTY_VARIANTS,
    createState: 'idle', createError: '', productId: '', createdStatus: '',
  };
}

/** Old saved batches lack newer fields; fill them with defaults. */
export function normalizeRow(r: Partial<BulkRow>): BulkRow {
  return { ...blankRow(), ...r } as BulkRow;
}

export interface RowContext {
  type: BulkType;
  /** Category the API will use when the row has none (the store's own). */
  hasDefaultCategory: boolean;
  /** Store currency code ('PKR' = whole rupees) and its symbol. */
  currency?: string | null;
  symbol?: string;
  /** Premium member discount that applies to bulk rows (the store-wide %) and the admin's minimum gap. null = not loaded / none. */
  premium?: { sellerPct: number; gap: number } | null;
}

/** The Premium conflict of a row (with the highest compare-at that works), or null. */
export function rowPremiumConflict(row: Pick<BulkRow, 'price' | 'compareAt'> & Partial<Pick<BulkRow, 'premiumPct' | 'premiumOptOut'>>, ctx: RowContext): PremiumConflict | null {
  if (!ctx.premium || row.compareAt.trim() === '') return null;
  const price = Number(row.price), compareAt = Number(row.compareAt);
  if (!Number.isFinite(price) || !Number.isFinite(compareAt)) return null;
  // The row's own Premium % (e.g. from the Excel template) wins over the store-wide one; ctx.sellerPct = the store %.
  const sellerPct = effectiveSellerPercent(row.premiumPct ?? '', ctx.premium.sellerPct, row.premiumOptOut === true);
  return premiumConflict({ price, compareAt, sellerPct, gap: ctx.premium.gap, currency: ctx.currency, symbol: ctx.symbol ?? '' });
}

/** Problem with an optional age range (same rules as the single product form), or null. */
export function ageRangeError(ageMin: string, ageMax: string): string | null {
  const min = ageMin.trim() === '' ? null : Number(ageMin);
  const max = ageMax.trim() === '' ? null : Number(ageMax);
  const bad = (n: number | null) => n != null && (!Number.isInteger(n) || n < 0 || n > 99);
  if (bad(min) || bad(max)) return 'Ages must be whole numbers from 0 to 99';
  if (min != null && max != null && min > max) return 'The youngest age can’t be more than the oldest';
  return null;
}

/** Position in a series: empty, or a whole number 1-999 (same as the single product form). */
export function seriesOrderError(v: string): string | null {
  const s = v.trim();
  return s !== '' && (!Number.isInteger(Number(s)) || Number(s) < 1 || Number(s) > 999) ? 'Position in series must be a whole number from 1 to 999' : null;
}

/** Problems in the optional fields added from the single product form (same rules as there), or null. */
export function extraFieldsError(row: BulkRow, type: BulkType): string | null {
  if ((row.unit ?? '').trim().length > UNIT_MAX) return `Chapter / unit can be at most ${UNIT_MAX} characters`;
  for (const k of ['author', 'publisher', 'edition'] as const) {
    if (row[k].trim().length > BOOK_DETAIL_LIMITS[k]) return `${k[0].toUpperCase()}${k.slice(1)} can be at most ${BOOK_DETAIL_LIMITS[k]} characters`;
  }
  const bErr = pagesError(row.pages) ?? isbnError(row.isbn) ?? bookVersionError(row);
  if (bErr) return bErr;
  const pErr = premiumPercentError(row.premiumPct);
  if (pErr) return pErr;
  if (type === 'physical') {
    const pk = packageSizeError(row.pkgL, row.pkgW, row.pkgH) ?? dispatchOverrideError(row.dispatchDays);
    if (pk) return pk;
  } else {
    const tErr = tiersError(row.tiers);
    if (tErr) return tErr;
  }
  return null;
}

export const ZERO_STOCK_MESSAGE = 'Stock is 0 - product will show as out of stock. Tick the box under Stock to publish it as out of stock.';
export function rowIssue(row: BulkRow, ctx: RowContext): string | null {
  if (ctx.type !== 'physical') {
    if (row.uploadState === 'failed') return 'File upload failed';
    if (row.uploadState === 'queued' || row.uploadState === 'uploading') return 'File is still uploading';
    if (row.uploadState !== 'done' || !row.upload) return 'Add the file buyers will receive';
  }
  const tErr = titleError(row.title);
  if (tErr) return tErr;
  const dErr = descriptionError(row.description);
  if (dErr) return dErr;
  const free = row.free && ctx.type !== 'physical'; // physical products have no Free option
  const useVariants = ctx.type === 'physical' && row.variants.enabled && row.variants.rows.length > 0;
  if (ctx.type === 'physical' && row.variants.enabled) { const ve = variantsError(row.variants, { currency: ctx.currency }); if (ve) return ve; }
  const pc = useVariants ? {} as { price?: string; compareAt?: string } : validatePrices({ price: free ? '0' : row.price, compareAt: row.compareAt, currency: ctx.currency, free });
  if (pc.price) return pc.price;
  if (ctx.type === 'physical') {
    if (!useVariants) {
      const sErr = stockError(row.stock, row.unlimitedStock);
      if (sErr) return sErr;
      if (!row.unlimitedStock && Number(row.stock) === 0 && !row.zeroStockOk) return ZERO_STOCK_MESSAGE;
    }
    const wErr = weightError(row.weight, row.weightUnit);
    if (wErr) return wErr;
  }
  if (pc.compareAt) return pc.compareAt;
  if (!row.categoryId && !ctx.hasDefaultCategory) return 'Pick a category';
  if (row.classFrom && row.classTo && classIndex(row.classFrom) > classIndex(row.classTo)) return '"From class" comes after "To class"';
  const cErr = classRangeError(ctx.type, row.classFrom, row.classTo);
  if (cErr) return cErr;
  const aErr = ageRangeError(row.ageMin, row.ageMax);
  if (aErr) return aErr;
  const sErr = seriesOrderError(row.seriesOrder);
  if (sErr) return sErr;
  const xErr = extraFieldsError(row, ctx.type);
  if (xErr) return xErr;
  if (row.linkExpiryDays.trim() !== '' && (!Number.isInteger(Number(row.linkExpiryDays)) || Number(row.linkExpiryDays) < 1)) return 'Link expiry must be a whole number of days';
  const pr = useVariants ? null : rowPremiumConflict(row, ctx);
  if (pr) return pr.short;
  return null;
}

/** Non-blocking hints for a row: vague title, title vs class range, contact details (the API holds those for review). */
export function rowWarnings(row: BulkRow): string[] {
  const c = contactWarning(row.title, row.description);
  return [...qualityWarnings(row.title, row.classFrom, row.classTo), ...(c ? [c] : [])];
}

/** Which optional detail groups apply to a product type. */
export type GroupDef = { key: DetailGroup; label: string; hint: string; section: string };
export function groupsFor(type: BulkType): GroupDef[] {
  const phys = type === 'physical';
  const g = (section: string, key: DetailGroup, label: string, hint: string): GroupDef => ({ section, key, label, hint });
  return [
    ...(phys ? [g('Price & photos', 'variants', 'Options & variants', 'Size, colour... each with its own photo, price and stock')] : []),
    g('Price & photos', 'price', 'Compare-at price', 'The old price, shown crossed out'),
    g('Price & photos', 'photos', 'Photos', 'Cover and more photos'),
    g('Price & photos', 'video', 'Product video', 'One short video on the product page'),
    g('Price & photos', 'cardStyle', 'Card style & photo fit', 'Book cover look or plain photo'),
    g('Description', 'descImages', 'Description pictures', 'Pictures shown under the description'),
    g('Description', 'samplePages', 'Sample pages (Look inside)', 'Pages buyers can look through'),
    g('Description', 'tags', 'Tags', 'Words buyers might search for'),
    g('Who it is for', 'age', 'Suitable ages', 'Youngest and oldest age in years'),
    g('Who it is for', 'board', 'Exam board & language', 'Boards, syllabus and language'),
    g('Who it is for', 'book', 'Book details', 'Author, publisher, pages, ISBN, original book, translator, sharh'),
    g('Who it is for', 'resource', phys ? 'Chapter / unit' : 'Resource type & unit', phys ? 'Chapter or unit of the textbook it covers' : 'Worksheet, lesson, assessment... and the chapter or unit'),
    g('Who it is for', 'series', 'Series', 'Pick one of your series from Store settings'),
    g('Who it is for', 'attrs', 'Category details', 'Extra details of the chosen category'),
    ...(phys
      ? [g('Delivery', 'inventory', 'SKU', 'Your own product code (made for you if empty)'),
         g('Delivery', 'parcel', 'Parcel & options', 'Parcel type, packed size, dispatch days, options')]
      : [g('Delivery', 'download', 'Download settings', 'Download limit, link expiry, thank-you message'),
         g('Delivery', 'extraFiles', 'Extra files', 'More files buyers receive with this one'),
         g('Delivery', 'license', 'Licences & protection', 'Classroom/school licences, PDF stamping, preview')]),
    g('Selling', 'offers', 'Offers', 'Premium member discount or Edudeen platform sale'),
    g('Selling', 'publishing', 'Publishing', 'Show on Edudeen, go-live date'),
  ];
}

/** Optional groups the seller has filled in on this row (shown as chips). */
export function filledGroups(r: BulkRow, type: BulkType): DetailGroup[] {
  const out: DetailGroup[] = [];
  if (r.variants?.enabled && r.variants.rows.length > 1) out.push('variants');
  if (r.compareAt.trim()) out.push('price');
  if (r.images.length) out.push('photos');
  if (r.video) out.push('video');
  if (r.coverStyle || r.imageFit === 'contain') out.push('cardStyle');
  if (r.descriptionImages.length) out.push('descImages');
  if (r.samplePages.length) out.push('samplePages');
  if (r.tags.length) out.push('tags');
  if (r.ageMin.trim() || r.ageMax.trim()) out.push('age');
  if (r.curricula.length || r.language) out.push('board');
  if (r.author.trim() || r.publisher.trim() || r.edition.trim() || r.pages.trim() || r.isbn.trim() || r.binding || r.bookType || r.originalTitle.trim() || r.originalAuthor.trim() || r.translator.trim() || r.commentator.trim()) out.push('book');
  if (r.series.trim()) out.push('series');
  if ((r.unit ?? '').trim() || (type === 'digital' && r.resourceType)) out.push('resource');
  if (Object.values(r.attrs ?? {}).some(v => v.length)) out.push('attrs');
  if (type === 'physical') {
    if (r.sku.trim()) out.push('inventory');
    if (r.parcelType !== 'standard' || r.pkgL.trim() || r.dispatchDays.trim() || r.options.length) out.push('parcel');
  } else {
    if (r.downloadLimit !== 'unlimited' || r.linkExpiryDays.trim() || r.buyerMessage.trim()) out.push('download');
    if (r.extraFiles.length) out.push('extraFiles');
    if (r.licenseType !== 'personal' || r.tiers.some(t => t.enabled) || !r.pdfStamping || !r.previewEnabled) out.push('license');
  }
  if (r.campaignIds.length || r.premiumPct.trim() || r.premiumOptOut) out.push('offers');
  if (!r.listed || r.scheduledAt) out.push('publishing');
  return out;
}

/** Row ids whose title repeats an earlier row's title (case-insensitive). */
export function duplicateTitles(rows: BulkRow[]): Map<string, number> {
  const seen = new Map<string, number>();
  const dup = new Map<string, number>();
  rows.forEach((r, i) => {
    const k = r.title.trim().toLowerCase();
    if (!k) return;
    if (seen.has(k)) dup.set(r.id, seen.get(k)! + 1);
    else seen.set(k, i);
  });
  return dup;
}

export interface PhotoMatch { photoId: string; rowId: string; url: string }

/** Tray photos whose file name matches a row's file name (ignoring extension and case): they become that product's cover. */
export function findPhotoMatches(rows: BulkRow[], tray: TrayPhoto[]): PhotoMatch[] {
  const byBase = new Map<string, BulkRow>();
  rows.forEach(r => { const b = baseOf(r.fileName); if (b && r.createState !== 'created' && !byBase.has(b)) byBase.set(b, r); });
  const added = new Map<string, number>();
  const out: PhotoMatch[] = [];
  for (const p of tray) {
    if (p.state !== 'done' || !p.url) continue;
    const row = byBase.get(baseOf(p.name));
    if (!row) continue;
    const n = row.images.length + (added.get(row.id) ?? 0);
    if (n >= MAX_ROW_PHOTOS) continue;
    added.set(row.id, (added.get(row.id) ?? 0) + 1);
    out.push({ photoId: p.id, rowId: row.id, url: p.url });
  }
  return out;
}

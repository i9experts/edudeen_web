import client from '../client';
import type { OrderTrust } from './trust';
import { ENDPOINTS } from '../endpoints';
import type { PublicStoreProduct } from './store';
import type { PostexShipment } from './postex';
import type { PickupHandoverView } from './orders';

// ── Education taxonomy ──────────────────────────────────────────────────────────

export const EDUCATION_LEVELS = [
  { value: 'preschool',            label: 'Preschool' },
  { value: 'primary_school',       label: 'Primary School' },
  { value: 'middle_school',        label: 'Middle School' },
  { value: 'secondary_school',     label: 'Secondary School' },
  { value: 'college',              label: 'College' },
  { value: 'university',           label: 'University' },
  { value: 'professional_courses', label: 'Professional Courses' },
  { value: 'islamic_education',    label: 'Islamic Education' },
  { value: 'other',                label: 'Other' },
] as const;

export type EducationLevel = (typeof EDUCATION_LEVELS)[number]['value'];

// ── Types ─────────────────────────────────────────────────────────────────────

export interface DigitalFile {
  url:      string;
  name:     string;
  size:     number;
  mimeType: string;
}

export interface DigitalPreviewMeta {
  enabled:         boolean;
  sourceFileIndex: number;
}

export interface DigitalMeta {
  files:                DigitalFile[];
  downloadLimit:        string;          // 'unlimited' or a number as string
  linkExpiryDays:       number | null;
  pdfStampingEnabled:   boolean;
  licenseType:          'personal' | 'single_classroom' | 'school' | 'commercial';
  buyerDeliveryMessage: string;
  preview?:             DigitalPreviewMeta;
  /** Free sample anyone can download (seller views only — public views get sampleAvailable). */
  sampleFile?:          DigitalFile | null;
}

/** Who a resource is for — exam boards and an age range. */
export interface LearningMetaInput {
  curricula?: string[];
  ageMin?:    number | null;
  ageMax?:    number | null;
  language?:  'ur' | 'en' | 'ar' | 'mixed' | null;
  author?:    string | null;
  publisher?: string | null;
  edition?:   string | null;
  pages?:     number | null;
  isbn?:      string | null;
  binding?:   'paperback' | 'hardcover' | 'spiral' | null;
  bookType?: 'original' | 'translation' | 'commentary' | 'summary' | null;
  originalTitle?: string | null;
  originalAuthor?: string | null;
  translator?: string | null;
  commentator?: string | null;
  series?:    string | null;
  seriesOrder?: number | null;
  unit?:      string | null;
  resourceType?: string | null;
  classFrom?: string | null;
  classTo?:   string | null;
  coverStyle?: 'book' | 'flat' | null;
  /** How photos sit in tiles: 'cover' fills (crops), 'contain' shows the whole photo. Default 'cover'. */
  imageFit?: 'cover' | 'contain' | null;
  /** Digital only: files or an online course. */
  deliveryFormat?: DeliveryFormat;
}

export type DeliveryFormat = 'download' | 'course';
export interface CourseSummary { lessonCount: number; totalMinutes: number }

/** Extra licenses at their own price (digital only). */
export interface LicenseTierInput { license: 'single_classroom' | 'school' | 'commercial'; price: number; compareAtPrice?: number | null }

/** A single seller-defined attribute on a variant, e.g. {name:'Color', value:'Red'} — a
 *  product's variants can mix any attributes (Color, Size, Material…), up to 3 each,
 *  as long as every variant on the same product uses the same set of attribute names. */
export interface VariantOption {
  name:  string;
  value: string;
}

export interface ProductVariant {
  _id:            string;
  productId:      string;
  sku:            string;
  price:          number;
  /** The currency `price`/`compareAtPrice` are denominated in — the owning
   *  store's own Store.baseCurrency, stamped server-side at creation. */
  currency?:      'PKR' | 'USD' | null;
  compareAtPrice: number | null;
  options:        VariantOption[];
  stock:          number;
  unlimitedStock: boolean;
  shippingWeight: string | null;
  images:         string[];
  isDefault:      boolean;
  status:         string;
  isDelete:       boolean;
  createdAt:      string;
  updatedAt:      string;
}

/** Payload for creating (or editing) one variant via the dedicated variant-CRUD endpoints. */
export interface VariantInput {
  price:          number;
  compareAtPrice?: number | null;
  options?:       VariantOption[];
  stock?:         number;
  unlimitedStock?: boolean;
  shippingWeight?: string;
  images?:        string[];
  sku?:           string;
  isDefault?:     boolean;
}

export interface StoreProduct {
  _id:               string;
  sellerId:          string;
  storeId:           string;
  name:              string;
  slug:              string;
  description:       string;
  productType:       'physical' | 'digital';
  type:              'physical' | 'digital';
  categoryId:        string;
  subCategoryId:     string | null;
  educationLevel:    EducationLevel | null;
  images:            string[];
  /** Pictures the seller put inside the description (shown in the Description tab). */
  descriptionImages?: string[];
  samplePages?: string[];
  /** Seller's own read: full practice set with answers (public views only carry a count). */
  practice?: { questions: import('./practice').PracticeQuestion[]; previewCount: number } | null;
  /** Optional product video; null removes it on edit. */
  video?: { url: string; posterUrl: string | null; frontFirst: boolean } | null;
  tags:              string[];
  curricula?:        string[];
  ageMin?:           number | null;
  ageMax?:           number | null;
  language?:         'ur' | 'en' | 'ar' | 'mixed' | null;
  author?:           string | null;
  publisher?:        string | null;
  edition?:          string | null;
  pages?:            number | null;
  isbn?:             string | null;
  binding?:          'paperback' | 'hardcover' | 'spiral' | null;
  bookType?: 'original' | 'translation' | 'commentary' | 'summary' | null;
  originalTitle?: string | null;
  originalAuthor?: string | null;
  translator?: string | null;
  commentator?: string | null;
  series?:           string | null;
  seriesOrder?:      number | null;
  unit?:             string | null;
  resourceType?:     string | null;
  coverStyle?:      'book' | 'flat' | null;
  imageFit?:         'cover' | 'contain' | null;
  classFrom?:        string | null;
  classTo?:          string | null;
  /** Physical: parcel kind + packed size (cm) used for the delivery charge. */
  parcelType?:       'document' | 'standard' | 'fragile' | 'bulky';
  /** Per-product dispatch time in working days (1-7); null/absent = the store's. */
  dispatchDaysOverride?: number | null;
  packageCm?:        { l: number; w: number; h: number } | null;
  /** Admin-assigned trust badges (listing review). */
  trust?:            { scholarReviewed: boolean; ageAppropriateMin: number | null; ageAppropriateMax: number | null } | null;
  deliveryFormat?:   DeliveryFormat;
  digital:           DigitalMeta | null;
  status:            'draft' | 'active' | 'archived' | 'scheduled' | 'inactive' | 'pending_review' | 'rejected';
  scheduledAt:       string | null;
  /** Reviewer's note when an admin sent the listing back. */
  reviewNote?:       string | null;
  isListedOnEdudeen: boolean;
  /** Admin sales (campaigns) this product joined - only on the seller's own product responses. */
  campaignIds?:      string[];
  premiumDiscountPercent?: number | null;
  /** The seller turned Premium OFF for this product (also beats a store-wide default). A product has a Premium offer OR a platform sale, never both. */
  premiumOptOut?: boolean;
  isDelete:          boolean;
  createdAt:         string;
  updatedAt:         string;
  // injected by getProductById
  sellerName:        string | null;
  storeSlug:         string | null;
  storeName:         string | null;
  /** Present only while the store is on holiday (4 public fields). */
  storeHoliday?:     import('@/utils/storeHoliday').StoreHolidayInfo | null;
}

// ── Request payloads ──────────────────────────────────────────────────────────

export interface CreatePhysicalPayload extends LearningMetaInput {
  storeId:           string;
  name:              string;
  description:       string;
  /** Any active main category; omit to keep the store's category (create) / leave unchanged (edit). */
  categoryId?:       string;
  subCategoryId:     string | null;
  images:            string[];
  descriptionImages?: string[];
  samplePages?: string[];
  /** Optional product video; null removes it on edit. */
  video?: { url: string; posterUrl: string | null; frontFirst: boolean } | null;
  tags:              string[];
  isListedOnEdudeen: boolean;
  status:            'draft' | 'active' | 'scheduled';
  scheduledAt?:      string | null;
  /** Admin sales this product joins. Omit to leave unchanged on edit. */
  /** Seller-funded Premium member discount, 1-70 %; null clears it (store setting applies). Omit to leave unchanged. */
  premiumDiscountPercent?: number | null;
  /** The seller turned Premium OFF for this product (also beats a store-wide default). A product has a Premium offer OR a platform sale, never both. */
  premiumOptOut?: boolean;
  campaignIds?:      string[];
  parcelType?:       'document' | 'standard' | 'fragile' | 'bulky';
  /** Per-product dispatch time in working days (1-7); null/absent = the store's. */
  dispatchDaysOverride?: number | null;
  packageCm?:        { l: number; w: number; h: number } | null;
  // At least one variant is required — every variant must share the same
  // set of attribute names (e.g. all "Color"+"Size", not a mix).
  variants:          VariantInput[];
}

export interface CreateDigitalPayload extends LearningMetaInput {
  storeId:           string;
  name:              string;
  description:       string;
  productType:       'digital';
  categoryId?:       string;
  subCategoryId:     string | null;
  images:            string[];
  descriptionImages?: string[];
  samplePages?: string[];
  /** Optional product video; null removes it on edit. */
  video?: { url: string; posterUrl: string | null; frontFirst: boolean } | null;
  tags:              string[];
  isListedOnEdudeen: boolean;
  status:            'draft' | 'active' | 'scheduled';
  scheduledAt?:      string | null;
  /** Admin sales this product joins. Omit to leave unchanged on edit. */
  /** Seller-funded Premium member discount, 1-70 %; null clears it (store setting applies). Omit to leave unchanged. */
  premiumDiscountPercent?: number | null;
  /** The seller turned Premium OFF for this product (also beats a store-wide default). A product has a Premium offer OR a platform sale, never both. */
  premiumOptOut?: boolean;
  campaignIds?:      string[];
  price:             number;
  compareAtPrice:    number | null;
  digital:           DigitalMeta;
  licenseTiers?:     LicenseTierInput[];
  /** Online practice (digital downloads only). null/omitted = none. */
  practice?:         import('./practice').PracticeSetInput | null;
}

// Physical products manage price/stock/options per-variant exclusively through
// the variant CRUD endpoints below now — this payload only touches
// product-level fields (name/images/status/etc), never price or variants.
export interface EditPhysicalPayload extends LearningMetaInput {
  productId:         string;
  name:              string;
  description:       string;
  /** Any active main category; omit to keep the store's category (create) / leave unchanged (edit). */
  categoryId?:       string;
  subCategoryId:     string | null;
  images:            string[];
  descriptionImages?: string[];
  samplePages?: string[];
  /** Optional product video; null removes it on edit. */
  video?: { url: string; posterUrl: string | null; frontFirst: boolean } | null;
  tags:              string[];
  isListedOnEdudeen: boolean;
  status:            'draft' | 'active' | 'scheduled';
  scheduledAt?:      string | null;
  /** Admin sales this product joins. Omit to leave unchanged on edit. */
  /** Seller-funded Premium member discount, 1-70 %; null clears it (store setting applies). Omit to leave unchanged. */
  premiumDiscountPercent?: number | null;
  /** The seller turned Premium OFF for this product (also beats a store-wide default). A product has a Premium offer OR a platform sale, never both. */
  premiumOptOut?: boolean;
  campaignIds?:      string[];
  parcelType?:       'document' | 'standard' | 'fragile' | 'bulky';
  /** Per-product dispatch time in working days (1-7); null/absent = the store's. */
  dispatchDaysOverride?: number | null;
  packageCm?:        { l: number; w: number; h: number } | null;
}

export interface EditDigitalPayload extends LearningMetaInput {
  productId:      string;
  variantId:      string | null;
  name:           string;
  description:    string;
  categoryId?:    string;
  subCategoryId:  string | null;
  /** Cover + gallery photos (max 20). Omit to leave unchanged. */
  images?:        string[];
  descriptionImages?: string[];
  samplePages?: string[];
  /** Optional product video; null removes it on edit. */
  video?: { url: string; posterUrl: string | null; frontFirst: boolean } | null;
  tags?:          string[];
  isListedOnEdudeen?: boolean;
  status:         'draft' | 'active' | 'scheduled';
  scheduledAt?:   string | null;
  /** Admin sales this product joins. Omit to leave unchanged. */
  /** Seller-funded Premium member discount, 1-70 %; null clears it (store setting applies). Omit to leave unchanged. */
  premiumDiscountPercent?: number | null;
  /** The seller turned Premium OFF for this product (also beats a store-wide default). A product has a Premium offer OR a platform sale, never both. */
  premiumOptOut?: boolean;
  campaignIds?:   string[];
  price:          number;
  compareAtPrice: number | null;
  digital:        DigitalMeta;
  /** Replaces all extra licenses; [] removes them. */
  licenseTiers?:  LicenseTierInput[];
  /** Online practice (digital downloads only). null clears it; omit to leave unchanged. */
  practice?:      import('./practice').PracticeSetInput | null;
}

// ── Response shapes ───────────────────────────────────────────────────────────

interface ApiResponse<T> {
  success: boolean;
  message: string;
  data:    T;
}

export interface CreateProductData {
  product:        StoreProduct;
  defaultVariant?: ProductVariant;
  /** Physical products come back with every variant created. */
  variants?:       ProductVariant[];
}

export interface EditProductData {
  product: StoreProduct;
  variant: ProductVariant;
}

export interface GetProductData {
  product:        StoreProduct;
  variants:       ProductVariant[];
  defaultVariant: ProductVariant | null;
  /** Resolved server-side so screens never print a raw id. */
  categoryName?:    string | null;
  subCategoryName?: string | null;
}


export interface InventoryProduct {
  productId:    string;
  sku:          string;
  name:         string;
  image:        string | null;
  slug?:        string | null;
  type:         'physical' | 'digital';
  productType?: 'physical' | 'digital';
  deliveryFormat?: DeliveryFormat;
  courseSummary?: CourseSummary | null;
  stock:        number | string;
  stockStatus:  string;
  status:       'active' | 'draft' | 'archived' | 'inactive' | 'scheduled' | 'pending_review' | 'rejected';
  /** Reviewer's note when an admin sent the listing back. */
  reviewNote?:  string | null;
  /** An edit to this live listing is waiting for admin approval / was declined (reason). */
  hasPendingEdit?: boolean;
  pausedByPlan?: boolean;
  editRejection?: string | null;
  price:        number;
  allTimeSales: number;
  /** Last 30 days (Pakistan time), same rules as Analytics. views30d null = no tracked day yet. */
  views30d?: number | null;
  sales30d?: number;
  /** Pro plans only; null otherwise. */
  conversionPct?: number | null;
  conversionLocked?: boolean;
  /** 0-100 listing completeness and what is missing. */
  qualityScore?: number;
  qualityMissing?: string[];
  /** Seller 'Listing tips': plain-language basic checks this listing fails (empty/absent = fine). */
  listingTips?: string[];
  /** Set for products whose stock can be edited inline (single variant). */
  defaultVariantId?: string | null;
  variantCount?:     number;
  /** Offers: admin sales this product is in, its own Premium % (null = store default) and the explicit Premium opt-out. */
  campaignIds?:      string[];
  premiumDiscountPercent?: number | null;
  premiumOptOut?:    boolean;
  /** Why an "In review" listing is waiting (display only). */
  reviewReason?:     string | null;
  /** Seller's "running low" line (default 10) and whether they set their own. */
  lowStockThreshold?: number;
  hasCustomThreshold?: boolean;
  /** Out-of-stock tab: 'out' (0 left, red) / 'low' (1-3 left) / null. stockHidden = hidden from buyers because stock ran out. */
  stockTab?:    'out' | 'low' | null;
  stockHidden?: boolean;
}

export interface StockHistoryItem { id: string; old: number; new: number; source: 'manual' | 'bulk'; createdAt: string }
/** GET /api/inventory/stock-history/:storeId/:productId - last 20 stock changes (seller only). */
export function apiGetStockHistory(storeId: string, productId: string) {
  return client.get<never, ApiResponse<{ items: StockHistoryItem[] }>>(ENDPOINTS.INVENTORY.STOCK_HISTORY(storeId, productId));
}
/** PATCH /api/inventory/low-stock-threshold/:storeId/:productId - whole 0..1000, null = back to the default (10). */
export function apiSetLowStockThreshold(storeId: string, productId: string, threshold: number | null) {
  return client.patch<never, ApiResponse<{ productId: string; lowStockThreshold: number; hasCustomThreshold: boolean }>>(
    ENDPOINTS.INVENTORY.LOW_STOCK_THRESHOLD(storeId, productId), { threshold },
  );
}

export type BulkOfferAction = 'premium_on' | 'premium_off' | 'campaign_add' | 'campaign_remove';
export interface BulkOffersResult { updated: string[]; skipped: { id: string; reason: string }[] }
/** PATCH /api/products/bulk-offers - seller only (max 200 products). Skipped products come back with a reason. */
export function apiBulkOffers(body: { storeId: string; productIds: string[]; action: BulkOfferAction; percent?: number; campaignId?: string }) {
  return client.patch<never, ApiResponse<BulkOffersResult>>('/api/products/bulk-offers', body);
}
export interface BulkStatusResult {
  updated: { id: string; name: string; status: string }[];
  skipped: { id: string; name: string; reason: string }[];
  changedMeanwhile: number;
}
/** PATCH /api/products/bulk-status - seller only (max 100). A product that cannot change is skipped with a reason. */
export function apiBulkStatus(ids: string[], active: boolean) {
  return client.patch<never, ApiResponse<BulkStatusResult>>('/api/products/bulk-status', { ids, active });
}

export interface BulkPublishResult {
  live: { id: string; name: string; status: string }[];
  review: { id: string; name: string }[];
  failed: { id: string; name: string; reason: string }[];
  skipped: { id: string; name: string; reason: string }[];
}
/** PATCH /api/products/bulk-publish - seller only, drafts only (max 25 per call). Each runs the product page's own publish checks. */
export function apiBulkPublish(ids: string[]) {
  return client.patch<never, ApiResponse<BulkPublishResult>>('/api/products/bulk-publish', { ids });
}
/** GET /api/products/draft-ids - every draft of the store, newest first (for "Publish all drafts"). */
export function apiDraftIds(storeId: string) {
  return client.get<never, ApiResponse<{ ids: string[]; more: boolean }>>('/api/products/draft-ids', { params: { storeId } });
}

export interface BulkDeleteResult {
  deleted: { id: string; name: string; from: string }[];
  skipped: { id: string; name: string; reason: string }[];
}
/** PATCH /api/products/bulk-delete - seller only (max 100 per call). Same soft delete as the single Delete. */
export function apiBulkDelete(ids: string[]) {
  return client.patch<never, ApiResponse<BulkDeleteResult>>('/api/products/bulk-delete', { ids });
}

export interface BulkUnpublishResult {
  unpublished: { id: string; name: string; from: string }[];
  skipped: { id: string; name: string; reason: string }[];
  changedMeanwhile: number;
}
/** PATCH /api/products/bulk-unpublish - seller only (max 100 per call). Back to drafts; Edudeen's approval is kept. */
export function apiBulkUnpublish(ids: string[]) {
  return client.patch<never, ApiResponse<BulkUnpublishResult>>('/api/products/bulk-unpublish', { ids });
}
/** GET /api/products/live-ids - every live or scheduled product of the store, newest first (for "Unpublish all live"). */
export function apiLiveIds(storeId: string) {
  return client.get<never, ApiResponse<{ ids: string[]; more: boolean }>>('/api/products/live-ids', { params: { storeId } });
}

export interface BulkPriceItem { id: string; name: string; from: number | null; to: number | null; ok: boolean; unchanged?: boolean; reason?: string }
export interface BulkPriceResult { dryRun: boolean; canApply?: boolean; items: BulkPriceItem[] }
/** PATCH /api/products/bulk-price - all-or-nothing (max 100). `dryRun` returns the old -> new preview. */
export function apiBulkPrice(body: { ids: string[]; mode: 'set' | 'percent'; value: number; dryRun?: boolean }) {
  return client.patch<never, ApiResponse<BulkPriceResult>>('/api/products/bulk-price', body);
}

/** PATCH /api/products/stock/bulk — seller only; sets absolute stock per variant. */
export function apiBulkUpdateStock(storeId: string, updates: { variantId: string; stock: number }[]) {
  return client.patch<never, ApiResponse<{ updated: number; skipped: { variantId: string; reason: string }[] }>>(
    ENDPOINTS.PRODUCT.BULK_STOCK, { storeId, updates },
  );
}

export type StockAdjustMode = 'set' | 'add' | 'subtract';
export interface StockAdjustResult {
  updated: { id: string; name: string; from: number; to: number }[];
  skipped: { id: string; name: string; reason: string; code: 'digital' | 'unlimited' | 'variants' | 'range' | 'unchanged' | 'changed' }[];
}
/** PATCH /api/products/stock/bulk (product-level) - seller only, max 100 products. Digital/unlimited are skipped with a reason. */
export function apiBulkAdjustStock(storeId: string, ids: string[], mode: StockAdjustMode, value: number) {
  return client.patch<never, ApiResponse<StockAdjustResult>>(ENDPOINTS.PRODUCT.BULK_STOCK, { storeId, ids, mode, value });
}

export interface InventoryStats {
  totalProducts: number;
  inStock:       number;
  lowStock:      number;
  outOfStock:    number;
  unlimited?:    number;
  /** Products tab "Out of stock": live-or-hidden physical products with 0 stock (red) / 1-3 units left. */
  tabOut?:       number;
  tabLow?:       number;
  /** Store-wide product count per status (draft, pending_review, active, scheduled, inactive, rejected). */
  statusCounts?: Record<string, number>;
}

export interface InventoryPagination {
  page:          number;
  limit:         number;
  totalPages:    number;
  totalProducts: number;
}

export interface GetInventoryData {
  stats:      InventoryStats;
  pagination: InventoryPagination;
  products:   InventoryProduct[];
}

export interface LowStockItem {
  productId: string;
  name:      string;
  stock:     number;
}

export interface LowStockSummaryData {
  count:     number;
  threshold: number;
  items:     LowStockItem[];
}

// ── API functions ─────────────────────────────────────────────────────────────

export function apiCreatePhysicalProduct(payload: CreatePhysicalPayload) {
  return client.post<never, ApiResponse<CreateProductData>>(
    ENDPOINTS.PRODUCT.CREATE_PHYSICAL, payload,
  );
}

export function apiCreateDigitalProduct(payload: CreateDigitalPayload) {
  return client.post<never, ApiResponse<CreateProductData>>(
    ENDPOINTS.PRODUCT.CREATE_DIGITAL, payload,
  );
}

export function apiEditPhysicalProduct(_id: string, payload: EditPhysicalPayload) {
  return client.post<never, ApiResponse<EditProductData>>(
    ENDPOINTS.PRODUCT.EDIT_PRODUCT, payload,
  );
}

export function apiEditDigitalProduct(_id: string, payload: EditDigitalPayload) {
  return client.post<never, ApiResponse<EditProductData>>(
    ENDPOINTS.PRODUCT.EDIT_PRODUCT, payload,
  );
}

// Identical GETs fired while the first is still in flight (two components, React StrictMode's double effect)
// share one network request. Nothing is cached once it settles, so later calls always read fresh data.
const inflightGets = new Map<string, Promise<unknown>>();
function dedupeGet<T>(key: string, run: () => Promise<T>): Promise<T> {
  const hit = inflightGets.get(key);
  if (hit) return hit as Promise<T>;
  const p = run().finally(() => { inflightGets.delete(key); });
  inflightGets.set(key, p);
  return p;
}

export function apiGetMyProductById(id: string) {
  return dedupeGet(`my-product:${id}`, () => client.get<never, ApiResponse<GetProductData>>(
    ENDPOINTS.PRODUCT.GET_MY_PRODUCT_BY_ID(id),
  ));
}

/** POST /api/products/duplicate/:id - seller only; creates a DRAFT copy (new SKU/slug). */
export function apiDuplicateProduct(id: string) {
  return client.post<never, ApiResponse<{ productId: string; slug: string; name: string; status: string }>>(`/api/products/duplicate/${id}`);
}

/** PATCH /api/products/visibility/:id - seller only; Activate / Deactivate. `status` = where it landed (pending_review for never-approved). */
export function apiSetProductVisibility(id: string, active: boolean) {
  return client.patch<never, ApiResponse<{ status: string }>>(`/api/products/visibility/${id}`, { active });
}

export function apiDeleteProduct(id: string) {
  return client.delete<never, ApiResponse<null>>(
    ENDPOINTS.PRODUCT.DELETE_PRODUCT(id),
  );
}

// ── Variant CRUD (physical products only, seller-owned) ────────────────────────
// Add/edit/remove a variant after the product already exists — used by the
// "Manage Variants" section on the Edit Product page. Creation of the first
// variant(s) happens inline as part of apiCreatePhysicalProduct above.

export function apiListVariants(productId: string) {
  return client.get<never, ApiResponse<ProductVariant[]>>(ENDPOINTS.PRODUCT.VARIANTS.LIST(productId));
}

export function apiCreateVariant(productId: string, payload: VariantInput) {
  return client.post<never, ApiResponse<ProductVariant>>(ENDPOINTS.PRODUCT.VARIANTS.CREATE(productId), payload);
}

export function apiUpdateVariant(productId: string, variantId: string, payload: Partial<VariantInput>) {
  return client.patch<never, ApiResponse<ProductVariant>>(ENDPOINTS.PRODUCT.VARIANTS.UPDATE(productId, variantId), payload);
}

export function apiDeleteVariant(productId: string, variantId: string) {
  return client.delete<never, ApiResponse<ProductVariant[]>>(ENDPOINTS.PRODUCT.VARIANTS.DELETE(productId, variantId));
}

export function apiGetStoreInventory(
  storeId: string, page = 1, limit = 10,
  filters: {
    status?: 'active' | 'draft' | 'archived' | 'pending_review' | 'rejected' | 'inactive' | 'active,scheduled';
    q?: string;
    type?: 'physical' | 'digital';
    deliveryFormat?: 'download' | 'course';
    categoryId?: string;
    /** Store-wide sort by last-30-day views / sales (default = newest). */
    sort?: 'views' | 'sales';
    /** 'low' = only listings with a quality score under 60. */
    quality?: 'low';
    /** Inventory page: only products in this stock bucket (same buckets as the stat cards). */
    stockState?: 'low' | 'out' | 'in' | 'unlimited' | 'attention';
    /** Inventory page: store-wide sort (all pages). */
    sortBy?: 'name' | 'price' | 'stock' | 'status';
    order?: 'asc' | 'desc';
    /** Seller Categories page: only products that have no sub-category. */
    noSubcategory?: boolean;
  } = {},
  /** Optional: cancel this request (skips the shared in-flight dedupe) and cap it at 15 s. */
  signal?: AbortSignal,
) {
  // Backend supports ?status= and ?q= (name/SKU, case-insensitive) and counts
  // stats.totalProducts on the same filter. `limit` is capped at 100 server-side.
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (filters.status) params.set('status', filters.status);
  if (filters.q?.trim()) params.set('q', filters.q.trim());
  if (filters.type) params.set('type', filters.type);
  if (filters.deliveryFormat) params.set('deliveryFormat', filters.deliveryFormat);
  if (filters.categoryId) params.set('categoryId', filters.categoryId);
  if (filters.sort) params.set('sort', filters.sort);
  if (filters.quality) params.set('quality', filters.quality);
  if (filters.stockState) params.set('stockState', filters.stockState);
  if (filters.sortBy) params.set('sortBy', filters.sortBy);
  if (filters.order) params.set('order', filters.order);
  if (filters.noSubcategory) params.set('noSubcategory', '1');
  const url = `${ENDPOINTS.INVENTORY.GET_STORE_INVENTORY(storeId)}?${params.toString()}`;
  // `_retriedSlow` opts out of client.ts's one extra 30 s retry, so the caller sees the failure after 15 s.
  if (signal) return client.get<never, ApiResponse<GetInventoryData>>(url, { signal, timeout: 15000, _retriedSlow: true } as object);
  return dedupeGet(url, () => client.get<never, ApiResponse<GetInventoryData>>(url));
}

/** GET /api/inventory/low-stock-summary/:storeId — seller/admin only. */
export function apiGetLowStockSummary(storeId: string) {
  return client.get<never, ApiResponse<LowStockSummaryData>>(
    ENDPOINTS.INVENTORY.LOW_STOCK_SUMMARY(storeId),
  );
}

// ── Seller Orders types ───────────────────────────────────────────────────────

export interface SellerOrderCustomer {
  name:  string;
  email: string;
}

export interface SellerOrder {
  orderId:     string;
  orderNumber: string;
  customer:    SellerOrderCustomer;
  /** Placed with guest Cash on Delivery (no account): call the buyer to confirm before dispatch. */
  isGuestOrder?: boolean;
  product:     string;
  /** Number of lines in this package; the "×N" suffix shows only when the API sends it (> 1). */
  itemCount?:  number;
  /** sellerOrder.fulfillmentType — 'mixed' when the store's part of the order has both kinds. */
  type:        'physical' | 'digital' | 'mixed';
  productType?: 'physical' | 'digital';
  date:        string;
  amount:      number;
  /** Currency `amount` is denominated in (the order's own currency, fixed per store). */
  currency:    string | null;
  status:      string;
  isPaid:      boolean;
  paymentType: string;
  /** Cash to collect for THIS store's package (Cash on Delivery, incl. its own shipping); 0 otherwise. */
  codAmount?:  number;
  /** Paid online in advance by the buyer (Trust & Safety): not collected at the door. */
  advancePaid?: number;
  /** Who collects this COD package's cash: 'platform' = Edudeen's courier, 'seller' = the seller's own rider. Absent on old orders. */
  codCollector?: 'seller' | 'platform' | null;
  /** Who ships it (admin per-store setting); old orders without codCollector fall back to this for the cash side. */
  fulfillmentMode?: 'seller' | 'platform' | null;
  /** Ship-by time (payment, or order creation for COD, + 48 h); null when nothing is waiting to ship. */
  shipBy?: string | null;
  /** Same buyer + product set within 24 h (computed, advisory). */
  possibleDuplicate?: { orderId: string; orderNumber: string } | null;
  /** The buyer reported this delivered package as not received (still open). */
  notReceivedOpen?: boolean;
  /** 'pickup' = the parcel goes to a pickup point (absent / null = the buyer's home). */
  deliveryType?: 'pickup' | null;
  pickupPoint?: { name: string; city: string } | null;
  /** Edudeen has put the order on hold: don't ship until it is released (shipping is refused meanwhile). */
  hold?: SellerOrderHold | null;
  /** Trust & Safety's cash-on-delivery risk when the order was placed. */
  trust?: OrderTrust | null;
}

export interface SellerOrderHold { since: string; note: string | null }

export type SellerOrderTab = 'needs_action' | 'shipped' | 'delivered' | 'completed' | 'cancelled' | 'all';

/** Per-tab counts (same scope as the list) + the dashboard's 'orders to ship' / 'overdue' numbers. */
export interface SellerOrderCounts {
  needs_action: number; shipped: number; delivered: number; completed: number; cancelled: number; all: number;
  toShip: number; overdue: number;
}

export interface SellerOrderStats {
  totalOrders: number;
  revenue:     number;
  pending:     number;
  avgOrder:    number;
  orderValue?: number;
  paidRevenue?: number;
}

export interface SellerOrderPagination {
  page:        number;
  limit:       number;
  totalPages:  number;
  totalOrders: number;
}

export interface GetSellerOrdersData {
  stats:      SellerOrderStats;
  counts?:    SellerOrderCounts;
  pagination: SellerOrderPagination;
  orders:     SellerOrder[];
}

/** Server-side filters supported by GET /orders/seller-orders/:storeId
 *  (orders.service getSellerOrders): `status` matches sellerOrders.status,
 *  `type` matches sellerOrders.fulfillmentType, `q` searches order number /
 *  buyer name or email / this store's item names. The backend caps `limit` at 50. */
export interface SellerOrderFilters {
  status?: string;
  /** Orders page tab (package status of this store); needs_action is sorted by ship-by. */
  tab?:    SellerOrderTab;
  type?:   'physical' | 'digital' | 'mixed' | '';
  time?:   'today' | 'week' | 'month' | '';
  q?:      string;
  /** Dashboard 'Action required' lists. */
  action?: 'toship' | 'overdue' | '';
  /** Customers panel: only this buyer's orders in this store. */
  buyer?: string;
}

export function apiGetSellerOrders(storeId: string, page = 1, limit = 10, filters: SellerOrderFilters = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (filters.status) params.set('status', filters.status);
  if (filters.tab)    params.set('tab', filters.tab);
  if (filters.type)   params.set('type', filters.type);
  if (filters.time)   params.set('time', filters.time);
  if (filters.action) params.set('action', filters.action);
  if (filters.q?.trim()) params.set('q', filters.q.trim());
  if (filters.buyer) params.set('buyer', filters.buyer);
  return client.get<never, ApiResponse<GetSellerOrdersData>>(
    `${ENDPOINTS.SELLER_ACCOUNT.GET_SELLER_ORDERS(storeId)}?${params.toString()}`,
  );
}

/** GET /api/orders/seller-orders/:storeId/export — sales report CSV with the same filters as the list. */
export function apiExportSellerOrders(storeId: string, filters: SellerOrderFilters = {}): Promise<string> {
  const params = new URLSearchParams();
  if (filters.tab)    params.set('tab', filters.tab);
  if (filters.type)   params.set('type', filters.type);
  if (filters.action) params.set('action', filters.action);
  if (filters.q?.trim()) params.set('q', filters.q.trim());
  if (filters.buyer)  params.set('buyer', filters.buyer);
  return client.get<never, string>(
    `${ENDPOINTS.SELLER_ACCOUNT.GET_SELLER_ORDERS(storeId)}/export?${params.toString()}`,
    { responseType: 'text' },
  );
}

export interface SellerOrderDetailItem {
  productId:   string;
  variantId:   string | null;
  name:        string;
  image:       string | null;
  sku:         string | null;
  type:        'physical' | 'digital';
  productType: string | null;
  options:     { name: string; value: string }[];
  licenseType: string | null;
  quantity:    number;
  price:       number;
  totalPrice:  number;
  status:      string | null;
  cancelReason?: string | null;
  returnStatus?: 'none' | 'requested' | 'approved' | 'rejected' | string;
  returnReason?: string | null;
  returnRequestedAt?: string | null;
  returnRejectReason?: string | null;
}

export interface SellerOrderShippingAddress {
  recipientName: string;
  phoneNumber:   string;
  addressLine1:  string;
  addressLine2:  string | null;
  city:          string;
  state:         string;
  zipCode:       string;
}

export interface SellerOrderDetail {
  reviewRequestedAt?: string | null;
  /** Pickup-point handover state (pickup orders only). The collection code is never included. */
  pickup?: PickupHandoverView | null;
  /** When a delivered, paid package completes by itself (null = never). */
  autoCompleteAt?: string | null;
  orderId:         string;
  orderNumber:     string;
  date:            string;
  currency:        string;
  isPaid:          boolean;
  paymentType:     string;
  codAmount?:      number;
  advancePaid?:    number;
  codCollector?:   'seller' | 'platform' | null;
  customer:        SellerOrderCustomer & { phone: string | null };
  /** Placed with guest Cash on Delivery (no account): call the buyer to confirm before dispatch. */
  isGuestOrder?:   boolean;
  shippingAddress: SellerOrderShippingAddress | null;
  /** 'pickup' = the buyer collects from a pickup point; `shippingAddress` is then the POINT's address (with the buyer's name + phone). */
  deliveryType?:   'pickup' | null;
  pickupPoint?:    { id: string; name: string; address: string; city: string; province?: string; phone?: string; hours?: string } | null;
  status:          string;
  cancelReason?:   string | null;
  cancelledAt?:    string | null;
  /** Failed delivery attempts recorded on this package (by the seller or the Edudeen team). */
  deliveryAttempts?: number;
  deliveryIssues?: { kind: 'failed_attempt' | 'rescheduled' | 'returned_to_sender'; reason: string | null; note?: string | null; rescheduledFor?: string | null; at: string | null }[];
  /** Buyer feedback on delivery (record only). */
  buyerConfirmedAt?: string | null;
  notReceived?:    { at: string; reason: string | null; resolvedAt: string | null; open: boolean } | null;
  type:            'physical' | 'digital' | 'mixed';
  subtotal:        number;
  tracking:       { carrier: string | null; trackingNumber: string | null; trackingUrl: string | null; expectedDeliveryDate?: string | null; note?: string | null } | null;
  /** Stored money breakdown for this package (API never recalculates). */
  amounts?:        { pricesHidden: boolean; currency: string; itemsSubtotal?: number; deliveryCharge?: number; buyerPays?: number; earnings?: { amount: number; currency: string } | null };
  /** Set when the shipment was booked through a courier integration. */
  shipment?:       PostexShipment | null;
  /** How the delivery charge was priced at checkout; booking is locked to this courier. */
  shippingCourier?: { courier: string | null; service: string | null; etaDays: number | null; source: 'live' | 'slab' | 'zone' | 'self' } | null;
  giftMessage?:    string | null;
  giftWrap?:       boolean;
  /** Computed on read, advisory only. */
  warnings?:       { possibleDuplicate: { orderId: string; orderNumber: string } | null; address: { code: string; text: string }[] };
  returnStatus?:   string;
  hold?:           SellerOrderHold | null;
  trackingEvents?: Array<{ status: string | null; description: string | null; location: string | null; at: string | null; source: string }>;
  shippedAt:       string | null;
  deliveredAt:     string | null;
  items:           SellerOrderDetailItem[];
}

/** GET /api/orders/seller-orders/:storeId/:orderId — this store's part of one order (owner only). */
export function apiGetSellerOrderDetail(storeId: string, orderId: string) {
  return client.get<never, ApiResponse<SellerOrderDetail>>(
    `${ENDPOINTS.SELLER_ACCOUNT.GET_SELLER_ORDERS(storeId)}/${orderId}`,
  );
}

export interface SellerPrintOrder {
  orderId: string; orderNumber: string; date: string; currency: string;
  type: 'physical' | 'digital' | 'mixed'; status: string;
  isGift: boolean; pricesHidden: boolean; giftMessage: string | null; giftWrap: boolean;
  paymentType: string; isPaid: boolean;
  codAmount: number | null; subtotal: number | null; shippingFee: number | null;
  customer: { name: string; phone: string | null };
  shippingAddress: SellerOrderShippingAddress | null;
  deliveryType?: 'pickup' | null;
  pickupPoint?: { id: string; name: string; address: string; city: string; province?: string; phone?: string; hours?: string } | null;
  items: { name: string; sku: string | null; type: string; options: { name: string; value: string }[]; licenseType: string | null; quantity: number; price: number | null; totalPrice: number | null; status: string | null }[];
}

/** GET /api/orders/seller-orders/:storeId/print?ids=a,b — up to 50 of this store's orders for printing. */
export function apiGetSellerOrdersForPrint(storeId: string, ids: string[]) {
  return client.get<never, ApiResponse<{ store: { name: string; logo: string | null }; orders: SellerPrintOrder[] }>>(
    `${ENDPOINTS.SELLER_ACCOUNT.GET_SELLER_ORDERS(storeId)}/print`,
    { params: { ids: ids.join(',') } },
  );
}

export interface FreeClaim {
  orderId:     string;
  productId:   string | null;
  productName: string;
  buyerName:   string;
  buyerEmail:  string | null;
  claimedAt:   string;
}

/** GET /api/orders/seller-free-claims/:storeId — who availed this store's free products (not orders). */
export function apiGetSellerFreeClaims(storeId: string, page = 1, limit = 10) {
  return client.get<never, ApiResponse<{ claims: FreeClaim[]; total: number; page: number; totalPages: number }>>(
    `/api/orders/seller-free-claims/${storeId}?page=${page}&limit=${limit}`,
  );
}

/** Orders across every store the seller owns — used by the cross-store seller dashboard. */
export function apiGetMySellerOrders(page = 1, limit = 10) {
  return client.get<never, ApiResponse<GetSellerOrdersData>>(
    `${ENDPOINTS.SELLER_ACCOUNT.GET_MY_SELLER_ORDERS}?page=${page}&limit=${limit}`,
  );
}


// ── Storefront promotion sections (public) ─────────────────────────────────────
interface StorefrontProductsData { products: PublicStoreProduct[] }

/** Seller-pinned products ("Manual Pin"/"Seller Featured"), in the seller's chosen order. */
export function apiGetPinnedProducts(storeId: string) {
  return client.get<never, ApiResponse<StorefrontProductsData>>(ENDPOINTS.PRODUCT.STORE_PINNED(storeId));
}

export function apiGetNewArrivals(storeId: string, limit = 12) {
  return client.get<never, ApiResponse<StorefrontProductsData>>(ENDPOINTS.PRODUCT.STORE_NEW_ARRIVALS(storeId), { params: { limit } });
}

/** All-time unit-sales leaderboard for the store. */
export function apiGetBestSellers(storeId: string, limit = 12) {
  return client.get<never, ApiResponse<StorefrontProductsData>>(ENDPOINTS.PRODUCT.STORE_BEST_SELLERS(storeId), { params: { limit } });
}

export interface StorefrontHighlightRows {
  featured: PublicStoreProduct[];
  newArrivals: PublicStoreProduct[];
  bestSellers: PublicStoreProduct[];
  config: { showNewArrivals: boolean; showBestSellers: boolean };
}

/** Published highlight rows for a store page (Featured / New arrivals / Best sellers). Never the seller's draft. */
export function apiGetStorefrontHighlights(storeId: string) {
  return client.get<never, ApiResponse<StorefrontHighlightRows>>(ENDPOINTS.PRODUCT.STORE_HIGHLIGHTS(storeId));
}

/** Seller preview of the editor's unsaved choices (own store only). */
export function apiPreviewStorefrontHighlights(storeId: string, draft: { featuredProductIds: string[]; showNewArrivals: boolean; showBestSellers: boolean }) {
  return client.get<never, ApiResponse<StorefrontHighlightRows>>(ENDPOINTS.PRODUCT.STORE_HIGHLIGHTS_PREVIEW(storeId), {
    params: { ids: draft.featuredProductIds.join(','), newArrivals: draft.showNewArrivals ? '1' : '0', bestSellers: draft.showBestSellers ? '1' : '0' },
  });
}

/** Same leaderboard narrowed to the last 7 days. */
export function apiGetTrendingProducts(storeId: string, limit = 12) {
  return client.get<never, ApiResponse<StorefrontProductsData>>(ENDPOINTS.PRODUCT.STORE_TRENDING(storeId), { params: { limit } });
}


/** Changes only a listing's status (the edit endpoint ignores fields it isn't sent). */
export function apiSetProductStatus(productId: string, status: 'draft' | 'active') {
  return client.post<never, ApiResponse<EditProductData>>(ENDPOINTS.PRODUCT.EDIT_PRODUCT, { productId, status });
}

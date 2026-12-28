import client from '../client';
import { ENDPOINTS } from '../endpoints';
import type { VariantOption } from './product';
import { cachedRequest } from './requestCache';

export type { VariantOption };

export interface ProductVariant {
  _id:            string;
  productId:      string;
  sku:            string;
  price:          number;
  /** The currency `price`/`compareAtPrice` are denominated in — the owning
   *  store's own Store.baseCurrency. */
  currency?:      'PKR' | 'USD' | null;
  compareAtPrice: number | null;
  options:        VariantOption[];
  stock:          number;
  unlimitedStock?: boolean;
  shippingWeight: string | null;
  images:         string[];
  isDefault?:     boolean;
  status:         string;
  isDelete:       boolean;
  createdAt:      string;
  updatedAt:      string;
  // Present only when the requester has an active, discount-granting
  // subscription to this product's store — resolved server-side only.
  // The product itself is never hidden or gated; this is purely a price
  // annotation shown alongside the regular price.
  subscriberPrice?:    number;
  youSaveUSD?:         number;
  discountPercent?:    number;
  subscriberPlanName?: string;
  minOrderValueUSD?:   number | null;
  /** Edudeen Premium members only: the member price (in this variant's currency) and the seller's percent. */
  premiumPrice?:           number;
  /** Combined Premium percent (seller + Edudeen); the parts are below. */
  premiumDiscountPercent?: number;
  premiumSellerPercent?:   number;
  premiumPlatformPercent?: number;
  /** The original (list) price to strike through for a member: compare-at when the seller runs a normal sale, else the price. */
  listPrice?:              number;
  /** A running platform sale on THIS variant (server-computed from the list price, only when cheaper than the price): what the buyer pays. */
  campaignPrice?:          number;
  campaignListPrice?:      number;
  campaignId?:             string;
}

export interface DigitalProduct {
  files:                 { url: string; name: string; size: number; mimeType: string }[];
  downloadLimit:         string;
  linkExpiryDays:        number;
  pdfStampingEnabled:    boolean;
  licenseType:           string;
  buyerDeliveryMessage:  string;
  previewAvailable?:     boolean;
  /** Public views strip `files` and send only how many there are. */
  fileCount?:            number;
  /** Upper-case file extensions of the deliverable (PDF, DOCX, MP4...) — public views only. */
  fileFormats?:          string[];
  /** Total size of the files in bytes, when every file's size is known. */
  fileSizeTotal?:        number | null;
  /** Total PDF pages across the files, when known. */
  pageCount?:            number | null;
  /** A free sample exists — fetch it with apiGetProductSample. */
  sampleAvailable?:      boolean;
  sampleName?:           string | null;
}

export type ProductPreviewData =
  | { type: 'pdf';   pages: string[]; expiresAt: number }
  | { type: 'image'; url: string;     expiresAt: number }
  | { type: 'video'; url: string;     expiresAt: number }
  | { type: 'audio'; url: string;     expiresAt: number };

// A product's store can be opted into more than one platform sale campaign,
// but the backend already resolves that down to the single best-for-buyer
// one (see MarketingService.pickPrimaryCampaignForBadge) — the frontend just
// renders whatever it's given, never picks among candidates itself.
export interface ActiveCampaignBadge {
  campaignId:    string;
  name:          string;
  discountType:  'percentage' | 'fixed' | null;
  discountValue: number | null;
  /** Only meaningful when discountType === 'fixed' — always 'USD' (the platform pivot). */
  currency:      string | null;
  endDate:       string;
  /** Edudeen Premium members only: the sale has not started for the public yet. */
  earlyAccess?:  boolean;
  startDate?:    string | null;
}

export interface MarketplaceProduct {
  _id:               string;
  name:              string;
  /** Admin-picked "Featured by Edudeen" listing. */
  isFeatured?:       boolean;
  /** Waiting for a quality review: stays on the store page and in search, never in discovery rails. */
  needsReview?:      boolean;
  /** Admin hid it from recommendations + search (true only; the page and URL still work). */
  hiddenFromRecommendations?: boolean;
  /** Fails a basic quality check (true only): ranks lower in the product-page rails. */
  lowQuality?:       boolean;
  sellerId:          string;
  storeId?:          string;
  storeSlug?:        string | null;
  /** Present only while the store is on holiday (4 public fields). */
  storeHoliday?:     import('@/utils/storeHoliday').StoreHolidayInfo | null;
  slug:              string;
  description:       string;
  /** Urdu copy (AI-translated and seller-reviewed); shown when the visitor browses in Urdu. */
  nameUr?:           string | null;
  descriptionUr?:    string | null;
  /** Pictures the seller added inside the description (Description tab on the product page). */
  descriptionImages?: string[];
  samplePages?: string[];
  /** Online practice: present only when the product has questions. */
  practice?: { count: number; previewCount: number };
  /** Optional product video: played in the product page gallery (cards always show a picture). */
  video?:            { url: string; posterUrl: string | null; frontFirst: boolean } | null;
  productType?:      'physical' | 'digital';
  type?:             'physical' | 'digital';
  categoryId:        string;
  subCategoryId?:    string | null;
  educationLevel?:   string | null;
  images:            string[];
  tags?:             string[];
  /** Exam boards it follows — see constants/learning.ts. */
  curricula?:        string[];
  /** Admin-assigned trust badges (listing review). */
  trust?:            { scholarReviewed: boolean; ageAppropriateMin: number | null; ageAppropriateMax: number | null } | null;
  ageMin?:           number | null;
  ageMax?:           number | null;
  /** Optional class range (constants/classLevels.ts values). */
  classFrom?:        string | null;
  classTo?:          string | null;
  /** Content language the seller stated (optional; old products have none). */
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
  /** Optional series name + position (same store); the product page lists the series in a table. */
  series?:           string | null;
  seriesOrder?:      number | null;
  /** Optional chapter / unit the resource covers. */
  unit?:             string | null;
  /** Optional kind of resource (digital); null/absent on old products. */
  resourceType?:     string | null;
  /** Product page only: in the top sellers AND 10+ sold. */
  isBestseller?:     boolean;
  /** 'flat' = plain photo card (toys etc.); anything else = book-cover look. */
  coverStyle?:       'book' | 'flat' | null;
  /** 'contain' = show the whole photo in tiles (landscape/square shots); default 'cover'. */
  imageFit?:         'cover' | 'contain' | null;
  deliveryFormat?:   'download' | 'course';
  /** Online courses: lesson count and total minutes. */
  courseSummary?:    { lessonCount: number; totalMinutes: number } | null;
  digital?:          DigitalProduct | null;
  viewCount:         number;
  wishlistCount:     number;
  purchaseCount:     number;
  averageRating:     number;
  /** Only present for a signed-in buyer: may they review this product / already did. */
  canReview?:        boolean;
  hasReviewed?:      boolean;
  ratingSum?:        number;
  totalRatings?:     number;
  lastWishlistedAt:  string | null;
  status:            string;
  isListedOnEdudeen?: boolean;
  isDelete:          boolean;
  createdAt:         string;
  updatedAt:         string;
  variants:          ProductVariant[];
  sellerName?:       string;
  /** TODO(owner): list endpoints don't return the store name yet (only product detail does); cards fall back to sellerName until they do. */
  storeName?:        string | null;
  storeLogo?:        string | null;
  sellerVerified?:   boolean;
  activeCampaign?:   ActiveCampaignBadge | null;
  /** Lowest sale price across variants when a platform sale really discounts this product. */
  campaignPrice?:    number;
  /** Edudeen Premium teaser: percent the seller gives members (0/absent = none). */
  premiumPercent?:   number;
  /** Breakdown of premiumPercent: the seller's part and the Edudeen-funded part. */
  premiumSellerPercent?:   number;
  premiumPlatformPercent?: number;
  /** Product page only: best PUBLIC seller coupon that applies to this product right now. */
  publicCoupon?: { code: string; percent: number } | null;
}

export interface ProductsByCategoryResponse {
  message: string;
  success: boolean;
  /** Typo tolerance: the search found nothing for `originalQuery`, so these are results for `correctedQuery`. */
  correctedQuery?: string;
  originalQuery?: string;
  /** Few/no results: a likely spelling the buyer may have meant. */
  didYouMean?: string;
  data: {
    total:    number;
    page:     number | string;
    limit:    number | string;
    products: MarketplaceProduct[];
  };
}

interface ProductByIdResponse {
  message: string;
  success: boolean;
  data: {
    product:        MarketplaceProduct & { sellerName: string };
    variants:       ProductVariant[];
    defaultVariant: ProductVariant;
  };
}

export type MarketplaceSortBy = 'newest' | 'price_asc' | 'price_desc' | 'rating' | 'popularity';

export function apiGetAllProducts(
  page = 1, limit = 10, categoryId?: string,
  productType?: 'physical' | 'digital',
  educationLevel?: string,
  campaignId?: string,
  minPrice?: number, maxPrice?: number, minRating?: number, sortBy?: MarketplaceSortBy,
  format?: 'course',
  classValue?: string,
  resourceType?: string,
  fileType?: string,
  language?: string,
  unit?: string,
) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) });
  if (format) params.set('format', format);
  if (resourceType) params.set('resourceType', resourceType);
  if (fileType) params.set('fileType', fileType);
  if (language) params.set('language', language);
  if (unit?.trim()) params.set('unit', unit.trim());
  if (classValue) params.set('class', classValue);
  if (categoryId) params.set('id', categoryId);
  if (productType) params.set('productType', productType);
  if (educationLevel) params.set('educationLevel', educationLevel);
  if (campaignId) params.set('campaignId', campaignId);
  if (minPrice != null) params.set('minPrice', String(minPrice));
  if (maxPrice != null) params.set('maxPrice', String(maxPrice));
  if (minRating != null) params.set('minRating', String(minRating));
  if (sortBy) params.set('sortBy', sortBy);
  return client.get<never, ProductsByCategoryResponse>(
    `${ENDPOINTS.MARKETPLACE.PRODUCTS_BY_CATEGORY}?${params.toString()}`,
  );
}

/** Everything the marketplace browse endpoint can filter on, as named fields. */
export interface BrowseParams {
  /** Skip typo correction ("Search instead for …"). */
  exact?:         boolean;
  q?:             string;
  categoryId?:    string;
  productType?:   'physical' | 'digital';
  educationLevel?: string;
  campaignId?:    string;
  minPrice?:      number;
  maxPrice?:      number;
  minRating?:     number;
  sortBy?:        MarketplaceSortBy;
  /** Exam board (CURRICULA value). */
  curriculum?:    string;
  /** Suitable for a child of this age. */
  age?:           number;
  /** Exact class (constants/classLevels.ts value), e.g. "class-3"; several = comma list "class-1,class-2,class-3" (any of them). */
  classValue?:    string;
  /** Only listings an admin has featured. */
  featured?:      boolean;
  /** Online course listings only. */
  format?:        'course';
  /** Comma list of resource types (worksheet, lesson, ...) / file-type groups (pdf, word, ...). */
  resourceType?:  string;
  fileType?:      string;
  /** Comma list of languages (ur, en, ar, mixed) and a chapter/unit text (contains match). */
  language?:      string;
  unit?:          string;
  /** Only products that carry online practice questions. */
  practice?:      boolean;
  page?:          number;
  /** Server caps this at 50. */
  limit?:         number;
}

/** Free sample link (valid ~10 minutes). */
export function apiGetProductSample(idOrSlug: string) {
  return client.get<never, { success: boolean; data: { name: string; mimeType: string; url: string } }>(`/api/products/sample/${idOrSlug}`);
}

export function apiBrowseProducts(p: BrowseParams) {
  const params = new URLSearchParams({ page: String(p.page ?? 1), limit: String(p.limit ?? 24) });
  if (p.q?.trim()) params.set('q', p.q.trim());
  if (p.categoryId) params.set('id', p.categoryId);
  if (p.productType) params.set('productType', p.productType);
  if (p.educationLevel) params.set('educationLevel', p.educationLevel);
  if (p.campaignId) params.set('campaignId', p.campaignId);
  if (p.minPrice != null) params.set('minPrice', String(p.minPrice));
  if (p.maxPrice != null) params.set('maxPrice', String(p.maxPrice));
  if (p.minRating != null) params.set('minRating', String(p.minRating));
  if (p.sortBy) params.set('sortBy', p.sortBy);
  if (p.curriculum) params.set('curriculum', p.curriculum);
  if (p.age != null) params.set('age', String(p.age));
  if (p.classValue) params.set('class', p.classValue);
  if (p.featured) params.set('featured', '1');
  if (p.format) params.set('format', p.format);
  if (p.resourceType) params.set('resourceType', p.resourceType);
  if (p.fileType) params.set('fileType', p.fileType);
  if (p.language) params.set('language', p.language);
  if (p.unit?.trim()) params.set('unit', p.unit.trim());
  if (p.practice) params.set('practice', '1');
  if (p.exact) params.set('exact', '1');
  return client.get<never, ProductsByCategoryResponse>(
    `${ENDPOINTS.MARKETPLACE.PRODUCTS_BY_CATEGORY}?${params.toString()}`,
  );
}

/** Option counts for the filter drawer. Respects category + class + search + type only. Callers must treat any failure as 'no counts'. */
export interface FilterCounts { resourceType: Record<string, number>; fileType: Record<string, number>; language: Record<string, number>; sampled: number }
export function apiGetFilterCounts(p: { categoryId?: string; classValue?: string; q?: string; productType?: 'physical' | 'digital' }) {
  const params = new URLSearchParams();
  if (p.categoryId) params.set('id', p.categoryId);
  if (p.classValue) params.set('class', p.classValue);
  if (p.q?.trim()) params.set('q', p.q.trim());
  if (p.productType) params.set('productType', p.productType);
  // 30 s in memory: the home "Shop by resource type" row and the filter drawer ask the same question, and for a signed-in
  // buyer the API cannot cache it (it depends on the account), so this keeps repeat visits off the database.
  const qs = params.toString();
  return cachedRequest(`filter-counts:${qs}`, 30_000, () => client.get<never, { success: boolean; data: FilterCounts }>(`/api/products/filter-counts?${qs}`));
}

/** GET /api/products/compare?ids=a,b,c — public, max 4, same sanitised shape as listings. */
export function apiCompareProducts(ids: string[]) {
  return client.get<never, { success: boolean; message?: string; data: { products: MarketplaceProduct[] } }>(
    `/api/products/compare?ids=${ids.slice(0, 4).map(encodeURIComponent).join(',')}`,
  );
}

export interface EducationFacetLevel { level: string; count: number }
export interface EducationFacetOtherLevel { slug: string; displayName: string; count: number }
interface EducationFacetsResponse {
  success: boolean;
  data: { levels: EducationFacetLevel[]; otherLevels: EducationFacetOtherLevel[] };
}

/** GET /api/products/education/facets — public; backs the Education marketplace's dynamic filter chips. */
export function apiGetEducationFacets() {
  return client.get<never, EducationFacetsResponse>(ENDPOINTS.PRODUCT.EDUCATION_FACETS);
}

interface WorksheetTrialPayload {
  subject: string;
  gradeLevel: string;
  topics: string[];
  questionCount: number;
  includeAnswerKey: boolean;
}

interface WorksheetTrialResponse {
  success: boolean;
  data: {
    title: string;
    sections: { instructions: string; questions: { prompt: string; type: string; choices?: string[]; answer?: string }[] }[];
    provider: string;
  };
}

/** POST /api/public/worksheet-builder/try-free — public, unauthenticated, rate-limited (3/hr/IP). */
export function apiGenerateWorksheetTrial(payload: WorksheetTrialPayload) {
  return client.post<never, WorksheetTrialResponse>(
    ENDPOINTS.AI_STUDIO_PUBLIC.WORKSHEET_TRY_FREE, payload,
  );
}

export function apiGetProductById(id: string) {
  return cachedRequest(`product:${id}`, 3000, () => client.get<never, ProductByIdResponse>(
    ENDPOINTS.MARKETPLACE.PRODUCT_BY_ID(id),
  ));
}

/** GET /api/products/preview/:id — watermarked/trimmed preview of a digital product, never the original file. */
export function apiGetProductPreview(id: string) {
  return client.get<never, { success: boolean; data: ProductPreviewData }>(
    ENDPOINTS.MARKETPLACE.PRODUCT_PREVIEW(id),
  );
}

/** "Teachers who bought this also bought" — or similar resources for the same grade when there isn't enough order history. */
export function apiGetAlsoBought(idOrSlug: string, limit = 8) {
  return client.get<never, { success: boolean; data: { basis: 'bought_together' | 'same_level' | 'similar'; products: MarketplaceProduct[] } }>(`/api/products/also-bought/${idOrSlug}?limit=${limit}`);
}

/** Other books of this product's series (same store, max 8). `products` is empty when the product has no series. */
export function apiGetSeries(idOrSlug: string) {
  return client.get<never, { success: boolean; data: { series: string | null; products: MarketplaceProduct[] } }>(`/api/products/series/${idOrSlug}`);
}

export type BookVersion = MarketplaceProduct & {
  bookType: 'original' | 'translation' | 'commentary' | 'summary';
  translator?: string | null; commentator?: string | null; bookAuthor?: string | null; bookLanguage?: string | null; isCurrent?: boolean;
};
/** Other versions (original / translation / sharh / summary) of the same book, from any store (max 8). Empty when not linked. */
export function apiGetBookVersions(idOrSlug: string) {
  return client.get<never, { success: boolean; data: { versions: BookVersion[] } }>(`/api/products/versions/${idOrSlug}`);
}

/** "Students also viewed" — other products opened by buyers who opened this one. Empty list when there isn't enough data. */
export function apiGetAlsoViewed(idOrSlug: string, limit = 12) {
  return client.get<never, { success: boolean; data: { products: MarketplaceProduct[] } }>(`/api/products/also-viewed/${idOrSlug}?limit=${limit}`);
}

/** GET /api/products/bestsellers: real best sellers (units on paid orders). `purchaseCount` is the real number. */
export function apiGetBestsellers(limit = 10) {
  return client.get<never, { success: boolean; data: { products: MarketplaceProduct[] } }>(`/api/products/bestsellers?limit=${limit}`);
}

export interface RecommendedResult { products: MarketplaceProduct[]; reason: string | null; reasonKind: 'viewed' | 'activity' | 'class' | null }
/**
 * "Recommended for you". Signed-in: GET (the API reads the buyer's own history). Guests: POST the products they
 * viewed on this device (slugs). Empty products = nothing relevant (the rail stays hidden).
 */
export function apiGetRecommended(opts: { signedIn: boolean; viewedSlugs?: string[]; classValue?: string; limit?: number }) {
  const limit = opts.limit ?? 24;
  type Res = { success: boolean; data: RecommendedResult };
  if (opts.signedIn) {
    const q = opts.classValue ? `&class=${encodeURIComponent(opts.classValue)}` : '';
    return client.get<never, Res>(`/api/products/recommended?limit=${limit}${q}`);
  }
  return client.post<never, Res>(`/api/products/recommended?limit=${limit}`, { viewedIds: (opts.viewedSlugs ?? []).slice(0, 20), class: opts.classValue });
}

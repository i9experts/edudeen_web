import client from '../client';
import { ENDPOINTS } from '../endpoints';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface ReviewComment {
  text:      string;
  createdAt: string;
}

export interface SellerReply {
  text:      string;
  createdAt: string;
  updatedAt: string;
}

/** One short review video (absent / null on reviews without one). */
export interface ReviewVideo { url: string; posterUrl: string | null }

export interface Review {
  _id:                string;
  userId:              string;
  productId:           string;
  storeId:             string | null;
  productVariantId:    string | null;
  orderId:             string | null;
  rating:              number | null;
  comments:            ReviewComment[];
  media:               string[];
  video?:              ReviewVideo | null;
  isAnonymous:        boolean;
  isVerifiedPurchase:  boolean;
  sellerReply:         SellerReply | null;
  isFlagged:           boolean;
  createdAt:           string;
  updatedAt:           string;
}

export interface AddReviewPayload {
  productId:         string;
  productVariantId?: string;
  orderId?:          string;
  rating?:           number;
  comment?:          string;
  isAnonymous?:      boolean;
  media?:            string[];
  video?:            ReviewVideo | null;
  usedFor?:          ReviewUsedFor;
}

export type ReviewUsedFor = 'home' | 'classroom' | 'school';

export interface EditReviewPayload {
  rating?:  number;
  comment?: string;
  media?:   string[];
  /** null removes the video. */
  video?:   ReviewVideo | null;
  usedFor?: ReviewUsedFor;
}

export interface Pagination {
  page:       number;
  limit:      number;
  total:      number;
  totalPages: number;
}

export interface MyReviewEntry {
  reviewId:           string;
  product:            { productId: string; name: string; image: string | null; slug?: string | null } | null;
  rating:             number | null;
  comments:           ReviewComment[];
  media:              string[];
  video?:             ReviewVideo | null;
  isVerifiedPurchase: boolean;
  sellerReply:        SellerReply | null;
  createdAt:          string;
}

export interface ProductReviewEntry {
  reviewId:           string;
  customerName:       string;
  isOwn:              boolean;
  rating:             number | null;
  comments:           ReviewComment[];
  media:              string[];
  video?:             ReviewVideo | null;
  isVerifiedPurchase: boolean;
  usedFor?:           ReviewUsedFor | null;
  sellerReply:        SellerReply | null;
  helpfulCount:       number;
  helpfulByMe:        boolean;
  createdAt:          string;
}

export interface ProductReviewStats {
  averageRating:   number;
  totalReviews:    number;
  ratingBreakdown: Record<'1' | '2' | '3' | '4' | '5', number>;
  /** Whole percents per star that add up to exactly 100 (absent on an older API: the page falls back to its own rounding). */
  ratingPercentages?: Record<'1' | '2' | '3' | '4' | '5', number>;
  /** Keyword themes from the written reviews; only present with 5+ reviews. */
  customersSay?: { themes: { key: string; label: string; count: number }[]; basedOn: number } | null;
}

export interface StoreReviewEntry {
  reviewId:           string;
  customer:           { name: string; email: string | null };
  productId:          string;
  productVariantId:   string | null;
  rating:             number | null;
  comments:           ReviewComment[];
  media:              string[];
  video?:             ReviewVideo | null;
  isVerifiedPurchase: boolean;
  sellerReply:        SellerReply | null;
  isFlagged:          boolean;
  flaggedByAdmin?:    boolean;
  createdAt:          string;
  productTitle?:      string | null;
  orderId?:           string | null;
  sellerReport?:      { status: 'pending' | 'accepted' | 'rejected'; reasonCode: string; reportedAt: string; adminNote: string | null } | null;
  canEditReply?:      boolean;
}

export interface StoreReviewCounts {
  all: number; needsReply: number; replied: number; reported: number;
  byRating: Record<'1' | '2' | '3' | '4' | '5', number>;
}

export interface StoreReviewStats {
  averageRating:    number;
  totalReviews:     number;
  ratingBreakdown:  Record<'1' | '2' | '3' | '4' | '5', string>;
  reviewsThisMonth: number;
  reviewsLastMonth?: number;
  reportedReviews?: number;
  completedOrders?: number;
  flaggedReviews:   number;
  fiveStarRate:     string;
  responseRate:     string;
  avgResponseTime:  string;
}

export interface StoreReviewsQuery {
  page?:      number;
  /** Rows per page (the server allows up to 100). */
  limit?:     number;
  rating?:    number | 'all';
  productId?: string;
  /** Seller-reply / flag filter, applied server-side. */
  status?:    'replied' | 'unreplied' | 'flagged' | 'reported';
  sort?:      'newest' | 'oldest' | 'lowest' | 'highest';
  q?:         string;
}

interface ApiResponse<T> { success: boolean; message?: string; data: T }
interface MessageResponse { success: boolean; message: string }

// ── Buyer: write ──────────────────────────────────────────────────────────────

/** POST /api/rating/add-review */
export function apiAddReview(payload: AddReviewPayload) {
  return client.post<never, ApiResponse<Review>>(ENDPOINTS.RATING.ADD_REVIEW, payload);
}

/** PATCH /api/rating/:reviewId */
export function apiEditReview(reviewId: string, payload: EditReviewPayload) {
  return client.patch<never, ApiResponse<Review>>(ENDPOINTS.RATING.EDIT_REVIEW(reviewId), payload);
}

/** DELETE /api/rating/:reviewId */
export function apiDeleteReview(reviewId: string) {
  return client.delete<never, MessageResponse>(ENDPOINTS.RATING.DELETE_REVIEW(reviewId));
}

/** GET /api/rating/my-reviews?page= */
/** GET /api/rating/my-reviewed-ids — products this buyer has already reviewed. */
export function apiGetMyReviewedIds() {
  return client.get<never, ApiResponse<{ productIds: string[] }>>('/api/rating/my-reviewed-ids');
}

export function apiGetMyReviews(page = 1, limit = 10) {
  return client.get<never, ApiResponse<{ pagination: Pagination; reviews: MyReviewEntry[] }>>(
    `${ENDPOINTS.RATING.MY_REVIEWS}?page=${page}&limit=${limit}`,
  );
}

// ── Public / buyer-facing: read ────────────────────────────────────────────────

/** GET /api/rating/product/:productId?page=&limit=&rating=&sort=&hasMedia=&verifiedOnly= */
export function apiGetProductReviews(productId: string, query: {
  page?: number; limit?: number; rating?: number;
  sort?: 'newest' | 'oldest' | 'highest_rating' | 'lowest_rating' | 'most_helpful';
  hasMedia?: boolean; verifiedOnly?: boolean;
} = {}) {
  const params = new URLSearchParams();
  if (query.page) params.set('page', String(query.page));
  if (query.limit) params.set('limit', String(query.limit));
  if (query.rating) params.set('rating', String(query.rating));
  if (query.sort) params.set('sort', query.sort);
  if (query.hasMedia) params.set('hasMedia', 'true');
  if (query.verifiedOnly) params.set('verifiedOnly', 'true');
  const qs = params.toString();
  return client.get<never, ApiResponse<{ stats: ProductReviewStats; pagination: Pagination; reviews: ProductReviewEntry[] }>>(
    `${ENDPOINTS.RATING.PRODUCT_REVIEWS(productId)}${qs ? `?${qs}` : ''}`,
  );
}

/** POST /api/rating/:reviewId/helpful — toggle */
export function apiToggleReviewHelpful(reviewId: string) {
  return client.post<never, ApiResponse<{ helpfulCount: number; helpfulByMe: boolean }>>(
    ENDPOINTS.RATING.TOGGLE_HELPFUL(reviewId),
  );
}

// ── Seller / admin: manage ─────────────────────────────────────────────────────

/** GET /api/rating/store-reviews/:storeId?page=&rating=&productId= */
export function apiGetStoreReviews(storeId: string, query: StoreReviewsQuery = {}) {
  const params = new URLSearchParams();
  if (query.page) params.set('page', String(query.page));
  if (query.limit) params.set('limit', String(query.limit));
  if (query.rating && query.rating !== 'all') params.set('rating', String(query.rating));
  if (query.productId) params.set('productId', query.productId);
  if (query.status) params.set('status', query.status);
  if (query.sort) params.set('sort', query.sort);
  if (query.q) params.set('q', query.q);
  const qs = params.toString();
  return client.get<never, ApiResponse<{ stats: StoreReviewStats; counts?: StoreReviewCounts; productFilter?: { productId: string; title: string; count: number }[]; pagination: Pagination; reviews: StoreReviewEntry[] }>>(
    `${ENDPOINTS.RATING.STORE_REVIEWS(storeId)}${qs ? `?${qs}` : ''}`,
  );
}

/** POST /api/rating/reply/:reviewId */
export function apiReplyToReview(reviewId: string, text: string) {
  return client.post<never, MessageResponse>(ENDPOINTS.RATING.REPLY(reviewId), { text });
}

/** PUT /api/rating/edit-reply/:reviewId */
export function apiEditReply(reviewId: string, text: string) {
  return client.put<never, MessageResponse>(ENDPOINTS.RATING.EDIT_REPLY(reviewId), { text });
}

/** POST /api/rating/flag/:reviewId */
export function apiFlagReview(reviewId: string) {
  return client.post<never, MessageResponse>(ENDPOINTS.RATING.FLAG(reviewId));
}

/** PATCH /api/rating/unflag/:reviewId */
export function apiUnflagReview(reviewId: string) {
  return client.patch<never, MessageResponse>(ENDPOINTS.RATING.UNFLAG(reviewId));
}

/** DELETE /api/rating/admin/:reviewId */
export function apiModerateDeleteReview(reviewId: string) {
  return client.delete<never, MessageResponse>(ENDPOINTS.RATING.MODERATE_DELETE(reviewId));
}


// ── Seller tools: templates, review requests, report, insights ────────────────
export interface ReplyTemplate { id: string; title: string; text: string }
export function apiGetReplyTemplates(storeId: string) {
  return client.get<never, ApiResponse<{ templates: ReplyTemplate[] }>>(`/api/rating/reply-templates/${storeId}`);
}
export function apiSaveReplyTemplates(storeId: string, templates: ReplyTemplate[]) {
  return client.put<never, ApiResponse<{ templates: ReplyTemplate[] }>>(`/api/rating/reply-templates/${storeId}`, { templates });
}

export interface RequestableOrder {
  orderId: string; orderNumber: string; buyerName: string; productName: string; itemCount: number;
  date: string; requestedAt: string | null; eligible: boolean;
  blockedReason: 'not_completed' | 'expired' | 'already_requested' | 'reviewed' | null; blockedText: string | null;
}
export function apiGetRequestableOrders(storeId: string) {
  return client.get<never, ApiResponse<{ items: RequestableOrder[]; windowDays: number }>>(`/api/rating/review-requests/${storeId}`);
}
export function apiRequestReview(orderId: string) {
  return client.post<never, MessageResponse>(`/api/rating/review-request/${orderId}`);
}

export const REPORT_REASONS: { code: string; label: string }[] = [
  { code: 'abusive', label: 'Abusive language' },
  { code: 'off_topic', label: 'Not about the product' },
  { code: 'personal_info', label: 'Contains personal information' },
  { code: 'spam', label: 'Spam' },
  { code: 'wrong_product', label: 'Wrong product' },
  { code: 'other', label: 'Other' },
];
export function apiReportReview(reviewId: string, reasonCode: string, text: string) {
  return client.post<never, MessageResponse>(`/api/rating/${reviewId}/report`, { reasonCode, text });
}

export interface StoreInsights {
  range: number; enough: boolean;
  products: { productId: string; title: string; avgRating: number | null; count: number; lowStarCount: number }[];
  trend: { weekStart: string; avgRating: number | null; count: number }[];
  current: { avgRating: number | null; count: number };
  previous: { avgRating: number | null; count: number };
  trusted: {
    qualifies: boolean; badgePublic: boolean;
    items: { key: string; label: string; value: number | null; target: number; met: boolean }[];
  };
}
export function apiGetStoreInsights(storeId: string, range: 30 | 90) {
  return client.get<never, ApiResponse<StoreInsights>>(`/api/rating/store-insights/${storeId}?range=${range}`);
}
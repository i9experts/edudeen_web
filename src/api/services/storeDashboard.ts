import client from '../client';
import { cachedRequest } from './requestCache';
import type { SellerOverviewData, RevenuePoint, SellerTodaySummaryData } from './analytics/analytics';
import type { InventoryProduct } from './product';

export interface OnboardingChecklistStep {
  key: 'logo' | 'banner' | 'payout' | 'first_product' | 'store_page' | 'shipping' | 'kyc';
  label: string;
  /** Short second line while not done (e.g. KYC "Under review"). */
  detail?: string;
  done: boolean;
  notNeeded?: boolean;
  progress?: { done: number; total: number };
  /** Path relative to /store/:storeId/ */
  path: string;
}

export interface OnboardingChecklist {
  steps: OnboardingChecklistStep[];
  completed: number;
  total: number;
  percent: number;
  allDone: boolean;
}

export interface ProfileCheckItem { key: 'logo' | 'banner' | 'bio' | 'products'; label: string; done: boolean; detail: string }
/** Same four rules the home page 'Featured sellers' rail uses. */
export interface ProfileCompleteness { percent: number; complete: boolean; items: ProfileCheckItem[] }

/** Counts behind the dashboard "Action required" card and the sidebar badges (each equals its target page's list). */
export interface ActionItems {
  ordersToShip: number;
  ordersOverdue: number;
  returnsPending: number;
  unreadMessages: number;
  unansweredQuestions: number;
  pendingReview: number;
  rejected: number;
  /** 1 when there is no payout method / bank details yet, else 0. */
  payoutMissing: number;
}

export interface StoreDashboardSummary {
  /** null = the API could not compute it this time. Missing on an older API. */
  actionItems?: ActionItems | null;
  overview: SellerOverviewData;
  revenueSeries: RevenuePoint[];
  today: SellerTodaySummaryData;
  totalProducts: number;
  activeProducts: number;
  shelf: Array<Pick<InventoryProduct, 'productId' | 'name' | 'type' | 'productType' | 'status' | 'image' | 'price'>>;
  checklist: OnboardingChecklist;
  profile?: ProfileCompleteness;
  /** Edudeen Premium member orders in the last `windowDays` days. */
  premium?: {
    premiumOrders: number;
    byCurrency: { currency: string; orders: number; premiumDiscountGiven: number; platformFundedDiscount?: number; revenue: number }[];
    windowDays: number;
  };
}

/** Short-lived shared copy (in-flight requests are deduped) for the sidebar's order-count check. */
export function apiStoreDashboardSummaryCached(storeId: string) {
  return cachedRequest(`dash-summary:${storeId}`, 60_000, () => apiStoreDashboardSummary(storeId));
}

/** Light call for the sidebar badges (only the Action-required counts; every store page needs it, not the whole summary). */
export function apiStoreActionItems(storeId: string) {
  return client.get<never, { success: boolean; data: { actionItems: ActionItems | null } }>(
    `/api/store/${encodeURIComponent(storeId)}/action-items`,
  );
}

/** One call for the whole seller dashboard (replaces five). */
export function apiStoreDashboardSummary(storeId: string) {
  return client.get<never, { success: boolean; data: StoreDashboardSummary }>(
    `/api/store/${encodeURIComponent(storeId)}/dashboard-summary`,
  );
}

export type StoreHealthStatus = 'good' | 'attention' | 'insufficient' | 'unavailable';
export interface StoreHealthMetric {
  id: 'dispatch' | 'cancellation' | 'returns' | 'responseRate' | 'replyTime' | 'rating' | 'sentBack';
  label: string;
  value: number | null;
  unit: 'percent' | 'minutes' | 'stars' | 'count';
  sample: number;
  target: string;
  status: StoreHealthStatus;
  hint: string;
  countedFrom?: string;
  /** Additive (same number as `sample`) and the minimum before a number is shown (0 = none). */
  sampleSize?: number;
  minSample?: number;
}
export interface StoreHealthSentBackItem { id: string; title: string; note: string | null }
export interface StoreHealth {
  range: 30 | 90;
  metrics: StoreHealthMetric[];
  sentBackItems?: StoreHealthSentBackItem[];
  isNew: boolean;
  minSamples: number;
  generatedAt: string;
}

/** Read-only Store Health numbers (API caches them for 15 minutes). */
export function apiStoreHealth(storeId: string, range: 30 | 90) {
  return client.get<never, { success: boolean; data: StoreHealth }>(
    `/api/store/${encodeURIComponent(storeId)}/health`,
    { params: { range } },
  );
}

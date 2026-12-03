import client from '../client';

/** Growth Intelligence (admin): cockpit, funnels, cohorts, economics, demand, marketing, alerts and settings. */

interface ApiResponse<T> { success: boolean; message?: string; data: T }
const B = '/api/admin/growth';

export type Rag = 'green' | 'amber' | 'red' | 'none';
export type MetricUnit = 'usd' | 'count' | 'percent';

export interface Kpi {
  metric: string; label: string; unit: MetricUnit; lowerIsBetter: boolean; cumulative: boolean;
  value: number | null; previous: number | null; change: number | null; target: number | null; rag: Rag;
  projected: number | null; trend: { month: string; value: number | null }[]; note: string | null;
}

export interface PeriodSummary {
  gmvGross: number; refunds: number; gmv: number; orders: number; buyers: number; newBuyers: number; returningBuyers: number; aov: number;
  cardGmv: number; offlineGmv: number;
  commission: number; plans: number; addons: number; premium: number; promotions: number; ar: number; platformRevenue: number;
  platformDiscounts: number; paymentCosts: number; paymentCostsEstimated: boolean; contribution: number; takeRate: number;
  sessions: number; purchaseSessions: number; conversionRate: number | null;
  newLiveStores: number; sellingStores: number; spend: number; costPerBuyer: number | null; unconverted: string[];
}

export interface Cockpit {
  month: string; isCurrent: boolean; elapsed: number; asOf: string; trackingSince: string | null;
  kpis: Kpi[]; summary: PeriodSummary; previousSummary: PeriodSummary;
  movers: { storeId: string; storeName: string; now: number; before: number; change: number }[]; unconverted: string[];
}

export interface FunnelRow { step: string; count: number; fromPrevious: number; fromStart: number; dropOff: number }
export interface Funnel {
  from: string; to: string; trackingSince: string | null; by: string; steps: FunnelRow[];
  breakdown: { key: string; label: string; steps: FunnelRow[] }[];
  byDay: { day: string; sessions: number; orders: number; rate: number }[];
}
export interface SellerFunnel {
  fromMonth: string;
  steps: { step: string; label: string; count: number; fromPrevious: number; fromStart: number }[];
  byMonth: { month: string; steps: { step: string; label: string; count: number; fromPrevious: number; fromStart: number }[] }[];
}
export interface Cohorts {
  kind: 'buyers' | 'sellers'; months: number;
  matrix: { cohort: string; size: number; cells: (number | null)[] }[];
  average: { m1: number | null; m3: number | null; m6: number | null };
  ltv: { cohort: string; size: number; m1: number | null; m3: number | null; m6: number | null; m12: number | null }[];
}
export interface ChurnRow {
  storeId: string; storeName: string; slug: string | null; reason: 'quiet' | 'down'; lastSaleAt: string;
  last30USD: number; monthlyBeforeUSD: number; ordersLast30: number; ordersBefore: number;
}
export interface Economics { currency: 'USD'; rows: (PeriodSummary & { month: string; partial: boolean })[]; assumptions: { cardPaymentCostPercent: number; offlinePaymentCostPercent: number } }
export interface Demand {
  from: string; to: string; trackingSince: string | null;
  topSearches: { term: string; searches: number; zeroResults: number; zeroShare: number }[];
  zeroResultSearches: { term: string; searches: number; zeroResults: number }[];
  cities: { city: string; searches: number; topTerms: { term: string; n: number }[] }[];
  categories: { categoryId: string; name: string; views: number; carts: number; products: number; stores: number; viewsPerProduct: number; cartRate: number }[];
}
export interface Marketing {
  month: string; trackingSince: string | null;
  channels: { channel: string; label: string; sessions: number; signups: number; orders: number; conversion: number; revenueUSD: number; newBuyers: number; spendUSD: number; costPerBuyer: number | null; roas: number | null }[];
  unattributedNewBuyers: number;
  totals: { spendUSD: number; newBuyers: number; costPerBuyer: number | null; revenueUSD: number };
  campaigns: { campaign: string; channel: string; label: string; sessions: number; orders: number; revenueUSD: number }[];
  spend: { _id: string; channel: string; label: string; campaign: string; amount: number; currency: string; amountUSD: number; note: string }[];
}
export interface GrowthAlert {
  _id: string; kind: string; key: string; severity: 'warning' | 'critical'; title: string; detail: string;
  observed: number | null; expected: number | null; status: 'open' | 'resolved'; firstAt: string; lastAt: string; resolvedAt: string | null; resolvedBy: string | null;
}
export interface GrowthSettings {
  reportRecipients: string[]; alertRecipients: string[]; weeklyReport: boolean; alertsEnabled: boolean; alertEmails: boolean;
  offlinePaymentCostPercent: number; cardPaymentCostPercent: number; thresholds: Record<string, number>; mutedUntil: Record<string, string>;
}

export const SPEND_CHANNELS: { id: string; label: string }[] = [
  { id: 'google_ads', label: 'Google Ads' }, { id: 'facebook', label: 'Facebook' }, { id: 'instagram', label: 'Instagram' },
  { id: 'whatsapp', label: 'WhatsApp' }, { id: 'youtube', label: 'YouTube' }, { id: 'tiktok', label: 'TikTok' },
  { id: 'email', label: 'Email' }, { id: 'sms', label: 'SMS' }, { id: 'other_social', label: 'Other social' }, { id: 'campaign', label: 'Other campaigns' },
];

export const apiGrowthCockpit = (month?: string) => client.get<never, ApiResponse<Cockpit>>(`${B}/cockpit`, { params: { month }, timeout: 60_000 });
export const apiGrowthFunnel = (p: { from?: string; to?: string; by?: string; device?: string; channel?: string; city?: string }) => client.get<never, ApiResponse<Funnel>>(`${B}/funnel`, { params: p, timeout: 60_000 });
export const apiGrowthSellerFunnel = (months = 12) => client.get<never, ApiResponse<SellerFunnel>>(`${B}/seller-funnel`, { params: { months }, timeout: 60_000 });
export const apiGrowthCohorts = (kind: 'buyers' | 'sellers', months = 12) => client.get<never, ApiResponse<Cohorts>>(`${B}/cohorts`, { params: { kind, months }, timeout: 60_000 });
export const apiGrowthChurn = () => client.get<never, ApiResponse<ChurnRow[]>>(`${B}/churn-risk`, { timeout: 60_000 });
export const apiGrowthEconomics = (months = 12) => client.get<never, ApiResponse<Economics>>(`${B}/economics`, { params: { months }, timeout: 90_000 });
export const apiGrowthDemand = (p: { from?: string; to?: string }) => client.get<never, ApiResponse<Demand>>(`${B}/demand`, { params: p, timeout: 60_000 });
export const apiGrowthMarketing = (month?: string) => client.get<never, ApiResponse<Marketing>>(`${B}/marketing`, { params: { month }, timeout: 60_000 });
export const apiGrowthTargets = (month: string) => client.get<never, ApiResponse<{ month: string; targets: Record<string, number> }>>(`${B}/targets`, { params: { month } });
export const apiGrowthSetTargets = (month: string, targets: Record<string, number | string | null>) => client.put<never, ApiResponse<{ month: string; targets: Record<string, number> }>>(`${B}/targets`, { month, targets });
export const apiGrowthAddSpend = (body: { month: string; channel: string; amount: number; currency: string; campaign?: string; note?: string }) => client.post<never, ApiResponse<unknown>>(`${B}/spend`, body);
export const apiGrowthDeleteSpend = (id: string) => client.delete<never, ApiResponse<unknown>>(`${B}/spend/${id}`);
export const apiGrowthSettings = () => client.get<never, ApiResponse<{ settings: GrowthSettings; team: { _id: string; name: string; email: string; owner: boolean }[]; alertKinds: Record<string, string> }>>(`${B}/settings`);
export const apiGrowthUpdateSettings = (body: Partial<GrowthSettings>) => client.put<never, ApiResponse<{ settings: GrowthSettings; team: { _id: string; name: string; email: string; owner: boolean }[]; alertKinds: Record<string, string> }>>(`${B}/settings`, body);
export const apiGrowthAlerts = (status: 'open' | 'resolved' | 'all' = 'open') => client.get<never, ApiResponse<GrowthAlert[]>>(`${B}/alerts`, { params: { status } });
export const apiGrowthRunAlertCheck = () => client.post<never, ApiResponse<{ checked: number; raised: number }>>(`${B}/alerts/check`, {}, { timeout: 60_000 });
export const apiGrowthResolveAlert = (id: string) => client.post<never, ApiResponse<GrowthAlert[]>>(`${B}/alerts/${id}/resolve`);
export const apiGrowthReportPreview = () => client.get<never, ApiResponse<{ subject: string; html: string }>>(`${B}/report/preview`, { timeout: 90_000 });
export const apiGrowthSendReport = (testOnly: boolean) => client.post<never, ApiResponse<{ sent: number; week: string }>>(`${B}/report/send`, { testOnly }, { timeout: 90_000 });

// ── formatting ───────────────────────────────────────────────────────────
export const fmtUSD = (v: number | null | undefined, compact = false) => {
  if (v === null || v === undefined) return '—';
  if (compact && Math.abs(v) >= 10000) return `$${(v / 1000).toLocaleString('en-US', { maximumFractionDigits: 1 })}k`;
  return `$${v.toLocaleString('en-US', { maximumFractionDigits: Math.abs(v) < 100 ? 2 : 0 })}`;
};
export const fmtNum = (v: number | null | undefined) => (v === null || v === undefined ? '—' : Math.round(v).toLocaleString('en-US'));
export const fmtPct = (v: number | null | undefined, digits = 1) => (v === null || v === undefined ? '—' : `${(v * 100).toFixed(digits)}%`);
export const fmtMetric = (v: number | null | undefined, unit: MetricUnit, compact = false) =>
  unit === 'usd' ? fmtUSD(v, compact) : unit === 'percent' ? fmtPct(v, 2) : fmtNum(v);
export const monthLabel = (m: string) => {
  const [y, mo] = m.split('-').map(Number);
  return `${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][mo - 1]} ${String(y).slice(2)}`;
};
export const thisMonth = () => new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 7);

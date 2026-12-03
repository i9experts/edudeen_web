import client from '../client';

/** Trust & Safety: cash-on-delivery risk, the team's review queue, blocklist, store COD rules. */

interface Ok<T> { success: boolean; message?: string; data: T }

// ── buyer: confirm the delivery phone for a risky cash-on-delivery order ──────
export const apiSendCodOtp = (checkoutId: string, lang?: 'en' | 'ur') =>
  client.post<never, Ok<{ sentTo: string; cooldownSeconds: number }>>('/api/trust/cod-otp/send', { checkoutId, lang });
export const apiVerifyCodOtp = (checkoutId: string, otp: string) =>
  client.post<never, Ok<{ verified: boolean }>>('/api/trust/cod-otp/verify', { checkoutId, otp });

// ── seller: the store's own COD rules, and the risk shown on orders ───────────
export type RiskLevel = 'low' | 'medium' | 'high' | 'blocked';
export interface StoreCodRules { maxCodPKR: number | null; blockFrom: 'medium' | 'high' | null; alwaysOtp: boolean; codEnabled?: boolean }
export interface OrderTrust { level: RiskLevel; score: number; label: string; reasons: string[]; phoneVerified: boolean }
export const apiGetStoreCodRules = (storeId: string) => client.get<never, Ok<StoreCodRules>>(`/api/store/${storeId}/cod-rules`);
export const apiSaveStoreCodRules = (storeId: string, body: StoreCodRules) => client.put<never, Ok<StoreCodRules>>(`/api/store/${storeId}/cod-rules`, body);

// ── admin ─────────────────────────────────────────────────────────────────────
const A = '/api/admin/trust';
export interface RiskReason { code: string; points: number; text: string }
export interface TrustCase {
  _id: string; kind: 'order' | 'payout'; orderId: string | null; orderNumber: string | null; payoutId: string | null; userId: string | null;
  storeIds: string[]; storeName: string | null; buyerName: string | null; phone: string | null; city: string | null;
  amount: number; currency: string; amountPKR: number; level: RiskLevel; score: number; reasons: RiskReason[];
  status: 'open' | 'approved' | 'rejected'; notes: { by: string; byName: string; text: string; outcome: string | null; at: string }[];
  decidedByName: string | null; decidedAt: string | null; decisionNote: string; createdAt: string;
}
export interface TrustIncident { key: string; orderId: string; orderNumber: string | null; kind: 'refused' | 'failed' | 'returned'; source: string; note: string; amountPKR: number; city: string | null; at: string }
export interface BuyerSummary {
  _id: string; name: string; email: string; phone: string | null; phoneVerified: boolean; createdAt: string;
  status: 'none' | 'trusted' | 'blocked'; statusReason: string; statusAuto: boolean; statusBy: string | null; statusAt: string | null;
  codOrders: number; deliveredCod: number; refused: number; incidents: TrustIncident[];
}
export interface BuyerProfile extends BuyerSummary {
  orders: { _id: string; orderNumber: string; orderStatus: string; paymentType: string; totalAmount: number; currency: string; createdAt: string; trustRisk: { level: RiskLevel; score: number } | null; adminHold: { onHold: boolean } | null; shippingAddress?: { city?: string } }[];
}
export interface CaseDetail extends TrustCase {
  order: {
    _id: string; orderNumber: string; orderStatus: string; paymentType: string; totalAmount: number; currency: string; createdAt: string;
    shippingAddress: { recipientName: string; phoneNumber: string; addressLine1: string; addressLine2?: string; city: string } | null;
    adminHold: { onHold: boolean } | null; codConfirmations: { outcome: string; note: string | null; at: string }[];
    sellerOrders: { _id: string; storeId: string; status: string; items: { name: string; quantity: number }[] }[];
  } | null;
  buyer: BuyerSummary | null;
}
export interface TrustBlock { _id: string; kind: 'phone' | 'email' | 'address'; display: string; reason: string; addedByName: string | null; createdAt: string }
export interface TrustDashboard {
  days: number; codPackages: number; delivered: number; refused: number; failedAttempts: number; refusedValuePKR: number; refusalRate: number | null;
  levels: Partial<Record<RiskLevel, number>>; held: number; heldApproved: number; heldCancelled: number; cancelledValuePKR: number;
  blockedBuyers: number; blocklist: number; open: Partial<Record<'order' | 'payout', number>>;
  byCity: { city: string; refused: number }[]; byStore: { storeId: string; name: string; refused: number }[];
}
export interface TrustSettings {
  enabled: boolean;
  weights: Record<'refusal' | 'unverifiedPhone' | 'newAccount' | 'firstOrder' | 'largeOrder' | 'sharedPhone' | 'velocity' | 'weakAddress', number>;
  thresholds: { medium: number; high: number };
  actions: { medium: { otp: boolean; hold: boolean }; high: { otp: boolean; hold: boolean } };
  autoBlockRefusals: number; newAccountDays: number; largeFirstOrderPKR: number; sharedPhoneAccounts: number; velocityOrders: number; holdReminderHours: number;
  payout: { bankChangeDays: number; refundRate: number; cancelRate: number; minOrders: number };
  approvals: { payoutAll: boolean; refundMinPKR: number; ownersToo: boolean };
}

export const apiTrustDashboard = (days = 30) => client.get<never, Ok<TrustDashboard>>(`${A}/dashboard`, { params: { days } });
export const apiTrustCases = (params: { status?: string; kind?: string; page?: number; limit?: number; search?: string }) =>
  client.get<never, Ok<{ rows: TrustCase[]; total: number; page: number; limit: number; open: Partial<Record<'order' | 'payout', number>> }>>(`${A}/cases`, { params });
export const apiTrustCase = (id: string) => client.get<never, Ok<CaseDetail>>(`${A}/cases/${id}`);
export const apiTrustCaseNote = (id: string, body: { text?: string; outcome?: string }) => client.post<never, Ok<CaseDetail>>(`${A}/cases/${id}/notes`, body);
export const apiTrustApprove = (id: string, body: { note?: string; trustBuyer?: boolean }) => client.post<never, Ok<CaseDetail>>(`${A}/cases/${id}/approve`, body);
export const apiTrustReject = (id: string, body: { note?: string; blockBuyer?: boolean; blockPhone?: boolean }) => client.post<never, Ok<CaseDetail>>(`${A}/cases/${id}/reject`, body);
export const apiTrustBuyers = (search: string) => client.get<never, Ok<(Pick<BuyerSummary, '_id' | 'name' | 'email' | 'phone' | 'phoneVerified' | 'createdAt' | 'status'>)[]>>(`${A}/buyers`, { params: { search } });
export const apiTrustBuyer = (userId: string) => client.get<never, Ok<BuyerProfile>>(`${A}/buyers/${userId}`);
export const apiTrustBuyerStatus = (userId: string, body: { status: 'none' | 'trusted' | 'blocked'; reason?: string }) => client.put<never, Ok<BuyerProfile>>(`${A}/buyers/${userId}/status`, body);
export const apiTrustBlocks = (params: { kind?: string; search?: string }) => client.get<never, Ok<TrustBlock[]>>(`${A}/blocklist`, { params });
export const apiTrustAddBlock = (body: { kind: string; value: string; reason: string }) => client.post<never, Ok<TrustBlock>>(`${A}/blocklist`, body);
export const apiTrustRemoveBlock = (id: string) => client.delete<never, Ok<{ removed: boolean }>>(`${A}/blocklist/${id}`);
export const apiTrustSettings = () => client.get<never, Ok<TrustSettings>>(`${A}/settings`);
export const apiTrustSaveSettings = (body: TrustSettings) => client.put<never, Ok<TrustSettings>>(`${A}/settings`, body);

export const RISK_LABEL: Record<RiskLevel, string> = { low: 'Low risk', medium: 'Medium risk', high: 'High risk', blocked: 'Blocked' };
export const CALL_OUTCOMES = [
  { id: 'confirmed', label: 'Confirmed the order' },
  { id: 'no_answer', label: 'No answer' },
  { id: 'refused', label: 'Refused / did not order' },
  { id: 'wrong_number', label: 'Wrong number' },
] as const;
export const pkr = (n: number | null | undefined) => (n === null || n === undefined ? '—' : `PKR ${Math.round(n).toLocaleString('en-US')}`);

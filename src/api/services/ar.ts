import client from '../client';
import type { BankDetailsLike } from '@/features/buyer/components/BankDetailsCard';

/** AR Studio: Edudeen makes augmented-reality pages for a seller's printed books (quote, pay, build, review, live). */

interface ApiResponse<T> { success: boolean; message?: string; data: T }

export type ArStatus = 'new' | 'quoted' | 'accepted' | 'in_production' | 'in_review' | 'approved' | 'live' | 'paused' | 'declined' | 'cancelled';
export type ArCurrency = 'PKR' | 'USD';
export type ArLanguage = 'en' | 'ur' | 'both';

export const AR_STATUS_LABEL: Record<ArStatus, string> = {
  new: 'Request received',
  quoted: 'Quote sent',
  accepted: 'Payment due',
  in_production: 'In production',
  in_review: 'Ready for review',
  approved: 'Approved, balance due',
  live: 'Live',
  paused: 'Paused',
  declined: 'Quote declined',
  cancelled: 'Cancelled',
};
export const AR_STATUS_COLOR: Record<ArStatus, 'blue' | 'orange' | 'green' | 'gray' | 'red' | 'yellow'> = {
  new: 'blue', quoted: 'yellow', accepted: 'orange', in_production: 'blue', in_review: 'orange',
  approved: 'orange', live: 'green', paused: 'gray', declined: 'red', cancelled: 'gray',
};
export const INSTALMENT_LABEL: Record<string, string> = { full: 'Full payment', advance: 'Advance', balance: 'Balance' };

export interface ArBrief {
  pageCount: number; description: string; subjects: string; classLevel: string; language: ArLanguage;
  deadline: string | null; contactPhone: string; attachments: { url: string; name: string; kind: string }[];
}
export interface ArQuoteLine { label: string; qty: number; unitPrice: number }
export interface ArQuote {
  currency: ArCurrency; lines: ArQuoteLine[]; total: number; advancePercent: number; note: string;
  validUntil: string; sentAt: string; version: number; acceptedAt?: string | null; declinedAt?: string | null; declineReason?: string;
}
export interface ArPayment {
  key: 'full' | 'advance' | 'balance'; amount: number; currency: ArCurrency; status: 'due' | 'submitted' | 'paid' | 'rejected';
  method: string | null; submittedAt: string | null; paidAt: string | null; rejectReason: string; reference: string; hasProof?: boolean;
}
export interface ArMessage { id: string; from: 'seller' | 'admin' | 'system'; authorName: string; body: string; at: string }
export interface ArHistory { status: string; at: string; by: string; note: string }

export interface ArSummary {
  _id: string; code: string; title: string; status: ArStatus; statusLabel: string; storeId: string; storeName?: string;
  source: 'seller' | 'admin'; currency: ArCurrency | null; total: number | null; paid: number; awaitingProof: boolean;
  pageCount: number; requestedPages: number | null; scanCount: number; createdAt: string; updatedAt: string;
  lastMessageFrom: string | null;
}

export interface SellerArProject {
  _id: string; code: string; title: string; status: ArStatus; statusLabel: string; source: 'seller' | 'admin';
  productId: string | null; brief: ArBrief; quote: ArQuote | null; payments: ArPayment[]; messages: ArMessage[];
  history: ArHistory[]; pageCount: number; liveAt: string | null; scanCount: number;
  viewerUrl: string | null; previewUrl: string | null; createdAt: string; updatedAt: string;
}

// ── AR content ────────────────────────────────────────────────────────────
export interface ArModelItem { id: string; type: 'model'; name: string; url: string; u: number; v: number; z: number; scale: number; rotX: number; rotY: number; rotZ: number; animate: boolean; spin: boolean }
export interface ArVideoItem { id: string; type: 'video'; name: string; url: string; u: number; v: number; w: number; aspect: number; loop: boolean }
export interface ArAudioItem { id: string; type: 'audio'; name: string; url: string; title: string; titleUr: string; autoplay: boolean }
export interface ArLabelItem { id: string; type: 'label'; name: string; text: string; textUr: string; u: number; v: number; tu: number | null; tv: number | null; size: number; color: string; bg: string }
export interface ArQuizItem { id: string; type: 'quiz'; name: string; title: string; questions: { q: string; options: string[]; answer: number }[] }
export type ArItem = ArModelItem | ArVideoItem | ArAudioItem | ArLabelItem | ArQuizItem;
export interface ArPage { id: string; name: string; imageUrl: string; width: number; height: number; items: ArItem[] }

export interface AdminArProject extends Omit<SellerArProject, 'pageCount' | 'viewerUrl' | 'previewUrl'> {
  storeId: string; sellerId: string; internalNote: string; assignedTo: string | null;
  pages: ArPage[]; contentVersion: number;
  targets: { url: string; signature: string; scores: Record<string, number>; compiledAt: string } | null;
  targetsStale: boolean; viewerUrl: string; previewUrl: string;
  store: { _id: string; name: string; slug: string; baseCurrency?: string } | null;
  seller: { name: string; email: string; phone?: string } | null;
  plan: { eligible: boolean; planName: string; reason: string };
}

export interface ArStats {
  days: number;
  totals: { opens: number; pages: number };
  byDay: { day: string; opens: number; pages: number }[];
  byPage: { pageId: string; name: string; count: number }[];
  byCity: { city: string; country: string; count: number }[];
  byDevice: { device: string; count: number }[];
}

// ── seller ────────────────────────────────────────────────────────────────
const S = (storeId: string) => `/api/store/${storeId}/ar`;

export function apiArOverview(storeId: string) {
  return client.get<never, ApiResponse<{ eligible: boolean; planName: string; reason: string; projects: ArSummary[] }>>(S(storeId));
}
export function apiArCreate(storeId: string, body: Partial<ArBrief> & { title: string; productId?: string | null }) {
  return client.post<never, ApiResponse<SellerArProject>>(S(storeId), body);
}
export function apiArGet(storeId: string, id: string) {
  return client.get<never, ApiResponse<SellerArProject>>(`${S(storeId)}/${id}`);
}
export function apiArStats(storeId: string, id: string, days = 30) {
  return client.get<never, ApiResponse<ArStats>>(`${S(storeId)}/${id}/stats`, { params: { days } });
}
export function apiArMessage(storeId: string, id: string, body: string) {
  return client.post<never, ApiResponse<SellerArProject>>(`${S(storeId)}/${id}/messages`, { body });
}
export function apiArAccept(storeId: string, id: string) {
  return client.post<never, ApiResponse<SellerArProject>>(`${S(storeId)}/${id}/accept-quote`);
}
export function apiArDecline(storeId: string, id: string, reason: string) {
  return client.post<never, ApiResponse<SellerArProject>>(`${S(storeId)}/${id}/decline-quote`, { reason });
}
export function apiArCancel(storeId: string, id: string) {
  return client.post<never, ApiResponse<SellerArProject>>(`${S(storeId)}/${id}/cancel`);
}
export function apiArApprove(storeId: string, id: string) {
  return client.post<never, ApiResponse<SellerArProject>>(`${S(storeId)}/${id}/approve`);
}
export function apiArRequestChanges(storeId: string, id: string, body: string) {
  return client.post<never, ApiResponse<SellerArProject>>(`${S(storeId)}/${id}/request-changes`, { body });
}
export function apiArPayCard(storeId: string, id: string, instalment: string) {
  return client.post<never, ApiResponse<{ url: string }>>(`${S(storeId)}/${id}/pay/card`, { instalment });
}
export function apiArConfirmCard(storeId: string, id: string, sessionId: string) {
  return client.post<never, ApiResponse<SellerArProject>>(`${S(storeId)}/${id}/pay/confirm`, { sessionId });
}
export function apiArBankDetails(storeId: string) {
  return client.get<never, ApiResponse<BankDetailsLike>>(`${S(storeId)}/bank-details`);
}
export function apiArPayBank(storeId: string, id: string, instalment: string, file: File, reference: string) {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('instalment', instalment);
  fd.append('reference', reference);
  return client.post<never, ApiResponse<SellerArProject>>(`${S(storeId)}/${id}/pay/bank`, fd, { timeout: 120_000 });
}

// ── admin ─────────────────────────────────────────────────────────────────
const A = '/api/admin/ar';

export function apiAdminArList(params: { status?: string; search?: string; page?: number; limit?: number; storeId?: string }) {
  return client.get<never, ApiResponse<{ rows: ArSummary[]; total: number; page: number; limit: number; counts: Record<string, number>; revenue: { currency: string; amount: number }[] }>>(A, { params });
}
export function apiAdminArOverview() {
  return client.get<never, ApiResponse<{ byStatus: Record<string, number>; revenue: { currency: string; amount: number }[]; scans30d: number }>>(`${A}/overview`);
}
export function apiAdminArCreate(body: Partial<ArBrief> & { storeId: string; title: string; productId?: string | null }) {
  return client.post<never, ApiResponse<AdminArProject>>(A, body);
}
export function apiAdminArGet(id: string) {
  return client.get<never, ApiResponse<AdminArProject>>(`${A}/${id}`);
}
export function apiAdminArStats(id: string, days = 30) {
  return client.get<never, ApiResponse<ArStats>>(`${A}/${id}/stats`, { params: { days } });
}
export function apiAdminArUpdate(id: string, body: { title?: string; internalNote?: string; status?: ArStatus; statusNote?: string; assignedTo?: string | null; productId?: string | null }) {
  return client.patch<never, ApiResponse<AdminArProject>>(`${A}/${id}`, body);
}
export type RateUnit = 'project' | 'page' | 'item';
export interface RateCardItem { id: string; label: string; unit: RateUnit; pricePKR: number | null; priceUSD: number | null; auto: boolean }
export interface RateCard { items: RateCardItem[]; advancePercent: number; validDays: number; note: string; saved?: boolean; updatedAt?: string | null }
export const RATE_UNIT_LABEL: Record<RateUnit, string> = { project: 'Per project', page: 'Per AR page', item: 'Per item' };

export function apiAdminArRateCard() {
  return client.get<never, ApiResponse<RateCard>>(`${A}/rate-card`);
}
export function apiAdminArSaveRateCard(body: RateCard) {
  return client.put<never, ApiResponse<RateCard>>(`${A}/rate-card`, body);
}

/** A rate-card item as a quote line: per-page items take the brief's page count; the price is in the quote's currency (blank if not set). */
export function rateItemLine(item: RateCardItem, currency: ArCurrency, pageCount: number) {
  const price = currency === 'PKR' ? item.pricePKR : item.priceUSD;
  return { itemId: item.id, label: item.label, qty: String(item.unit === 'page' ? Math.max(1, pageCount || 1) : 1), unitPrice: price === null ? '' : String(price), discount: false };
}

export function apiAdminArQuote(id: string, body: { currency: ArCurrency; lines: ArQuoteLine[]; advancePercent: number; note: string; validDays: number }) {
  return client.post<never, ApiResponse<AdminArProject>>(`${A}/${id}/quote`, body);
}
export function apiAdminArMessage(id: string, body: string) {
  return client.post<never, ApiResponse<AdminArProject>>(`${A}/${id}/messages`, { body });
}
export function apiAdminArProof(id: string, key: string) {
  return client.get<never, ApiResponse<{ url: string }>>(`${A}/${id}/payments/${key}/proof`);
}
export function apiAdminArApprovePayment(id: string, key: string, body: { method?: string; note?: string } = {}) {
  return client.post<never, ApiResponse<AdminArProject>>(`${A}/${id}/payments/${key}/approve`, body);
}
export function apiAdminArRejectPayment(id: string, key: string, reason: string) {
  return client.post<never, ApiResponse<AdminArProject>>(`${A}/${id}/payments/${key}/reject`, { reason });
}
export function apiAdminArSavePages(id: string, pages: ArPage[], contentVersion: number) {
  return client.put<never, ApiResponse<AdminArProject>>(`${A}/${id}/pages`, { pages, contentVersion });
}
export function apiAdminArSetTargets(id: string, body: { url: string; signature: string; scores: Record<string, number> }) {
  return client.post<never, ApiResponse<AdminArProject>>(`${A}/${id}/targets`, body);
}
export function apiAdminArSendReview(id: string) {
  return client.post<never, ApiResponse<AdminArProject>>(`${A}/${id}/send-review`);
}
export function apiAdminArNewPreviewToken(id: string) {
  return client.post<never, ApiResponse<AdminArProject>>(`${A}/${id}/preview-token`);
}
export type ArAssetKind = 'image' | 'model' | 'video' | 'audio' | 'targets';
export function apiAdminArUpload(id: string, kind: ArAssetKind, file: File | Blob, fileName?: string, onProgress?: (pct: number) => void) {
  const fd = new FormData();
  fd.append('kind', kind);
  fd.append('file', file, fileName ?? (file instanceof File ? file.name : 'file'));
  return client.post<never, ApiResponse<{ url: string; bytes: number; width: number | null; height: number | null; duration: number | null }>>(
    `${A}/${id}/assets`, fd,
    { timeout: 10 * 60_000, ...(onProgress ? { onUploadProgress: (e: { loaded: number; total?: number }) => { if (e.total) onProgress(Math.round((e.loaded / e.total) * 100)); } } : {}) },
  );
}

/** Same fingerprint as the server: the compiled targets must match the page images in this order. */
export function pagesSignature(pages: { id: string; imageUrl: string }[]): string {
  return pages.map(p => `${p.id}|${p.imageUrl}`).join('\n');
}

export function money(amount: number | null | undefined, currency: string | null | undefined) {
  if (amount === null || amount === undefined) return '—';
  const text = `${currency ?? ''} ${Math.abs(amount).toLocaleString(undefined, { maximumFractionDigits: currency === 'PKR' ? 0 : 2 })}`.trim();
  return amount < 0 ? `−${text}` : text;
}

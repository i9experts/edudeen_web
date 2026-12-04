import client from '../client';
import type { BankDetailsLike } from '@/features/buyer/components/BankDetailsCard';

/** Paying Edudeen by bank transfer: seller plans and AI credit packs (QR, receipt check, instant access on a match). */

interface Ok<T> { success: boolean; message?: string; data: T }

export type BankPaymentStatus = 'awaiting_proof' | 'pending_review' | 'active' | 'confirmed' | 'rejected' | 'reversed' | 'expired' | 'cancelled';

export interface BankPayment {
  _id: string;
  storeId: string;
  kind: 'plan' | 'addon';
  planId: string | null;
  planName: string | null;
  billingInterval: 'monthly' | 'yearly' | null;
  renewal: boolean;
  addonType: string | null;
  quantity: number;
  amountUSD: number;
  amountPKR: number;
  fxRateUsed: number;
  quoteExpiresAt: string;
  status: BankPaymentStatus;
  transactionReference: string | null;
  submittedAt: string | null;
  receiptCheck: { status: string; note?: string; amountRead?: number | null; payeeRead?: string | null; dateRead?: string | null; referenceRead?: string | null; flags?: string[]; duplicate?: boolean } | null;
  holdReason: string | null;
  autoApproved: boolean;
  activatedAt: string | null;
  rejectionReason: string | null;
  reviewedAt: string | null;
  hasProof: boolean;
  proofWindowOpen: boolean;
  createdAt: string;
  storeName?: string;
}

export interface BankRenewal {
  planId: string; planName: string | null; interval: 'monthly' | 'yearly'; periodEnd: string; graceEndsAt: string;
  ended: boolean; daysLeft: number; amountUSD: number; amountPKR: number | null;
}

export interface BankOverview {
  bank: BankDetailsLike | null;
  fxRate: number | null;
  available: boolean;
  open: BankPayment | null;
  payments: BankPayment[];
  renewal: BankRenewal | null;
}

export type BankTarget =
  | { kind: 'plan'; planId: string; interval: 'monthly' | 'yearly'; label: string }
  | { kind: 'addon'; addonType: 'extra_ai_credits'; quantity: number; label: string };

const S = (storeId: string) => `/api/store/${storeId}/bank-payments`;

export const apiBankOverview = (storeId: string) => client.get<never, Ok<BankOverview>>(S(storeId));
export const apiBankCreate = (storeId: string, target: BankTarget) => {
  const body = target.kind === 'plan' ? { kind: 'plan', planId: target.planId, interval: target.interval } : { kind: 'addon', addonType: target.addonType, quantity: target.quantity };
  return client.post<never, Ok<{ payment: BankPayment; bank: BankDetailsLike }>>(S(storeId), body);
};
export const apiBankCancel = (storeId: string, id: string) => client.post<never, Ok<BankPayment>>(`${S(storeId)}/${id}/cancel`);
export function apiBankSendProof(storeId: string, id: string, file: File, transactionReference: string) {
  const fd = new FormData();
  fd.append('file', file);
  if (transactionReference.trim()) fd.append('transactionReference', transactionReference.trim());
  // The receipt is read on upload (can take ~30 s).
  return client.post<never, Ok<{ payment: BankPayment; activated: boolean }>>(`${S(storeId)}/${id}/proof`, fd, { timeout: 90_000 });
}

// ── admin ─────────────────────────────────────────────────────────────────────
const A = '/api/admin/bank-payments';
export interface BankSummary { toCheck: number; toConfirm: number; premiumToCheck: number; premiumToConfirm: number }
export const apiAdminBankSummary = () => client.get<never, Ok<BankSummary>>(`${A}/summary`);
export const apiAdminBankList = (params: { status?: string; q?: string; page?: number }) =>
  client.get<never, Ok<{ payments: BankPayment[]; total: number; page: number; pages: number }>>(A, { params });
export const apiAdminBankProof = (id: string) => client.get<never, Ok<{ url: string | null }>>(`${A}/${id}/proof`);
export const apiAdminBankConfirm = (id: string) => client.post<never, Ok<BankPayment>>(`${A}/${id}/confirm`);
export const apiAdminBankReject = (id: string, reason: string) => client.post<never, Ok<BankPayment>>(`${A}/${id}/reject`, { reason });
export const apiAdminBankReverse = (id: string, reason: string) => client.post<never, Ok<BankPayment>>(`${A}/${id}/reverse`, { reason });

import client from '../client';
import type { CodAdvanceSummary } from './trust';
import type { AddressPayload } from './address';
import type { PickupHandoverView } from './orders';

export type AdminOrderStatus = 'pending' | 'processing' | 'partially_shipped' | 'completed' | 'cancelled';
export type AdminPaymentStatus = 'unpaid' | 'partially_paid' | 'pending_verification' | 'paid' | 'failed' | 'refunded';
export type AdminPaymentType = 'cash_on_delivery' | 'stripe' | 'manual_bank_transfer';

export type AdminOrderView = 'on_hold' | 'flagged' | 'delivery_issue' | 'refunded' | 'late_dispatch' | 'not_received' | 'pickup_uncollected' | 'completion_blocked';
export type AdminExceptionCounts = Record<'late_dispatch' | 'not_received' | 'pickup_uncollected' | 'completion_blocked', number>;
export type AdminFlagKind = 'suspicious' | 'fraud' | 'cod_risk' | 'other';
export type CodOutcome = 'confirmed' | 'no_answer' | 'refused' | 'wrong_number';
export type ManualRefundMethod = 'cash' | 'bank_transfer' | 'jazzcash' | 'easypaisa' | 'other';

export interface AdminOrdersQuery {
  /** Order number, order id, or buyer name / email / phone. */
  q?: string;
  status?: AdminOrderStatus;
  paymentStatus?: AdminPaymentStatus;
  paymentType?: AdminPaymentType;
  storeId?: string;
  /** Console views: held, flagged, with a delivery problem, or with any refund. */
  view?: AdminOrderView;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export interface AdminOrderRow {
  id: string;
  orderNumber: string;
  createdAt: string;
  /** phone is sent only for guest buyers (no account). */
  buyer: { id: string; name: string; email: string; phone?: string | null } | null;
  /** Placed with guest Cash on Delivery: call the buyer to confirm. */
  isGuestOrder?: boolean;
  stores: { id: string; name: string; status: string; possibleDuplicate: { orderId: string; orderNumber: string } | null; blockReason?: string }[];
  itemCount: number;
  totalAmount: number;
  currency: string;
  paymentType: AdminPaymentType;
  paymentStatus: AdminPaymentStatus;
  orderStatus: AdminOrderStatus;
  fulfillment: string[];
  onHold?: boolean;
  flags?: AdminFlagKind[];
  deliveryIssue?: boolean;
  refunded?: boolean;
}

export interface AdminOrderItem {
  _id: string;
  productId: string;
  variantId?: string | null;
  refundedQuantity?: number;
  giftCardDiscountUSD?: number;
  name: string;
  image: string | null;
  sku: string | null;
  options: { name: string; value: string }[];
  type: 'physical' | 'digital';
  licenseType: string | null;
  quantity: number;
  price: number;
  totalPrice: number;
  status?: string;
  refundedAmount?: number;
  downloadCount?: number;
  returnStatus?: string | null;
}

export interface AdminSellerOrder {
  /** Pickup-point handover state (pickup orders only). The collection code is never sent to the team. */
  pickup?: PickupHandoverView | null;
  id: string;
  storeId: string;
  storeName: string;
  storeSlug: string | null;
  fulfillmentType: 'physical' | 'digital' | 'mixed';
  status: string;
  subtotal: number;
  items: AdminOrderItem[];
  tracking?: { carrier?: string | null; trackingNumber?: string | null; trackingUrl?: string | null; expectedDeliveryDate?: string | null; note?: string | null } | null;
  shippedAt?: string | null;
  deliveredAt?: string | null;
  cancelledAt?: string | null;
  cancelReason?: string | null;
  /** Multi-seller Cash on Delivery: this seller package's own cash state. */
  packageIsPaid?: boolean;
  codAmount?: number;
  /** Paid online in advance by the buyer (Trust & Safety): not collected at the door. */
  advancePaid?: number;
  /** Who collects this COD package's cash ('platform' = Edudeen's courier). Old orders: fall back to fulfillmentMode. */
  codCollector?: 'seller' | 'platform' | null;
  fulfillmentMode?: 'seller' | 'platform' | null;
  /** Same buyer + same products in another live order on this store, within 24h — advisory only. */
  possibleDuplicate?: { orderId: string; orderNumber: string } | null;
  shipment?: { courier?: string | null; trackingNumber?: string | null } | null;
  settledViaConnect?: boolean;
  deliveryIssues?: { kind: 'failed_attempt' | 'rescheduled' | 'returned_to_sender'; reason: string | null; note: string | null; rescheduledFor: string | null; by: string; at: string }[];
  deliveryAttempts?: number;
}

export interface AdminOrderDetail {
  id: string;
  orderNumber: string;
  createdAt: string;
  currency: string;
  buyer: { id: string; name: string; email: string; phone: string | null; isGuest?: boolean } | null;
  /** Placed with guest Cash on Delivery: call the buyer to confirm. */
  isGuestOrder?: boolean;
  shippingAddress: {
    recipientName?: string; phoneNumber?: string; addressLine1?: string; addressLine2?: string | null;
    city?: string; state?: string; zipCode?: string; country?: string | null;
  } | null;
  deliveryType?: 'pickup' | null;
  pickupPoint?: { id?: string; name?: string; address?: string; city?: string; province?: string; phone?: string; hours?: string } | null;
  sellerOrders: AdminSellerOrder[];
  subtotal: number;
  shippingFee: number;
  taxAmount: number;
  totalAmount: number;
  couponCode?: string | null;
  couponDiscountTotal?: number;
  giftCardDiscountTotal?: number;
  campaignDiscountTotal?: number;
  autoDiscountTotal?: number;
  subscriberDiscountTotal?: number;
  paymentType: AdminPaymentType;
  paymentStatus: AdminPaymentStatus;
  isPaid: boolean;
  paidAt: string | null;
  orderStatus: AdminOrderStatus;
  /** Only set when at least one package needs a street address (physical/mixed fulfillment). */
  addressWarnings?: { code: string; text: string }[];
  userId?: string;
  adminHold?: { onHold: boolean; reason: string; sellerNote: string | null; heldBy: string; heldAt: string; releasedAt?: string | null } | null;
  adminFlags?: { kind: AdminFlagKind; note: string | null; by: string; at: string }[];
  codConfirmations?: { outcome: CodOutcome; note: string | null; by: string; at: string }[];
  /** Cash-on-delivery risk (same rules sellers see); null for prepaid orders. */
  codAdvance?: CodAdvanceSummary | null;
  codRisk?: { score: number; level: 'low' | 'medium' | 'high'; factors: { code: string; points: number; text: string }[] } | null;
}

interface ApiResponse<T> { success: boolean; message?: string; data: T }

export function apiAdminListOrders(query: AdminOrdersQuery = {}) {
  return client.get<never, ApiResponse<{ items: AdminOrderRow[]; total: number; page: number; limit: number; byPaymentStatus: Record<string, number> }>>(
    '/api/admin/orders', { params: query },
  );
}

/** GET /api/admin/orders/exception-counts — counts for the delivery-exception chips (cached ~45 s on the API). */
export function apiAdminOrderExceptionCounts() {
  return client.get<never, ApiResponse<AdminExceptionCounts>>('/api/admin/orders/exception-counts');
}

export function apiAdminGetOrder(id: string) {
  return client.get<never, ApiResponse<AdminOrderDetail>>(`/api/admin/orders/${id}`);
}

// ── Manual order creation (admin places an order on a buyer's behalf) ─────────

export interface ManualOrderVariant {
  id: string;
  price: number;
  currency: string;
  stock: number;
  unlimitedStock: boolean;
  options: { name: string; value: string }[];
  sku: string | null;
  isDefault: boolean;
}

export interface ManualOrderProduct {
  id: string;
  name: string;
  image: string | null;
  type: 'physical' | 'digital';
  storeId: string;
  storeName: string;
  variants: ManualOrderVariant[];
}

export interface CreateManualOrderPayload {
  buyerId: string;
  productId: string;
  variantId: string;
  quantity: number;
  /** A fresh address for this order — saved to the buyer's account (`AddressService.addAddress`), same as the buyer's own checkout form. */
  address?: AddressPayload;
  shippingZoneId?: string;
  reason: string;
}

/** `q` must be at least 2 characters — shorter queries return no results without hitting the database. */
export function apiAdminSearchManualOrderProducts(q: string) {
  return client.get<never, ApiResponse<{ items: ManualOrderProduct[] }>>('/api/admin/orders/manual/products', { params: { q } });
}

export function apiAdminCreateManualOrder(payload: CreateManualOrderPayload) {
  return client.post<never, ApiResponse<{ orderId: string; orderNumber: string }>>('/api/admin/orders/manual', payload);
}

// ── Order console actions ─────────────────────────────────────────────────────

export interface RefundLineInput { itemId: string; quantity?: number }

export interface RefundPreview {
  lines: { itemId: string; name: string; type: string; quantity: number; lineQuantity: number; amount: number; giftCardShare: number; completesLine: boolean }[];
  currency: string;
  buyerAmount: number;
  giftCardRestore: number;
  sellerDebit: number | null;
  settlementCurrency: string;
  paid: boolean;
  method: 'card' | 'manual' | 'none';
  settledViaConnect: boolean;
  packageStatus: string;
}

export interface TimelineEntry { at: string; kind: string; title: string; detail?: string | null; actor?: string | null; internal?: boolean; storeId?: string | null }

const base = (id: string) => `/api/admin/orders/${id}`;
/** Money actions send an idempotency key so a double-click can never refund twice. */
const once = () => ({ headers: { 'Idempotency-Key': `${Date.now()}-${Math.random().toString(36).slice(2)}` } });

export const apiAdminOrderTimeline = (id: string) => client.get<never, ApiResponse<TimelineEntry[]>>(`${base(id)}/timeline`);
export const apiAdminRefundPreview = (id: string, body: { sellerOrderId: string; lines: RefundLineInput[] }) =>
  client.post<never, ApiResponse<RefundPreview>>(`${base(id)}/refund-preview`, body);
export const apiAdminRefundOrder = (id: string, body: { sellerOrderId: string; lines: RefundLineInput[]; reason: string; restock?: boolean; manualMethod?: ManualRefundMethod; manualReference?: string }) =>
  client.post<never, ApiResponse<{ buyerRefundAmount: number; buyerRefundCurrency: string; sellerDebitAmount: number; settlementCurrency: string; stripeRefundId: string | null }>>(`${base(id)}/refund`, body, once());
export const apiAdminGoodwill = (id: string, body: { discountType: 'percentage' | 'fixed'; value: number; expiresInDays?: number; reason: string }) =>
  client.post<never, ApiResponse<{ code: string; label: string; expiresAt: string }>>(`${base(id)}/goodwill`, body, once());
export const apiAdminHoldOrder = (id: string, body: { reason: string; sellerNote?: string }) => client.post<never, ApiResponse<unknown>>(`${base(id)}/hold`, body);
export const apiAdminReleaseOrder = (id: string, note?: string) => client.post<never, ApiResponse<unknown>>(`${base(id)}/release`, note ? { note } : {});
export const apiAdminBulkHold = (ids: string[], reason: string, sellerNote?: string) =>
  client.post<never, ApiResponse<{ done: number; failed: number; results: { id: string; ok: boolean; error?: string }[] }>>('/api/admin/orders/bulk/hold', { ids, reason, ...(sellerNote ? { sellerNote } : {}) });
export const apiAdminBulkRelease = (ids: string[]) =>
  client.post<never, ApiResponse<{ done: number; failed: number; results: { id: string; ok: boolean; error?: string }[] }>>('/api/admin/orders/bulk/release', { ids });
export const apiAdminFlagOrder = (id: string, kind: AdminFlagKind, note?: string) => client.post<never, ApiResponse<unknown>>(`${base(id)}/flags`, { kind, ...(note ? { note } : {}) });
export const apiAdminUnflagOrder = (id: string, kind: AdminFlagKind) => client.delete<never, ApiResponse<unknown>>(`${base(id)}/flags/${kind}`);
export const apiAdminCodConfirmation = (id: string, outcome: CodOutcome, note?: string) => client.post<never, ApiResponse<{ attempts: number }>>(`${base(id)}/cod-confirmations`, { outcome, ...(note ? { note } : {}) });
export const apiAdminEditAddress = (id: string, body: Record<string, string> & { reason: string }) => client.put<never, ApiResponse<unknown>>(`${base(id)}/shipping-address`, body);
export const apiAdminResendConfirmation = (id: string) => client.post<never, ApiResponse<unknown>>(`${base(id)}/resend-confirmation`, {});
export const apiAdminStartReturn = (id: string, body: { sellerOrderId: string; itemIds: string[]; reason: string; note?: string }) => client.post<never, ApiResponse<unknown>>(`${base(id)}/return-request`, body);
export const apiAdminFailedDelivery = (id: string, body: { sellerOrderId: string; reason: string; note?: string; notifyBuyer?: boolean }) => client.post<never, ApiResponse<{ attempts: number }>>(`${base(id)}/failed-delivery`, body);
export const apiAdminRescheduleDelivery = (id: string, body: { sellerOrderId: string; date: string; note?: string; notifyBuyer?: boolean }) => client.post<never, ApiResponse<unknown>>(`${base(id)}/reschedule-delivery`, body);
export const apiAdminReturnToSender = (id: string, body: { sellerOrderId: string; reason: string; restock?: boolean; manualMethod?: ManualRefundMethod; manualReference?: string }) =>
  client.post<never, ApiResponse<unknown>>(`${base(id)}/return-to-sender`, body, once());
export const apiAdminReopenOrder = (id: string, reason: string) => client.post<never, ApiResponse<unknown>>(`${base(id)}/reopen`, { reason });
export const apiAdminEditTracking = (id: string, body: { sellerOrderId: string; carrier: string; trackingNumber?: string; trackingUrl?: string; note?: string }) => client.patch<never, ApiResponse<unknown>>(`${base(id)}/tracking`, body);

import client from '../client';

type Res<T> = { success: boolean; data: T };

export type DispatchStatus = 'new' | 'acknowledged' | 'preparing' | 'ready' | 'picked_up' | 'cannot_fulfil' | 'closed';
export type CannotFulfilReason = 'out_of_stock' | 'closed' | 'price_issue' | 'other';
export type ReadyPreset = '15' | '30' | '45' | '60' | '120' | 'tomorrow' | 'custom';

export interface DispatchJob {
  id: string;
  orderId: string;
  sellerOrderId: string;
  orderNumber: string | null;
  storeId: string;
  fulfillmentMode: 'platform' | 'seller';
  paymentType: string | null;
  items: { name: string; quantity: number; image: string | null; productId: string | null }[];
  itemCount: number;
  amount: number;
  currency: string | null;
  buyerCity: string | null;
  pickupPoint?: { name: string; city: string | null; courier: string | null } | null;
  status: DispatchStatus;
  createdAt: string;
  acknowledgedAt: string | null;
  readyBy: string | null;
  readyByChanges: number;
  readyAt: string | null;
  pickedUpAt: string | null;
  cannotFulfilReason: CannotFulfilReason | null;
  cannotFulfilNote: string | null;
  remindedAt: string | null;
  escalatedAt: string | null;
  lateAlertAt: string | null;
  history: { action: string; at: string; actorRole: string; note: string | null }[];
  // Phase 2: who collects it and the rider's progress (pickupCode is shown to the seller and the team only).
  pickupMethod: 'rider' | 'courier' | null;
  riderId: string | null;
  riderName: string | null;
  riderPhone: string | null;
  riderVehicle: string | null;
  riderStatus: RiderStatus | null;
  riderAssignedAt: string | null;
  riderSteps: RiderStep[];
  pickupCode: string | null;
  pickupAddress: string | null;
  courier: { courier: string; trackingNumber: string | null; bookedAt: string } | null;
  codDue: number;
  codCollected: number | null;
  deliveredAt: string | null;
  failedReason: string | null;
  recipientName: string | null;
  pickupProofUrl: string | null;
  deliveryPhotoUrl: string | null;
  deliverySignatureUrl: string | null;
  // Phase 3: how the seller is paid for the goods (null = through the wallet and payouts, as before).
  sellerPayment?: SellerPaymentSnapshot | null;
}

export type SellerPayMethod = 'wallet' | 'credit' | 'cash' | 'bank_transfer' | 'online';
export type SettlementStatus = 'planned' | 'open' | 'paid' | 'overpaid' | 'void';
export interface SellerPaymentSnapshot { settlementId: string; method: SellerPayMethod; share: number; currency: string; status: SettlementStatus; paidAmount: number }

export type RiderStatus =
  | 'assigned' | 'accepted' | 'en_route_to_seller' | 'arrived_at_seller' | 'picked_up' | 'en_route_to_buyer' | 'delivered' | 'failed_delivery' | 'returned';
export interface RiderStep { status: string; at: string; lat: number | null; lng: number | null; note: string | null }

export interface BoardJob extends DispatchJob {
  storeName: string | null;
  managed: boolean;
  phone: string | null;
  sellerName: string | null;
}

export interface DispatchSettings { ackReminderMin: number; ackEscalateMin: number; readyLateMin: number }

export interface DispatchBoard {
  settings: DispatchSettings;
  total: number;
  page: number;
  limit: number;
  counts: Partial<Record<DispatchStatus | 'delivering', number>>;
  items: BoardJob[];
  canManage: boolean;
}

export const READY_CHOICES: { value: ReadyPreset; label: string }[] = [
  { value: '15', label: '15 min' },
  { value: '30', label: '30 min' },
  { value: '45', label: '45 min' },
  { value: '60', label: '1 hour' },
  { value: '120', label: '2 hours' },
  { value: 'tomorrow', label: 'Tomorrow 10 am' },
  { value: 'custom', label: 'Pick a time' },
];

export const CANNOT_FULFIL_CHOICES: { value: CannotFulfilReason; label: string }[] = [
  { value: 'out_of_stock', label: 'Out of stock' },
  { value: 'closed', label: 'Shop closed' },
  { value: 'price_issue', label: 'Price problem' },
  { value: 'other', label: 'Other reason' },
];

export const STATUS_LABEL: Record<DispatchStatus, string> = {
  new: 'New, not accepted',
  acknowledged: 'Accepted',
  preparing: 'Preparing',
  ready: 'Ready for pickup',
  picked_up: 'Picked up',
  cannot_fulfil: "Can't fulfil",
  closed: 'Closed',
};

export interface ReadyBody { preset: ReadyPreset; readyBy?: string | null; reason?: string }

// Seller (store-scoped; store team members need the orders right).
const S = '/api/orders/dispatch';
export const apiSellerDispatchJobs = (storeId: string) => client.get<never, Res<DispatchJob[]>>(`${S}/${storeId}`);
export const apiSellerAcknowledge = (storeId: string, jobId: string, body: Partial<ReadyBody>) => client.post<never, Res<DispatchJob>>(`${S}/${storeId}/${jobId}/acknowledge`, body);
export const apiSellerReadyTime = (storeId: string, jobId: string, body: ReadyBody) => client.post<never, Res<DispatchJob>>(`${S}/${storeId}/${jobId}/ready-time`, body);
export const apiSellerMarkReady = (storeId: string, jobId: string) => client.post<never, Res<DispatchJob>>(`${S}/${storeId}/${jobId}/ready`, {});
export const apiSellerCannotFulfil = (storeId: string, jobId: string, body: { reason: CannotFulfilReason; note?: string }) =>
  client.post<never, Res<DispatchJob>>(`${S}/${storeId}/${jobId}/cannot-fulfil`, body);

// Admin board.
const A = '/api/admin/dispatch';
export const apiDispatchBoard = (params: Record<string, string | number | undefined>) => client.get<never, Res<DispatchBoard>>(A, { params });
export const apiDispatchSettings = () => client.get<never, Res<DispatchSettings>>(`${A}/settings`);
export const apiSaveDispatchSettings = (body: Partial<DispatchSettings>) => client.put<never, Res<DispatchSettings>>(`${A}/settings`, body);
export const apiAdminAcknowledge = (jobId: string, body: Partial<ReadyBody>) => client.post<never, Res<DispatchJob>>(`${A}/${jobId}/acknowledge`, body);
export const apiAdminReadyTime = (jobId: string, body: ReadyBody) => client.post<never, Res<DispatchJob>>(`${A}/${jobId}/ready-time`, body);
export const apiAdminMarkReady = (jobId: string) => client.post<never, Res<DispatchJob>>(`${A}/${jobId}/ready`, {});
export const apiAdminCannotFulfil = (jobId: string, body: { reason: CannotFulfilReason; note?: string }) => client.post<never, Res<DispatchJob>>(`${A}/${jobId}/cannot-fulfil`, body);

export const apiRegisterDeviceToken = (fcmToken: string) => client.post<never, { success: boolean }>('/api/notifications/device-token', { fcmToken, platform: 'web' });

// ── Phase 2: riders and couriers ───────────────────────────────────────────────
export type Availability = 'available' | 'busy' | 'offline';
export type VehicleType = 'bike' | 'car' | 'van' | 'bicycle' | 'other';
export interface RiderSuggestion {
  adminId: string; name: string; city: string | null; availability: Availability; phone: string | null;
  vehicleType: VehicleType; vehicleNumber: string | null; openJobs: number; sameCity: boolean;
}
export interface AssignBody {
  method: 'rider' | 'courier';
  riderId?: string;
  courier?: 'tcs' | 'leopards' | 'postex';
  weightKg?: number;
  pickupAddress?: string;
  note?: string;
  /** Phase 3: how the seller is paid for the goods; omitted = keep the current choice or the store's default. */
  sellerPayment?: SellerPayMethod;
  creditOverrideReason?: string;
}
export interface ShareEstimate {
  itemsTotal: number; currency: string; shippingCredit: number; commission: number; commissionRate: number;
  commissionSource: string | null; processingFee: number; share: number;
}
export interface CreditStatus { ok: boolean; limit: number | null; outstanding: number; available: number | null; overBy: number }
export interface SellerTerms { storeId: string; defaultMethod: SellerPayMethod; creditLimit: number | null; termsDays: number; updatedAt?: string | null }
export interface Settlement {
  id: string; jobId: string; orderId: string; orderNumber: string | null; storeId: string; method: SellerPayMethod; methodLabel: string;
  status: SettlementStatus; currency: string; itemsTotal: number; commission: number; processingFee: number; commissionRate: number;
  share: number; finalShare: number | null; owed: number; paidAmount: number; outstanding: number; pickedUpAt: string | null;
  dueAt: string | null; overdue: boolean; creditOverride: { by: string; reason: string; at: string; overBy: number } | null;
  offsetApplied: boolean; createdAt: string | null;
}
export interface SellerPaymentPreview {
  connectSettled: boolean; estimate: ShareEstimate | null; terms: SellerTerms; credit: CreditStatus | null;
  existing: Settlement | null; defaultMethod: SellerPayMethod;
}
export const apiDispatchSellerPayment = (jobId: string) => client.get<never, Res<SellerPaymentPreview>>(`${A}/${jobId}/seller-payment`);
export const apiDispatchRiderSuggestions = (jobId: string) => client.get<never, Res<RiderSuggestion[]>>(`${A}/${jobId}/riders`);
export const apiDispatchAssign = (jobId: string, body: AssignBody) => client.post<never, Res<DispatchJob>>(`${A}/${jobId}/assign`, body);
export const apiDispatchUnassign = (jobId: string, reason: string) => client.post<never, Res<{ ok: boolean }>>(`${A}/${jobId}/unassign`, { reason });

export interface RiderProfile {
  adminId: string; name: string; phone: string | null; cnicMasked: string | null; cnicLast4: string | null;
  vehicleType: VehicleType; vehicleNumber: string | null; city: string | null; zone: string | null;
  availability: Availability; active: boolean; createdAt: string | null;
  email?: string | null; accountStatus?: string | null; openJobs?: number; delivered24h?: number;
  balance?: number; pendingHandover?: number;
}
export type WalletType = 'cod_collected' | 'seller_payment' | 'handover' | 'adjustment';
export interface WalletEntry {
  id: string; riderId: string; riderName?: string | null; type: WalletType; amount: number; direction: 'in' | 'out' | null; currency: string;
  status: 'pending' | 'posted' | 'rejected'; jobId: string | null; orderId: string | null; orderNumber: string | null; storeId: string | null;
  note: string | null; account: string | null; reference: string | null; preparedBy: string | null; approvedBy: string | null;
  approvedAt: string | null; rejectReason: string | null; journalId: string | null; postingError: string | null; createdAt: string;
}
export interface WalletDay { day: string; collected: number; paidToSellers: number; handedOver: number; adjustments: number; net: number }
export interface Wallet { balance: number; pendingHandover: number; entries: WalletEntry[]; daily: WalletDay[] }
export interface RiderDetail { rider: RiderProfile; jobs: DispatchJob[]; wallet: Wallet }
export interface RiderInput {
  name?: string; phone?: string; email?: string; cnic?: string; vehicleType?: VehicleType; vehicleNumber?: string;
  city?: string; zone?: string; active?: boolean; availability?: Availability; adminId?: string;
}
const R = '/api/admin/riders';
export const apiRiders = () => client.get<never, Res<RiderProfile[]>>(R);
export const apiCreateRider = (body: RiderInput) =>
  client.post<never, Res<{ rider: RiderProfile; invite: { inviteToken: string; expiresAt: string; emailSent: boolean } | null }>>(R, body);
export const apiUpdateRider = (adminId: string, body: RiderInput) => client.put<never, Res<RiderProfile>>(`${R}/${adminId}`, body);
export const apiRiderDetail = (adminId: string) => client.get<never, Res<RiderDetail>>(`${R}/${adminId}`);
export const apiRiderWalletEntries = (params: { riderId?: string; status?: string; type?: string }) => client.get<never, Res<WalletEntry[]>>(`${R}/wallet/entries`, { params });
export const apiRiderHandover = (body: { riderId: string; amount: number; account?: string; reference?: string; note?: string }) =>
  client.post<never, Res<WalletEntry>>(`${R}/wallet/handover`, body);
export const apiRiderAdjustment = (body: { riderId: string; amount: number; direction: 'in' | 'out'; account?: string; note: string }) =>
  client.post<never, Res<WalletEntry>>(`${R}/wallet/adjustment`, body);
export const apiApproveRiderEntry = (id: string) => client.post<never, Res<WalletEntry>>(`${R}/wallet/${id}/approve`, {});
export const apiRejectRiderEntry = (id: string, reason: string) => client.post<never, Res<WalletEntry>>(`${R}/wallet/${id}/reject`, { reason });

// Rider app (the signed-in rider's own work).
export interface RiderJob {
  id: string; orderId: string; orderNumber: string | null; dispatchStatus: DispatchStatus; riderStatus: RiderStatus;
  readyBy: string | null; readyAt: string | null; items: DispatchJob['items']; itemCount: number; codDue: number; codCollected: number | null;
  currency: string | null;
  seller: { storeName: string | null; contactName: string | null; phone: string | null; address: string | null };
  buyer: { name: string | null; phone: string | null; address: string | null; city: string | null; state: string | null };
  steps: RiderStep[]; assignedAt: string | null; deliveredAt: string | null; failedReason: string | null;
  /** Phase 3: pay the seller this much in cash at pickup (null = nothing to pay). */
  sellerCash?: { amount: number; currency: string; paid: boolean } | null;
}
export type RiderActionName = 'accept' | 'decline' | 'start' | 'arrive' | 'pickup' | 'depart' | 'deliver' | 'fail' | 'return';
export interface StepBody {
  lat?: number; lng?: number; note?: string; reason?: string; code?: string; photoUrl?: string;
  recipientName?: string; signatureUrl?: string; codCollected?: number;
  /** Phase 3: cash by rider — the rider confirms they paid the seller (and how much, if not the full share). */
  sellerCashPaid?: boolean; sellerCashAmount?: number;
}
const M = '/api/admin/rider';
export const apiRiderMe = () => client.get<never, Res<RiderProfile & { balance: number; pendingHandover: number; openJobs: number }>>(`${M}/me`);
export const apiRiderSetAvailability = (availability: Availability) => client.put<never, Res<RiderProfile>>(`${M}/availability`, { availability });
export const apiRiderJobs = (scope: 'open' | 'done' = 'open') => client.get<never, Res<RiderJob[]>>(`${M}/jobs`, { params: { scope } });
export const apiRiderJob = (jobId: string) => client.get<never, Res<RiderJob>>(`${M}/jobs/${jobId}`);
export const apiRiderStep = (jobId: string, action: RiderActionName, body: StepBody = {}) =>
  client.post<never, Res<RiderJob | { declined: true }>>(`${M}/jobs/${jobId}/${action}`, body);
export const apiRiderWallet = () => client.get<never, Res<Wallet>>(`${M}/wallet`);

// ── Phase 3: seller credit (paying sellers for picked-up goods outside the wallet) ───────────────────────────────
export type PickupPayMethod = 'cash_rider' | 'cash' | 'bank_transfer' | 'online' | 'wallet_deduction';
export interface PickupPayment {
  id: string; storeId: string; storeName?: string | null; kind: 'at_pickup' | 'credit_payment' | 'recovery'; method: PickupPayMethod;
  amount: number; currency: string; status: 'pending' | 'posted' | 'rejected'; settlementId: string | null;
  allocations: { settlementId: string; amount: number }[]; account: string | null; reference: string | null; note: string | null;
  riderId: string | null; journalId: string | null; postingError: string | null; preparedBy: string | null; approvedBy: string | null;
  approvedAt: string | null; rejectReason: string | null; createdAt: string | null;
}
export type AgingBuckets = Record<'0-7' | '8-15' | '16-30' | '30+', number>;
export interface SellerCreditRow {
  storeId: string; storeName: string | null; managementType: string | null; currency: string; defaultMethod: SellerPayMethod;
  creditLimit: number | null; termsDays: number; outstanding: number; planned: number; available: number | null; overdue: number;
  overpaid: number; buckets: AgingBuckets; oldestDue: string | null; openCount: number; pendingPayments: number;
}
export interface StatementLine { at: string; currency: string; text: string; owed: number; paid: number; balance: number }
export interface SellerStatement {
  store: { id: string; name: string | null; baseCurrency: string | null; managementType: string | null };
  terms: SellerTerms;
  aging: { total: number; overdue: number; overpaid: number; buckets: AgingBuckets; oldestDue: string | null; openCount: number };
  settlements: Settlement[]; payments: PickupPayment[]; lines: StatementLine[];
}
export interface PaySellerBody { method: 'cash' | 'bank_transfer' | 'online'; amount: number; currency?: string; settlementId?: string; reference?: string; account?: string; note?: string }
export interface RecoveryBody { settlementId: string; method: 'wallet_deduction' | 'cash' | 'bank_transfer' | 'online'; amount?: number; reference?: string; account?: string; note?: string }
const C = '/api/admin/seller-credit';
export const apiSellerCredit = (q?: string) => client.get<never, Res<SellerCreditRow[]>>(C, { params: q ? { q } : {} });
export const apiSellerStatement = (storeId: string) => client.get<never, Res<SellerStatement>>(`${C}/${storeId}`);
export const apiSellerTerms = (storeId: string) => client.get<never, Res<SellerStatement>>(`${C}/${storeId}`).then(r => r.data.terms);
export const apiSaveSellerTerms = (storeId: string, body: { defaultMethod: SellerPayMethod; creditLimit: number | null; termsDays: number }) =>
  client.put<never, Res<SellerTerms>>(`${C}/${storeId}/terms`, body);
export const apiPaySeller = (storeId: string, body: PaySellerBody) => client.post<never, Res<PickupPayment>>(`${C}/${storeId}/payments`, body);
export const apiRecoverFromSeller = (storeId: string, body: RecoveryBody) => client.post<never, Res<PickupPayment>>(`${C}/${storeId}/recoveries`, body);
export const apiSellerPayPending = () => client.get<never, Res<PickupPayment[]>>(`${C}/payments`);
export const apiApproveSellerPay = (id: string) => client.post<never, Res<PickupPayment>>(`${C}/payments/${id}/approve`, {});
export const apiRejectSellerPay = (id: string, reason: string) => client.post<never, Res<PickupPayment>>(`${C}/payments/${id}/reject`, { reason });
export const apiSellerPaySettings = () => client.get<never, Res<{ sellerPayAutoApproveUpTo: number }>>(`${C}/settings`);
export const apiSaveSellerPaySettings = (sellerPayAutoApproveUpTo: number) => client.put<never, Res<{ sellerPayAutoApproveUpTo: number }>>(`${C}/settings`, { sellerPayAutoApproveUpTo });

/** Seller panel (Earnings): orders Edudeen paid for at pickup instead of through the wallet, and what is still owed. */
export interface SellerSettlementsView {
  terms: { defaultMethod: SellerPayMethod; termsDays: number; creditLimit: number | null };
  totals: { currency: string; owed: number; overdue: number; overpaid: number }[];
  settlements: Pick<Settlement, 'id' | 'orderNumber' | 'method' | 'methodLabel' | 'status' | 'currency' | 'itemsTotal' | 'commission' | 'owed' | 'paidAmount' | 'outstanding' | 'pickedUpAt' | 'dueAt' | 'overdue'>[];
}
export const apiSellerSettlements = (storeId: string) => client.get<never, Res<SellerSettlementsView>>(`${S}/${storeId}/settlements`);

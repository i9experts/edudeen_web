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
}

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
}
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
}
export type RiderActionName = 'accept' | 'decline' | 'start' | 'arrive' | 'pickup' | 'depart' | 'deliver' | 'fail' | 'return';
export interface StepBody {
  lat?: number; lng?: number; note?: string; reason?: string; code?: string; photoUrl?: string;
  recipientName?: string; signatureUrl?: string; codCollected?: number;
}
const M = '/api/admin/rider';
export const apiRiderMe = () => client.get<never, Res<RiderProfile & { balance: number; pendingHandover: number; openJobs: number }>>(`${M}/me`);
export const apiRiderSetAvailability = (availability: Availability) => client.put<never, Res<RiderProfile>>(`${M}/availability`, { availability });
export const apiRiderJobs = (scope: 'open' | 'done' = 'open') => client.get<never, Res<RiderJob[]>>(`${M}/jobs`, { params: { scope } });
export const apiRiderJob = (jobId: string) => client.get<never, Res<RiderJob>>(`${M}/jobs/${jobId}`);
export const apiRiderStep = (jobId: string, action: RiderActionName, body: StepBody = {}) =>
  client.post<never, Res<RiderJob | { declined: true }>>(`${M}/jobs/${jobId}/${action}`, body);
export const apiRiderWallet = () => client.get<never, Res<Wallet>>(`${M}/wallet`);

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
}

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
  counts: Partial<Record<DispatchStatus, number>>;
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

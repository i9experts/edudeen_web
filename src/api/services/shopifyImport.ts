import client from '../client';

// Moving a store from Shopify: connect (Dev Dashboard app or legacy token), import by API or CSV exports, the 30-day
// changeover sync, and the imported store contacts / read-only order history. Routes: /api/store/:storeId/shopify/*.
interface ApiResponse<T> { success: boolean; message?: string; data: T }

const base = (storeId: string) => `/api/store/${encodeURIComponent(storeId)}/shopify`;

export type ShopifyEntity = 'products' | 'customers' | 'orders';
export const SHOPIFY_ENTITIES: ShopifyEntity[] = ['products', 'customers', 'orders'];
export const SHOPIFY_CSV_MAX_BYTES = 25 * 1024 * 1024;

export interface ShopifyConnection {
  shopDomain: string;
  shopName: string;
  shopCurrency: string;
  authType: 'client_credentials' | 'access_token';
  status: 'connected' | 'error' | 'disconnected';
  lastError: string;
  scopes: string[];
  syncUntil: string | null;
  lastSyncAt: string | null;
  connectedAt: string | null;
}

export interface ShopifyImportCounts { seen: number; created: number; updated: number; unchanged: number; skipped: number; failed: number }
export interface ShopifyImportIssue {
  entity: ShopifyEntity;
  level: 'info' | 'warning' | 'error';
  ref: string;
  title: string;
  message: string;
  localId?: string;
}
export type ShopifyJobStatus = 'queued' | 'running' | 'done' | 'failed' | 'cancelled';
export interface ShopifyImportJob {
  _id: string;
  source: 'api' | 'csv';
  kind: 'full' | 'sync';
  entities: ShopifyEntity[];
  status: ShopifyJobStatus;
  stage: string;
  totals: Partial<Record<ShopifyEntity, number>>;
  counts: Partial<Record<ShopifyEntity, ShopifyImportCounts>>;
  error: string;
  createdAt: string;
  startedAt: string | null;
  finishedAt: string | null;
  /** Only on GET jobs/:jobId. */
  issues?: ShopifyImportIssue[];
}
export const isJobActive = (j: Pick<ShopifyImportJob, 'status'> | null | undefined) => !!j && (j.status === 'queued' || j.status === 'running');

export interface ShopifyStatus {
  connection: ShopifyConnection | null;
  jobs: ShopifyImportJob[];
  imported: { products: number; contacts: number; orders: number };
}

export interface ShopifyConnectResult {
  shop: { name: string; domain: string; currency: string };
  counts: { products: number; customers: number; orders: number };
  missingScopes: string[];
  warnings: string[];
}

export interface ShopifyAddress {
  name: string; company: string; address1: string; address2: string; city: string; province: string; country: string; zip: string; phone: string;
}
export interface ShopifyContact {
  _id: string;
  name: string;
  email: string;
  phone: string;
  tags: string[];
  note: string;
  acceptsEmailMarketing: boolean;
  acceptsSmsMarketing: boolean;
  ordersCount: number;
  totalSpent: number;
  currency: string;
  lastOrderAt: string | null;
  city: string;
  country: string;
  addresses: ShopifyAddress[];
  source: string;
  onEdudeen: boolean;
}
export type ShopifyContactSort = 'spent' | 'orders' | 'name' | 'recent';

export interface ShopifyOrderLine {
  title: string; variantTitle: string; sku: string; quantity: number; unitPrice: number; total: number; productId: string | null;
}
export interface ShopifyOrder {
  _id: string;
  orderNumber: string;
  contactId: string | null;
  customerName: string;
  email: string;
  phone: string;
  placedAt: string | null;
  cancelledAt: string | null;
  financialStatus: string;
  fulfillmentStatus: string;
  currency: string;
  subtotal: number;
  shipping: number;
  tax: number;
  discounts: number;
  total: number;
  refunded: number;
  tags: string[];
  note: string;
  shippingAddress: ShopifyAddress | null;
  lineItems: ShopifyOrderLine[];
}
export interface ShopifyOrdersSummary {
  byCurrency: { currency: string; orders: number; revenue: number; refunded: number; first: string | null; last: string | null }[];
  monthly: { month: string; currency: string; orders: number; revenue: number }[];
  topProducts: { title: string; units: number; revenue: number; productId: string | null }[];
  buyers: number;
  repeatBuyers: number;
  contacts: number;
}

export function apiShopifyStatus(storeId: string) {
  return client.get<never, ApiResponse<ShopifyStatus>>(base(storeId));
}

export function apiShopifyConnect(storeId: string, body: { shop: string; clientId?: string; clientSecret?: string; accessToken?: string }) {
  return client.post<never, ApiResponse<ShopifyConnectResult>>(`${base(storeId)}/connect`, body);
}

export function apiShopifyDisconnect(storeId: string) {
  return client.post<never, ApiResponse<unknown>>(`${base(storeId)}/disconnect`, {});
}

export function apiShopifyStopSync(storeId: string) {
  return client.post<never, ApiResponse<unknown>>(`${base(storeId)}/stop-sync`, {});
}

export function apiShopifyImport(storeId: string, body: { entities: ShopifyEntity[]; kind?: 'full' | 'sync'; includeArchived?: boolean }) {
  return client.post<never, ApiResponse<ShopifyImportJob>>(`${base(storeId)}/import`, body);
}

/** Shopify's own export files (products / customers / orders, up to 3) + the currency the Shopify prices are in. */
export function apiShopifyImportCsv(storeId: string, files: File[], currency: string) {
  const f = new FormData();
  for (const file of files.slice(0, 3)) f.append('files', file);
  f.append('currency', currency);
  // Multipart like every other upload (the shared client defaults to JSON, which would turn the files into JSON).
  return client.post<never, ApiResponse<ShopifyImportJob>>(`${base(storeId)}/import-csv`, f, { headers: { 'Content-Type': 'multipart/form-data' } });
}

export function apiShopifyJob(storeId: string, jobId: string) {
  return client.get<never, ApiResponse<ShopifyImportJob>>(`${base(storeId)}/jobs/${encodeURIComponent(jobId)}`);
}

export function apiShopifyCancelJob(storeId: string, jobId: string) {
  return client.post<never, ApiResponse<unknown>>(`${base(storeId)}/jobs/${encodeURIComponent(jobId)}/cancel`, {});
}

export function apiShopifyContacts(storeId: string, params: { page?: number; limit?: number; q?: string; sort?: ShopifyContactSort; marketing?: boolean } = {}) {
  return client.get<never, ApiResponse<{ total: number; page: number; limit: number; contacts: ShopifyContact[] }>>(`${base(storeId)}/contacts`, {
    params: { page: params.page, limit: params.limit, q: params.q || undefined, sort: params.sort, marketing: params.marketing ? '1' : undefined },
  });
}

export function apiShopifyOrders(storeId: string, params: { page?: number; limit?: number; q?: string; contactId?: string } = {}) {
  return client.get<never, ApiResponse<{ total: number; page: number; limit: number; orders: ShopifyOrder[] }>>(`${base(storeId)}/orders`, {
    params: { page: params.page, limit: params.limit, q: params.q || undefined, contactId: params.contactId || undefined },
  });
}

export function apiShopifyOrdersSummary(storeId: string) {
  return client.get<never, ApiResponse<ShopifyOrdersSummary>>(`${base(storeId)}/orders/summary`);
}


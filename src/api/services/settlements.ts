import client from '../client';

type Res<T> = { success: boolean; data: T };
const BASE = '/api/admin/accounting';
const clean = (p: Record<string, string | number | undefined | null> = {}) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== null && v !== ''));

// ── Stripe settlements ──────────────────────────────────────────────────────────
export type BtxStatus = 'posted' | 'skipped' | 'error' | 'pending';
export interface StripeBtx {
  _id: string; btxId: string; type: string; reportingCategory: string | null; amount: number; fee: number; net: number; currency: string;
  created: string; description: string | null; classification: string | null; status: BtxStatus; reason: string | null; journalId: string | null;
}
export interface StripeStatus {
  configured: boolean; booksStart: string; watermark: string | null; lastRunAt: string | null;
  lastRun: { posted: number; skipped: number; errors: number; ms: number } | null;
  payoutBank: string;
  counts: Partial<Record<BtxStatus, number>>;
  byClassification: { classification: string; count: number; amount: number }[];
  payouts: { btxId: string; type: string; amount: number; currency: string; created: string; status: BtxStatus; journalId: string | null }[];
  feeDays: { id: string; date: string; totalPkr: number; currency: string; amountOriginal: number | null }[];
}
export interface StripeReconciliation {
  configured: boolean; stripeError: string | null; suspensePkr: number;
  rows: { currency: string; books: number; booksPkr: number; stripeAvailable: number | null; stripePending: number | null; stripe: number | null; difference: number | null }[];
  review: StripeBtx[];
}
export interface StripeSyncResult { fetched?: number; posted?: number; skipped?: number | 'locked' | 'not_configured'; errors?: number; feeDays?: number; complete?: boolean }

export const apiStripeStatus = () => client.get<never, Res<StripeStatus>>(`${BASE}/stripe/status`);
export const apiStripeSync = (from?: string) => client.post<never, Res<StripeSyncResult>>(`${BASE}/stripe/sync`, from ? { from } : {});
export const apiStripeTransactions = (p: { status?: string; type?: string; classification?: string; page?: number; limit?: number }) =>
  client.get<never, Res<{ items: StripeBtx[]; total: number; page: number; limit: number }>>(`${BASE}/stripe/transactions`, { params: clean(p) });
export const apiStripeReconciliation = () => client.get<never, Res<StripeReconciliation>>(`${BASE}/stripe/reconciliation`);
export const apiStripeSettings = (payoutBankAccount: string) => client.put<never, Res<StripeStatus>>(`${BASE}/stripe/settings`, { payoutBankAccount });
export interface GiftCardRepair {
  apply: boolean; toReverse: number; unissued: number; relabelOnly: number; reversed: number;
  byCurrency: { currency: string; amount: number }[]; errors: { btxId: string; error: string }[];
}
/** Gift card receipts the sync put in Suspense before gift cards had a rule. Dry run unless `apply`. */
export const apiStripeRepairGiftCards = (apply: boolean) => client.post<never, Res<GiftCardRepair>>(`${BASE}/stripe/repair-gift-cards`, { apply });

export const CLASSIFICATION_LABEL: Record<string, string> = {
  marketplace: 'Marketplace order', plan_invoice: 'Seller plan invoice', addon: 'Add-on', connect: 'Stripe Connect sale', promotion: 'Promoted placement',
  gift_card: 'Gift card (booked from the card)', gift_card_unissued: 'Gift card paid, no card (review)', unmatched: 'Not matched (review)',
};

// ── COD remittances ─────────────────────────────────────────────────────────────
export const COD_COURIERS = [
  { value: 'tcs', label: 'TCS' }, { value: 'leopards', label: 'Leopards' }, { value: 'postex', label: 'PostEx' }, { value: 'other', label: 'Other' },
] as const;
export type CodCourier = (typeof COD_COURIERS)[number]['value'];
export type CodLineStatus = 'matched' | 'short' | 'over' | 'unknown' | 'duplicate';
export const COD_LINE_LABEL: Record<CodLineStatus, string> = { matched: 'Matched', short: 'Short', over: 'Over', unknown: 'Not ours', duplicate: 'Duplicate' };
export type RemittanceStatus = 'draft' | 'submitted' | 'approved' | 'void';
export interface CodLine {
  trackingNumber: string; orderId: string | null; orderNumber: string | null; sellerOrderId: string | null; storeId: string | null;
  customerId: string | null; customerName: string | null; codExpected: number | null; codCollected: number; charges: number;
  status: CodLineStatus; note: string | null; duplicateOf: string | null;
}
export interface ColumnMapping { tracking: string; cod: string; charges?: string | null }
export interface CodRemittance {
  _id: string; courier: CodCourier; statementRef: string | null; remittanceDate: string; bankAccount: string;
  grossCollected: number; courierCharges: number; otherDeductions: number; otherDeductionsAccount: string; netReceived: number; notes: string | null;
  fileName: string | null; mapping: ColumnMapping | null; status: RemittanceStatus; preparedBy: string | null; submittedBy: string | null; approvedBy: string | null;
  approvedAt: string | null; rejectReason: string | null; journalIds: string[]; lines: CodLine[];
  totals?: { gross: number; charges: number; expectedNet: number; difference: number };
  lineCounts?: Partial<Record<CodLineStatus, number>>;
}
export interface StatementPreview {
  fileName: string; headers: string[]; headerRow: number; mapping: ColumnMapping | null; sample: string[][];
  lines: { trackingNumber: string; codCollected: number; charges: number }[];
}
export interface RemittanceHeader {
  courier: CodCourier; statementRef?: string; remittanceDate: string; bankAccount: string; netReceived: number; otherDeductions: number;
  otherDeductionsAccount?: string; notes?: string;
}
export interface OutstandingCod {
  asOf: string; currency: string; count: number; amount: number; agedOver15: number;
  byBucket: { bucket: string; count: number; amount: number }[];
  byCourier: ({ courier: string; count: number; amount: number } & Record<string, number | string>)[];
  rows: { orderId: string; orderNumber: string | null; storeId: string | null; storeName: string | null; courier: string; trackingNumber: string | null; codExpected: number; deliveredAt: string; days: number; bucket: string }[];
}

const multipart = { headers: { 'Content-Type': 'multipart/form-data' } };

export function apiCodPreview(file: File, courier: string, mapping?: Partial<ColumnMapping> | null) {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('courier', courier);
  if (mapping) fd.append('mapping', JSON.stringify(mapping));
  return client.post<never, Res<StatementPreview>>(`${BASE}/cod-remittances/preview`, fd, multipart);
}
export function apiCodCreate(header: RemittanceHeader, file: File | null, mapping: ColumnMapping | null, lines: { trackingNumber: string; codCollected: number; charges: number }[] = []) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(header)) if (v !== undefined && v !== null && v !== '') fd.append(k, String(v));
  if (file) fd.append('file', file);
  if (mapping) fd.append('mapping', JSON.stringify(mapping));
  if (lines.length) fd.append('lines', JSON.stringify(lines));
  return client.post<never, Res<CodRemittance>>(`${BASE}/cod-remittances`, fd, multipart);
}
export const apiCodList = (p: { status?: string; courier?: string; page?: number }) =>
  client.get<never, Res<{ items: CodRemittance[]; total: number; page: number; limit: number }>>(`${BASE}/cod-remittances`, { params: clean(p) });
export const apiCodGet = (id: string) => client.get<never, Res<CodRemittance>>(`${BASE}/cod-remittances/${id}`);
export const apiCodUpdate = (id: string, body: Partial<RemittanceHeader> & { upsertLines?: { trackingNumber: string; codCollected: number; charges: number }[]; removeTrackings?: string[] }) =>
  client.patch<never, Res<CodRemittance>>(`${BASE}/cod-remittances/${id}`, body);
export const apiCodAction = (id: string, action: 'submit' | 'approve' | 'reject' | 'void', reason?: string) =>
  client.post<never, Res<CodRemittance>>(`${BASE}/cod-remittances/${id}/${action}`, reason ? { reason } : {});
export const apiCodOutstanding = (courier?: string) => client.get<never, Res<OutstandingCod>>(`${BASE}/cod-outstanding`, { params: clean({ courier }) });

export async function apiCodOutstandingExport(format: 'csv' | 'xlsx' | 'pdf', courier?: string) {
  const blob = await client.get<never, Blob>(`${BASE}/cod-outstanding/export`, { params: clean({ format, courier }), responseType: 'blob' } as never);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `outstanding-cod-${new Date().toISOString().slice(0, 10)}.${format}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export const courierLabel = (c: string) => COD_COURIERS.find(x => x.value === c)?.label ?? c.toUpperCase();

// ── Gift card settlements (past packages paid with a bought gift card, not yet credited to the seller) ──────────
export interface GiftCardSettlementStore { storeId: string; storeName: string | null; currency: string; packages: number; gross: number; fee: number; net: number }
export interface GiftCardSettlementPackage { orderId: string; orderNumber: string | null; storeId: string; storeName: string | null; currency: string; gross: number; fee: number; net: number; completedAt: string }
export interface GiftCardSettlements { since: string; stores: GiftCardSettlementStore[]; packages: GiftCardSettlementPackage[]; truncated: boolean }
export interface GiftCardSettlementResult { credited: number; already: number; skipped: number; failed: number; byCurrency: Record<string, number> }

export const apiGiftCardSettlements = (since?: string) =>
  client.get<never, Res<GiftCardSettlements>>(`${BASE}/gift-card-settlements`, { params: clean({ since }) });
export const apiApplyGiftCardSettlements = (body: { since?: string; storeIds?: string[] }) =>
  client.post<never, Res<GiftCardSettlementResult>>(`${BASE}/gift-card-settlements`, body);

// ── Courier invoices (prepaid parcels Edudeen booked) and the shipping P&L ───────
export type InvoiceLineStatus = 'matched' | 'unknown' | 'duplicate';
export const INVOICE_LINE_LABEL: Record<InvoiceLineStatus, string> = { matched: 'Matched', unknown: 'Not ours', duplicate: 'Duplicate' };
export interface InvoiceLine {
  trackingNumber: string; orderId: string | null; orderNumber: string | null; sellerOrderId: string | null; storeId: string | null;
  platformShipping: boolean; charge: number; status: InvoiceLineStatus; note: string | null; duplicateOf: string | null;
}
export interface InvoiceMapping { tracking: string; charge: string }
export interface InvoicePayment { date: string; amount: number; bankAccount: string; reference: string | null; preparedBy: string | null }
export interface CourierInvoice {
  _id: string; courier: CodCourier; invoiceRef: string | null; invoiceDate: string; dueDate: string | null;
  parcelsTotal: number; otherCharges: number; otherChargesAccount: string; invoiceTotal: number; notes: string | null; fileName: string | null;
  status: RemittanceStatus; preparedBy: string | null; submittedBy: string | null; approvedBy: string | null; approvedAt: string | null; rejectReason: string | null;
  paymentStatus: 'unpaid' | 'pending' | 'paid'; pendingPayment: InvoicePayment | null; payments: InvoicePayment[]; journalIds: string[];
  lines: InvoiceLine[]; paid: number; remaining: number;
  totals?: { parcels: number; otherCharges: number; expected: number; difference: number };
  lineCounts?: Partial<Record<InvoiceLineStatus, number>>;
}
export interface InvoicePreview { fileName: string; headers: string[]; headerRow: number; mapping: InvoiceMapping | null; sample: string[][]; lines: { trackingNumber: string; charge: number }[] }
export interface InvoiceHeader {
  courier: CodCourier; invoiceRef?: string; invoiceDate: string; dueDate?: string; invoiceTotal: number; otherCharges: number; otherChargesAccount?: string; notes?: string;
}

export function apiInvoicePreview(file: File, courier: string, mapping?: Partial<InvoiceMapping> | null) {
  const fd = new FormData();
  fd.append('file', file);
  fd.append('courier', courier);
  if (mapping) fd.append('mapping', JSON.stringify(mapping));
  return client.post<never, Res<InvoicePreview>>(`${BASE}/courier-invoices/preview`, fd, multipart);
}
export function apiInvoiceCreate(header: InvoiceHeader, file: File | null, mapping: InvoiceMapping | null, lines: { trackingNumber: string; charge: number }[] = []) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(header)) if (v !== undefined && v !== null && v !== '') fd.append(k, String(v));
  if (file) fd.append('file', file);
  if (mapping) fd.append('mapping', JSON.stringify(mapping));
  if (lines.length) fd.append('lines', JSON.stringify(lines));
  return client.post<never, Res<CourierInvoice>>(`${BASE}/courier-invoices`, fd, multipart);
}
export const apiInvoiceList = (p: { status?: string; courier?: string; paymentStatus?: string; page?: number }) =>
  client.get<never, Res<{ items: CourierInvoice[]; total: number; page: number; limit: number }>>(`${BASE}/courier-invoices`, { params: clean(p) });
export const apiInvoiceGet = (id: string) => client.get<never, Res<CourierInvoice>>(`${BASE}/courier-invoices/${id}`);
export const apiInvoiceUpdate = (id: string, body: Partial<InvoiceHeader> & { upsertLines?: { trackingNumber: string; charge: number }[]; removeTrackings?: string[] }) =>
  client.patch<never, Res<CourierInvoice>>(`${BASE}/courier-invoices/${id}`, body);
export const apiInvoiceAction = (id: string, action: 'submit' | 'approve' | 'reject' | 'void' | 'payment/approve' | 'payment/reject', reason?: string) =>
  client.post<never, Res<CourierInvoice>>(`${BASE}/courier-invoices/${id}/${action}`, reason ? { reason } : {});
export const apiInvoiceRecordPayment = (id: string, body: { date: string; amount?: number; bankAccount: string; reference?: string }) =>
  client.post<never, Res<CourierInvoice>>(`${BASE}/courier-invoices/${id}/payment`, body);

export interface ShippingPnlGroup { month: string; courier: string; parcels: number; income: number; cost: number; margin: number; uncosted: number }
export interface ShippingPnlParcel {
  orderId: string; orderNumber: string | null; sellerOrderId: string; storeId: string | null; storeName: string | null; courier: string; trackingNumber: string | null;
  deliveredAt: string; income: number; cost: number | null; days?: number; margin?: number;
}
export interface ShippingPnl {
  from: string; to: string; currency: string; byMonth: ShippingPnlGroup[];
  totals: { parcels: number; income: number; cost: number; margin: number; uncosted: number };
  uncosted: ShippingPnlParcel[]; uncostedOver30: number; perPackage: ShippingPnlParcel[];
}
export const apiShippingPnl = (p: { from?: string; to?: string; courier?: string }) => client.get<never, Res<ShippingPnl>>(`${BASE}/shipping-pnl`, { params: clean(p) });
export async function apiShippingPnlExport(format: 'csv' | 'xlsx' | 'pdf', p: { from?: string; to?: string; courier?: string }) {
  const blob = await client.get<never, Blob>(`${BASE}/shipping-pnl/export`, { params: clean({ format, ...p }), responseType: 'blob' } as never);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `shipping-pnl-${new Date().toISOString().slice(0, 10)}.${format}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

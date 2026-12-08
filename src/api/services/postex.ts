import client from '../client';

/** PostEx (Edudeen's one account). The token stays on the server; PDFs come through Edudeen. */

export interface PostexAttempt { reason: string | null; at: string; advice: 'retry' | 'return' | null; adviceAt: string | null; adviceBy: string | null; remarks: string | null }

export interface PostexShipment {
  courier: string | null;
  trackingNumber: string | null;
  labelUrl: string | null;
  bookedAt: string | null;
  lastStatus?: string | null;
  lastCheckedAt?: string | null;
  attempt?: PostexAttempt | null;
  cancelledAt?: string | null;
  cancelError?: string | null;
  codAmount?: number;
}

/** True when PostEx reported a failed delivery attempt and nobody has told PostEx what to do yet. */
export function needsAdvice(s: Pick<PostexShipment, 'lastStatus' | 'attempt' | 'cancelledAt'> | null | undefined): boolean {
  if (!s || s.cancelledAt) return false;
  return /attempt/i.test(s.lastStatus ?? '') && !s.attempt?.advice;
}

function openPdf(blob: Blob, name: string) {
  const url = URL.createObjectURL(blob);
  // Not 'noopener': that makes window.open return null. A blocked pop-up falls back to a download.
  const w = window.open(url, '_blank');
  if (!w) {
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
  }
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

/**
 * PDF calls accept 400/404 as a normal answer so PostEx's own error message (a JSON body inside the Blob) can be shown;
 * 401 still goes through the session refresh.
 */
const PDF_OPTS = { responseType: 'blob', validateStatus: (st: number) => st === 200 || st === 400 || st === 404 } as never;

async function pdfOrError(blob: Blob): Promise<Blob> {
  if (!(blob instanceof Blob)) throw new Error('Could not get the PDF from PostEx.');
  if (blob.type.includes('json')) {
    let msg = 'Could not get the PDF from PostEx.';
    try {
      const j = JSON.parse(await blob.text()) as { message?: string | string[] };
      const m = Array.isArray(j.message) ? j.message[0] : j.message;
      if (m) msg = m;
    } catch { /* not JSON */ }
    throw new Error(msg);
  }
  return blob;
}

// ── seller ──────────────────────────────────────────────────────────────────

export function apiPostexDropOff() {
  return client.get<never, { success: boolean; data: { configured: boolean; address: string | null; city: string | null } }>('/api/couriers/postex/drop-off');
}

export async function printSellerAirwayBill(storeId: string, orderId: string, trackingNumber: string) {
  const blob = await client.get<never, Blob>(`/api/couriers/postex/airway-bill?storeId=${encodeURIComponent(storeId)}&orderId=${encodeURIComponent(orderId)}`, PDF_OPTS);
  openPdf(await pdfOrError(blob), `postex-${trackingNumber}.pdf`);
}

export function apiSellerPostexAdvice(body: { storeId: string; orderId: string; advice: 'retry' | 'return'; remarks: string }) {
  return client.post<never, { success: boolean; data: { advice: string } }>('/api/couriers/postex/advice', body);
}

// ── admin ───────────────────────────────────────────────────────────────────

export interface PostexSetup {
  configured: boolean;
  pickupAddressCode: string | null;
  pickupAddress: string | null;
  pickupCity: string | null;
  cityCount: number;
  citiesAt: string | null;
  lastTrackAt: string | null;
  lastPayoutAt: string | null;
  lastError: string | null;
}
export interface PostexAddress { addressCode: string; address: string; cityName: string; contactPersonName: string; phone1: string; phone2: string }

export interface PostexParcel {
  orderId: string;
  sellerOrderId: string;
  orderNumber: string;
  store: string;
  buyer: string;
  city: string;
  orderStatus: string;
  trackingNumber: string;
  bookedAt: string;
  codAmount: number;
  postexStatus: string;
  status: 'booked' | 'picked_up' | 'in_transit' | 'out_for_delivery' | 'delivered' | 'returned' | 'failed' | 'unknown' | 'cancelled';
  lastCheckedAt: string | null;
  attempt: PostexAttempt | null;
  cancelledAt: string | null;
  cancelError: string | null;
  loadSheetAt: string | null;
  deliveredAt: string | null;
  needsAction: boolean;
}
export interface PostexParcelCounts { all: number; toHandOver: number; active: number; attention: number; delivered: number; returned: number }

export interface PostexPayoutRow {
  orderId: string;
  sellerOrderId: string;
  orderNumber: string;
  trackingNumber: string;
  codAmount: number;
  deliveredAt: string;
  settled: boolean;
  settlementDate: string | null;
  upfrontPaymentDate: string | null;
  cprNumber: string | null;
  checkedAt: string | null;
  overdue: boolean;
}
export interface PostexPayoutTotals { parcels: number; settledPKR: number; unpaidPKR: number; overduePKR: number; overdue: number }

const A = '/api/admin/postex';

export const apiPostexSettings = () => client.get<never, { success: boolean; data: PostexSetup }>(`${A}/settings`);
export const apiPostexTest = () => client.post<never, { success: boolean; data: { ok: boolean; message: string; addresses?: PostexAddress[] } }>(`${A}/settings/test`);
export const apiPostexAddresses = () => client.get<never, { success: boolean; data: PostexAddress[] }>(`${A}/settings/addresses`);
export const apiPostexSetWarehouse = (addressCode: string) => client.put<never, { success: boolean; data: PostexSetup }>(`${A}/settings/warehouse`, { addressCode });
export const apiPostexCreateWarehouse = (body: { address: string; cityName: string; contactPersonName: string; phone1: string; phone2?: string }) =>
  client.post<never, { success: boolean; data: { created: PostexAddress | null; setup: PostexSetup } }>(`${A}/settings/warehouse`, body);
export const apiPostexCities = (refresh = false) => client.get<never, { success: boolean; data: string[] }>(`${A}/cities`, { params: refresh ? { refresh: '1' } : {} });
export const apiPostexParcels = (p: { view?: string; days?: number; q?: string }) =>
  client.get<never, { success: boolean; data: { rows: PostexParcel[]; counts: PostexParcelCounts } }>(`${A}/parcels`, { params: p });
export const apiPostexSync = () => client.post<never, { success: boolean; data: { checked: number; changed: number; cancelled: number } }>(`${A}/sync`);
export const apiPostexAdminAdvice = (orderId: string, body: { sellerOrderId: string; advice: 'retry' | 'return'; remarks: string }) =>
  client.post<never, { success: boolean }>(`${A}/orders/${orderId}/advice`, body);
export const apiPostexCancelBooking = (orderId: string, sellerOrderId: string) =>
  client.post<never, { success: boolean; data: { cancelled: string } }>(`${A}/orders/${orderId}/cancel-booking`, { sellerOrderId });
export const apiPostexPayouts = (days = 60) =>
  client.get<never, { success: boolean; data: { rows: PostexPayoutRow[]; totals: PostexPayoutTotals } }>(`${A}/payouts`, { params: { days } });
export const apiPostexCheckPayouts = () => client.post<never, { success: boolean; data: { checked: number; settled: number } }>(`${A}/payouts/check`);

export async function printAdminAirwayBills(trackingNumbers: string[]) {
  const blob = await client.post<never, Blob>(`${A}/airway-bills`, { trackingNumbers }, PDF_OPTS);
  openPdf(await pdfOrError(blob), 'postex-airway-bills.pdf');
}

export async function printLoadSheet(trackingNumbers: string[]) {
  const blob = await client.post<never, Blob>(`${A}/load-sheet`, { trackingNumbers }, PDF_OPTS);
  openPdf(await pdfOrError(blob), 'postex-load-sheet.pdf');
}

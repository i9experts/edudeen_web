import client from '../client';

export type PickupCourier = 'tcs' | 'leopards' | 'postex';
export const PICKUP_COURIER_LABEL: Record<PickupCourier, string> = { tcs: 'TCS', leopards: 'Leopards', postex: 'PostEx' };
export const PICKUP_COURIERS: PickupCourier[] = ['tcs', 'leopards', 'postex'];

/** A place where buyers collect physical orders. `fee` is always PKR (0 = free). */
export interface PickupPoint {
  /** Courier office, or absent/null for an Edudeen partner point. */
  courier?: PickupCourier | null;
  externalCode?: string;
  lat?: number | null;
  lng?: number | null;
  _id: string;
  name: string;
  city: string;
  province: string;
  address: string;
  phone: string;
  hours: string;
  fee: number;
  notes: string;
  status?: 'active' | 'inactive';
}

export interface PickupPointPayload {
  name: string;
  city: string;
  province?: string;
  address: string;
  phone?: string;
  hours?: string;
  fee?: number;
  notes?: string;
  status?: 'active' | 'inactive';
  courier?: PickupCourier | null;
  externalCode?: string;
  lat?: number | null;
  lng?: number | null;
}

export interface PickupImportResult {
  added: number; updated: number; duplicatesInFile: number; skipped: number;
  problems: { row: number; reason: string }[];
}

/** Public: active points, optionally limited to one city / province. */
export function apiGetPickupPoints(params: { city?: string; province?: string } = {}) {
  return client.get<never, { success: boolean; count: number; data: PickupPoint[] }>('/api/pickup-points', { params });
}

export interface PickupCity { city: string; province: string; count: number }

/** Public: every city that has at least one active pickup point. */
export function apiGetPickupCities() {
  return client.get<never, { success: boolean; count: number; data: PickupCity[] }>('/api/pickup-points/cities');
}

// ── Admin ────────────────────────────────────────────────────────────────────
const ADMIN = '/api/admin/pickup-points';

export function apiAdminListPickupPoints() {
  return client.get<never, { success: boolean; data: PickupPoint[] }>(ADMIN);
}
export function apiAdminCreatePickupPoint(payload: PickupPointPayload) {
  return client.post<never, { success: boolean; data: PickupPoint }>(ADMIN, payload);
}
export function apiAdminUpdatePickupPoint(id: string, payload: Partial<PickupPointPayload>) {
  return client.patch<never, { success: boolean; data: PickupPoint }>(`${ADMIN}/${id}`, payload);
}
export function apiAdminImportPickupPoints(rows: Record<string, unknown>[], courier?: PickupCourier | null) {
  return client.post<never, { success: boolean; data: PickupImportResult }>(`${ADMIN}/import`, { rows, ...(courier ? { courier } : {}) });
}
export function apiAdminDeletePickupPoint(id: string) {
  return client.delete<never, { success: boolean }>(`${ADMIN}/${id}`);
}

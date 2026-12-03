import client from '../client';

export interface AlertSettings {
  buyerSearchAlerts: boolean;
  subscriberDigest: boolean;
  sellerDigest: boolean;
  dailyCap: number;
  transactionalReserve: number;
  maxPerUserPerDay: number;
  maxProductsPerEmail: number;
  searchWindowDays: number;
}

export interface AlertQueueStats {
  totals: Record<'pending' | 'sending' | 'sent' | 'failed' | 'expired', number>;
  perKind: Record<string, Record<string, number>>;
  oldestPendingAt: string | null;
  budget: { allowed: number; remaining: number; sent24h: number; dailyCap: number; transactionalReserve: number };
}

export interface AlertOverview { settings: AlertSettings; stats: AlertQueueStats }

export const apiGetAlertOverview = () =>
  client.get<never, { success: boolean; data: AlertOverview }>('/api/admin/email-alerts/overview');

export const apiUpdateAlertSettings = (patch: Partial<AlertSettings>) =>
  client.put<never, { success: boolean; data: { settings: AlertSettings } }>('/api/admin/email-alerts/config', patch);

export interface DigestPreview { subject: string; html: string; itemCount: number; wouldSend: boolean }

/** What this week's digest would look like right now. Sends nothing. */
export const apiGetDigestPreview = () =>
  client.get<never, { success: boolean; data: DigestPreview }>('/api/admin/email-alerts/digest-preview');

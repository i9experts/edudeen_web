import client from '../client';

export interface NewsletterSubscriberRow {
  id: string;
  email: string;
  isActive: boolean;
  source: string;
  subscribedAt: string | null;
  unsubscribedAt: string | null;
}

export interface NewsletterListData {
  items: NewsletterSubscriberRow[];
  total: number;
  page: number;
  pages: number;
  stats: { total: number; active: number; unsubscribed: number };
  sources: string[];
}

export interface NewsletterListParams {
  status?: string;
  source?: string;
  search?: string;
  from?: string;
  to?: string;
  page?: number;
  limit?: number;
}

export function apiAdminNewsletterSubscribers(params: NewsletterListParams) {
  const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== ''));
  return client.get<never, { success: boolean; data: NewsletterListData }>('/api/admin/newsletter/subscribers', { params: clean });
}

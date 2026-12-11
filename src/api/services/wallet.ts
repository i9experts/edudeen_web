import client from '../client';

export type WalletCurrency = 'PKR' | 'USD';
export type WalletTxnType = 'admin_credit' | 'admin_debit' | 'order_payment' | 'order_refund';

export interface WalletBalance { currency: WalletCurrency; balance: number }
export interface WalletTxn {
  id: string;
  type: WalletTxnType;
  currency: WalletCurrency;
  /** Signed: money in is positive, money spent is negative. */
  amount: number;
  balanceAfter: number;
  orderId: string | null;
  note: string | null;
  createdAt: string;
}
interface Ok<T> { success: boolean; data: T }

export const apiGetWallet = () =>
  client.get<never, Ok<{ balances: WalletBalance[]; recent: WalletTxn[]; hasMore: boolean }>>('/api/wallet');

export const apiGetWalletTransactions = (page: number, limit = 20) =>
  client.get<never, Ok<{ transactions: WalletTxn[]; total: number; page: number; hasMore: boolean }>>(
    '/api/wallet/transactions', { params: { page, limit } },
  );

// Admin (password is asked by the shared reauth prompt in client.ts).
export const apiAdminGetWallet = (userId: string) =>
  client.get<never, Ok<{ balances: WalletBalance[]; transactions: WalletTxn[]; total: number; hasMore: boolean }>>(
    `/api/admin/wallet/${userId}`,
  );

export const apiAdminCreditWallet = (
  payload: { userId: string; currency: WalletCurrency; amount: number; note: string },
  idempotencyKey: string,
) =>
  client.post<never, Ok<{ applied: boolean; balance: number; currency: WalletCurrency }>>(
    '/api/admin/wallet/credit', payload, { headers: { 'Idempotency-Key': idempotencyKey } },
  );

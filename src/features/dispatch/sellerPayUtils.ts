/** Dispatch Phase 3 (paying the seller at pickup): pure helpers shared by the board, Stores, Seller credit, the
 * Rider app and the seller's Earnings. Tested by scripts/test-seller-pay.mjs. */

export type PayMethod = 'wallet' | 'credit' | 'cash' | 'bank_transfer' | 'online';

export const PAY_METHOD_LABEL: Record<PayMethod, string> = {
  wallet: 'Seller wallet (payouts)',
  credit: 'On credit (pay later)',
  cash: 'Cash by rider',
  bank_transfer: 'Bank transfer',
  online: 'Online payment',
};

export const PAY_METHOD_SHORT: Record<PayMethod, string> = {
  wallet: 'Wallet',
  credit: 'Credit',
  cash: 'Cash by rider',
  bank_transfer: 'Bank',
  online: 'Online',
};

/** Methods offered for a pickup: cash needs an Edudeen rider; a package settled by Stripe Connect stays on the wallet. */
export function payMethodsFor(pickup: 'rider' | 'courier', connectSettled = false): PayMethod[] {
  if (connectSettled) return ['wallet'];
  return (['wallet', 'credit', 'cash', 'bank_transfer', 'online'] as PayMethod[]).filter(m => m !== 'cash' || pickup === 'rider');
}

export const fmtAmount = (amount: number, currency: string | null | undefined) =>
  `${currency ?? ''} ${Math.round((Number(amount) || 0) * 100) / 100 === Math.round(Number(amount) || 0)
    ? Math.round(Number(amount) || 0).toLocaleString('en-US')
    : (Number(amount) || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`.trim();

/** Credit status line for the assignment dialog. */
export function creditNote(
  c: { ok: boolean; limit: number | null; outstanding: number; available: number | null; overBy: number } | null | undefined,
  currency: string,
): { text: string; tone: 'ok' | 'warn' | 'block' } {
  if (!c) return { text: '', tone: 'ok' };
  if (c.limit === null) return { text: `No credit limit set for this seller. Already owed: ${fmtAmount(c.outstanding, currency)}.`, tone: 'warn' };
  if (!c.ok) return { text: `Over the credit limit by ${fmtAmount(c.overBy, currency)} (limit ${fmtAmount(c.limit, currency)}, already owed ${fmtAmount(c.outstanding, currency)}). Give a reason to go over it.`, tone: 'block' };
  return { text: `Within the credit limit: ${fmtAmount(c.available ?? 0, currency)} of ${fmtAmount(c.limit, currency)} available before this order.`, tone: 'ok' };
}

/** Chip on a board card / rider job: method, and what is still owed. */
export function sellerPayChip(sp: { method: PayMethod; share: number; currency: string; status: string; paidAmount: number } | null | undefined): { text: string; tone: 'ok' | 'warn' | 'muted' } | null {
  if (!sp || sp.method === 'wallet') return null;
  const left = Math.round((sp.share - sp.paidAmount) * 100) / 100;
  if (sp.status === 'paid') return { text: `Seller paid · ${PAY_METHOD_SHORT[sp.method]}`, tone: 'ok' };
  if (sp.status === 'overpaid') return { text: `Seller overpaid ${fmtAmount(-left, sp.currency)}`, tone: 'warn' };
  if (sp.status === 'planned') return { text: `${PAY_METHOD_SHORT[sp.method]}: ${fmtAmount(sp.share, sp.currency)} at pickup`, tone: 'muted' };
  return { text: `${PAY_METHOD_SHORT[sp.method]}: ${fmtAmount(left, sp.currency)} owed`, tone: 'warn' };
}

/** Days until (negative = past) a due date, as text. */
export function dueText(dueAt: string | null | undefined, now: number): { text: string; overdue: boolean } | null {
  if (!dueAt) return null;
  const days = Math.floor((Date.parse(dueAt) - now) / 86_400_000);
  if (days < 0) return { text: `${-days} day${days === -1 ? '' : 's'} overdue`, overdue: true };
  if (days === 0) return { text: 'due today', overdue: false };
  return { text: `due in ${days} day${days === 1 ? '' : 's'}`, overdue: false };
}

/** Parses a credit limit input: empty = no limit (null); otherwise a non-negative number, or an error message. */
export function parseCreditLimit(v: string): { value: number | null; error: string | null } {
  const t = v.trim().replace(/,/g, '');
  if (!t) return { value: null, error: null };
  const n = Number(t);
  if (!Number.isFinite(n) || n < 0) return { value: null, error: 'Enter 0 or more, or leave empty for no limit.' };
  return { value: Math.round(n * 100) / 100, error: null };
}

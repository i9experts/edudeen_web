import client from '../client';

type Res<T> = { success: boolean; data: T };
type Params = Record<string, string | number | boolean | undefined | null>;
const clean = (p: Params = {}) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== null && v !== ''));
const BASE = '/api/admin/accounting';

export type AccountType = 'asset' | 'liability' | 'equity' | 'income' | 'expense';
export const ACCOUNT_TYPES: { value: AccountType; label: string }[] = [
  { value: 'asset', label: 'Asset' }, { value: 'liability', label: 'Liability' }, { value: 'equity', label: 'Equity' },
  { value: 'income', label: 'Income' }, { value: 'expense', label: 'Expense' },
];
export const ACCOUNT_SUBTYPES: Record<AccountType, { value: string; label: string }[]> = {
  asset: [
    { value: 'cash', label: 'Cash' }, { value: 'bank', label: 'Bank' }, { value: 'clearing', label: 'Clearing' }, { value: 'receivable', label: 'Receivable' },
    { value: 'other_current_asset', label: 'Other current asset' }, { value: 'fixed_asset', label: 'Fixed asset' }, { value: 'accum_depreciation', label: 'Accumulated depreciation' },
  ],
  liability: [{ value: 'payable', label: 'Payable' }, { value: 'tax_payable', label: 'Tax payable' }, { value: 'accrued', label: 'Accrued' }, { value: 'other_liability', label: 'Other liability' }],
  equity: [{ value: 'capital', label: 'Capital' }, { value: 'retained_earnings', label: 'Retained earnings' }, { value: 'opening_equity', label: 'Opening balance equity' }],
  income: [{ value: 'revenue', label: 'Revenue' }, { value: 'other_income', label: 'Other income' }],
  expense: [{ value: 'cogs', label: 'Cost of sales' }, { value: 'opex', label: 'Operating expense' }, { value: 'payroll', label: 'Payroll' }, { value: 'other_expense', label: 'Other expense' }],
};

export interface Account {
  _id: string; code: string; name: string; type: AccountType; subtype: string; parentCode: string | null; description: string | null;
  isSystem: boolean; isActive: boolean; currency: string | null; inUse: boolean;
}

export type PartyType = 'customer' | 'seller' | 'vendor' | 'employee' | 'subscriber';
export const PARTY_TYPES: { value: PartyType; label: string }[] = [
  { value: 'customer', label: 'Customers' }, { value: 'seller', label: 'Sellers' }, { value: 'vendor', label: 'Vendors' },
  { value: 'subscriber', label: 'Subscribers' }, { value: 'employee', label: 'Employees' },
];

export interface JournalLine {
  accountCode: string; debit: number; credit: number; currency?: string; amountOriginal?: number | null; fxRate?: number | null;
  party?: { type: PartyType; id: string; name?: string | null } | null; storeId?: string | null; description?: string | null;
}
export type JournalStatus = 'draft' | 'submitted' | 'posted' | 'void';
export interface JournalEntry {
  _id: string; number: string; date: string; period: string; fiscalYear: string; memo: string; status: JournalStatus;
  kind: 'manual' | 'auto' | 'opening'; source: { type: string; id: string; ref: string | null } | null; lines: JournalLine[]; total: number;
  preparedBy: string | null; approvedBy: string | null; approvedAt: string | null; submittedAt: string | null; reversalOf: string | null; reversedBy: string | null;
  voidReason: string | null; flags: string[]; createdAt: string;
}
export interface JournalInput { date?: string; memo?: string; lines: { accountCode: string; debit?: number; credit?: number; description?: string | null; party?: { type: PartyType; id: string; name?: string | null } | null }[] }

export interface AcctSummary {
  asOf: string; period: string; fiscalYear: string;
  cash: { code: string; name: string; balance: number }[]; cashTotal: number; sellerPayables: number; payoutsInTransit: number;
  month: { income: number; expenses: number; net: number }; fiscalYearToDate: { income: number; expenses: number; net: number };
  pendingApprovals: number; drafts: number;
}

export interface Period { period: string; fiscalYear: string; status: 'open' | 'closed'; closedBy: string | null; closedAt: string | null; entries: number }
export interface Vendor { _id: string; name: string; contact: string | null; email: string | null; phone: string | null; taxId: string | null; isActive: boolean }
export interface FixedAsset {
  _id: string; name: string; category: string; tag: string | null; purchaseDate: string; cost: number; salvage: number; usefulLifeMonths: number;
  assetAccount: string; depreciationExpenseAccount: string; accumulatedDepreciationAccount: string; status: 'active' | 'disposed'; disposedAt: string | null;
  disposalProceeds: number | null; notes: string | null; accumulatedDepreciation: number; netBookValue: number;
}
export interface PostingStatus {
  booksStart: string;
  sources: { source: string; posted: number; totalPkr: number; skipped: number; watermark: string | null; lastRunAt: string | null; lastRun: { posted: number; skipped: number; errors: number; ms: number } | null; errors: number }[];
  errors: { source: string; id: string; reason: string | null; attempts: number; at: string }[];
}

export const REPORTS = [
  { id: 'profit-loss', label: 'Profit & loss' },
  { id: 'balance-sheet', label: 'Balance sheet' },
  { id: 'trial-balance', label: 'Trial balance' },
  { id: 'general-ledger', label: 'General ledger' },
  { id: 'party-ledger', label: 'Party ledgers' },
  { id: 'aging', label: 'Aging' },
  { id: 'payouts', label: 'Payouts' },
  { id: 'subscribers', label: 'Subscribers' },
  { id: 'gift-cards', label: 'Gift cards' },
  { id: 'loyalty', label: 'Loyalty points' },
] as const;
export type ReportId = (typeof REPORTS)[number]['id'];

export const apiAcctSummary = () => client.get<never, Res<AcctSummary>>(`${BASE}/summary`);
export const apiAcctAccounts = () => client.get<never, Res<Account[]>>(`${BASE}/accounts`);
export const apiAcctCreateAccount = (body: Partial<Account>) => client.post<never, Res<Account>>(`${BASE}/accounts`, body);
export const apiAcctUpdateAccount = (code: string, body: Partial<Account>) => client.patch<never, Res<Account>>(`${BASE}/accounts/${encodeURIComponent(code)}`, body);
export const apiAcctDeleteAccount = (code: string) => client.delete<never, Res<{ deleted: boolean }>>(`${BASE}/accounts/${encodeURIComponent(code)}`);

export const apiAcctJournals = (p: Params) => client.get<never, Res<{ items: JournalEntry[]; total: number; page: number; limit: number }>>(`${BASE}/journals`, { params: clean(p) });
export const apiAcctJournal = (id: string) => client.get<never, Res<JournalEntry>>(`${BASE}/journals/${id}`);
export const apiAcctCreateJournal = (body: JournalInput) => client.post<never, Res<JournalEntry>>(`${BASE}/journals`, body);
export const apiAcctUpdateJournal = (id: string, body: Partial<JournalInput>) => client.patch<never, Res<JournalEntry>>(`${BASE}/journals/${id}`, body);
export const apiAcctJournalAction = (id: string, action: 'submit' | 'approve' | 'reject' | 'void' | 'reverse', body: Record<string, unknown> = {}) =>
  client.post<never, Res<JournalEntry>>(`${BASE}/journals/${id}/${action}`, body);

export const apiAcctOpening = () => client.get<never, Res<{ booksStart: string; posted: JournalEntry | null; drafts: JournalEntry[] }>>(`${BASE}/opening-balances`);
export const apiAcctCreateOpening = (body: JournalInput) => client.post<never, Res<JournalEntry>>(`${BASE}/opening-balances`, body);

export const apiAcctPeriods = () => client.get<never, Res<Period[]>>(`${BASE}/periods`);
export const apiAcctPeriodAction = (period: string, action: 'close' | 'reopen', reason?: string) => client.post<never, Res<{ period: string; status: string }>>(`${BASE}/periods/${period}/${action}`, reason ? { reason } : {});

export const apiAcctVendors = () => client.get<never, Res<Vendor[]>>(`${BASE}/vendors`);
export const apiAcctSaveVendor = (id: string | null, body: Partial<Vendor>) =>
  id ? client.patch<never, Res<Vendor>>(`${BASE}/vendors/${id}`, body) : client.post<never, Res<Vendor>>(`${BASE}/vendors`, body);

export const apiAcctAssets = () => client.get<never, Res<FixedAsset[]>>(`${BASE}/assets`);
export const apiAcctCreateAsset = (body: Record<string, unknown>) => client.post<never, Res<FixedAsset>>(`${BASE}/assets`, body);
export const apiAcctUpdateAsset = (id: string, body: Record<string, unknown>) => client.patch<never, Res<FixedAsset>>(`${BASE}/assets/${id}`, body);
export const apiAcctDisposeAsset = (id: string, body: { date: string; proceeds?: number; proceedsAccount?: string }) => client.post<never, Res<FixedAsset>>(`${BASE}/assets/${id}/dispose`, body);
export const apiAcctRunDepreciation = () => client.post<never, Res<{ posted: number }>>(`${BASE}/assets/depreciation/run`, {});

export const apiAcctPostingStatus = () => client.get<never, Res<PostingStatus>>(`${BASE}/posting/status`);
export const apiAcctRunPosting = () => client.post<never, Res<unknown>>(`${BASE}/posting/run`, {});
export const apiAcctBackfill = (from: string) => client.post<never, Res<unknown>>(`${BASE}/posting/backfill`, { from });

export interface BankTransferRepair {
  apply: boolean;
  toFix: number;
  alreadyFixed: number;
  netToBankPkr: number;
  sample: { journalId: string; number: string; date: string; amountPkr: number }[];
  fixed: number;
  errors: { journalId: string; error: string }[];
}
/** Bank-transfer sales posted to Payment gateway clearing before the rule fix. Dry run unless `apply`. */
export const apiAcctRepairBankTransfers = (apply: boolean) => client.post<never, Res<BankTransferRepair>>(`${BASE}/posting/repair-bank-transfers`, { apply });

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- each report has its own shape (see the page renderers)
export const apiAcctReport = (name: ReportId, p: Params) => client.get<never, Res<any>>(`${BASE}/reports/${name}`, { params: clean(p) });

/** Downloads a report as CSV, Excel or PDF (built on the server). */
export async function apiAcctExport(name: ReportId, format: 'csv' | 'xlsx' | 'pdf', p: Params) {
  const blob = await client.get<never, Blob>(`${BASE}/reports/${name}/export`, { params: clean({ ...p, format }), responseType: 'blob' } as never);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name}-${new Date().toISOString().slice(0, 10)}.${format}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export interface RevenueMix { lines: { key: string; label: string; amount: number }[]; total: number }
export interface AcctDashboard {
  asOf: string; currency: string; period: string; fiscalYear: string;
  cash: { total: number; accounts: { code: string; name: string; balance: number }[] };
  revenueMonth: RevenueMix; revenueYear: RevenueMix;
  gmvMonth: { pkr: number; orders: number; unconverted: string[] };
  sellerPayables: number; payoutsInTransit: number;
  payoutsDue: { currency: string; status: string; amount: number; count: number }[];
  payrollCost: { month: number; fiscalYearToDate: number };
  profit: { month: { income: number; expenses: number; net: number }; fiscalYearToDate: { income: number; expenses: number; net: number } };
  subscribers: { sellerPlans: number; premiumMembers: number; mrrUSD: number; mrrPKR: number | null } | null;
  series: { period: string; income: number; expenses: number; net: number; cash: number }[];
  approvals: {
    journals: { count: number; latest: { id: string; number: string | null; date: string; memo: string; total: number | null }[] };
    /** Only for people with a payroll right. */
    payrollRuns?: { id: string; month: string; net: number | null; people: number | null }[]; advances?: number; claims?: number;
    codRemittances?: number;
    courierInvoices?: number;
    courierInvoicePayments?: number;
    /** Tax / EOBI payments recorded and waiting for an approver. */
    statutoryPayments?: number;
  };
  postingErrors: { count: number; latest: { source: string; id: string; reason: string; attempts: number; at: string }[] } | null;
  alerts: {
    mou: { storeId: string; name: string; endDate: string; status: 'expired' | 'expiring_soon' }[]; unverifiedTaxYears: string[];
    /** COD still with couriers more than 15 days after delivery. */
    codOverdue?: { amount: number; count: number } | null;
    /** Stripe balance transactions that failed to post or need reclassifying. */
    stripeReview?: number;
    /** Tax / EOBI / PF payments due within 5 days or overdue (amount still unpaid). */
    statutory?: { dueSoon: { count: number; amount: number }; overdue: { count: number; amount: number } };
    /** Currencies where the books (2410) and the gift cards themselves disagree. */
    giftCardMismatch?: { currency: string; difference: number }[];
    /** Gift card value spent at stores and not yet credited to the sellers (account 2420, PKR). */
    giftCardUncreditedPkr?: number;
    /** Parcels Edudeen shipped, delivered more than 30 days ago, with no courier cost recorded. */
    shippingUncosted?: number;
    /** Sellers paid outside the wallet for picked-up goods whose credit terms have run out (Dispatch Phase 3). */
    sellerCreditOverdue?: { stores: number; byCurrency: { currency: string; amount: number }[] } | null;
  };
}
export interface AcctSettings { financePackEmailEnabled: boolean; financePackRecipients: string[]; financePackLastSent: string | null }

export const apiAcctDashboard = (refresh = false) => client.get<never, Res<AcctDashboard>>(`${BASE}/dashboard`, { params: refresh ? { refresh: 1 } : {} });
export const apiAcctSettings = () => client.get<never, Res<AcctSettings>>(`${BASE}/settings`);
export const apiSaveAcctSettings = (body: { financePackEmailEnabled: boolean; financePackRecipients: string[] }) => client.put<never, Res<AcctSettings>>(`${BASE}/settings`, body);

/** The month's statements (P&L, balance sheet, trial balance, GL, seller ledger, payouts, subscribers) as one zip of Excel files. */
export async function apiDownloadFinancePack(month: string) {
  const blob = await client.get<never, Blob>(`${BASE}/finance-pack`, { params: { month }, responseType: 'blob' } as never);
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `edudeen-finance-pack-${month}.zip`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const pkr = new Intl.NumberFormat('en-PK', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
/** 1,234,567.89 (PKR is shown once in the page/column header, not on every figure). */
export const fmtAmount = (n: number | null | undefined) => (n == null || !Number.isFinite(n) ? '—' : n < 0 ? `(${pkr.format(-n)})` : pkr.format(n));
export const fmtDay = (d: string | null | undefined) => (d ? new Date(d).toISOString().slice(0, 10) : '—');
export const todayStr = () => new Date().toISOString().slice(0, 10);

import client from '../client';

type Res<T> = { success: boolean; data: T };
type Params = Record<string, string | number | boolean | undefined | null>;
const clean = (p: Params = {}) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== null && v !== ''));
const BASE = '/api/admin/payroll';

export type WorkerType = 'employee' | 'contractor';
export type IncentiveMetric =
  | 'products_listed' | 'products_edited' | 'shipments_handled' | 'orders_confirmed' | 'support_replies' | 'replies_within_24h'
  | 'sellers_onboarded' | 'managed_store_commission' | 'visits';
export const INCENTIVE_METRICS: { value: IncentiveMetric; label: string; hint: string }[] = [
  { value: 'products_listed', label: 'Products listed', hint: 'New listings they created in a store' },
  { value: 'products_edited', label: 'Products edited', hint: 'Listings whose latest edit was theirs' },
  { value: 'shipments_handled', label: 'Shipments handled', hint: 'Parcels they marked shipped or booked a courier for' },
  { value: 'orders_confirmed', label: 'Orders confirmed', hint: 'Orders they confirmed' },
  { value: 'support_replies', label: 'Buyer replies', hint: 'First answers to waiting buyers' },
  { value: 'replies_within_24h', label: 'Buyer replies within 24 h', hint: 'Only answers sent within 24 hours' },
  { value: 'sellers_onboarded', label: 'Sellers onboarded', hint: 'Stores they created for a seller' },
  { value: 'managed_store_commission', label: 'Commission from my managed stores', hint: '% of Edudeen’s MOU commission from stores they manage' },
  { value: 'visits', label: 'Visits', hint: 'Approved visit claims' },
];
export const metricLabel = (m: string) => INCENTIVE_METRICS.find(x => x.value === m)?.label ?? m;

export type BonusMetric = 'on_time_pct' | 'reply_within_24h_pct' | 'orders_handled' | 'products_listed' | 'sellers_onboarded' | 'support_replies';
export const BONUS_METRICS: { value: BonusMetric; label: string; pct?: boolean }[] = [
  { value: 'on_time_pct', label: 'On-time shipping %', pct: true },
  { value: 'reply_within_24h_pct', label: 'Replies within 24 h %', pct: true },
  { value: 'orders_handled', label: 'Orders handled' },
  { value: 'products_listed', label: 'Products listed' },
  { value: 'sellers_onboarded', label: 'Sellers onboarded' },
  { value: 'support_replies', label: 'Buyer replies' },
];

export type ClaimType = 'petrol' | 'lunch' | 'visit' | 'travel' | 'other';
export const CLAIM_TYPES: { value: ClaimType; label: string }[] = [
  { value: 'petrol', label: 'Petrol' }, { value: 'lunch', label: 'Lunch' }, { value: 'visit', label: 'Visit' }, { value: 'travel', label: 'Travel' }, { value: 'other', label: 'Other' },
];

export interface Allowance { name: string; amount: number; taxable: boolean }
export interface IncentiveRule { metric: IncentiveMetric; rate: number; unit?: 'per_unit' | 'percent'; minThreshold?: number | null; cap?: number | null; label?: string | null }
export interface BonusTier { metric: BonusMetric; threshold: number; bonus: number; minSample?: number | null; label?: string | null }
export interface ClaimRate { type: ClaimType; rate: number }
export interface PayVersion {
  effectiveFrom: string; workerType: WorkerType; baseMonthlySalary: number; monthlyRetainer: number; allowances: Allowance[]; incentiveRules: IncentiveRule[];
  bonusTiers: BonusTier[]; claimRates: ClaimRate[]; eobiEnabled: boolean; pfEnabled: boolean; pfEmployeePct: number; pfEmployerPct: number; withholdingPct: number;
  note?: string | null; createdBy?: string | null; createdAt?: string;
}

export interface ProfileRow {
  adminId: string; name: string | null; email: string | null; isStaff: boolean; staffStatus: string | null; hasProfile: boolean; active: boolean;
  designation: string | null; managerId: string | null; joiningDate: string | null; exitDate: string | null;
  current: { effectiveFrom: string; workerType: WorkerType; baseMonthlySalary: number; monthlyRetainer: number; allowancesTotal: number; incentiveRules: number; bonusTiers: number } | null;
}
export interface ProfileDetail {
  adminId: string; name: string | null; email: string | null; lockedThrough: string | null;
  profile: null | {
    active: boolean; joiningDate: string | null; exitDate: string | null; managerId: string | null; managerName: string | null; designation: string | null;
    cnic: string | null; ntn: string | null; bankAccount: string | null; bankName: string | null; accountTitle: string | null; eobiNumber?: string | null;
    versions: PayVersion[]; history: { at: string; by: string; action: string; fields: string[] }[];
  };
}
export interface ProfileInput {
  active?: boolean; joiningDate?: string | null; exitDate?: string | null; managerId?: string | null; designation?: string | null;
  cnic?: string; ntn?: string; bankAccount?: string; bankName?: string | null; accountTitle?: string | null; eobiNumber?: string | null; version?: PayVersion;
}

export interface TaxSlab { from: number; to: number | null; fixed: number; rate: number }
export interface TaxYear {
  _id: string; year: string; slabs: TaxSlab[]; surcharge: { threshold: number; pct: number } | null; eobi: { minimumWage: number; employeePct: number; employerPct: number };
  needsVerification: boolean; source: string | null; verifiedBy: string | null; verifiedAt: string | null; notes: string | null;
}

export type ClaimStatus = 'submitted' | 'approved' | 'rejected';
export interface Claim {
  _id: string; adminId: string; name?: string | null; email?: string | null; type: ClaimType; date: string; month: string; quantity: number | null; rate: number | null;
  amount: number; description: string; visitedName: string | null; storeId: string | null; receipt: { fileName: string; mimeType: string } | null; taxable: boolean;
  status: ClaimStatus; decidedBy: string | null; decidedByName?: string | null; decidedAt: string | null; decisionNote: string | null; payrollMonth: string | null; createdAt: string;
}
export interface ClaimInput { type: ClaimType; date: string; amount?: number | null; quantity?: number | null; description?: string; visitedName?: string | null; storeId?: string | null }

export interface Advance {
  _id: string; adminId: string; name: string | null; amount: number; date: string; reason: string; monthlyRecovery: number; recovered: number; outstanding: number;
  paidFromAccount: string; status: 'submitted' | 'approved' | 'rejected' | 'cleared'; preparedBy: string | null; approvedBy: string | null; rejectionReason: string | null;
}

export interface SlipItem { kind: string; label: string; amount: number; taxable?: boolean; meta?: Record<string, unknown> | null }
export interface ManualLine { type: 'addition' | 'deduction'; label: string; amount: number; taxable?: boolean }
export interface RunLine {
  adminId: string; name: string | null; email: string | null; designation: string | null; workerType: WorkerType; versionEffectiveFrom: string; excluded: boolean;
  manual: ManualLine[]; metrics: Record<IncentiveMetric, number>; perf: Record<string, number | null>;
  daysWorked: number; daysInMonth: number; earnings: SlipItem[]; deductions: SlipItem[]; employer: SlipItem[]; gross: number; taxableIncome: number;
  totalDeductions: number; net: number; employerCost: number;
  tax: { regular: number; irregular: number; ytdTaxable: number; ytdTax: number; remaining: number; projectedAnnual: number; annualTax: number } | null;
  paid: { at: string; by: string; account: string | null; journalId: string | null } | null;
}
export type RunStatus = 'draft' | 'submitted' | 'approved' | 'paid' | 'cancelled';
export interface RunTotals { people: number; gross: number; deductions: number; net: number; employerCost: number; incomeTax: number }
export interface PayrollRun {
  _id: string; month: string; taxYear: string; status: RunStatus; lines: RunLine[]; totals: RunTotals | null; preparedBy: string | null; submittedBy: string | null;
  approvedBy: string | null; approvedAt: string | null; calculatedAt: string | null; rejectionReason: string | null; accrualJournalId: string | null;
  history: { at: string; by: string; action: string; note?: string | null }[]; createdAt: string;
  taxYearNeedsVerification?: boolean; taxYearSource?: string | null; preparedByName?: string | null; submittedByName?: string | null; approvedByName?: string | null;
}

export interface ReportTable {
  title: string; subtitle: string;
  columns: { key: string; label: string; align?: 'left' | 'right' }[];
  rows: Record<string, string | number | null | undefined>[];
}
export const PAYROLL_REPORTS = [
  { id: 'register', label: 'Payroll register', needs: 'month' },
  { id: 'tax', label: 'Tax deducted', needs: 'taxYear' },
  { id: 'eobi', label: 'EOBI', needs: 'month' },
  { id: 'incentives', label: 'Incentives & bonuses', needs: 'month' },
  { id: 'claims', label: 'Claims', needs: 'range' },
] as const;
export type PayrollReportId = (typeof PAYROLL_REPORTS)[number]['id'];

// Profiles
export const apiPayProfiles = () => client.get<never, Res<ProfileRow[]>>(`${BASE}/profiles`);
export const apiPayProfile = (adminId: string) => client.get<never, Res<ProfileDetail>>(`${BASE}/profiles/${adminId}`);
export const apiSavePayProfile = (adminId: string, body: ProfileInput) => client.put<never, Res<ProfileDetail>>(`${BASE}/profiles/${adminId}`, body);
export const apiPayIdentity = (adminId: string) =>
  client.get<never, Res<{ cnic: string | null; ntn: string | null; bankAccount: string | null; bankName: string | null; accountTitle: string | null }>>(`${BASE}/profiles/${adminId}/identity`);

// Tax years
export const apiTaxYears = () => client.get<never, Res<TaxYear[]>>(`${BASE}/tax-years`);
export const apiSaveTaxYear = (year: string, body: Partial<TaxYear>) => client.put<never, Res<TaxYear>>(`${BASE}/tax-years/${year}`, body);
export const apiVerifyTaxYear = (year: string) => client.post<never, Res<TaxYear>>(`${BASE}/tax-years/${year}/verify`, {});

// Claims (review)
export const apiReviewClaims = (p: Params = {}) => client.get<never, Res<Claim[]>>(`${BASE}/claims`, { params: clean(p) });
export const apiDecideClaim = (id: string, approve: boolean, body: { note?: string; taxable?: boolean } = {}) =>
  client.post<never, Res<Claim>>(`${BASE}/claims/${id}/${approve ? 'approve' : 'reject'}`, body);
export const apiClaimReceipt = (id: string) => client.get<never, Res<{ url: string; fileName: string }>>(`${BASE}/claims/${id}/receipt`);

// Advances
export const apiAdvances = (p: Params = {}) => client.get<never, Res<Advance[]>>(`${BASE}/advances`, { params: clean(p) });
export const apiCreateAdvance = (body: { adminId: string; amount: number; date: string; reason?: string; monthlyRecovery?: number; paidFromAccount?: string }) =>
  client.post<never, Res<Advance>>(`${BASE}/advances`, body);
export const apiDecideAdvance = (id: string, approve: boolean, reason?: string) => client.post<never, Res<Advance>>(`${BASE}/advances/${id}/${approve ? 'approve' : 'reject'}`, { reason });

// Runs
export const apiPayrollRuns = () => client.get<never, Res<PayrollRun[]>>(`${BASE}/runs`);
export const apiCreatePayrollRun = (month: string) => client.post<never, Res<PayrollRun>>(`${BASE}/runs`, { month });
export const apiPayrollRun = (id: string) => client.get<never, Res<PayrollRun>>(`${BASE}/runs/${id}`);
export const apiPayrollRunAction = (id: string, action: 'recalculate' | 'submit' | 'approve' | 'reject' | 'cancel', body: { reason?: string } = {}) =>
  client.post<never, Res<PayrollRun>>(`${BASE}/runs/${id}/${action}`, body);
export const apiUpdateRunLine = (id: string, adminId: string, body: { manual?: ManualLine[]; excluded?: boolean }) =>
  client.patch<never, Res<PayrollRun>>(`${BASE}/runs/${id}/lines/${adminId}`, body);
export const apiPayRun = (id: string, body: { date: string; account: string; adminIds?: string[] }) => client.post<never, Res<PayrollRun>>(`${BASE}/runs/${id}/pay`, body);

// Reports
export const apiPayrollReport = (name: PayrollReportId, p: Params) => client.get<never, Res<ReportTable>>(`${BASE}/reports/${name}`, { params: clean(p) });

async function download(url: string, params: Params, fileName: string) {
  const blob = await client.get<never, Blob>(url, { params: clean(params), responseType: 'blob' } as never);
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
export const apiPayrollExport = (name: PayrollReportId, format: 'csv' | 'xlsx' | 'pdf', p: Params) =>
  download(`${BASE}/reports/${name}/export`, { ...p, format }, `payroll-${name}-${new Date().toISOString().slice(0, 10)}.${format}`);
export const apiDownloadPayslip = (runId: string, adminId: string, month: string) => download(`${BASE}/runs/${runId}/payslips/${adminId}`, {}, `payslip-${month}.pdf`);
export const apiDownloadPayslips = (runId: string, month: string) => download(`${BASE}/runs/${runId}/payslips`, {}, `payslips-${month}.zip`);

// Self-service (any team member; Phase C builds the pages on these)
export interface MyPaySummary {
  hasProfile: boolean; designation?: string | null; joiningDate?: string | null; managerName?: string | null; bankName?: string | null; bankAccount?: string | null;
  pay?: null | {
    effectiveFrom: string; workerType: WorkerType; baseMonthlySalary: number; monthlyRetainer: number; allowances: Allowance[]; incentiveRules: IncentiveRule[];
    bonusTiers: BonusTier[]; claimRates: ClaimRate[]; eobiEnabled: boolean; pfEnabled: boolean; pfEmployeePct: number; withholdingPct: number;
  };
  advancesOutstanding?: number;
  /** People whose claims this person reviews as their manager, and how many of those claims are waiting. */
  reports: number; pendingClaims: number;
}
export interface MyPerf {
  on_time_pct: number | null; on_time_sample: number; reply_within_24h_pct: number | null; reply_sample: number;
  orders_handled: number; products_listed: number; sellers_onboarded: number; support_replies: number;
}
export interface MyEstimate {
  month: string; hasProfile: boolean; asOf?: string; metrics: Record<IncentiveMetric, number>; perf: MyPerf; pendingClaims?: number;
  estimate?: { workerType: WorkerType; daysWorked: number; daysInMonth: number; earnings: SlipItem[]; deductions: SlipItem[]; gross: number; totalDeductions: number; net: number };
}
export interface MyPayslipRow { runId: string; month: string; gross: number; totalDeductions: number; net: number; tax?: number; paid: boolean; paidAt: string | null }
export const apiMyPay = () => client.get<never, Res<MyPaySummary>>(`${BASE}/me`);
export const apiMyPayEstimate = () => client.get<never, Res<MyEstimate>>(`${BASE}/me/estimate`);
export const apiMyPayslips = () => client.get<never, Res<MyPayslipRow[]>>(`${BASE}/me/payslips`);
export const apiMyClaims = (p: Params = {}) => client.get<never, Res<Claim[]>>(`${BASE}/me/claims`, { params: clean(p) });
export const apiCreateMyClaim = (body: ClaimInput) => client.post<never, Res<Claim>>(`${BASE}/me/claims`, body);
export const apiUpdateMyClaim = (id: string, body: Partial<ClaimInput>) => client.patch<never, Res<Claim>>(`${BASE}/me/claims/${id}`, body);
export const apiDeleteMyClaim = (id: string) => client.delete<never, Res<{ deleted: boolean }>>(`${BASE}/me/claims/${id}`);
export const apiUploadClaimReceipt = (id: string, file: File) => {
  const fd = new FormData();
  fd.append('file', file);
  return client.post<never, Res<Claim>>(`${BASE}/me/claims/${id}/receipt`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
};
export const apiDownloadMyPayslip = (runId: string, month: string) => download(`${BASE}/me/payslips/${runId}`, {}, `payslip-${month}.pdf`);

export const RUN_STATUS_LABEL: Record<RunStatus, string> = { draft: 'Draft', submitted: 'Waiting approval', approved: 'Approved', paid: 'Paid', cancelled: 'Cancelled' };
export const prevMonth = () => {
  const d = new Date();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() - 1);
  return d.toISOString().slice(0, 7);
};

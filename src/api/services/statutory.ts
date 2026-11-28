import client from '../client';

type Res<T> = { success: boolean; data: T };
type Params = Record<string, string | number | boolean | undefined | null>;
const clean = (p: Params = {}) => Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== null && v !== ''));
const BASE = '/api/admin/statutory';

export type Authority = 'fbr_salary' | 'fbr_withholding' | 'eobi' | 'pf' | 'fbr_other';
export const AUTHORITIES: { value: Authority; label: string; short: string; account: string }[] = [
  { value: 'fbr_salary', label: 'FBR — income tax on salaries', short: 'FBR salary tax', account: '2220' },
  { value: 'fbr_withholding', label: 'FBR — withholding on contractor payments', short: 'FBR withholding', account: '2210' },
  { value: 'eobi', label: 'EOBI contributions', short: 'EOBI', account: '2230' },
  { value: 'pf', label: 'Provident fund', short: 'Provident fund', account: '2240' },
  { value: 'fbr_other', label: 'FBR — other withholding', short: 'FBR other', account: '2210' },
];
export const authorityShort = (a: string) => AUTHORITIES.find(x => x.value === a)?.short ?? a;

export type StatementStatus = 'pending' | 'submitted' | 'partially_paid' | 'paid' | 'void';
export const STATEMENT_STATUS_LABEL: Record<StatementStatus, string> = {
  pending: 'Not paid', submitted: 'Payment waiting approval', partially_paid: 'Partly paid', paid: 'Paid', void: 'Void',
};
export type DueState = 'paid' | 'void' | 'not_due' | 'due_soon' | 'overdue';
export type PaymentStatus = 'submitted' | 'approved' | 'rejected';

export interface StatementLine {
  adminId: string | null; name: string; workerType: 'employee' | 'contractor' | null; cnicLast4: string | null; ntnLast4: string | null; eobiNumber: string | null;
  taxableIncome: number | null; wageBase: number | null; employeeShare: number; employerShare: number; amount: number; description: string | null;
}
export interface StatutoryPaymentRecord {
  _id: string; psid: string | null; cprNumber: string; paymentDate: string; bankAccount: string; amount: number; penalty: number;
  receipt: { fileName: string; mimeType: string } | null; note: string | null; status: PaymentStatus; preparedBy: string; preparedByName?: string | null;
  submittedAt: string; approvedBy: string | null; approvedByName?: string | null; approvedAt: string | null; rejectReason: string | null; journalId: string | null;
}
export interface Totals { amount: number; paid: number; pending: number; penalties: number; remaining: number; unclaimed: number }
export interface Statement {
  _id: string; authority: Authority; authorityLabel: string; liabilityAccount: string; month: string; taxYear: string; dueDate: string;
  origin: 'payroll_run' | 'manual'; runId: string | null; title: string | null; lines?: StatementLine[]; amount: number; ledgerAccrued: number | null;
  ledgerDifference: number | null; accrualJournalId: string | null; status: StatementStatus; payments: StatutoryPaymentRecord[]; totals: Totals; dueState: DueState;
  notes: string | null; canSeeFullIds?: boolean; history?: { at: string; by: string; action: string; note?: string | null }[];
}
export interface StatementList { items: Statement[]; total: number; page: number; limit: number; upcoming: Statement[] }

export interface StatutorySettings { dueDays: Record<Authority, number>; remindersEnabled: boolean; recipients: string[]; note: string }
export type Aging = 'not_due' | 'overdue_0_30' | 'overdue_31_60' | 'overdue_60_plus';
export const AGING_LABEL: Record<Aging, string> = { not_due: 'Not yet due', overdue_0_30: '1–30 days late', overdue_31_60: '31–60 days late', overdue_60_plus: '60+ days late' };
export interface Overview {
  byAuthority: {
    authority: Authority; label: string; account: string; accrued: number; paid: number; outstanding: number; aging: Record<Aging, number>;
    months: { id: string; month: string; accrued: number; paid: number; outstanding: number; dueDate: string; status: StatementStatus; aging: Aging | null }[];
  }[];
  reconciliation: { account: string; name: string; ledgerBalance: number; statementsOutstanding: number; difference: number; matches: boolean }[];
}

export const apiStatements = (p: Params = {}) => client.get<never, Res<StatementList>>(BASE, { params: clean(p) });
export const apiStatement = (id: string) => client.get<never, Res<Statement>>(`${BASE}/${id}`);
export const apiCreateStatement = (body: { authority: Authority; month: string; liabilityAccount?: string; title?: string; notes?: string; lines: { name: string; cnic?: string; ntn?: string; taxableIncome?: number | null; amount: number; description?: string }[] }) =>
  client.post<never, Res<Statement>>(BASE, body);
export const apiVoidStatement = (id: string, reason?: string) => client.post<never, Res<Statement>>(`${BASE}/${id}/void`, { reason });
export const apiGenerateStatements = () => client.post<never, Res<{ created: number }>>(`${BASE}/generate`, {});
export const apiRecordStatutoryPayment = (id: string, body: { psid?: string; cprNumber: string; paymentDate: string; bankAccount: string; amount: number; penalty?: number; note?: string }) =>
  client.post<never, Res<Statement>>(`${BASE}/${id}/payments`, body);
export const apiUploadStatutoryReceipt = (id: string, paymentId: string, file: File) => {
  const fd = new FormData();
  fd.append('file', file);
  return client.post<never, Res<Statement>>(`${BASE}/${id}/payments/${paymentId}/receipt`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
};
export const apiStatutoryReceiptUrl = (id: string, paymentId: string) => client.get<never, Res<{ url: string; fileName: string }>>(`${BASE}/${id}/payments/${paymentId}/receipt`);
export const apiRemoveStatutoryPayment = (id: string, paymentId: string) => client.delete<never, Res<Statement>>(`${BASE}/${id}/payments/${paymentId}`);
export const apiApproveStatutoryPayment = (id: string, paymentId: string) => client.post<never, Res<Statement>>(`${BASE}/${id}/payments/${paymentId}/approve`, {});
export const apiRejectStatutoryPayment = (id: string, paymentId: string, reason?: string) => client.post<never, Res<Statement>>(`${BASE}/${id}/payments/${paymentId}/reject`, { reason });
export const apiStatutoryOverview = () => client.get<never, Res<Overview>>(`${BASE}/overview`);
export const apiStatutorySettings = () => client.get<never, Res<StatutorySettings>>(`${BASE}/settings`);
export const apiSaveStatutorySettings = (body: { dueDays?: Partial<Record<Authority, number>>; remindersEnabled?: boolean }) => client.put<never, Res<StatutorySettings>>(`${BASE}/settings`, body);

async function download(url: string, params: Params, fileName: string) {
  const blob = await client.get<never, Blob>(url, { params: clean(params), responseType: 'blob' } as never);
  const href = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = href;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
}
export type FilingKind = 'salary-tax' | 'contractor-withholding' | 'eobi';
export const FILING_KINDS: { value: FilingKind; label: string; hint: string }[] = [
  { value: 'salary-tax', label: 'Salary tax statement', hint: 'Employee-wise tax deducted, for the Section 149 statement on IRIS' },
  { value: 'contractor-withholding', label: 'Contractor withholding', hint: 'Tax withheld from contractor payments' },
  { value: 'eobi', label: 'EOBI contribution list', hint: 'Employee and employer shares with EOBI numbers' },
];
export const apiStatutoryExport = (kind: FilingKind, period: string, format: 'csv' | 'xlsx' | 'pdf', full: boolean) =>
  download(`${BASE}/exports/${kind}`, { period, format, full: full ? 1 : undefined }, `edudeen-${kind}-${period}${full ? '' : '-masked'}.${format}`);
export const apiSalaryCertificate = (adminId: string, taxYear: string) => download(`${BASE}/certificate/${adminId}`, { taxYear }, `salary-certificate-${taxYear}.pdf`);

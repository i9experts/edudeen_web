import { clsx } from 'clsx';
import { COD_LINE_LABEL, INVOICE_LINE_LABEL, type CodLineStatus, type InvoiceLineStatus, type RemittanceStatus } from '@/api/services/settlements';

const REM_STYLE: Record<RemittanceStatus, string> = {
  draft: 'bg-mist text-graphite', submitted: 'bg-warning-bg text-warning-text', approved: 'bg-success-bg text-success-text', void: 'bg-error-bg text-error',
};
const REM_LABEL: Record<RemittanceStatus, string> = { draft: 'Draft', submitted: 'Waiting approval', approved: 'Approved', void: 'Discarded' };

export function RemittanceStatusPill({ status }: { status: RemittanceStatus }) {
  return <span className={clsx('inline-flex rounded-full px-2 py-0.5 text-[11.5px] font-semibold whitespace-nowrap', REM_STYLE[status])}>{REM_LABEL[status]}</span>;
}

const LINE_STYLE: Record<CodLineStatus, string> = {
  matched: 'bg-success-bg text-success-text', short: 'bg-warning-bg text-warning-text', over: 'bg-info-bg text-info-text', unknown: 'bg-mist text-graphite', duplicate: 'bg-error-bg text-error',
};

export function LineStatusPill({ status }: { status: CodLineStatus }) {
  return <span className={clsx('inline-flex rounded-full px-2 py-0.5 text-[11.5px] font-semibold whitespace-nowrap', LINE_STYLE[status])}>{COD_LINE_LABEL[status]}</span>;
}

const INV_LINE_STYLE: Record<InvoiceLineStatus, string> = { matched: 'bg-success-bg text-success-text', unknown: 'bg-mist text-graphite', duplicate: 'bg-error-bg text-error' };

export function InvoiceLineStatusPill({ status }: { status: InvoiceLineStatus }) {
  return <span className={clsx('inline-flex rounded-full px-2 py-0.5 text-[11.5px] font-semibold whitespace-nowrap', INV_LINE_STYLE[status])}>{INVOICE_LINE_LABEL[status]}</span>;
}

const PAY_STYLE = { unpaid: 'bg-mist text-graphite', pending: 'bg-warning-bg text-warning-text', paid: 'bg-success-bg text-success-text' } as const;
const PAY_LABEL = { unpaid: 'Unpaid', pending: 'Payment waiting approval', paid: 'Paid' } as const;

export function PaymentStatusPill({ status }: { status: keyof typeof PAY_LABEL }) {
  return <span className={clsx('inline-flex rounded-full px-2 py-0.5 text-[11.5px] font-semibold whitespace-nowrap', PAY_STYLE[status])}>{PAY_LABEL[status]}</span>;
}

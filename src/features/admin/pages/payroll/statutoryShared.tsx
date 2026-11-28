import { STATEMENT_STATUS_LABEL, type DueState, type StatementStatus } from '@/api/services/statutory';
import { Pill } from './payrollShared';

const STATUS_TONE: Record<StatementStatus, 'muted' | 'warn' | 'good' | 'bad' | 'info'> = {
  pending: 'muted', submitted: 'warn', partially_paid: 'info', paid: 'good', void: 'bad',
};
export function StatementStatusPill({ status }: { status: StatementStatus }) {
  return <Pill tone={STATUS_TONE[status]}>{STATEMENT_STATUS_LABEL[status]}</Pill>;
}

export function DuePill({ state, days }: { state: DueState; days?: number | null }) {
  if (state === 'overdue') return <Pill tone="bad">Overdue</Pill>;
  if (state === 'due_soon') return <Pill tone="warn">{days != null && days >= 0 ? (days === 0 ? 'Due today' : `Due in ${days} day${days === 1 ? '' : 's'}`) : 'Due soon'}</Pill>;
  return null;
}

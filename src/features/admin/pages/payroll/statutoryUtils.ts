import { useAdminAccess } from '@/hooks/admin/useAdminAccess';

/** Tax & EOBI payments are run by payroll OR accounting staff (the server checks the same rights). */
export function useStatutoryRights() {
  const { can, isOwner, me } = useAdminAccess();
  return {
    canView: can(['payroll.view', 'accounting.view', 'payroll.prepare', 'accounting.prepare', 'payroll.approve', 'accounting.approve']),
    canPrepare: can(['payroll.prepare', 'accounting.prepare']),
    canApprove: can(['payroll.approve', 'accounting.approve']),
    canFullIds: can('payroll.approve'),
    isOwner,
    myId: me?._id ?? null,
  };
}

/** Whole days from today (UTC date) to the due date; negative = overdue. */
export function daysUntil(due: string): number {
  const d = new Date(due);
  const now = new Date();
  return Math.round((Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())) / 86_400_000);
}

export const monthLabel = (m: string) => {
  const [y, mo] = m.split('-').map(Number);
  return new Date(Date.UTC(y, mo - 1, 1)).toLocaleString('en-GB', { month: 'short', year: 'numeric', timeZone: 'UTC' });
};

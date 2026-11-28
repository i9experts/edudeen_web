import { useEffect, useState } from 'react';
import { useAdminAccess } from '@/hooks/admin/useAdminAccess';
import { apiPayProfiles, type ProfileRow } from '@/api/services/payroll';

export function usePayRights() {
  const { can, isOwner, me } = useAdminAccess();
  return {
    canView: can('payroll.view'), canPrepare: can('payroll.prepare'), canApprove: can('payroll.approve'),
    canDecideClaims: can(['claims.approve', 'payroll.approve']), isOwner, myId: me?._id ?? null,
  };
}

/** Everyone with an admin-panel account (for pickers). Loaded once per page. */
export function usePeople(enabled = true) {
  const [rows, setRows] = useState<ProfileRow[] | null>(null);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    apiPayProfiles().then(r => { if (alive) setRows(r.data); }).catch(() => { if (alive) setRows([]); });
    return () => { alive = false; };
  }, [enabled]);
  return rows;
}

export const personName = (p: { name?: string | null; email?: string | null; adminId?: string }) => p.name || p.email || p.adminId || '—';

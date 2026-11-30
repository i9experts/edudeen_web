import { useEffect, useSyncExternalStore } from 'react';
import { useAdminAccess } from '@/hooks/admin/useAdminAccess';
import { apiAcctAccounts, type Account } from '@/api/services/accounting';

export const errMsg = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

/** Shared chart of accounts (loaded once per page visit; `reloadAccounts` after edits). */
let accounts: Account[] | null = null;
let loading: Promise<void> | null = null;
const subs = new Set<() => void>();
export function reloadAccounts() {
  loading = apiAcctAccounts().then(r => { accounts = r.data; }).catch(() => { accounts = accounts ?? []; }).finally(() => { loading = null; subs.forEach(s => s()); });
  return loading;
}
export function useAccounts(): Account[] | null {
  const list = useSyncExternalStore(cb => { subs.add(cb); return () => { subs.delete(cb); }; }, () => accounts);
  useEffect(() => { if (!accounts && !loading) void reloadAccounts(); }, []);
  return list;
}
export const accountLabel = (list: Account[] | null, code: string) => {
  const a = list?.find(x => x.code === code);
  return a ? `${a.code} · ${a.name}` : code;
};

export function useAcctRights() {
  const { can, isOwner, me } = useAdminAccess();
  return { canPrepare: can('accounting.prepare'), canApprove: can('accounting.approve'), isOwner, myId: me?._id ?? null };
}


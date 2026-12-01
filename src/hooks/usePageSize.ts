import { useCallback, useState } from 'react';

/** Rows-per-page choices for admin lists. */
export const PAGE_SIZE_OPTIONS = [25, 50, 100] as const;
export const DEFAULT_PAGE_SIZE = PAGE_SIZE_OPTIONS[0];

const storageKey = (scope: string) => `edudeen:pageSize:${scope}`;

function read(scope: string): number {
  try {
    const n = Number(localStorage.getItem(storageKey(scope)));
    return (PAGE_SIZE_OPTIONS as readonly number[]).includes(n) ? n : DEFAULT_PAGE_SIZE;
  } catch {
    return DEFAULT_PAGE_SIZE;
  }
}

/**
 * How many rows a list shows per page (25, 50 or 100), remembered per list on this browser. `scope` names the list
 * (e.g. 'admin.orders'). The caller resets its page to 1 when the size changes.
 */
export function usePageSize(scope: string): [number, (n: number) => void] {
  const [size, setSize] = useState(() => read(scope));
  const set = useCallback((n: number) => {
    if (!(PAGE_SIZE_OPTIONS as readonly number[]).includes(n)) return;
    setSize(n);
    try { localStorage.setItem(storageKey(scope), String(n)); } catch { /* private mode: still applies this visit */ }
  }, [scope]);
  return [size, set];
}

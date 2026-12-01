import { useCallback, useMemo, useRef, useState } from 'react';
import { usePageSize } from './usePageSize';

/**
 * Pages a list that is already fully loaded in the browser (25 / 50 / 100 rows per page, remembered per list).
 * Put `ref={anchor}` on the list's container: changing page scrolls back to its top. Pass the active filters as
 * `resetKey` (any string) and a filter change starts again at page 1; a page past the end (the list got shorter)
 * shows the last page.
 */
export function usePagedList<T>(items: readonly T[], scope: string, resetKey = '') {
  const [perPage, setSize] = usePageSize(scope);
  const [wanted, setWanted] = useState(1);
  // New filters → page 1 (adjusting state while rendering, React's pattern for state derived from props).
  const [seenKey, setSeenKey] = useState(resetKey);
  if (seenKey !== resetKey) { setSeenKey(resetKey); setWanted(1); }
  const topEl = useRef<HTMLElement | null>(null);
  /** Callback ref for the list's container (a function, so the returned object holds no ref). */
  const anchor = useCallback((el: HTMLElement | null) => { topEl.current = el; }, []);
  const pages = Math.max(1, Math.ceil(items.length / perPage));
  const page = Math.min(wanted, pages);
  const pageItems = useMemo(() => items.slice((page - 1) * perPage, page * perPage), [items, page, perPage]);

  const scrollUp = () => {
    const el = topEl.current;
    if (el && el.getBoundingClientRect().top < 0) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const goTo = useCallback((p: number) => { setWanted(p); scrollUp(); }, []);
  const setPerPage = useCallback((n: number) => { setSize(n); setWanted(1); scrollUp(); }, [setSize]);

  return {
    page, setPage: setWanted, perPage, pageItems, anchor,
    /** Props for <ListFooter />. */
    footer: { page, total: items.length, perPage, onPageChange: goTo, onPerPageChange: setPerPage },
  };
}

import { useEffect, useState } from 'react';
import { apiGetFilterCounts, type FilterCounts } from '@/api/services/marketplace';

/**
 * Option counts for the filters drawer. Fetched only while the drawer is open (and re-fetched when the
 * category / class / search / type change). Any failure = null = the drawer simply shows no numbers.
 */
export function useFilterCounts(
  enabled: boolean,
  p: { categoryId?: string; classValue?: string; q?: string; productType?: 'physical' | 'digital' },
): FilterCounts | null {
  const [counts, setCounts] = useState<FilterCounts | null>(null);
  const { categoryId, classValue, q, productType } = p;
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    apiGetFilterCounts({ categoryId, classValue, q, productType })
      .then(res => { if (!cancelled) setCounts(res?.data ?? null); })
      .catch(() => { if (!cancelled) setCounts(null); });
    return () => { cancelled = true; };
  }, [enabled, categoryId, classValue, q, productType]);
  return counts;
}

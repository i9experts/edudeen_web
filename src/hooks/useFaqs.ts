import { useState, useEffect, useCallback, useRef } from 'react';
import { apiGetActiveFaqs, apiSearchFaqs, apiGetFaqCategories, type Faq } from '@/api/services/faq';

/** Typing waits this long before the search runs (one request per pause, not per key). */
const SEARCH_DELAY_MS = 300;

export function useFaqs(category?: string, query?: string) {
  const [faqs, setFaqs] = useState<Faq[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const seq = useRef(0);

  const run = useCallback((q: string) => {
    const mine = ++seq.current;
    setLoading(true);
    setError('');
    const req = q ? apiSearchFaqs(q) : apiGetActiveFaqs(category);
    return req
      .then(res => { if (mine === seq.current) setFaqs(res.data ?? []); })
      .catch((err: unknown) => { if (mine === seq.current) setError(err instanceof Error ? err.message : 'Failed to load FAQs.'); })
      .finally(() => { if (mine === seq.current) setLoading(false); });
  }, [category]);

  const q = query?.trim() ?? '';
  useEffect(() => {
    // A newer answer always wins: an older, slower reply can no longer overwrite it.
    const t = setTimeout(() => { void run(q); }, q ? SEARCH_DELAY_MS : 0);
    return () => clearTimeout(t);
  }, [run, q]);

  const refetch = useCallback(() => run(q), [run, q]);

  return { faqs, loading, error, refetch };
}

export function useFaqCategories() {
  const [categories, setCategories] = useState<string[]>([]);

  useEffect(() => {
    let cancelled = false;
    apiGetFaqCategories()
      .then(res => { if (!cancelled) setCategories(res.data ?? []); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  return categories;
}

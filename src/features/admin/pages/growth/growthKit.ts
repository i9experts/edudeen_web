import { useCallback, useEffect, useRef, useState } from 'react';
import { COLORS } from '@/constants/tokens';

/** Brand single hue for magnitude (bars, lines, heatmap), and the quiet ink for context. */
export const HUE = COLORS.orange;
export const QUIET = COLORS.slate;

/**
 * Validated categorical slots (light surface) for series that ARE the subject, assigned in this fixed order,
 * never cycled: blue, orange, aqua, yellow, magenta, green. Adjacent pairs pass the colour-blind checks.
 */
export const SERIES = ['#257de0', '#f47230', '#00b894', '#f2a600', '#ee7fac', '#008a17'] as const;

/**
 * Loads data for a tab; reloads when `deps` change or `reload()` is called. The previous data stays on screen
 * while a new request runs (`loading` says so).
 */
export function useLoad<T>(fn: () => Promise<{ data: T }>, deps: unknown[]) {
  const key = JSON.stringify(deps);
  const fnRef = useRef(fn);
  useEffect(() => { fnRef.current = fn; });
  const [tick, setTick] = useState(0);
  const [res, setRes] = useState<{ for: string; data: T | null; error: string }>({ for: '', data: null, error: '' });
  const want = `${key}#${tick}`;
  useEffect(() => {
    let live = true;
    fnRef.current()
      .then(r => { if (live) setRes({ for: want, data: r.data, error: '' }); })
      .catch((e: unknown) => { if (live) setRes(prev => ({ for: want, data: prev.data, error: e instanceof Error ? e.message : 'Could not load' })); });
    return () => { live = false; };
  }, [want]);
  const reload = useCallback(() => setTick(t => t + 1), []);
  const setData = useCallback((d: T) => setRes(r => ({ ...r, data: d })), []);
  return { data: res.data, error: res.for === want ? res.error : '', loading: res.for !== want, reload, setData };
}

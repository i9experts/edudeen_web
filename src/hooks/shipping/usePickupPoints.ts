import { useState, useEffect, useCallback } from 'react';
import { apiGetPickupCities, apiGetPickupPoints, type PickupCity, type PickupPoint } from '@/api/services/pickupPoints';

/** Cities that have pickup points (one quiet request per mount; a failure just means "none", checkout carries on). */
export function usePickupCities(enabled = true) {
  const [state, setState] = useState<{ cities: PickupCity[]; done: boolean }>({ cities: [], done: false });
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    apiGetPickupCities()
      .then(res => { if (!cancelled) setState({ cities: res.data ?? [], done: true }); })
      .catch(() => { if (!cancelled) setState({ cities: [], done: true }); });
    return () => { cancelled = true; };
  }, [enabled]);
  return { cities: state.cities, loading: enabled && !state.done };
}

/**
 * Active pickup points in one city. Pass a blank city (or enabled=false) to skip the call.
 * A failed request is quiet: pickup is an extra choice, so checkout just carries on with home delivery.
 * `loading` is true from the very first render that has a city (before the request even starts), so a caller
 * that waits on it can never act on "no points" that really means "not asked yet".
 */
export function usePickupPoints(city: string | null | undefined, enabled = true) {
  const key = (city ?? '').trim();
  const [reloadKey, setReloadKey] = useState(0);
  const askKey = `${key}#${reloadKey}`;
  const [result, setResult] = useState<{ askKey: string; points: PickupPoint[]; error: string } | null>(null);
  const refetch = useCallback(() => setReloadKey(k => k + 1), []);

  useEffect(() => {
    if (!enabled || !key) return;
    let cancelled = false;
    apiGetPickupPoints({ city: key })
      .then(res => { if (!cancelled) setResult({ askKey, points: res.data ?? [], error: '' }); })
      .catch((err: unknown) => {
        if (!cancelled) setResult({ askKey, points: [], error: err instanceof Error ? err.message : 'Could not load pickup points.' });
      });
    return () => { cancelled = true; };
  }, [askKey, key, enabled]);

  const active = enabled && !!key;
  const current = active && result?.askKey === askKey ? result : null;
  return {
    points: current?.points ?? [],
    loading: active && !current,
    error: current?.error ?? '',
    refetch,
  };
}

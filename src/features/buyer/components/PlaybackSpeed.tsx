import { useCallback, useState } from 'react';
import { clsx } from 'clsx';

/** Speeds offered. The API credits watch time up to 2x the clock, so 2x is the ceiling (keep in step with `PLAY_MAX_SPEED`). */
export const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5, 2] as const;
const KEY = 'edudeen.playbackRate';

const readRate = (): number => {
  try {
    const n = Number(localStorage.getItem(KEY));
    return (PLAYBACK_RATES as readonly number[]).includes(n) ? n : 1;
  } catch { return 1; }
};

/** The learner's speed, remembered on this device for every lesson. */
export function usePlaybackRate() {
  const [rate, setRateState] = useState<number>(readRate);
  const setRate = useCallback((r: number) => {
    setRateState(r);
    try { localStorage.setItem(KEY, String(r)); } catch { /* private mode: still works for this page */ }
  }, []);
  return [rate, setRate] as const;
}

/** Row of speed buttons under a video / voice player. */
export function PlaybackSpeed({ rate, onChange, className }: { rate: number; onChange: (r: number) => void; className?: string }) {
  return (
    <div role="group" aria-label="Playback speed" className={clsx('flex items-center gap-1.5 flex-wrap', className)}>
      <span className="text-[12.5px] text-slate me-1">Speed</span>
      {PLAYBACK_RATES.map(r => (
        <button key={r} type="button" aria-pressed={rate === r} onClick={() => onChange(r)}
          className={clsx('rounded-full border px-2.5 py-1 text-[12.5px] font-semibold cursor-pointer tabular-nums min-h-[32px]',
            rate === r ? 'border-brand-royal bg-brand-royal text-white' : 'border-bone bg-white text-charcoal hover:bg-fog')}>
          <bdi>{r}x</bdi>
        </button>
      ))}
    </div>
  );
}

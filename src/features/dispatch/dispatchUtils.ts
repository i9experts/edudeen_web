// Pure helpers for the seller alarm and the Dispatch board (no React, no browser APIs): tested by scripts/test-dispatch.mjs.

export interface QueueJob { id: string; status: string; createdAt: string }

/** Jobs that must ring: not accepted yet, oldest first. */
export function alarmQueue<T extends QueueJob>(jobs: T[]): T[] {
  return jobs.filter((j) => j.status === 'new').sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
}

/** "12 min", "1 h 05 min", "2 d 3 h"; negative values are clamped to 0. */
export function fmtDuration(ms: number): string {
  const min = Math.max(0, Math.floor(ms / 60_000));
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 48) return `${h} h ${String(min % 60).padStart(2, '0')} min`;
  return `${Math.floor(h / 24)} d ${h % 24} h`;
}

/** Countdown text and state for a promised ready time. */
export function readyCountdown(readyBy: string | null, now: number): { text: string; late: boolean } | null {
  if (!readyBy) return null;
  const diff = new Date(readyBy).getTime() - now;
  return diff >= 0 ? { text: `ready in ${fmtDuration(diff)}`, late: false } : { text: `${fmtDuration(-diff)} late`, late: true };
}

/** Minutes since an ISO time. */
export function minutesSince(iso: string, now: number): number {
  return Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60_000));
}

/** Board column for a status (matches the server's boardColumn). */
export function columnOf(status: string): 'new' | 'preparing' | 'ready' | 'problem' | 'done' {
  if (status === 'new') return 'new';
  if (status === 'acknowledged' || status === 'preparing') return 'preparing';
  if (status === 'ready') return 'ready';
  if (status === 'cannot_fulfil') return 'problem';
  return 'done';
}

/** Title shown in the browser tab while orders wait (blinks between this and the page title). */
export function waitingTitle(count: number): string {
  return count > 0 ? `(${count}) New order${count === 1 ? '' : 's'}!` : '';
}

/** Value for <input type="datetime-local"> (local time) N minutes from now. */
export function localInputValue(date: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}T${p(date.getHours())}:${p(date.getMinutes())}`;
}

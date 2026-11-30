// Pure helpers for the "My pay" self-service page (no imports, so scripts/test-my-pay.mjs can run them in Node).
// They mirror the server's payroll rules (edudeen_api src/payroll/payroll.util.ts: incentiveAmount / bonusesFor)
// to show progress; the payslip itself is always computed on the server.

export interface RuleLike { metric: string; rate: number; unit?: 'per_unit' | 'percent'; minThreshold?: number | null; cap?: number | null; label?: string | null }
export interface TierLike { metric: string; threshold: number; bonus: number; minSample?: number | null; label?: string | null }
export interface PerfLike {
  on_time_pct: number | null; on_time_sample: number; reply_within_24h_pct: number | null; reply_sample: number;
  orders_handled: number; products_listed: number; sellers_onboarded: number; support_replies: number;
}

const r2 = (n: number) => Math.round((n + Number.EPSILON) * 100) / 100;

/** Same rule as the server: nothing below the threshold; at/above it every unit pays; the cap limits the amount. */
export function incentiveFor(rule: RuleLike, value: number): number {
  const v = Math.max(0, value || 0);
  if (rule.minThreshold && v < rule.minThreshold) return 0;
  let amount = rule.unit === 'percent' ? (rule.rate / 100) * v : rule.rate * v;
  if (rule.cap != null && rule.cap >= 0) amount = Math.min(amount, rule.cap);
  return r2(Math.max(0, amount));
}

export interface IncentiveProgress {
  metric: string; label: string; count: number; amount: number;
  /** Units still needed to reach the minimum (0 = reached / no minimum). */
  toThreshold: number;
  capReached: boolean;
  /** 0..100 toward the threshold (before it) or toward the cap (after it); null when neither applies. */
  progressPct: number | null;
}

export function incentiveProgress(rules: RuleLike[], counts: Record<string, number>, labelOf: (metric: string) => string): IncentiveProgress[] {
  return rules.map((rule) => {
    const count = Math.max(0, counts[rule.metric] ?? 0);
    const amount = incentiveFor(rule, count);
    const toThreshold = rule.minThreshold && count < rule.minThreshold ? r2(rule.minThreshold - count) : 0;
    const uncapped = rule.unit === 'percent' ? (rule.rate / 100) * count : rule.rate * count;
    const capReached = rule.cap != null && rule.cap >= 0 && uncapped >= rule.cap && toThreshold === 0;
    let progressPct: number | null = null;
    if (toThreshold > 0 && rule.minThreshold) progressPct = Math.min(100, Math.round((count / rule.minThreshold) * 100));
    else if (rule.cap != null && rule.cap > 0) progressPct = Math.min(100, Math.round((amount / rule.cap) * 100));
    return { metric: rule.metric, label: rule.label || labelOf(rule.metric), count: r2(count), amount, toThreshold, capReached, progressPct };
  });
}

export interface BonusProgress {
  metric: string; label: string; value: number | null; sample: number | null; minSample: number | null;
  /** Highest tier reached (that pays), or null. */
  reached: { threshold: number; bonus: number } | null;
  /** The next tier above the current value, or null when the top is reached. */
  next: { threshold: number; bonus: number } | null;
  /** 0..100 toward `next` (100 when the top tier is reached). */
  progressPct: number;
  /** A % tier needs more orders/replies before it can pay. */
  needsSample: boolean;
}

/** One row per bonus metric used in the tiers: what is reached now and how far to the next tier (tiers are a ladder). */
export function bonusProgress(tiers: TierLike[], perf: PerfLike, labelOf: (metric: string) => string): BonusProgress[] {
  const metrics = [...new Set(tiers.map((t) => t.metric))];
  return metrics.map((metric) => {
    const ladder = tiers.filter((t) => t.metric === metric).sort((a, b) => a.threshold - b.threshold || a.bonus - b.bonus);
    const isPct = metric === 'on_time_pct' || metric === 'reply_within_24h_pct';
    const value = isPct ? (metric === 'on_time_pct' ? perf.on_time_pct : perf.reply_within_24h_pct) : ((perf as unknown as Record<string, number>)[metric] ?? 0);
    const sample = isPct ? (metric === 'on_time_pct' ? perf.on_time_sample : perf.reply_sample) : null;
    const minSample = isPct ? Math.max(0, ...ladder.map((t) => t.minSample ?? 0)) || null : null;
    const sampleOk = (t: TierLike) => !t.minSample || (sample ?? Number.MAX_SAFE_INTEGER) >= t.minSample;
    const reachedTier = value == null ? null : [...ladder].reverse().find((t) => value >= t.threshold && sampleOk(t)) ?? null;
    const nextTier = ladder.find((t) => value == null || value < t.threshold) ?? null;
    const base = reachedTier?.threshold ?? 0;
    const progressPct = !nextTier ? 100 : value == null ? 0 : Math.max(0, Math.min(100, Math.round(((value - base) / Math.max(1e-9, nextTier.threshold - base)) * 100)));
    const needsSample = isPct && value != null && ladder.some((t) => value >= t.threshold && !sampleOk(t));
    return {
      metric, label: labelOf(metric), value: value == null ? null : r2(value), sample, minSample,
      reached: reachedTier ? { threshold: reachedTier.threshold, bonus: reachedTier.bonus } : null,
      next: nextTier ? { threshold: nextTier.threshold, bonus: nextTier.bonus } : null,
      progressPct, needsSample,
    };
  });
}

/** Year-to-date totals from payslip rows (tax year July..June; month = 'YYYY-MM'). */
export function taxYearOfMonth(month: string): string {
  const [y, m] = month.split('-').map(Number);
  const start = m >= 7 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, '0')}`;
}

export function ytdTotals(slips: { month: string; gross: number; totalDeductions: number; net: number; tax?: number | null }[], taxYear: string) {
  const rows = slips.filter((s) => taxYearOfMonth(s.month) === taxYear);
  const sum = (k: 'gross' | 'totalDeductions' | 'net') => r2(rows.reduce((s, x) => s + (x[k] || 0), 0));
  return { months: rows.length, gross: sum('gross'), deductions: sum('totalDeductions'), net: sum('net'), tax: r2(rows.reduce((s, x) => s + (x.tax || 0), 0)) };
}

/** Claim amount preview: quantity x configured rate when a rate exists, else the typed amount. */
export function claimPreview(type: string, rates: { type: string; rate: number }[], quantity: number | null, amount: number | null): { amount: number; usesRate: boolean; rate: number | null } {
  const rate = rates.find((r) => r.type === type)?.rate ?? null;
  if (rate != null && quantity != null && quantity > 0) return { amount: r2(rate * quantity), usesRate: true, rate };
  return { amount: r2(Math.max(0, amount ?? 0)), usesRate: false, rate };
}

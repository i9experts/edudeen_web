// Run: npm run test:rules
import assert from 'node:assert/strict';
import { incentiveFor, incentiveProgress, bonusProgress, taxYearOfMonth, ytdTotals, claimPreview } from '../src/features/admin/pages/payroll/myPayUtils.ts';

let n = 0;
const t = (name, fn) => { fn(); n += 1; console.log('ok  ', name); };
const label = (m) => `L:${m}`;
const perf = (o = {}) => ({ on_time_pct: null, on_time_sample: 0, reply_within_24h_pct: null, reply_sample: 0, orders_handled: 0, products_listed: 0, sellers_onboarded: 0, support_replies: 0, ...o });

t('incentive: threshold, per unit, percent and cap match the server rule', () => {
  assert.equal(incentiveFor({ metric: 'products_listed', rate: 50, minThreshold: 10 }, 9), 0);
  assert.equal(incentiveFor({ metric: 'products_listed', rate: 50, minThreshold: 10 }, 10), 500);
  assert.equal(incentiveFor({ metric: 'managed_store_commission', rate: 5, unit: 'percent' }, 20000), 1000);
  assert.equal(incentiveFor({ metric: 'products_listed', rate: 50, cap: 2000 }, 100), 2000);
});

t('incentive progress: toward the minimum, then toward the cap', () => {
  const [below, capped] = incentiveProgress([
    { metric: 'products_listed', rate: 50, minThreshold: 20 },
    { metric: 'shipments_handled', rate: 30, cap: 600 },
  ], { products_listed: 5, shipments_handled: 25 }, label);
  assert.equal(below.amount, 0); assert.equal(below.toThreshold, 15); assert.equal(below.progressPct, 25); assert.equal(below.label, 'L:products_listed');
  assert.equal(capped.amount, 600); assert.equal(capped.capReached, true); assert.equal(capped.progressPct, 100);
});

t('bonus ladder: highest reached tier, next tier and progress between them', () => {
  const tiers = [
    { metric: 'orders_handled', threshold: 50, bonus: 1000 },
    { metric: 'orders_handled', threshold: 100, bonus: 2500 },
  ];
  const [p] = bonusProgress(tiers, perf({ orders_handled: 75 }), label);
  assert.deepEqual(p.reached, { threshold: 50, bonus: 1000 });
  assert.deepEqual(p.next, { threshold: 100, bonus: 2500 });
  assert.equal(p.progressPct, 50);
  const [top] = bonusProgress(tiers, perf({ orders_handled: 140 }), label);
  assert.equal(top.next, null); assert.equal(top.progressPct, 100);
});

t('bonus %: a tier needs its minimum sample before it pays', () => {
  const tiers = [{ metric: 'on_time_pct', threshold: 95, bonus: 3000, minSample: 20 }];
  const [few] = bonusProgress(tiers, perf({ on_time_pct: 98, on_time_sample: 5 }), label);
  assert.equal(few.reached, null); assert.equal(few.needsSample, true);
  const [enough] = bonusProgress(tiers, perf({ on_time_pct: 98, on_time_sample: 25 }), label);
  assert.deepEqual(enough.reached, { threshold: 95, bonus: 3000 }); assert.equal(enough.needsSample, false);
  const [none] = bonusProgress(tiers, perf(), label);
  assert.equal(none.value, null); assert.equal(none.progressPct, 0);
});

t('tax year runs July..June', () => {
  assert.equal(taxYearOfMonth('2026-07'), '2026-27');
  assert.equal(taxYearOfMonth('2027-06'), '2026-27');
  assert.equal(taxYearOfMonth('2026-06'), '2025-26');
  assert.equal(taxYearOfMonth('2099-12'), '2099-00');
});

t('YTD totals only count the tax year asked for', () => {
  const y = ytdTotals([
    { month: '2026-06', gross: 999, totalDeductions: 9, net: 990 },
    { month: '2026-07', gross: 100, totalDeductions: 10, net: 90, tax: 5 },
    { month: '2026-08', gross: 200.005, totalDeductions: 20, net: 180.005, tax: 7 },
  ], '2026-27');
  assert.deepEqual(y, { months: 2, gross: 300.01, deductions: 30, net: 270.01, tax: 12 });
});

t('claim preview uses quantity x rate when a rate is set', () => {
  assert.deepEqual(claimPreview('visit', [{ type: 'visit', rate: 500 }], 3, null), { amount: 1500, usesRate: true, rate: 500 });
  assert.deepEqual(claimPreview('petrol', [{ type: 'visit', rate: 500 }], null, 1234.5), { amount: 1234.5, usesRate: false, rate: null });
  assert.equal(claimPreview('lunch', [], null, -5).amount, 0);
});

console.log(`${n} passed`);

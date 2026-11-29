// Run: npm run test:rules
import assert from 'node:assert/strict';
import { payMethodsFor, creditNote, sellerPayChip, dueText, parseCreditLimit, fmtAmount } from '../src/features/dispatch/sellerPayUtils.ts';

let n = 0;
const t = (name, fn) => { fn(); n += 1; console.log('ok  ', name); };
const NOW = Date.parse('2026-11-29T09:00:00.000Z');

t('methods: cash only with a rider; Connect-settled stays on the wallet', () => {
  assert.deepEqual(payMethodsFor('rider'), ['wallet', 'credit', 'cash', 'bank_transfer', 'online']);
  assert.deepEqual(payMethodsFor('courier'), ['wallet', 'credit', 'bank_transfer', 'online']);
  assert.deepEqual(payMethodsFor('rider', true), ['wallet']);
});

t('amounts', () => {
  assert.equal(fmtAmount(850, 'PKR'), 'PKR 850');
  assert.equal(fmtAmount(12500.5, 'PKR'), 'PKR 12,500.50');
  assert.equal(fmtAmount(0, null), '0');
});

t('credit note: no limit warns, within limit ok, over limit blocks', () => {
  assert.equal(creditNote({ ok: true, limit: null, outstanding: 100, available: null, overBy: 0 }, 'PKR').tone, 'warn');
  assert.equal(creditNote({ ok: true, limit: 1000, outstanding: 100, available: 900, overBy: 0 }, 'PKR').tone, 'ok');
  const over = creditNote({ ok: false, limit: 1000, outstanding: 850, available: 150, overBy: 700 }, 'PKR');
  assert.equal(over.tone, 'block');
  assert.match(over.text, /by PKR 700/);
  assert.equal(creditNote(null, 'PKR').text, '');
});

t('board chip', () => {
  assert.equal(sellerPayChip(null), null);
  assert.equal(sellerPayChip({ method: 'wallet', share: 1, currency: 'PKR', status: 'open', paidAmount: 0 }), null);
  assert.deepEqual(sellerPayChip({ method: 'credit', share: 850, currency: 'PKR', status: 'open', paidAmount: 300 }), { text: 'Credit: PKR 550 owed', tone: 'warn' });
  assert.deepEqual(sellerPayChip({ method: 'cash', share: 850, currency: 'PKR', status: 'planned', paidAmount: 0 }), { text: 'Cash by rider: PKR 850 at pickup', tone: 'muted' });
  assert.equal(sellerPayChip({ method: 'bank_transfer', share: 850, currency: 'PKR', status: 'paid', paidAmount: 850 }).tone, 'ok');
  assert.match(sellerPayChip({ method: 'online', share: 0, currency: 'PKR', status: 'overpaid', paidAmount: 850 }).text, /overpaid PKR 850/);
});

t('due dates', () => {
  assert.deepEqual(dueText('2026-12-01T09:00:00.000Z', NOW), { text: 'due in 2 days', overdue: false });
  assert.deepEqual(dueText('2026-11-29T20:00:00.000Z', NOW), { text: 'due today', overdue: false });
  assert.deepEqual(dueText('2026-11-27T08:00:00.000Z', NOW), { text: '3 days overdue', overdue: true });
  assert.equal(dueText(null, NOW), null);
});

t('credit limit input', () => {
  assert.deepEqual(parseCreditLimit(''), { value: null, error: null });
  assert.deepEqual(parseCreditLimit('50,000'), { value: 50000, error: null });
  assert.ok(parseCreditLimit('-1').error);
  assert.ok(parseCreditLimit('abc').error);
});

console.log(`\n${n} seller-pay checks passed`);

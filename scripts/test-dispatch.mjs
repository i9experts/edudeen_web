// Run: npm run test:rules
import assert from 'node:assert/strict';
import { alarmQueue, fmtDuration, readyCountdown, minutesSince, columnOf, waitingTitle } from '../src/features/dispatch/dispatchUtils.ts';

let n = 0;
const t = (name, fn) => { fn(); n += 1; console.log('ok  ', name); };
const NOW = Date.parse('2026-11-29T09:00:00.000Z');

t('alarm queue: only unaccepted jobs, oldest first', () => {
  const q = alarmQueue([
    { id: 'b', status: 'new', createdAt: '2026-11-29T08:59:00.000Z' },
    { id: 'x', status: 'preparing', createdAt: '2026-11-29T08:00:00.000Z' },
    { id: 'a', status: 'new', createdAt: '2026-11-29T08:50:00.000Z' },
  ]);
  assert.deepEqual(q.map((j) => j.id), ['a', 'b']);
});

t('durations and countdowns', () => {
  assert.equal(fmtDuration(12 * 60_000), '12 min');
  assert.equal(fmtDuration(65 * 60_000), '1 h 05 min');
  assert.equal(fmtDuration(51 * 3600_000), '2 d 3 h');
  assert.equal(fmtDuration(-5), '0 min');
  assert.deepEqual(readyCountdown('2026-11-29T09:30:00.000Z', NOW), { text: 'ready in 30 min', late: false });
  assert.deepEqual(readyCountdown('2026-11-29T08:45:00.000Z', NOW), { text: '15 min late', late: true });
  assert.equal(readyCountdown(null, NOW), null);
  assert.equal(minutesSince('2026-11-29T08:48:30.000Z', NOW), 11);
});

t('board columns and tab title', () => {
  assert.equal(columnOf('new'), 'new');
  assert.equal(columnOf('acknowledged'), 'preparing');
  assert.equal(columnOf('cannot_fulfil'), 'problem');
  assert.equal(columnOf('picked_up'), 'done');
  assert.equal(waitingTitle(0), '');
  assert.equal(waitingTitle(2), '(2) New orders!');
});

console.log(`${n} passed`);

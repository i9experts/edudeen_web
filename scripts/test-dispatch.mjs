// Run: npm run test:rules
import assert from 'node:assert/strict';
import {
  alarmQueue, fmtDuration, readyCountdown, minutesSince, columnOf, waitingTitle,
  riderNextActions, riderProgressIndex, mapsLink, telLink, riderAlarmQueue, canAssignOnBoard,
} from '../src/features/dispatch/dispatchUtils.ts';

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

t('rider buttons follow the server transitions', () => {
  assert.deepEqual(riderNextActions('assigned').map((a) => a.action), ['accept']);
  assert.deepEqual(riderNextActions('arrived_at_seller').map((a) => a.action), ['pickup']);
  assert.deepEqual(riderNextActions('en_route_to_buyer').map((a) => a.action), ['deliver', 'fail']);
  assert.deepEqual(riderNextActions('failed_delivery').map((a) => a.action), ['depart', 'deliver', 'return']);
  assert.deepEqual(riderNextActions('delivered'), []);
  assert.equal(riderProgressIndex('assigned'), 0);
  assert.equal(riderProgressIndex('delivered'), 6);
  assert.equal(riderProgressIndex('failed_delivery'), 5);
  assert.equal(riderProgressIndex(null), -1);
});

t('maps and phone links', () => {
  assert.equal(mapsLink({ lat: 24.86, lng: 67.01 }), 'https://www.google.com/maps/search/?api=1&query=24.86,67.01');
  assert.equal(mapsLink({ address: 'Block 5, Karachi' }), 'https://www.google.com/maps/search/?api=1&query=Block%205%2C%20Karachi');
  assert.equal(mapsLink({ address: ' ' }), null);
  assert.equal(telLink('0300 123-4567'), 'tel:03001234567');
  assert.equal(telLink('12'), null);
});

t('rider alarm and board assignment rules', () => {
  const q = riderAlarmQueue([
    { id: 'b', riderStatus: 'assigned', assignedAt: '2026-11-29T08:59:00.000Z' },
    { id: 'x', riderStatus: 'accepted', assignedAt: '2026-11-29T08:00:00.000Z' },
    { id: 'a', riderStatus: 'assigned', assignedAt: '2026-11-29T08:50:00.000Z' },
  ]);
  assert.deepEqual(q.map((j) => j.id), ['a', 'b']);
  const base = { fulfillmentMode: 'platform', status: 'ready', pickupMethod: null, riderStatus: null, courier: null };
  assert.equal(canAssignOnBoard(base), true);
  assert.equal(canAssignOnBoard({ ...base, status: 'new' }), false);
  assert.equal(canAssignOnBoard({ ...base, fulfillmentMode: 'seller' }), false);
  assert.equal(canAssignOnBoard({ ...base, pickupMethod: 'rider', riderStatus: 'accepted' }), true);
  assert.equal(canAssignOnBoard({ ...base, pickupMethod: 'rider', riderStatus: 'picked_up' }), false);
  assert.equal(canAssignOnBoard({ ...base, pickupMethod: 'courier', courier: { trackingNumber: 'T1' } }), false);
});

console.log(`${n} passed`);

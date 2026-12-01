// Run: npm run test:rules
import assert from 'node:assert/strict';
import { STORE_COLORS, storeColor, storeInitials, storeTabTitle } from '../src/utils/storeIdentity.ts';

let n = 0;
const t = (name, fn) => { fn(); n += 1; console.log('ok  ', name); };

t('colour: the same store always gets the same colour', () => {
  assert.equal(storeColor('64b000000000000000000001'), storeColor('64b000000000000000000001'));
  assert.ok(STORE_COLORS.includes(storeColor('')));
});

t('colour: different stores spread over the palette', () => {
  const seen = new Set();
  for (let i = 0; i < 200; i++) seen.add(storeColor(`64b0000000000000000${String(10000 + i * 37)}`).name);
  assert.ok(seen.size >= 8, `only ${seen.size} colours used`);
});

t('initials: two words → first letters, one word → two letters, symbols ignored', () => {
  assert.equal(storeInitials('Paper Co'), 'PC');
  assert.equal(storeInitials('Al-Noor Books'), 'AB');
  assert.equal(storeInitials('Oxford'), 'OX');
  assert.equal(storeInitials('  '), '?');
  assert.equal(storeInitials('ٹیسٹ اسٹور'), 'ٹا');
});

t('tab title: page + store, never the store twice', () => {
  assert.equal(storeTabTitle('Orders', 'Paper Co'), 'Orders · Paper Co');
  assert.equal(storeTabTitle('Orders | Edudeen', 'Paper Co'), 'Orders · Paper Co');
  assert.equal(storeTabTitle('Paper Co', 'Paper Co'), 'Paper Co | Edudeen');
});

console.log(`\n${n} store-identity checks passed`);

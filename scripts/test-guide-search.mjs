// Run: npm run test:rules
import assert from 'node:assert/strict';
import { searchGuides } from '../src/features/buyer/pages/guide/guideSearch.ts';

let n = 0;
const t = (name, fn) => { fn(); n += 1; console.log('ok  ', name); };

const src = [
  { audience: 'buyer', sections: [{ id: 's1', title: 'Buy safely', steps: [
    { id: 'b-cart', title: 'Add to cart', summary: 'Items from several stores can sit in one cart.', points: ['Removing shows an Undo'] },
    { id: 'b-pay', title: 'Pay', summary: 'Card, bank transfer or Cash on Delivery.', avoid: ['Do not send money outside Edudeen'] },
  ] }] },
  { audience: 'seller', sections: [{ id: 's2', title: 'Selling', steps: [
    { id: 's-pay', title: 'Get paid', summary: 'Payout to your bank account.', points: ['Add payout details'] },
  ] }] },
];

t('empty or one-letter query finds nothing', () => { assert.equal(searchGuides('', src).length, 0); assert.equal(searchGuides('a', src).length, 0); });
t('title match ranks above body match', () => {
  const r = searchGuides('pay', src);
  assert.equal(r[0].id, 'b-pay');
  assert.ok(r.some((h) => h.id === 's-pay'));
});
t('partial word matches', () => assert.equal(searchGuides('delive', src)[0].id, 'b-pay'));
t('every word must match', () => { assert.equal(searchGuides('cart payout', src).length, 0); assert.equal(searchGuides('cash delivery', src)[0].id, 'b-pay'); });
t('link keeps audience tab and step anchor', () => {
  const h = searchGuides('payout', src)[0];
  assert.equal(h.to, '/sitemap?tab=seller#s-pay');
  assert.equal(h.audience, 'seller');
});
t('limit is respected and punctuation ignored', () => {
  assert.equal(searchGuides('pay', src, 1).length, 1);
  assert.equal(searchGuides('"cart!"', src)[0].id, 'b-cart');
});
t('works with Urdu letters (no crash, no hit)', () => assert.equal(searchGuides('ادائیگی', src).length, 0));

console.log(`${n} guide-search checks passed`);

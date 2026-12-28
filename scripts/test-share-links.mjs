// Run: npm run test:rules
import assert from 'node:assert/strict';
import { withUtm, whatsappShareUrl, facebookShareUrl, telegramShareUrl, shareMessage, isShareableProduct } from '../src/features/seller/store/Dashboard/Operations/marketing/shareLinks.ts';

let n = 0;
const t = (name, fn) => { fn(); n += 1; console.log('ok  ', name); };

t('utm added', () => {
  const u = new URL(withUtm('https://edudeen.com/shop/noor', 'whatsapp'));
  assert.equal(u.searchParams.get('utm_source'), 'whatsapp');
  assert.equal(u.searchParams.get('utm_medium'), 'social');
  assert.equal(u.searchParams.get('utm_campaign'), 'seller_share');
});
t('qr is print medium (not counted as social)', () => assert.equal(new URL(withUtm('https://edudeen.com/shop/noor', 'qr')).searchParams.get('utm_medium'), 'print'));
t('existing query kept, utm replaced not doubled', () => {
  const u = new URL(withUtm('https://edudeen.com/product/x?ref=1&utm_source=old', 'facebook'));
  assert.equal(u.searchParams.get('ref'), '1');
  assert.deepEqual(u.searchParams.getAll('utm_source'), ['facebook']);
});
t('bad url returned unchanged', () => assert.equal(withUtm('not a url', 'telegram'), 'not a url'));
t('whatsapp link encodes text', () => assert.equal(whatsappShareUrl('a b&c'), 'https://wa.me/?text=a%20b%26c'));
t('facebook link encodes url', () => assert.equal(facebookShareUrl('https://x.com/a?b=1'), 'https://www.facebook.com/sharer/sharer.php?u=https%3A%2F%2Fx.com%2Fa%3Fb%3D1'));
t('telegram link has url and text', () => assert.match(telegramShareUrl('https://x.com', 'hi there'), /t\.me\/share\/url\?url=https%3A%2F%2Fx\.com&text=hi%20there/));
t('english store message has link on its own line', () => {
  const m = shareMessage({ lang: 'en', storeName: 'Noor Hub', url: 'https://edudeen.com/shop/noor' });
  assert.ok(m.includes('Noor Hub') && m.endsWith('\nhttps://edudeen.com/shop/noor'));
});
t('english product message names the product', () => assert.ok(shareMessage({ lang: 'en', storeName: 'Noor Hub', item: 'Class 5 Maths', url: 'u' }).includes('"Class 5 Maths"')));
t('urdu message contains Urdu and the link', () => {
  const m = shareMessage({ lang: 'ur', storeName: 'Noor Hub', url: 'https://e.com/x' });
  assert.ok(/[\u0600-\u06FF]/.test(m) && m.includes('https://e.com/x'));
});
t('empty url gives the text part only', () => { const m = shareMessage({ lang: 'en', storeName: 'Noor Hub', url: '' }); assert.ok(!m.includes('Have a look') && m.includes('Noor Hub')); });
t('blank store name falls back', () => assert.ok(shareMessage({ lang: 'en', storeName: '  ', url: 'u' }).includes('our store')));
t('only active products with a slug are shareable', () => {
  assert.equal(isShareableProduct({ status: 'active', slug: 'a-b' }), true);
  assert.equal(isShareableProduct({ status: 'draft', slug: 'a-b' }), false);
  assert.equal(isShareableProduct({ status: 'active', slug: '' }), false);
  assert.equal(isShareableProduct({ status: 'active', slug: null }), false);
});

console.log(`\n${n} share-link checks passed`);

// Run: npm run test:rules
import assert from 'node:assert/strict';
import { scrubUrl, scrubEvent, scrubBreadcrumb } from '../src/utils/sentryScrub.ts';

let n = 0;
const t = (name, fn) => { fn(); n += 1; console.log('ok  ', name); };

t('urls lose query string and hash', () => {
  assert.equal(scrubUrl('https://edudeen.com/cart?token=SECRET#x'), 'https://edudeen.com/cart');
  assert.equal(scrubUrl('/account/orders?x=1'), '/account/orders');
  assert.equal(scrubUrl(undefined), undefined);
});

t('one-time link tokens are replaced, the route stays', () => {
  assert.equal(scrubUrl('https://edudeen.com/store-invite/abc123SECRET'), 'https://edudeen.com/store-invite/:token');
  assert.equal(scrubUrl('/verify-otp/zzz?e=a'), '/verify-otp/:token');
  assert.equal(scrubUrl('https://edudeen.com/product/my-book'), 'https://edudeen.com/product/my-book');
});

t('events keep the error but lose cookies, headers, bodies and user data', () => {
  const out = scrubEvent({
    message: 'boom',
    user: { email: 'a@b.com' },
    request: { url: 'https://edudeen.com/store-invite/TOK?x=1', cookies: { a: 'b' }, headers: { authorization: 'x' }, data: { password: 'p' } },
    breadcrumbs: [
      { category: 'fetch', data: { url: 'https://api.edudeen.com/api/auth/login' } },
      { category: 'navigation', data: { from: '/a?x=1', to: '/store-invite/T2' } },
      { category: 'ui.click', message: 'button.buy' },
    ],
  });
  assert.equal(out.message, 'boom');
  assert.equal(out.user, undefined);
  assert.equal(out.request.url, 'https://edudeen.com/store-invite/:token');
  assert.equal(JSON.stringify(out).includes('TOK'), false);
  assert.equal(JSON.stringify(out).includes('a@b.com'), false);
  assert.equal(JSON.stringify(out).includes('"password"'), false);
  assert.equal(out.breadcrumbs.length, 2); // fetch breadcrumb dropped
  assert.deepEqual(out.breadcrumbs[0].data, { from: '/a', to: '/store-invite/:token' });
});

t('network, console and input breadcrumbs are dropped', () => {
  for (const c of ['fetch', 'xhr', 'console', 'ui.input']) assert.equal(scrubBreadcrumb({ category: c }), null);
  assert.deepEqual(scrubBreadcrumb({ category: 'ui.click' }), { category: 'ui.click' });
});

console.log(`\n${n} sentry-scrub checks passed`);

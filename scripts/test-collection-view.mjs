// Run: npm run test:rules
import assert from 'node:assert/strict';
import { parseView, resolveCatalogueView, orderOverviewRows, rowHref, withView } from '../src/features/buyer/components/home/collectionView.ts';

let n = 0;
const t = (name, fn) => { fn(); n += 1; console.log('ok  ', name); };

t('view: plain browsing defaults to "By collection"', () => {
  assert.equal(resolveCatalogueView({ filtered: false }), 'collections');
  assert.equal(resolveCatalogueView({ urlView: null, storedView: null, filtered: false }), 'collections');
});

t('view: searching, filtering or sorting always shows the grid', () => {
  assert.equal(resolveCatalogueView({ urlView: 'collections', storedView: 'collections', filtered: true }), 'grid');
});

t('view: the address wins over the remembered choice, which wins over the default', () => {
  assert.equal(resolveCatalogueView({ urlView: 'grid', storedView: 'collections', filtered: false }), 'grid');
  assert.equal(resolveCatalogueView({ urlView: 'collections', storedView: 'grid', filtered: false }), 'collections');
  assert.equal(resolveCatalogueView({ urlView: null, storedView: 'grid', filtered: false }), 'grid');
  assert.equal(resolveCatalogueView({ urlView: 'tiles', storedView: 'junk', filtered: false }), 'collections');
  assert.equal(parseView('list'), null);
});

t('rows: picks first, then categories, empty rows dropped, order kept within each group', () => {
  const rows = [
    { type: 'category', slug: 'books', products: [1] },
    { type: 'pick', slug: 'duas', products: [1] },
    { type: 'category', slug: 'toys', products: [] },
    { type: 'pick', slug: 'quran', products: [1, 2] },
    { type: 'category', slug: 'art', products: [1] },
  ];
  assert.deepEqual(orderOverviewRows(rows).map(r => r.slug), ['duas', 'quran', 'books', 'art']);
});

t('rows: "See all" opens the pick page or the category as a grid', () => {
  assert.equal(rowHref({ type: 'pick', slug: 'duas-adhkar' }), '/picks/duas-adhkar');
  assert.equal(rowHref({ type: 'category', slug: 'islamic books' }), '/?category=islamic%20books&view=grid');
});

t('withView keeps every other query parameter', () => {
  const next = withView(new URLSearchParams('campaign=x&utm_source=fb&view=grid'), 'collections');
  assert.equal(next.toString(), 'campaign=x&utm_source=fb&view=collections');
});

console.log(`\n${n} collection-view checks passed`);

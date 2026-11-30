// Run: npm run test:rules
import assert from 'node:assert/strict';
import { wrapLines, fitText, captionForCopy, formatPrice, fitRect, imageFileName } from '../src/features/marketing/social/socialText.ts';
import { LANGS, FORMATS, TEMPLATES, langMeta, formatMeta } from '../src/features/marketing/social/socialConfig.ts';
import { buildZip, crc32 } from '../src/features/marketing/social/zipStore.ts';

let n = 0;
const t = (name, fn) => { fn(); n += 1; console.log('ok  ', name); };
// Fake measure: every character is 10px wide.
const m10 = (s) => s.length * 10;

t('word wrap keeps words whole and respects line breaks', () => {
  assert.deepEqual(wrapLines(m10, 'one two three four', 90), ['one two', 'three', 'four']);
  assert.deepEqual(wrapLines(m10, 'first\nsecond line', 200), ['first', 'second line']);
  // A word longer than the line is kept whole (Arabic letters must never be split).
  assert.deepEqual(wrapLines(m10, 'supercalifragilistic go', 50), ['supercalifragilistic', 'go']);
  assert.deepEqual(wrapLines(m10, 'نیا قاعدہ آ گیا', 60), ['نیا', 'قاعدہ', 'آ گیا']);
});

t('fit text shrinks until it fits, then truncates with an ellipsis', () => {
  const at = (size) => (s) => s.length * size * 0.5;
  const ok = fitText(at, 'A short headline', 400, 2, 80, 30);
  assert.ok(ok.size <= 80 && ok.size >= 30); assert.equal(ok.truncated, false); assert.ok(ok.lines.length <= 2);
  const big = fitText(at, 'word '.repeat(80).trim(), 300, 2, 80, 30);
  assert.equal(big.size, 30); assert.equal(big.truncated, true); assert.equal(big.lines.length, 2); assert.ok(big.lines[1].endsWith('…'));
});

t('caption copy: Facebook gets the first 5 hashtags, Instagram all', () => {
  const c = { captionFacebook: 'FB text\n', captionInstagram: 'IG text', hashtags: ['#a', '#b', '#c', '#d', '#e', '#f', '#g'] };
  assert.equal(captionForCopy(c, 'facebook'), 'FB text\n\n#a #b #c #d #e');
  assert.equal(captionForCopy(c, 'instagram'), 'IG text\n\n#a #b #c #d #e #f #g');
  assert.equal(captionForCopy({ ...c, hashtags: [] }, 'instagram'), 'IG text');
});

t('prices and photo fitting', () => {
  assert.equal(formatPrice(1250, 'PKR'), 'Rs 1,250');
  assert.equal(formatPrice(12.5, 'usd'), 'USD 12.5');
  assert.equal(formatPrice(null, 'PKR'), '');
  const contain = fitRect(2000, 1000, 500, 500, 'contain');
  assert.deepEqual(contain, { w: 500, h: 250, x: 0, y: 125 });
  const cover = fitRect(2000, 1000, 500, 500, 'cover');
  assert.equal(cover.h, 500); assert.equal(cover.w, 1000); assert.equal(cover.x, -250);
});

t('config: 7 languages with the right fonts, 5 sizes, 7 templates', () => {
  assert.equal(LANGS.length, 7);
  assert.equal(langMeta('ur').font, 'nastaliq'); assert.equal(langMeta('pa').font, 'nastaliq'); assert.equal(langMeta('bal').font, 'nastaliq');
  assert.equal(langMeta('ps').font, 'naskh'); assert.equal(langMeta('sd').font, 'naskh');
  assert.equal(langMeta('roman_ur').rtl, false); assert.equal(langMeta('roman_ur').font, 'latin');
  assert.deepEqual(['pa', 'ps', 'sd', 'bal'].map((k) => langMeta(k).nativeReview), [true, true, true, true]);
  assert.deepEqual(FORMATS.map((f) => `${f.w}x${f.h}`), ['1080x1080', '1080x1350', '1080x1920', '1200x630', '1080x1080']);
  assert.equal(formatMeta('story').h, 1920);
  assert.equal(TEMPLATES.length, 7);
  assert.equal(imageFileName('Noorani Qaida!', 'ur', 'ig_square'), 'edudeen-noorani-qaida-ur-ig_square.png');
});

t('zip: valid store archive with correct CRCs and UTF-8 names', () => {
  assert.equal(crc32(new TextEncoder().encode('123456789')), 0xcbf43926); // standard CRC-32 check value
  const a = new Uint8Array([1, 2, 3, 4]); const b = new TextEncoder().encode('hello');
  const zip = buildZip([{ name: 'a.png', data: a }, { name: 'اردو.png', data: b }]);
  const v = new DataView(zip.buffer);
  assert.equal(v.getUint32(0, true), 0x04034b50);
  const end = zip.length - 22;
  assert.equal(v.getUint32(end, true), 0x06054b50);
  assert.equal(v.getUint16(end + 10, true), 2);
  const cdOffset = v.getUint32(end + 16, true);
  assert.equal(v.getUint32(cdOffset, true), 0x02014b50);
  assert.equal(v.getUint32(14, true), crc32(a));
  // The first file's bytes follow its 30-byte header + name.
  assert.deepEqual([...zip.slice(30 + 5, 30 + 5 + 4)], [1, 2, 3, 4]);
});

console.log(`${n} passed`);

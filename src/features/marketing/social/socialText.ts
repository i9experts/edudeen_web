// Pure text helpers for the social post builder (no imports: tested in Node by scripts/test-social-post.mjs).

export type Measure = (text: string) => number;

/**
 * Greedy word wrap. Works for right-to-left text too: words are kept in logical order and the canvas draws each
 * line with direction 'rtl'. A single word wider than the line is kept on its own line (never cut mid-word,
 * which would break joined Arabic letters).
 */
export function wrapLines(measure: Measure, text: string, maxWidth: number): string[] {
  const out: string[] = [];
  for (const para of String(text ?? '').split(/\n/)) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) continue;
    let line = words[0];
    for (let i = 1; i < words.length; i++) {
      const next = `${line} ${words[i]}`;
      if (measure(next) <= maxWidth) line = next;
      else { out.push(line); line = words[i]; }
    }
    out.push(line);
  }
  return out;
}

/**
 * Largest font size (from `start` down to `min`) at which the text fits in `maxLines` lines of `maxWidth`.
 * `measureAt(size)` returns a measure function for that size. When nothing fits, the minimum size is used and the
 * extra lines are dropped with an ellipsis on the last kept line.
 */
export function fitText(measureAt: (size: number) => Measure, text: string, maxWidth: number, maxLines: number, start: number, min: number, step = 2): { size: number; lines: string[]; truncated: boolean } {
  for (let size = start; size >= min; size -= step) {
    const m = measureAt(size);
    const lines = wrapLines(m, text, maxWidth);
    if (lines.length <= maxLines && lines.every((l) => m(l) <= maxWidth)) return { size, lines, truncated: false };
  }
  const m = measureAt(min);
  const lines = wrapLines(m, text, maxWidth);
  if (lines.length <= maxLines) return { size: min, lines, truncated: false };
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = `${kept[maxLines - 1].replace(/\s+\S*$/, '')}…`;
  return { size: min, lines: kept, truncated: true };
}

/** Caption ready to paste: the platform's caption plus hashtags (Facebook: the first few only). */
export function captionForCopy(c: { captionFacebook: string; captionInstagram: string; hashtags: string[] }, platform: 'facebook' | 'instagram', fbHashtags = 5): string {
  const caption = platform === 'facebook' ? c.captionFacebook : c.captionInstagram;
  const tags = platform === 'facebook' ? c.hashtags.slice(0, fbHashtags) : c.hashtags;
  return tags.length ? `${caption.trim()}\n\n${tags.join(' ')}` : caption.trim();
}

/** "Rs 1,250" / "USD 12.5". */
export function formatPrice(amount: number | null | undefined, currency: string | null | undefined): string {
  if (amount == null || !Number.isFinite(amount)) return '';
  const cur = (currency || 'PKR').toUpperCase();
  if (cur === 'PKR') return `Rs ${Math.round(amount).toLocaleString('en-US')}`;
  return `${cur} ${amount.toLocaleString('en-US', { maximumFractionDigits: 2 })}`;
}

/** Contain/cover maths for drawing a photo into a box. */
export function fitRect(imgW: number, imgH: number, boxW: number, boxH: number, mode: 'cover' | 'contain'): { w: number; h: number; x: number; y: number } {
  if (!imgW || !imgH) return { w: boxW, h: boxH, x: 0, y: 0 };
  const scale = mode === 'cover' ? Math.max(boxW / imgW, boxH / imgH) : Math.min(boxW / imgW, boxH / imgH);
  const w = imgW * scale; const h = imgH * scale;
  return { w, h, x: (boxW - w) / 2, y: (boxH - h) / 2 };
}

/** File name for a downloaded image: "edudeen-noorani-qaida-ur-ig_square.png". */
export function imageFileName(title: string, lang: string, format: string): string {
  const slug = String(title ?? '').toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').trim().replace(/[\s_]+/g, '-').slice(0, 40) || 'post';
  return `edudeen-${slug}-${lang}-${format}.png`;
}

/** Message to show for a failed request. */
export const errMsg = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

import nastaliq400 from '@/assets/fonts/noto-nastaliq-urdu-arabic-400-normal.woff2?url';
import nastaliq700 from '@/assets/fonts/noto-nastaliq-urdu-arabic-700-normal.woff2?url';
import naskh400 from '@/assets/fonts/noto-naskh-arabic-arabic-400-normal.woff2?url';
import naskh700 from '@/assets/fonts/noto-naskh-arabic-arabic-700-normal.woff2?url';
import { cloudinaryUrl } from '@/utils/cloudinaryImage';
import type { SocialFacts, SocialTemplate } from '@/api/services/socialPosts';
import { langMeta, type FontKey } from './socialConfig';
import { fitRect, fitText, formatPrice } from './socialText';

// ── Fonts and images ─────────────────────────────────────────────────────────────

const LATIN_HEAD = 'Georgia, "Times New Roman", serif';
const LATIN_BODY = 'Arial, Helvetica, sans-serif';
const FAMILY: Record<Exclude<FontKey, 'latin'>, string> = { nastaliq: 'EdudeenSocialNastaliq', naskh: 'EdudeenSocialNaskh' };
let fontsReady: Promise<void> | null = null;

/** Self-hosted Noto fonts (OFL, see src/assets/fonts/OFL-LICENSE.txt), loaded once before drawing. */
export function loadSocialFonts(): Promise<void> {
  if (fontsReady) return fontsReady;
  const faces = [
    new FontFace(FAMILY.nastaliq, `url(${nastaliq400})`, { weight: '400' }),
    new FontFace(FAMILY.nastaliq, `url(${nastaliq700})`, { weight: '700' }),
    new FontFace(FAMILY.naskh, `url(${naskh400})`, { weight: '400' }),
    new FontFace(FAMILY.naskh, `url(${naskh700})`, { weight: '700' }),
  ];
  fontsReady = Promise.all(faces.map(async (f) => { document.fonts.add(await f.load()); })).then(() => undefined).catch(() => { fontsReady = null; });
  return fontsReady ?? Promise.resolve();
}

/** Loads a picture CORS-safely so the canvas can still be exported. Null when it can't be loaded that way. */
export function loadImage(url: string | null | undefined, width = 1200): Promise<HTMLImageElement | null> {
  if (!url) return Promise.resolve(null);
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => resolve(img.naturalWidth > 1 ? img : null);
    img.onerror = () => resolve(null);
    img.src = url.startsWith('/') ? url : cloudinaryUrl(url, width);
  });
}

export interface SocialAssets {
  products: (HTMLImageElement | null)[];
  brandLogo: HTMLImageElement | null;
  /** Pictures that could not be loaded CORS-safely (shown as a note; the post draws a placeholder instead). */
  missing: number;
}

export async function loadAssets(facts: SocialFacts, brandLogoUrl: string | null): Promise<SocialAssets> {
  const urls = facts.products.slice(0, 4).map((p) => p.image);
  const [products, brandLogo] = await Promise.all([Promise.all(urls.map((u) => loadImage(u))), loadImage(brandLogoUrl, 600)]);
  return { products, brandLogo, missing: urls.filter((u, i) => u && !products[i]).length };
}

// ── Drawing helpers ─────────────────────────────────────────────────────────────

export interface RenderInput {
  template: SocialTemplate;
  w: number;
  h: number;
  lang: string;
  headline: string;
  subline: string;
  cta: string;
  facts: SocialFacts;
  assets: SocialAssets;
  options: { showPrice: boolean; showLogo: boolean; showUrl: boolean };
  brandName: string;
  siteHost: string;
}

type Ctx = CanvasRenderingContext2D;
const C = {
  navy: '#174771', navyDeep: '#0F3354', carbon: '#152D43', royal: '#2F6AA8', green: '#66AD36', gold: '#E8C76A', goldDeep: '#C9A43E',
  cream: '#F5F8FA', bone: '#E1E7EA', slate: '#5B6973', white: '#FFFFFF', crimson: '#B3262E', crimsonDeep: '#4A0D12',
  emerald: '#1E7F5C', emeraldDeep: '#0C3A2A', plum: '#5B4B8A', plumDeep: '#2E2552', sky: '#E3F2FD', peach: '#FDEEE3',
};

function fontFor(lang: string, kind: 'head' | 'body', weight: number, size: number): string {
  const m = langMeta(lang);
  if (m.font === 'latin') return `${kind === 'head' ? 700 : weight} ${size}px ${kind === 'head' ? LATIN_HEAD : LATIN_BODY}`;
  return `${weight} ${size}px ${FAMILY[m.font]}, ${FAMILY.naskh}, serif`;
}
/** Nastaliq needs much taller lines than Latin text. */
const lineHeightFor = (lang: string, kind: 'head' | 'body') => {
  const f = langMeta(lang).font;
  if (f === 'nastaliq') return kind === 'head' ? 1.75 : 1.9;
  if (f === 'naskh') return kind === 'head' ? 1.45 : 1.6;
  return kind === 'head' ? 1.08 : 1.35;
};

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function gradient(ctx: Ctx, w: number, h: number, from: string, to: string) {
  const g = ctx.createLinearGradient(0, 0, w, h);
  g.addColorStop(0, from); g.addColorStop(1, to);
  ctx.fillStyle = g; ctx.fillRect(0, 0, w, h);
}

function rings(ctx: Ctx, cx: number, cy: number, r: number, alpha = 0.07) {
  ctx.save();
  ctx.strokeStyle = `rgba(255,255,255,${alpha})`; ctx.lineWidth = Math.max(2, r * 0.004);
  for (const k of [1, 0.78, 0.56]) { ctx.beginPath(); ctx.arc(cx, cy, r * k, 0, Math.PI * 2); ctx.stroke(); }
  ctx.restore();
}

function starPattern(ctx: Ctx, w: number, h: number, size: number, color: string) {
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = Math.max(1.5, size * 0.016);
  for (let y = size / 2; y < h + size; y += size) {
    for (let x = size / 2; x < w + size; x += size) {
      const s = size * 0.27;
      for (const rot of [0, Math.PI / 4]) {
        ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.strokeRect(-s, -s, s * 2, s * 2); ctx.restore();
      }
    }
  }
  ctx.restore();
}

/** Draws a photo into a box (rounded), contain on a light panel or cover; placeholder when the photo is missing. */
function photo(ctx: Ctx, img: HTMLImageElement | null, x: number, y: number, w: number, h: number, fit: 'cover' | 'contain', r: number, panel = C.white) {
  ctx.save();
  roundRect(ctx, x, y, w, h, r); ctx.clip();
  ctx.fillStyle = panel; ctx.fillRect(x, y, w, h);
  if (img) {
    const pad = fit === 'contain' ? Math.min(w, h) * 0.06 : 0;
    const f = fitRect(img.naturalWidth, img.naturalHeight, w - pad * 2, h - pad * 2, fit);
    ctx.drawImage(img, x + pad + f.x, y + pad + f.y, f.w, f.h);
  } else {
    ctx.fillStyle = C.bone; ctx.fillRect(x, y, w, h);
    ctx.fillStyle = C.slate; ctx.font = `700 ${Math.round(Math.min(w, h) * 0.12)}px ${LATIN_BODY}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('EDUDEEN', x + w / 2, y + h / 2);
  }
  ctx.restore();
}

function shadowed(ctx: Ctx, draw: () => void, blur: number, alpha = 0.25) {
  ctx.save(); ctx.shadowColor = `rgba(0,0,0,${alpha})`; ctx.shadowBlur = blur; ctx.shadowOffsetY = blur * 0.35; draw(); ctx.restore();
}

interface TextOpts { x: number; y: number; w: number; maxLines: number; start: number; min: number; color: string; kind: 'head' | 'body'; weight?: number; align?: 'start' | 'center' }

/** Writes wrapped, auto-fitted text from the top of the box; returns the height used. RTL-aware. */
function textBlock(ctx: Ctx, lang: string, text: string, o: TextOpts): number {
  if (!text?.trim()) return 0;
  const rtl = langMeta(lang).rtl;
  const lh = lineHeightFor(lang, o.kind);
  const fit = fitText((size) => { ctx.font = fontFor(lang, o.kind, o.weight ?? 400, size); return (t: string) => ctx.measureText(t).width; }, text, o.w, o.maxLines, o.start, o.min);
  ctx.save();
  ctx.font = fontFor(lang, o.kind, o.weight ?? 400, fit.size);
  ctx.fillStyle = o.color;
  ctx.direction = rtl ? 'rtl' : 'ltr';
  ctx.textBaseline = 'top';
  const center = o.align === 'center';
  ctx.textAlign = center ? 'center' : rtl ? 'right' : 'left';
  const x = center ? o.x + o.w / 2 : rtl ? o.x + o.w : o.x;
  const lineH = fit.size * lh;
  // Nastaliq ascenders sit high: nudge the first line down a little so it isn't clipped.
  const top = o.y + (langMeta(lang).font === 'nastaliq' ? fit.size * (o.kind === 'head' ? 0.3 : 0.2) : 0);
  fit.lines.forEach((line, i) => ctx.fillText(line, x, top + i * lineH));
  ctx.restore();
  return fit.lines.length * lineH + (top - o.y);
}

/** Rounded pill with centred text; returns its width. `anchor` 'start' respects RTL. */
function pill(ctx: Ctx, lang: string, text: string, x: number, y: number, size: number, bg: string, fg: string, opts: { rtlAnchor?: boolean; maxW?: number } = {}): { w: number; h: number } {
  if (!text?.trim()) return { w: 0, h: 0 };
  ctx.save();
  ctx.font = fontFor(lang, 'body', 700, size);
  const padX = size * 0.9; const h = size * (langMeta(lang).font === 'nastaliq' ? 2.6 : 2.1);
  const tw = Math.min(ctx.measureText(text).width, (opts.maxW ?? 9999) - padX * 2);
  const w = tw + padX * 2;
  const left = opts.rtlAnchor ? x - w : x;
  roundRect(ctx, left, y, w, h, h / 2); ctx.fillStyle = bg; ctx.fill();
  ctx.fillStyle = fg; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.direction = langMeta(lang).rtl ? 'rtl' : 'ltr';
  ctx.fillText(text, left + w / 2, y + h / 2 + (langMeta(lang).font === 'nastaliq' ? size * 0.12 : 0), tw);
  ctx.restore();
  return { w, h };
}

function priceLine(ctx: Ctx, input: RenderInput, x: number, y: number, size: number, color: string, oldColor: string, rtl: boolean): number {
  const p = input.facts.products[0];
  if (!input.options.showPrice || !p || p.price == null) return 0;
  const now = formatPrice(p.price, p.currency);
  const was = p.originalPrice ? formatPrice(p.originalPrice, p.currency) : '';
  ctx.save();
  ctx.textBaseline = 'top'; ctx.direction = 'ltr';
  ctx.font = `700 ${size}px ${LATIN_BODY}`;
  const nowW = ctx.measureText(now).width;
  ctx.font = `400 ${size * 0.62}px ${LATIN_BODY}`;
  const wasW = was ? ctx.measureText(was).width + size * 0.4 : 0;
  const start = rtl ? x - nowW - wasW : x;
  ctx.font = `700 ${size}px ${LATIN_BODY}`; ctx.fillStyle = color; ctx.textAlign = 'left';
  ctx.fillText(now, start, y);
  if (was) {
    ctx.font = `400 ${size * 0.62}px ${LATIN_BODY}`; ctx.fillStyle = oldColor;
    const wx = start + nowW + size * 0.4; const wy = y + size * 0.3;
    ctx.fillText(was, wx, wy);
    ctx.fillRect(wx, wy + size * 0.33, ctx.measureText(was).width, Math.max(2, size * 0.05));
  }
  ctx.restore();
  return size * 1.2;
}

function brandMark(ctx: Ctx, input: RenderInput, x: number, y: number, h: number, dark: boolean, alignRight: boolean) {
  if (!input.options.showLogo) return;
  const logo = input.assets.brandLogo;
  ctx.save();
  if (logo) {
    const w = (logo.naturalWidth / logo.naturalHeight) * h;
    const lx = alignRight ? x - w : x;
    if (dark) { roundRect(ctx, lx - h * 0.3, y - h * 0.2, w + h * 0.6, h * 1.4, h * 0.35); ctx.fillStyle = 'rgba(255,255,255,0.94)'; ctx.fill(); }
    ctx.drawImage(logo, lx, y, w, h);
  } else {
    ctx.font = `700 ${h * 0.62}px ${LATIN_BODY}`; ctx.fillStyle = dark ? C.white : C.navy; ctx.textBaseline = 'top';
    ctx.textAlign = alignRight ? 'right' : 'left'; ctx.fillText(input.brandName.toUpperCase(), x, y + h * 0.15);
  }
  ctx.restore();
}

function urlText(ctx: Ctx, input: RenderInput, x: number, y: number, size: number, color: string, alignRight: boolean) {
  if (!input.options.showUrl) return;
  ctx.save(); ctx.font = `400 ${size}px ${LATIN_BODY}`; ctx.fillStyle = color; ctx.textBaseline = 'top'; ctx.direction = 'ltr';
  ctx.textAlign = alignRight ? 'right' : 'left'; ctx.fillText(input.siteHost, x, y); ctx.restore();
}

// ── Templates ───────────────────────────────────────────────────────────────────

/** `top` / `bottomSafe`: Stories and Reels covers (9:16) keep content clear of Instagram's own top bar and reply box. */
interface Frame { w: number; h: number; s: number; pad: number; top: number; bottomSafe: number; landscape: boolean; tall: boolean; rtl: boolean }
export const STORY_SAFE = 170; // extra px (at 1080 wide) above and below on 9:16, on top of the normal padding
const frameOf = (input: RenderInput): Frame => {
  const landscape = input.w / input.h > 1.3;
  const s = landscape ? input.h / 630 : Math.min(input.w, input.h) / 1080;
  const tall = input.h / input.w > 1.5;
  const pad = (landscape ? 56 : 80) * s;
  const safe = tall ? STORY_SAFE * s : 0;
  return { w: input.w, h: input.h, s, pad, top: pad + safe, bottomSafe: safe, landscape, tall, rtl: langMeta(input.lang).rtl };
};
interface Box { x: number; y: number; w: number; h: number }
interface Colors { eyebrow: string; head: string; sub: string; price: string; old: string; ctaBg: string; ctaFg: string }
interface Sizes { head: number; sub: number; lines: number }

function eyebrow(ctx: Ctx, text: string, x: number, y: number, size: number, color: string, alignRight: boolean): number {
  if (!text) return 0;
  ctx.save(); ctx.font = `700 ${size}px ${LATIN_BODY}`; ctx.fillStyle = color; ctx.textBaseline = 'top';
  const t = text.toUpperCase().split('').join(String.fromCharCode(8202));
  ctx.textAlign = alignRight ? 'right' : 'left'; ctx.fillText(t, x, y); ctx.restore();
  return size * 1.8;
}

/** Store name, headline, subline, price and CTA stacked in a column. Returns the height used. */
function textColumn(ctx: Ctx, input: RenderInput, f: Frame, box: Box, colors: Colors, sizes: Sizes): number {
  const right = box.x + box.w;
  const nastaliq = langMeta(input.lang).font === 'nastaliq';
  let y = box.y;
  y += eyebrow(ctx, input.facts.storeName ?? input.brandName, f.rtl ? right : box.x, y, 26 * f.s, colors.eyebrow, f.rtl);
  // Nastaliq letters rise far above the line: leave room under the store name.
  if (nastaliq) y += sizes.head * 0.18 * f.s;
  y += textBlock(ctx, input.lang, input.headline, { x: box.x, y, w: box.w, maxLines: sizes.lines, start: sizes.head * f.s, min: sizes.head * 0.55 * f.s, color: colors.head, kind: 'head', weight: 700 }) + 14 * f.s;
  y += textBlock(ctx, input.lang, input.subline, { x: box.x, y, w: box.w, maxLines: 2, start: sizes.sub * f.s, min: sizes.sub * 0.7 * f.s, color: colors.sub, kind: 'body' }) + 20 * f.s;
  y += priceLine(ctx, input, f.rtl ? right : box.x, y, 52 * f.s, colors.price, colors.old, f.rtl) + 16 * f.s;
  if (input.cta) y += pill(ctx, input.lang, input.cta, f.rtl ? right : box.x, y, 26 * f.s, colors.ctaBg, colors.ctaFg, { rtlAnchor: f.rtl, maxW: box.w }).h;
  return y - box.y;
}

/** Height the column would take, measured by drawing it invisibly. */
function measureColumn(ctx: Ctx, input: RenderInput, f: Frame, box: Box, colors: Colors, sizes: Sizes): number {
  ctx.save(); ctx.globalAlpha = 0;
  const hgt = textColumn(ctx, input, f, box, colors, sizes);
  ctx.restore();
  return hgt;
}

const footerTop = (f: Frame) => f.h - f.bottomSafe - f.pad * 0.55 - 44 * f.s;

function footer(ctx: Ctx, input: RenderInput, f: Frame, dark: boolean) {
  const y = footerTop(f);
  brandMark(ctx, input, f.rtl ? f.w - f.pad : f.pad, y, 44 * f.s, dark, f.rtl);
  urlText(ctx, input, f.rtl ? f.pad : f.w - f.pad, y + 10 * f.s, 24 * f.s, dark ? 'rgba(255,255,255,0.8)' : C.slate, !f.rtl);
}

/**
 * Text plus a picture area. Landscape: text left, picture right. Square/portrait/story: the text is measured first and
 * the picture fills the space left above the footer (or the picture comes first when `imageFirst`), so they never overlap.
 */
function productLayout(ctx: Ctx, input: RenderInput, f: Frame, colors: Colors, sizes: Sizes, drawPicture: (box: Box) => void, imageFirst = false) {
  const gap = 36 * f.s;
  if (f.landscape) {
    const imgW = f.w * 0.42;
    drawPicture({ x: f.rtl ? f.pad : f.w - f.pad - imgW, y: f.pad, w: imgW, h: footerTop(f) - f.pad - gap * 0.5 });
    const textX = f.rtl ? f.pad * 2 + imgW : f.pad;
    textColumn(ctx, input, f, { x: textX, y: f.pad, w: f.w - imgW - f.pad * 3, h: 0 }, colors, sizes);
    return;
  }
  const textBox: Box = { x: f.pad, y: f.top, w: f.w - f.pad * 2, h: 0 };
  const big = { ...sizes, head: sizes.head * (f.tall ? 1.15 : 1) };
  const textH = measureColumn(ctx, input, f, textBox, colors, big);
  const bottom = footerTop(f) - gap;
  if (imageFirst) {
    const imgH = Math.max(f.h * 0.25, bottom - f.top - gap - textH);
    drawPicture({ x: f.pad, y: f.top, w: f.w - f.pad * 2, h: imgH });
    textColumn(ctx, input, f, { ...textBox, y: f.top + imgH + gap }, colors, big);
  } else {
    textColumn(ctx, input, f, textBox, colors, big);
    const y = f.top + textH + gap;
    drawPicture({ x: f.pad, y, w: f.w - f.pad * 2, h: Math.max(f.h * 0.2, bottom - y) });
  }
}

const productFit = (input: RenderInput, i = 0) => input.facts.products[i]?.imageFit ?? 'cover';
const hasPhoto = (input: RenderInput) => input.facts.products.length > 0;

function tPremium(ctx: Ctx, input: RenderInput, f: Frame) {
  gradient(ctx, f.w, f.h, C.navyDeep, '#1F5A8C');
  rings(ctx, f.w * 0.92, f.h * 0.08, Math.max(f.w, f.h) * 0.55);
  productLayout(ctx, input, f, { eyebrow: C.gold, head: C.white, sub: 'rgba(255,255,255,0.85)', price: C.gold, old: 'rgba(255,255,255,0.6)', ctaBg: C.gold, ctaFg: C.navyDeep },
    { head: f.landscape ? 64 : 84, sub: 34, lines: 3 },
    (b) => { if (hasPhoto(input)) shadowed(ctx, () => photo(ctx, input.assets.products[0], b.x, b.y, b.w, b.h, productFit(input), 28 * f.s), 40 * f.s, 0.35); });
  footer(ctx, input, f, true);
}

function tTinted(ctx: Ctx, input: RenderInput, f: Frame) {
  ctx.fillStyle = C.sky; ctx.fillRect(0, 0, f.w, f.h);
  ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.beginPath(); ctx.arc(f.w * 0.85, f.h * 0.2, Math.max(f.w, f.h) * 0.45, 0, Math.PI * 2); ctx.fill();
  productLayout(ctx, input, f, { eyebrow: C.royal, head: C.carbon, sub: C.slate, price: C.navy, old: C.slate, ctaBg: C.navy, ctaFg: C.white },
    { head: f.landscape ? 60 : 80, sub: 32, lines: 3 },
    (b) => { if (hasPhoto(input)) shadowed(ctx, () => photo(ctx, input.assets.products[0], b.x, b.y, b.w, b.h, productFit(input), 32 * f.s), 30 * f.s, 0.15); });
  footer(ctx, input, f, false);
}

function tSale(ctx: Ctx, input: RenderInput, f: Frame) {
  gradient(ctx, f.w, f.h, C.crimson, C.crimsonDeep);
  rings(ctx, f.w * 0.1, f.h * 0.95, Math.max(f.w, f.h) * 0.5, 0.06);
  // Discount badge: only a real discount from the facts.
  const pct = input.facts.products[0]?.discountPercent ?? input.facts.sale?.discountPercent ?? null;
  productLayout(ctx, input, f, { eyebrow: C.gold, head: C.white, sub: 'rgba(255,255,255,0.88)', price: C.gold, old: 'rgba(255,255,255,0.65)', ctaBg: C.gold, ctaFg: C.crimsonDeep },
    { head: f.landscape ? 62 : 82, sub: 32, lines: 3 },
    (b) => {
      if (hasPhoto(input)) shadowed(ctx, () => photo(ctx, input.assets.products[0], b.x, b.y, b.w, b.h, productFit(input), 28 * f.s), 40 * f.s, 0.35);
      if (!pct) return;
      const r = Math.min((f.landscape ? 92 : 120) * f.s, b.h * 0.42);
      const cx = f.rtl ? b.x + r * 0.75 : b.x + b.w - r * 0.75; const cy = b.y + r * 0.75;
      shadowed(ctx, () => { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = C.gold; ctx.fill(); }, 24 * f.s, 0.3);
      ctx.save(); ctx.fillStyle = C.crimsonDeep; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.font = `700 ${r * 0.62}px ${LATIN_BODY}`; ctx.fillText(`${pct}%`, cx, cy - r * 0.12);
      ctx.font = `700 ${r * 0.26}px ${LATIN_BODY}`; ctx.fillText('OFF', cx, cy + r * 0.42); ctx.restore();
    });
  footer(ctx, input, f, true);
}

function tIslamic(ctx: Ctx, input: RenderInput, f: Frame) {
  gradient(ctx, f.w, f.h, C.emerald, C.emeraldDeep);
  starPattern(ctx, f.w, f.h, 120 * f.s, 'rgba(255,255,255,0.06)');
  productLayout(ctx, input, f, { eyebrow: C.gold, head: C.gold, sub: 'rgba(255,255,255,0.88)', price: C.white, old: 'rgba(255,255,255,0.6)', ctaBg: C.gold, ctaFg: C.emeraldDeep },
    { head: f.landscape ? 62 : 82, sub: 32, lines: 3 },
    (box) => {
      // Arch (mihrab shape), centred and no wider than it is tall, around the product.
      const aw = Math.min(box.w, box.h * 0.85);
      const a = { x: box.x + (box.w - aw) / 2, y: box.y, w: aw, h: box.h };
      const r = a.w / 2; const top = a.y + r;
      ctx.save();
      ctx.beginPath(); ctx.moveTo(a.x, a.y + a.h); ctx.lineTo(a.x, top); ctx.arc(a.x + r, top, r, Math.PI, 0); ctx.lineTo(a.x + a.w, a.y + a.h); ctx.closePath();
      ctx.fillStyle = 'rgba(255,255,255,0.08)'; ctx.fill(); ctx.strokeStyle = C.gold; ctx.lineWidth = 4 * f.s; ctx.stroke();
      ctx.restore();
      if (hasPhoto(input)) {
        const inset = a.w * 0.14;
        const py = a.y + r * 0.45;
        shadowed(ctx, () => photo(ctx, input.assets.products[0], a.x + inset, py, a.w - inset * 2, a.y + a.h - py - inset * 0.6, productFit(input), 22 * f.s), 30 * f.s, 0.3);
      }
    });
  footer(ctx, input, f, true);
}

function tCollage(ctx: Ctx, input: RenderInput, f: Frame) {
  ctx.fillStyle = '#FBF8F1'; ctx.fillRect(0, 0, f.w, f.h);
  productLayout(ctx, input, f, { eyebrow: '#B5562B', head: C.carbon, sub: C.slate, price: C.navy, old: C.slate, ctaBg: C.navy, ctaFg: C.white },
    { head: f.landscape ? 58 : 76, sub: 30, lines: 2 },
    (box) => {
      const n = Math.max(1, Math.min(4, input.facts.products.length));
      const g = 18 * f.s;
      const cells = n === 1 ? [[0, 0, 1, 1]] : n === 2 ? [[0, 0, 0.5, 1], [0.5, 0, 0.5, 1]] : n === 3 ? [[0, 0, 0.5, 1], [0.5, 0, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]] : [[0, 0, 0.5, 0.5], [0.5, 0, 0.5, 0.5], [0, 0.5, 0.5, 0.5], [0.5, 0.5, 0.5, 0.5]];
      cells.forEach(([cx, cy, cw, ch], i) => {
        const x = box.x + cx * box.w + (cx > 0 ? g / 2 : 0); const y = box.y + cy * box.h + (cy > 0 ? g / 2 : 0);
        const w = cw * box.w - (cw < 1 ? g / 2 : 0); const h = ch * box.h - (ch < 1 ? g / 2 : 0);
        shadowed(ctx, () => photo(ctx, input.assets.products[i] ?? null, x, y, w, h, productFit(input, i), 20 * f.s), 16 * f.s, 0.12);
      });
    });
  footer(ctx, input, f, false);
}

function tQuote(ctx: Ctx, input: RenderInput, f: Frame) {
  gradient(ctx, f.w, f.h, C.plum, C.plumDeep);
  rings(ctx, f.w * 0.5, f.h * 0.5, Math.max(f.w, f.h) * 0.6, 0.05);
  const p = input.facts.products[0];
  ctx.save(); ctx.fillStyle = 'rgba(232,199,106,0.9)'; ctx.font = `700 ${200 * f.s}px ${LATIN_HEAD}`; ctx.textBaseline = 'top';
  ctx.textAlign = f.rtl ? 'right' : 'left'; ctx.fillText('“', f.rtl ? f.w - f.pad : f.pad, f.top - f.pad * 0.7); ctx.restore();
  const photoSize = p ? (f.landscape ? 230 : f.tall ? 380 : 260) * f.s : 0;
  const colW = f.landscape ? f.w - f.pad * 3 - photoSize : f.w - f.pad * 2;
  let y = f.top + 130 * f.s;
  y += textBlock(ctx, input.lang, input.headline, { x: f.pad, y, w: colW, maxLines: 4, start: (f.landscape ? 58 : 78) * f.s, min: 40 * f.s, color: C.white, kind: 'head', weight: 700 }) + 24 * f.s;
  y += textBlock(ctx, input.lang, input.subline, { x: f.pad, y, w: colW, maxLines: 2, start: 32 * f.s, min: 24 * f.s, color: 'rgba(255,255,255,0.85)', kind: 'body' }) + 24 * f.s;
  if (p?.rating && p.ratingCount >= 3) {
    ctx.save(); ctx.font = `700 ${40 * f.s}px ${LATIN_BODY}`; ctx.fillStyle = C.gold; ctx.textBaseline = 'top'; ctx.direction = 'ltr';
    ctx.textAlign = f.rtl ? 'right' : 'left';
    ctx.fillText(`${'★'.repeat(Math.round(p.rating))}  ${p.rating.toFixed(1)}/5 · ${p.ratingCount}`, f.rtl ? f.pad + colW : f.pad, y); ctx.restore();
  }
  const ctaY = footerTop(f) - 36 * f.s - 60 * f.s;
  if (p) {
    const x = f.landscape ? f.w - f.pad - photoSize : (f.rtl ? f.pad : f.w - f.pad - photoSize);
    const yy = f.landscape ? (f.h - photoSize) / 2 : ctaY - photoSize - 24 * f.s;
    shadowed(ctx, () => photo(ctx, input.assets.products[0], x, yy, photoSize, photoSize, productFit(input), photoSize / 2), 30 * f.s, 0.3);
  }
  if (input.cta) pill(ctx, input.lang, input.cta, f.rtl ? f.w - f.pad : f.pad, ctaY, 26 * f.s, C.gold, C.plumDeep, { rtlAnchor: f.rtl });
  footer(ctx, input, f, true);
}

function tMinimal(ctx: Ctx, input: RenderInput, f: Frame) {
  ctx.fillStyle = C.white; ctx.fillRect(0, 0, f.w, f.h);
  productLayout(ctx, input, f, { eyebrow: C.royal, head: C.carbon, sub: C.slate, price: C.navy, old: C.slate, ctaBg: C.navy, ctaFg: C.white },
    { head: f.landscape ? 56 : 70, sub: 30, lines: 2 },
    (b) => {
      photo(ctx, input.assets.products[0] ?? null, b.x, b.y, b.w, b.h, 'contain', 24 * f.s, C.cream);
      ctx.fillStyle = C.green;
      if (!f.landscape) ctx.fillRect(f.rtl ? b.x + b.w - 80 * f.s : b.x, b.y + b.h + 16 * f.s, 80 * f.s, 6 * f.s);
    }, true);
  footer(ctx, input, f, false);
}

const TEMPLATE_FN: Record<SocialTemplate, (ctx: Ctx, input: RenderInput, f: Frame) => void> = {
  premium: tPremium, tinted: tTinted, sale: tSale, islamic: tIslamic, collage: tCollage, quote: tQuote, minimal: tMinimal,
};

/** Draws one post image. The canvas must already be input.w × input.h. */
export function renderPost(ctx: Ctx, input: RenderInput) {
  ctx.save();
  ctx.clearRect(0, 0, input.w, input.h);
  ctx.textBaseline = 'top';
  (TEMPLATE_FN[input.template] ?? tPremium)(ctx, input, frameOf(input));
  ctx.restore();
}

/** PNG of a canvas. Throws a readable error when a picture made the canvas unexportable. */
export function canvasToPng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    try {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not create the image.'))), 'image/png');
    } catch {
      reject(new Error('A product picture blocks downloading (its server does not allow it). Use a picture uploaded to Edudeen.'));
    }
  });
}

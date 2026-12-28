/**
 * Share links for the seller "Share & promote" tab. Pure functions (tested in scripts/test-share-links.mjs).
 * The utm values feed the existing visit tracking: any utm_source that names a social network counts as "Social",
 * anything else as "External" (utils/visitTracking.ts). The tracker keeps buckets, not one row per network.
 */
export type ShareChannel = 'whatsapp' | 'facebook' | 'telegram' | 'instagram' | 'qr';

const MEDIUM: Record<ShareChannel, string> = { whatsapp: 'social', facebook: 'social', telegram: 'social', instagram: 'social', qr: 'print' };

/** `url` + utm tags for one channel. An invalid base URL is returned unchanged (never throws). */
export function withUtm(url: string, channel: ShareChannel): string {
  try {
    const u = new URL(url);
    u.searchParams.set('utm_source', channel);
    u.searchParams.set('utm_medium', MEDIUM[channel]);
    u.searchParams.set('utm_campaign', 'seller_share');
    return u.toString();
  } catch {
    return url;
  }
}

export const whatsappShareUrl = (text: string) => `https://wa.me/?text=${encodeURIComponent(text)}`;
export const facebookShareUrl = (url: string) => `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`;
export const telegramShareUrl = (url: string, text: string) => `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;

export type ShareLang = 'en' | 'ur';

/** Ready-to-send message. `item` is the product name, or empty for a store link. The link goes on its own line; an empty `url` gives the text part only. */
export function shareMessage(opts: { lang: ShareLang; storeName: string; item?: string; url: string }): string {
  const store = opts.storeName.trim() || 'our store';
  const item = (opts.item ?? '').trim();
  if (opts.lang === 'ur') {
    const head = item ? `السلام علیکم! "${item}" اب ایجوڈین پر ${store} کے پاس دستیاب ہے۔` : `السلام علیکم! ${store} کے تعلیمی وسائل اب ایجوڈین پر دستیاب ہیں۔`;
    return opts.url ? `${head}\nیہاں دیکھیں:\n${opts.url}` : head;
  }
  const head = item ? `Assalam o Alaikum! "${item}" is now available from ${store} on Edudeen.` : `Assalam o Alaikum! You can now find ${store}'s learning resources on Edudeen.`;
  return opts.url ? `${head}\nHave a look here:\n${opts.url}` : head;
}

/** Only links to the seller's own store or an ACTIVE product are offered, so a link never leads to a 404. */
export function isShareableProduct(p: { status?: string; slug?: string | null }): boolean {
  return p.status === 'active' && !!(p.slug && p.slug.trim());
}

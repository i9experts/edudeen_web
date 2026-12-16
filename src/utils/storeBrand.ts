/**
 * Store "Theme & buttons" helpers. Mirror of edudeen_api/src/store-theme/store-brand.util.ts (keep the preset list and the
 * contrast rule in step). The API is the authority; this only gives instant feedback and builds the CSS colours.
 */
export type BrandScope = 'all' | 'buttons';

/** How the store page header is arranged. Mirror of the API list. */
export type StoreLayout = 'classic' | 'below' | 'centered' | 'bar' | 'card';
export const STORE_LAYOUTS: { id: StoreLayout; label: string; text: string }[] = [
  { id: 'classic', label: 'Overlay', text: 'Name, followers and buttons sit on top of the banner.' },
  { id: 'below', label: 'Below banner', text: 'A clean banner, with your logo and details just underneath.' },
  { id: 'centered', label: 'Centered', text: 'Logo and details centred under the banner.' },
  { id: 'bar', label: 'Compact bar', text: 'A slim banner and one tidy info bar. Products come first.' },
  { id: 'card', label: 'Floating card', text: 'A white details card floating over the banner.' },
];

export interface StoreBrand {
  /** Header arrangement; missing = 'classic'. */
  layout: StoreLayout;
  /** A preset id, 'custom' (seller's own colour) or 'default' (Edudeen look). */
  preset: string;
  primary: string | null;
  accent: string | null;
  scope: BrandScope;
}

export const BRAND_PRESETS: { id: string; label: string; primary: string; accent: string }[] = [
  { id: 'edudeen_blue', label: 'Edudeen Blue', primary: '#2F6AA8', accent: '#CCB000' },
  { id: 'edudeen_navy', label: 'Edudeen Navy', primary: '#174771', accent: '#CCB000' },
  { id: 'emerald', label: 'Emerald', primary: '#1F7A4D', accent: '#CCB000' },
  { id: 'teal', label: 'Teal', primary: '#1F7A75', accent: '#E58A2B' },
  { id: 'maroon', label: 'Maroon', primary: '#8C2F39', accent: '#CCB000' },
  { id: 'purple', label: 'Purple', primary: '#6B3F8F', accent: '#E0A02F' },
  { id: 'orange', label: 'Sunset Orange', primary: '#C2410C', accent: '#174771' },
  { id: 'charcoal', label: 'Charcoal', primary: '#2B2B2B', accent: '#CCB000' },
];

export const DEFAULT_BRAND: StoreBrand = { layout: 'classic', preset: 'default', primary: null, accent: null, scope: 'all' };

/** The layout of a stored brand; anything missing or unknown reads as 'classic'. Independent of the colour choice. */
export function readLayout(raw: Partial<StoreBrand> | null | undefined): StoreLayout {
  return STORE_LAYOUTS.some(l => l.id === raw?.layout) ? (raw!.layout as StoreLayout) : 'classic';
}
/** What a store with no brand looks like: Edudeen's own colours (same as StorefrontContext defaults). */
export const EDUDEEN_BRAND_PRIMARY = '#174771';
export const EDUDEEN_BRAND_ROYAL = '#2F6AA8';

export const MIN_CONTRAST_ON_WHITE = 3;
const HEX = /^#[0-9a-fA-F]{6}$/;

export const isHex = (v: unknown): v is string => typeof v === 'string' && HEX.test(v.trim());

function channel(v: number): number {
  const s = v / 255;
  return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
}
function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}
export const contrastOnWhite = (hex: string) => 1.05 / (luminance(hex) + 0.05);

/** Text colour that stays readable ON the brand colour (white unless the colour is light). */
export function onColor(hex: string): string {
  return contrastOnWhite(hex) >= 4.5 ? '#FFFFFF' : '#111111';
}

function mix(hex: string, target: number, amount: number): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(c => Math.round(c + (target - c) * amount));
  return '#' + ch.map(c => c.toString(16).padStart(2, '0')).join('');
}
/** Darker shade for hover/pressed and the "deep" brand tone. */
export const darken = (hex: string, amount = 0.2) => mix(hex, 0, amount);
/** Very light tint for pale backgrounds. */
export const tint = (hex: string, amount = 0.9) => mix(hex, 255, amount);

/** Why a custom colour cannot be used; null = fine. Same rule as the API. */
export function brandColorError(hex: string): string | null {
  if (!isHex(hex)) return 'Use a colour like #2F6AA8.';
  if (contrastOnWhite(hex.trim()) < MIN_CONTRAST_ON_WHITE) return 'That colour is too light to read on a white page. Choose a darker one.';
  return null;
}

/** The seller's brand as the page should use it, or null for the Edudeen look. Anything malformed reads as null. */
export function readBrand(raw: Partial<StoreBrand> | null | undefined): StoreBrand | null {
  if (!raw || !raw.preset || raw.preset === 'default') return null;
  if (!isHex(raw.primary) || brandColorError(raw.primary)) return null;
  return {
    layout: readLayout(raw),
    preset: raw.preset,
    primary: raw.primary.toLowerCase(),
    accent: isHex(raw.accent) ? raw.accent.toLowerCase() : null,
    scope: raw.scope === 'buttons' ? 'buttons' : 'all',
  };
}

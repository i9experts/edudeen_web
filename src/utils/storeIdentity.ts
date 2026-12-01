/**
 * A store's own colour and initials, so staff with several store tabs open can tell them apart at a glance:
 * the banner, the sidebar, the browser tab title and the tab icon all carry them. The colour comes from the
 * store id, so a store always gets the same one (people learn "Paper Co is teal").
 */

export interface StoreColor {
  name: string;
  /** Strong colour: tab icon, stripe, initials badge. */
  solid: string;
  /** Light background for the banner. */
  tint: string;
  border: string;
  /** Text on the tint (meets contrast on it). */
  text: string;
}

// Ten clearly different hues; each `text` passes WCAG AA on its own `tint`, and white passes on each `solid`.
export const STORE_COLORS: readonly StoreColor[] = [
  { name: 'amber',   solid: '#B45309', tint: '#FEF3C7', border: '#FCD34D', text: '#78350F' },
  { name: 'teal',    solid: '#0F766E', tint: '#CCFBF1', border: '#5EEAD4', text: '#134E4A' },
  { name: 'violet',  solid: '#6D28D9', tint: '#EDE9FE', border: '#C4B5FD', text: '#4C1D95' },
  { name: 'rose',    solid: '#BE123C', tint: '#FFE4E6', border: '#FDA4AF', text: '#881337' },
  { name: 'sky',     solid: '#0369A1', tint: '#E0F2FE', border: '#7DD3FC', text: '#0C4A6E' },
  { name: 'green',   solid: '#15803D', tint: '#DCFCE7', border: '#86EFAC', text: '#14532D' },
  { name: 'orange',  solid: '#C2410C', tint: '#FFEDD5', border: '#FDBA74', text: '#7C2D12' },
  { name: 'indigo',  solid: '#4338CA', tint: '#E0E7FF', border: '#A5B4FC', text: '#312E81' },
  { name: 'fuchsia', solid: '#A21CAF', tint: '#FAE8FF', border: '#F0ABFC', text: '#701A75' },
  { name: 'lime',    solid: '#4D7C0F', tint: '#ECFCCB', border: '#BEF264', text: '#365314' },
];

/** Same store id → same colour, every time and on every computer. */
export function storeColor(storeId: string | null | undefined): StoreColor {
  let h = 0;
  for (const ch of String(storeId ?? '')) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return STORE_COLORS[h % STORE_COLORS.length];
}

/** "Paper Co" → "PC", "Al-Noor Books" → "AB", "Oxford" → "OX", "ٹیسٹ" → "ٹی". */
export function storeInitials(name: string | null | undefined): string {
  const words = String(name ?? '').replace(/[^\p{L}\p{N}\s]/gu, ' ').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  const first = (w: string) => Array.from(w)[0] ?? '';
  const out = words.length >= 2 ? first(words[0]) + first(words[words.length - 1]) : Array.from(words[0]).slice(0, 2).join('');
  return out.toUpperCase();
}

/** "Orders" → "Orders · Paper Co" (the store name stays visible in a narrow browser tab). */
export function storeTabTitle(page: string, storeName: string): string {
  const clean = page.replace(/\s*\|\s*Edudeen\s*$/i, '').trim();
  return clean && clean.toLowerCase() !== storeName.toLowerCase() ? `${clean} · ${storeName}` : `${storeName} | Edudeen`;
}

/** A 64 px tab icon: the store's initials on its colour. Null where canvas is unavailable. */
export function storeFaviconDataUrl(initials: string, color: StoreColor): string | null {
  try {
    const c = document.createElement('canvas');
    c.width = 64; c.height = 64;
    const g = c.getContext('2d');
    if (!g) return null;
    g.fillStyle = color.solid;
    g.beginPath();
    g.roundRect(0, 0, 64, 64, 14);
    g.fill();
    g.fillStyle = '#FFFFFF';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = `bold ${Array.from(initials).length > 1 ? 30 : 38}px system-ui, -apple-system, "Segoe UI", Arial, sans-serif`;
    g.fillText(initials, 32, 35);
    return c.toDataURL('image/png');
  } catch {
    return null;
  }
}

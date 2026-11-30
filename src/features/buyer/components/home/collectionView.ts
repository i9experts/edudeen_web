/**
 * "Shop by collection" vs the flat grid in the home catalogue. Pure helpers (no React, no browser APIs) so the rules
 * are unit-tested in scripts/test-collection-view.mjs.
 *
 * Rules: searching, filtering or sorting always shows the grid (the rows can't show a filtered list). Otherwise the
 * `?view=` in the address wins, then the buyer's last explicit choice, then "By collection".
 */
export type CatalogueView = 'collections' | 'grid';

export const VIEW_PARAM = 'view';
export const VIEW_STORAGE_KEY = 'edudeen.catalogueView';

export const parseView = (v: unknown): CatalogueView | null => (v === 'collections' || v === 'grid' ? v : null);

export function resolveCatalogueView(o: { urlView?: string | null; storedView?: string | null; filtered: boolean }): CatalogueView {
  if (o.filtered) return 'grid';
  return parseView(o.urlView) ?? parseView(o.storedView) ?? 'collections';
}

export interface OverviewRowLike { type: 'pick' | 'category'; slug: string; products: unknown[] }

/** Edudeen Picks first, then categories, each group in the server's order; rows without products are dropped. */
export function orderOverviewRows<T extends OverviewRowLike>(rows: T[]): T[] {
  const live = rows.filter(r => r.products.length > 0 && !!r.slug);
  return [...live.filter(r => r.type === 'pick'), ...live.filter(r => r.type === 'category')];
}

/** "See all": a pick opens its own page; a category opens the browse page as a grid. */
export const rowHref = (r: Pick<OverviewRowLike, 'type' | 'slug'>): string =>
  r.type === 'pick' ? `/picks/${encodeURIComponent(r.slug)}` : `/?category=${encodeURIComponent(r.slug)}&${VIEW_PARAM}=grid`;

/** Copy of the query string with `view` set (other params untouched). */
export function withView(params: URLSearchParams, view: CatalogueView): URLSearchParams {
  const next = new URLSearchParams(params);
  next.set(VIEW_PARAM, view);
  return next;
}

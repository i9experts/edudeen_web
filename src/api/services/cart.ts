import { track } from '@/utils/growthTracker';
import client from '../client';
import { ENDPOINTS } from '../endpoints';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface CartItem {
  productId:        string;
  productVariantId: string;
  name:             string;
  image?:           string[];
  images?:          string[];
  /** Product's photo display choice ('contain' = whole photo). */
  imageFit?:        'cover' | 'contain' | null;
  unitPrice?:       number;
  price?:           number;
  /** Display-only snapshot of the owning store's currency at add-to-cart
   *  time — the authoritative conversion only happens at checkout creation. */
  currency?:        string | null;
  quantity:         number;
  itemTotal?:       number;
  /** True when this line is in the store's running sale (the seller ticked the campaign on this product). */
  onCampaign?:      boolean;
  /** Edudeen Premium: teaser percent (everyone); the member fields below are display-only and members only (checkout is the source of truth). */
  premiumPercent?:         number;
  premiumDiscountPercent?: number;
  premiumSellerPercent?:   number;
  premiumPlatformPercent?: number;
  premiumUnitPrice?:       number;
  premiumItemTotal?:       number;
  /** Original list price a member sees struck through (never the seller's normal sale price). */
  listPrice?:              number;
  type?:           'physical' | 'digital';
  /** Digital items: file download, online course (when the API sends it). */
  deliveryFormat?: 'download' | 'course';
  /** Set on the main marketplace site, where one view spans several stores' carts. */
  storeId?:         string;
  storeName?:       string;
  /** The store is on holiday and this line cannot be bought now (server-decided; checkout re-checks). */
  holidayBlocked?:  boolean;
  /** "Store away until 20 Nov 2026" (English, from the server). */
  holidayText?:     string | null;
}

export interface CartStoreInfo {
  storeId:  string;
  name:     string;
  slug:     string;
  logo:     string | null;
  isActive: boolean;
  /** Present only while the store is on holiday. */
  holiday?: import('@/utils/storeHoliday').StoreHolidayInfo | null;
}

/** One store's cart, as returned by `GET /api/cart/my-carts`. */
export interface StoreCart {
  userId:     string;
  storeId:    string;
  items:      CartItem[];
  totalItems: number;
  totalPrice: number;
  campaignDiscount?: Cart['campaignDiscount'];
  store:      CartStoreInfo;
}

export interface Cart {
  _id?:       string;
  userId:     string;
  storeId?:   string;
  items:      CartItem[];
  totalItems: number;
  totalPrice: number;
  status?:    string;
  /** The store's running sale, applied at checkout — shown in the cart so the price doesn't change at the last step. */
  /** `amount` is in `currency` (the cart's own currency). `discountValue` is a percent, or - for a fixed sale - an amount in `valueCurrency` (USD unless stated). */
  campaignDiscount?:  { name: string; discountType: 'percentage' | 'fixed' | null; discountValue: number | null; currency: string | null; valueCurrency?: string | null; amount?: number; /** what the total really drops by (negative = the seller's own deeper sale was suspended) */ adjust?: number } | null;
  isPremium?:      boolean;
  premiumSavings?: number;
  /** Part of the member's price paid by Edudeen (platform-funded), in the cart currency. */
  premiumPlatformFunded?: number;
  /** The currency the cart's own amounts are in (single-store carts). */
  currency?:  string | null;
  /** Main-site only: the per-store carts this merged view was built from.
   *  Checkout is always one store at a time. */
  stores?:    StoreCart[];
}

interface CartResponse   { message: string; data: Cart }
interface MyCartsResponse { message: string; data: StoreCart[] }
interface ItemResponse   { message: string; data: CartItem | CartItem[] }
interface ClearResponse  { message: string; data: [] }

// ── API ───────────────────────────────────────────────────────────────────────

// A logged-in buyer's cart is scoped per store (each store's subdomain is
// its own isolated shopping session) — every call now carries the storeId
// of the store currently being shopped on.

// `storeId` omitted (main marketplace site) → the server files the item
// under the product's own store.
export function apiAddToCart(productId: string, productVariantId: string, storeId?: string, quantity = 1) {
  const req = client.post<never, CartResponse>(ENDPOINTS.CART.ADD, { productId, productVariantId, ...(quantity > 1 ? { quantity } : {}), ...(storeId ? { storeId } : {}) });
  req.then(() => track('add_to_cart', { productId, storeId })).catch(() => undefined);
  return req;
}

export function apiGetCart(storeId: string) {
  return client.get<never, CartResponse>(ENDPOINTS.CART.GET, { params: { storeId } });
}

export function apiGetMyCarts() {
  return client.get<never, MyCartsResponse>(ENDPOINTS.CART.MY_CARTS);
}

/** Buy Now: prices one product-page selection (same shape as `my-carts`, one store). The real cart is untouched. */
export function apiGetBuyNowCart(productId: string, variantId: string, quantity = 1) {
  return client.get<never, MyCartsResponse>(ENDPOINTS.CART.BUY_NOW, { params: { productId, variantId, quantity } });
}

export function apiUpdateCartQuantity(
  productId: string,
  productVariantId: string,
  action: 'increase' | 'decrease',
  storeId: string,
) {
  return client.post<never, ItemResponse>(ENDPOINTS.CART.UPDATE_QUANTITY, {
    productId, productVariantId, action, storeId,
  });
}

export function apiRemoveCartItem(productId: string, productVariantId: string, storeId: string) {
  return client.post<never, ItemResponse>(ENDPOINTS.CART.REMOVE_ITEM, {
    productId, productVariantId, storeId,
  });
}

export function apiClearCart(cartId: string, storeId: string) {
  return client.post<never, ClearResponse>(ENDPOINTS.CART.CLEAR, { cartId, storeId });
}

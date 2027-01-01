/** What the product page and the cart hand to /checkout/guest (Cash on Delivery without an account). */

export const GUEST_COD_STORAGE_KEY = 'edudeen_guest_cod';
export const GUEST_COD_PATH = '/checkout/guest';

export interface GuestCodLine {
  productId: string;
  variantId: string;
  quantity: number;
  name: string;
  image: string | null;
  /** Unit price in `currency` (the store's own), as shown on the product page or in the cart. */
  unitPrice: number;
  currency: string | null;
  storeId?: string;
}

export interface GuestCodState {
  source: 'buyNow' | 'cart';
  lines: GuestCodLine[];
}

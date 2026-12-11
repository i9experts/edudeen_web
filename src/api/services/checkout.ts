import { track } from '@/utils/growthTracker';
import client from '../client';
import { ENDPOINTS } from '../endpoints';
import { getCheckoutAttributionFields } from '@/utils/promotionAttribution';
import type { VariantOption } from './product';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface CheckoutItem {
  productId:    string;
  variantId:    string;
  sellerId:     string;
  sellerName?:  string | null;
  sellerVerified?: boolean;
  storeId:      string;
  type:         string;
  name:         string;
  image:        string | null;
  sku:          string;
  options:      VariantOption[];
  licenseType:  string | null;
  quantity:     number;
  /** Seller's own currency: price/totalPrice/originalPrice are in this, not necessarily the checkout's. */
  currency?:    string;
  price:        number;
  totalPrice:   number;
  originalPrice?:          number | null;
  subscriberDiscountUSD?:  number;
  couponDiscountUSD?:      number;
  campaignId?:             string | null;
  campaignDiscountUSD?:    number;
  /** Edudeen Premium member price percent already applied to price (members only). */
  premiumDiscountPercent?: number;
  /** Seller-funded part (premiumDiscountUSD) and Edudeen-funded part of the member price, per line, in the line's own currency. */
  premiumDiscountUSD?:         number;
  premiumPlatformDiscountUSD?: number;
  premiumSellerPercent?:   number;
  premiumPlatformPercent?: number;
}

/** Snapshot of the pickup point kept on a checkout / order. */
export interface OrderPickupPoint {
  id: string;
  name: string;
  address: string;
  city: string;
  province?: string;
  phone?: string;
  hours?: string;
}

export interface Checkout {
  _id:               string;
  userId:            string;
  addressId:         string;
  currency:          string;
  items:             CheckoutItem[];
  shippingZoneId:    string | null;
  /** 'pickup' = the buyer collects from a pickup point (absent / null = home delivery). */
  deliveryType?:     'pickup' | null;
  pickupPoint?:      OrderPickupPoint | null;
  paymentType:       string | null;
  paymentMethodId:   string | null;
  subtotal:          number;
  shippingFee:       number;
  /** Delivery charge per seller (one shipment each) in the checkout currency. */
  shippingByStore?:  { storeId: string; fee?: number; shippingFee?: number; courier?: string | null; service?: string | null; etaDays?: number | null; source?: 'live' | 'slab' | 'zone' | 'self' | 'pickup' }[];
  taxAmount:         number;
  subscriberSavingsUSD?: number;
  couponCode?:       string | null;
  couponDiscountUSD?: number;
  giftCardCode?:       string | null;
  giftCardDiscountUSD?: number;
  campaignDiscountTotalUSD?: number;
  /** Edudeen Premium: member checkout; the discount is already inside every item price (in the checkout currency). */
  isPremiumBuyer?:   boolean;
  premiumDiscountTotalUSD?: number;
  premiumPlatformDiscountTotalUSD?: number;
  totalAmount:       number;
  /** FX rates frozen onto this checkout at creation (units per 1 USD) — the
   *  same snapshot the backend charges with. */
  fxSnapshots?:      { currency: string; ratePerUSD: number; effectiveFrom?: string; source?: string }[];
  status:            string;
  expiredAt:         string;
  isDelete:          boolean;
  createdAt:         string;
  updatedAt:         string;
}

export interface CheckoutSummary {
  subtotal:    number;
  shippingFee: number;
  taxAmount:   number;
  totalAmount: number;
  subscriberSavingsUSD?: number;
  campaignDiscountUSD?: number;
  autoDiscountUSD?: number;
  premiumDiscountUSD?: number;
  premiumPlatformDiscountUSD?: number;
  /** Only meaningful for a mixed physical+digital cart — see `allowedPaymentMethods`'s 'split' option. */
  digitalSubtotal?:  number;
  physicalSubtotal?: number;
}

export interface AppliedCampaign {
  campaignId: string;
  name:       string;
  storeId:    string;
  discountUSD: number;
}

export interface ApplyCouponPayload { checkoutId: string; code: string }

export interface ApplyCouponData {
  checkoutId: string;
  couponCode: string;
  couponDiscountUSD: number;
  totalAmount: number;
  digitalSubtotal?:  number;
  physicalSubtotal?: number;
}

interface ApplyCouponResponse { success: boolean; message: string; data: ApplyCouponData }

export interface RemoveCouponData {
  checkoutId: string;
  totalAmount: number;
  digitalSubtotal?:  number;
  physicalSubtotal?: number;
}
interface RemoveCouponResponse { success: boolean; message: string; data: RemoveCouponData }

export interface ApplyGiftCardPayload { checkoutId: string; code: string }

export interface ApplyGiftCardData {
  checkoutId: string;
  giftCardCode: string;
  giftCardDiscountUSD: number;
  remainingBalance: number;
  totalAmount: number;
  digitalSubtotal?:  number;
  physicalSubtotal?: number;
}

interface ApplyGiftCardResponse { success: boolean; message: string; data: ApplyGiftCardData }

export interface RemoveGiftCardData {
  checkoutId: string;
  totalAmount: number;
  digitalSubtotal?:  number;
  physicalSubtotal?: number;
}
interface RemoveGiftCardResponse { success: boolean; message: string; data: RemoveGiftCardData }

export interface CreateCheckoutPayload {
  addressId?:      string;
  shippingZoneId?: string;
  /** Collect from this pickup point instead of home delivery (physical items only; no COD). */
  pickupPointId?:  string;
  // Cart is now store-scoped — required so the backend knows which of the
  // buyer's (possibly several, one-per-store) carts to check out from.
  storeId?:        string;
  // Optional subset of the store's cart to check out (backend falls back to
  // the whole cart when omitted) — used for "check out physical items only".
  items?:          { productId: string; variantId: string; quantity?: number }[];
  // Buy Now: check out exactly this one product-page selection. It is NOT read from or removed
  // from the cart (the cart can be empty); takes precedence over `items`.
  buyNow?:         { productId: string; variantId: string; quantity: number };
}

// Same key CurrencyPreferenceContext writes to — read directly here rather
// than threading the value through every apiCreateCheckout call site.
// Server-validated regardless (see CheckoutService.resolveCheckoutCurrency);
// omitting/tampering with this just falls back to the buyer's saved account
// preference or the platform default, it's never trusted blindly.
// Only USD or PKR is ever charged: the context stores the CHARGE currency (local display currencies such as AED
// are display-only and charge as USD) under its own key; the old display key is the fallback.
const CHARGE_STORAGE_KEY = 'edudeen_charge_currency';
const CURRENCY_STORAGE_KEY = 'edudeen_currency_preference';
function getCurrencyPreference(): string | undefined {
  for (const key of [CHARGE_STORAGE_KEY, CURRENCY_STORAGE_KEY]) {
    let saved: string | null = null;
    try { saved = localStorage.getItem(key); } catch { /* storage blocked */ }
    if (saved === 'PKR' || saved === 'USD') return saved;
  }
  return undefined;
}

/** Cash on Delivery guard rails for a checkout (amounts in the checkout currency). Present for physical carts only. */
export interface CheckoutCodInfo {
  available:     boolean;
  /** Why COD is not offered (over the admin's per-package limit, a seller that does not accept it...). */
  reason:        string | null;
  maxPerPackage: number | null;
  feePerPackage: number;
  packageCount:  number;
  /** feePerPackage x packageCount, added to the cash due when COD is chosen. */
  feeTotal:      number;
  /** storeId -> COD fee for the packages that carry one (only packages Edudeen's courier collects). Missing = old API: every package. */
  feeByStore?:   Record<string, number>;
  /** Trust & Safety: the buyer confirms the delivery phone with a code before this COD order can be placed. */
  otpRequired?:  boolean;
  /** Masked delivery phone the code goes to. */
  otpPhone?:     string | null;
  /** Trust & Safety: risky orders pay this much online after placing; the rest is cash on delivery. */
  advance?:      { amount: number; currency: string; payWithinHours: number } | null;
}

interface CreateCheckoutResponse {
  success: boolean;
  message: string;
  data: {
    checkout:               Checkout;
    cod?:                   CheckoutCodInfo;
    allowedPaymentMethods:  string[];
    summary:                CheckoutSummary;
    appliedCampaigns:       AppliedCampaign[];
  };
}

export interface AddShippingPayload {
  checkoutId:    string;
  shippingZoneId: string;
}

export interface AddShippingData {
  checkoutId:    string;
  shippingZoneId: string;
  shippingFee:   number;
  subtotal:      number;
  totalAmount:   number;
  digitalSubtotal?:  number;
  physicalSubtotal?: number;
}

interface AddShippingResponse {
  success: boolean;
  message: string;
  data:    AddShippingData;
}

interface DeleteCheckoutResponse {
  success: boolean;
  message: string;
}

// ── API ───────────────────────────────────────────────────────────────────────

// One shared guard for EVERY checkout creation (Buy Now, fast-track probe, Continue, digital auto-create, free avail):
// an identical request (same payload + currency) that is already running, or finished within the last minute, is
// answered by that one network call instead of creating a second checkout, but only ONCE: the second caller takes it
// over and the entry is dropped, so a later identical request (e.g. after a coupon) always gets a fresh checkout.
// A failed call is never kept, and a changed payload (new address, zone, cart items, currency) is a different key.
const CHECKOUT_REUSE_MS = 60000;
const checkoutCalls = new Map<string, { promise: Promise<CreateCheckoutResponse>; at: number }>();

export function apiCreateCheckout(payload: CreateCheckoutPayload): Promise<CreateCheckoutResponse> {
  // Forwards a click-attribution token (if the buyer arrived via a promoted
  // banner within the last 48h) so promotion analytics can attribute the
  // resulting order — every checkout-creation call site benefits automatically.
  // Also forwards the buyer's currency preference the same way, so every
  // call site gets multi-currency checkout without individually wiring it.
  const body = {
    ...payload,
    ...getCheckoutAttributionFields(),
    currencyPreference: getCurrencyPreference(),
  };
  const key = JSON.stringify(body);
  const now = Date.now();
  for (const [k, v] of checkoutCalls) if (now - v.at > CHECKOUT_REUSE_MS) checkoutCalls.delete(k);
  const hit = checkoutCalls.get(key);
  if (hit) { checkoutCalls.delete(key); return hit.promise; }
  const promise = client.post<never, CreateCheckoutResponse>(ENDPOINTS.CHECKOUT.CREATE, body);
  promise.then(() => track('checkout_start')).catch(() => undefined);
  checkoutCalls.set(key, { promise, at: now });
  promise.catch(() => { if (checkoutCalls.get(key)?.promise === promise) checkoutCalls.delete(key); });
  return promise;
}
export function apiAddShippingToCheckout(payload: AddShippingPayload) {
  return client.post<never, AddShippingResponse>(
    ENDPOINTS.CHECKOUT.ADD_SHIPPING_ZONE_IN_CHECKOUT,
    payload,
  );
}

export function apiDeleteCheckout(checkoutId: string) {
  return client.delete<never, DeleteCheckoutResponse>(
    `${ENDPOINTS.CHECKOUT.DELETE_CHECKOUT}/${checkoutId}`,
  );
}

export function apiApplyCoupon(payload: ApplyCouponPayload) {
  return client.post<never, ApplyCouponResponse>(ENDPOINTS.CHECKOUT.APPLY_COUPON, payload);
}

export function apiRemoveCoupon(checkoutId: string) {
  return client.delete<never, RemoveCouponResponse>(ENDPOINTS.CHECKOUT.REMOVE_COUPON(checkoutId));
}

export function apiApplyGiftCard(payload: ApplyGiftCardPayload) {
  return client.post<never, ApplyGiftCardResponse>(ENDPOINTS.CHECKOUT.APPLY_GIFT_CARD, payload);
}

export function apiRemoveGiftCard(checkoutId: string) {
  return client.delete<never, RemoveGiftCardResponse>(ENDPOINTS.CHECKOUT.REMOVE_GIFT_CARD(checkoutId));
}

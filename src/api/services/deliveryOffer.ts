import client from '../client';

/** Free delivery offer (Karachi etc.): checkout popup, badge, "add PKR X more" nudge, admin settings. */

interface Ok<T> { success: boolean; message?: string; data: T }

export type OfferChoice = 'advance' | 'online';

export interface DeliveryOfferPublic { enabled: boolean; cities: string[]; minOrderPKR: number; advancePercent: number }

export interface CheckoutDeliveryOffer {
  eligible: boolean;
  reason: 'off' | 'city' | 'minimum' | 'no_delivery' | null;
  shortByPKR: number;
  city: string | null;
  choice: OfferChoice | null;
  minOrderPKR: number;
  advancePercent: number;
  payWithinHours: number;
  currency: string;
  /** Delivery saved (checkout currency). */
  saving: number;
  /** Order total with free delivery (checkout currency). */
  totalIfFree: number;
  /** The part paid online first with the advance choice (checkout currency). */
  advanceAmount: number;
  advanceAvailable: boolean;
}

export interface DeliveryOfferSettings { enabled: boolean; cities: string[]; minOrderPKR: number; advancePercent: number; payWithinHours: number }
export interface DeliveryOfferReport {
  days: number; freeOrders: number; costPKR: number; waitingForAdvance: number; advanceNotPaid: number; byChoice: { advance: number; online: number };
}

let publicCache: { at: number; p: Promise<DeliveryOfferPublic | null> } | null = null;
/** Cached 5 minutes; null when the offer is off or cannot be read. */
export function getDeliveryOfferPublic(): Promise<DeliveryOfferPublic | null> {
  if (publicCache && Date.now() - publicCache.at < 300_000) return publicCache.p;
  const p = client.get<never, Ok<DeliveryOfferPublic>>('/api/delivery-offer')
    .then((r) => (r.data?.enabled ? r.data : null))
    .catch(() => null);
  publicCache = { at: Date.now(), p };
  return p;
}

export const apiCheckoutDeliveryOffer = (checkoutId: string) =>
  client.get<never, Ok<CheckoutDeliveryOffer | null>>(`/api/checkout/${checkoutId}/delivery-offer`);
export const apiChooseDeliveryOffer = (checkoutId: string, choice: OfferChoice | null) =>
  client.post<never, Ok<{ shippingFee: number; totalAmount: number; shippingByStore: unknown[]; deliveryOffer: CheckoutDeliveryOffer | null }>>(`/api/checkout/${checkoutId}/delivery-offer`, { choice });

export const apiAdminDeliveryOffer = (days = 30) =>
  client.get<never, Ok<{ settings: DeliveryOfferSettings; report: DeliveryOfferReport }>>('/api/admin/delivery-offer', { params: { days } });
export const apiSaveDeliveryOffer = (body: DeliveryOfferSettings) => client.put<never, Ok<DeliveryOfferSettings>>('/api/admin/delivery-offer', body);

/** Same city matching as the server (case, spaces, accents ignored; "KHI" = Karachi). */
export function offerCityKey(city: unknown): string {
  const k = String(city ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');
  return ({ khi: 'karachi', karachii: 'karachi', karachicity: 'karachi' } as Record<string, string>)[k] ?? k;
}
export const offerCovers = (offer: DeliveryOfferPublic | null, city: unknown) =>
  !!offer && !!offerCityKey(city) && offer.cities.some((c) => offerCityKey(c) === offerCityKey(city));

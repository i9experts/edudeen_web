import { useEffect, useState } from 'react';
import client from '../client';
import { ENDPOINTS } from '../endpoints';

/** Guest Cash-on-Delivery checkout (no account) and the "Order on WhatsApp" link. */

export interface GuestCodPayload {
  items: { productId: string; variantId: string; quantity: number }[];
  contact: { name: string; phone: string; email?: string };
  address: { addressLine1: string; city: string };
  shippingZoneId?: string;
  /** Honeypot: always empty for a real buyer. */
  website: string;
}

export interface GuestPlacedOrder {
  orderId: string;
  orderNumber?: string | number;
  currency?: string;
  summary?: { subtotal?: number; shipping?: number; total?: number };
}

export interface GuestCodResponse {
  success: boolean;
  message: string;
  data: { orders: GuestPlacedOrder[]; contact: { name: string; phone: string }; deliverTo: { city: string } };
}

function newKey(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  } catch { /* fall through */ }
  return `g-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

/** One key per attempt: a double tap or a retried request places one order; a new attempt after an error gets a new key. */
export function newGuestOrderKey(): string {
  return newKey();
}

export function apiGuestCodOrder(payload: GuestCodPayload, idempotencyKey: string) {
  return client.post<never, GuestCodResponse>(ENDPOINTS.GUEST_CHECKOUT.COD, payload, {
    headers: { 'Idempotency-Key': idempotencyKey },
  });
}

type WhatsappOrder = { enabled: false } | { enabled: true; url: string; message?: string };

export function apiWhatsappOrder(productId: string, variantId?: string, quantity?: number) {
  return client.get<never, { success: boolean; data: WhatsappOrder }>(ENDPOINTS.GUEST_CHECKOUT.WHATSAPP_ORDER(productId), {
    params: { ...(variantId ? { variantId } : {}), ...(quantity ? { quantity } : {}) },
  });
}

/** The wa.me link for this product, or null while loading, when no number is set, or when the lookup fails. */
export function useWhatsappOrderUrl(productId?: string, variantId?: string, quantity?: number): string | null {
  // The answer is kept with the request it belongs to: another product never shows this link, and a new variant or
  // quantity keeps the button in place (no jump) until its own link arrives a moment later.
  const key = productId ? `${productId}:${variantId ?? ''}:${quantity ?? ''}` : '';
  const [answer, setAnswer] = useState<{ key: string; url: string | null }>({ key: '', url: null });
  useEffect(() => {
    if (!productId) return;
    let cancelled = false;
    // Wait a moment so stepping the quantity does not fire a request per tap.
    const t = setTimeout(() => {
      apiWhatsappOrder(productId, variantId, quantity)
        .then(res => { if (!cancelled) setAnswer({ key, url: res.data?.enabled && /^https:\/\/wa\.me\//.test(res.data.url) ? res.data.url : null }); })
        .catch(() => { if (!cancelled) setAnswer({ key, url: null }); });
    }, 300);
    return () => { cancelled = true; clearTimeout(t); };
  }, [key, productId, variantId, quantity]);
  return productId && answer.key.startsWith(`${productId}:`) ? answer.url : null;
}

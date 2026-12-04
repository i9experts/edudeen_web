import { useEffect, useState } from 'react';
import { TokenStorage } from '@/api/services/auth';
import { apiGetDefaultAddress } from '@/api/services/address';
import { getDeliveryOfferPublic, offerCovers, type DeliveryOfferPublic } from '@/api/services/deliveryOffer';

let cityCache: { at: number; p: Promise<string | null> } | null = null;
function defaultCity(): Promise<string | null> {
  if (!TokenStorage.isLoggedIn()) return Promise.resolve(null);
  if (cityCache && Date.now() - cityCache.at < 300_000) return cityCache.p;
  const p = apiGetDefaultAddress().then((r) => r.data?.city ?? null).catch(() => null);
  cityCache = { at: Date.now(), p };
  return p;
}

/**
 * The free delivery offer as it applies to this buyer: on, and their default address is in one of its cities.
 * `covered` is false for guests and buyers elsewhere (no badge, no nudge for them).
 */
export function useFreeDeliveryOffer(cityOverride?: string | null): { offer: DeliveryOfferPublic | null; city: string | null; covered: boolean } {
  const [offer, setOffer] = useState<DeliveryOfferPublic | null>(null);
  const [city, setCity] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    void getDeliveryOfferPublic().then(async (o) => {
      if (!live || !o) return;
      const c = cityOverride !== undefined ? cityOverride : await defaultCity();
      if (!live) return;
      setOffer(o);
      setCity(c);
    });
    return () => { live = false; };
  }, [cityOverride]);
  return { offer, city, covered: offerCovers(offer, city) };
}

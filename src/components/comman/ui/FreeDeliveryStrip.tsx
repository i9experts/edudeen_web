import { useEffect, useState } from 'react';
import { Truck, X } from 'lucide-react';
import { getDeliveryOfferPublic, type DeliveryOfferPublic } from '@/api/services/deliveryOffer';

const HIDE_KEY = 'edudeen.freeDeliveryStrip.hiddenUntil';
const DAY = 86_400_000;

function hiddenNow(): boolean {
  try { return Number(localStorage.getItem(HIDE_KEY) || 0) > Date.now(); } catch { return false; }
}

const cityList = (cities: string[]) => (cities.length <= 1 ? cities[0] ?? '' : `${cities.slice(0, -1).join(', ')} & ${cities[cities.length - 1]}`);

/**
 * Thin promo strip at the very top of buyer pages while the free delivery offer is on: "Free delivery in Karachi on
 * orders of Rs 1,000+". Everyone sees it; × hides it on this device for a day.
 */
export function FreeDeliveryStrip() {
  const [offer, setOffer] = useState<DeliveryOfferPublic | null>(null);
  const [hidden, setHidden] = useState(hiddenNow);
  useEffect(() => {
    if (hidden) return;
    let live = true;
    void getDeliveryOfferPublic().then((o) => { if (live) setOffer(o && o.cities.length ? o : null); });
    return () => { live = false; };
  }, [hidden]);
  if (hidden || !offer) return null;
  const where = cityList(offer.cities);
  const min = `Rs ${offer.minOrderPKR.toLocaleString()}`;
  return (
    <div role="note" className="relative bg-[#1f7a46] text-white text-[12px] sm:text-[12.5px] leading-tight">
      <p className="m-0 flex items-center justify-center gap-1.5 px-9 py-[6px] text-center">
        <Truck size={14} aria-hidden className="flex-shrink-0" />
        <span>
          <strong className="font-semibold">{`Free delivery in ${where}`}</strong>
          <span>{` on orders of ${min}+`}</span>
          <span className="hidden sm:inline">{` · pay ${offer.advancePercent}% online, the rest on delivery (where COD is available)`}</span>
        </span>
      </p>
      <button
        type="button"
        aria-label="Hide for today"
        title="Hide for today"
        onClick={() => {
          try { localStorage.setItem(HIDE_KEY, String(Date.now() + DAY)); } catch { /* still hidden for this visit */ }
          setHidden(true);
        }}
        className="absolute end-2.5 top-1/2 -translate-y-1/2 w-6 h-6 inline-flex items-center justify-center rounded-full bg-transparent border-none text-white/85 hover:text-white hover:bg-white/15 cursor-pointer"
      >
        <X size={13} />
      </button>
    </div>
  );
}

import { lazy, Suspense, useMemo, useState } from 'react';
import { ExternalLink, Clock, MapPin, Phone, Search, Store, Truck } from 'lucide-react';
import { clsx } from 'clsx';
import { PICKUP_COURIER_LABEL, PICKUP_COURIERS, type PickupCity, type PickupCourier, type PickupPoint } from '@/api/services/pickupPoints';
import { shippingFeeLabel } from '@/utils/cartLabels';
import { useCurrencyPreference } from '@/contexts/CurrencyPreferenceContext';

export type DeliveryMode = 'home' | 'pickup';

interface Props {
  points: PickupPoint[];
  mode: DeliveryMode;
  onMode: (m: DeliveryMode) => void;
  selectedId: string | null;
  onSelect: (id: string) => void;
  /** Currency the buyer is paying in; the point's fee is stored in PKR and shown converted. Default PKR. */
  currency?: string;
  /** Cities that have points, the city being shown, and the buyer's address city (to warn when they differ). */
  cities?: PickupCity[];
  city?: string;
  addressCity?: string;
  onCity?: (city: string) => void;
  /** True while the points of a newly chosen city are loading. */
  loading?: boolean;
}

const PickupMap = lazy(() => import('./PickupMap'));

type CourierFilter = 'all' | PickupCourier | 'edudeen';
const SEARCH_FROM = 6; // a search box only helps once the list is long

const mapsHref = (p: PickupPoint) =>
  `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
    typeof p.lat === 'number' && typeof p.lng === 'number' ? `${p.lat},${p.lng}` : [p.name, p.address, p.city].filter(Boolean).join(', '),
  )}`;

/**
 * Checkout shipping step: "Home delivery" or "Pick up at a point". In pickup mode the buyer first picks a courier
 * (TCS / Leopards / PostEx / Edudeen points, only those that have an office in their city), can search the list,
 * and opens any office in Maps. The fee shown is the point's flat PKR fee (the server prices the checkout).
 * Pickup is online-payment only.
 */
export function PickupPointPicker({ points, mode, onMode, selectedId, onSelect, currency = 'PKR', cities = [], city = '', addressCity = '', onCity, loading = false }: Props) {
  const [showMap, setShowMap] = useState(false);
  const { convertBetween, ratesLoaded } = useCurrencyPreference();
  const [courier, setCourier] = useState<CourierFilter>('all');
  const [q, setQ] = useState('');
  // Show the fee in the checkout currency when we have a rate; otherwise fall back to the stored PKR amount.
  const showCur = currency !== 'PKR' && ratesLoaded ? currency : 'PKR';
  const feeText = (fee: number | null | undefined) =>
    shippingFeeLabel(fee != null && showCur !== 'PKR' ? Math.round(convertBetween(fee, 'PKR', showCur) * 100) / 100 : fee, showCur);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: points.length, edudeen: 0, tcs: 0, leopards: 0, postex: 0 };
    for (const p of points) c[p.courier ?? 'edudeen'] = (c[p.courier ?? 'edudeen'] ?? 0) + 1;
    return c;
  }, [points]);

  // Only offer courier tabs that really have an office here; a courier with none never shows up.
  const tabs: { key: CourierFilter; label: string }[] = [
    { key: 'all', label: 'All' },
    ...PICKUP_COURIERS.filter(k => counts[k] > 0).map(k => ({ key: k as CourierFilter, label: PICKUP_COURIER_LABEL[k] })),
    ...(counts.edudeen > 0 ? [{ key: 'edudeen' as CourierFilter, label: 'Edudeen points' }] : []),
  ];
  const activeCourier: CourierFilter = tabs.some(t => t.key === courier) ? courier : 'all';

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return points.filter(p => {
      if (activeCourier !== 'all' && (p.courier ?? 'edudeen') !== activeCourier) return false;
      if (!t) return true;
      return [p.name, p.address, p.city, p.phone].some(v => (v ?? '').toLowerCase().includes(t));
    });
  }, [points, activeCourier, q]);

  const mappable = useMemo(
    () => shown.filter((p): p is PickupPoint & { lat: number; lng: number } => typeof p.lat === 'number' && typeof p.lng === 'number'),
    [shown],
  );
  const otherCity = !!city && !!addressCity && city.trim().toLowerCase() !== addressCity.trim().toLowerCase();

  const selected = points.find(p => p._id === selectedId) ?? null;
  const selectedHidden = !!selected && !shown.some(p => p._id === selected._id);

  const choice = (m: DeliveryMode, Icon: typeof Truck, title: string, hint: string) => (
    <button
      type="button"
      role="radio"
      aria-checked={mode === m}
      onClick={() => onMode(m)}
      className={clsx(
        'flex-1 min-w-0 flex items-start gap-3 rounded-[10px] border px-4 py-3 text-start transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange',
        mode === m ? 'border-brand-orange bg-brand-pale-orange' : 'border-bone bg-cream hover:border-[#c5c4bc]',
      )}
    >
      <Icon size={16} className="text-brand-orange mt-[2px] shrink-0" />
      <span className="min-w-0">
        <span className="block text-[13px] font-semibold text-carbon">{title}</span>
        <span className="block text-[12px] text-slate mt-[1px]">{hint}</span>
      </span>
    </button>
  );

  const card = (p: PickupPoint) => {
    const on = selectedId === p._id;
    return (
      <li key={p._id} className={clsx('rounded-[10px] border transition-colors', on ? 'border-brand-orange bg-brand-pale-orange' : 'border-bone bg-white hover:border-[#c5c4bc]')}>
        <button
          type="button"
          role="radio"
          aria-checked={on}
          onClick={() => onSelect(p._id)}
          className="w-full flex items-start gap-3 rounded-[10px] px-4 py-3 text-start bg-transparent border-0 cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
        >
          <span className={clsx('mt-[2px] w-4 h-4 rounded-full border-2 shrink-0 flex items-center justify-center', on ? 'border-brand-orange' : 'border-[#c5c4bc]')}>
            {on && <span className="w-2 h-2 rounded-full bg-brand-orange" />}
          </span>
          <span className="flex-1 min-w-0">
            <span className="flex items-center gap-2 flex-wrap">
              <span className="text-[13px] font-semibold text-carbon" translate="no">{p.name}</span>
              {p.courier && (
                <span className="text-[11px] font-bold px-1.5 py-[1px] rounded bg-[#eaf2f8] text-brand-royal" translate="no">{PICKUP_COURIER_LABEL[p.courier]}</span>
              )}
            </span>
            <span className="flex items-start gap-1.5 text-[12px] text-carbon mt-[3px]">
              <MapPin size={12} className="text-slate mt-[2px] shrink-0" />
              <span translate="no">{[p.address, p.city].filter(Boolean).join(', ')}</span>
            </span>
            {p.hours && (
              <span className="flex items-start gap-1.5 text-[12px] text-slate mt-[2px]">
                <Clock size={12} className="mt-[2px] shrink-0" />
                <span translate="no">{p.hours}</span>
              </span>
            )}
            {p.phone && (
              <span className="flex items-start gap-1.5 text-[12px] text-slate mt-[2px]">
                <Phone size={12} className="mt-[2px] shrink-0" />
                <span translate="no">{p.phone}</span>
              </span>
            )}
            {p.notes && <span className="block text-[11.5px] text-slate mt-[3px]" translate="no">{p.notes}</span>}
          </span>
          <span className="text-[13px] font-bold text-carbon shrink-0">{feeText(p.fee)}</span>
        </button>
        <a
          href={mapsHref(p)}
          target="_blank"
          rel="noopener noreferrer"
          className="flex items-center gap-1 ps-11 pe-4 pb-3 -mt-1 text-[12px] font-semibold text-brand-royal no-underline hover:underline"
        >
          <ExternalLink size={11} aria-hidden /> <span>View on map</span>
        </a>
      </li>
    );
  };

  return (
    <div className="flex flex-col gap-3">
      <div role="radiogroup" aria-label="How do you want to receive your order?" className="flex flex-col sm:flex-row gap-2">
        {choice('home', Truck, 'Home delivery', 'We deliver to your address')}
        {choice('pickup', Store, 'Pick up at a point', 'Collect it yourself, pay online')}
      </div>

      {mode === 'pickup' && (
        <div className="flex flex-col gap-2">
          <p className="text-[12px] text-slate m-0">
            <span>Pickup points in your city. Cash on Delivery is not available for pickup, so you pay online.</span>
          </p>

          {cities.length > 1 && onCity && (
            <label className="flex flex-col gap-1 text-[12px] font-medium text-graphite">
              <span>Pickup city</span>
              <select
                value={city}
                onChange={e => onCity(e.target.value)}
                className="h-11 px-3 text-[13px] border border-bone rounded-lg bg-white text-charcoal outline-none focus:border-brand-orange focus:ring-2 focus:ring-brand-orange/10"
              >
                {cities.map(c => <option key={c.city} value={c.city}>{c.city} ({c.count})</option>)}
              </select>
            </label>
          )}
          {otherCity && (
            <p className="text-[12px] text-carbon bg-cream border border-bone rounded-lg px-3 py-2 m-0" role="status">
              <span>This is not your delivery city. The seller sends your order to this office and you collect it there.</span>
            </p>
          )}

          {tabs.length > 2 && (
            <div role="tablist" aria-label="Pickup by courier" className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {tabs.map(t => {
                const on = activeCourier === t.key;
                return (
                  <button
                    key={t.key}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => setCourier(t.key)}
                    className={clsx(
                      'shrink-0 min-h-11 px-3.5 rounded-full border text-[12.5px] font-semibold cursor-pointer transition-colors whitespace-nowrap',
                      on ? 'bg-brand-orange text-white border-brand-orange' : 'bg-white text-carbon border-bone hover:border-[#c5c4bc]',
                    )}
                  >
                    <span translate="no">{t.label}</span> <span className={on ? 'opacity-90' : 'text-slate'}>({counts[t.key]})</span>
                  </button>
                );
              })}
            </div>
          )}

          {points.length >= SEARCH_FROM && (
            <label className="relative block">
              <span className="sr-only">Search pickup points</span>
              <Search size={14} className="absolute start-3 top-1/2 -translate-y-1/2 text-slate pointer-events-none" aria-hidden />
              <input
                type="search"
                value={q}
                onChange={e => setQ(e.target.value)}
                placeholder="Search by area, street or office name"
                className="w-full h-11 ps-9 pe-3 text-[13px] border border-bone rounded-lg outline-none bg-white text-charcoal focus:border-brand-orange focus:ring-2 focus:ring-brand-orange/10"
              />
            </label>
          )}

          {mappable.length > 0 && (
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setShowMap(v => !v)}
                aria-expanded={showMap}
                className="self-start min-h-11 inline-flex items-center gap-1.5 px-3 rounded-lg border border-bone bg-white text-[12.5px] font-semibold text-brand-royal cursor-pointer hover:border-[#c5c4bc]"
              >
                <MapPin size={13} aria-hidden /> <span>{showMap ? 'Hide map' : `Show on map (${mappable.length})`}</span>
              </button>
              {showMap && (
                <Suspense fallback={<div className="h-[260px] rounded-[10px] bg-bone animate-pulse" aria-busy="true" />}>
                  <PickupMap points={mappable} selectedId={selectedId} onSelect={onSelect} />
                </Suspense>
              )}
              {showMap && mappable.length < shown.length && (
                <p className="text-[11.5px] text-slate m-0">Some offices have no map position yet. Use "View on map" on their card.</p>
              )}
            </div>
          )}

          {loading && (
            <div className="flex flex-col gap-2" aria-busy="true">
              <div className="h-[84px] rounded-[10px] bg-bone animate-pulse" />
              <div className="h-[84px] rounded-[10px] bg-bone animate-pulse" />
            </div>
          )}

          {selectedHidden && selected && (
            <div>
              <p className="text-[11.5px] font-semibold text-slate uppercase tracking-wide mb-1">Your choice</p>
              <ul className="list-none p-0 m-0 flex flex-col gap-2" role="radiogroup" aria-label="Selected pickup point">{card(selected)}</ul>
            </div>
          )}

          {loading ? null : shown.length === 0 ? (
            <p className="text-[13px] text-slate m-0 py-4 text-center border border-dashed border-bone rounded-[10px]" role="status">
              No pickup points match. Try another courier or clear the search.
            </p>
          ) : (
            <ul role="radiogroup" aria-label="Pickup points" className="list-none p-0 m-0 flex flex-col gap-2 max-h-[460px] overflow-y-auto pe-1">
              {shown.filter(p => !(selectedHidden && p._id === selectedId)).map(card)}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

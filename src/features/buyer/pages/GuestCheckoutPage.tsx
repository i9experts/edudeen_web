import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { AlertCircle, CheckCircle2, Truck } from 'lucide-react';
import { BuyerNavbar, Breadcrumb, Footer } from '@/components/comman/ui';
import { Button } from '@/components/comman/ui/Button';
import { AddrField } from '@/features/buyer/components/AddressForm';
import { TokenStorage } from '@/api/services/auth';
import { apiGetShippingZones, shippingZoneLabel, type ShippingZone } from '@/api/services/shipping';
import { apiGuestCodOrder, newGuestOrderKey, type GuestPlacedOrder } from '@/api/services/guestCheckout';
import { useDeliveryInfo } from '@/hooks/shipping/useDeliveryInfo';
import { useCurrencyPreference } from '@/contexts/CurrencyPreferenceContext';
import { useCartContext } from '@/contexts/CartContext';
import { removeGuestCartItem } from '@/utils/guestCart';
import { formatPrice } from '@/utils/formatPrice';
import { shippingFeeLabel } from '@/utils/cartLabels';
import { usePageTitle } from '@/hooks/usePageTitle';
import { GUEST_COD_STORAGE_KEY, type GuestCodLine, type GuestCodState } from './guestCod';

// Guest orders are always placed in PKR (Cash on Delivery is Pakistan only).
const ORDER_CURRENCY = 'PKR';

function readState(fromNav: unknown): GuestCodState | null {
  const ok = (s: unknown): s is GuestCodState =>
    !!s && typeof s === 'object' && Array.isArray((s as GuestCodState).lines) && (s as GuestCodState).lines.length > 0;
  if (ok(fromNav)) {
    try { sessionStorage.setItem(GUEST_COD_STORAGE_KEY, JSON.stringify(fromNav)); } catch { /* storage blocked */ }
    return fromNav;
  }
  try {
    const saved: unknown = JSON.parse(sessionStorage.getItem(GUEST_COD_STORAGE_KEY) ?? 'null');
    return ok(saved) ? saved : null;
  } catch { return null; }
}

interface Form { name: string; phone: string; city: string; zoneId: string; address: string; email: string }
const EMPTY: Form = { name: '', phone: '', city: '', zoneId: '', address: '', email: '' };

/** Same rules the server applies, so most mistakes show next to the field before anything is sent. */
function validate(f: Form, needsZone: boolean): Partial<Record<keyof Form, string>> {
  const e: Partial<Record<keyof Form, string>> = {};
  if (f.name.trim().length < 2) e.name = 'Please enter your name';
  if (!/^(?:\+92|92|0)3\d{9}$/.test(f.phone.replace(/[\s-]/g, ''))) e.phone = 'Please enter a valid mobile number, e.g. 0300 1234567';
  const city = f.city.trim();
  if (!city) e.city = 'Please enter your city';
  else if (city.length < 2 || !/^[\p{L}][\p{L} ]*$/u.test(city)) e.city = 'Letters and spaces only, at least 2 characters';
  if (needsZone && !f.zoneId) e.zoneId = 'Please choose your delivery area';
  if (f.address.trim().length < 5) e.address = 'Please enter your full delivery address';
  if (f.email.trim() && !/^[^\s@]+@[^\s@]+\.[a-z]{2,24}$/i.test(f.email.trim())) e.email = 'Please enter a valid email address, or leave it empty';
  return e;
}

/** A server or network failure in words a buyer can act on. */
function orderErrorMessage(err: unknown): string {
  const status = (err as { status?: number } | null)?.status;
  const m = err instanceof Error ? err.message.trim() : '';
  if (status === 429) return 'Too many attempts. Please wait a minute and try again.';
  if ((status === 400 || status === 409 || status === 403) && m && !/request failed with status/i.test(m)) return m;
  return "We couldn't place your order right now. Please try again, or order on WhatsApp.";
}

export function GuestCheckoutPage() {
  usePageTitle('Cash on Delivery checkout');
  const location = useLocation();
  const [state] = useState(() => readState(location.state));
  const lines = state?.lines ?? [];
  const { convertBetween } = useCurrencyPreference();
  const { refetch } = useCartContext();

  const [form, setForm] = useState<Form>(EMPTY);
  const [website, setWebsite] = useState(''); // honeypot
  const [errors, setErrors] = useState<Partial<Record<keyof Form, string>>>({});
  const [submitError, setSubmitError] = useState('');
  const [placing, setPlacing] = useState(false);
  const [placed, setPlaced] = useState<{ orders: GuestPlacedOrder[]; phone: string } | null>(null);
  const keyRef = useRef<string>(newGuestOrderKey());

  // Delivery areas: only when the site uses zones (none = each seller's own delivery charge).
  const [zones, setZones] = useState<ShippingZone[]>([]);
  useEffect(() => {
    let cancelled = false;
    apiGetShippingZones()
      .then(res => { if (!cancelled) setZones((res.data ?? []).filter(z => !z.isDelete && z.status !== 'inactive')); })
      .catch(() => { if (!cancelled) setZones([]); });
    return () => { cancelled = true; };
  }, []);
  const zoneOptions = zones.map(z => z._id);
  const zoneLabels = Object.fromEntries(zones.map(z => [z._id, `${shippingZoneLabel(z)} · ${shippingFeeLabel(z.shippingPrice, 'PKR')}`]));
  const chosenZone = zones.find(z => z._id === form.zoneId) ?? null;

  // Delivery is quoted only for one line (the same rule as the cart); otherwise each seller's charge is added when placed.
  const solo = lines.length === 1 ? lines[0] : null;
  const soloDelivery = useDeliveryInfo(solo ? { productId: solo.productId, variantId: solo.variantId, quantity: solo.quantity } : null, !!solo && !zones.length);
  const soloFee = soloDelivery.info?.kind === 'physical' && soloDelivery.info.fee != null ? convertBetween(soloDelivery.info.fee, soloDelivery.info.currency, ORDER_CURRENCY) : null;
  const deliveryFee = chosenZone ? chosenZone.shippingPrice : soloFee;
  const codBlocked = soloDelivery.info?.kind === 'physical' && soloDelivery.info.cod === false;

  const lineTotal = (l: GuestCodLine) => convertBetween(l.unitPrice * l.quantity, l.currency ?? ORDER_CURRENCY, ORDER_CURRENCY);
  const subtotal = useMemo(() => lines.reduce((s, l) => s + lineTotal(l), 0), [lines, convertBetween]); // eslint-disable-line react-hooks/exhaustive-deps
  const total = subtotal + (deliveryFee ?? 0);
  const itemCount = lines.reduce((s, l) => s + l.quantity, 0);

  const set = (k: keyof Form) => (v: string) => {
    setForm(f => ({ ...f, [k]: v }));
    if (errors[k]) setErrors(e => ({ ...e, [k]: undefined }));
  };

  async function placeOrder(e: FormEvent) {
    e.preventDefault();
    if (placing) return;
    const found = validate(form, zones.length > 0);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSubmitError('');
    setPlacing(true);
    try {
      const res = await apiGuestCodOrder({
        items: lines.map(l => ({ productId: l.productId, variantId: l.variantId, quantity: l.quantity })),
        contact: { name: form.name.trim(), phone: form.phone.replace(/[\s-]/g, ''), ...(form.email.trim() ? { email: form.email.trim() } : {}) },
        address: { addressLine1: form.address.trim(), city: form.city.trim() },
        ...(form.zoneId ? { shippingZoneId: form.zoneId } : {}),
        website,
      }, keyRef.current);
      setPlaced({ orders: res.data?.orders ?? [], phone: res.data?.contact?.phone ?? '' });
      try { sessionStorage.removeItem(GUEST_COD_STORAGE_KEY); } catch { /* storage blocked */ }
      if (state?.source === 'cart') { lines.forEach(l => removeGuestCartItem(l.variantId)); refetch(); }
      window.scrollTo({ top: 0 });
    } catch (err) {
      setSubmitError(orderErrorMessage(err));
      keyRef.current = newGuestOrderKey(); // a new attempt after a failure is a new order request
    } finally {
      setPlacing(false);
    }
  }

  // Signed-in buyers use the normal checkout (saved addresses, all payment methods).
  if (TokenStorage.isLoggedIn() && !placed) {
    if (state?.source === 'buyNow' && solo) {
      return <Navigate replace to={`/checkout?store=${encodeURIComponent(solo.storeId ?? '')}&buyNow=${solo.productId}:${solo.variantId}:${solo.quantity}`} />;
    }
    return <Navigate replace to="/checkout" />;
  }

  if (placed) {
    return (
      <div className="min-h-screen bg-cream">
        <BuyerNavbar variant="minimal" contextLabel="Checkout" hideCommerce />
        <div className="max-w-[640px] mx-auto px-4 md:px-6 py-6 md:py-10">
          <div className="bg-white rounded-[16px] border border-bone px-4 md:px-8 py-6 md:py-8 flex flex-col items-center text-center">
            <div className="w-[72px] h-[72px] rounded-full bg-success-bg flex items-center justify-center mb-5">
              <CheckCircle2 size={38} className="text-success" />
            </div>
            <h1 className="text-[24px] font-bold text-carbon leading-tight mb-2">Order placed!</h1>
            <p className="text-[13px] text-slate leading-[1.7] max-w-[380px] mb-5">
              We'll call or WhatsApp you{placed.phone ? <> on <span className="font-semibold text-carbon whitespace-nowrap">{placed.phone}</span></> : null} to confirm before delivery. Pay in cash when your order arrives.
            </p>
            {placed.orders.length > 0 && (
              <ul className="w-full max-w-[380px] flex flex-col gap-2 mb-6 text-start">
                {placed.orders.map(o => (
                  <li key={String(o.orderId)} className="flex items-center justify-between gap-3 rounded-xl border border-bone px-4 py-3 text-[13px]">
                    <span className="text-slate">Order <span className="font-semibold text-carbon">#{o.orderNumber ?? String(o.orderId).slice(-6)}</span></span>
                    {o.summary?.total != null && <span className="font-semibold text-carbon">{formatPrice(o.summary.total, o.currency ?? ORDER_CURRENCY)} on delivery</span>}
                  </li>
                ))}
              </ul>
            )}
            <div className="w-full max-w-[380px] flex flex-col gap-2">
              <Link to="/" className="block"><Button variant="primary" size="lg" fullWidth className="justify-center">Continue shopping</Button></Link>
              <Link to="/register" className="block"><Button variant="outline" size="md" fullWidth className="justify-center">Create an account to track future orders</Button></Link>
            </div>
            <p className="text-[12px] text-slate mt-4">Please keep your order number. Our team will share delivery updates when they call.</p>
          </div>
        </div>
        <Footer showNewsletter={false} />
      </div>
    );
  }

  if (!lines.length) {
    return (
      <div className="min-h-screen bg-cream">
        <BuyerNavbar variant="minimal" contextLabel="Checkout" hideCommerce />
        <div className="max-w-[560px] mx-auto px-4 md:px-6 py-10">
          <div className="bg-white rounded-xl border border-bone p-6 text-center">
            <h1 className="text-[20px] font-bold text-carbon mb-1">Nothing to check out</h1>
            <p className="text-[13px] text-slate mb-5">Choose an item and tap "Buy now – Cash on Delivery" to order without an account.</p>
            <Link to="/" className="inline-block"><Button variant="primary" size="md">Browse products</Button></Link>
          </div>
        </div>
        <Footer showNewsletter={false} />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-cream">
      <BuyerNavbar variant="minimal" contextLabel="Checkout" hideCommerce />

      <div className="max-w-[960px] mx-auto px-4 md:px-6 py-6 md:py-8">
        <Breadcrumb className="mb-4" items={[
          { label: 'Home', path: '/' },
          { label: 'Cart', path: '/cart' },
          { label: 'Cash on Delivery' },
        ]} />

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-6 items-start">
          <form noValidate onSubmit={placeOrder} className="relative bg-white rounded-xl border border-bone overflow-hidden">
            <div className="px-4 sm:px-6 pt-5 pb-4 border-b border-bone">
              <h1 className="text-[20px] font-bold text-carbon leading-tight">Cash on Delivery</h1>
              <p className="text-[12px] text-slate mt-[2px]">No account needed. Pay in cash when your order arrives.</p>
            </div>

            <div className="p-4 sm:p-6 flex flex-col gap-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-4">
                <AddrField label="Full name" required half value={form.name} onChange={set('name')} placeholder="Your name" autoComplete="name" error={errors.name} />
                <AddrField label="Mobile number" required half type="tel" inputMode="tel" autoComplete="tel" value={form.phone} onChange={set('phone')} placeholder="0300 1234567" error={errors.phone} hint="We'll call or WhatsApp this number to confirm." />
                <AddrField label="City" required half value={form.city} onChange={set('city')} placeholder="e.g. Karachi" autoComplete="address-level2" error={errors.city} />
                {zones.length > 0 && (
                  <AddrField label="Delivery area" required half value={form.zoneId} onChange={set('zoneId')} options={zoneOptions} optionLabels={zoneLabels} selectPlaceholder="Select delivery area" error={errors.zoneId} />
                )}
                <AddrField label="Delivery address" required value={form.address} onChange={set('address')} placeholder="House no., street, area" autoComplete="street-address" error={errors.address} />
                <AddrField label="Email (optional)" type="email" inputMode="email" autoComplete="email" value={form.email} onChange={set('email')} placeholder="you@example.com" error={errors.email} hint="For order updates by email." />
              </div>

              {/* Honeypot: hidden from people and screen readers; bots that fill every field are refused. */}
              <div aria-hidden="true" className="absolute -left-[9999px] w-px h-px overflow-hidden">
                <label>Website<input tabIndex={-1} autoComplete="off" value={website} onChange={e => setWebsite(e.target.value)} name="website" /></label>
              </div>

              {codBlocked && (
                <div role="alert" className="flex items-start gap-2 text-[12px] text-error bg-error-bg border border-error-border rounded-[8px] px-3 py-2">
                  <AlertCircle size={13} className="flex-shrink-0 mt-[2px]" />
                  <span>Cash on Delivery is not available for this item. Please sign in to pay another way.</span>
                </div>
              )}
              {submitError && (
                <div role="alert" className="flex items-start gap-2 text-[12px] text-error bg-error-bg border border-error-border rounded-[8px] px-3 py-2">
                  <AlertCircle size={13} className="flex-shrink-0 mt-[2px]" />
                  <span>{submitError}</span>
                </div>
              )}

              <Button type="submit" variant="primary" size="lg" fullWidth className="justify-center" loading={placing} disabled={placing || codBlocked}>
                Place order · Pay {formatPrice(total, ORDER_CURRENCY)} on delivery
              </Button>
              <p className="text-[12px] text-slate text-center m-0">
                Have an account? <Link to={`/login?redirect=${encodeURIComponent(location.pathname)}`} className="font-semibold text-brand-orange hover:underline">Sign in</Link> to use saved addresses.
              </p>
            </div>
          </form>

          <div className="bg-white rounded-xl border border-bone p-6 lg:sticky top-20">
            <p className="text-[15px] font-bold text-carbon mb-[18px]">Order Summary</p>
            <div className="flex flex-col gap-3 mb-5">
              {lines.map(l => (
                <div key={l.variantId} className="flex items-center gap-3 text-[12px]">
                  {l.image ? <img src={l.image} alt="" className="w-10 h-10 rounded-lg object-cover border border-bone flex-shrink-0" /> : null}
                  <span className="flex-1 min-w-0 text-carbon truncate">
                    {l.name}
                    <span className="text-slate ms-1">×{l.quantity}</span>
                  </span>
                  <span className="font-medium text-carbon flex-shrink-0">{formatPrice(lineTotal(l), ORDER_CURRENCY)}</span>
                </div>
              ))}
            </div>
            <div className="h-px bg-bone mb-4" />
            <div className="flex flex-col gap-3 mb-4">
              <div className="flex justify-between text-[13px]">
                <span className="text-slate">Subtotal ({itemCount} {itemCount === 1 ? 'item' : 'items'})</span>
                <span className="font-semibold text-carbon">{formatPrice(subtotal, ORDER_CURRENCY)}</span>
              </div>
              <div className="flex justify-between text-[13px]">
                <span className="text-slate">Delivery</span>
                <span className={deliveryFee == null ? 'text-slate font-medium' : 'font-semibold text-carbon'}>
                  {deliveryFee == null ? 'Added when placed' : shippingFeeLabel(deliveryFee, ORDER_CURRENCY)}
                </span>
              </div>
            </div>
            <div className="h-px bg-bone mb-4" />
            <div className="flex justify-between text-[16px] font-bold mb-4">
              <span className="text-carbon">Total</span>
              <span className="text-carbon">{formatPrice(total, ORDER_CURRENCY)}</span>
            </div>
            <p className="flex items-start gap-2 text-[12px] text-slate m-0">
              <Truck size={14} className="flex-shrink-0 mt-[1px]" />
              Pay in cash on delivery. We confirm every order by phone before it ships.
            </p>
          </div>
        </div>
      </div>

      <Footer showNewsletter={false} />
    </div>
  );
}

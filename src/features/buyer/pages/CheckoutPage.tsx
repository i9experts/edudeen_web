import { useState, useEffect, useRef } from 'react';
import { titleCaseName } from '@/utils/formatName';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useCartContext } from '@/contexts/CartContext';
import { useBuyNowCart } from '@/hooks/useBuyNowCart';
import { apiAddToCart } from '@/api/services/cart';
import { TokenStorage } from '@/api/services/auth';
import { useShippingZones } from '@/hooks/shipping/useShippingZones';
import { usePickupPoints, usePickupCities } from '@/hooks/shipping/usePickupPoints';
import { shippingZoneLabel, zonesForAddress, type ShippingZone } from '@/api/services/shipping';

// Offered only while no shipping zones exist at all, so a physical order can
// still be placed (free shipping) before an admin sets up delivery prices.
const STANDARD_DELIVERY: ShippingZone = {
  _id: '__standard', country: 'Pakistan', province: null, city: null, shippingPrice: 0,
  estimatedDeliveryTime: '', status: 'active', isDelete: false, createdAt: '', updatedAt: '',
};
const zoneTitle = (z: ShippingZone) => (z._id === STANDARD_DELIVERY._id ? 'Delivery arranged by the seller' : shippingZoneLabel(z));
// Zone prices are always PKR, whatever currency the checkout is in.
/** The one shared address formatter: skips blanks and repeats, so "Karachi, Karachi, Sindh" reads "Karachi, Sindh". */
const dedupeAddressParts = formatAddress;
// A zone's own list price is only an option price: the real fee is priced by the server at checkout (a seller's own charge may
// replace it), and the "standard delivery" placeholder has no price at all - so neither may read "Free" before that.
const zonePrice = (z: ShippingZone) => (z._id === STANDARD_DELIVERY._id ? shippingFeeLabel(null) : shippingFeeLabel(z.shippingPrice, 'PKR'));
import { apiGetMyAddresses, type Address, type AddressPayload } from '@/api/services/address';
import { apiCreateCheckout, apiApplyCoupon, apiRemoveCoupon, apiApplyGiftCard, apiRemoveGiftCard, type Checkout, type CheckoutSummary, type CheckoutCodInfo } from '@/api/services/checkout';
import { apiPlaceCodOrder, apiPlaceFreeOrder, apiPlaceWalletOrder, apiInitiatePayment, apiGetPaymentStatus } from '@/api/services/payment';
import {
  apiGetManualPaymentBankDetails, apiSubmitManualPayment,
  type ManualPaymentBankDetails, type ManualPaymentOrderSummary,
} from '@/api/services/manualPayment';
import { apiGetCurrentRates } from '@/api/services/exchangeRate';
import { Button } from '@/components/comman/ui/Button';
import { SkeletonBox, BuyerNavbar, Breadcrumb } from '@/components/comman/ui';
import { StripeCardPayment, isStripeConfigured } from '@/features/buyer/components/StripeCardPayment';
import { PickupPointPicker } from '@/features/buyer/components/PickupPointPicker';
import { HostedPayButton } from '@/features/buyer/components/HostedPayButton';
import { CodPhoneConfirm } from '@/features/buyer/components/CodPhoneConfirm';
import { GiftOptions } from '@/features/buyer/components/GiftOptions';
import { isHostedProvider } from '@/api/services/payment';
import { AddressForm, EMPTY_ADDRESS_FORM, addressFromProfile, saveNewAddress } from '@/features/buyer/components/AddressForm';
import { useGetProfile } from '@/hooks/auth/useGetProfile';
import {
  MapPin, Truck, CreditCard, CheckCircle2,
  ChevronRight, AlertCircle, PackageCheck,
  Banknote, ShieldCheck, ArrowDownCircle, Download, Clock, Loader2,
  SplitSquareHorizontal, Landmark, Wallet,
} from 'lucide-react';
import { PremiumChip } from '@/components/comman/marketplace/PremiumBits';
import { usePremium } from '@/hooks/usePremium';
import { BankDetailsCard, ProofFields } from '@/features/buyer/components/BankDetailsCard';
import { clsx } from 'clsx';
import { formatPrice } from '@/utils/formatPrice';
import { convertWithSnapshots } from '@/utils/currency';
import { computeCartTotals } from '@/utils/cartTotals';
import { useCurrencyPreference } from '@/contexts/CurrencyPreferenceContext';
import { maskPhone, formatAddress, formatPhone } from '@/utils/formatAddress';
import { sumQuantity, itemsLabel, shippingFeeLabel } from '@/utils/cartLabels';
import { FreeDeliveryBanner, FreeDeliveryModal } from '@/features/buyer/components/FreeDeliveryOffer';
import { apiCheckoutDeliveryOffer, apiChooseDeliveryOffer, type CheckoutDeliveryOffer, type OfferChoice } from '@/api/services/deliveryOffer';

// ── Step badge ────────────────────────────────────────────────────────────────
/** A raw "Internal server error" / empty message is never shown to the buyer; real server messages (4xx) are. */
function checkoutErrorMessage(err: unknown): string {
  const m = err instanceof Error ? err.message.trim() : '';
  if (!m || /internal server error|request failed with status|network error|timeout/i.test(m)) {
    return "We couldn't start your checkout right now. Please try again - your cart is safe.";
  }
  return m;
}

/** Checkout creation error: clear text plus a Retry button. */
function CheckoutErrorBox({ message, onRetry, busy }: { message: string; onRetry: () => void; busy?: boolean }) {
  return (
    <div role="alert" className="flex flex-wrap items-center gap-2 text-[12px] text-error bg-error-bg border border-error-border rounded-[8px] px-3 py-2">
      <AlertCircle size={13} className="flex-shrink-0" />
      <span className="flex-1 min-w-[160px]">{message}</span>
      <button type="button" onClick={onRetry} disabled={busy} className="font-semibold underline disabled:opacity-50">Retry</button>
    </div>
  );
}

// The numbered stepper at the top is the only place with step numbers; the accordion headers just show a tick once done.
function StepBadge({ done }: { n: number; active: boolean; done: boolean }) {
  return done ? <CheckCircle2 size={18} className="text-success flex-shrink-0" /> : null;
}

// ── Card payment slot — shows the real Stripe form once configured, a clear
// "coming soon" notice otherwise. Never a dead-end silent button. ─────────────
function CardPaymentSlot({
  checkoutReady, clientSecret, initiating, initiateError, polling, amount, currency, onConfirmed,
}: {
  checkoutReady:  boolean;
  clientSecret:   string | null;
  initiating:     boolean;
  initiateError:  string;
  polling:        boolean;
  amount:         number;
  currency:       string;
  onConfirmed:    () => void;
}) {
  if (!isStripeConfigured()) {
    return (
      <div className="flex items-start gap-2 text-[12px] text-charcoal bg-cream border border-bone rounded-[8px] px-3 py-3">
        <Clock size={14} className="mt-[1px] flex-shrink-0 text-slate" />
        <div>
          <p className="font-semibold text-carbon mb-[2px]">Card payment isn't available yet</p>
          <p className="text-slate">Online card payment is still being set up. Please choose another payment method above, or come back later — your cart will be saved.</p>
        </div>
      </div>
    );
  }

  if (polling) {
    return (
      <div className="flex flex-col items-center gap-2 py-6 text-center">
        <Loader2 size={22} className="animate-spin text-brand-orange" />
        <p className="text-[13px] font-medium text-carbon">Confirming your payment…</p>
        <p className="text-[11px] text-slate">This only takes a moment.</p>
      </div>
    );
  }

  if (!checkoutReady || initiating) {
    return (
      <div className="flex flex-col gap-3">
        <SkeletonBox height={44} rounded="8px" />
        <SkeletonBox height={48} rounded="12px" />
      </div>
    );
  }

  if (initiateError) {
    return (
      <div className="flex items-start gap-2 text-[12px] text-error bg-error-bg border border-error-border rounded-[8px] px-3 py-2">
        <AlertCircle size={13} className="mt-[1px] flex-shrink-0" />
        {initiateError}
      </div>
    );
  }

  if (!clientSecret) return null;

  return <StripeCardPayment clientSecret={clientSecret} amount={amount} currency={currency} onConfirmed={onConfirmed} />;
}

// ── Shown when a cart with digital items has no payment method that can
// complete it right now. Digital downloads are delivered instantly, so they
// must be paid up front (card, or bank transfer when enabled) — never cash
// on delivery. Physical items can still be bought on their own. ─────────────
function DigitalPaymentNotice({
  physicalCount, onPhysicalOnly, onBack,
}: {
  physicalCount:  number;
  onPhysicalOnly: () => void;
  onBack:         () => void;
}) {
  return (
    <div className="flex flex-col gap-3 text-[12px] text-charcoal bg-cream border border-bone rounded-[10px] px-4 py-4">
      <div className="flex items-start gap-2">
        <Download size={14} className="mt-[1px] flex-shrink-0 text-[#3851d1]" />
        <div>
          <p className="font-semibold text-carbon mb-[2px]">No payment method is available right now</p>
          <p className="text-slate leading-[1.6]">
            Digital resources are delivered instantly, so they are paid for online — not with cash on delivery.
            {' '}Edudeen has not turned on an online payment method for this order yet. Your items stay safely in your cart,
            and you can check back soon or contact support.
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        {physicalCount > 0 && (
          <Button variant="primary" size="sm" onClick={onPhysicalOnly} className="gap-1">
            Check out {physicalCount} physical {physicalCount === 1 ? 'item' : 'items'} now <ChevronRight size={14} />
          </Button>
        )}
        <Button variant="outline" size="sm" onClick={onBack}>Back to Cart</Button>
        <Link to="/contact-us" className="text-[12px] font-semibold underline text-carbon self-center">Contact support</Link>
      </div>
    </div>
  );
}

// ── Manual Bank Transfer slot — Pakistan track. Fetches the platform (admin-configured)
// payment account, shows the PKR amount to transfer, and submits the buyer's
// proof (order is created + proof recorded in one call, `paymentStatus:
// 'pending_verification'` until an admin reviews it). ───────────────────────
function ManualBankTransferSlot({
  checkoutId, amount, currency, fxSnapshots, onSubmitted,
}: {
  checkoutId:  string;
  /** Total in the checkout's own currency. */
  amount:      number;
  currency:    string;
  fxSnapshots?: Checkout['fxSnapshots'];
  onSubmitted: (orders: ManualPaymentOrderSummary[], amountPKR: number) => void;
}) {
  // PKR/USD rate — exactly what the backend charges with
  // (PaymentService.manualBankTransferPayment): the checkout's own frozen
  // FX snapshot first, else the current FX Settings rate (the same
  // /exchange-rate/current source CurrencyPreferenceContext uses). Never the
  // legacy ManualPaymentConfig.usdToPkrRate, which the backend no longer uses.
  const snapshotRate = fxSnapshots?.find(s => s.currency === 'PKR')?.ratePerUSD ?? null;
  const [liveRate, setLiveRate] = useState<number | null>(null);
  useEffect(() => {
    if (currency === 'PKR' || snapshotRate) return;
    let cancelled = false;
    apiGetCurrentRates()
      .then(res => { if (!cancelled) setLiveRate(res.data?.PKR?.ratePerUSD ?? null); })
      .catch(() => { /* fall back to showing the checkout-currency amount only */ });
    return () => { cancelled = true; };
  }, [currency, snapshotRate]);
  const usdToPkr = currency === 'PKR' ? 1 : (snapshotRate ?? liveRate);
  // Only USD and PKR checkouts exist today (SUPPORTED_CURRENCIES).
  const amountPKR = currency === 'PKR' ? amount : usdToPkr ? Math.round(amount * usdToPkr * 100) / 100 : null;
  const [bankDetails, setBankDetails]   = useState<ManualPaymentBankDetails | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(true);
  const [detailsError, setDetailsError] = useState('');
  const [file, setFile]                 = useState<File | null>(null);
  const [transactionReference, setTransactionReference] = useState('');
  const [senderName, setSenderName]     = useState('');
  const [submitting, setSubmitting]     = useState(false);
  const [error, setError]               = useState('');
  // Unique per mount, not per checkout — a fixed key would let one
  // interrupted submit permanently block every retry via the backend's
  // IdempotencyInterceptor ("already being processed" forever).
  const [idempotencyKey] = useState(() => `manual-pay-${checkoutId}-${Date.now()}-${Math.random().toString(36).slice(2)}`);

  useEffect(() => {
    let cancelled = false;
    apiGetManualPaymentBankDetails(checkoutId)
      .then(res => { if (!cancelled) setBankDetails(res.data); })
      .catch(err => { if (!cancelled) setDetailsError(err instanceof Error ? err.message : 'Bank transfer is not available right now.'); })
      .finally(() => { if (!cancelled) setLoadingDetails(false); });
    return () => { cancelled = true; };
  }, [checkoutId]);

  async function handleSubmit() {
    if (!file) { setError('Please upload a screenshot or photo of your transfer receipt.'); return; }
    setSubmitting(true);
    setError('');
    try {
      const res = await apiSubmitManualPayment(
        checkoutId, file,
        { transactionReference: transactionReference || undefined, senderName: senderName || undefined },
        idempotencyKey,
      );
      onSubmitted(res.data.orders, res.data.proof.amountPKR);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit payment proof. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  if (loadingDetails) {
    return (
      <div className="flex flex-col gap-3">
        <SkeletonBox height={140} rounded="10px" />
        <SkeletonBox height={44} rounded="8px" />
      </div>
    );
  }

  if (detailsError || !bankDetails) {
    return (
      <div className="flex items-start gap-2 text-[12px] text-error bg-error-bg border border-error-border rounded-[8px] px-3 py-2">
        <AlertCircle size={13} className="mt-[1px] flex-shrink-0" />
        {detailsError || 'Bank transfer is not available right now.'}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <BankDetailsCard
        bankDetails={bankDetails}
        amountText={amountPKR != null
          ? formatPrice(amountPKR, 'PKR')
          : formatPrice(amount, currency)}
        note={currency !== 'PKR' && (
          <p className="text-[10.5px] text-slate">
            {amountPKR != null && usdToPkr
              ? <>≈ {formatPrice(amount, currency)} at PKR {usdToPkr.toLocaleString(undefined, { maximumFractionDigits: 2 })}/USD</>
              : 'The exact PKR amount is confirmed when you submit your proof.'}
          </p>
        )}
      />

      <ProofFields
        file={file} onFile={setFile}
        transactionReference={transactionReference} onTransactionReference={setTransactionReference}
        senderName={senderName} onSenderName={setSenderName}
      />

      {error && (
        <div className="flex items-start gap-2 text-[12px] text-error bg-error-bg border border-error-border rounded-[8px] px-3 py-2">
          <AlertCircle size={13} className="mt-[1px] flex-shrink-0" />
          {error}
        </div>
      )}

      <Button
        variant="primary" size="lg" fullWidth
        loading={submitting}
        icon={!submitting && <PackageCheck size={16} />}
        onClick={handleSubmit}
        className="gap-2 justify-center"
      >
        {submitting ? 'Submitting…' : "I've Made the Transfer"}
      </Button>
    </div>
  );
}

const COURIER_LABEL: Record<string, string> = { tcs: 'TCS', leopards: 'Leopards', postex: 'PostEx' };

/** 'Delivery by TCS · Overnight · about 2 days' for a package priced by an Edudeen courier; nothing otherwise. */
function DeliveryVia({ line, block }: { line: { courier?: string | null; service?: string | null; etaDays?: number | null }; block?: boolean }) {
  const name = line.courier ? COURIER_LABEL[line.courier] ?? line.courier : null;
  const eta = typeof line.etaDays === 'number' && line.etaDays > 0 ? line.etaDays : null;
  if (!name && !eta) return null;
  return (
    <span className={`${block ? 'block ' : ''}text-[12px] text-slate font-normal`}>
      {name && <><span>Delivery by</span> {name}</>}
      {line.service && <> · {line.service}</>}
      {eta && <> · <span>about</span> {eta} <span>{eta === 1 ? 'day' : 'days'}</span></>}
    </span>
  );
}

// Cash due for one seller's package: that store's item totals + its own shipping (null when unknown).
function packageTotal(
  checkout: { items: { storeId?: string; totalPrice: number }[] },
  line: { storeId: string; fee?: number; shippingFee?: number },
): number | null {
  const mine = checkout.items.filter(i => i.storeId === line.storeId);
  if (mine.length === 0) return null;
  return mine.reduce((s, i) => s + (i.totalPrice || 0), 0) + (line.fee ?? line.shippingFee ?? 0);
}

// The method the buyer last confirmed on the Payment step (fast track only skips that step for the same method).
const CONFIRMED_METHOD_KEY = 'edudeen.checkout.confirmedMethod';
function readConfirmedMethod(): string | null {
  try { return localStorage.getItem(CONFIRMED_METHOD_KEY); } catch { return null; }
}
function saveConfirmedMethod(m: string) {
  try { localStorage.setItem(CONFIRMED_METHOD_KEY, m); } catch { /* storage blocked: fast track just stays off */ }
}

// ── Payment method labels ─────────────────────────────────────────────────────
const PAYMENT_LABELS: Record<string, { label: string; desc: string; Icon: React.ElementType }> = {
  free:             { label: 'Free order',           desc: 'Nothing to pay — just confirm',   Icon: PackageCheck },
  stripe:           { label: 'Credit / Debit Card',  desc: 'Secure payment via Stripe',       Icon: CreditCard },
  cash_on_delivery: { label: 'Cash on Delivery',     desc: 'Pay when your order arrives',     Icon: Banknote   },
  // Mixed carts only — desc is overridden with the real digital/physical
  // amounts wherever this is rendered (see the payment-method list below).
  split:            { label: 'Card + Cash on Delivery', desc: 'Pay for digital items now, physical items on delivery', Icon: SplitSquareHorizontal },
  manual_bank_transfer: { label: 'Bank Transfer', desc: 'Transfer to our account and upload your receipt', Icon: Landmark },
  wallet:           { label: 'Edudeen Wallet',       desc: 'Pay the full amount from your wallet balance', Icon: Wallet },
  jazzcash:         { label: 'JazzCash',            desc: 'Pay with your JazzCash wallet or card', Icon: Banknote },
  easypaisa:        { label: 'Easypaisa',            desc: 'Pay with your Easypaisa wallet or card', Icon: Banknote },
};

// ── Shared payment-method radio list — used by both the digital single-step
// flow and the physical flow's step 3 (their surrounding layout differs, but
// the list of options and how a method is selected is identical). ──────────
function PaymentMethodOptions({
  methods, selectedMethod, onSelect, summary, currency, moreSoon,
}: {
  methods:        string[];
  /** Some methods were hidden because they can't be used right now. */
  moreSoon?:      boolean;
  selectedMethod: string | null;
  onSelect:       (m: string) => void;
  summary:        CheckoutSummary | null;
  currency:       string | undefined;
}) {
  return (
    <div className="flex flex-col gap-3">
      {methods.map(method => {
        const meta = PAYMENT_LABELS[method] ?? { label: method, desc: '', Icon: CreditCard };
        const { label, Icon } = meta;
        const desc = method === 'split' && summary?.digitalSubtotal != null && summary?.physicalSubtotal != null
          ? `Pay ${formatPrice(summary.digitalSubtotal, currency)} now, ${formatPrice(summary.physicalSubtotal, currency)} on delivery`
          : meta.desc;
        const unavailable = (method === 'stripe' || method === 'split') && !isStripeConfigured();
        return (
          <label
            key={method}
            className={clsx(
              'flex gap-3 p-4 rounded-[10px] border transition-colors',
              unavailable
                ? 'cursor-not-allowed opacity-60 border-bone bg-cream'
                : selectedMethod === method
                  ? 'cursor-pointer border-brand-orange bg-brand-pale-orange'
                  : 'cursor-pointer border-bone bg-cream hover:border-[#c5c4bc]',
            )}
          >
            <input
              type="radio" name="payment"
              className="mt-[3px] accent-brand-orange flex-shrink-0 disabled:cursor-not-allowed"
              checked={selectedMethod === method}
              disabled={unavailable}
              onChange={() => onSelect(method)}
            />
            <div className="flex items-center gap-3 flex-1">
              <div className="w-9 h-9 rounded-[8px] bg-bone flex items-center justify-center flex-shrink-0">
                <Icon size={17} className="text-graphite" />
              </div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <p className="text-[13px] font-semibold text-carbon">{label}</p>
                  {unavailable && (
                    <span className="text-[10px] font-semibold px-2 py-[1px] rounded-full bg-bone text-slate">
                      Not available yet
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate">{desc}</p>
              </div>
            </div>
          </label>
        );
      })}
      {moreSoon && <p className="text-[11px] text-slate m-0">More payment options coming soon</p>}
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export function CheckoutPage() {
  usePageTitle('Checkout');
  const navigate  = useNavigate();

  // The one point in the buyer flow that actually requires login — browsing
  // and Add to Cart both work as a guest (see CartContext's guest cart). A
  // modal sign-in gate (same mechanism already used for wishlist/follow)
  // instead of a full-page redirect to /login — the checkout page never
  // unmounts, so once the modal resolves the cart (already merged onto the
  // real account via CartContext's 'edudeen:auth-login' listener) is right
  // there waiting, no bounce back-and-forth needed.
  const [, setAuthTick] = useState(0);
  useEffect(() => {
    const onLogin = () => setAuthTick(t => t + 1);
    window.addEventListener('edudeen:auth-login', onLogin);
    return () => window.removeEventListener('edudeen:auth-login', onLogin);
  }, []);
  const loggedIn = TokenStorage.isLoggedIn();

  // Every hook below still runs regardless of login state (CartContext
  // already supports a guest cart) — the actual "not signed in" branch is
  // rendered further down, after every hook in this component has been
  // called, never before (an early return up here would make React call a
  // different number of hooks on the next render the instant login succeeds
  // and this same component instance re-renders instead of navigating away).
  const { cart: ctxCart, loading: ctxCartLoading, clearCart, refetch: refetchCart } = useCartContext();
  // `?buyNow=productId:variantId:qty` — a Buy Now purchase: only that line, at that quantity. It is priced by the
  // server without touching the buyer's real cart, so the page shows that one line instead of the cart.
  const [searchParams] = useSearchParams();
  const [buyNowProduct, buyNowVariant, buyNowQtyRaw] = (searchParams.get('buyNow') ?? '').split(':');
  const buyNow = buyNowProduct && buyNowVariant
    ? { productId: buyNowProduct, variantId: buyNowVariant, quantity: Math.min(99, Math.max(1, Number.parseInt(buyNowQtyRaw ?? '1', 10) || 1)) }
    : null;
  const buyNowCart = useBuyNowCart(buyNow, loggedIn);
  // Older API without the Buy Now endpoint: add the item to the cart and continue with a normal checkout.
  const legacyBuyNowRef = useRef(false);
  useEffect(() => {
    if (!buyNow || !buyNowCart.legacy || legacyBuyNowRef.current) return;
    legacyBuyNowRef.current = true;
    const store = searchParams.get('store') ?? undefined;
    apiAddToCart(buyNow.productId, buyNow.variantId, store, buyNow.quantity)
      .then(() => refetchCart())
      .then(() => navigate(store ? `/checkout?store=${encodeURIComponent(store)}` : '/checkout', { replace: true }))
      .catch(() => navigate('/cart', { replace: true }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [buyNowCart.legacy]);
  const cart = buyNow ? buyNowCart.cart : ctxCart;
  const cartLoading = buyNow ? buyNowCart.loading : ctxCartLoading;
  // Before the checkout exists (steps 1-2) the sidebar shows the cart's own figures in the buyer's display currency,
  // through the same maths as the Cart page; from step 3 on the server's checkout is the source of truth.
  const { currency: displayCurrency, convert: convertToDisplay, chargeCurrency } = useCurrencyPreference();

  // On the main marketplace site the cart can span several stores. With no `?store=` the API builds ONE
  // checkout for every store's items (one payment, one order per store); `?store=` limits it to a single
  // store (the cart page's "one store at a time" link, needed for Cash on Delivery across stores).
  const checkoutStoreId = searchParams.get('store') ?? cart?.storeId ?? undefined;

  // One unified checkout for the chosen store's cart, mixed physical+digital
  // included (Amazon/Alibaba/Shopify/Daraz all check out a mixed cart as one
  // order — splitting it into two separate checkouts was the old behavior
  // here and it under-charged the displayed total while still billing the
  // full cart server-side, since the backend was never told to filter by type).
  // `?only=physical` — the buyer chose to check out just the physical items
  // (e.g. no online payment rail is available yet for the digital ones).
  // Digital items stay in the cart; the backend removes only what was bought.
  const physicalOnly = searchParams.get('only') === 'physical';
  // The Buy Now cart already holds exactly the chosen line and quantity, so no re-filtering is needed for it.
  const cartItems  = (cart?.items ?? [])
    .filter(i => !checkoutStoreId || !i.storeId || i.storeId === checkoutStoreId)
    .filter(i => !physicalOnly || i.type !== 'digital');
  const checkoutItemsPayload = physicalOnly && !buyNow
    ? cartItems.map(i => ({ productId: i.productId, variantId: i.productVariantId }))
    : undefined;
  const checkoutCount = cartItems.reduce((s, i) => s + i.quantity, 0);
  // '1 product · 2 items' when a line has quantity > 1, plain 'N items' otherwise.
  const orderCountLabel = cartItems.length > 0 && cartItems.length !== checkoutCount
    ? `${cartItems.length} product${cartItems.length !== 1 ? 's' : ''} · ${itemsLabel(checkoutCount)} in this order`
    : `${itemsLabel(checkoutCount)} in this order`;
  const hasDigital = cartItems.some(i => i.type === 'digital');
  // Fully-digital carts skip address/shipping entirely; a mixed cart still
  // needs both, for its physical items — so this only means "skip the
  // shipping steps", not "no digital items in this order".
  const isDigital  = cartItems.length > 0 && cartItems.every(i => i.type === 'digital');

  // Step: 1 = address, 2 = shipping, 3 = payment method (selection only), 4 = review & confirm
  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);

  // Address dropdown open state
  const [addrDropOpen, setAddrDropOpen] = useState(false);
  const addrDropRef = useRef<HTMLDivElement>(null);
  const shippingDropRef = useRef<HTMLDivElement>(null);

  // Address
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [addrLoading, setAddrLoading] = useState(true);
  // Sign-up name/phone/address, used to pre-fill a first delivery address.
  // Re-read after an in-place sign-in (the cache held null while signed out).
  const { profile, loading: profileLoading, refetch: refetchProfile } = useGetProfile();
  useEffect(() => {
    if (loggedIn && !profile && !profileLoading) refetchProfile();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedIn]);
  const [selectedAddr, setSelectedAddr] = useState<Address | null>(null);

  // Shipping
  const { zones, loading: zonesLoading, error: zonesError, refetch: refetchZones } = useShippingZones();
  const [selectedZoneId, setSelectedZoneId] = useState<string | null>(null);
  const [shippingDropOpen, setShippingDropOpen] = useState(false);

  // Pickup points in the address's city: an extra way to receive physical items (never chosen automatically).
  const [deliveryMode, setDeliveryMode] = useState<'home' | 'pickup'>('home');
  const [selectedPickupId, setSelectedPickupId] = useState<string | null>(null);
  // The buyer may collect in another city (e.g. near work): default = their address city when it has points, else the first city that has.
  const { cities: pickupCities, loading: pickupCitiesLoading } = usePickupCities(!isDigital && loggedIn);
  const [pickupCityChoice, setPickupCityChoice] = useState<string | null>(null);
  const addrCityKey = (selectedAddr?.city ?? '').trim().toLowerCase();
  const pickupCity =
    pickupCityChoice && pickupCities.some(c => c.city.toLowerCase() === pickupCityChoice.toLowerCase()) ? pickupCityChoice
    : pickupCities.find(c => c.city.toLowerCase() === addrCityKey)?.city ?? pickupCities[0]?.city ?? '';
  const { points: pickupPoints, loading: pickupPointsLoading } = usePickupPoints(pickupCity, !isDigital && loggedIn);
  const pickupLoading = pickupCitiesLoading || pickupPointsLoading;
  const pickupAvailable = !isDigital && pickupCities.length > 0;
  const selectedPickup = deliveryMode === 'pickup' ? pickupPoints.find(p => p._id === selectedPickupId) ?? null : null;
  // A point that is no longer offered (other city, deactivated) can't stay selected.
  useEffect(() => {
    if (selectedPickupId && !pickupLoading && !pickupPoints.some(p => p._id === selectedPickupId)) setSelectedPickupId(null);
    if (!pickupLoading && pickupPoints.length === 0 && deliveryMode === 'pickup') setDeliveryMode('home');
  }, [pickupPoints, pickupLoading, selectedPickupId, deliveryMode]);

  // Close either dropdown on an outside click or Escape — matches the
  // click-outside/Escape convention every other dropdown in this app follows.
  useEffect(() => {
    if (!addrDropOpen && !shippingDropOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { setAddrDropOpen(false); setShippingDropOpen(false); }
    };
    const onClickOutside = (e: MouseEvent) => {
      if (addrDropOpen && addrDropRef.current && !addrDropRef.current.contains(e.target as Node)) setAddrDropOpen(false);
      if (shippingDropOpen && shippingDropRef.current && !shippingDropRef.current.contains(e.target as Node)) setShippingDropOpen(false);
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onClickOutside);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onClickOutside);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addrDropOpen, shippingDropOpen]);

  // Checkout creation (step 2 → 3)
  const [creatingCheckout, setCreatingCheckout] = useState(false);
  const [checkoutError, setCheckoutError] = useState('');
  const [digitalRetry, setDigitalRetry] = useState(0);
  const [checkout, setCheckout] = useState<Checkout | null>(null);
  // Blank until the checkout has loaded — never guess a currency (it used to flash "$" for a Rs order).
  const checkoutCur = checkout?.currency ?? displayCurrency;
  const [summary, setSummary] = useState<CheckoutSummary | null>(null);
  const [allowedMethods, setAllowedMethods] = useState<string[]>([]);
  // Admin's Cash on Delivery limit / fee per package (checkout currency), from createCheckout.
  const [codInfo, setCodInfo] = useState<CheckoutCodInfo | null>(null);

  // Payment
  const [selectedMethod, setSelectedMethod] = useState<string | null>(null);
  // Free delivery offer (popup once per checkout when the order qualifies).
  const [deliveryOffer, setDeliveryOffer] = useState<CheckoutDeliveryOffer | null>(null);
  const [offerModal, setOfferModal] = useState(false);
  const [offerBusy, setOfferBusy] = useState<OfferChoice | 'none' | null>(null);
  const [offerError, setOfferError] = useState('');
  const offerAskedFor = useRef<string | null>(null);
  const [placing,     setPlacing]     = useState(false);
  const [placeError,  setPlaceError]  = useState('');
  // Checkout id whose delivery phone the buyer confirmed with a code (Trust & Safety, risky COD orders).
  const [codOtpFor, setCodOtpFor] = useState<string | null>(null);

  // Manual bank transfer — set once the buyer submits their proof; short-
  // circuits the whole page to a confirmation screen instead of reusing
  // /order-success, since that page expects a richer PlacedOrder shape than
  // this flow's response provides (order created + proof recorded in one
  // call, no per-item/address breakdown returned).
  const [manualPaymentResult, setManualPaymentResult] = useState<{ orders: ManualPaymentOrderSummary[]; amountPKR: number } | null>(null);

  // Card payment (Stripe) — clientSecret drives the embedded PaymentElement form;
  // pollingStatus drives the "confirming your payment…" state after the buyer submits.
  const [clientSecret,        setClientSecret]        = useState<string | null>(null);
  // Which mode the current clientSecret's PaymentIntent was created for — lets
  // the initiate-payment effect below tell "buyer switched stripe↔split" apart
  // from "nothing changed", since 'full' and 'split' charge different amounts.
  const [clientSecretMode,    setClientSecretMode]    = useState<'full' | 'split' | null>(null);
  const secretTotalRef = useRef<string>('');
  // The amount actually being charged right now (from the initiate-payment
  // response) — not the same as `total` once 'split' only charges the
  // digital portion, so the "Pay $X" button must reflect this, not `total`.
  const [chargeAmount,        setChargeAmount]        = useState<number | null>(null);
  const [initiatingPayment,   setInitiatingPayment]   = useState(false);
  const [initiatePaymentErr,  setInitiatePaymentErr]  = useState('');
  const [pollingStatus,       setPollingStatus]       = useState(false);
  const pollTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pollGiveUp = useRef<ReturnType<typeof setTimeout> | null>(null);
  const placeInFlight = useRef(false);

  // Coupon
  const [couponInput,   setCouponInput]   = useState('');
  const { coupon: premiumCoupon } = usePremium();
  const [couponBusy,    setCouponBusy]    = useState(false);
  const [couponError,   setCouponError]   = useState('');
  // Explicit "it worked, here's how much" confirmation — shown once right
  // after a successful apply, matching how Amazon/Shopify confirm a promo
  // code rather than just letting a summary line quietly appear.
  const [couponSuccessMsg, setCouponSuccessMsg] = useState('');

  // Gift card — kept in its own checkout slot alongside a coupon (see
  // Checkout.giftCardCode), so this is a fully separate apply/remove flow.
  const [giftCardInput,   setGiftCardInput]   = useState('');
  const [giftCardBusy,    setGiftCardBusy]    = useState(false);
  const [giftCardError,   setGiftCardError]   = useState('');
  const [giftCardSuccessMsg, setGiftCardSuccessMsg] = useState('');

  // Cash on Delivery can't cover a digital item — it's delivered instantly, long
  // before any cash changes hands, so a buyer could take the download and then
  // refuse the COD payment at the door. Any digital item in the order (mixed
  // or pure-digital) forces card payment for the whole order instead.
  const effectiveMethods = hasDigital
    ? allowedMethods.filter(m => m !== 'cash_on_delivery')
    : allowedMethods;

  // Methods the buyer can actually complete right now (card/split need Stripe
  // configured). If a cart with digital items has none, it's not a dead end:
  // explain why and offer to check out the physical items on their own.
  const usableMethods = effectiveMethods.filter(m => !((m === 'stripe' || m === 'split') && !isStripeConfigured()));
  const digitalPaymentBlocked = hasDigital && !!checkout && usableMethods.length === 0;
  const codOffered = usableMethods.includes('cash_on_delivery');

  // Free delivery offer for this checkout: re-read when it is re-priced (a coupon can take it under the minimum).
  const offerCheckoutId = checkout && !isDigital ? checkout._id : null;
  const offerTotal = checkout?.totalAmount;
  useEffect(() => {
    if (!offerCheckoutId) return;
    let live = true;
    apiCheckoutDeliveryOffer(offerCheckoutId)
      .then(res => {
        if (!live) return;
        const d = res.data ?? null;
        setDeliveryOffer(d);
        if (d?.eligible && !d.choice && d.saving > 0 && offerAskedFor.current !== offerCheckoutId) {
          offerAskedFor.current = offerCheckoutId;
          setOfferError('');
          setOfferModal(true);
        }
      })
      .catch(() => { if (live) setDeliveryOffer(null); });
    return () => { live = false; };
  }, [offerCheckoutId, offerTotal]);

  async function chooseDeliveryOffer(choice: OfferChoice | null) {
    if (!checkout) return;
    setOfferBusy(choice ?? 'none');
    setOfferError('');
    try {
      const res = await apiChooseDeliveryOffer(checkout._id, choice);
      setCheckout(c => c && { ...c, shippingFee: res.data.shippingFee, totalAmount: res.data.totalAmount, shippingByStore: res.data.shippingByStore as Checkout['shippingByStore'] });
      setDeliveryOffer(res.data.deliveryOffer);
      // The amount to pay changed: any card payment prepared for the old total is dropped.
      setClientSecret(null);
      setClientSecretMode(null);
      setChargeAmount(null);
      if (choice === 'advance' && usableMethods.includes('cash_on_delivery')) setSelectedMethod('cash_on_delivery');
      if (choice === 'online' && (!selectedMethod || selectedMethod === 'cash_on_delivery' || selectedMethod === 'split')) {
        const online = ['stripe', 'jazzcash', 'easypaisa', 'manual_bank_transfer'].find(m => usableMethods.includes(m)) ?? usableMethods.find(m => isHostedProvider(m)) ?? null;
        if (online) setSelectedMethod(online);
      }
      setOfferModal(false);
    } catch (err) {
      setOfferError(err instanceof Error ? err.message : 'Could not change the delivery. Please try again.');
    } finally {
      setOfferBusy(null);
    }
  }
  // By quantity, like the cart ("4 physical items" there must read 4 on the button too).
  const physicalItemCount = sumQuantity(cartItems, 'physical');
  // A courier needs a number to call: a physical order can't be placed without one (digital-only orders never reach this step).
  const phoneMissing = !isDigital && !!selectedAddr && !selectedAddr.phoneNumber?.trim();
  const needCodOtp = !!checkout && !!codInfo?.otpRequired && codOtpFor !== checkout._id
    && (selectedMethod === 'cash_on_delivery' || selectedMethod === 'split');

  // With only one real choice (a pure-digital cart only ever gets 'stripe'),
  // select it automatically instead of making the buyer pick a "radio group"
  // with one item in it. A mixed cart gets both 'stripe' and 'split' — that's
  // a real choice, so it's left for the buyer to pick via the radio list.
  // Same for "only one method is actually usable" (e.g. card isn't set up
  // yet but bank transfer is) — pick the one that can complete the order.
  useEffect(() => {
    // Only ever pre-select a method the buyer can really complete; drop a selection that isn't usable.
    if (usableMethods.length === 1) setSelectedMethod(usableMethods[0]);
    else setSelectedMethod(prev => (prev && usableMethods.includes(prev) ? prev : null));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [effectiveMethods.length, usableMethods.length]);

  // The buyer switched currency while a checkout already exists in the other one: it is priced (and payable) in its own
  // currency, so drop it and re-create it in the new one (digital re-fires via digitalRetry; physical goes back to shipping).
  useEffect(() => {
    if (!checkout || checkout.currency === chargeCurrency || placing || pollingStatus || manualPaymentResult) return;
    setCheckout(null);
    setSummary(null);
    setCodInfo(null);
    setAllowedMethods([]);
    setSelectedMethod(null);
    setClientSecret(null);
    setClientSecretMode(null);
    setChargeAmount(null);
    setInitiatePaymentErr('');
    setPlaceError('');
    if (isDigital) setDigitalRetry(n => n + 1);
    else setStep(selectedAddr ? 2 : 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chargeCurrency]);

  // Fetch addresses (physical only) — skipped entirely while the sign-in
  // gate is up (see `loggedIn` above): both of these hit authenticated
  // endpoints, and firing them as a guest would 401 straight into the axios
  // client's own global "session expired" redirect, defeating the in-place
  // modal gate below. Re-fires once `loggedIn` flips true.
  useEffect(() => {
    if (!loggedIn) return;
    if (isDigital) { setAddrLoading(false); return; }
    let cancelled = false;
    apiGetMyAddresses()
      .then(res => {
        if (cancelled) return;
        setAddresses(res.data ?? []);
        const def = res.data?.find(a => a.isDefault) ?? res.data?.[0] ?? null;
        setSelectedAddr(def);
      })
      .catch(() => { })
      .finally(() => { if (!cancelled) setAddrLoading(false); });
    return () => { cancelled = true; };
  }, [isDigital, loggedIn]);

  // Digital: auto-create checkout (no address/shipping needed) and jump to payment
  useEffect(() => {
    if (!loggedIn || !isDigital || checkout) return;
    let cancelled = false;
    setCreatingCheckout(true);
    setCheckoutError('');
    apiCreateCheckout({ storeId: checkoutStoreId, ...(buyNow && { buyNow }), ...(checkoutItemsPayload && { items: checkoutItemsPayload }) })
      .then(res => {
        if (cancelled) return;
        setCheckout(res.data.checkout);
        setSummary(res.data.summary);
        // Digital carts: card, or manual bank transfer when an admin has it
        // enabled (the backend accepts it for digital items — it's a
        // Stripe-equivalent pay-up-front rail, see
        // PaymentService.manualBankTransferPayment). Never COD.
        setAllowedMethods((res.data.allowedPaymentMethods ?? []).filter(m => m === 'free' || m === 'wallet' || m === 'stripe' || m === 'manual_bank_transfer' || isHostedProvider(m)));
        setStep(3);
      })
      .catch(err => {
        if (!cancelled) setCheckoutError(checkoutErrorMessage(err));
      })
      .finally(() => { if (!cancelled) setCreatingCheckout(false); });
    return () => { cancelled = true; };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDigital, loggedIn, checkoutStoreId, digitalRetry]);

  // Card ('stripe') or split ('split') selected → get a Stripe clientSecret
  // for this checkout so the PaymentElement can mount. Re-fetches if the
  // buyer switches between 'stripe' and 'split' after one was already
  // initiated, since those charge different amounts (full vs. digital-only).
  // For the physical/mixed flow this only fires once the buyer reaches the
  // Review step (step 4) — picking a method in step 3 no longer immediately
  // starts payment. The digital-only flow has no step 4 at all (single-step
  // checkout), so it keeps firing as soon as 'stripe' is selected there.
  useEffect(() => {
    const mode: 'full' | 'split' | null =
      selectedMethod === 'split' ? 'split' : selectedMethod === 'stripe' ? 'full' : null;
    if (!mode || !checkout || !isStripeConfigured()) return;
    if (!isDigital && step !== 4) return;
    // Split pays its physical part on delivery: the phone code comes first.
    if (needCodOtp) return;
    // Re-initiate when the checkout total changed since the secret was made (coupon, gift card, gift wrap).
    if (clientSecret && clientSecretMode === mode && secretTotalRef.current === `${checkout._id}:${checkout.totalAmount}`) return;
    let cancelled = false;
    setInitiatingPayment(true);
    setInitiatePaymentErr('');
    apiInitiatePayment({ checkoutId: checkout._id, paymentMode: mode }, checkout.totalAmount)
      .then(res => {
        if (cancelled) return;
        secretTotalRef.current = `${checkout._id}:${checkout.totalAmount}`;
        setClientSecret(res.data.clientSecret);
        setChargeAmount(res.data.amount);
        setClientSecretMode(mode);
      })
      .catch(err => {
        if (!cancelled) setInitiatePaymentErr(err instanceof Error ? err.message : 'Failed to start card payment.');
      })
      .finally(() => { if (!cancelled) setInitiatingPayment(false); });
    return () => { cancelled = true; };
  }, [selectedMethod, checkout, clientSecret, clientSecretMode, isDigital, step, needCodOtp]);

  // After an order is placed: a physical-only checkout must NOT wipe the
  // store's cart (its digital items are still waiting there) — the backend
  // already removed exactly the checked-out items, so just re-sync.
  const finishCheckoutCart = async () => {
    // Buy Now never came from the cart, so the cart is left exactly as it was.
    if (physicalOnly || buyNow) await refetchCart();
    else await clearCart(checkoutStoreId);
  };

  // Restart this checkout for the cart's physical items only — address and
  // shipping picks are kept, a fresh (physical-only) checkout is created when
  // the buyer continues from the shipping step.
  const switchToPhysicalOnly = () => {
    const next = new URLSearchParams(searchParams);
    next.set('only', 'physical');
    if (checkoutStoreId) next.set('store', checkoutStoreId);
    setCheckout(null);
    setSummary(null);
    setCodInfo(null);
    setAllowedMethods([]);
    setSelectedMethod(null);
    setClientSecret(null);
    setClientSecretMode(null);
    setChargeAmount(null);
    setInitiatePaymentErr('');
    setPlaceError('');
    setStep(selectedAddr ? 2 : 1);
    navigate(`/checkout?${next.toString()}`, { replace: true });
  };

  // Stop any in-flight poll on unmount (e.g. buyer navigates away mid-confirmation).
  useEffect(() => () => { if (pollTimer.current) clearTimeout(pollTimer.current); if (pollGiveUp.current) clearTimeout(pollGiveUp.current); }, []);

  // Stripe confirmed the PaymentIntent client-side — the order itself is created
  // server-side (webhook, or this poll acting as a fallback for local dev / slow
  // webhook delivery). Poll until the order shows up, then hand off to Order Success.
  const handleStripeConfirmed = () => {
    if (!checkout) return;
    if (pollTimer.current) clearTimeout(pollTimer.current);
    if (pollGiveUp.current) clearTimeout(pollGiveUp.current);
    setPollingStatus(true);
    setPlaceError('');
    let stopped = false;
    const poll = async () => {
      if (stopped) return;
      try {
        const res = await apiGetPaymentStatus(checkout._id);
        if (stopped) return;
        if (res.data.status === 'completed') {
          stopped = true;
          if (pollGiveUp.current) clearTimeout(pollGiveUp.current);
          setPollingStatus(false);
          await finishCheckoutCart();
          navigate(`/order-success?checkout=${checkout._id}`, { state: { orders: res.data.orders } });
          return;
        }
        if (res.data.status === 'failed') {
          stopped = true;
          if (pollGiveUp.current) clearTimeout(pollGiveUp.current);
          setPollingStatus(false);
          setPlaceError('Payment could not be confirmed. Please try again.');
          return;
        }
      } catch {
        // transient — keep polling, a real failure will surface via the timeout below
      }
      if (!stopped) pollTimer.current = setTimeout(poll, 1500);
    };
    poll();
    // Stop waiting after ~30s so the buyer isn't stuck on a spinner forever —
    // the payment likely succeeded (Stripe already confirmed it), it just means
    // order finalization is taking unusually long; direct them to their orders.
    pollGiveUp.current = setTimeout(() => {
      if (!stopped) {
        stopped = true;
        if (pollTimer.current) clearTimeout(pollTimer.current);
        setPollingStatus(false);
        setPlaceError('Your payment was received and is being confirmed — check My Orders in a moment.');
      }
    }, 30_000);
  };

  // Shipping options for the chosen address: its city's zone, its province's,
  // then country-wide ones. (This used to crash on a zone with no city or
  // province, and offered other cities' zones when none matched.) While an
  // admin hasn't set up any zones yet, standard delivery keeps checkout open.
  // A failed zones request is NOT "no zones set up" — treating it that way sent
  // the order without a delivery option and the server (rightly) refused it.
  const noZonesConfigured = !zonesLoading && !zonesError && zones.length === 0;
  const matchingZones = noZonesConfigured
    ? [STANDARD_DELIVERY]
    : selectedAddr ? zonesForAddress(zones, { city: selectedAddr.city, state: selectedAddr.state }) : [];

  const selectedZone = matchingZones.find(z => z._id === selectedZoneId) ?? null;

  // Exactly one delivery option: the Shipping step is hidden (display only) and the option is shown as a line inside the
  // Address step, so the buyer sees 3 steps. Several options (or none) keep the normal 4 steps.
  // When pickup points exist for this city the step stays: it is where the buyer chooses home delivery or pickup.
  const singleShip = !isDigital && !zonesLoading && !zonesError && matchingZones.length === 1 && !pickupAvailable;
  const shipZone = singleShip ? matchingZones[0] : null;
  const stepNo = (n: number) => (singleShip && n > 2 ? n - 1 : n);
  const stepTotal = singleShip ? 3 : 4;
  useEffect(() => { if (singleShip && step === 2) setStep(1); }, [singleShip, step]);

  // Only one way to ship there → pick it, one less click for the buyer.
  useEffect(() => {
    if (step === 2 && !selectedZoneId && matchingZones.length === 1) setSelectedZoneId(matchingZones[0]._id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step, selectedZoneId, matchingZones.length, matchingZones[0]?._id]);

  // Fast track: a signed-in buyer with a physical cart, a default address, exactly one delivery option and
  // exactly one usable payment method lands straight on Review (each section keeps its Change link). It runs
  // the same createCheckout call as the Continue buttons, once per page load; in every other case (or if the
  // call fails) the result is dropped and the normal 4-step flow is untouched.
  const fastTrackTried = useRef(false);
  const [fastTracking, setFastTracking] = useState(false);
  useEffect(() => {
    if (fastTrackTried.current) return;
    if (!loggedIn || cartLoading || addrLoading || zonesLoading || zonesError || profileLoading) return;
    // Pickup points still loading: wait. Points available: the buyer picks home delivery or pickup, never skipped silently.
    if (selectedAddr && pickupLoading) return;
    if (buyNow && buyNowCart.legacy) return;
    if (cartItems.length === 0 || hasDigital || step !== 1 || checkout) return;
    fastTrackTried.current = true;
    const addr = selectedAddr;
    if (!addr || !addr.isDefault || matchingZones.length !== 1 || pickupAvailable) return;
    const zoneId = matchingZones[0]._id;
    setFastTracking(true);
    apiCreateCheckout({
      addressId: addr._id,
      ...(zoneId !== STANDARD_DELIVERY._id && { shippingZoneId: zoneId }),
      storeId: checkoutStoreId,
      ...(buyNow && { buyNow }),
      ...(checkoutItemsPayload && { items: checkoutItemsPayload }),
    })
      .then(res => {
        const methods = (res.data.allowedPaymentMethods ?? []).filter(m => m === 'free' || m === 'stripe' || m === 'cash_on_delivery' || m === 'manual_bank_transfer' || isHostedProvider(m));
        const usable = methods.filter(m => !(m === 'stripe' && !isStripeConfigured()));
        if (usable.length !== 1) return; // a real choice (or none): normal stepper
        if ((res.data.allowedPaymentMethods ?? []).includes('wallet')) return; // wallet is a second choice: let the buyer see it
        // Never skip the payment step for a method the buyer has not confirmed before.
        if (readConfirmedMethod() !== usable[0]) return;
        setClientSecret(null);
        setClientSecretMode(null);
        setChargeAmount(null);
        setCheckout(res.data.checkout);
        setSummary(res.data.summary);
        setCodInfo(res.data.cod ?? null);
        setAllowedMethods(methods);
        setSelectedMethod(usable[0]);
        setSelectedZoneId(zoneId);
        setStep(4);
      })
      .catch(() => { /* quiet: the buyer continues with the stepper */ })
      .finally(() => setFastTracking(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedIn, cartLoading, addrLoading, zonesLoading, zonesError, profileLoading, pickupLoading, selectedAddr, matchingZones.length, cartItems.length, hasDigital, step, checkout]);

  // Once a checkout exists the server's figures are the only source of truth:
  // it converts every line into the checkout currency and has already taken
  // every discount off the item prices, so the total is `totalAmount` as-is.
  // (Summing item prices here mixed seller currencies with a PKR shipping fee
  // and took coupons off twice.) Before that, it's an estimate from the cart.
  const shippingFeeKnown: number | null = checkout?.shippingFee ?? summary?.shippingFee ?? null;
  const shipping = shippingFeeKnown ?? 0;
  // Known only once the server has priced the checkout; a zone's list price alone is not the final fee (a seller's own charge may replace it).
  // Same helper as the cart summary: an unknown fee is "Calculated at checkout", never "Free".
  const shippingLabel = shippingFeeLabel(shippingFeeKnown, checkoutCur);
  const tax      = checkout?.taxAmount ?? summary?.taxAmount ?? 0;
  const couponDiscount = checkout?.couponDiscountUSD ?? 0;
  const giftCardDiscount = checkout?.giftCardDiscountUSD ?? 0;
  // Edudeen Premium member price: already inside every item price (like the other baked-in discounts), shown as its own row.
  const premiumSellerSavings = checkout?.premiumDiscountTotalUSD ?? summary?.premiumDiscountUSD ?? 0;
  const premiumPlatformSavings = checkout?.premiumPlatformDiscountTotalUSD ?? summary?.premiumPlatformDiscountUSD ?? 0;
  const memberEstimateSavingsEarly = cartItems.reduce((sum, i) => (i.premiumItemTotal != null ? sum + Math.max(0, convertToDisplay(i.itemTotal ?? (i.unitPrice ?? i.price ?? 0) * i.quantity, i.currency) - convertToDisplay(i.premiumItemTotal, i.currency)) : sum), 0);
  // Before the checkout exists, show the member estimate so the summary has the same Premium line as the cart.
  const premiumSavings = premiumSellerSavings + premiumPlatformSavings || (checkout ? 0 : memberEstimateSavingsEarly);
  const bakedInDiscounts = (summary?.subscriberSavingsUSD ?? 0) + (summary?.campaignDiscountUSD ?? 0) + (summary?.autoDiscountUSD ?? 0) + premiumSavings;
  // The running sale applies to the whole store cart, not to a physical-only subset. (A Buy Now cart is priced for
  // that single line by the server, so its own sale figure is right to use.)
  const estimate = computeCartTotals(cartItems, physicalOnly ? null : cart?.campaignDiscount, convertToDisplay);
  // Before the checkout exists a member's estimate already uses their member price (cart lines carry it for members only).
  const memberEstimateSavings = memberEstimateSavingsEarly;
  const total = checkout ? checkout.totalAmount : Math.max(0, estimate.payable - memberEstimateSavings);
  // Subtotal before discounts, so the summary adds up: subtotal − discounts + shipping + tax = total.
  const orderSubtotal = checkout
    ? Math.max(0, total - (isDigital ? 0 : shipping) - tax + bakedInDiscounts + couponDiscount + giftCardDiscount)
    : Math.max(0, estimate.subtotal);
  // Symbol for every sidebar amount: the checkout's own currency once it exists, else the display currency.
  const summaryCur = checkout ? checkout.currency : displayCurrency;
  // Checkout line prices are in each item's OWN seller currency: convert into the checkout currency before labelling.
  const lineAmt = (item: { currency?: string }, v: number) => (checkout ? convertWithSnapshots(v, item.currency, checkout.currency, checkout.fxSnapshots) : v);
  // Admin's Cash on Delivery fee (per package): only added to what is due when the buyer chooses COD.
  const codFee = checkout && selectedMethod === 'cash_on_delivery' && codInfo && codInfo.feeTotal > 0 ? codInfo.feeTotal : 0;
  const totalDue = total + codFee;
  // The COD fee sits only on packages Edudeen's courier collects (feeByStore); an older API without it charged every package.
  const codFeeFor = (storeId: string) => (codInfo?.feeByStore ? (codInfo.feeByStore[storeId] ?? 0) : (codInfo?.feePerPackage ?? 0));
  const codFeePackages = codInfo?.feeByStore ? Object.keys(codInfo.feeByStore).length : (codInfo?.packageCount ?? 0);

  // ── Handlers ─────────────────────────────────────────────────────────────
  async function handleApplyCoupon() {
    if (!checkout || !couponInput.trim()) return;
    setCouponBusy(true);
    setCouponError('');
    setCouponSuccessMsg('');
    try {
      const res = await apiApplyCoupon({ checkoutId: checkout._id, code: couponInput.trim() });
      setCheckout(c => c && { ...c, couponCode: res.data.couponCode, couponDiscountUSD: res.data.couponDiscountUSD, totalAmount: res.data.totalAmount });
      setCouponSuccessMsg(`Coupon applied — you saved ${formatPrice(res.data.couponDiscountUSD, checkout.currency)}.`);
      setCouponInput('');
    } catch (err) {
      setCouponError(err instanceof Error ? err.message : 'Failed to apply coupon.');
    } finally {
      setCouponBusy(false);
    }
  }

  async function handleRemoveCoupon() {
    if (!checkout) return;
    setCouponBusy(true);
    setCouponError('');
    setCouponSuccessMsg('');
    try {
      const res = await apiRemoveCoupon(checkout._id);
      // Removing a coupon also reverts an independently-applied gift card
      // server-side if one is layered on top (see CheckoutService.removeCoupon)
      // — reflect that here too rather than leaving a stale discount showing.
      setCheckout(c => c && { ...c, couponCode: null, couponDiscountUSD: 0, giftCardCode: null, giftCardDiscountUSD: 0, totalAmount: res.data.totalAmount });
    } catch (err) {
      setCouponError(err instanceof Error ? err.message : 'Failed to remove coupon.');
    } finally {
      setCouponBusy(false);
    }
  }

  async function handleApplyGiftCard() {
    if (!checkout || !giftCardInput.trim()) return;
    setGiftCardBusy(true);
    setGiftCardError('');
    setGiftCardSuccessMsg('');
    try {
      const res = await apiApplyGiftCard({ checkoutId: checkout._id, code: giftCardInput.trim() });
      setCheckout(c => c && { ...c, giftCardCode: res.data.giftCardCode, giftCardDiscountUSD: res.data.giftCardDiscountUSD, totalAmount: res.data.totalAmount });
      setGiftCardSuccessMsg(`Gift card applied — ${formatPrice(res.data.giftCardDiscountUSD, checkout.currency)} used. ${formatPrice(res.data.remainingBalance, checkout.currency)} remains on the card.`);
      setGiftCardInput('');
    } catch (err) {
      setGiftCardError(err instanceof Error ? err.message : 'Failed to apply gift card.');
    } finally {
      setGiftCardBusy(false);
    }
  }

  async function handleRemoveGiftCard() {
    if (!checkout) return;
    setGiftCardBusy(true);
    setGiftCardError('');
    setGiftCardSuccessMsg('');
    try {
      const res = await apiRemoveGiftCard(checkout._id);
      setCheckout(c => c && { ...c, giftCardCode: null, giftCardDiscountUSD: 0, couponCode: null, couponDiscountUSD: 0, totalAmount: res.data.totalAmount });
    } catch (err) {
      setGiftCardError(err instanceof Error ? err.message : 'Failed to remove gift card.');
    } finally {
      setGiftCardBusy(false);
    }
  }

  const selectAddress = (addr: Address) => {
    // A checkout (and any card payment started on it) was built for the OLD address: drop it so the order can't go there.
    if (selectedAddr?._id !== addr._id) {
      setCheckout(null);
      setSummary(null);
      setCodInfo(null);
      setAllowedMethods([]);
      setSelectedMethod(null);
      setClientSecret(null);
      setClientSecretMode(null);
      setChargeAmount(null);
      setInitiatePaymentErr('');
      setPlaceError('');
    }
    setSelectedAddr(addr);
    setSelectedZoneId(null);
    if (selectedAddr?._id !== addr._id) { setDeliveryMode('home'); setSelectedPickupId(null); }
    setAddrDropOpen(false);
  };

  // Adding an address right here instead of sending the buyer away from their
  // cart. The first one starts from the address given at sign-up.
  const [addingAddr, setAddingAddr] = useState(false);
  const [addrSaving, setAddrSaving] = useState(false);
  const [addrSaveError, setAddrSaveError] = useState('');
  const handleAddAddress = async (form: AddressPayload) => {
    setAddrSaving(true);
    setAddrSaveError('');
    try {
      const saved = await saveNewAddress(form);
      setAddresses(prev => [...(saved.isDefault ? prev.map(a => ({ ...a, isDefault: false })) : prev), saved]);
      selectAddress(saved);
      setAddingAddr(false);
    } catch (err) {
      setAddrSaveError(err instanceof Error ? err.message : 'Failed to save address.');
    } finally {
      setAddrSaving(false);
    }
  };

  const handleContinueToShipping = () => {
    if (selectedAddr) setStep(2);
  };

  // `zoneOverride`: the single delivery option, when the Shipping step is hidden (same API call as before).
  const handleContinueToPayment = async (zoneOverride?: string) => {
    // Pickup: the point's flat fee replaces the zone fee (the address still gives the buyer's name + phone).
    const pickupId = !zoneOverride && deliveryMode === 'pickup' ? selectedPickup?._id ?? null : null;
    const zoneId = zoneOverride ?? selectedZoneId;
    if (!selectedAddr || (!zoneId && !pickupId)) return;
    if (zoneOverride) setSelectedZoneId(zoneOverride);
    setCreatingCheckout(true);
    setCheckoutError('');
    try {
      const res = await apiCreateCheckout({
        addressId: selectedAddr._id,
        ...(pickupId
          ? { pickupPointId: pickupId }
          : zoneId !== STANDARD_DELIVERY._id && { shippingZoneId: zoneId as string }),
        storeId: checkoutStoreId,
        ...(buyNow && { buyNow }),
        ...(checkoutItemsPayload && { items: checkoutItemsPayload }),
      });
      // A new checkout must never reuse the previous checkout's card secret.
      setClientSecret(null);
      setClientSecretMode(null);
      setChargeAmount(null);
      setCheckout(res.data.checkout);
      setSummary(res.data.summary);
      setCodInfo(res.data.cod ?? null);
      // Temporary: for physical/mixed checkout, Stripe only works on a USD
      // checkout (see PaymentService.confirmCardPayment) — a PKR checkout
      // has no working card rail yet, so Cash on Delivery is kept as the
      // fallback that actually completes an order right now. Manual bank
      // transfer is offered whenever the backend lists it (admin-enabled);
      // split (card + COD) stays hidden for now.
      setAllowedMethods((res.data.allowedPaymentMethods ?? []).filter(m => m === 'free' || m === 'wallet' || m === 'stripe' || m === 'cash_on_delivery' || m === 'manual_bank_transfer' || isHostedProvider(m)));
      setStep(3);
    } catch (err) {
      setCheckoutError(checkoutErrorMessage(err));
    } finally {
      setCreatingCheckout(false);
    }
  };

  // Cash on Delivery only — card payment is handled by StripeCardPayment +
  // handleStripeConfirmed instead, since it has its own form/submit button.
  const handlePlaceOrder = async () => {
    if (!checkout || (selectedMethod !== 'cash_on_delivery' && selectedMethod !== 'free' && selectedMethod !== 'wallet')) return;
    if (placeInFlight.current) return; // a fast double-tap must not send two requests before the button re-renders as loading
    placeInFlight.current = true;
    setPlacing(true);
    setPlaceError('');
    try {
      const res = selectedMethod === 'free'
        ? await apiPlaceFreeOrder({ checkoutId: checkout._id })
        : selectedMethod === 'wallet'
          ? await apiPlaceWalletOrder({ checkoutId: checkout._id })
          : await apiPlaceCodOrder({ checkoutId: checkout._id });
      await finishCheckoutCart();
      navigate(`/order-success?checkout=${checkout._id}`, { state: { orders: res.data.orders } });
    } catch (err) {
      if ((err as { code?: string })?.code === 'COD_OTP_REQUIRED') {
        // The server asked for the phone code (risk changed since the checkout was made): show the code step.
        setCodInfo(ci => (ci ? { ...ci, otpRequired: true } : ci));
        setCodOtpFor(null);
      } else {
        setPlaceError(err instanceof Error ? err.message : 'Failed to place order. Please try again.');
      }
    } finally {
      placeInFlight.current = false;
      setPlacing(false);
    }
  };

  const handleManualPaymentSubmitted = async (orders: ManualPaymentOrderSummary[], amountPKR: number) => {
    await finishCheckoutCart();
    setManualPaymentResult({ orders, amountPKR });
  };

  if (!loggedIn) {
    // Checkout needs an account: go straight to the login page and come back here afterwards.
    // Render can re-run while the router is already moving to /login; reading window.location then would nest the redirect.
    if (!window.location.pathname.startsWith('/checkout')) return null;
    const back = `${window.location.pathname}${window.location.search}`;
    try { sessionStorage.setItem('afterAuthPath', back); } catch { /* storage blocked */ }
    return <Navigate to={`/login?redirect=${encodeURIComponent(back)}`} replace />;
  }
  if (TokenStorage.getUser<{ role?: string }>()?.role !== 'user') {
    // Checkout endpoints are buyer-only; a seller/admin session would get a raw "Insufficient role" 403.
    return (
      <div className="min-h-screen bg-cream flex flex-col">
        <BuyerNavbar variant="minimal" contextLabel="Checkout" hideCommerce />
        <div className="max-w-[560px] w-full mx-auto px-4 py-12">
          <h1 className="text-[20px] font-bold text-carbon mb-1">Switch to your buyer account</h1>
          <p className="text-[13px] text-slate mb-6" role="alert">You are signed in with a store account. Sign out and sign in as a buyer to get this item.</p>
          <Link to="/login" className="text-[13px] font-semibold text-brand-royal">Go to sign in</Link>
        </div>
      </div>
    );
  }
  if (buyNow && buyNowCart.error) {
    return (
      <div className="min-h-screen bg-cream flex flex-col">
        <BuyerNavbar variant="minimal" contextLabel="Checkout" hideCommerce />
        <div className="max-w-[560px] w-full mx-auto px-4 py-12">
          <h1 className="text-[20px] font-bold text-carbon mb-1">This item can't be bought right now</h1>
          <p className="text-[13px] text-slate mb-6" role="alert">{buyNowCart.error}</p>
          <button onClick={() => navigate(-1)} className="text-[12.5px] text-slate hover:text-charcoal transition-colors bg-transparent border-none cursor-pointer">
            Go back
          </button>
        </div>
      </div>
    );
  }
  if (manualPaymentResult) {
    return (
      <div className="min-h-screen bg-cream">
        <BuyerNavbar/>
        <div className="max-w-[560px] mx-auto px-4 py-14 text-center">
          <div className="w-14 h-14 rounded-full bg-[#fff4dc] flex items-center justify-center mx-auto mb-5">
            <Clock size={26} className="text-[#b36200]" />
          </div>
          <h1 className="text-[20px] font-bold text-carbon mb-2">We're verifying your payment</h1>
          <p className="text-[13px] text-slate mb-6">
            Your order has been placed and your transfer proof of <span className="font-semibold text-carbon">{formatPrice(manualPaymentResult.amountPKR, 'PKR')}</span> was received.
            We'll notify you as soon as it's confirmed — usually within a few hours.
          </p>
          <div className="bg-white border border-bone rounded-[10px] divide-y divide-bone text-start mb-8">
            {manualPaymentResult.orders.map(o => (
              <div key={o.orderId} className="flex justify-between items-center px-4 py-3 text-[13px]">
                <span className="font-mono font-semibold text-brand-deep-orange">{o.orderNumber}</span>
                <span className="text-slate">{formatPrice(o.totalAmount, o.currency)}</span>
              </div>
            ))}
          </div>
          <Button variant="primary" size="lg" to={'/account/orders'} className="gap-2">
            View My Orders <ChevronRight size={14} />
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-cream">
      <BuyerNavbar/>

      <div className="max-w-[960px] mx-auto px-4 md:px-6 py-6 md:py-8">
        <Breadcrumb className="mb-4" items={[
          { label: 'Home', path: '/' },
          { label: 'Cart', path: '/cart' },
          { label: 'Checkout' },
        ]} />

        <div className="grid grid-cols-1 lg:grid-cols-[1fr_300px] gap-6 items-start">

          {/* ── Left panel ─────────────────────────────────────────────── */}
          {isDigital ? (
            /* ── Digital: single-step payment ──────────────────────────── */
            <div className="bg-white rounded-xl border border-bone overflow-hidden">

              {/* Header */}
              <div className="px-4 sm:px-6 pt-5 pb-4 border-b border-bone flex items-center justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2 mb-[2px]">
                    <h1 className="text-[20px] font-bold text-carbon leading-tight">Checkout</h1>
                    <span className="flex items-center gap-1 px-2 py-[3px] rounded-full text-[10px] font-semibold bg-[#eef0ff] text-[#3851d1]">
                      <Download size={9} /> Digital Delivery
                    </span>
                  </div>
                  <p className="text-[12px] text-slate mt-[2px]">
                    {cartLoading ? 'Loading…' : orderCountLabel}
                  </p>
                </div>
                <span className="hidden sm:inline text-[11px] font-semibold px-3 py-1 rounded-full bg-[#eef0ff] text-[#3851d1]">
                  Instant Delivery
                </span>
              </div>

              {/* Body */}
              <div className="p-5">
                {creatingCheckout ? (
                  <div className="flex flex-col gap-4">
                    <SkeletonBox height={40} rounded="8px" />
                    <SkeletonBox height={14} width="70%" rounded="4px" />
                    <SkeletonBox height={48} rounded="12px" />
                  </div>
                ) : checkoutError ? (
                  <CheckoutErrorBox message={checkoutError} onRetry={() => { setCheckout(null); setDigitalRetry(n => n + 1); }} />
                ) : (
                  <>
                    <div className="flex items-center gap-2 bg-[#eef0ff] border border-[#c7ceff] rounded-[8px] px-3 py-2 mb-5">
                      <Download size={13} className="text-[#3851d1] shrink-0" />
                      <p className="text-[12px] text-[#3851d1] font-medium">
                        Digital products are delivered instantly after payment — no shipping required.
                      </p>
                    </div>

                    <div className="flex items-center gap-1 text-[11px] text-slate mb-5">
                      <ShieldCheck size={12} className="text-success" />
                      Your payment info is secure and encrypted
                    </div>

                    {placeError && (
                      <div className="flex items-start gap-2 text-[12px] text-error bg-error-bg border border-error-border rounded-[8px] px-3 py-2 mb-4">
                        <AlertCircle size={13} className="mt-[1px] flex-shrink-0" />
                        {placeError}
                      </div>
                    )}

                    {/* A pure-digital cart usually only ever gets 'stripe' (auto-selected,
                        see the effect above) — but if an admin has enabled manual bank
                        transfer, there's a real choice to make here. */}
                    {effectiveMethods.length > 1 && (
                      <div className="mb-4">
                        <PaymentMethodOptions
                          methods={usableMethods}
                          moreSoon={usableMethods.length > 0 && usableMethods.length < effectiveMethods.length}
                          selectedMethod={selectedMethod}
                          onSelect={setSelectedMethod}
                          summary={summary}
                          currency={checkout?.currency}
                        />
                      </div>
                    )}

                    {selectedMethod === 'manual_bank_transfer' ? (
                      checkout && (
                        <ManualBankTransferSlot
                          checkoutId={checkout._id}
                          amount={total}
                          currency={checkout.currency}
                          fxSnapshots={checkout.fxSnapshots}
                          onSubmitted={handleManualPaymentSubmitted}
                        />
                      )
                    ) : isHostedProvider(selectedMethod) && checkout ? (
                      <HostedPayButton provider={selectedMethod} checkoutId={checkout._id} label={PAYMENT_LABELS[selectedMethod].label} />
                    ) : selectedMethod === 'free' || selectedMethod === 'wallet' ? (
                      <Button variant="primary" size="lg" loading={placing} icon={!placing && <PackageCheck size={16} />} onClick={handlePlaceOrder} className="gap-2 w-full justify-center">
                        {placing ? 'Placing Order…' : selectedMethod === 'wallet' ? 'Pay with wallet' : 'Place free order'}
                      </Button>
                    ) : digitalPaymentBlocked ? (
                      <DigitalPaymentNotice physicalCount={physicalItemCount} onPhysicalOnly={switchToPhysicalOnly} onBack={() => navigate('/cart')} />
                    ) : (
                      <CardPaymentSlot
                        checkoutReady={!!checkout}
                        clientSecret={clientSecret}
                        initiating={initiatingPayment}
                        initiateError={initiatePaymentErr}
                        polling={pollingStatus}
                        amount={chargeAmount ?? total}
                        currency={checkout?.currency ?? 'USD'}
                        onConfirmed={handleStripeConfirmed}
                      />
                    )}
                  </>
                )}
              </div>
            </div>
          ) : (
            /* ── Physical: 3-step flow ──────────────────────────────────── */
            <div className={clsx('bg-white rounded-xl border border-bone overflow-hidden', fastTracking && 'opacity-60 pointer-events-none')} aria-busy={fastTracking}>
            {fastTracking && (
              <div role="status" className="flex items-center gap-2 px-6 py-2.5 bg-cream border-b border-bone text-[12px] text-slate">
                <Loader2 size={14} className="animate-spin" />Preparing your order…
              </div>
            )}

            {/* ── Card Header ───────────────────────────────────────────── */}
            <div className="px-6 pt-5 pb-4 border-b border-bone">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h1 className="text-[20px] font-bold text-carbon leading-tight">Checkout</h1>
                  <p className="text-[12px] text-slate mt-[2px]">
                    {cartLoading ? 'Loading…' : orderCountLabel}
                  </p>
                </div>
                <span className={clsx(
                  'text-[12px] font-semibold px-3 py-1 rounded-full',
                  step === 4 ? 'bg-[#e3f4ea] text-[#1e7a3c]' : 'bg-brand-pale-orange text-brand-orange',
                )}>
                  Step {stepNo(step)} of {stepTotal}
                </span>
              </div>

              {physicalOnly && (
                <div className="flex items-start gap-2 bg-[#eef0ff] border border-[#c7ceff] rounded-[8px] px-3 py-2 mb-4">
                  <Download size={13} className="text-[#3851d1] shrink-0 mt-[1px]" />
                  <p className="text-[12px] text-[#3851d1] font-medium">
                    Checking out physical items only — your digital items stay in your cart.
                  </p>
                </div>
              )}

              {cartItems.some(i => i.holidayBlocked) && (
                <div role="alert" className="flex flex-wrap items-center gap-x-2 gap-y-1 bg-[#fdecec] border border-[#f5c2c2] rounded-[8px] px-3 py-2 mb-4 text-[12px] text-[#b42318] font-medium">
                  <span>Some items are from a store that is away, so they cannot be ordered right now.</span>
                  <Link to="/cart" className="underline font-semibold">Back to cart</Link>
                </div>
              )}

              {/* Progress bar */}
              <div className="relative flex justify-between items-start w-full">
                {/* background line */}
                <div className="absolute top-3 start-0 end-0 h-[2px] bg-bone rounded-full" />
                {/* filled line */}
                <div
                  className="absolute top-3 start-0 h-[2px] bg-success rounded-full transition-all duration-300"
                  style={{ width: `${((stepNo(step) - 1) / (stepTotal - 1)) * 100}%` }}
                />
                {([
                  { n: 1, label: 'Address' },
                  { n: 2, label: 'Shipping' },
                  { n: 3, label: 'Payment' },
                  { n: 4, label: 'Review' },
                ] as const).filter(s => !(singleShip && s.n === 2)).map(({ n, label }) => (
                  <div key={n} className="relative z-10 flex flex-col items-center gap-[6px]">
                    <div className={clsx(
                      'w-6 h-6 rounded-full flex items-center justify-center text-[12px] font-bold transition-all duration-200',
                      step > n ? 'bg-success text-white' :
                        step === n ? 'bg-brand-orange text-white ring-4 ring-brand-pale-orange' :
                          'bg-bone text-slate',
                    )}>
                      {step > n ? <CheckCircle2 size={12} /> : stepNo(n)}
                    </div>
                    <span className={clsx(
                      'text-[12px] font-semibold whitespace-nowrap',
                      step === n ? 'text-brand-orange' : step > n ? 'text-[#1e7a3c]' : 'text-slate',
                    )}>{label}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Step 1: Address */}
            <div>
              <div className="flex items-center gap-3 px-5 py-4 border-b border-bone">
                <StepBadge n={1} active={step === 1} done={step > 1} />
                <MapPin size={16} className="text-brand-orange" />
                <span className="font-semibold text-[14px] text-carbon">Delivery Address</span>
                {step > 1 && (
                  <Button
                    variant="ghost" size="sm"
                    onClick={() => setStep(1)}
                    className="ms-auto text-[12px] text-brand-orange font-medium cursor-pointer"
                  >
                    <ArrowDownCircle size={14} className="inline align-middle me-1" />Change Address
                  </Button>

                )}
              </div>

              {step === 1 && (
                <div className="p-5">
                  {addrLoading ? (
                    <div className="flex flex-col gap-4">
                      <SkeletonBox height={54} rounded="10px" />
                      <SkeletonBox height={32} width={180} rounded="8px" />
                    </div>
                  ) : addresses.length === 0 || addingAddr ? (
                    <div className="flex flex-col gap-3">
                      <AddressForm
                        key={addresses.length === 0 ? `first-${profile?._id ?? ''}` : 'another'}
                        initial={addresses.length === 0
                          ? addressFromProfile(profile)
                          : { ...EMPTY_ADDRESS_FORM, recipientName: profile?.name ?? '', phoneNumber: profile?.phone ?? '' }}
                        note={addresses.length === 0
                          ? (profile?.address
                            ? 'We filled this in from the address you gave when you signed up. Check it and add anything missing.'
                            : 'Add the address your order should be delivered to.')
                          : undefined}
                        submitLabel="Save & deliver here"
                        onSave={handleAddAddress}
                        onCancel={addresses.length > 0 ? () => { setAddingAddr(false); setAddrSaveError(''); } : undefined}
                        cancelLabel="Cancel"
                        saving={addrSaving}
                      />
                      {addrSaveError && (
                        <div role="alert" className="flex items-start gap-2 text-[13px] text-error">
                          <AlertCircle size={14} className="mt-[2px] flex-shrink-0" />
                          {addrSaveError}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex flex-col gap-4">
                      {/* Dropdown trigger */}
                      <div className="relative" ref={addrDropRef}>
                        <button
                          type="button"
                          onClick={() => setAddrDropOpen(o => !o)}
                          className={clsx(
                            'w-full flex items-center justify-between gap-3 px-4 py-3 rounded-[10px] border bg-cream text-start transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange',
                            addrDropOpen ? 'border-brand-orange ring-2 ring-brand-pale-orange' : 'border-bone hover:border-[#c5c4bc]',
                          )}
                        >
                          {selectedAddr ? (
                            <div className="flex-1 min-w-0">
                              <div className="flex items-center gap-2 mb-[2px]">
                                <span className="text-[13px] font-semibold text-carbon">{titleCaseName(selectedAddr.recipientName)}</span>
                                <span className="text-[11px] text-slate bg-bone rounded-full px-2 py-[1px]">{selectedAddr.label}</span>
                                {selectedAddr.isDefault && (
                                  <span className="text-[11px] text-brand-orange bg-brand-pale-orange rounded-full px-2 py-[1px] font-medium">Default</span>
                                )}
                              </div>
                              {selectedAddr.phoneNumber?.trim() && <p className="text-[12px] text-carbon" translate="no">{formatPhone(selectedAddr.phoneNumber)}</p>}
                              <p className="text-[12px] text-slate truncate">
                                {dedupeAddressParts([selectedAddr.addressLine1, selectedAddr.addressLine2, selectedAddr.city, selectedAddr.state])} {selectedAddr.zipCode}
                              </p>
                            </div>
                          ) : (
                            <span className="text-[13px] text-slate">Select a delivery address…</span>
                          )}
                          {selectedAddr && <span className="text-[12px] font-semibold text-brand-orange shrink-0">Change</span>}
                          <ChevronRight size={15} className={clsx('flex-shrink-0 text-slate transition-transform', addrDropOpen && 'rotate-90')} />
                        </button>

                        {/* Dropdown list */}
                        {addrDropOpen && (
                          <div className="absolute top-full start-0 end-0 mt-1 bg-white border border-bone rounded-[10px] z-20 overflow-hidden">
                            {addresses.map((addr, i) => (
                              <button
                                key={addr._id}
                                type="button"
                                onClick={() => selectAddress(addr)}
                                className={clsx(
                                  'w-full flex items-start gap-3 px-4 py-3 text-start transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange',
                                  i > 0 && 'border-t border-bone',
                                  selectedAddr?._id === addr._id
                                    ? 'bg-brand-pale-orange'
                                    : 'hover:bg-cream',
                                )}
                              >
                                <div className={clsx(
                                  'mt-[2px] w-4 h-4 rounded-full border-2 flex-shrink-0 flex items-center justify-center transition-colors',
                                  selectedAddr?._id === addr._id ? 'border-brand-orange' : 'border-[#c5c4bc]',
                                )}>
                                  {selectedAddr?._id === addr._id && (
                                    <div className="w-2 h-2 rounded-full bg-brand-orange" />
                                  )}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <div className="flex items-center gap-2 flex-wrap mb-[2px]">
                                    <span className="text-[13px] font-semibold text-carbon">{titleCaseName(addr.recipientName)}</span>
                                    <span className="text-[11px] text-slate bg-bone rounded-full px-2 py-[1px]">{addr.label}</span>
                                    {addr.isDefault && (
                                      <span className="text-[11px] text-brand-orange bg-brand-pale-orange rounded-full px-2 py-[1px] font-medium">Default</span>
                                    )}
                                  </div>
                                  <p className="text-[12px] text-slate" translate="no">{formatPhone(addr.phoneNumber)}</p>
                                  <p className="text-[12px] text-carbon mt-[1px]">
                                    {dedupeAddressParts([addr.addressLine1, addr.addressLine2, addr.city, addr.state])} {addr.zipCode}
                                  </p>
                                </div>
                              </button>
                            ))}
                            <div className="border-t border-bone px-4 py-2">
                              <button
                                type="button"
                                onClick={() => { setAddrDropOpen(false); setAddingAddr(true); }}
                                className="text-[12px] text-brand-orange font-medium cursor-pointer focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
                              >
                                + Add new address
                              </button>
                            </div>
                          </div>
                        )}
                      </div>

                      {/* The only delivery option, shown here because the Shipping step is hidden. */}
                      {shipZone && (
                        <div className="flex items-start gap-3 rounded-[10px] border border-bone bg-cream px-4 py-3">
                          <Truck size={16} className="text-brand-orange mt-[2px] shrink-0" />
                          <div className="flex-1 min-w-0">
                            <p className="text-[13px] font-semibold text-carbon">Delivery: {zoneTitle(shipZone)}</p>
                            <p className="text-[12px] text-slate mt-[1px]">
                              {shipZone.estimatedDeliveryTime ? `Estimated delivery: ${shipZone.estimatedDeliveryTime}` : 'The seller will contact you about delivery'}
                            </p>
                          </div>
                          <span className="text-[13px] font-bold text-carbon shrink-0">{shippingLabel}</span>
                        </div>
                      )}

                      {shipZone && checkoutError && (
                        <CheckoutErrorBox message={checkoutError} onRetry={() => { void handleContinueToPayment(shipZone._id); }} busy={creatingCheckout} />
                      )}

                      <div>
                        <Button
                          variant="primary" size="sm"
                          disabled={!selectedAddr || (pickupLoading && !!shipZone)}
                          loading={!!shipZone && creatingCheckout}
                          onClick={shipZone ? () => { void handleContinueToPayment(shipZone._id); } : handleContinueToShipping}
                          className="gap-1"
                        >
                          {shipZone ? 'Continue to Payment Method' : 'Continue to Shipping'} <ChevronRight size={14} />
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {step > 1 && selectedAddr && (
                <div className="px-5 py-3 text-[13px] text-carbon">
                  <span className="font-medium">{titleCaseName(selectedAddr.recipientName)}</span>
                  {' — '}
                  {dedupeAddressParts([selectedAddr.addressLine1, selectedAddr.city, selectedAddr.state])}
                  {selectedAddr.phoneNumber?.trim() && <span className="block text-slate mt-[2px]" translate="no">{formatPhone(selectedAddr.phoneNumber)}</span>}
                  {shipZone && <span className="block text-slate mt-[2px]">Delivery: {zoneTitle(shipZone)} — {shippingLabel}{shipZone.estimatedDeliveryTime ? ` · Estimated delivery: ${shipZone.estimatedDeliveryTime}` : ''}</span>}
                </div>
              )}
            </div>

            {!singleShip && (<>
            <div className="h-px bg-bone" />

            {/* Step 2: Shipping */}
            <div className={clsx('transition-opacity', step < 2 && 'opacity-50 pointer-events-none')}>
              <div className="flex items-center gap-3 px-5 py-4 border-b border-bone">
                <StepBadge n={2} active={step === 2} done={step > 2} />
                <Truck size={16} className="text-brand-orange" />
                <span className="font-semibold text-[14px] text-carbon">Shipping Method</span>
                {step > 2 && (
                  <Button
                    variant="ghost" size="sm"
                    onClick={() => setStep(2)}
                    className="ms-auto text-[12px] text-brand-orange font-medium cursor-pointer"
                  >
                    <ArrowDownCircle size={14} className="inline align-middle me-1" />Change Shipping Method

                  </Button>
                )}
              </div>

              {step === 2 && (
                <div className="p-5">
                  {zonesLoading ? (
                    <div className="flex flex-col gap-4">
                      <SkeletonBox height={54} rounded="10px" />
                      <SkeletonBox height={32} width={180} rounded="8px" />
                    </div>
                  ) : (
                    <div className="flex flex-col gap-4">
                      {pickupAvailable && (
                        <PickupPointPicker
                          currency={checkoutCur}
                          cities={pickupCities}
                          city={pickupCity}
                          addressCity={selectedAddr?.city ?? ''}
                          onCity={c => { setPickupCityChoice(c); setSelectedPickupId(null); }}
                          loading={pickupPointsLoading}
                          points={pickupPoints}
                          mode={deliveryMode}
                          onMode={m => {
                            if (m === deliveryMode) return;
                            // The checkout (if any) was priced for the other way of receiving: drop it so the fee can't carry over.
                            setCheckout(null); setSummary(null); setCodInfo(null); setAllowedMethods([]); setSelectedMethod(null);
                            setClientSecret(null); setClientSecretMode(null); setChargeAmount(null); setInitiatePaymentErr(''); setPlaceError('');
                            setCheckoutError('');
                            setDeliveryMode(m);
                          }}
                          selectedId={selectedPickupId}
                          onSelect={setSelectedPickupId}
                        />
                      )}
                      {(!pickupAvailable || deliveryMode === 'home') && (<>
                      {matchingZones.length === 0 && (
                        <div role="alert" className="flex items-start gap-2 text-[12.5px] text-charcoal bg-cream border border-bone rounded-[8px] px-3 py-3">
                          <AlertCircle size={14} className="mt-[1px] flex-shrink-0 text-brand-orange" />
                          {zonesError ? (<div>
                            <p className="font-semibold text-carbon">Couldn't load delivery options</p>
                            <p className="text-slate mt-[2px]">{zonesError}{' '}<button type="button" onClick={refetchZones} className="text-brand-orange font-semibold bg-transparent border-0 p-0 cursor-pointer">Try again</button></p>
                          </div>) : (<div>
                            <p className="font-semibold text-carbon">We don't deliver to {selectedAddr?.city || 'this address'} yet</p>
                            <p className="text-slate mt-[2px]">
                              Try another address, or contact support@edudeen.com.{' '}
                              <button type="button" onClick={() => setStep(1)} className="text-brand-orange font-semibold bg-transparent border-0 p-0 cursor-pointer">
                                Change address
                              </button>
                            </p>
                          </div>)}
                        </div>
                      )}
                      {/* Dropdown trigger */}
                      <div className="relative" ref={shippingDropRef}>
                        <button
                          type="button"
                          onClick={() => setShippingDropOpen(o => !o)}
                          className={clsx(
                            'w-full flex items-center justify-between gap-3 px-4 py-3 rounded-[10px] border bg-cream text-start transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange',
                            shippingDropOpen ? 'border-brand-orange ring-2 ring-brand-pale-orange' : 'border-bone hover:border-[#c5c4bc]',
                          )}
                        >
                          {selectedZone ? (
                            <div className="flex-1 min-w-0 flex items-center justify-between">
                              <div>
                                <p className="text-[13px] font-semibold text-carbon">
                                  {zoneTitle(selectedZone)}
                                </p>
                                <p className="text-[12px] text-slate mt-[1px]">
                                  {selectedZone.estimatedDeliveryTime ? `Estimated delivery: ${selectedZone.estimatedDeliveryTime}` : 'The seller will contact you about delivery'}
                                </p>
                              </div>
                              <span className="text-[13px] font-bold text-carbon ms-4 flex-shrink-0">
                                {zonePrice(selectedZone)}
                              </span>
                            </div>
                          ) : (
                            <span className="text-[13px] text-slate">Select a shipping method…</span>
                          )}
                          <ChevronRight size={15} className={clsx('flex-shrink-0 text-slate transition-transform ms-2', shippingDropOpen && 'rotate-90')} />
                        </button>

                        {/* Dropdown list */}
                        {shippingDropOpen && (
                          <div className="absolute top-full start-0 end-0 mt-1 bg-white border border-bone rounded-[10px] z-20 overflow-hidden">
                            {matchingZones.length === 0 ? (
                              <div className="px-4 py-4 text-[13px] text-slate text-center">
                                We don't deliver to {selectedAddr?.city || 'this address'} yet.
                              </div>
                            ) : matchingZones.map((zone, i) => (
                              <button
                                key={zone._id}
                                type="button"
                                onClick={() => { setSelectedZoneId(zone._id); setShippingDropOpen(false); }}
                                className={clsx(
                                  'w-full flex items-center gap-3 px-4 py-3 text-start transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange',
                                  i > 0 && 'border-t border-bone',
                                  selectedZoneId === zone._id ? 'bg-brand-pale-orange' : 'hover:bg-cream',
                                )}
                              >
                                <div className={clsx(
                                  'mt-[1px] w-4 h-4 rounded-full border-2 flex-shrink-0 flex items-center justify-center transition-colors',
                                  selectedZoneId === zone._id ? 'border-brand-orange' : 'border-[#c5c4bc]',
                                )}>
                                  {selectedZoneId === zone._id && (
                                    <div className="w-2 h-2 rounded-full bg-brand-orange" />
                                  )}
                                </div>
                                <div className="flex-1 min-w-0">
                                  <p className="text-[13px] font-semibold text-carbon">
                                    {zoneTitle(zone)}
                                  </p>
                                  <p className="text-[12px] text-slate mt-[1px]">
                                    {zone.estimatedDeliveryTime ? `Estimated delivery: ${zone.estimatedDeliveryTime}` : 'The seller will contact you about delivery'}
                                  </p>
                                </div>
                                <span className="text-[13px] font-bold text-carbon flex-shrink-0">
                                  {zonePrice(zone)}
                                </span>
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                      </>)}

                      {checkoutError && (
                        <CheckoutErrorBox message={checkoutError} onRetry={() => { void handleContinueToPayment(); }} busy={creatingCheckout} />
                      )}

                      <div>
                        <Button
                          variant="primary" size="sm"
                          disabled={deliveryMode === 'pickup' ? !selectedPickup : !selectedZoneId}
                          loading={creatingCheckout}
                          iconRight={!creatingCheckout && <ChevronRight size={14} />}
                          onClick={() => { void handleContinueToPayment(); }}
                          className="gap-1"
                        >
                          {creatingCheckout ? 'Creating checkout…' : 'Continue to Payment Method'}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {step > 2 && selectedPickup && (
                <div className="px-5 py-3 text-[13px] text-carbon">
                  <span className="font-medium"><span>Pick up at </span><span translate="no">{selectedPickup.name}</span></span>
                  {' — '}
                  {shippingLabel}
                  <span className="block text-slate mt-[2px]" translate="no">{[selectedPickup.address, selectedPickup.city].filter(Boolean).join(', ')}</span>
                </div>
              )}
              {step > 2 && selectedZone && !selectedPickup && (
                <div className="px-5 py-3 text-[13px] text-carbon">
                  <span className="font-medium">{zoneTitle(selectedZone)}</span>
                  {' — '}
                  {checkout ? shippingLabel : zonePrice(selectedZone)}{selectedZone.estimatedDeliveryTime ? ` · Estimated delivery: ${selectedZone.estimatedDeliveryTime}` : ''}
                </div>
              )}
            </div>
            </>)}

            <div className="h-px bg-bone" />

            {/* Step 3: Payment Method (selection only — payment itself happens after Review) */}
            <div className={clsx('transition-opacity', step < 3 && 'opacity-50 pointer-events-none')}>
              <div className="flex items-center gap-3 px-5 py-4 border-b border-bone">
                <StepBadge n={3} active={step === 3} done={step > 3} />
                <CreditCard size={16} className="text-brand-orange" />
                <span className="font-semibold text-[14px] text-carbon">Payment Method</span>
                {step > 3 && selectedMethod && PAYMENT_LABELS[selectedMethod] && (
                  <span className="hidden sm:inline text-[12.5px] text-slate truncate">· {PAYMENT_LABELS[selectedMethod].label}</span>
                )}
                {step > 3 && (
                  <Button
                    variant="ghost" size="sm"
                    onClick={() => setStep(3)}
                    className="ms-auto text-[12px] text-brand-orange font-medium cursor-pointer"
                  >
                    <ArrowDownCircle size={14} className="inline align-middle me-1" />Change Payment Method
                  </Button>
                )}
              </div>

              {step === 3 && (
                <div className="p-5">
                  {digitalPaymentBlocked && (
                    <div className="mb-4">
                      <DigitalPaymentNotice physicalCount={physicalItemCount} onPhysicalOnly={switchToPhysicalOnly} onBack={() => navigate('/cart')} />
                    </div>
                  )}
                  {usableMethods.length === 0 && !digitalPaymentBlocked && (
                    <div className="flex items-start gap-2 text-[12px] text-error bg-error-bg border border-error-border rounded-[8px] px-3 py-3 mb-4">
                      <AlertCircle size={13} className="mt-[1px] flex-shrink-0" />
                      <span>
                        <span>No payment method is available for this order right now. Please try again shortly.</span>{' '}
                        <Link to="/contact-us" className="font-semibold underline text-error">Contact support</Link>
                      </span>
                    </div>
                  )}
                  {!digitalPaymentBlocked && codInfo && !codInfo.available && codInfo.reason && (
                    <div className="flex items-start gap-2 text-[12px] text-slate bg-cream border border-bone rounded-[8px] px-3 py-2.5 mb-3">
                      <AlertCircle size={13} className="mt-[1px] flex-shrink-0" />
                      <span>{codInfo.reason}</span>
                    </div>
                  )}
                  {!digitalPaymentBlocked && deliveryOffer && (
                    <FreeDeliveryBanner
                      offer={{ ...deliveryOffer, advanceAvailable: deliveryOffer.advanceAvailable && codOffered }}
                      selectedMethod={selectedMethod}
                      busy={!!offerBusy}
                      onOpen={() => { setOfferError(''); setOfferModal(true); }}
                      onChoose={(c) => void chooseDeliveryOffer(c)}
                    />
                  )}
                  {offerError && !offerModal && <p role="alert" className="text-[12px] text-error -mt-1 mb-3">{offerError}</p>}
                  {(selectedMethod === 'cash_on_delivery' || selectedMethod === 'split') && codInfo?.advance && (
                    <div className="text-[12.5px] text-charcoal bg-[#fff8ea] border border-[#f1d9a3] rounded-[8px] px-3 py-2.5 mb-3" role="status">
                      <p className="m-0 font-semibold text-carbon">{`This order needs an advance of ${formatPrice(codInfo.advance.amount, codInfo.advance.currency)}`}</p>
                      <p className="m-0 mt-0.5">{`After you place it, pay the advance online (card, JazzCash, Easypaisa or bank transfer) within ${codInfo.advance.payWithinHours} hours to confirm it. You pay the rest in cash on delivery.`}</p>
                    </div>
                  )}
                  {selectedMethod === 'cash_on_delivery' && codInfo && codInfo.feePerPackage > 0 && codInfo.feeTotal > 0 && (
                    <div className="text-[12px] text-slate bg-cream border border-bone rounded-[8px] px-3 py-2.5 mb-3 flex flex-col gap-1">
                      <p>
                        {codInfo.packageCount > 1 && codFeePackages > 1
                          ? `Cash on Delivery adds a ${formatPrice(codInfo.feePerPackage, checkoutCur)} fee on ${codFeePackages} packages (${formatPrice(codInfo.feeTotal, checkoutCur)}).`
                          : `Cash on Delivery adds a ${formatPrice(codInfo.feePerPackage, checkoutCur)} fee.`}
                      </p>
                      <p className="font-medium text-carbon">{`Total to pay on delivery: ${formatPrice(totalDue, checkoutCur)}`}</p>
                    </div>
                  )}
                  {selectedMethod === 'cash_on_delivery' && (checkout?.shippingByStore?.length ?? 0) > 1 && (
                    <div className="text-[12px] text-slate bg-cream border border-bone rounded-[8px] px-3 py-2.5 mb-3 flex flex-col gap-1">
                      <p>Each seller delivers separately, so you will pay each package in cash when it arrives. Keep the amount for every package ready.</p>
                      {checkout!.shippingByStore!.map((line, idx) => {
                        const amt = packageTotal(checkout!, line);
                        return amt == null ? null : (
                          <p key={line.storeId} className="font-medium text-carbon">
                            {`Package ${idx + 1}: ${formatPrice(amt + codFeeFor(line.storeId), checkoutCur)}`}
                          </p>
                        );
                      })}
                    </div>
                  )}
                  <div className={clsx('mb-4', digitalPaymentBlocked && 'hidden')}>
                    <PaymentMethodOptions
                      methods={usableMethods}
                      moreSoon={usableMethods.length > 0 && usableMethods.length < effectiveMethods.length}
                      selectedMethod={selectedMethod}
                      onSelect={setSelectedMethod}
                      summary={summary}
                      currency={checkout?.currency}
                    />
                  </div>

                  <div className={clsx(digitalPaymentBlocked && 'hidden')}>
                    <Button
                      variant="primary" size="sm"
                      disabled={!selectedMethod || !usableMethods.includes(selectedMethod) || digitalPaymentBlocked}
                      onClick={() => { if (selectedMethod) saveConfirmedMethod(selectedMethod); setStep(4); }}
                      className="gap-1"
                    >
                      Continue to Review <ChevronRight size={14} />
                    </Button>
                  </div>
                </div>
              )}

              {step > 3 && selectedMethod && (
                <div className="px-5 py-3 text-[13px] text-carbon">
                  <span className="font-medium">{PAYMENT_LABELS[selectedMethod]?.label ?? selectedMethod}</span>
                  {selectedMethod === 'split' && summary?.digitalSubtotal != null && summary?.physicalSubtotal != null ? (
                    <> {' — '}{formatPrice(summary.digitalSubtotal, checkoutCur)} now, {formatPrice(summary.physicalSubtotal, checkoutCur)} on delivery</>
                  ) : (
                    <> {' — '}{formatPrice(selectedMethod === 'cash_on_delivery' ? totalDue : (chargeAmount ?? total), checkoutCur)}</>
                  )}
                </div>
              )}
            </div>

            <div className="h-px bg-bone" />

            {/* Step 4: Review & Confirm */}
            <div className={clsx('transition-opacity', step < 4 && 'opacity-50 pointer-events-none')}>
              <div className="flex items-center gap-3 px-5 py-4 border-b border-bone">
                <StepBadge n={4} active={step === 4} done={false} />
                <PackageCheck size={16} className="text-brand-orange" />
                <span className="font-semibold text-[14px] text-carbon">Review &amp; Confirm</span>
              </div>

              {step === 4 && (
                <div className="p-5">
                  {/* Recap — everything the buyer picked in steps 1-3, one place */}
                  <div className="rounded-[10px] border border-bone bg-cream px-4 py-3 mb-4 flex flex-col gap-2.5">
                    {selectedPickup ? (
                      <div className="flex justify-between gap-3 text-[12.5px]">
                        <span className="text-slate flex-shrink-0">Collect from</span>
                        <span className="font-medium text-carbon text-end" translate="no">
                          {selectedPickup.name} — {[selectedPickup.address, selectedPickup.city].filter(Boolean).join(', ')}
                          {selectedPickup.hours && <span className="block text-[11px] font-normal text-slate">{selectedPickup.hours}</span>}
                          <span className="block text-[11px] font-normal text-slate">{titleCaseName(selectedAddr?.recipientName)}</span>
                        </span>
                      </div>
                    ) : (
                    <div className="flex justify-between gap-3 text-[12.5px]">
                      <span className="text-slate flex-shrink-0">Deliver to</span>
                      <span className="font-medium text-carbon text-end">
                        {titleCaseName(selectedAddr?.recipientName)} — {dedupeAddressParts([selectedAddr?.addressLine1, selectedAddr?.city, selectedAddr?.state])}
                      </span>
                    </div>
                    )}
                    <div className="flex justify-between gap-3 text-[12.5px]">
                      <span className="text-slate flex-shrink-0">Phone</span>
                      <span className="font-medium text-carbon text-end" translate="no">{selectedAddr?.phoneNumber?.trim() ? maskPhone(selectedAddr.phoneNumber) : '—'}</span>
                    </div>
                    {/* ONE Delivery row: "<method> · <fee or Free>" - the same value the Order Summary shows. */}
                    <div className="flex justify-between gap-3 text-[12.5px]">
                      <span className="text-slate flex-shrink-0">Delivery</span>
                      <span className="font-medium text-carbon text-end">
                        {selectedPickup ? <><span>Pickup point</span>{` · ${shippingLabel}`}</> : selectedZone ? `${zoneTitle(selectedZone)} · ${shippingLabel}` : '—'}
                        {!selectedPickup && selectedZone?.estimatedDeliveryTime &&<span className="block text-[11px] font-normal text-slate"><span>Estimated </span><span translate="no">{selectedZone.estimatedDeliveryTime}</span></span>}
                        {(checkout?.shippingByStore?.length ?? 0) === 1 && <DeliveryVia line={checkout!.shippingByStore![0]} block />}
                      </span>
                    </div>
                    {checkout && (checkout.shippingByStore?.length ?? 0) > 1 && checkout.shippingByStore!.map((line, idx, arr) => {
                      const storeName = checkout.items.find(i => i.storeId === line.storeId)?.sellerName || `Store ${idx + 1}`;
                      const pkgTotal = packageTotal(checkout, line);
                      return (
                        <div key={line.storeId} className="flex flex-col gap-0.5">
                        <div className="flex justify-between gap-3 text-[12.5px]">
                          <span className="text-slate flex-shrink-0">{`Package ${idx + 1} of ${arr.length} - ${storeName}`}</span>
                          <span className="font-medium text-carbon text-end">{pkgTotal != null ? formatPrice(pkgTotal + (selectedMethod === 'cash_on_delivery' ? codFeeFor(line.storeId) : 0), checkoutCur) : ((line.fee ?? line.shippingFee ?? 0) > 0 ? formatPrice(line.fee ?? line.shippingFee ?? 0, checkoutCur) : 'Free')}</span>
                        </div>
                        <DeliveryVia line={line} />
                        </div>
                      );
                    })}
                    <div className="flex justify-between gap-3 text-[12.5px]">
                      <span className="text-slate flex-shrink-0">Payment</span>
                      <span className="font-medium text-carbon text-end">
                        {!selectedMethod ? '—' : selectedMethod === 'split' && summary?.digitalSubtotal != null && summary?.physicalSubtotal != null
                          ? `${PAYMENT_LABELS.split.label} · ${formatPrice(summary.digitalSubtotal, checkoutCur)} now, ${formatPrice(summary.physicalSubtotal, checkoutCur)} on delivery`
                          : `${PAYMENT_LABELS[selectedMethod]?.label ?? selectedMethod} · ${formatPrice(selectedMethod === 'cash_on_delivery' ? totalDue : (chargeAmount ?? total), checkoutCur)}`}
                      </span>
                    </div>
                  </div>

                  {checkout && checkout.items.length > 0 && (
                    <ul className="list-none p-0 m-0 mb-4 rounded-[10px] border border-bone divide-y divide-bone">
                      {checkout.items.map(item => (
                        <li key={item.variantId} className="flex items-center justify-between gap-3 px-4 py-2.5 text-[12.5px]">
                          {item.image && <img src={item.image} alt="" loading="lazy" className="w-10 h-10 rounded-[6px] object-cover bg-cream shrink-0" />}
                          <span className="text-carbon min-w-0 flex-1">
                            {item.name}
                            <span className="text-slate ms-1">×{item.quantity}</span>
                            {item.sellerName && <span className="block text-[11px] text-slate"><span>Sold by </span><span translate="no">{item.sellerName}</span></span>}
                          </span>
                          <span className="font-medium text-carbon shrink-0">{formatPrice(lineAmt(item, item.totalPrice), summaryCur)}</span>
                        </li>
                      ))}
                    </ul>
                  )}

                  {checkout && !isDigital && <GiftOptions checkoutId={checkout._id} onTotals={t => setCheckout(c => c && { ...c, shippingFee: t.shippingFee, totalAmount: t.totalAmount })} />}

                  {selectedMethod !== 'cash_on_delivery' && (
                    <div className="flex items-center gap-1 text-[11px] text-slate mb-4">
                      <ShieldCheck size={12} className="text-success" />
                      Your payment info is secure and encrypted
                    </div>
                  )}

                  {placeError && (
                    <div className="flex items-start gap-2 text-[12px] text-error bg-error-bg border border-error-border rounded-[8px] px-3 py-2 mb-4">
                      <AlertCircle size={13} className="mt-[1px] flex-shrink-0" />
                      {placeError}
                    </div>
                  )}

                  {phoneMissing && (
                    <div role="alert" className="flex items-start gap-2 text-[12px] text-error bg-error-bg border border-error-border rounded-[8px] px-3 py-2 mb-4">
                      <AlertCircle size={13} className="mt-[1px] flex-shrink-0" />
                      <span>
                        Add a phone number to your delivery address so the courier can reach you.{' '}
                        <button type="button" onClick={() => setStep(1)} className="font-semibold underline bg-transparent border-0 p-0 cursor-pointer text-error">Edit address</button>
                      </span>
                    </div>
                  )}

                  <p className="text-[11.5px] text-slate mb-3 m-0">
                    <span>By placing the order you agree to the </span>
                    <Link to="/terms-of-service" className="underline text-brand-royal">Terms of Service</Link>
                    <span> and </span>
                    <Link to="/returns" className="underline text-brand-royal">Refund policy</Link>
                  </p>

                  {needCodOtp && checkout && (
                    <CodPhoneConfirm checkoutId={checkout._id} phone={codInfo?.otpPhone ?? null} onVerified={() => setCodOtpFor(checkout._id)} />
                  )}

                  {phoneMissing || needCodOtp ? null : selectedMethod === 'stripe' || selectedMethod === 'split' ? (
                    <CardPaymentSlot
                      checkoutReady={!!checkout}
                      clientSecret={clientSecret}
                      initiating={initiatingPayment}
                      initiateError={initiatePaymentErr}
                      polling={pollingStatus}
                      amount={chargeAmount ?? total}
                      currency={checkout?.currency ?? 'USD'}
                      onConfirmed={handleStripeConfirmed}
                    />
                  ) : selectedMethod === 'manual_bank_transfer' ? (
                    checkout && (
                      <ManualBankTransferSlot
                        checkoutId={checkout._id}
                        amount={total}
                        currency={checkout.currency}
                        fxSnapshots={checkout.fxSnapshots}
                        onSubmitted={handleManualPaymentSubmitted}
                      />
                    )
                  ) : isHostedProvider(selectedMethod) && checkout ? (
                    <HostedPayButton provider={selectedMethod} checkoutId={checkout._id} label={PAYMENT_LABELS[selectedMethod].label} />
                  ) : (
                    <Button
                      variant="primary" size="lg"
                      disabled={!selectedMethod || !usableMethods.includes(selectedMethod)}
                      loading={placing}
                      icon={!placing && <PackageCheck size={16} />}
                      onClick={handlePlaceOrder}
                      className="gap-2 w-full justify-center"
                    >
                      {placing ? 'Placing Order…' : selectedMethod === 'free' ? 'Place free order' : selectedMethod === 'wallet' ? 'Pay with wallet' : selectedMethod === 'cash_on_delivery' ? 'Place order' : 'Confirm & Pay'}
                    </Button>
                  )}
                </div>
              )}
            </div>

          </div>
          )} {/* end isDigital ? ... : ... */}

          {/* ── Right: Order Summary ──────────────────────────────────── */}
          <div className="bg-white rounded-xl border border-bone p-6 lg:sticky top-20">
            <p className="text-[15px] font-bold text-carbon mb-[18px]">Order Summary</p>

            {/* Items — the whole cart, one order */}
            <div className="flex flex-col gap-2 mb-5">
              {(() => { return checkout
                ? checkout.items.map(item => (
                  <div key={item.variantId} className="flex justify-between text-[12px] gap-2">
                    <span className="text-carbon truncate max-w-[150px]">
                      {item.name}
                      <span className="text-slate ms-1">×{item.quantity}</span>
                      {!!item.premiumDiscountPercent && item.premiumDiscountPercent > 0 && <PremiumChip percent={item.premiumDiscountPercent} seller={item.premiumSellerPercent} platform={item.premiumPlatformPercent} className="ms-1" />}
                    </span>
                    <span className="font-medium text-carbon flex-shrink-0 text-end">
                      {!!item.premiumDiscountPercent && item.premiumDiscountPercent > 0 && item.originalPrice != null && (
                        <s className="block text-[12px] font-normal text-slate">{formatPrice(lineAmt(item, item.originalPrice * item.quantity), summaryCur)}</s>
                      )}
                      {formatPrice(lineAmt(item, item.totalPrice), summaryCur)}
                    </span>
                  </div>
                ))
                : !cartLoading && cartItems.map(item => {
                  const price = item.unitPrice ?? item.price ?? 0;
                  const ttl   = item.premiumItemTotal != null ? convertToDisplay(item.premiumItemTotal, item.currency) : convertToDisplay(item.itemTotal ?? price * item.quantity, item.currency);
                  return (
                    <div key={item.productVariantId} className="flex justify-between text-[12px]">
                      <span className="text-carbon truncate max-w-[150px]">
                        {item.name}
                        <span className="text-slate ms-1">×{item.quantity}</span>
                      </span>
                      <span className="font-medium text-carbon flex-shrink-0">
                        {formatPrice(ttl, summaryCur)}
                      </span>
                    </div>
                  );
                })
              })()}
            </div>

            <div className="h-px bg-bone mb-4" />

            <div className="flex flex-col gap-3 mb-5">
              <div className="flex justify-between text-[13px]">
                <span className="text-slate">Subtotal</span>
                <span className="font-semibold text-carbon">{formatPrice(orderSubtotal, summaryCur)}</span>
              </div>
              {!checkout && estimate.campaignAmount !== 0 && (
                <div className="flex justify-between text-[13px]">
                  <span className={estimate.campaignAmount > 0 ? 'text-success' : 'text-slate'}>{cart?.campaignDiscount?.name || 'Sale discount'}</span>
                  <span className={`font-semibold ${estimate.campaignAmount > 0 ? 'text-success' : 'text-carbon'}`}>{estimate.campaignAmount > 0 ? '-' : '+'}{formatPrice(Math.abs(estimate.campaignAmount), summaryCur)}</span>
                </div>
              )}
              {!isDigital && (
                <div className="flex justify-between text-[13px]">
                  <span className="text-slate">Shipping</span>
                  <span className={shippingFeeKnown == null ? 'text-slate font-medium' : 'font-semibold text-carbon'}>{shippingLabel}</span>
                </div>
              )}
              {codFee > 0 && (
                <div className="flex justify-between text-[13px]">
                  <span className="text-slate">Cash on Delivery fee</span>
                  <span className="font-semibold text-carbon">{formatPrice(codFee, checkoutCur)}</span>
                </div>
              )}
              {tax > 0 && (
                <div className="flex justify-between text-[13px]">
                  <span className="text-slate">Tax</span>
                  <span className="font-semibold text-carbon">{formatPrice(tax, checkoutCur)}</span>
                </div>
              )}
              {!!summary?.subscriberSavingsUSD && summary.subscriberSavingsUSD > 0 && (
                <div className="flex justify-between text-[13px]">
                  <span className="text-success">Member savings</span>
                  <span className="font-semibold text-success">-{formatPrice(summary.subscriberSavingsUSD, checkoutCur)}</span>
                </div>
              )}
              {/* Already baked into each item's totalPrice at checkout-creation
                  time (same as member savings above) — shown here purely as a
                  breakdown line, not subtracted again in the total below.
                  Despite the "USD" field-name suffix (a naming holdover from
                  before PKR support), this is already denominated in the
                  checkout's own currency — see CheckoutService.applyCoupon's
                  "checkout's own display currency" comment for the coupon
                  case, and the parallel per-item-native-currency math for
                  the campaign case below. */}
              {premiumSavings > 0 && (
                <div className="flex justify-between text-[13px]">
                  <span className="text-[#8a6100]">Premium savings</span>
                  <span className="font-semibold text-[#8a6100]">-{formatPrice(premiumSavings, checkoutCur)}</span>
                </div>
              )}
              {!!summary?.campaignDiscountUSD && summary.campaignDiscountUSD > 0 && (
                <div className="flex justify-between text-[13px]">
                  <span className="text-success">Sale discount</span>
                  <span className="font-semibold text-success">-{formatPrice(summary.campaignDiscountUSD, checkoutCur)}</span>
                </div>
              )}
              {/* Same "already baked in" convention as the sale discount above —
                  a seller's own automatic (no-code) discount, applied server-side
                  at checkout creation, not subtracted again in the total below. */}
              {!!summary?.autoDiscountUSD && summary.autoDiscountUSD > 0 && (
                <div className="flex justify-between text-[13px]">
                  <span className="text-success">Discount</span>
                  <span className="font-semibold text-success">-{formatPrice(summary.autoDiscountUSD, checkoutCur)}</span>
                </div>
              )}
              {/* The backend rejects a coupon outright (see CheckoutService.applyCoupon)
                  if it would compute to zero real savings — e.g. every eligible
                  item is already on an active sale — so `checkout.couponCode`
                  being set here always means a genuine, nonzero discount. */}
              {!!checkout?.couponCode && (
                <div className="flex justify-between text-[13px]">
                  <span className="flex items-center gap-1 text-success">
                    <CheckCircle2 size={12} /> Coupon ({checkout.couponCode})
                  </span>
                  <span className="font-semibold text-success">-{formatPrice(couponDiscount, checkoutCur)}</span>
                </div>
              )}
              {!!checkout?.giftCardCode && (
                <div className="flex justify-between text-[13px]">
                  <span className="flex items-center gap-1 text-success">
                    <CheckCircle2 size={12} /> Gift card ({checkout.giftCardCode})
                  </span>
                  <span className="font-semibold text-success">-{formatPrice(giftCardDiscount, checkoutCur)}</span>
                </div>
              )}
            </div>

            {checkout && (
              <div className="mb-4">
                {checkout.couponCode ? (
                  <button
                    onClick={handleRemoveCoupon}
                    disabled={couponBusy}
                    className="text-[12px] font-medium text-error bg-transparent border-none cursor-pointer p-2 -m-2 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-error"
                  >
                    Remove coupon
                  </button>
                ) : (
                  <div className="flex gap-2">
                    <input
                      value={couponInput}
                      onChange={e => setCouponInput(e.target.value.toUpperCase())}
                      onKeyDown={e => { if (e.key === 'Enter' && !e.repeat && !couponBusy) { e.preventDefault(); void handleApplyCoupon(); } }}
                      placeholder="Coupon or reward code"
                      className="flex-1 min-w-0 px-3 min-h-11 text-[12.5px] border border-bone rounded-lg outline-none text-charcoal bg-white focus:border-brand-orange focus:ring-2 focus:ring-brand-orange/10"
                    />
                    <button
                      onClick={handleApplyCoupon}
                      disabled={couponBusy || !couponInput.trim()}
                      className="px-4 min-h-11 bg-white border border-bone rounded-lg text-[12.5px] font-semibold text-graphite cursor-pointer hover:bg-cream disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
                    >
                      {couponBusy ? 'Applying…' : 'Apply'}
                    </button>
                  </div>
                )}
                {!checkout.couponCode && premiumCoupon && !premiumCoupon.used && !premiumCoupon.expired && couponInput !== premiumCoupon.code && (
                  <button type="button" onClick={() => setCouponInput(premiumCoupon.code)} className="mt-1.5 p-0 bg-transparent border-none cursor-pointer text-[12px] font-semibold text-[#8a6100] hover:underline text-start">
                    {`Use my Premium coupon (${premiumCoupon.code})`}
                  </button>
                )}
                {couponError && <p className="text-[11px] text-error mt-1.5">{couponError}</p>}
                {couponSuccessMsg && (
                  <p className="flex items-center gap-1 text-[11px] font-medium text-success mt-1.5">
                    <CheckCircle2 size={12} /> {couponSuccessMsg}
                  </p>
                )}
              </div>
            )}

            {checkout && (
              <div className="mb-4">
                {checkout.giftCardCode ? (
                  <button
                    onClick={handleRemoveGiftCard}
                    disabled={giftCardBusy}
                    className="text-[12px] font-medium text-error bg-transparent border-none cursor-pointer p-2 -m-2 disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-error"
                  >
                    Remove gift card
                  </button>
                ) : (
                  <div className="flex gap-2">
                    <input
                      value={giftCardInput}
                      onChange={e => setGiftCardInput(e.target.value.toUpperCase())}
                      placeholder="Gift card code"
                      className="flex-1 min-w-0 px-3 min-h-11 text-[12.5px] border border-bone rounded-lg outline-none text-charcoal bg-white focus:border-brand-orange focus:ring-2 focus:ring-brand-orange/10"
                    />
                    <button
                      onClick={handleApplyGiftCard}
                      disabled={giftCardBusy || !giftCardInput.trim()}
                      className="px-4 min-h-11 bg-white border border-bone rounded-lg text-[12.5px] font-semibold text-graphite cursor-pointer hover:bg-cream disabled:opacity-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-orange"
                    >
                      {giftCardBusy ? 'Applying…' : 'Apply'}
                    </button>
                  </div>
                )}
                {giftCardError && <p className="text-[11px] text-error mt-1.5">{giftCardError}</p>}
                {giftCardSuccessMsg && (
                  <p className="flex items-center gap-1 text-[11px] font-medium text-success mt-1.5">
                    <CheckCircle2 size={12} /> {giftCardSuccessMsg}
                  </p>
                )}
              </div>
            )}

            <div className="h-px bg-bone mb-4" />

            <div className="flex justify-between text-[16px] font-bold">
              <span className="text-carbon">Total</span>
              <span className="text-carbon">{formatPrice(totalDue, summaryCur)}</span>
            </div>
            {/* A local display currency (AED, GBP...) is for reference only: the order is charged in USD. */}
            {displayCurrency !== 'USD' && displayCurrency !== 'PKR' && (
              <div className="mt-2 text-[12px] text-slate">
                {checkout && (
                  <p className="m-0 flex justify-between">
                    <span>Approx. in your currency</span>
                    <span>{formatPrice(convertToDisplay(totalDue, summaryCur), displayCurrency)}</span>
                  </p>
                )}
                <p className="m-0 mt-1">Prices in your currency are for reference. Payment is charged in USD.</p>
              </div>
            )}
          </div>

        </div>
      </div>
      {offerModal && deliveryOffer?.eligible && (
        <FreeDeliveryModal
          offer={{ ...deliveryOffer, advanceAvailable: deliveryOffer.advanceAvailable && codOffered }}
          codAvailable={codOffered}
          busy={offerBusy}
          error={offerError}
          onChoose={(c) => void chooseDeliveryOffer(c)}
          onClose={() => setOfferModal(false)}
        />
      )}
    </div>
  );
}

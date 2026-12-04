import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { summarizeShipping } from '@/features/seller/dashboard/shippingRules';
import { StoreSetupMeterCard } from '@/features/seller/dashboard/storemodule/StoreSetupMeterCard';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';
import { useAiStudioCredits } from '@/hooks/seller/useAiStudio';
import { currencySymbol } from '@/utils/currency';
import { statusLabel } from '@/constants/statusLabels';
import { Store, Loader2, CheckCircle, AlertCircle, Globe, Lock, History, ChevronLeft, ChevronRight, Copy, Check, CreditCard, Users } from 'lucide-react';
import { useStoreWorkspace, StorePageHeader, StoreNavMenu } from '@/components/layouts/StoreLayout';
import { useStorePlan, sidebarPlanInfo } from '@/hooks/store/useStorePlan';
import { useToast } from '@/contexts/ToastContext';
import { useLeaveGuard } from '../StoreSection/products/ProductWizard';
import { SettingsRegistryProvider, SettingsSaveBar, useRegisterSection, useSettingsRegistry, useSettingsSection } from './settingsDirty';
import { getStorefrontUrl } from '@/utils/storefrontUrl';
import { apiUpdateStore, apiSetCustomDomain, apiVerifyCustomDomain, apiSetWhiteLabel, type ProductType, type CustomDomainStatus } from '@/api/services/store';
import { apiGetStoreEntitlements, type EntitlementsSummary } from '@/api/services/platformPlans';
import { apiGetStripeConnectStatus, apiCreateStripeConnectOnboardingLink, apiSyncStripeConnectStatus, type StripeConnectStatus } from '@/api/services/stripeConnect';
import { apiGetCategoryTree, type CategoryNode } from '@/api/services/categories';
import { useMyStores } from '@/hooks/store/useMyStores';
import { Toggle } from '@/components/comman/ui';
import { StoreImageField, StoreTextField } from '@/features/seller/store/StoreProfileFields';
import { STORE_PHONE_PLACEHOLDER, storeFieldError } from '@/utils/storeProfileRules';
import { Button } from '@/components/comman/ui/Button';
import { TabBar, type Tab } from '@/components/comman/ui/TabBar';
import { ActivityLogTab } from './tabs/ActivityLogTab';
import { ReturnPolicyCard } from './ReturnPolicyCard';
import { PremiumDiscountCard } from './PremiumDiscountCard';
import { ProductSeriesCard } from './ProductSeriesCard';
import { HolidayCard } from './HolidayCard';
import { CodRulesCard } from './CodRulesCard';
import { StoreTeamTab } from './tabs/StoreTeamTab';
import { getActAsSession } from '@/utils/authCookie';

const TABS: Tab[] = [
  { id: 'general',  label: 'General' },
  { id: 'team',     label: 'Team' },
  { id: 'activity', label: 'Activity Log' },
];

const STORE_SETTINGS_NAV: { id: string; label: string; Icon: typeof Store }[] = [
  { id: 'general',  label: 'General',      Icon: Store   },
  { id: 'team',     label: 'Team',         Icon: Users   },
  { id: 'activity', label: 'Activity Log', Icon: History },
];

// ── Mobile-only store hero — same native-app account-hub pattern already
// built for the top-level Seller Settings page (avatar/name/identity + a
// real stats strip), just re-keyed to a STORE's identity (logo, slug,
// marketplace status) instead of a person's. Products/Revenue come from the
// same useMyStores() list the "My Stores" page already uses — never
// fabricated numbers.
function MobileStoreHero({
  name, slug, logo, status, productCount, totalSalesUSD, currency, aiCredits, loading,
}: {
  name?: string; slug?: string; logo?: string | null; status?: string;
  productCount: number | null; totalSalesUSD: number | null; currency?: string | null; aiCredits: number | null; loading: boolean;
}) {
  return (
    <div className="lg:hidden -mx-4 -mt-3">
      <div className="relative overflow-hidden bg-gradient-to-br from-brand-orange via-[#4E8F28] to-[#66AD36] px-6 pt-8 pb-12 flex flex-col items-center text-center">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.08]"
          style={{ backgroundImage: 'radial-gradient(circle at 1px 1px, white 1px, transparent 0)', backgroundSize: '22px 22px' }}
        />
        {logo ? (
          <img
            loading="lazy" decoding="async"
            src={logo} alt={name ?? 'Store'}
            className="relative size-24 rounded-full object-cover ring-4 ring-white/40 bg-white"
          />
        ) : (
          <div className="relative size-24 rounded-full bg-white/15 ring-4 ring-white/40 flex items-center justify-center text-white text-[26px] font-bold">
            {name ? name.slice(0, 2).toUpperCase() : 'ST'}
          </div>
        )}
        <p className="relative text-[19px] font-bold text-white mt-3 leading-tight">{name ?? 'Your Store'}</p>
        {slug && <p className="relative text-[13px] text-white/75 mt-[2px]">/{slug}</p>}
        <span className="relative inline-flex mt-3 px-4 py-[6px] rounded-full bg-white/20 text-[12px] font-semibold text-white capitalize">
          {(status ?? 'pending').replace(/_/g, ' ')}
        </span>
      </div>

      <div className="relative -mt-6 mx-4 rounded-t-[24px] bg-white px-2 pt-5 pb-4 flex items-center">
        <div className="flex-1 flex flex-col items-center gap-[2px]">
          <span className="text-[19px] font-bold text-brand-orange leading-none">{loading || productCount == null ? '—' : productCount}</span>
          <span className="text-[12px] text-slate">Products</span>
        </div>
        <div className="w-px h-9 bg-bone" />
        <div className="flex-1 flex flex-col items-center gap-[2px]">
          <span className="text-[19px] font-bold text-brand-orange leading-none">
            {loading || totalSalesUSD == null ? '—' : `${currencySymbol(currency)}${totalSalesUSD.toLocaleString(undefined, { maximumFractionDigits: 0 })}`}
          </span>
          <span className="text-[12px] text-slate">Revenue</span>
        </div>
        <div className="w-px h-9 bg-bone" />
        <div className="flex-1 flex flex-col items-center gap-[2px]">
          <span className="text-[19px] font-bold text-brand-orange leading-none">{aiCredits == null ? '—' : aiCredits.toLocaleString()}</span>
          <span className="text-[12px] text-slate">AI Credits</span>
        </div>
      </div>
    </div>
  );
}

// ── Mobile-only navigation menu — same grouped card-list pattern as Seller
// Settings; only 2 real destinations exist on this page (General, Activity
// Log), so it's one group rather than several — no filler items added just
// to look fuller.
function MobileStoreMenu({ active, onSelect }: { active: string; onSelect: (id: string) => void }) {
  return (
    <div className="lg:hidden bg-white border border-bone rounded-2xl overflow-hidden">
      <div className="px-5 pt-4 pb-2">
        <p className="text-[12px] font-bold uppercase tracking-[0.06em] text-slate">Store</p>
      </div>
      <div className="divide-y divide-[#f5f4ef]">
        {STORE_SETTINGS_NAV.map(item => {
          const isActive = active === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onSelect(item.id)}
              className={`w-full flex items-center gap-3 px-5 py-[13px] bg-transparent border-0 cursor-pointer text-left transition-colors ${isActive ? 'bg-cream' : 'hover:bg-cream'}`}
            >
              <div className="w-8 h-8 rounded-[9px] bg-brand-pale-orange flex items-center justify-center shrink-0">
                <item.Icon size={15} className="text-brand-orange" />
              </div>
              <span className="flex-1 text-[13px] font-medium text-charcoal">{item.label}</span>
              <ChevronRight size={15} className="text-slate shrink-0" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

const PRODUCT_TYPE_LABELS: Record<ProductType, string> = {
  physical_products:    'Physical products (we ship them)',
  digital_downloads:    'Digital downloads',
  educational_resources:'Both, plus teaching tools',
  services_bookings:    'Classes / Tutoring',
  subscriptions:        'Learning Subscriptions',
  // Retired (online-only marketplace) — kept only because the API enum still
  // has it; never offered as a choice below.
  in_person_pos:        'In-Person (retired)',
};
const ALL_PRODUCT_TYPES: ProductType[] = [
  // services_bookings (Classes / Tutoring) is not offered — there is no
  // product/booking flow behind it yet; the label above stays for legacy stores.
  'physical_products', 'digital_downloads', 'educational_resources',
];

// ── Skeleton ──────────────────────────────────────────────────────────────────
function SettingsSkeleton() {
  const box = (w: string, h: number) => (
    <div className="animate-pulse rounded-[6px] bg-bone" style={{ width: w, height: h }} />
  );
  return (
    <div className="px-4 lg:px-7 py-6">
      <div className="bg-white rounded-xl p-4 sm:p-6 border border-bone max-w-[600px]">
        {[1,2,3,4].map(i => (
          <div key={i} className="mb-5">
            {box('100px', 12)}<div className="mt-2">{box('100%', 38)}</div>
          </div>
        ))}
        {box('120px', 36)}
      </div>
    </div>
  );
}

// ── Field ─────────────────────────────────────────────────────────────────────
function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="mb-5">
      <label className="text-[12px] font-semibold text-charcoal block mb-1.5">
        {label}
      </label>
      {children}
    </div>
  );
}

const inputCls = "w-full px-3 py-[9px] rounded-lg text-[13px] border border-bone bg-bone text-charcoal outline-none box-border";

// Mirrors `CUSTOM_DOMAIN_CNAME_TARGET` in `edudeen-api/src/store/store.service.ts`
// — the frontend can't import a backend constant, so this literal must be
// kept in sync by hand if that value ever changes.
const CUSTOM_DOMAIN_CNAME_TARGET = 'stores.edudeen.com';

// Stores no longer get their own domain or payment gateway (see the note where these render).
const SHOW_OWN_DOMAIN_AND_GATEWAY = false;

/** Clipboard with a fallback for browsers/contexts where navigator.clipboard is missing or refused. */
async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; }
  } catch { /* fall through to the legacy path */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch { return false; }
}

function CopyableRow({ label, value }: { label: string; value: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard?.writeText(value).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  };
  return (
    <div className="flex items-center justify-between gap-2 py-1">
      <span className="text-[12px] text-slate w-14 shrink-0">{label}</span>
      <code className="flex-1 text-[12px] text-charcoal bg-white border border-bone rounded-md px-2 py-1 truncate">{value}</code>
      <button type="button" onClick={copy} title="Copy" className="shrink-0 w-7 h-7 flex items-center justify-center rounded-md border-none bg-transparent text-slate hover:bg-white hover:text-charcoal cursor-pointer">
        {copied ? <Check size={13} className="text-success" /> : <Copy size={13} />}
      </button>
    </div>
  );
}

// ── Custom Domain & White Label ─────────────────────────────────────────────
const CONNECT_STATUS_LABEL: Record<StripeConnectStatus['status'], { label: string; cls: string; Icon: typeof CheckCircle }> = {
  not_connected: { label: 'Not connected', cls: 'text-slate bg-[#f3f2ec]', Icon: AlertCircle },
  pending:       { label: 'Setup incomplete', cls: 'text-warning bg-warning-bg', Icon: AlertCircle },
  active:        { label: 'Active — receiving payments directly', cls: 'text-success bg-success-bg', Icon: CheckCircle },
  restricted:    { label: 'Restricted by Stripe', cls: 'text-error bg-error-bg', Icon: AlertCircle },
};

/** Seller's own payment gateway (Stripe Connect Express) — when active, a
 *  buyer's payment for THIS store's checkout is routed directly to the
 *  seller's own connected Stripe account (Edudeen's commission taken as an
 *  `application_fee_amount`), bypassing the platform's shared account and
 *  internal payout-request flow entirely for that sale. Store-agnostic:
 *  Stripe Connect is a per-SELLER account (one legal entity, one bank
 *  account), same as `Seller.stripeCustomerId` is already used platform-plan-
 *  billing-wide regardless of how many stores that seller runs — so this
 *  card's status is the seller's, not scoped to just the current store. */
function PaymentGatewayCard() {
  const [status, setStatus] = useState<StripeConnectStatus | null>(null);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const load = params.get('connect') === 'done'
      ? apiSyncStripeConnectStatus()
      : apiGetStripeConnectStatus();
    load.then(res => setStatus(res.data)).catch(() => {}).finally(() => setLoading(false));
  }, []);

  async function startConnect() {
    setConnecting(true); setError('');
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('connect');
      const refreshUrl = url.toString();
      url.searchParams.set('connect', 'done');
      const returnUrl = url.toString();
      const res = await apiCreateStripeConnectOnboardingLink(refreshUrl, returnUrl);
      window.location.href = res.data.url;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to start Stripe onboarding.');
      setConnecting(false);
    }
  }

  const info = status ? CONNECT_STATUS_LABEL[status.status] : null;

  return (
    <div className="bg-white rounded-xl p-4 sm:p-6 border border-bone">
      <div className="flex items-center gap-2 mb-5">
        <div className="w-[30px] h-[30px] rounded-lg bg-brand-pale-orange flex items-center justify-center">
          <CreditCard size={15} className="text-brand-orange" />
        </div>
        <p className="text-[14px] font-semibold text-charcoal">Payment Gateway</p>
      </div>

      {loading ? (
        <Loader2 size={16} className="animate-spin text-slate" />
      ) : (
        <>
          <p className="text-[12.5px] text-slate mb-3">
            Connect your own Stripe account to receive buyer payments directly — Edudeen's platform fee is deducted automatically, and the rest lands straight in your bank account via Stripe's own payout schedule, instead of waiting for the monthly payout.
          </p>

          {info && (
            <span className={`inline-flex items-center gap-1.5 text-[12px] font-semibold px-2.5 py-1 rounded-full mb-3 ${info.cls}`}>
              <info.Icon size={12} /> {info.label}
            </span>
          )}

          {error && <p className="text-[12px] text-error mb-2">{error}</p>}

          {status?.status !== 'active' && (
            <div>
              <Button size="sm" loading={connecting} onClick={startConnect}>
                {status?.connected ? 'Continue Setup' : 'Connect with Stripe'}
              </Button>
            </div>
          )}

          {status?.status === 'active' && (
            <p className="text-[12px] text-slate">
              Not seeing a store you expect here? Stripe Connect is tied to your seller account as a whole, not one specific store.
            </p>
          )}
        </>
      )}
    </div>
  );
}

function DomainWhiteLabelCard({ storeId, store, refetch }: {
  storeId: string;
  store: { customDomain: string | null; customDomainStatus: CustomDomainStatus; whiteLabelEnabled: boolean } | null;
  refetch: () => void;
}) {
  const [entitlements, setEntitlements] = useState<EntitlementsSummary | null>(null);
  const [domain, setDomain] = useState('');
  const [savingWhiteLabel, setSavingWhiteLabel] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifyResult, setVerifyResult] = useState<{ verified: boolean; reason: string | null } | null>(null);
  const [msg, setMsg] = useState('');

  useEffect(() => {
    apiGetStoreEntitlements(storeId).then(res => setEntitlements(res.data)).catch(() => {});
  }, [storeId]);
  // Plan changed (admin gift / expiry / upgrade): only the read-only plan gating refreshes; the form fields below are never touched.
  useLiveRefresh(['plans'], () => { apiGetStoreEntitlements(storeId).then(res => setEntitlements(res.data)).catch(() => {}); }, !!storeId);

  useEffect(() => { setDomain(store?.customDomain ?? ''); setVerifyResult(null); }, [store?.customDomain]);

  const domainFeature = entitlements?.customDomainAllowed as { allowed: boolean; requiredPlan: string | null } | undefined;
  const whiteLabelFeature = entitlements?.whiteLabelAllowed as { allowed: boolean; requiredPlan: string | null } | undefined;

  // Own API call kept; only the Save button is hoisted into the tab's single bar.
  useSettingsSection('domain', {
    label: 'Custom domain',
    dirty: domain.trim() !== (store?.customDomain ?? ''),
    discard: () => setDomain(store?.customDomain ?? ''),
    save: async () => {
      setMsg(''); setVerifyResult(null);
      await apiSetCustomDomain(storeId, domain.trim() || null);
      refetch();
      setMsg('Custom domain updated — add the DNS record below, then click Verify Domain.');
    },
  });

  async function verifyDomain() {
    setVerifying(true); setMsg('');
    try {
      const res = await apiVerifyCustomDomain(storeId);
      setVerifyResult({ verified: res.data.verified, reason: res.data.reason });
      refetch();
    } catch (err) {
      setVerifyResult({ verified: false, reason: err instanceof Error ? err.message : 'Verification failed — try again.' });
    } finally {
      setVerifying(false);
    }
  }

  async function toggleWhiteLabel() {
    setSavingWhiteLabel(true); setMsg('');
    try {
      await apiSetWhiteLabel(storeId, !store?.whiteLabelEnabled);
      refetch();
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Failed to update white-label setting.');
    } finally {
      setSavingWhiteLabel(false);
    }
  }

  const isVerified = store?.customDomainStatus === 'verified';

  return (
    <div className="bg-white rounded-xl p-4 sm:p-6 border border-bone">
      <div className="flex items-center gap-2 mb-5">
        <div className="w-[30px] h-[30px] rounded-lg bg-brand-pale-orange flex items-center justify-center">
          <Globe size={15} className="text-brand-orange" />
        </div>
        <p className="text-[14px] font-semibold text-charcoal">Custom Domain & White Label</p>
      </div>

      {msg && <p className="text-[12px] text-slate mb-3">{msg}</p>}

      <Field label="Custom Domain">
        {domainFeature && !domainFeature.allowed ? (
          <div className="flex items-center gap-2 text-[12px] text-slate bg-[#f3f2ec] rounded-lg px-3 py-2.5">
            <Lock size={13} />
            Requires the {domainFeature.requiredPlan ?? 'a higher'} plan.
          </div>
        ) : (
          <>
            <div className="flex gap-2">
              <input value={domain} onChange={e => setDomain(e.target.value)} placeholder="shop.yourbrand.com" className={inputCls} />
            </div>

            {store?.customDomain && (
              <div className="mt-3 flex flex-col gap-3">
                <div className="flex items-center gap-2">
                  {isVerified ? (
                    <span className="flex items-center gap-1.5 text-[12px] font-semibold text-success bg-success-bg px-2.5 py-1 rounded-full">
                      <CheckCircle size={12} /> Verified — live on {store.customDomain}
                    </span>
                  ) : (
                    <span className="flex items-center gap-1.5 text-[12px] font-semibold text-warning bg-warning-bg px-2.5 py-1 rounded-full">
                      <AlertCircle size={12} /> Not verified yet
                    </span>
                  )}
                </div>

                {!isVerified && (
                  <div className="bg-cream/60 border border-bone rounded-lg p-3">
                    <p className="text-[12px] text-charcoal font-medium mb-2">Add this DNS record with your domain registrar, then verify:</p>
                    <CopyableRow label="Type" value="CNAME" />
                    <CopyableRow label="Host" value={store.customDomain.split('.').slice(0, -2).join('.') || '@'} />
                    <CopyableRow label="Value" value={CUSTOM_DOMAIN_CNAME_TARGET} />
                    <p className="text-[12px] text-slate mt-2">DNS changes can take a few minutes to a few hours to propagate. A bare root domain (no subdomain, e.g. just "yourbrand.com") may not support a CNAME record with your registrar — a subdomain like "shop.yourbrand.com" is the more universally supported option.</p>

                    <div className="flex items-center gap-2 mt-3">
                      <Button size="sm" variant="outline" loading={verifying} onClick={verifyDomain}>Verify Domain</Button>
                      {verifyResult && !verifyResult.verified && (
                        <p className="text-[12px] text-error">{verifyResult.reason}</p>
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </Field>

      <Field label="White-Label Branding">
        {whiteLabelFeature && !whiteLabelFeature.allowed ? (
          <div className="flex items-center gap-2 text-[12px] text-slate bg-[#f3f2ec] rounded-lg px-3 py-2.5">
            <Lock size={13} />
            Requires the {whiteLabelFeature.requiredPlan ?? 'a higher'} plan.
          </div>
        ) : (
          <label className="flex items-center gap-2.5 text-[12.5px] text-graphite cursor-pointer">
            <input type="checkbox" checked={!!store?.whiteLabelEnabled} disabled={savingWhiteLabel} onChange={toggleWhiteLabel} />
            Hide Edudeen branding on this store
          </label>
        )}
      </Field>
    </div>
  );
}

// ── Main ──────────────────────────────────────────────────────────────────────
export default function StoreSettings() {
  const { store, storeId, loading, refetch } = useStoreWorkspace();
  const shipSummary = summarizeShipping({ deliveryMethod: store?.deliveryMethod, deliverySettings: store?.deliverySettings, shipFrom: store?.shipFrom });
  const { stores: myStores } = useMyStores();
  const thisStoreListItem = myStores.find(s => s._id === storeId);
  // The credit wallet is the one AI Studio uses — store.aiCredits is a legacy field that can disagree with it.
  const aiCreditsQuery = useAiStudioCredits(storeId);
  const aiCreditBalance = aiCreditsQuery.data?.balance ?? null;

  // ?tab=team (notification link) opens the Team tab.
  const [activeTab, setActiveTab] = useState(() => (new URLSearchParams(window.location.search).get('tab') === 'team' ? 'team' : 'general'));
  // Mobile-only: whether we've drilled into a tab from the store account-hub
  // menu below — mirrors the same drill-in pattern just built for the
  // top-level Seller Settings page. Desktop ignores this; it always shows
  // the TabBar + content.
  const [mobileDrilledIn, setMobileDrilledIn] = useState(() => new URLSearchParams(window.location.search).get('tab') === 'team');
  const [name,         setName]         = useState('');
  const [description,  setDescription]  = useState('');
  const [tagline,      setTagline]      = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [productTypes, setProductTypes] = useState<ProductType[]>([]);
  const [logo,         setLogo]         = useState('');
  const [coverImage,   setCoverImage]   = useState('');
  const [categoryIds,  setCategoryIds]  = useState<string[]>([]);
  const [codEnabled,   setCodEnabled]   = useState(true);
  const [categories,   setCategories]   = useState<CategoryNode[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const toast = useToast();
  const { sub: planSub } = useStorePlan(storeId);
  const planInfo = sidebarPlanInfo(planSub, storeId ?? '', null);
  const reg = useSettingsRegistry();

  // Deep links from the completeness meter (#sp-phone, #sp-faq): open the General tab, then scroll to + focus the field.
  const { hash } = useLocation();
  useEffect(() => {
    if (loading || (hash !== '#sp-phone' && hash !== '#sp-faq')) return;
    setActiveTab('general');
    setMobileDrilledIn(true);
    const t = setTimeout(() => {
      const el = document.getElementById(hash.slice(1));
      if (!el) return;
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      (el.matches('input,textarea') ? el : el.querySelector<HTMLElement>('input,textarea'))?.focus({ preventScroll: true });
    }, 200);
    return () => clearTimeout(t);
  }, [loading, hash]);

  // Sync form when store loads
  useEffect(() => {
    if (!store) return;
    setName(store.name);
    setDescription(store.description ?? '');
    setTagline(store.tagline ?? '');
    setContactEmail(store.contactEmail ?? '');
    setContactPhone(store.contactPhone ?? '');
    setProductTypes(store.productTypes ?? []);
    setLogo(store.logo ?? '');
    setCoverImage(store.coverImage ?? '');
    setCategoryIds(store.categoryIds?.length ? store.categoryIds : (store.categoryId ? [store.categoryId] : []));
    setCodEnabled(store.codEnabled !== false);
  }, [store]);

  useEffect(() => {
    apiGetCategoryTree()
      .then(res => setCategories(res.data ?? []))
      .catch(() => {})
      .finally(() => setCategoriesLoading(false));
  }, []);

  const toggleType = (t: ProductType) =>
    setProductTypes(prev => prev.includes(t) ? prev.filter(p => p !== t) : [...prev, t]);

  const isDirty =
    !!store &&
    (name !== store.name ||
      description !== (store.description ?? '') ||
      tagline !== (store.tagline ?? '') ||
      contactEmail !== (store.contactEmail ?? '') ||
      contactPhone !== (store.contactPhone ?? '') ||
      logo !== (store.logo ?? '') ||
      coverImage !== (store.coverImage ?? '') ||
      JSON.stringify(productTypes.slice().sort()) !==
        JSON.stringify((store.productTypes ?? []).slice().sort()) ||
      codEnabled !== (store.codEnabled !== false));

  // Same function the fields use to show their error, so Save is blocked exactly when a field is red.
  const nameError =
    storeFieldError('name', name, store?.name ?? '') ??
    storeFieldError('description', description, store?.description ?? '') ??
    storeFieldError('tagline', tagline, store?.tagline ?? '') ??
    storeFieldError('contactEmail', contactEmail, store?.contactEmail ?? '') ??
    storeFieldError('contactPhone', contactPhone, store?.contactPhone ?? '');

  // The store profile form is one section of the tab; Policies / Premium / Domain cards register themselves.
  useRegisterSection(reg.registry, 'general', {
    label: 'Store profile',
    dirty: isDirty,
    blocked: nameError,
    discard: () => {
      if (!store) return;
      setName(store.name);
      setDescription(store.description ?? '');
      setTagline(store.tagline ?? '');
      setContactEmail(store.contactEmail ?? '');
      setContactPhone(store.contactPhone ?? '');
      setProductTypes(store.productTypes ?? []);
      setLogo(store.logo ?? '');
      setCoverImage(store.coverImage ?? '');
      setCodEnabled(store.codEnabled !== false);
    },
    save: async () => {
      if (!storeId) return;
      await apiUpdateStore({ storeId, name, description, tagline, contactEmail, contactPhone, productTypes, logo, coverImage, codEnabled });
      refetch();
    },
  });

  // Unsaved changes: route change + tab close use the shared guard; switching tab here would unmount the cards.
  const { dialog: leaveDialog } = useLeaveGuard(reg.dirty);
  const changeTab = (id: string) => {
    if (id === activeTab) return;
    if (reg.dirty) {
      if (!window.confirm('You have unsaved changes. Leave this tab and discard them?')) return;
      reg.discardAll();
    }
    setActiveTab(id);
  };

  const copyStoreUrl = async (url: string) => {
    if (await copyText(url)) toast.success('Store link copied.');
    else toast.error('Could not copy. Select the link and copy it manually.');
  };
  const storeUrl = store?.slug ? getStorefrontUrl(store.slug).replace(/^https?:\/\//, '') : '';
  const statusTone = store?.status === 'active' ? 'text-success bg-success-bg' : store?.status === 'rejected' ? 'text-error bg-error-bg' : 'text-warning bg-warning-bg';

  return (
    <div>
      <StorePageHeader
        title="Store Settings"
        subtitle={store?.name ?? ''}
        actions={store?.status ? (
          <div className="flex items-center gap-2 flex-wrap">
            <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-[12px] font-semibold ${statusTone}`}>{statusLabel(store.status)}</span>
            {storeId && (planInfo.to
              ? <Link to={planInfo.to} className="text-[12px] font-semibold text-brand-royal">{planInfo.text} · {planInfo.cta}</Link>
              : <span className="text-[12px] text-slate">{planInfo.text}</span>)}
          </div>
        ) : undefined}
      />

      {/* Mobile-only account hub — hero (logo/name/status + real Products/
         Revenue/AI Credits stats) + a grouped menu, replacing the TabBar
         below on small screens. Hidden once a tab has been opened. */}
      {!mobileDrilledIn && (
        <div className="lg:hidden flex flex-col gap-4 px-4 mb-5">
          <MobileStoreHero
            name={store?.name}
            slug={store?.slug}
            logo={store?.logo}
            status={store?.status}
            productCount={thisStoreListItem?.productCount ?? null}
            totalSalesUSD={thisStoreListItem?.totalSalesUSD ?? null}
            currency={thisStoreListItem?.baseCurrency}
            aiCredits={aiCreditBalance}
            loading={loading}
          />
          <MobileStoreMenu active={activeTab} onSelect={id => { changeTab(id); setMobileDrilledIn(true); }} />

          {/* Every other store section — Sales/Catalog/Customers/Growth/
             Finance, plus Integrations from the
             Settings group ('settings' itself is excluded since the local
             General tab above already covers it). This is the one place
             the full store workspace list lives on mobile — not the
             Dashboard, which stays a pure metrics page. */}
          <StoreNavMenu storeId={storeId} excludeItemIds={['settings']} />
        </div>
      )}

      {/* Mobile-only back bar — shown only once a tab is open. */}
      {mobileDrilledIn && (
        <div className="lg:hidden flex items-center gap-2 px-4 mb-1">
          <button
            onClick={() => setMobileDrilledIn(false)}
            aria-label="Back to store menu"
            className="size-8 -ml-1 flex items-center justify-center rounded-full bg-transparent border-none cursor-pointer text-charcoal hover:bg-cream transition-colors"
          >
            <ChevronLeft size={19} />
          </button>
          <p className="text-[15px] font-bold text-carbon">{TABS.find(t => t.id === activeTab)?.label ?? 'Settings'}</p>
        </div>
      )}

      <div className="hidden lg:block px-4 md:px-7 pt-3">
        <TabBar tabs={getActAsSession() ? TABS.filter(t => t.id !== 'team') : TABS} active={activeTab} onChange={changeTab} />
      </div>

      <div className={mobileDrilledIn ? 'block' : 'hidden lg:block'}>
      {activeTab === 'team' ? (
        <div className="px-4 lg:px-7 py-6">
          <StoreTeamTab />
        </div>
      ) : activeTab === 'activity' ? (
        <div className="px-4 lg:px-7 py-6">
          <ActivityLogTab />
        </div>
      ) : loading ? <SettingsSkeleton /> : (
        <SettingsRegistryProvider value={reg.registry}>
        <div className="px-4 lg:px-7 py-6 min-w-0">

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 items-start">

            {storeId && <StoreSetupMeterCard storeId={storeId} store={store} />}

            {storeId && <HolidayCard storeId={storeId} holiday={store?.holiday} refetch={refetch} />}

            {/* Left column */}
            <div className="bg-white rounded-xl p-4 sm:p-6 border border-bone">
              <div className="flex items-center gap-2 mb-5">
                <div className="w-[30px] h-[30px] rounded-lg bg-brand-pale-orange flex items-center justify-center">
                  <Store size={15} className="text-brand-orange" />
                </div>
                <p className="text-[14px] font-semibold text-charcoal">Basic Information</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-[14px]">
                <div className="mb-5"><StoreImageField kind="logo" label="Store Logo" value={logo} onChange={setLogo} /></div>
                <div className="mb-5 sm:col-span-2"><StoreImageField kind="cover" label="Cover Image" value={coverImage} onChange={setCoverImage} /></div>
              </div>

              <StoreTextField className="mb-5" field="name" label="Store Name *" value={name} onChange={setName} original={store?.name ?? ''} placeholder="Your store name" />

              <Field label={categoryIds.length > 1 ? 'Categories' : 'Category'}>
                <p className="text-[13px] text-charcoal m-0">
                  {categoriesLoading ? 'Loading…' : (categoryIds.map(id => categories.find(c => c._id === id)?.name).filter(Boolean).join(', ') || '—')}
                </p>
                <p className="text-[12px] text-slate mt-1">
                  Set when your store was created.{' '}
                  {storeId && <Link to={`/store/${storeId}/categories`} className="font-semibold text-brand-royal">Request change</Link>}
                </p>
              </Field>

              <StoreTextField className="mb-5" field="description" label="Description" rows={4} value={description} onChange={setDescription} original={store?.description ?? ''} placeholder="Describe your store…" />

              <StoreTextField className="mb-5" field="tagline" label="Tagline" value={tagline} onChange={setTagline} original={store?.tagline ?? ''} placeholder="e.g. Trusted learning resources since 2020" hint="A short line shown next to your store name on your storefront." />

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-5">
                <StoreTextField field="contactEmail" label="Contact Email" value={contactEmail} onChange={setContactEmail} original={store?.contactEmail ?? ''} placeholder="support@yourstore.com" />
                <div id="sp-phone" className="scroll-mt-24">
                  <StoreTextField field="contactPhone" label="Contact Phone" value={contactPhone} onChange={setContactPhone} original={store?.contactPhone ?? ''} placeholder={STORE_PHONE_PLACEHOLDER} />
                </div>
              </div>

              <Field label="Store URL">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[13px] text-charcoal truncate min-w-0">{storeUrl || '—'}</span>
                  {storeUrl && (
                    <Button size="xs" variant="outline" icon={<Copy size={12} />} onClick={() => void copyStoreUrl(getStorefrontUrl(store!.slug))}>Copy</Button>
                  )}
                </div>
                <p className="text-[12px] text-slate mt-1">The link cannot be changed.</p>
              </Field>
            </div>

            {/* Right column */}
            <div className="bg-white rounded-xl p-4 sm:p-6 border border-bone">
              <p className="text-[14px] font-semibold text-charcoal mb-2">Product Types</p>
              <p className="text-[12px] text-slate mb-4">How will your products reach buyers? This is the format, not the subject: you pick categories for each product.</p>

              <div className="flex flex-col gap-2.5">
                {ALL_PRODUCT_TYPES.map(t => {
                  const active = productTypes.includes(t);
                  return (
                    <div
                      key={t}
                      onClick={() => toggleType(t)}
                      className="flex items-center gap-3 px-[14px] py-3 rounded-[9px] cursor-pointer transition-all duration-150 border"
                      style={{
                        borderColor: active ? '#174771' : '#E8E6DC',
                        background: active ? '#EAF2F8' : '#FAF9F5',
                      }}
                    >
                      <div
                        className="w-[18px] h-[18px] rounded-[5px] shrink-0 flex items-center justify-center"
                        style={{
                          border: `2px solid ${active ? '#174771' : '#CBCABA'}`,
                          background: active ? '#174771' : 'transparent',
                        }}
                      >
                        {active && <CheckCircle size={11} className="text-white" />}
                      </div>
                      <span
                        className="text-[13px]"
                        style={{ fontWeight: active ? 600 : 400, color: active ? '#174771' : '#141413' }}
                      >
                        {PRODUCT_TYPE_LABELS[t]}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Payment methods */}
              <div className="mt-6 border-t border-bone pt-[18px]">
                <p className="text-[12px] font-semibold text-charcoal mb-3">Payment Methods</p>
                <div className="flex items-center justify-between gap-3 px-[14px] py-3 rounded-[9px] border border-bone bg-cream">
                  <div>
                    <p className="text-[13px] font-medium text-charcoal">Cash on Delivery</p>
                    <p className="text-[12px] text-slate">Let buyers pay in cash when their physical order arrives.</p>
                  </div>
                  <Toggle label="Cash on delivery" checked={codEnabled} onChange={setCodEnabled} />
                </div>
                <p className="text-[12px] text-slate mt-2 mb-0">
                  COD shows to buyers once shipping is set up.{' '}
                  {storeId && <Link to={`/store/${storeId}/shipping`} className="font-semibold text-brand-royal hover:underline">Open Shipping</Link>}
                </p>
                {codEnabled && storeId && <CodRulesCard storeId={storeId} />}
                <div className="mt-3 px-[14px] py-3 rounded-[9px] border border-bone bg-cream">
                  <p className="text-[13px] font-medium text-charcoal">Who ships physical orders</p>
                  <p className="text-[12px] text-slate">
                    {store?.fulfillmentMode === 'platform'
                      ? 'Edudeen ships your physical orders and collects cash on delivery. Shipping is not credited to you. Applies to new orders.'
                      : shipSummary.empty
                        ? 'Shipping is not set up yet. Choose how you deliver on the Shipping page.'
                        : `Shipping mode: ${shipSummary.method}. Change it on the Shipping page.`}
                  </p>
                </div>
              </div>

            </div>

            {/* A store has one address (edudeen.com/shop/<slug>) and Edudeen collects
               every payment, so the custom-domain / white-label and own-payment-gateway
               cards are switched off. Saved values are untouched. */}
            {SHOW_OWN_DOMAIN_AND_GATEWAY && storeId && <DomainWhiteLabelCard storeId={storeId} store={store ? { customDomain: store.customDomain, customDomainStatus: store.customDomainStatus, whiteLabelEnabled: store.whiteLabelEnabled } : null} refetch={refetch} />}
            {SHOW_OWN_DOMAIN_AND_GATEWAY && <PaymentGatewayCard />}

            {storeId && (
              <div className="rounded-xl border border-bone bg-white p-5 sm:col-span-2">
                <p className="text-[13.5px] font-semibold text-charcoal mb-1">Related settings</p>
                <p className="text-[12.5px] text-slate mb-3">These live on their own pages. Buyers pay through Edudeen's checkout, and your earnings are paid out after Edudeen's platform fee.</p>
                <div className="flex flex-wrap gap-x-5 gap-y-1">
                  <Link to={`/store/${storeId}/finance`} className="text-[13px] font-semibold text-brand-royal py-1.5">Payments &amp; payouts →</Link>
                  <Link to={`/store/${storeId}/storebuilder#sp-teacher`} className="text-[13px] font-semibold text-brand-royal py-1.5">Teacher profile →</Link>
                  <Link to={`/store/${storeId}/shipping`} className="text-[13px] font-semibold text-brand-royal py-1.5">Shipping &amp; gift wrap →</Link>
                </div>
              </div>
            )}

            {storeId && <ReturnPolicyCard storeId={storeId} policy={store?.returnPolicy} shippingNote={store?.shippingNote} faqs={store?.faqs} refetch={refetch} />}

            {storeId && <ProductSeriesCard storeId={storeId} series={store?.productSeries} refetch={refetch} />}

            {storeId && <PremiumDiscountCard storeId={storeId} discount={store?.premiumDiscount} currency={store?.baseCurrency} refetch={refetch} />}
          </div>

          <SettingsSaveBar dirty={reg.dirty} blocked={reg.blocked} saving={reg.saving} error={reg.error} onSave={() => void reg.saveAll()} onDiscard={reg.discardAll} />
        </div>
        </SettingsRegistryProvider>
      )}
      {leaveDialog}
      </div>
    </div>
  );
}

import { useState, useEffect, useCallback, type ReactNode } from 'react';
import { formatPrice } from '@/utils/formatPrice';
import { useNavigate, Navigate } from 'react-router-dom';
import { clsx } from 'clsx';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useCreateStore } from '@/hooks/store/useCreateStore';
import { TokenStorage, getRoleRedirect, type AppRole } from '@/api/services/auth';
import { Button } from '@/components/comman/ui/Button';
import {
  Camera, Palette, BookOpen, Store, Briefcase, Monitor, Globe,
  Package, Download,
  Sparkles, ArrowRight, ArrowLeft, Check, AlertTriangle, Loader2,
  ShieldCheck, Clock,
} from 'lucide-react';
import { useUpload } from '@/hooks/upload/useUpload';
import type { SellerType, ProductType, StoreData, SupportedCurrency } from '@/api/services/store';
import { apiGetCategoryTree, type CategoryNode } from '@/api/services/categories';
import { getStorefrontUrl } from '@/utils/storefrontUrl';
import {
  apiCreateOnboardingSetupIntent, apiConfirmOnboardingPaymentMethod, apiGetOnboardingProgress, apiSaveOnboardingDraft,
  apiBrowsePlatformPlans, apiChangePlatformPlan, apiFreeTrialEligibility, type PlatformPlan,
} from '@/api/services/platformPlans';
import { apiGetMyStores, MAX_STORE_CATEGORIES, MAX_STORES_PER_SELLER } from '@/api/services/store';
import { planPriceFor, planYearlyPrice, planYearlySavePct, type PlanInterval } from '@/utils/planPricing';
import { resolveSellerDestination } from '@/utils/sellerRouting';
import { AuthSplitLayout } from '@/features/auth/components/AuthSplitLayout';
import { SellerDashboardMockup } from '@/features/auth/components/mockups/AuthMockups';
import { StripeCardSetup, isStripeConfigured, confirmSubscriptionPayment } from './StripeCardSetup';
import { MagneticButton } from '@/components/comman/motion/MagneticButton';
import { m as motion } from 'motion/react';

const ONBOARDING_HIGHLIGHTS = [
  { Icon: Store,     text: 'A store built around how you sell' },
  { Icon: Sparkles,  text: 'AI Studio and analytics from day one' },
  { Icon: ShieldCheck, text: 'Verified sellers buyers can trust' },
];

// One continuous seller-activation journey, Shopify-style — store setup,
// payment method, seller profile, and what-you-sell are all steps of the
// SAME wizard, and the store itself only ever gets created once, at the very
// last step. There is no admin-review queue any more: a seller who's put a
// real card on file at the Payment step (see StripeCardSetup /
// confirmOnboardingPaymentMethod) has their store activated immediately on
// submit — see StoreService.createStore's `selfServeActivation`.
const STEPS = ['Store Info', 'Plan & Payment', 'Seller Type', 'What You Sell', 'Review'];
const TOTAL_STEPS = STEPS.length;

// Every step shares this exact outer width so the progress header (badge +
// bar + circles) renders at the same size on every tab — only the narrower
// steps constrain their inner content below it.
const STEP_WIDTH = 'max-w-[760px]';
const NARROW_CONTENT = 'max-w-[480px] mx-auto';

const SELLER_TYPES: { id: SellerType; Icon: React.ElementType; title: string; desc: string }[] = [
  { id: 'creator',  Icon: Palette,   title: 'Content Creator',  desc: 'Printables, flashcards, educational templates and media' },
  { id: 'educator', Icon: BookOpen,  title: 'Educator',       desc: 'Worksheets, lesson plans, curriculum, assessments' },
  { id: 'retailer',      Icon: Store,     title: 'Bookseller / Retailer', desc: 'Books, Quran sets, stationery and school supplies' },
  { id: 'brand_business', Icon: Briefcase, title: 'Publisher / Institute', desc: 'Publish books or run a full online learning store' },
  { id: 'freelancer',    Icon: Monitor,   title: 'Tutor / Teacher', desc: 'Offer tutoring, Quran classes or course packages' },
  { id: 'mix',      Icon: Globe,     title: 'Mix of the above', desc: 'I sell across multiple learning categories and formats' },
];

const PRODUCT_TYPES: { id: ProductType; Icon: React.ElementType; title: string; desc: string }[] = [
  { id: 'physical_products', Icon: Package,           title: 'Physical products (we ship them)', desc: 'Books, stationery, kits and anything posted to the buyer' },
  { id: 'digital_downloads', Icon: Download,          title: 'Digital downloads', desc: 'eBooks, PDFs, audio and video lessons' },
  { id: 'educational_resources', Icon: BookOpen,      title: 'Both, plus teaching tools', desc: 'Physical and digital, with the worksheet and lesson-plan tools' },
];

interface StoreForm {
  storeName:    string;
  /** 1 to MAX_STORE_CATEGORIES main categories — picking one covers its whole subcategory tree too. */
  categoryIds:   string[];
  categoryNames: string[];
  description:  string;
  logo:         string;
  sellerType:   SellerType | '';
  sellerKey:    string;
  productTypes: ProductType[];
  /** Set automatically (no form field — see DEFAULT_CURRENCY), sent to the
   *  backend as part of store creation. Locked forever once the store has
   *  its first product (see CreateStorePayload.baseCurrency). */
  baseCurrency: SupportedCurrency;
  /** Monthly store plan picked at the Plan & Payment step (charged on launch). */
  planId:       string;
  planName:     string;
  planPriceUSD: number;
  /** Full yearly price of the picked plan (12x monthly when the plan has none). */
  planYearlyUSD?: number;
  /** Billing interval for the plan (default monthly). */
  billingInterval?: PlanInterval;
}

// Edudeen is Pakistan-origin, so every store defaults to PKR pricing
// automatically — no picker shown during onboarding. A real IP/locale-based
// default can replace this constant later without touching anything else,
// since the rest of the app only ever reads `store.baseCurrency`.
const DEFAULT_CURRENCY: SupportedCurrency = 'PKR';

function readSavedInterval(): PlanInterval {
  try { return sessionStorage.getItem('sellPlanInterval') === 'yearly' ? 'yearly' : 'monthly'; } catch { return 'monthly'; }
}

// ── Step Progress header — lives inside each step's card, same badge +
// progress-line + circle treatment as CheckoutPage's step header, instead of
// a standalone bar pinned above the card.
// Set by OnboardingPage on every render: a free plan has no payment step, so the header hides it.
const STEP_FLAGS = { skipPayment: false };

function OnboardingStepHeader({ step, maxReached, onStepClick }: { step: number; maxReached: number; onStepClick: (step: number) => void }) {
  const visible = STEPS.map((label, i) => ({ label, n: i + 1 })).filter(s => !(STEP_FLAGS.skipPayment && s.n === 2));
  const pos = Math.max(0, visible.findIndex(s => s.n === step)) + 1;
  return (
    <div className="pb-4 mb-7 border-b border-bone">
      <div className="flex items-center justify-between mb-4">
        <p className="text-[13px] font-bold text-carbon">{STEPS[step - 1]}</p>
        <span className="text-[12px] font-semibold px-3 py-1 rounded-full bg-brand-pale-orange text-brand-orange">
          Step {pos} of {visible.length}
        </span>
      </div>
      <div className="relative flex justify-between items-start w-full">
        <div className="absolute top-3 start-0 end-0 h-[2px] bg-bone rounded-full" />
        <div
          className="absolute top-3 start-0 h-[2px] bg-brand-orange rounded-full transition-all duration-300"
          style={{ width: `${((pos - 1) / (visible.length - 1)) * 100}%` }}
        />
        {visible.map(({ label, n }, idx) => {
          const done = n <= maxReached && n !== step;
          const active = n === step;
          const clickable = n <= maxReached && n !== step;
          return (
            <div
              key={n}
              className={clsx('relative z-10 flex flex-col items-center gap-[6px]', clickable ? 'cursor-pointer' : 'cursor-default')}
              onClick={() => clickable && onStepClick(n)}
            >
              <div className={clsx(
                'w-6 h-6 rounded-full flex items-center justify-center text-[12px] font-bold transition-all duration-200',
                done ? 'bg-success text-white' :
                  active ? 'bg-brand-orange text-white ring-4 ring-brand-pale-orange' :
                    'bg-bone text-slate',
              )}>
                {done ? <Check size={12} /> : idx + 1}
              </div>
              <span className={clsx(
                'hidden sm:block text-[12px] font-semibold whitespace-nowrap',
                active ? 'text-brand-orange' : done ? 'text-success' : 'text-slate',
              )}>
                {label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

// Fades/lifts a step's content in whenever `step` changes, for a smoother
// transition between onboarding steps without a page-level animation library.
function StepPane({ step, children }: { step: number; children: ReactNode }) {
  const [prevStep, setPrevStep] = useState(step);
  const [visible, setVisible] = useState(true);

  // Reset the fade when `step` changes (adjusting state during render, per
  // https://react.dev/learn/you-might-not-need-an-effect — avoids the extra
  // render + effect cascade of doing this synchronously inside useEffect).
  if (step !== prevStep) {
    setPrevStep(step);
    setVisible(false);
  }

  useEffect(() => {
    if (visible) return;
    const frame = requestAnimationFrame(() => setVisible(true));
    return () => cancelAnimationFrame(frame);
  }, [visible]);

  return (
    <div className={clsx(
      'w-full flex justify-center transition-all duration-300 ease-out',
      visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-1',
    )}>
      {children}
    </div>
  );
}

// ── Step 1 — Store Info ───────────────────────────────────────────────────────
function Step1StoreInfo({ form, setForm, onNext, step, maxReached, onStepClick }: {
  form: StoreForm; setForm: (f: StoreForm) => void; onNext: () => void;
  step: number; maxReached: number; onStepClick: (step: number) => void;
}) {
  const [preview, setPreview] = useState('');
  const [categories, setCategories] = useState<CategoryNode[]>([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const canProceed = form.storeName.trim().length > 0 && form.categoryIds.length > 0;
  const { upload: uploadLogo, uploading: logoUploading } = useUpload('public');

  useEffect(() => {
    let cancelled = false;
    apiGetCategoryTree()
      .then(res => { if (!cancelled) setCategories(res.data ?? []); })
      .catch(() => {})
      .finally(() => { if (!cancelled) setCategoriesLoading(false); });
    return () => { cancelled = true; };
  }, []);

  const toggleCategory = (id: string) => {
    const picked = form.categoryIds.includes(id);
    if (!picked && form.categoryIds.length >= MAX_STORE_CATEGORIES) return;
    const categoryIds = picked ? form.categoryIds.filter(x => x !== id) : [...form.categoryIds, id];
    const categoryNames = categoryIds.map(cid => categories.find(c => c._id === cid)?.name ?? '').filter(Boolean);
    setForm({ ...form, categoryIds, categoryNames });
  };

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const blobUrl = URL.createObjectURL(file);
    setPreview(blobUrl);
    uploadLogo(file)
      .then(data => setForm({ ...form, logo: data.url }))
      .catch(() => setPreview(''));
  };

  return (
    <div className={clsx(STEP_WIDTH, 'w-full mx-auto')}>
      <OnboardingStepHeader step={step} maxReached={maxReached} onStepClick={onStepClick} />
      <div className={clsx(NARROW_CONTENT, 'text-center mb-9')}>
        <h1 className="text-[28px] font-bold text-carbon mb-2">Set up your store</h1>
        <p className="text-[14px] text-slate">You can always update these details later from Settings.</p>
      </div>
      <div className={NARROW_CONTENT}>
        <div className="flex gap-5 items-center p-4 bg-cream rounded-xl mb-6">
          <label className={clsx(
            'size-[72px] rounded-2xl bg-brand-pale-orange border-2 border-dashed border-brand-orange flex items-center justify-center shrink-0 overflow-hidden',
            logoUploading ? 'cursor-wait opacity-60' : 'cursor-pointer',
          )}>
            {logoUploading
              ? <Loader2 size={28} className="text-brand-orange animate-spin" />
              : preview
                ? <img loading="lazy" decoding="async" src={preview} alt="logo" className="w-full h-full object-cover" />
                : <Camera size={28} className="text-brand-orange" />}
            <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleFile} disabled={logoUploading} />
          </label>
          <div>
            <p className="text-[13px] font-semibold text-carbon mb-1">Store Logo</p>
            <p className="text-[12px] text-slate">PNG, JPG or WebP. Click to upload.</p>
            {logoUploading && <p className="text-[12px] text-brand-orange mt-1">Uploading…</p>}
            {!logoUploading && form.logo && <p className="text-[12px] text-success mt-1">✓ Logo uploaded</p>}
          </div>
        </div>

        <div className="mb-4">
          <label htmlFor="onboard-store-name" className="block text-[12px] font-medium text-charcoal mb-[6px]">Store Name <span className="text-brand-orange">*</span></label>
          <input id="onboard-store-name" placeholder="e.g. Creative Classroom Resources"
            value={form.storeName} onChange={e => setForm({ ...form, storeName: e.target.value })}
            className="w-full px-3 py-[10px] rounded-lg border border-bone text-[13px] text-charcoal outline-none bg-white transition-[border-color,box-shadow] duration-150 focus:border-brand-orange focus:ring-2 focus:ring-brand-orange/10" />
          {form.storeName && (
            <p className="text-[12px] text-slate mt-[5px]">
              Your store URL will look like: <span className="text-brand-orange">
                {getStorefrontUrl(form.storeName.toLowerCase().replace(/\s+/g, '-')).replace(/^https?:\/\//, '')}
              </span>
            </p>
          )}
        </div>

        <div className="mb-4">
          <label className="block text-[12px] font-medium text-charcoal mb-[6px]">
            Store Categories <span className="text-brand-orange">*</span>
            <span className="text-slate font-normal"> — pick up to {MAX_STORE_CATEGORIES}</span>
          </label>
          <p className="text-[12px] text-slate mb-2">
            Picking a category covers everything filed under it too — you're never limited to one kind of product.
          </p>
          {categoriesLoading ? (
            <p className="text-[13px] text-slate">Loading categories…</p>
          ) : (
            <div className="flex flex-wrap gap-2" role="group" aria-label="Store categories">
              {categories.map(c => {
                const picked = form.categoryIds.includes(c._id);
                const disabled = !picked && form.categoryIds.length >= MAX_STORE_CATEGORIES;
                return (
                  <button
                    key={c._id} type="button" onClick={() => toggleCategory(c._id)} disabled={disabled}
                    aria-pressed={picked}
                    className={clsx(
                      'px-3 py-[7px] rounded-full text-[12.5px] font-medium border cursor-pointer transition-colors disabled:opacity-40 disabled:cursor-not-allowed',
                      picked ? 'bg-brand-orange text-white border-brand-orange' : 'bg-white text-charcoal border-bone hover:border-brand-orange/50',
                    )}
                  >
                    {c.name}
                  </button>
                );
              })}
            </div>
          )}
          {form.categoryIds.length >= MAX_STORE_CATEGORIES && (
            <p className="text-[12px] text-slate mt-2">You've picked the maximum of {MAX_STORE_CATEGORIES} — remove one to pick a different category.</p>
          )}
        </div>

        <div className="mb-6">
          <label htmlFor="onboard-description" className="block text-[12px] font-medium text-charcoal mb-[6px]">Store Description <span className="text-slate font-normal">(optional)</span></label>
          <textarea id="onboard-description" placeholder="Tell buyers what makes your store special..."
            rows={4} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })}
            className="w-full px-3 py-[10px] rounded-lg border border-bone text-[13px] text-charcoal outline-none bg-white resize-y transition-[border-color,box-shadow] duration-150 focus:border-brand-orange focus:ring-2 focus:ring-brand-orange/10" />
        </div>

        <Button variant="primary" size="lg" fullWidth onClick={() => canProceed && onNext()} disabled={!canProceed}>
          Continue <ArrowRight size={14} className="inline align-middle ms-1" />
        </Button>
      </div>
    </div>
  );
}

// ── Step 2 — Plan & Payment ───────────────────────────────────────────────────
// A store needs a paid plan (monthly or yearly). The seller picks one here and saves a
// card; the first month is charged when the store is created at the last
// step. Buyers pay Edudeen; the seller is credited with each sale minus the
// platform fee and paid out monthly after admin approval.
function Step2Payment({ form, setForm, onNext, onBack, step, maxReached, onStepClick, alreadyConfirmed, onCardSaved }: {
  form: StoreForm; setForm: (f: StoreForm) => void;
  onNext: () => void; onBack: () => void;
  step: number; maxReached: number; onStepClick: (step: number) => void;
  /** True when Seller.hasPlatformPaymentMethod was already true on load —
   *  e.g. resuming onboarding after a reload/lost connection/different
   *  device, having already confirmed a card in an earlier session. Skips
   *  straight to a "already added" confirmation instead of asking again. */
  alreadyConfirmed: boolean;
  onCardSaved: () => void;
}) {
  const [plans, setPlans] = useState<PlatformPlan[] | null>(null);
  const [plansError, setPlansError] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [loadError, setLoadError] = useState('');
  const [confirming, setConfirming] = useState(false);
  const [confirmError, setConfirmError] = useState('');

  useEffect(() => {
    let cancelled = false;
    // The free trial is one per seller — hidden once it has been used.
    Promise.all([apiBrowsePlatformPlans(), apiFreeTrialEligibility().then(r => r.data.eligible).catch(() => true)])
      .then(([res, canTrial]) => {
        if (cancelled) return;
        const paid = (res.data ?? [])
          .filter(p => !p.isCustomPricing && ((p.isFree && p.trialDays > 0 && canTrial) || (!p.isFree && (p.monthlyPriceUSD ?? 0) > 0)))
          .sort((a, b) => a.sortOrder - b.sortOrder);
        setPlans(paid);
      })
      .catch(() => { if (!cancelled) { setPlans([]); setPlansError('Could not load plans. Please refresh and try again.'); } });
    return () => { cancelled = true; };
  }, []);

  useEffect(() => {
    if (alreadyConfirmed || !isStripeConfigured()) return;
    let cancelled = false;
    apiCreateOnboardingSetupIntent()
      .then(res => { if (!cancelled) setClientSecret(res.data.clientSecret); })
      .catch(() => { if (!cancelled) setLoadError('Could not start card setup. Please try again.'); });
    return () => { cancelled = true; };
  }, [alreadyConfirmed]);

  // A plan picked in an earlier session that's no longer offered is dropped.
  const selected = plans?.find(p => p._id === form.planId) ?? null;
  const interval: PlanInterval = form.billingInterval ?? 'monthly';

  // The plan picked on /become-a-seller is applied once the plans have loaded.
  useEffect(() => {
    if (!plans || form.planId) return;
    let wanted: string | null = null;
    try { wanted = sessionStorage.getItem('sellPlanId'); } catch { /* storage blocked */ }
    const p = wanted ? plans.find(x => x._id === wanted) : null;
    if (p) setForm({ ...form, planId: p._id, planName: p.name, planPriceUSD: p.monthlyPriceUSD ?? 0, planYearlyUSD: planYearlyPrice(p) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plans]);

  const choose = (p: PlatformPlan) =>
    setForm({ ...form, planId: p._id, planName: p.name, planPriceUSD: p.monthlyPriceUSD ?? 0, planYearlyUSD: planYearlyPrice(p) });

  const handleConfirmed = useCallback(async (setupIntentId: string) => {
    setConfirming(true);
    setConfirmError('');
    try {
      await apiConfirmOnboardingPaymentMethod(setupIntentId);
      onCardSaved();
      onNext();
    } catch (err) {
      setConfirmError(err instanceof Error ? err.message : 'Could not save your card. Please try again.');
    } finally {
      setConfirming(false);
    }
  }, [onNext, onCardSaved]);

  return (
    <div className={clsx(STEP_WIDTH, 'w-full mx-auto')}>
      <OnboardingStepHeader step={step} maxReached={maxReached} onStepClick={onStepClick} />
      <div className={clsx(NARROW_CONTENT, 'text-center mb-7')}>
        <h1 className="text-[28px] font-bold text-carbon mb-2">Choose your plan</h1>
        <p className="text-[14px] text-slate">Pick a monthly or yearly plan for your store. Buyers pay Edudeen, and each sale is credited to your wallet after a small platform fee set by Edudeen.</p>
      </div>

      <div className={NARROW_CONTENT}>
        {/* Plans */}
        {plans === null ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 size={24} className="text-brand-orange animate-spin" />
          </div>
        ) : plans.length === 0 ? (
          <div className="flex items-start gap-2 text-[12.5px] text-error bg-error-bg rounded-[8px] px-3 py-3 mb-5">
            <AlertTriangle size={14} className="mt-[1px] shrink-0" />
            <span>{plansError || 'Store plans are not available yet. Please contact support@edudeen.com to open your store.'}</span>
          </div>
        ) : (
          <>
          <div role="group" aria-label="Billing interval" className="flex w-fit mx-auto rounded-full border border-bone p-[3px] mb-4">
            {(['monthly', 'yearly'] as const).map(iv => (
              <button key={iv} type="button" aria-pressed={interval === iv} onClick={() => setForm({ ...form, billingInterval: iv })}
                className={clsx('px-4 py-1.5 rounded-full text-[12.5px] font-semibold transition-colors', interval === iv ? 'bg-brand-orange text-white' : 'text-slate hover:text-carbon')}>
                {iv === 'monthly' ? 'Monthly' : 'Yearly'}
              </button>
            ))}
          </div>
          <div role="radiogroup" aria-label="Store plan" className="flex flex-col gap-3 mb-6">
            {plans.map(p => {
              const on = p._id === selected?._id;
              return (
                <button
                  key={p._id}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  onClick={() => choose(p)}
                  className={clsx(
                    'w-full text-start rounded-[14px] border-2 px-4 py-[14px] cursor-pointer transition-colors duration-150 bg-white',
                    on ? 'border-brand-orange bg-brand-pale-orange/40' : 'border-bone hover:border-slate/40',
                  )}
                >
                  <div className="flex items-start gap-3">
                    <div className={clsx(
                      'mt-[2px] size-5 rounded-full border-2 flex items-center justify-center shrink-0',
                      on ? 'border-brand-orange bg-brand-orange' : 'border-bone bg-white',
                    )}>
                      {on && <Check size={10} className="text-white" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-[14px] font-bold text-carbon">{p.name}</p>
                        {p.badge && <span className="text-[12px] font-semibold px-2 py-[2px] rounded-full bg-brand-gold/15 text-[#8a7700]">{p.badge}</span>}
                      </div>
                      {p.description && <p className="text-[12px] text-slate mt-[2px]">{p.description}</p>}
                      {p.featureBullets.length > 0 && (
                        <ul className="mt-2 flex flex-col gap-[3px]">
                          {p.featureBullets.slice(0, 4).map(b => (
                            <li key={b} className="flex items-start gap-[6px] text-[12px] text-charcoal">
                              <Check size={11} className="text-success mt-[2px] shrink-0" /> {b}
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                    <div className="text-end shrink-0">
                      <p className="text-[18px] font-bold text-brand-orange leading-none">{p.isFree ? 'Free' : ('$' + planPriceFor(p, interval).toLocaleString())}</p>
                      <p className="text-[12px] text-slate mt-1">{p.isFree ? `for ${p.trialDays} days` : interval === 'yearly' ? 'per year' : 'per month'}</p>
                      {!p.isFree && interval === 'yearly' && planYearlySavePct(p) > 0 && <p className="text-[12px] font-semibold text-success mt-[2px]">Save {planYearlySavePct(p)}%</p>}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
          </>
        )}

        {/* Card */}
        {selected?.isFree && (
          <div className="flex items-start gap-2 text-[12px] text-charcoal bg-success-bg border border-success/30 rounded-[8px] px-3 py-3 mb-4">
            <Check size={14} className="mt-[1px] shrink-0 text-success" />
            <p>No card needed. Your {selected.trialDays}-day free trial starts when your store opens. After that, choose a paid plan from Plan &amp; Billing to keep selling.</p>
          </div>
        )}
        {plans && plans.length > 0 && !selected?.isFree && (
          <>
            <p className="text-[12px] font-bold text-carbon uppercase tracking-[0.05em] pb-2 mb-3 border-b border-bone">Payment method</p>
            {alreadyConfirmed ? (
              <div className="flex items-start gap-2 text-[12px] text-charcoal bg-success-bg border border-success/30 rounded-[8px] px-3 py-3 mb-4">
                <Check size={14} className="mt-[1px] flex-shrink-0 text-success" />
                <div>
                  <p className="font-semibold text-carbon mb-[2px]">Card on file</p>
                  <p className="text-slate">Your saved card will be charged for the first month when you launch your store.</p>
                </div>
              </div>
            ) : !isStripeConfigured() ? (
              <div className="flex items-start gap-2 text-[12px] text-charcoal bg-cream border border-bone rounded-[8px] px-3 py-3 mb-4">
                <Clock size={14} className="mt-[1px] flex-shrink-0 text-slate" />
                <div>
                  <p className="font-semibold text-carbon mb-[2px]">Card payments aren't available right now</p>
                  <p className="text-slate">Please try again later or contact support@edudeen.com.</p>
                </div>
              </div>
            ) : !selected ? (
              <p className="text-[12.5px] text-slate mb-4">Pick a plan above to add your card.</p>
            ) : loadError ? (
              <div className="flex items-center gap-2 rounded-lg bg-error-bg px-[14px] py-[10px] mb-4 text-[13px] text-error">
                <AlertTriangle size={14} className="shrink-0" />
                <span>{loadError}</span>
              </div>
            ) : !clientSecret ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 size={24} className="text-brand-orange animate-spin" />
              </div>
            ) : (
              <>
                <StripeCardSetup
                  clientSecret={clientSecret}
                  onConfirmed={handleConfirmed}
                  note={`Secured by Stripe — ${formatPrice(planPriceFor(selected, interval), 'USD')} is charged each ${interval === 'yearly' ? 'year' : 'month'} once your store launches.`}
                />
                {confirmError && (
                  <div className="flex items-center gap-2 rounded-lg bg-error-bg px-[14px] py-[10px] mt-3 text-[13px] text-error">
                    <AlertTriangle size={14} className="shrink-0" />
                    <span>{confirmError}</span>
                  </div>
                )}
                {confirming && (
                  <p className="text-[12px] text-slate text-center mt-2">Saving your card…</p>
                )}
              </>
            )}
          </>
        )}

        <div className="flex gap-[10px] mt-4">
          <Button variant="ghost" size="md" onClick={onBack} className="shrink-0">
            <ArrowLeft size={14} className="inline align-middle me-1" /> Back
          </Button>
          {/* No skip — a store can't be opened without a plan and a card. */}
          {(alreadyConfirmed || selected?.isFree) && (
            <Button variant="primary" size="md" onClick={() => selected && onNext()} disabled={!selected} className="flex-1">
              {selected ? <span>Continue <ArrowRight size={14} className="inline align-middle ms-1" /></span> : 'Pick a plan to continue'}
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Step 3 — Seller Type ──────────────────────────────────────────────────────
function Step3SellerType({ form, setForm, onNext, onBack, step, maxReached, onStepClick }: {
  form: StoreForm; setForm: (f: StoreForm) => void; onNext: () => void; onBack: () => void;
  step: number; maxReached: number; onStepClick: (step: number) => void;
}) {
  return (
    <div className={clsx(STEP_WIDTH, 'w-full mx-auto')}>
      <OnboardingStepHeader step={step} maxReached={maxReached} onStepClick={onStepClick} />
      <div className="text-center mb-9">
        <h1 className="text-[28px] font-bold text-carbon mb-2">What kind of seller are you?</h1>
        <p className="text-[14px] text-slate">We'll personalise your dashboard and tools based on your answer.</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[14px] mb-7">
        {SELLER_TYPES.map((t, idx) => {
          const selKey = `${t.id}-${idx}`;
          const isSelected = form.sellerKey === selKey;
          return (
            <div key={selKey} onClick={() => setForm({ ...form, sellerType: t.id, sellerKey: selKey })}
              className={clsx(
                'rounded-[14px] p-5 border-2 cursor-pointer transition-all duration-200 ease-out hover:-translate-y-0.5 active:translate-y-0',
                isSelected ? 'bg-brand-pale-orange/40 border-brand-orange' : 'bg-white border-bone hover:border-slate/40',
              )}
            >
              <div className="flex justify-between items-start mb-3">
                <t.Icon size={32} />
                <div className={clsx(
                  'size-5 rounded-full border-2 flex items-center justify-center shrink-0 transition-colors duration-200',
                  isSelected ? 'border-brand-orange bg-brand-orange' : 'border-bone bg-white',
                )}>
                  {isSelected && <Check size={10} className="text-white" />}
                </div>
              </div>
              <p className="text-[14px] font-bold text-carbon mb-1">{t.title}</p>
              <p className="text-[12px] text-slate leading-[1.5]">{t.desc}</p>
            </div>
          );
        })}
      </div>
      <div className="flex gap-[10px]">
        <Button variant="ghost" size="md" onClick={onBack} className="shrink-0">
          <ArrowLeft size={14} className="inline align-middle me-1" /> Back
        </Button>
        <Button variant="primary" size="lg" className="flex-1 justify-center" onClick={() => form.sellerType && onNext()} disabled={!form.sellerType}>
          {form.sellerType ? <span>Continue <ArrowRight size={14} className="inline align-middle ms-1" /></span> : 'Select one to continue'}
        </Button>
      </div>
    </div>
  );
}

// ── Step 4 — What You Sell ────────────────────────────────────────────────────
function Step4WhatYouSell({ form, setForm, onNext, onBack, step, maxReached, onStepClick }: {
  form: StoreForm; setForm: (f: StoreForm) => void;
  onNext: () => void; onBack: () => void;
  step: number; maxReached: number; onStepClick: (step: number) => void;
}) {
  const toggle = (id: ProductType) =>
    setForm({ ...form, productTypes: form.productTypes.includes(id) ? form.productTypes.filter(x => x !== id) : [...form.productTypes, id] });

  return (
    <div className={clsx(STEP_WIDTH, 'w-full mx-auto')}>
      <OnboardingStepHeader step={step} maxReached={maxReached} onStepClick={onStepClick} />
      <div className="text-center mb-9">
        <h1 className="text-[28px] font-bold text-carbon mb-2">How will your products reach buyers?</h1>
        <p className="text-[14px] text-slate">Select all that apply — we'll activate the right tools for you. Subjects and categories are picked for each product later.</p>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-[14px] mb-7">
        {PRODUCT_TYPES.map((t, idx) => {
          const on = form.productTypes.includes(t.id);
          return (
            <div key={idx} onClick={() => toggle(t.id)}
              className={clsx(
                'rounded-[14px] px-4 py-[18px] border-2 cursor-pointer transition-all duration-200 ease-out relative hover:-translate-y-0.5 active:translate-y-0',
                on ? 'bg-brand-pale-orange/40 border-brand-orange' : 'bg-white border-bone hover:border-slate/40',
              )}
            >
              {on && (
                <div className="absolute top-[10px] end-[10px] size-5 rounded-full bg-brand-orange flex items-center justify-center transition-transform duration-200">
                  <Check size={10} className="text-white" />
                </div>
              )}
              <t.Icon size={30} className="block mb-[10px]" />
              <p className="text-[13px] font-bold text-carbon mb-1">{t.title}</p>
              <p className="text-[12px] text-slate">{t.desc}</p>
            </div>
          );
        })}
      </div>

      {form.productTypes.length > 0 && (
        <div className="bg-brand-pale-orange rounded-xl px-[18px] py-[14px] mb-5 flex gap-3 items-start">
          <Sparkles size={18} className="text-brand-deep-orange shrink-0" />
          <div>
            <p className="text-[13px] font-semibold text-brand-deep-orange mb-[6px]">We'll activate these tools for you:</p>
            <div className="flex gap-[6px] flex-wrap">
              {form.productTypes.includes('physical_products') && <span className="bg-success-bg text-success text-[12px] font-semibold px-[9px] py-[3px] rounded-[20px]">Inventory Manager</span>}
              {form.productTypes.includes('digital_downloads')     && <span className="bg-success-bg text-success text-[12px] font-semibold px-[9px] py-[3px] rounded-[20px]">Digital Delivery</span>}
              {form.productTypes.includes('educational_resources') && <span className="bg-success-bg text-success text-[12px] font-semibold px-[9px] py-[3px] rounded-[20px]">AI Worksheet Builder</span>}
              <span className="bg-success-bg text-success text-[12px] font-semibold px-[9px] py-[3px] rounded-[20px]">AI Studio</span>
              <span className="bg-success-bg text-success text-[12px] font-semibold px-[9px] py-[3px] rounded-[20px]">Marketplace</span>
            </div>
          </div>
        </div>
      )}

      <div className="flex gap-[10px]">
        <Button variant="ghost" size="md" onClick={onBack} className="shrink-0">
          <ArrowLeft size={14} className="inline align-middle me-1" /> Back
        </Button>
        <Button variant="primary" size="lg" className="flex-1 justify-center"
          onClick={() => form.productTypes.length > 0 && onNext()}
          disabled={form.productTypes.length === 0}>
          {form.productTypes.length > 0 ? <span>Continue <ArrowRight size={14} className="inline align-middle ms-1" /></span> : 'Select at least one'}
        </Button>
      </div>
    </div>
  );
}

// ── Step 5 — Review & Submit ──────────────────────────────────────────────────
// Deliberately flat — plain labeled sections, no boxed/card sub-panels — so
// this step reads as a continuation of steps 1-4, not a different kind of
// screen bolted onto the end.
function Step5Review({ form, submitting, submitError, onSubmit, onBack, step, maxReached, onStepClick }: {
  form: StoreForm;
  submitting: boolean; submitError: string;
  onSubmit: () => void; onBack: () => void;
  step: number; maxReached: number; onStepClick: (step: number) => void;
}) {
  const sellerLabel   = SELLER_TYPES.find(t => t.id === form.sellerType)?.title ?? form.sellerType ?? '—';
  const productLabels = form.productTypes.map(p => PRODUCT_TYPES.find(t => t.id === p)?.title ?? p).filter((v, i, a) => a.indexOf(v) === i).join(', ');

  return (
    <div className={clsx(STEP_WIDTH, 'w-full mx-auto')}>
      <OnboardingStepHeader step={step} maxReached={maxReached} onStepClick={onStepClick} />
      <div className={clsx(NARROW_CONTENT, 'text-center mb-7')}>
        <h1 className="text-[28px] font-bold text-carbon mb-2">Review &amp; launch</h1>
        <p className="text-[14px] text-slate">Double-check everything, then launch your store.</p>
      </div>

      <div className={NARROW_CONTENT}>
        <div className="mb-6">
          <p className="text-[12px] font-bold text-carbon uppercase tracking-[0.05em] pb-2 mb-3 border-b border-bone">Store</p>
          <div className="grid grid-cols-2 gap-x-4 gap-y-[10px]">
            <div><p className="text-[12px] text-slate">Store name</p><p className="text-[12.5px] font-semibold text-carbon">{form.storeName || '—'}</p></div>
            <div><p className="text-[12px] text-slate">Categor{form.categoryNames.length === 1 ? 'y' : 'ies'}</p><p className="text-[12.5px] font-semibold text-carbon">{form.categoryNames.join(', ') || '—'}</p></div>
            <div><p className="text-[12px] text-slate">Seller type</p><p className="text-[12.5px] font-semibold text-carbon">{sellerLabel}</p></div>
            <div><p className="text-[12px] text-slate">Sells</p><p className="text-[12.5px] font-semibold text-carbon">{productLabels || '—'}</p></div>
          </div>
        </div>

        <div className="mb-6">
          <p className="text-[12px] font-bold text-carbon uppercase tracking-[0.05em] pb-2 mb-3 border-b border-bone">Plan</p>
          <div className="flex items-center justify-between gap-3">
            <p className="text-[12.5px] font-semibold text-carbon">{form.planName || '—'}</p>
            <p className="text-[12.5px] font-semibold text-brand-orange">{form.planPriceUSD === 0 ? 'Free trial' : `${formatPrice((form.billingInterval === 'yearly' ? (form.planYearlyUSD ?? form.planPriceUSD * 12) : form.planPriceUSD), 'USD')} / ${form.billingInterval === 'yearly' ? 'year' : 'month'}`}</p>
          </div>
        </div>

        <div className="flex items-start gap-2 text-start mb-6 bg-success-bg rounded-xl px-[14px] py-[12px]">
          <ShieldCheck size={16} className="text-success shrink-0 mt-[1px]" />
          <p className="text-[12.5px] text-success leading-[1.6]">
            {form.planPriceUSD === 0 ? 'Your free trial starts when your store opens — no payment now. Sales are credited to your wallet after the platform fee.' : `Launching charges your saved card ${formatPrice((form.billingInterval === 'yearly' ? (form.planYearlyUSD ?? form.planPriceUSD * 12) : form.planPriceUSD), 'USD')} for the first ${form.billingInterval === 'yearly' ? 'year' : 'month'}, then renews. Buyers pay Edudeen; each sale is credited to your wallet after the platform fee and paid out monthly after admin approval.`}
          </p>
        </div>

        {submitError && (
          <div className="flex items-start gap-2 text-start mb-4">
            <AlertTriangle size={14} className="text-error shrink-0 mt-[2px]" />
            <p className="text-[12.5px] text-error leading-[1.6]">{submitError}</p>
          </div>
        )}

        <div className="flex gap-[10px]">
          <Button variant="ghost" size="md" onClick={onBack} className="shrink-0" disabled={submitting}>
            <ArrowLeft size={14} className="inline align-middle me-1" /> Back
          </Button>
          <MagneticButton className="flex-1">
            <Button variant="primary" size="lg" fullWidth onClick={onSubmit} loading={submitting} disabled={!form.planId}>
              {form.planPriceUSD === 0 ? 'Launch My Store' : 'Pay &amp; Launch My Store'}
            </Button>
          </MagneticButton>
        </div>
      </div>
    </div>
  );
}

// ── Terminal state — store created and live ───────────────────────────────────
// Same flat, no-card treatment as Step5Review.
function StoreReadyConfirmation({ store, paymentError, retrying, onRetry }: {
  store: StoreData | null; paymentError: string | null; retrying: boolean; onRetry: () => void;
}) {
  const navigate = useNavigate();
  if (paymentError) {
    return (
      <div className={clsx(STEP_WIDTH, 'w-full mx-auto')}>
        <OnboardingStepHeader step={TOTAL_STEPS} maxReached={TOTAL_STEPS} onStepClick={() => {}} />
        <div className={clsx(NARROW_CONTENT, 'text-center')}>
          <div className="size-14 rounded-full bg-error-bg flex items-center justify-center mx-auto mb-4">
            <AlertTriangle size={24} className="text-error" />
          </div>
          <h1 className="text-[26px] font-bold text-carbon mb-[10px]">Your store is created — payment didn't go through</h1>
          <p className="text-[13.5px] text-slate leading-[1.7] mb-2 max-w-[420px] mx-auto">
            We couldn't charge the first month of your plan: <span className="text-error">{paymentError}</span>
          </p>
          <p className="text-[13px] text-slate leading-[1.7] mb-7 max-w-[420px] mx-auto">Try again, or update your card from Plan &amp; Billing.</p>
          <div className="flex flex-col gap-[10px]">
            <Button variant="primary" size="lg" fullWidth onClick={onRetry} loading={retrying}>Try payment again</Button>
            <Button variant="ghost" size="md" fullWidth onClick={() => navigate(`/store/${store?._id}/plan-billing`, { replace: true })}>
              Go to Plan &amp; Billing
            </Button>
          </div>
        </div>
      </div>
    );
  }
  return (
    <div className={clsx(STEP_WIDTH, 'w-full mx-auto')}>
      <OnboardingStepHeader step={TOTAL_STEPS} maxReached={TOTAL_STEPS} onStepClick={() => {}} />
      <div className={clsx(NARROW_CONTENT, 'text-center')}>
        <motion.div
          className="size-14 rounded-full bg-success-bg flex items-center justify-center mx-auto mb-4"
          initial={{ opacity: 0, scale: 0.5 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        >
          <Check size={26} className="text-success" />
        </motion.div>
        <h1 className="text-[28px] font-bold text-carbon mb-[10px]">{(store as { status?: string } | null)?.status === 'pending' ? 'Your store is created!' : 'Your store is live!'}</h1>
        <p className="text-[14px] text-slate leading-[1.7] mb-7 max-w-[420px] mx-auto">
          {store?.name || 'Your store'} is ready to set up — start adding products and customizing your storefront right away.{(store as { status?: string } | null)?.status === 'pending' ? ' It becomes visible to buyers once Edudeen approves it.' : ''}
        </p>
        {/* Optional identity check: only withdrawals need it, so the seller can skip it and set up the store first. */}
        <div className="text-start rounded-xl border border-bone bg-cream p-4 mb-5 max-w-[420px] mx-auto">
          <div className="flex items-start gap-3">
            <ShieldCheck size={22} className="text-brand-royal shrink-0 mt-[2px]" aria-hidden="true" />
            <div className="min-w-0">
              <p className="text-[14px] font-bold text-carbon m-0">Verify your identity to get paid</p>
              <p className="text-[13px] text-slate leading-[1.6] mt-1 mb-0">
                Your earnings add up from your first sale. To withdraw them, Edudeen needs to check your identity. It takes a few minutes, and you can do it now or later from your dashboard.
              </p>
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-[10px]">
          <MagneticButton className="block">
            <Button variant="primary" size="lg" fullWidth onClick={() => navigate(`/store/${store?._id}/verification`, { replace: true })}>
              Verify now <ArrowRight size={14} className="inline align-middle ms-1 rtl:rotate-180" />
            </Button>
          </MagneticButton>
          <Button variant="ghost" size="md" fullWidth className="min-h-[44px]" onClick={() => navigate(`/store/${store?._id}/dashboard`, { replace: true })}>
            Skip for now - go to my dashboard
          </Button>
        </div>
      </div>
    </div>
  );
}

// ── Main Component ────────────────────────────────────────────────────────────
export function OnboardingPage() {
  usePageTitle('Onboarding');
  const createStore = useCreateStore();
  const [step, setStep]             = useState(1);
  const [maxReached, setMaxReached] = useState(1);
  const [created, setCreated]       = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const [form, setForm] = useState<StoreForm>({
    storeName: '', categoryIds: [], categoryNames: [], description: '', logo: '',
    sellerType: '', sellerKey: '', productTypes: [], baseCurrency: DEFAULT_CURRENCY,
    planId: '', planName: '', planPriceUSD: 0,
    billingInterval: readSavedInterval(),
  });
  // Resumability — a reload/lost connection/different device shouldn't send
  // the seller back to step 1 with everything they've typed gone. Loaded
  // once on mount from the backend (not localStorage, so it survives a
  // browser switch too); `alreadyConfirmed` separately tells Step2Payment to
  // skip re-asking for a card it already has on file.
  const [progressLoading, setProgressLoading] = useState(true);
  const [alreadyConfirmed, setAlreadyConfirmed] = useState(false);
  const [existingDest, setExistingDest] = useState<string | null>(null);
  const [paymentError, setPaymentError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState(false);
  const [storesChecked, setStoresChecked] = useState(false);

  useEffect(() => {
    let cancelled = false;
    apiGetMyStores()
      .then(res => { if (!cancelled && (res.data ?? []).length >= MAX_STORES_PER_SELLER) setExistingDest(resolveSellerDestination(res.data)); })
      .catch(() => {})
      .finally(() => { if (!cancelled) setStoresChecked(true); });
    apiGetOnboardingProgress()
      .then(res => {
        if (cancelled) return;
        const { draft, hasPlatformPaymentMethod } = res.data;
        // A draft saved by an older API build could hold null step/form — treat it as no draft.
        if (draft && draft.form && draft.step) {
          setStep(draft.step);
          setMaxReached(draft.maxReached);
          const restored = draft.form as Partial<StoreForm>;
          setForm(prev => ({
            ...prev,
            ...restored,
            // In-person POS was retired (online-only education marketplace) —
            // drop it from any draft saved before that change.
            // Classes/Tutoring (services_bookings) likewise has no product flow.
            ...(restored.productTypes ? { productTypes: restored.productTypes.filter(p => p !== 'in_person_pos' && p !== 'services_bookings') } : {}),
          }));
        }
        setAlreadyConfirmed(hasPlatformPaymentMethod);
      })
      // A failed resume-check isn't fatal — the wizard just starts fresh.
      .catch(() => {})
      .finally(() => { if (!cancelled) setProgressLoading(false); });
    return () => { cancelled = true; };
  }, []);

  // The plan picked on /become-a-seller is applied up front, so a free plan can
  // skip the payment step entirely (a paid one goes through it).
  useEffect(() => {
    if (progressLoading) return;
    let wanted: string | null = null;
    try { wanted = sessionStorage.getItem('sellPlanId'); } catch { /* storage blocked */ }
    if (!wanted) return;
    let cancelled = false;
    apiBrowsePlatformPlans()
      .then(res => {
        const p = (res.data ?? []).find(x => x._id === wanted);
        if (!cancelled && p) setForm(prev => ({ ...prev, planId: p._id, planName: p.name, planPriceUSD: p.isFree ? 0 : (p.monthlyPriceUSD ?? 0), planYearlyUSD: planYearlyPrice(p) }));
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [progressLoading]);

  // Store setup is a seller-only flow — a logged-out visitor is sent to
  // /login (redirect back here after), and a logged-in buyer is sent to
  // their own home instead of ever seeing seller store setup. Placed after
  // every hook call above (same convention as StoreLayout's role guard) so
  // this early return never changes the hook count between renders.
  const user = TokenStorage.getUser<{ role?: AppRole }>();
  if (!TokenStorage.isLoggedIn()) {
    return <Navigate to="/login?redirect=/onboard" replace />;
  }
  if (user?.role && user.role !== 'seller') {
    return <Navigate to={getRoleRedirect(user.role)} replace />;
  }

  // Saved on every forward step transition (not on every keystroke) — enough
  // to survive a reload without saving on every field change.
  const saveDraft = (nextStep: number, nextMaxReached: number) => {
    apiSaveOnboardingDraft({ step: nextStep, maxReached: nextMaxReached, form: form as unknown as Record<string, unknown> }).catch(() => {});
  };
  const next = () => {
    setStep(s => {
      const n = Math.min(s + 1, TOTAL_STEPS);
      setMaxReached(m => { const newMax = Math.max(m, n); saveDraft(n, newMax); return newMax; });
      return n;
    });
  };
  const freePlanChosen = !!form.planId && form.planPriceUSD === 0;
  STEP_FLAGS.skipPayment = freePlanChosen;
  // Free plan: store details, then straight on (no payment step). Paid: details, then payment.
  const afterStoreInfo = () => {
    if (!freePlanChosen) { next(); return; }
    setStep(3);
    setMaxReached(m => { const newMax = Math.max(m, 3); saveDraft(3, newMax); return newMax; });
  };
  const back   = () => setStep(s => (s === 3 && freePlanChosen ? 1 : Math.max(s - 1, 1)));
  const jumpTo = (target: number) => setStep(target);

  // The ONE place the store gets created — never earlier. By the time this
  // runs, the Payment step has already confirmed a card on file (see
  // confirmOnboardingPaymentMethod), which is what lets StoreService.createStore
  // activate it immediately instead of queuing it for admin review.
  const handleFinalSubmit = async () => {
    setSubmitError('');
    setSubmitting(true);
    try {
      let store = createStore.store;
      if (!store) {
        store = await createStore.execute({
          name:         form.storeName,
          categoryIds:  form.categoryIds,
          description:  form.description,
          sellerType:   form.sellerType as SellerType,
          productTypes: [...new Set(form.productTypes)],
          baseCurrency: form.baseCurrency,
        });
        if (!store) { setSubmitError(createStore.error || 'Failed to create store. Please try again.'); return; }
      }
      setPaymentError(await startPlan(store._id));
      setCreated(true);
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to create store. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  // Starts the monthly plan on the new store: the saved card is charged for
  // the first month (3-D Secure, if the bank asks, is finished here).
  // Returns an error message, or null once paid.
  const startPlan = async (storeId: string): Promise<string | null> => {
    // The free trial needs no payment — the store already starts on it.
    if (form.planPriceUSD === 0) return null;
    try {
      const res = await apiChangePlatformPlan(storeId, form.planId, form.billingInterval ?? 'monthly');
      const data = res.data as unknown as { requiresAction?: boolean; clientSecret?: string | null };
      if (data?.requiresAction && data.clientSecret) return await confirmSubscriptionPayment(data.clientSecret);
      return null;
    } catch (err) {
      return err instanceof Error ? err.message : 'Payment failed.';
    }
  };

  const retryPayment = async () => {
    const id = createStore.store?._id;
    if (!id) return;
    setRetrying(true);
    setPaymentError(await startPlan(id));
    setRetrying(false);
  };

  // Up to MAX_STORES_PER_SELLER stores — someone already at the cap goes to their stores instead.
  if (existingDest && !created) return <Navigate to={existingDest} replace />;

  // Brief — just long enough to know whether to resume a draft — but real,
  // to avoid flashing an empty step 1 before a resumed draft overwrites it.
  if (progressLoading || !storesChecked) {
    return (
      <AuthSplitLayout
        panelGradient="from-carbon via-[#241f1b] to-brand-deep-orange"
        heading="Your store, your way."
        subtext="A few quick steps and your store goes live — no waiting on review."
        highlights={ONBOARDING_HIGHLIGHTS}
        visual={<SellerDashboardMockup />}
        bare
      >
        <div className="flex-1 flex items-center justify-center px-6 py-6">
          <Loader2 size={24} className="text-brand-orange animate-spin" />
        </div>
      </AuthSplitLayout>
    );
  }

  if (created) {
    return (
      <AuthSplitLayout
        panelGradient="from-carbon via-[#241f1b] to-brand-deep-orange"
        heading="You're all set."
        subtext="Your store is live on Edudeen — start building your storefront right away."
        highlights={ONBOARDING_HIGHLIGHTS}
        visual={<SellerDashboardMockup />}
        bare
      >
        <div className="flex-1 flex items-start justify-center px-6 py-6">
          <StoreReadyConfirmation store={createStore.store} paymentError={paymentError} retrying={retrying} onRetry={retryPayment} />
        </div>
      </AuthSplitLayout>
    );
  }

  return (
    <AuthSplitLayout
      panelGradient="from-carbon via-[#241f1b] to-brand-deep-orange"
      heading="Your store, your way."
      subtext="A few quick steps and your store goes live — no waiting on review."
      highlights={ONBOARDING_HIGHLIGHTS}
      visual={<SellerDashboardMockup />}
      bare
    >
      <div className="flex-1 flex items-start justify-center px-6 py-6">
        <StepPane step={step}>
          {step === 1 && <Step1StoreInfo form={form} setForm={setForm} onNext={afterStoreInfo} step={step} maxReached={maxReached} onStepClick={jumpTo} />}
          {step === 2 && <Step2Payment form={form} setForm={setForm} onNext={next} onBack={back} step={step} maxReached={maxReached} onStepClick={jumpTo} alreadyConfirmed={alreadyConfirmed} onCardSaved={() => setAlreadyConfirmed(true)} />}
          {step === 3 && <Step3SellerType form={form} setForm={setForm} onNext={next} onBack={back} step={step} maxReached={maxReached} onStepClick={jumpTo} />}
          {step === 4 && <Step4WhatYouSell form={form} setForm={setForm} onNext={next} onBack={back} step={step} maxReached={maxReached} onStepClick={jumpTo} />}
          {step === 5 && (
            <Step5Review
              form={form}
              submitting={submitting} submitError={submitError}
              onSubmit={handleFinalSubmit} onBack={back}
              step={step} maxReached={maxReached} onStepClick={jumpTo}
            />
          )}
        </StepPane>
      </div>
    </AuthSplitLayout>
  );
}

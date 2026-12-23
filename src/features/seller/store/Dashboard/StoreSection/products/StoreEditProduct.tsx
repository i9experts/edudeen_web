import { useState, useEffect, useMemo, useRef } from 'react';
import { useNavigate, useParams, useLocation } from 'react-router-dom';
import { AlertCircle } from 'lucide-react';
import { useStoreWorkspace, StorePageHeader } from '@/components/layouts/StoreLayout';
import { UrduCopyCard } from '@/components/ai/UrduCopyCard';
import { ProductSearchPreview } from './ProductSearchPreview';
import {
  apiGetMyProductById, apiEditPhysicalProduct, apiEditDigitalProduct, apiUpdateVariant, apiCreateVariant, apiDeleteVariant, apiListVariants,
  type StoreProduct, type ProductVariant,
} from '@/api/services/product';
import { getCachedProducts, updateCachedProduct, type ProductEntry } from './_cache';
import { toAttributeInputs, findMissingRequiredAttribute, type AttributeValuesState } from './attributeFormUtils';
import { apiGetProductAttributes, apiSetProductAttributes } from '@/api/services/attributes';
import { useSellerCategories } from '@/hooks/store/useSellerCategories';
import { useCategoryAttributes } from '@/hooks/marketplace/useCategoryAttributes';
import { type PrivateUploadData, DateTimePickerModal, SkeletonBox } from '@/components/comman/ui';
import {
  EMPTY_LEARNING, learningPayload, learningError, type LearningValue,
  EMPTY_TIERS, tiersPayload, tiersError, type LicenseTierValue,
} from '@/features/seller/components/products/LearningFields';
import { EMPTY_DELIVERY, deliveryPayload, deliveryFromProduct } from '@/features/seller/components/products/DeliveryFormatField';
import { currencySymbol as symbolForCurrency } from '@/utils/currency';
import { isoToPktWall, pktWallToIso } from '@/utils/pkTime';
import { offersPayload, PREMIUM_BLANK_MESSAGE, OFFER_CONFLICT_MESSAGE, type OfferFlags } from './ProductOffersCard';
import { premiumPercentError } from './PremiumPriceField';
import { effectiveSellerPercent, premiumGapMessage, usePremiumTerms } from './PremiumEarningsCalculator';
import { titleFormError, classRangeError } from './productQuality';
import { reviewNoticeText } from './reviewNotice';
import { useToast } from '@/contexts/ToastContext';
import { descriptionError, validatePrices, weightTextError, parseWeightKg, stockError } from './priceRules';
import { type VariantOption } from '@/api/services/product';
import { findCategoryName, withPendingTags, packageSizeError, packageCmPayload, dispatchOverrideError, dispatchOverridePayload, type DigForm, type LicenseType, type PhysForm, type ProductStatus, type ProductVideoValue } from './ProductFormKit';
import {
  ActionBar, ProductPreview, StepRail, WizardNav, WIZARD_STEPS, COURSE_STEP_INDEX, stepsFor, dirtyCapture,
  useLeaveGuard, useWizard, type WizardIssue,
} from './ProductWizard';
import { ProductFormSteps } from './ProductFormSteps';
import { EMPTY_PRACTICE, practiceFromProduct, practiceError, practicePayload } from './PracticeBuilder';
import CourseBuilder, { type CourseBuilderStatus } from './CourseBuilder';
import { EMPTY_VARIANTS, comboKey, stateFromVariants, variantsError, type VariantsState } from './variantUtils';
const blankPhys: PhysForm = {
  name: '', description: '', price: '', compareAtPrice: '',
  stock: '', options: [] as VariantOption[], shippingWeight: '', subCategoryId: '',
  parcelType: 'standard', pkgL: '', pkgW: '', pkgH: '', dispatchDays: '',
  status: 'draft' as ProductStatus, isListedOnEdudeen: false,
  scheduledAt: '', tagInput: '', tags: [] as string[], images: [] as string[], descriptionImages: [] as string[], samplePages: [] as string[], video: null as ProductVideoValue | null,
};
const blankDig: DigForm = {
  name: '', description: '', price: '', compareAtPrice: '', subCategoryId: '',
  status: 'draft' as ProductStatus, isListedOnEdudeen: false,
  scheduledAt: '', tagInput: '', tags: [] as string[], images: [] as string[], descriptionImages: [] as string[], samplePages: [] as string[], video: null as ProductVideoValue | null,
  files: [] as PrivateUploadData[],
  sampleFile: null as PrivateUploadData | null,
  tiers: EMPTY_TIERS as LicenseTierValue[],
  downloadLimit: 'unlimited', linkExpiryDays: '',
  pdfStampingEnabled: false, licenseType: 'personal' as LicenseType,
  buyerDeliveryMessage: '',
  previewEnabled: false,
  practice: EMPTY_PRACTICE,
};

// A listing waiting for review (or sent back) shows as "Active": saving it
// asks to publish again, and the server puts it back in the review queue.
function formStatus(s: string, scheduledAt?: string | null): ProductStatus {
  // Waiting for review with a go-live date still ahead = the seller asked to schedule: keep that choice (and the date) on re-save.
  if (s === 'pending_review' && scheduledAt && new Date(scheduledAt).getTime() > Date.now()) return 'scheduled';
  return s === 'pending_review' || s === 'rejected' ? 'active' : (s as ProductStatus);
}
// The form keeps the go-live time as a Pakistan wall-clock string; without this a re-save of a scheduled product sent no date and failed.
function scheduledWall(p: StoreProduct): string {
  return p.scheduledAt && (p.status === 'scheduled' || p.status === 'pending_review') ? isoToPktWall(p.scheduledAt) : '';
}
function physFromEntry(p: StoreProduct, v: ProductVariant): PhysForm {
  return {
    name: p.name, description: p.description,
    price: String(v.price), compareAtPrice: v.compareAtPrice != null ? String(v.compareAtPrice) : '',
    stock: String(v.stock), options: [...(v.options ?? [])], shippingWeight: v.shippingWeight ?? '',
    subCategoryId: p.subCategoryId ?? '',
    parcelType: p.parcelType ?? 'standard',
    dispatchDays: p.dispatchDaysOverride ? String(p.dispatchDaysOverride) : '',
    pkgL: p.packageCm ? String(p.packageCm.l) : '', pkgW: p.packageCm ? String(p.packageCm.w) : '', pkgH: p.packageCm ? String(p.packageCm.h) : '',
    status: formStatus(p.status, p.scheduledAt), isListedOnEdudeen: p.isListedOnEdudeen,
    scheduledAt: scheduledWall(p), tags: [...(p.tags ?? [])], tagInput: '', images: [...(p.images ?? [])], descriptionImages: [...(((p as { descriptionImages?: string[] }).descriptionImages) ?? [])], samplePages: [...(p.samplePages ?? [])], video: ((p as { video?: ProductVideoValue | null }).video) ?? null,
  };
}
function digFromEntry(p: StoreProduct, v: ProductVariant): DigForm {
  const d = p.digital;
  const toUpload = (f: { url: string; name: string; size: number; mimeType: string }): PrivateUploadData => ({ publicId: f.url, resourceType: 'raw', fileName: f.name, fileSize: f.size, mimeType: f.mimeType });
  return {
    name: p.name, description: p.description,
    price: String(v.price), compareAtPrice: v.compareAtPrice != null ? String(v.compareAtPrice) : '',
    subCategoryId: p.subCategoryId ?? '',
    status: formStatus(p.status, p.scheduledAt), isListedOnEdudeen: p.isListedOnEdudeen,
    scheduledAt: scheduledWall(p), tags: [...(p.tags ?? [])], tagInput: '', images: [...(p.images ?? [])], descriptionImages: [...(((p as { descriptionImages?: string[] }).descriptionImages) ?? [])], samplePages: [...(p.samplePages ?? [])], video: ((p as { video?: ProductVideoValue | null }).video) ?? null,
    files: (d?.files ?? []).map(toUpload),
    sampleFile: d?.sampleFile ? toUpload(d.sampleFile) : null,
    tiers: EMPTY_TIERS,
    downloadLimit: d?.downloadLimit ?? 'unlimited',
    linkExpiryDays: d?.linkExpiryDays != null ? String(d.linkExpiryDays) : '',
    pdfStampingEnabled: d?.pdfStampingEnabled ?? false,
    licenseType: (d?.licenseType as LicenseType) ?? 'personal',
    buyerDeliveryMessage: d?.buyerDeliveryMessage ?? '',
    previewEnabled: d?.preview?.enabled ?? false,
    practice: practiceFromProduct(p),
  };
}

export default function StoreEditProduct() {
  const navigate           = useNavigate();
  const toast              = useToast();
  const { state }          = useLocation() as { state: { entry?: ProductEntry } | null };
  const { productId = '' } = useParams<{ productId: string }>();
  const { storeId, store } = useStoreWorkspace();
  // Every price on this form is in the STORE's own currency (locked at
  // onboarding) — never assume PKR. Uses the shared currencySymbol() util
  // (supports every SupportedCurrency, not just a PKR/USD ternary that
  // mislabeled any other currency as "Rs").
  const currencySymbol = symbolForCurrency(store?.baseCurrency);
  const { categories, loading: catLoading, error: catError, refetch: refetchCats } = useSellerCategories();
  // Main category chosen for THIS product; defaults to the store's own category.
  const [categoryChoice, setCategoryChoice] = useState<string | null>(null);
  const categoryId   = categoryChoice ?? store?.categoryIds?.[0] ?? store?.categoryId ?? '';
  const rootCategory = categories.find(c => c._id === categoryId);
  const subcategories = rootCategory?.children ?? [];
  const [fetching,          setFetching]          = useState(true);
  const [saving,            setSaving]            = useState(false);
  const [touched,           setTouched]           = useState(false);
  const [error,             setError]             = useState('');
  const [pType,             setPType]             = useState<'physical' | 'digital'>('physical');
  const [variantId,         setVariantId]         = useState<string | null>(null);
  const [phys,              setPhys]              = useState<PhysForm>(blankPhys);
  const [dig,               setDig]               = useState<DigForm>(blankDig);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [attributeValues,   setAttributeValues]   = useState<AttributeValuesState>({});
  // Options / variants editor (physical). Shown for products with 2+ variants, or when the seller switches options on.
  const [variants, setVariants] = useState<VariantsState>(EMPTY_VARIANTS);
  const savedVariants = useRef<ProductVariant[]>([]);
  // Listing review state from the server (not editable here).
  const [review, setReview] = useState<{ status: string; note: string | null } | null>(null);
  const [learning, setLearning] = useState<LearningValue>(EMPTY_LEARNING);
  const [delivery, setDelivery] = useState(EMPTY_DELIVERY);
  // The delivery format as saved on the server (null until read). The course builder only exists once the product is saved as a course.
  const [savedFormat, setSavedFormat] = useState<string | null>(null);
  // What the embedded course builder (step 6) reports: unsaved edits and what still blocks publishing.
  const [courseStatus, setCourseStatus] = useState<CourseBuilderStatus>({ dirty: false, lessonCount: 0, issues: [] });
  // null until the product's own list arrives, so a save never wipes a selection that was not loaded yet.
  const [campaignIds, setCampaignIds] = useState<string[] | null>(null);
  // null until the product is read fresh, so saving never clears a Premium price that has not loaded.
  const [premiumPct, setPremiumPct] = useState<string | null>(null);
  const [premiumOptOut, setPremiumOptOut] = useState<boolean | null>(null);
  // Edits to a live listing wait for admin approval; the form shows that state.
  const [editReview, setEditReview] = useState<{ pending: boolean; rejection: string | null }>({ pending: false, rejection: null });
  const [offerFlags, setOfferFlags] = useState<OfferFlags>({ premiumBlank: false, conflict: false });
  const storePremiumPct = store?.premiumDiscount?.enabled ? store.premiumDiscount.percent : 0;
  const { terms: premiumTerms } = usePremiumTerms(pType, store?.baseCurrency, storeId);

  // Old products may have no weight: it is only required once the product has one (or the seller types one), so they stay editable.
  const hadWeight = useRef(false);
  const originalName = useRef('');
  // Facts about the product AS SAVED, so old/live products are not held to rules that only apply when going live or changing a field.
  const originalStatus = useRef<string | null>(null);
  const originalLearning = useRef<{ classFrom: string; classTo: string } | null>(null);
  const hadSample = useRef(false);
  // No "required" issues are computed until the fresh product read has arrived (until then the delivery format is a guess).
  const [loaded, setLoaded] = useState(false);
  // The attribute list as loaded from the server (null = never loaded): an unchanged list is not sent again on save.
  const savedAttrs = useRef<string | null>(null);
  const sp = <K extends keyof PhysForm>(k: K, v: PhysForm[K]) => setPhys(f => ({ ...f, [k]: v }));
  const sd = <K extends keyof DigForm> (k: K, v: DigForm[K])  => setDig(f  => ({ ...f, [k]: v }));

  function init(p: StoreProduct, v: ProductVariant) {
    setPType(p.productType === 'physical' ? 'physical' : 'digital');
    if (p.categoryId) setCategoryChoice(p.categoryId);
    originalName.current = p.name ?? '';
    setReview(p.status === 'pending_review' || p.status === 'rejected' ? { status: p.status, note: p.reviewNote ?? null } : null);
    setVariantId(v._id || null);
    setLearning({ curricula: [...(p.curricula ?? [])], ageMin: p.ageMin != null ? String(p.ageMin) : '', ageMax: p.ageMax != null ? String(p.ageMax) : '', classFrom: p.classFrom ?? '', classTo: p.classTo ?? '', coverStyle: p.coverStyle ?? '', imageFit: p.imageFit === 'contain' ? 'contain' : 'cover', language: p.language ?? '', author: p.author ?? '', publisher: p.publisher ?? '', edition: p.edition ?? '', pages: p.pages != null ? String(p.pages) : '', isbn: p.isbn ?? '', binding: p.binding ?? '', bookType: p.bookType ?? '', originalTitle: p.originalTitle ?? '', originalAuthor: p.originalAuthor ?? '', translator: p.translator ?? '', commentator: p.commentator ?? '', series: p.series ?? '', unit: p.unit ?? '', resourceType: p.resourceType ?? '', seriesOrder: p.seriesOrder != null ? String(p.seriesOrder) : '' });
    if (p.productType === 'physical') { setPhys(physFromEntry(p, v)); hadWeight.current = !!String(v?.shippingWeight ?? '').trim(); }
    else                              setDig(digFromEntry(p, v));
  }

  useEffect(() => {
    const stateEntry = state?.entry;
    // A cached/router entry without its variant would show price 0 (or crash) - then read the product fresh instead.
    const cached = getCachedProducts(storeId).find(e => e.product._id === productId);
    const ready = stateEntry?.variant?._id ? stateEntry : cached?.variant?._id ? cached : null;
    if (ready) { init(ready.product, ready.variant); setFetching(false); }
    else {
      apiGetMyProductById(productId)
        .then(res => {
          // No variant found: leave the price blank (never a made-up 0 that a save would write over the real price).
          const fallback = { _id: '', productId, sku: '', price: '', compareAtPrice: null, options: [], stock: 0, unlimitedStock: false, shippingWeight: null, images: [], isDefault: true, status: 'active', isDelete: false, createdAt: '', updatedAt: '' } as unknown as ProductVariant;
          const variant = res.data.defaultVariant ?? res.data.variants?.[0] ?? fallback;
          init(res.data.product, variant);
        })
        .catch(() => navigate(`/store/${storeId}/products`, { replace: true }))
        .finally(() => setFetching(false));
    }

    // The list cache has no extra license variants, delivery format or full file list — ALWAYS
    // read those fresh (also when the form opened from the list cache), without touching what the seller is typing.
    apiGetMyProductById(productId)
      .then(res => {
        const p = res.data.product;
        originalStatus.current = p.status;
        originalLearning.current = { classFrom: p.classFrom ?? '', classTo: p.classTo ?? '' };
        const variants = res.data.variants ?? [];
        if (p.productType === 'physical') {
          const live = variants.filter(v => !v.isDelete);
          savedVariants.current = live;
          if (live.length >= 2) setVariants(stateFromVariants(live));
        }
        setCampaignIds([...(p.campaignIds ?? [])]);
        setPremiumPct(p.premiumDiscountPercent != null ? String(p.premiumDiscountPercent) : '');
        setPremiumOptOut(!!p.premiumOptOut);
        const pe = p as unknown as { pendingEditInfo?: unknown; lastEditRejection?: { reason?: string } | null };
        setEditReview({ pending: !!pe.pendingEditInfo, rejection: pe.lastEditRejection?.reason ?? null });
        setLearning({ curricula: [...(p.curricula ?? [])], ageMin: p.ageMin != null ? String(p.ageMin) : '', ageMax: p.ageMax != null ? String(p.ageMax) : '', classFrom: p.classFrom ?? '', classTo: p.classTo ?? '', coverStyle: p.coverStyle ?? '', imageFit: p.imageFit === 'contain' ? 'contain' : 'cover', language: p.language ?? '', author: p.author ?? '', publisher: p.publisher ?? '', edition: p.edition ?? '', pages: p.pages != null ? String(p.pages) : '', isbn: p.isbn ?? '', binding: p.binding ?? '', bookType: p.bookType ?? '', originalTitle: p.originalTitle ?? '', originalAuthor: p.originalAuthor ?? '', translator: p.translator ?? '', commentator: p.commentator ?? '', series: p.series ?? '', unit: p.unit ?? '', resourceType: p.resourceType ?? '', seriesOrder: p.seriesOrder != null ? String(p.seriesOrder) : '' });
        // The list cache can lack tags: fill them from the fresh read (never over tags the seller already typed).
        // The list cache can also lack the go-live date: fill it (and the scheduled choice) from the fresh read.
        // The list cache can lack the parcel fields: fill them from the fresh read (never over what the seller already typed).
        if (p.productType === 'physical' && (p.parcelType || p.packageCm)) {
          setPhys(f => ({
            ...f,
            parcelType: f.parcelType === 'standard' && p.parcelType ? p.parcelType : f.parcelType,
            ...(!f.pkgL && !f.pkgW && !f.pkgH && p.packageCm ? { pkgL: String(p.packageCm.l), pkgW: String(p.packageCm.w), pkgH: String(p.packageCm.h) } : {}),
          }));
        }
        const freshWall = scheduledWall(p);
        if (freshWall) {
          const freshStatus = formStatus(p.status, p.scheduledAt);
          setPhys(f => (f.scheduledAt ? f : { ...f, scheduledAt: freshWall, status: freshStatus }));
          setDig(f => (f.scheduledAt ? f : { ...f, scheduledAt: freshWall, status: freshStatus }));
        }
        const freshTags = [...(p.tags ?? [])];
        if (freshTags.length) {
          setPhys(f => (f.tags.length ? f : { ...f, tags: freshTags }));
          setDig(f => (f.tags.length ? f : { ...f, tags: freshTags }));
        }
        if (p.type === 'digital') {
          const d = deliveryFromProduct(p);
          setDelivery(d);
          setSavedFormat(p.deliveryFormat ?? 'download');
          const priceFor = (label: string) => variants.find(v => !v.isDefault && v.options?.some(o => o.name === 'License' && o.value === label));
          const fresh = digFromEntry(p, res.data.defaultVariant ?? variants[0]);
          hadSample.current = !!fresh.sampleFile;
          setDig(f => ({
            ...f,
            files: fresh.files,
            sampleFile: fresh.sampleFile,
            practice: fresh.practice,
            tiers: EMPTY_TIERS.map(t => {
              const v = priceFor(t.license === 'school' ? 'Whole school' : 'One classroom');
              return v ? { ...t, enabled: true, price: String(v.price) } : t;
            }),
          }));
        }
        setLoaded(true);
      })
      .catch(() => { originalStatus.current = originalStatus.current ?? 'unknown'; setLoaded(true); });

    apiGetProductAttributes(productId)
      .then(res => {
        const seeded: AttributeValuesState = {};
        for (const a of res.data) seeded[a.attributeDefinitionId] = a.values;
        setAttributeValues(seeded);
        savedAttrs.current = JSON.stringify(toAttributeInputs(seeded));
      })
      .catch(() => {}); // no existing classification yet — leave the form blank
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const cur = pType === 'physical' ? phys : dig;
  const variantsOn = pType === 'physical' && variants.enabled;
  // A product that already has 2+ variants always shows the editor (options can not be switched off here).
  const multiSaved = savedVariants.current.length >= 2;
  const firstVariant = variantsOn ? variants.rows[0] : undefined;
  const effPrice = firstVariant ? firstVariant.price : cur.price;
  const effCompare = firstVariant ? firstVariant.compareAt : cur.compareAtPrice;

  const changeCategory = (id: string) => {
    if (id === categoryId) return;
    setCategoryChoice(id);
    sp('subCategoryId', '');
    sd('subCategoryId', '');
    setAttributeValues({});
  };

  const effectiveCategoryId = cur.subCategoryId || categoryId || null;
  const { definitions: attrDefs, loading: attrLoading } = useCategoryAttributes(effectiveCategoryId);

  const addTag = () => {
    if (pType === 'physical') { const v = phys.tagInput.replace(',', '').trim(); if (v && !phys.tags.includes(v)) sp('tags', [...phys.tags, v]); sp('tagInput', ''); }
    else                      { const v = dig.tagInput.replace(',', '').trim();  if (v && !dig.tags.includes(v))  sd('tags', [...dig.tags, v]);  sd('tagInput', ''); }
  };


  const isDigitalFamily = pType === 'digital';
  // Switching a product to "course" saves it as a draft first (a course needs lessons before it can go live), like Add does.
  const becomingCourse = pType !== 'physical' && delivery.format === 'course' && savedFormat !== null && savedFormat !== 'course';
  const finalStatusOf = (s?: ProductStatus) => becomingCourse ? 'draft' : s ?? (pType === 'physical' ? phys.status : dig.status);
  // An online course has 7 steps: the course builder is step 6, Review & publish moves to step 7.
  const isCourseFormat = pType !== 'physical' && delivery.format === 'course';
  const steps = stepsFor(isCourseFormat);
  const reviewIdx = steps.length - 1;
  // The builder only exists once the product is saved as a course (otherwise step 6 explains the save-first rule).
  const courseBuilderLive = isCourseFormat && savedFormat === 'course';

  // Every rule the form enforces, grouped by the step it belongs to.
  const issues = useMemo<WizardIssue[]>(() => {
    const out: WizardIssue[] = [];
    if (!loaded) return out;
    const isLearnFormat = delivery.format === 'course';
    const wasLive = originalStatus.current === 'active' || originalStatus.current === 'scheduled';
    const publishing = cur.status === 'active' || cur.status === 'scheduled';
    // Only a title the seller changed must meet the minimum (old short titles stay editable).
    const tErr0 = !cur.name.trim() ? 'Add a product title' : cur.name.trim() !== originalName.current.trim() ? titleFormError(cur.name) : null;
    if (tErr0) out.push({ step: 0, message: tErr0, fieldId: 'ap-name' });
    if (isDigitalFamily && delivery.format === 'download' && cur.status !== 'draft' && !dig.sampleFile && (!wasLive || hadSample.current)) out.push({ step: 1, message: 'Upload a free sample', fieldId: 'fld-sample' });
    if (isDigitalFamily && delivery.format === 'download') {
      const pErr = practiceError(dig.practice);
      if (pErr) out.push({ step: 1, message: pErr, fieldId: 'fld-practice' });
    }
    const descErr = descriptionError(cur.description);
    if (descErr) out.push({ step: 0, message: descErr, fieldId: 'ap-desc' });
    if (variantsOn) {
      const vErr = variantsError(variants, { currency: store?.baseCurrency });
      if (vErr) out.push({ step: 2, message: vErr, fieldId: 'fld-variants' });
    } else {
      const priceCheck = validatePrices({ price: cur.price, compareAt: cur.compareAtPrice, currency: store?.baseCurrency, free: true });
      if (priceCheck.price) out.push({ step: 2, message: priceCheck.price, fieldId: 'ap-price' });
      if (priceCheck.compareAt) out.push({ step: 2, message: priceCheck.compareAt, fieldId: 'ap-compare' });
    }
    if (pType === 'physical') {
      const sErr = variantsOn ? null : stockError(phys.stock, false);
      if (sErr) out.push({ step: 2, message: sErr, fieldId: 'ap-stock' });
      if (hadWeight.current || phys.shippingWeight.trim()) { const wErr = weightTextError(phys.shippingWeight); if (wErr) out.push({ step: 2, message: wErr, fieldId: 'ap-weight' }); }
      const pkErr = packageSizeError(phys.pkgL, phys.pkgW, phys.pkgH);
      if (pkErr) out.push({ step: 2, message: pkErr, fieldId: 'ap-pkg-l' });
      const ddErr = dispatchOverrideError(phys.dispatchDays);
      if (ddErr) out.push({ step: 2, message: ddErr, fieldId: 'ap-dispatch' });
    }
    if (isDigitalFamily) { const tErr = tiersError(dig.tiers); if (tErr) out.push({ step: 2, message: tErr, fieldId: 'fld-tiers' }); }
    const lErr = learningError(learning);
    if (lErr) out.push({ step: 3, message: lErr, fieldId: 'fld-learning' });
    // Class range: when going live, or when the seller changed it on a live product.
    const rangeChanged = !originalLearning.current || originalLearning.current.classFrom !== learning.classFrom || originalLearning.current.classTo !== learning.classTo;
    const cErr = publishing && (!wasLive || rangeChanged) ? classRangeError(pType, learning.classFrom, learning.classTo) : null;
    if (cErr) out.push({ step: 3, message: cErr, fieldId: 'fld-learning', publishOnly: true });
    // Going live needs at least one photo (a product already live is not blocked on re-save).
    if (publishing && !wasLive && cur.images.length === 0) out.push({ step: 1, message: 'Add at least 1 photo to publish (a draft can be saved without one)', fieldId: 'fld-photos', publishOnly: true });
    // Card style: not for courses, and not for a product that is already live without one.
    if (!learning.coverStyle && !isLearnFormat && publishing && !wasLive) out.push({ step: 3, message: 'Choose the product card style (Book or Toy / item)', fieldId: 'fld-cover', publishOnly: true });
    const missingAttr = findMissingRequiredAttribute(attrDefs, attributeValues);
    if (missingAttr) out.push({ step: 3, message: `${missingAttr.label} is required`, fieldId: 'fld-attrs' });
    const pErr = premiumPercentError(premiumPct ?? '');
    if (pErr) out.push({ step: 4, message: pErr, fieldId: 'fld-offers' });
    // Owner rule: the normal sale must stay at least the admin's gap below the Premium discount (the API enforces it too).
    const gapErr = premiumTerms ? premiumGapMessage(Number(effPrice), Number(effCompare), effectiveSellerPercent(premiumPct ?? '', storePremiumPct, !!premiumOptOut || (campaignIds?.length ?? 0) > 0), premiumTerms.minGapPercent) : null;
    if (gapErr) out.push({ step: 4, message: gapErr, fieldId: 'fld-offers' });
    if (offerFlags.premiumBlank) out.push({ step: 4, message: PREMIUM_BLANK_MESSAGE, fieldId: 'fld-offers' });
    if (offerFlags.conflict) out.push({ step: 4, message: OFFER_CONFLICT_MESSAGE, fieldId: 'fld-offers' });
    // Course builder (step 6): lesson edits are saved separately, so unsaved ones would be lost; lesson problems only block going live.
    if (courseBuilderLive) {
      if (courseStatus.dirty) out.push({ step: COURSE_STEP_INDEX, message: 'Save your course content first - it has unsaved changes', fieldId: 'course-lessons', publishOnly: true });
      if (publishing) for (const ci of courseStatus.issues) out.push({ step: COURSE_STEP_INDEX, message: ci.message, fieldId: ci.target ?? 'course-lessons', publishOnly: true });
    }
    return out;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, cur, pType, phys.stock, phys.shippingWeight, phys.pkgL, phys.pkgW, phys.pkgH,store?.baseCurrency, dig.sampleFile, dig.practice, dig.tiers, delivery, learning, attrDefs, attributeValues, premiumPct, premiumOptOut, campaignIds, premiumTerms, storePremiumPct, offerFlags, courseBuilderLive, courseStatus, variants]);

  const wiz = useWizard(issues, 'Edit', [0, 1, 2, 3, 4, 5, 6], steps);

  // Deep link from Search Visibility ("Fix"): ?step=<0-5>&field=<element id> opens that step and focuses the field, once.
  const deepLinked = useRef(false);
  useEffect(() => {
    if (!loaded || deepLinked.current) return;
    deepLinked.current = true;
    const q = new URLSearchParams(window.location.search);
    const stepN = Number(q.get('step'));
    const fieldId = q.get('field') ?? undefined;
    if (Number.isInteger(stepN) && stepN >= 0 && stepN < steps.length && /^[\w-]{1,40}$/.test(fieldId ?? 'x')) wiz.go(stepN, fieldId);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded]);
  // A banner raised by a failed Save/Publish check disappears as soon as that problem is fixed.
  const validationMsg = useRef('');
  useEffect(() => {
    if (validationMsg.current && !issues.some(i => i.message === validationMsg.current)) { validationMsg.current = ''; setError(''); }
  }, [issues]);
  const guard = useLeaveGuard((touched && !saving) || courseStatus.dirty);

  /**
   * Save the variant rows with the existing variant endpoints: update changed rows, create new combinations, delete removed ones
   * (in that order, so a product never has zero variants). One failing row does not stop the others; failures are returned.
   */
  async function saveVariantRows(): Promise<{ variant: ProductVariant | null; errors: string[] }> {
    const saved = savedVariants.current;
    const errors: string[] = [];
    const w = parseWeightKg(phys.shippingWeight);
    const weight = w !== null ? `${w} kg` : undefined;
    // A single plain variant that gets options: the first row takes over that variant (updated in place).
    const plain = saved.length === 1 && (saved[0].options ?? []).length === 0 ? saved[0] : null;
    const rows = variants.rows.map((r, i) => ({ ...r, id: r.id ?? (plain && i === 0 ? plain._id : undefined) }));
    const keep = new Set(rows.map(r => r.id).filter(Boolean) as string[]);
    let first: ProductVariant | null = null;
    for (const r of rows.filter(x => x.id)) {
      const old = saved.find(s => s._id === r.id);
      const unchanged = !!old && !plain
        && Number(old.price) === Number(r.price) && (old.compareAtPrice ?? null) === (r.compareAt.trim() ? Number(r.compareAt) : null)
        && !!old.unlimitedStock === r.unlimited && (r.unlimited || Number(old.stock) === Number(r.stock))
        && (old.images ?? []).join('|') === r.images.join('|') && comboKey(old.options ?? []) === comboKey(r.options);
      if (unchanged) continue;
      try {
        const res = await apiUpdateVariant(productId, r.id!, {
          price: Number(r.price), compareAtPrice: r.compareAt.trim() ? Number(r.compareAt) : null, options: r.options,
          stock: r.unlimited ? 0 : Number(r.stock), unlimitedStock: r.unlimited, images: r.images,
          ...(weight ? { shippingWeight: weight } : {}),
        });
        if (!first) first = res.data;
      } catch (e) { errors.push(`${r.options.map(o => o.value).join(' / ')}: ${e instanceof Error ? e.message : 'could not be saved'}`); }
    }
    for (const r of rows.filter(x => !x.id)) {
      try {
        await apiCreateVariant(productId, {
          price: Number(r.price), compareAtPrice: r.compareAt.trim() ? Number(r.compareAt) : null, options: r.options,
          stock: r.unlimited ? 0 : Number(r.stock), ...(r.unlimited ? { unlimitedStock: true } : {}), images: r.images,
          ...(r.sku.trim() ? { sku: r.sku.trim() } : {}), shippingWeight: weight ?? saved[0]?.shippingWeight ?? undefined,
        });
      } catch (e) { errors.push(`${r.options.map(o => o.value).join(' / ')}: ${e instanceof Error ? e.message : 'could not be added'}`); }
    }
    for (const s of saved.filter(x => !keep.has(x._id))) {
      try { await apiDeleteVariant(productId, s._id); }
      catch (e) { errors.push(`${(s.options ?? []).map(o => o.value).join(' / ') || 'Variant'}: ${e instanceof Error ? e.message : 'could not be removed'}`); }
    }
    return { variant: first, errors };
  }

  const handleSubmit = async (statusOverride?: ProductStatus) => {
    setError('');
    if (issues.length) {
      wiz.setAttempted(true);
      validationMsg.current = issues[0].message;
      setError(issues.length > 1 ? `${issues[0].message} (+${issues.length - 1} more to fix — see the red steps on the left)` : issues[0].message);
      wiz.go(issues[0].step, issues[0].fieldId);
      return;
    }
    setSaving(true);
    try {
      const finalStatus = finalStatusOf(statusOverride);
      if (pType === 'physical') {
        const res = await apiEditPhysicalProduct(productId, {
          productId, name: phys.name, description: phys.description,
          categoryId: categoryId || undefined, subCategoryId: phys.subCategoryId || null, images: phys.images, descriptionImages: phys.descriptionImages, samplePages: phys.samplePages, video: phys.video, tags: withPendingTags(phys.tags, phys.tagInput),
          isListedOnEdudeen: phys.isListedOnEdudeen, status: finalStatus,
          ...offersPayload({ premiumPct, premiumOptOut, campaignIds }),
          scheduledAt: finalStatus === 'scheduled' ? pktWallToIso(phys.scheduledAt) : null,
          parcelType: phys.parcelType, packageCm: packageCmPayload(phys.pkgL, phys.pkgW, phys.pkgH), dispatchDaysOverride: dispatchOverridePayload(phys.dispatchDays),
          ...learningPayload(learning),
        });
        const note = reviewNoticeText(res); if (note) toast.info(note);
        let variant = res.data.variant;
        // The variant update and the attribute list are independent writes: send them together (the product edit above validates first).
        const attrInputs = toAttributeInputs(attributeValues);
        const attrJson = JSON.stringify(attrInputs);
        const [vRes] = await Promise.all([
          variantsOn ? Promise.resolve(null) : variantId ? apiUpdateVariant(productId, variantId, {
            price: Number(phys.price), compareAtPrice: phys.compareAtPrice ? Number(phys.compareAtPrice) : null,
            options: phys.options, stock: Number(phys.stock),
            ...(parseWeightKg(phys.shippingWeight) !== null ? { shippingWeight: `${parseWeightKg(phys.shippingWeight)} kg` } : {}),
          }) : Promise.resolve(null),
          attrJson === savedAttrs.current ? Promise.resolve(null) : apiSetProductAttributes(productId, attrInputs), // replace-all — also clears any removed values
        ]);
        if (vRes) variant = vRes.data;
        if (variantsOn) {
          const vr = await saveVariantRows();
          if (vr.variant) variant = vr.variant;
          if (vr.errors.length) {
            // Re-read what is really saved so the table matches the server, then tell the seller what did not save.
            try { const list = await apiListVariants(productId); savedVariants.current = list.data; setVariants(stateFromVariants(list.data)); } catch { /* keep the form as is */ }
            throw new Error(`The product was saved, but some variants were not: ${vr.errors.join(' | ')}`);
          }
        }
        updateCachedProduct(storeId, productId, { product: res.data.product, variant });
      } else {
        const toFile = (f: PrivateUploadData) => ({ url: f.publicId, name: f.fileName, size: f.fileSize, mimeType: f.mimeType });
        const files = dig.files.map(toFile);
        const res = await apiEditDigitalProduct(productId, {
          productId, variantId,
          name: dig.name, description: dig.description,
          categoryId: categoryId || undefined, subCategoryId: dig.subCategoryId || null,
          images: dig.images, descriptionImages: dig.descriptionImages, samplePages: dig.samplePages, video: dig.video, tags: withPendingTags(dig.tags, dig.tagInput), isListedOnEdudeen: dig.isListedOnEdudeen,
          status: finalStatus,
          ...offersPayload({ premiumPct, premiumOptOut, campaignIds }),
          scheduledAt: finalStatus === 'scheduled' ? pktWallToIso(dig.scheduledAt) : null,
          price: Number(dig.price),
          compareAtPrice: dig.compareAtPrice ? Number(dig.compareAtPrice) : null,
          // Card style does not apply to courses; the server still stores one, so default it.
          ...learningPayload(delivery.format === 'download' ? learning : { ...learning, coverStyle: learning.coverStyle || 'book' }),
          ...deliveryPayload(delivery),
          licenseTiers: dig.licenseType !== 'commercial' ? tiersPayload(dig.tiers.filter(t => t.license !== dig.licenseType)) : [],
          ...(delivery.format === 'download' ? { practice: practicePayload(dig.practice, 'edit') } : {}),
          digital: { files, downloadLimit: dig.downloadLimit, linkExpiryDays: dig.linkExpiryDays ? Number(dig.linkExpiryDays) : null, pdfStampingEnabled: dig.pdfStampingEnabled, licenseType: dig.licenseType, buyerDeliveryMessage: dig.buyerDeliveryMessage, preview: { enabled: delivery.format === 'download' && files.length > 0 && dig.previewEnabled, sourceFileIndex: 0 }, sampleFile: dig.sampleFile ? toFile(dig.sampleFile) : null },
        });
        const note = reviewNoticeText(res); if (note) toast.info(note);
        updateCachedProduct(storeId, productId, { product: res.data.product, variant: res.data.variant });
      }

      if (pType !== 'physical') {
        const attrInputs = toAttributeInputs(attributeValues);
        if (JSON.stringify(attrInputs) !== savedAttrs.current) await apiSetProductAttributes(productId, attrInputs); // replace-all — also clears any removed values
      }

      guard.allow.current = true;
      // A product that just became a course reopens on step 6 (the redirect remounts this page as a saved course); otherwise back to the list.
      navigate(becomingCourse ? `/store/${storeId}/products/${productId}/course` : `/store/${storeId}/products`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong.');
    } finally {
      setSaving(false);
    }
  };

  if (fetching) {
    return (
      <div className="bg-cream min-h-screen">
        <div className="px-7 py-5 bg-white border-b border-bone flex items-center justify-between">
          <div className="flex flex-col gap-2">
            <SkeletonBox width={160} height={18} rounded="6px" />
            <SkeletonBox width={120} height={12} rounded="4px" />
          </div>
          <SkeletonBox width={110} height={36} rounded="9px" />
        </div>
        <div className="px-4 sm:px-7 py-6 grid grid-cols-1 lg:grid-cols-[220px_1fr] gap-5 items-start">
          <div className="hidden lg:flex flex-col gap-3">
            {WIZARD_STEPS.map(s => <SkeletonBox key={s.key} height={40} rounded="8px" />)}
          </div>
          <div className="flex flex-col gap-5">
            <div className="bg-white border border-bone rounded-[10px] p-5 flex flex-col gap-4">
              <SkeletonBox width="30%" height={14} rounded="4px" />
              <SkeletonBox height={38} rounded="8px" />
              <SkeletonBox height={100} rounded="8px" />
            </div>
            <div className="bg-white border border-bone rounded-[10px] p-5">
              <SkeletonBox height={120} rounded="8px" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  const subName = findCategoryName(categories, cur.subCategoryId);
  const summaryRows = [
    { label: 'Type', value: pType === 'physical' ? 'Physical product' : 'Digital download', step: 0 },
    { label: 'Title', value: cur.name || 'Missing', step: 0, ok: !!cur.name },
    { label: 'Description', value: cur.description ? `${cur.description.length} characters` : 'None yet (recommended)', step: 0 },
    { label: 'Photos', value: cur.images.length ? `${cur.images.length} added` : issues.some(i => i.fieldId === 'fld-photos') ? 'Missing (required to publish)' : 'None yet (optional for a draft)', step: 1, ok: cur.images.length > 0 || !issues.some(i => i.fieldId === 'fld-photos') },
    ...(isDigitalFamily ? [{ label: 'Files', value: dig.files.length ? `${dig.files.length} uploaded` : 'None', step: 1 }] : []),
    ...(isDigitalFamily && delivery.format === 'download' && dig.practice.questions.length ? [{ label: 'Online practice', value: `${dig.practice.questions.length} question${dig.practice.questions.length === 1 ? '' : 's'}`, step: 1, ok: !practiceError(dig.practice) }] : []),
    { label: 'Price', value: String(cur.price).trim() === '' ? 'Missing' : `${currencySymbol} ${cur.price}${cur.compareAtPrice ? ` (was ${currencySymbol} ${cur.compareAtPrice})` : ''}`, step: 2, ok: String(cur.price).trim() !== '' },
    ...(pType === 'physical' ? [{ label: 'Stock', value: phys.stock === '' ? 'Not set' : phys.stock, step: 2 }] : []),
    { label: 'Category', value: [rootCategory?.name, subName].filter(Boolean).join(' › ') || 'Not chosen', step: 3 },
    { label: 'Offers', value: (campaignIds?.length ?? 0) > 0 ? 'In a platform sale' : effectiveSellerPercent(premiumPct ?? '', storePremiumPct, !!premiumOptOut) > 0 ? `Premium discount ${effectiveSellerPercent(premiumPct ?? '', storePremiumPct, !!premiumOptOut)}%` : 'None', step: 4 },
    ...(courseBuilderLive ? [{ label: 'Course', value: courseStatus.lessonCount ? `${courseStatus.lessonCount} ${courseStatus.lessonCount === 1 ? 'lesson' : 'lessons'}${courseStatus.dirty ? ' (unsaved changes)' : ''}` : 'No lessons yet', step: COURSE_STEP_INDEX, ok: courseStatus.lessonCount > 0 && !courseStatus.dirty }] : []),
    { label: 'Status', value: cur.status === 'active' ? 'Active' : cur.status === 'scheduled' ? 'Scheduled' : 'Draft', step: reviewIdx },
  ];

  const previewData = {
    name: cur.name, images: cur.images, price: String(cur.price), compareAtPrice: cur.compareAtPrice, currency: store?.baseCurrency,
    productType: pType, deliveryFormat: delivery.format,
    premiumPercent: (campaignIds?.length ?? 0) > 0 ? 0 : effectiveSellerPercent(premiumPct ?? '', storePremiumPct, !!premiumOptOut),
    ageMin: learning.ageMin, ageMax: learning.ageMax, classFrom: learning.classFrom, classTo: learning.classTo, coverStyle: learning.coverStyle || undefined, imageFit: learning.imageFit, storeName: store?.name,
  };

  const reviewBanner = review ? (
    <div role="status" className={`rounded-xl border px-4 py-3 text-[13px] ${review.status === 'rejected' ? 'border-error/30 bg-error-bg text-error' : 'border-info/30 bg-info-bg text-carbon'}`}>
      {review.status === 'rejected' ? (
        <><b>Edudeen asked for changes:</b> {review.note ?? 'See the note from the review team.'} Fix this and press Save changes with status Active to send it for review again.</>
      ) : (
        <><b>In review.</b> The Edudeen team checks new listings before they go live — usually within a day. You can still edit it.</>
      )}
    </div>
  ) : null;

  return (
    <div className="min-h-full flex flex-col tap-safe" {...dirtyCapture(() => setTouched(true))}>
      <StorePageHeader
        title="Edit product"
        subtitle={`Step ${wiz.step + 1} of ${steps.length} — ${steps[wiz.step].title}`}
      />

      <div ref={wiz.topRef} className="px-4 md:px-8 py-5 max-lg:pb-24">
        <div className="mx-auto max-w-[1700px] grid grid-cols-1 gap-4 lg:gap-6 lg:grid-cols-[220px_minmax(0,1fr)] 2xl:grid-cols-[220px_minmax(0,1100px)_300px] items-start">
          <StepRail step={wiz.step} statusOf={wiz.statusOf} onGo={i => wiz.go(i)} steps={steps} />

          <div className="flex flex-col gap-5 min-w-0">
            {editReview.pending && (
              <div role="status" className="rounded-xl border border-info/30 bg-info-bg px-4 py-3 text-[13px] text-carbon">
                <b>Your changes are waiting for Edudeen's review.</b> The live listing keeps its previous content until they are approved. You can keep editing.
              </div>
            )}
            {editReview.rejection && !editReview.pending && (
              <div role="status" className="rounded-xl border border-error/30 bg-error-bg px-4 py-3 text-[13px] text-error">
                <b>Your last changes were not approved:</b> {editReview.rejection} The live listing was not changed.
              </div>
            )}
            {review && wiz.step !== reviewIdx && reviewBanner}
            {error && (
              <p role="alert" className="m-0 flex items-start gap-2 text-[13px] text-error font-medium bg-error-bg border border-error-border rounded-lg px-4 py-3">
                <AlertCircle size={16} className="mt-px shrink-0" /> {error}
              </p>
            )}
            <ProductPreview variant="inline" data={previewData} />

            <ProductFormSteps
              mode="edit" step={wiz.step} go={wiz.go} blockedStep={wiz.blockedStep} stepIssues={wiz.stepIssues} issues={issues}
              storeId={storeId} store={store} currencySymbol={currencySymbol}
              pType={pType} setPType={setPType} supports={{ physical: true, digital: true }}
              phys={phys} dig={dig} sp={sp} sd={sd}
              variants={{ value: variants, onChange: setVariants, lockAttrNames: multiSaved, showToggle: !multiSaved }}
              delivery={delivery} setDelivery={setDelivery} learning={learning} setLearning={setLearning}
              offers={{ storePremiumPct, premiumPct, setPremiumPct, premiumOptOut, setPremiumOptOut, campaignIds, setCampaignIds: v => setCampaignIds(v), onFlags: setOfferFlags }}
              category={{ categories, loading: catLoading, error: catError, refetch: refetchCats, categoryId, rootName: rootCategory?.name ?? '', subcategories, change: changeCategory }}
              attrs={{ defs: attrDefs, loading: attrLoading, value: attributeValues, onChange: setAttributeValues }}
              addTag={addTag}
              setStatus={val => { if (pType === 'physical') sp('status', val); else sd('status', val); if (val === 'scheduled') setShowScheduleModal(true); }}
              openSchedule={() => setShowScheduleModal(true)} summaryRows={summaryRows}
              basicsExtra={<>
                <ProductSearchPreview
                  storeId={storeId} productId={productId} name={cur.name} description={cur.description}
                  image={cur.images[0] ?? null} storeName={store?.name}
                  facts={{
                    isPhysical: pType === 'physical', imageCount: cur.images.filter(Boolean).length,
                    classFrom: learning.classFrom, classTo: learning.classTo, hasSubject: !!cur.subCategoryId,
                    language: learning.language, boardCount: learning.curricula.length,
                  }}
                />
                <UrduCopyCard storeId={storeId} productId={productId} />
              </>}
              deliveryExtra={isCourseFormat ? (
                <p className="mt-3 mb-0 text-[12.5px] text-graphite rounded-lg bg-cream px-3 py-2">
                  {becomingCourse
                    ? 'Save the changes first — it is saved as a draft and the course builder (step 6) opens right after, where you add lessons.'
                    : 'Lessons, quizzes and the certificate are added in step 6, Course builder.'}
                </p>
              ) : undefined}
              courseStep={isCourseFormat ? (
                courseBuilderLive
                  ? <CourseBuilder productId={productId} onStatus={setCourseStatus} alreadyLive={['active', 'scheduled', 'pending_review'].includes(originalStatus.current ?? '')} />
                  : (
                    <div className="rounded-xl border border-bone bg-white p-5 text-[13px] text-graphite">
                      <p className="m-0 font-bold text-carbon text-[15px]">Course builder</p>
                      <p className="m-0 mt-1.5">Press <b>Save changes</b> first. This product is saved as a draft course, and this step then opens the course builder where you add sections and lessons.</p>
                    </div>
                  )
              ) : undefined}
              reviewBanner={reviewBanner}
            />

            <WizardNav step={wiz.step} onBack={wiz.back} onNext={wiz.next} steps={steps} />
          </div>

          <ProductPreview variant="column" data={previewData} />
        </div>
      </div>

      <ActionBar
        saving={saving} primaryLabel="Save changes" onPrimary={() => handleSubmit()} onCancel={() => navigate(`/store/${storeId}/products`)}
        saveNote={saving ? 'Saving…' : touched ? 'Unsaved changes' : 'No changes yet'} missing={issues.length} onShowMissing={() => { wiz.setAttempted(true); wiz.go(reviewIdx); }}
      />

      {showScheduleModal && (
        <DateTimePickerModal
          value={pType === 'physical' ? phys.scheduledAt : dig.scheduledAt}
          onChange={iso => {
            if (pType === 'physical') sp('scheduledAt', iso); else sd('scheduledAt', iso);
            setShowScheduleModal(false);
          }}
          onClose={() => setShowScheduleModal(false)}
        />
      )}
      {guard.dialog}
    </div>
  );
}
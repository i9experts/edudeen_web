import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useStoreWorkspace, StorePageHeader } from '@/components/layouts/StoreLayout';
import { apiCreatePhysicalProduct, apiCreateDigitalProduct, type VariantOption } from '@/api/services/product';
import { apiSetProductAttributes } from '@/api/services/attributes';
import { addCachedProduct } from './_cache';
import { toAttributeInputs, findMissingRequiredAttribute, type AttributeValuesState } from './attributeFormUtils';
import { useSellerCategories } from '@/hooks/store/useSellerCategories';
import { useCategoryAttributes } from '@/hooks/marketplace/useCategoryAttributes';
import { type PrivateUploadData, DateTimePickerModal } from '@/components/comman/ui';
import {
  EMPTY_LEARNING, learningPayload, learningError, tiersPayload, tiersError, EMPTY_TIERS,
} from '@/features/seller/components/products/LearningFields';
import { EMPTY_DELIVERY, deliveryPayload } from '@/features/seller/components/products/DeliveryFormatField';
import { currencySymbol as symbolForCurrency } from '@/utils/currency';
import { pktWallToIso } from '@/utils/pkTime';
import { CLASS_LEVELS } from '@/constants/classLevels';
import { offersPayload, PREMIUM_BLANK_MESSAGE, OFFER_CONFLICT_MESSAGE, type OfferFlags } from './ProductOffersCard';
import { premiumPercentError } from './PremiumPriceField';
import { effectiveSellerPercent, premiumGapMessage, usePremiumTerms } from './PremiumEarningsCalculator';
import { titleFormError, classRangeError } from './productQuality';
import { reviewNoticeText } from './reviewNotice';
import { useToast } from '@/contexts/ToastContext';
import { descriptionError, validatePrices, weightTextError, parseWeightKg, stockError } from './priceRules';
import {
  isDigitalFamilyType, findCategoryName, withPendingTags, packageSizeError, packageCmPayload, dispatchOverrideError, dispatchOverridePayload,
  type DigForm, type PhysForm, type ProductStatus, type ProductType,
} from './ProductFormKit';
import {
  ActionBar, ProductPreview, StepRail, WizardNav, COURSE_STEP_INDEX, stepsFor, dirtyCapture, timeAgo,
  useDraftAutosave, useLeaveGuard, useWizard, type WizardIssue,
} from './ProductWizard';
import { ProductFormSteps } from './ProductFormSteps';
import { EMPTY_PRACTICE, practiceError, practicePayload } from './PracticeBuilder';
import { AlertCircle } from 'lucide-react';
import { EMPTY_VARIANTS, variantsError, variantsPayload, type VariantsState } from './variantUtils';

const initPhys: PhysForm = {
  name: '', description: '', price: '', compareAtPrice: '',
  stock: '', options: [] as VariantOption[], shippingWeight: '', subCategoryId: '',
  parcelType: 'standard', pkgL: '', pkgW: '', pkgH: '', dispatchDays: '',
  // Sensible default: the primary button publishes; "Save as draft" is always one click away.
  status: 'active', isListedOnEdudeen: true,
  scheduledAt: '', tagInput: '', tags: [], images: [], descriptionImages: [], samplePages: [], video: null,
};
const initDig: DigForm = {
  name: '', description: '', price: '', compareAtPrice: '', subCategoryId: '',
  status: 'active', isListedOnEdudeen: true,
  scheduledAt: '', tagInput: '', tags: [], images: [], descriptionImages: [], samplePages: [], video: null,
  files: [] as PrivateUploadData[],
  sampleFile: null,
  tiers: EMPTY_TIERS,
  downloadLimit: 'unlimited', linkExpiryDays: '',
  pdfStampingEnabled: true, licenseType: 'personal',
  buyerDeliveryMessage: '',
  previewEnabled: true,
  practice: EMPTY_PRACTICE,
};

interface DraftSnapshot {
  pType: ProductType; phys: PhysForm; dig: DigForm; learning: typeof EMPTY_LEARNING; delivery: typeof EMPTY_DELIVERY;
  campaignIds: string[]; premiumPct: string; premiumOptOut: boolean; attributeValues: AttributeValuesState; categoryChoice: string | null;
  /** Optional variants block (older drafts have none). */
  variants?: VariantsState;
}

export default function StoreAddProduct() {
  const navigate           = useNavigate();
  const toast              = useToast();
  const { storeId, store } = useStoreWorkspace();
  // Every price on this form is in the STORE's own currency (locked at onboarding) — never assume PKR.
  const currencySymbol = symbolForCurrency(store?.baseCurrency);

  const supportsPhysical    = !store || (store.productTypes ?? []).includes('physical_products');
  // Old stores that were set up for 'educational resources' now sell digital products.
  const supportsDigital     = !store || (store.productTypes ?? []).some(t => t === 'digital_downloads' || t === 'educational_resources');

  const { categories, loading: catLoading, error: catError, refetch: refetchCats } = useSellerCategories();
  // Main category chosen for THIS product; defaults to the store's own category.
  const [categoryChoice, setCategoryChoice] = useState<string | null>(null);
  const categoryId   = categoryChoice ?? store?.categoryIds?.[0] ?? store?.categoryId ?? '';
  const rootCategory = categories.find(c => c._id === categoryId);
  const subcategories = rootCategory?.children ?? [];
  const [pType,             setPType]             = useState<ProductType>('physical');
  const [saving,            setSaving]            = useState(false);
  const [error,             setError]             = useState('');
  const [phys,              setPhys]              = useState<PhysForm>(initPhys);
  const [dig,               setDig]               = useState<DigForm>(initDig);
  const [variants,          setVariants]          = useState<VariantsState>(EMPTY_VARIANTS);
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [attributeValues,   setAttributeValues]   = useState<AttributeValuesState>({});
  const [learning,          setLearning]          = useState(EMPTY_LEARNING);
  const [delivery,          setDelivery]          = useState(EMPTY_DELIVERY);
  const [campaignIds,       setCampaignIds]       = useState<string[]>([]);
  const [premiumPct,        setPremiumPct]        = useState('');
  const [premiumOptOut,    setPremiumOptOut]     = useState(false);
  const [offerFlags, setOfferFlags] = useState<OfferFlags>({ premiumBlank: false, conflict: false });
  const [touched,           setTouched]           = useState(false);
  const [now,               setNow]               = useState(() => Date.now());
  const storePremiumPct = store?.premiumDiscount?.enabled ? store.premiumDiscount.percent : 0;
  const { terms: premiumTerms } = usePremiumTerms(pType, store?.baseCurrency, storeId);

  // Once the store loads, never leave the form on a type this store can't sell.
  useEffect(() => {
    if (!store) return;
    const ok = pType === 'physical' ? supportsPhysical : supportsDigital;
    if (ok) return;
    if (supportsPhysical) setPType('physical');
    else if (supportsDigital) setPType('digital');
  }, [store, pType, supportsPhysical, supportsDigital]);

  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 30000); return () => window.clearInterval(t); }, []);

  const sp = <K extends keyof PhysForm>(k: K, v: PhysForm[K]) => setPhys(f => ({ ...f, [k]: v }));
  const sd = <K extends keyof DigForm> (k: K, v: DigForm[K])  => setDig(f  => ({ ...f, [k]: v }));

  const isDigitalFamily = isDigitalFamilyType(pType);
  const cur = pType === 'physical' ? phys : dig;
  // Physical product sold in options: price / stock live in the variant rows instead of the single fields.
  const variantsOn = pType === 'physical' && variants.enabled;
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

  // Attributes are scoped to whichever category the product actually sits
  // under — the chosen subcategory, else the store's main category.
  const effectiveCategoryId = cur.subCategoryId || categoryId || null;
  const { definitions: attrDefs, loading: attrLoading } = useCategoryAttributes(effectiveCategoryId);

  const addTag = () => {
    if (pType === 'physical') { const v = phys.tagInput.replace(',', '').trim(); if (v && !phys.tags.includes(v)) sp('tags', [...phys.tags, v]); sp('tagInput', ''); }
    else                      { const v = dig.tagInput.replace(',', '').trim();  if (v && !dig.tags.includes(v))  sd('tags', [...dig.tags, v]);  sd('tagInput', ''); }
  };

  const isCourse = isDigitalFamily && delivery.format === 'course';
  // An online course has 7 steps: the course builder is step 6 (opens right after the first save), Review & publish is step 7.
  const steps = stepsFor(isCourse);
  const reviewIdx = steps.length - 1;

  // ── Every rule the form enforces, grouped by the step it belongs to ──────────
  const collectIssues = (status: ProductStatus): WizardIssue[] => {
    const out: WizardIssue[] = [];
    // A course is only ever published later from the course builder, so it must already have everything a live listing needs
    // (photo, class range) — otherwise the builder's Publish would fail on a step the seller thought was Done.
    const finalStatus = isCourse ? 'active' : status;
    const tErr0 = titleFormError(cur.name);
    if (tErr0) out.push({ step: 0, message: tErr0, fieldId: 'ap-name' });
    const descErr = descriptionError(cur.description);
    if (descErr) out.push({ step: 0, message: descErr, fieldId: 'ap-desc' });
    if (isDigitalFamily) {
      if (delivery.format === 'download' && finalStatus !== 'draft' && dig.files.length === 0)
        out.push({ step: 1, message: 'Upload the file buyers will receive (or save as draft)', fieldId: 'fld-files', publishOnly: true });
      if (delivery.format === 'download' && finalStatus !== 'draft' && !dig.sampleFile)
        out.push({ step: 1, message: 'Upload a free sample (or save as draft)', fieldId: 'fld-sample', publishOnly: true });
      if (delivery.format === 'download') {
        const pErr = practiceError(dig.practice);
        if (pErr) out.push({ step: 1, message: pErr, fieldId: 'fld-practice' });
      }
    }
    // free: this form documents "Enter 0 for a free resource", so a typed 0 is the seller's explicit free choice here.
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
      const wErr = weightTextError(phys.shippingWeight);
      if (wErr) out.push({ step: 2, message: wErr, fieldId: 'ap-weight' });
      const pkErr = packageSizeError(phys.pkgL, phys.pkgW, phys.pkgH);
      if (pkErr) out.push({ step: 2, message: pkErr, fieldId: 'ap-pkg-l' });
      const ddErr = dispatchOverrideError(phys.dispatchDays);
      if (ddErr) out.push({ step: 2, message: ddErr, fieldId: 'ap-dispatch' });
    }
    if (isDigitalFamily) { const tErr = tiersError(dig.tiers); if (tErr) out.push({ step: 2, message: tErr, fieldId: 'fld-tiers' }); }
    const learnFormat = isDigitalFamily && delivery.format !== 'download';
    const lErr = learningError(learning);
    if (lErr) out.push({ step: 3, message: lErr, fieldId: 'fld-learning' });
    // Digital listings need a class range to go live (drafts may stay incomplete).
    const cErr = finalStatus === 'active' || finalStatus === 'scheduled' ? classRangeError(pType, learning.classFrom, learning.classTo) : null;
    if (cErr) out.push({ step: 3, message: cErr, fieldId: 'fld-learning', publishOnly: true });
    // Publishing needs at least one photo; a draft may have none (same rule as the API).
    if ((finalStatus === 'active' || finalStatus === 'scheduled') && cur.images.length === 0) out.push({ step: 1, message: 'Add at least 1 photo to publish (a draft can be saved without one)', fieldId: 'fld-photos', publishOnly: true });
    if (!learning.coverStyle && !learnFormat) out.push({ step: 3, message: 'Choose the product card style (Book or Toy / item)', fieldId: 'fld-cover', publishOnly: true });
    const missingAttr = findMissingRequiredAttribute(attrDefs, attributeValues);
    if (missingAttr) out.push({ step: 3, message: `${missingAttr.label} is required`, fieldId: 'fld-attrs' });
    const pErr = premiumPercentError(premiumPct);
    if (pErr) out.push({ step: 4, message: pErr, fieldId: 'fld-offers' });
    // Owner rule: the normal sale must stay at least the admin's gap below the Premium discount (the API enforces it too).
    const gapErr = premiumTerms ? premiumGapMessage(Number(effPrice), Number(effCompare), effectiveSellerPercent(premiumPct, storePremiumPct, premiumOptOut || campaignIds.length > 0), premiumTerms.minGapPercent) : null;
    if (gapErr) out.push({ step: 4, message: gapErr, fieldId: 'fld-offers' });
    if (offerFlags.premiumBlank) out.push({ step: 4, message: PREMIUM_BLANK_MESSAGE, fieldId: 'fld-offers' });
    if (offerFlags.conflict) out.push({ step: 4, message: OFFER_CONFLICT_MESSAGE, fieldId: 'fld-offers' });
    if (finalStatus === 'scheduled' && !cur.scheduledAt) out.push({ step: reviewIdx, message: 'Pick a date and time for your scheduled listing', fieldId: 'fld-schedule', publishOnly: true });
    return out;
  };
  // Issues for the status currently chosen (what Publish would run into).
  const issues = collectIssues(cur.status);
  const wiz = useWizard(issues, 'Add', [0], steps);
  // A banner raised by a failed Save/Publish check disappears as soon as that problem is fixed.
  const validationMsg = useRef('');
  useEffect(() => {
    if (validationMsg.current && !issues.some(i => i.message === validationMsg.current)) { validationMsg.current = ''; setError(''); }
  }, [issues]);

  // ── Autosave to this device (never publishes) ───────────────────────────────
  const snapshot = useMemo<DraftSnapshot>(() => ({ pType, phys, dig, learning, delivery, campaignIds, premiumPct, premiumOptOut, attributeValues, categoryChoice, variants }),
    [pType, phys, dig, learning, delivery, campaignIds, premiumPct, premiumOptOut, attributeValues, categoryChoice, variants]);
  const hasContent = touched && !!(cur.name || cur.price || cur.description || cur.images.length || dig.files.length || learning.curricula.length || learning.classFrom || learning.classTo);
  // useDraftAutosave already pauses writing while `restorable` (the Continue / Start fresh banner) is unanswered, so the old draft is never overwritten.
  const draft = useDraftAutosave<DraftSnapshot>(`edudeen:add-product:${storeId}`, snapshot, hasContent, true);
  const guard = useLeaveGuard(touched && !saving, { saveClose: draft.saveNow, discard: draft.clear });

  const restoreDraft = () => {
    const r = draft.restorable?.data;
    if (!r) return;
    setPType(r.pType); setPhys({ ...initPhys, ...r.phys }); setDig({ ...initDig, ...r.dig }); setVariants({ ...EMPTY_VARIANTS, ...(r.variants ?? {}) });
    setLearning({ ...EMPTY_LEARNING, ...r.learning }); setDelivery({ format: r.delivery?.format === 'course' ? 'course' : 'download' });
    setCampaignIds(r.campaignIds ?? []); setPremiumPct(r.premiumPct ?? ''); setPremiumOptOut(!!r.premiumOptOut);
    setAttributeValues(r.attributeValues ?? {}); setCategoryChoice(r.categoryChoice ?? null);
    setTouched(true); wiz.markAllVisited(); draft.accept();
  };

  const handleSubmit = async (statusOverride?: ProductStatus) => {
    setError('');
    const finalStatus = isCourse ? 'draft' : statusOverride ?? cur.status;
    const found = collectIssues(finalStatus);
    if (found.length) {
      wiz.setAttempted(true);
      validationMsg.current = found[0].message;
      setError(found.length > 1 ? `${found[0].message} (+${found.length - 1} more to fix — see the red steps on the left)` : found[0].message);
      wiz.go(found[0].step, found[0].fieldId);
      if (found[0].fieldId === 'fld-schedule') setShowScheduleModal(true);
      return;
    }
    if (pType === 'physical' && (!phys.name || (!variantsOn && (!phys.price || !phys.stock)))) { setError('Name, price, and stock are required.'); return; }
    if (pType !== 'physical' && (!dig.name  || !dig.price))                  { setError('Name and price are required.'); return; }
    setSaving(true);
    try {
      let productId: string;
      if (pType === 'physical') {
        const res = await apiCreatePhysicalProduct({
          storeId, name: phys.name, description: phys.description,
          categoryId: categoryId || undefined, subCategoryId: phys.subCategoryId || null, images: phys.images, descriptionImages: phys.descriptionImages, samplePages: phys.samplePages, video: phys.video, tags: withPendingTags(phys.tags, phys.tagInput),
          isListedOnEdudeen: phys.isListedOnEdudeen, status: finalStatus, ...offersPayload({ premiumPct, premiumOptOut, campaignIds }),
          scheduledAt: finalStatus === 'scheduled' ? pktWallToIso(phys.scheduledAt) : null,
          parcelType: phys.parcelType, packageCm: packageCmPayload(phys.pkgL, phys.pkgW, phys.pkgH), dispatchDaysOverride: dispatchOverridePayload(phys.dispatchDays),
          ...learningPayload(learning),
          variants: variantsOn
            ? variantsPayload(variants, `${parseWeightKg(phys.shippingWeight)} kg`)
            : [{
              price: Number(phys.price),
              compareAtPrice: phys.compareAtPrice ? Number(phys.compareAtPrice) : null,
              options: phys.options,
              stock: Number(phys.stock),
              shippingWeight: `${parseWeightKg(phys.shippingWeight)} kg`,
            }],
        });
        const note = reviewNoticeText(res); if (note) toast.info(note);
        const created = res.data.defaultVariant ?? res.data.variants?.find(v => v.isDefault) ?? res.data.variants?.[0];
        if (created) addCachedProduct(storeId, { product: res.data.product, variant: created });
        productId = res.data.product._id;
      } else {
        const toFile = (f: PrivateUploadData) => ({ url: f.publicId, name: f.fileName, size: f.fileSize, mimeType: f.mimeType });
        const files = dig.files.map(toFile);
        const res = await apiCreateDigitalProduct({
          storeId, name: dig.name, description: dig.description,
          productType: 'digital',
          categoryId: categoryId || undefined, subCategoryId: dig.subCategoryId || null, images: dig.images, descriptionImages: dig.descriptionImages, samplePages: dig.samplePages, video: dig.video, tags: withPendingTags(dig.tags, dig.tagInput),
          isListedOnEdudeen: dig.isListedOnEdudeen, status: finalStatus, ...offersPayload({ premiumPct, premiumOptOut, campaignIds }),
          scheduledAt: finalStatus === 'scheduled' ? pktWallToIso(dig.scheduledAt) : null,
          price: Number(dig.price), compareAtPrice: dig.compareAtPrice ? Number(dig.compareAtPrice) : null,
          // Card style does not apply to courses; the server still stores one, so default it.
          ...learningPayload(delivery.format === 'download' ? learning : { ...learning, coverStyle: learning.coverStyle || 'book' }),
          ...deliveryPayload(delivery),
          licenseTiers: tiersPayload(dig.tiers.filter(t => t.license !== dig.licenseType)),
          ...(delivery.format === 'download' ? (() => { const pr = practicePayload(dig.practice, 'add'); return pr === undefined ? {} : { practice: pr }; })() : {}),
          digital: { files, downloadLimit: dig.downloadLimit, linkExpiryDays: dig.linkExpiryDays ? Number(dig.linkExpiryDays) : null, pdfStampingEnabled: dig.pdfStampingEnabled, licenseType: dig.licenseType, buyerDeliveryMessage: dig.buyerDeliveryMessage, preview: delivery.format === 'download' && files.length > 0 && dig.previewEnabled ? { enabled: true, sourceFileIndex: 0 } : { enabled: false, sourceFileIndex: 0 }, sampleFile: dig.sampleFile ? toFile(dig.sampleFile) : null },
        });
        const note = reviewNoticeText(res); if (note) toast.info(note);
        if (res.data.defaultVariant) addCachedProduct(storeId, { product: res.data.product, variant: res.data.defaultVariant });
        productId = res.data.product._id;
      }

      const attrInputs = toAttributeInputs(attributeValues);
      if (attrInputs.length) await apiSetProductAttributes(productId, attrInputs);

      draft.clear();
      guard.allow.current = true;
      // A course opens on step 6 of the same wizard (Edit mode), where the lessons are built.
      navigate(isCourse ? `/store/${storeId}/products/${productId}/course` : `/store/${storeId}/products`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Something went wrong.';
      setError(msg);
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  // ── Publishing helpers ────────────────────────────────────────────────────
  const setStatus = (val: ProductStatus) => {
    if (pType === 'physical') sp('status', val); else sd('status', val);
    if (val === 'scheduled') setShowScheduleModal(true);
  };
  const primaryLabel = isCourse ? 'Save & build the course' : cur.status === 'scheduled' ? 'Schedule listing' : cur.status === 'draft' ? 'Save as draft' : 'Publish now';

  const requiredMissing = issues.length;
  const showMissing = () => { wiz.setAttempted(true); wiz.go(reviewIdx); };

  const subName = findCategoryName(categories, cur.subCategoryId);
  const summaryRows = [
    { label: 'Type', value: pType === 'physical' ? 'Physical product' : 'Digital download', step: 0 },
    { label: 'Title', value: cur.name || 'Missing', step: 0, ok: !!cur.name },
    { label: 'Description', value: cur.description ? `${cur.description.length} characters` : 'Missing', step: 0, ok: !!cur.description.trim() },
    // Same `issues` list as the missing counter and the stepper, so the three can never disagree.
    { label: 'Photos', value: cur.images.length ? `${cur.images.length} added` : issues.some(i => i.fieldId === 'fld-photos') ? 'Missing (required to publish)' : 'None yet (optional for a draft)', step: 1, ok: cur.images.length > 0 || !issues.some(i => i.fieldId === 'fld-photos') },
    ...(isDigitalFamily ? [{ label: 'Files', value: dig.files.length ? `${dig.files.length} uploaded` : delivery.format === 'download' ? 'None yet' : 'None', step: 1, ok: !(delivery.format === 'download' && cur.status !== 'draft' && dig.files.length === 0) }] : []),
    ...(isDigitalFamily && delivery.format === 'download' && dig.practice.questions.length ? [{ label: 'Online practice', value: `${dig.practice.questions.length} question${dig.practice.questions.length === 1 ? '' : 's'}`, step: 1, ok: !practiceError(dig.practice) }] : []),
    ...(variantsOn
      ? [{ label: 'Variants', value: `${variants.rows.length} variant${variants.rows.length === 1 ? '' : 's'}`, step: 2, ok: !variantsError(variants, { currency: store?.baseCurrency }) }]
      : [
        { label: 'Price', value: cur.price === '' ? 'Missing' : `${currencySymbol} ${cur.price}${cur.compareAtPrice ? ` (was ${currencySymbol} ${cur.compareAtPrice})` : ''}`, step: 2, ok: cur.price !== '' },
        ...(pType === 'physical' ? [{ label: 'Stock', value: phys.stock === '' ? 'Missing' : phys.stock, step: 2, ok: phys.stock !== '' }] : []),
      ]),
    { label: 'Category', value: [rootCategory?.name, subName].filter(Boolean).join(' › ') || 'Not chosen', step: 3 },
    ...(isDigitalFamily && (learning.classFrom || learning.classTo) ? [{ label: 'Classes', value: [learning.classFrom, learning.classTo].filter((c, i, a) => c && a.indexOf(c) === i).map(c => CLASS_LEVELS.find(l => l.value === c)?.label ?? c).join(' – '), step: 3 }] : []),
    ...(isDigitalFamily && delivery.format === 'course' ? [{ label: 'Course', value: 'Lessons are added in step 6 (Course builder) right after you save', step: COURSE_STEP_INDEX }] : []),
    { label: 'Offers', value: campaignIds.length ? 'In a platform sale' : effectiveSellerPercent(premiumPct, storePremiumPct, premiumOptOut) > 0 ? `Premium discount ${effectiveSellerPercent(premiumPct, storePremiumPct, premiumOptOut)}%` : 'None', step: 4 },
    { label: 'Status', value: cur.status === 'active' ? 'Publish now' : cur.status === 'scheduled' ? 'Scheduled' : 'Draft', step: reviewIdx },
  ];

  const saveNote = saving ? 'Saving…' : draft.savedAt ? `Draft autosaved on this device ${timeAgo(draft.savedAt, now)}` : touched ? 'Unsaved changes' : 'Nothing saved yet';

  return (
    <div className="min-h-full flex flex-col tap-safe" {...dirtyCapture(() => setTouched(true))}>
      <StorePageHeader
        title="Add a new product"
        subtitle={`Step ${wiz.step + 1} of ${steps.length} — ${steps[wiz.step].title}. Items marked Required must be filled.`}
      />

      <div className="px-4 md:px-8 pt-3">
        <p className="mx-auto max-w-[1700px] m-0 text-[13px] text-slate">Adding many products? <Link to={`/store/${storeId}/products/bulk`} className="font-bold text-brand-royal no-underline hover:underline">Use bulk upload</Link></p>
      </div>

      {draft.restorable && (
        <div className="px-4 md:px-8 pt-5">
          <div role="status" className="mx-auto max-w-[1700px] flex flex-wrap items-center gap-3 rounded-xl border border-info/30 bg-info-bg px-4 py-3 text-[13px] text-carbon">
            <span className="flex-1 min-w-[200px]"><b>Continue your unsaved product?</b> You have a draft from {timeAgo(draft.restorable.savedAt, now)}{draft.restorable.data?.phys?.name || draft.restorable.data?.dig?.name ? `: "${(draft.restorable.data.pType === 'physical' ? draft.restorable.data.phys?.name : draft.restorable.data.dig?.name) || 'Untitled'}"` : ''}.</span>
            <button type="button" onClick={restoreDraft} className="px-3 py-1.5 rounded-lg text-[13px] font-bold bg-brand-royal text-white border-none cursor-pointer">Continue</button>
            <button type="button" onClick={draft.dismiss} className="px-3 py-1.5 rounded-lg text-[13px] font-bold bg-white text-graphite border border-bone cursor-pointer">Start fresh</button>
          </div>
        </div>
      )}

      <div ref={wiz.topRef} className="px-4 md:px-8 py-5 max-lg:pb-24">
        <div className="mx-auto max-w-[1700px] grid grid-cols-1 gap-4 lg:gap-6 lg:grid-cols-[220px_minmax(0,1fr)] 2xl:grid-cols-[220px_minmax(0,1100px)_300px] items-start">
          <StepRail step={wiz.step} statusOf={i => (isCourse && i === COURSE_STEP_INDEX ? 'empty' : wiz.statusOf(i))} onGo={i => wiz.go(i)} steps={steps} />

          <div className="flex flex-col gap-5 min-w-0">
            {error && (
              <p role="alert" className="m-0 flex items-start gap-2 text-[13px] text-error font-medium bg-error-bg border border-error-border rounded-lg px-4 py-3">
                <AlertCircle size={16} className="mt-px shrink-0" /> {error}
              </p>
            )}
            <ProductPreview variant="inline" data={previewData()} />

            <ProductFormSteps
              mode="add" step={wiz.step} go={wiz.go} blockedStep={wiz.blockedStep} stepIssues={wiz.stepIssues} issues={issues}
              storeId={storeId} store={store} currencySymbol={currencySymbol}
              pType={pType} setPType={setPType} supports={{ physical: supportsPhysical, digital: supportsDigital }}
              phys={phys} dig={dig} sp={sp} sd={sd}
              variants={{ value: variants, onChange: setVariants }}
              delivery={delivery} setDelivery={setDelivery} learning={learning} setLearning={setLearning}
              offers={{ storePremiumPct, premiumPct, setPremiumPct, premiumOptOut, setPremiumOptOut, campaignIds, setCampaignIds: v => setCampaignIds(v), onFlags: setOfferFlags }}
              category={{ categories, loading: catLoading, error: catError, refetch: refetchCats, categoryId, rootName: rootCategory?.name ?? '', subcategories, change: changeCategory }}
              attrs={{ defs: attrDefs, loading: attrLoading, value: attributeValues, onChange: setAttributeValues }}
              addTag={addTag} setStatus={setStatus} openSchedule={() => setShowScheduleModal(true)} summaryRows={summaryRows}
              courseStep={isCourse ? (
                <div className="rounded-xl border border-bone bg-white p-5 text-[13px] text-graphite">
                  <p className="m-0 font-bold text-carbon text-[15px]">Course builder</p>
                  <p className="m-0 mt-1.5">A course is saved as a draft first. Press <b>Save &amp; build the course</b> below: this same step then opens as the course builder, where you add sections, lessons, quizzes and the certificate, and publish from the last step.</p>
                  <button type="button" onClick={() => handleSubmit()} disabled={saving}
                    className="mt-3 inline-flex items-center rounded-lg bg-brand-royal text-white px-4 py-2 text-[13px] font-bold border-none cursor-pointer disabled:opacity-60">
                    Save &amp; build the course
                  </button>
                </div>
              ) : undefined}
            />

            <WizardNav step={wiz.step} onBack={wiz.back} onNext={wiz.next} steps={steps} />
          </div>

          <ProductPreview variant="column" data={previewData()} />
        </div>
      </div>

      <ActionBar
        saving={saving} primaryLabel={primaryLabel} onPrimary={() => handleSubmit()}
        onDraft={cur.status !== 'draft' && !isCourse ? () => handleSubmit('draft') : undefined}
        saveNote={saveNote} missing={requiredMissing} onShowMissing={showMissing}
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

  function previewData() {
    return {
      name: cur.name, images: cur.images, price: effPrice, compareAtPrice: effCompare, currency: store?.baseCurrency,
      productType: pType, deliveryFormat: delivery.format,
      premiumPercent: campaignIds.length ? 0 : effectiveSellerPercent(premiumPct, storePremiumPct, premiumOptOut),
      ageMin: learning.ageMin, ageMax: learning.ageMax, classFrom: learning.classFrom, classTo: learning.classTo, coverStyle: learning.coverStyle || undefined, imageFit: learning.imageFit, storeName: store?.name,
    };
  }
}

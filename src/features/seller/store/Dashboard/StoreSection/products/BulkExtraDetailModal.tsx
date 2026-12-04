import { useState } from 'react';
import { Modal, DateTimePickerModal } from '@/components/comman/ui';
import { CalendarClock } from 'lucide-react';
import { CURRICULA, PRODUCT_LANGUAGES, BINDINGS, type Binding, type ProductLanguage } from '@/constants/learning';
import {
  CoverStyleField, ImageFitField, LicenseTiersField, DeliverableFilesField, BOOK_DETAIL_LIMITS, BOOK_VERSION_LIMITS, BOOK_TYPES, bookVersionError, type BookType, isbnError, pagesError, tiersError,
} from '@/features/seller/components/products/LearningFields';
import { useCategoryAttributes } from '@/hooks/marketplace/useCategoryAttributes';
import { pktWallLabel } from '@/utils/pkTime';
import { ProductPhotosUploader } from './ProductPhotosUploader';
import { ProductVideoField } from './ProductVideoField';
import { ProductOffersCard, type OfferFlags, PREMIUM_BLANK_MESSAGE, OFFER_CONFLICT_MESSAGE } from './ProductOffersCard';
import { DynamicAttributeFields } from './DynamicAttributeFields';
import { findMissingRequiredAttribute } from './attributeFormUtils';
import { premiumPercentError } from './PremiumPriceField';
import { Toggle, VariantOptionsField, inp, packageSizeError, dispatchOverrideError, type ParcelType } from './ProductFormKit';
import { groupsFor, type BulkRow, type BulkType, type DetailGroup } from './bulkUtils';
import { VariantsEditor } from './VariantsEditor';
import { EMPTY_VARIANTS, variantsError } from './variantUtils';

const lab = 'block text-[12px] font-semibold text-graphite mb-1';
const hintCls = 'm-0 mt-1.5 text-[12px] text-slate';

/** Which row fields each group edits (only these are written back when the seller presses Save). */
const KEYS: Partial<Record<DetailGroup, (keyof BulkRow)[]>> = {
  variants: ['variants'], descImages: ['descriptionImages'], samplePages: ['samplePages'], video: ['video'],
  board: ['curricula', 'language'], book: ['author', 'publisher', 'edition', 'pages', 'isbn', 'binding', 'bookType', 'originalTitle', 'originalAuthor', 'translator', 'commentator'],
  cardStyle: ['coverStyle', 'imageFit'], attrs: ['attrs'],
  offers: ['premiumPct', 'premiumOptOut', 'campaignIds'], publishing: ['listed', 'scheduledAt'],
  parcel: ['parcelType', 'pkgL', 'pkgW', 'pkgH', 'dispatchDays', 'options'],
  license: ['licenseType', 'tiers', 'pdfStamping', 'previewEnabled'], extraFiles: ['extraFiles'],
};

export function BulkExtraDetailModal({ row, group, type, storeId, currencySymbol, currencyCode, premiumPct, categoryNames, attrCategoryId, onClose, onPatch }: {
  row: BulkRow; group: DetailGroup; type: BulkType; storeId: string; currencySymbol: string; currencyCode?: string | null;
  /** The store-wide Premium percent (0 = none). */
  premiumPct: number;
  categoryNames: (string | null | undefined)[];
  /** Category whose extra details (attributes) apply to this row. */
  attrCategoryId: string | null;
  onClose: () => void; onPatch: (p: Partial<BulkRow>) => void;
}) {
  const [d, setD] = useState<BulkRow>(() => (group === 'variants' && !row.variants.enabled ? { ...row, variants: { ...EMPTY_VARIANTS, enabled: true, attrs: [{ name: '', values: [] }] } } : row));
  const [flags, setFlags] = useState<OfferFlags>({ premiumBlank: false, conflict: false });
  const [pickDate, setPickDate] = useState(false);
  const set = <K extends keyof BulkRow>(k: K, v: BulkRow[K]) => setD(x => ({ ...x, [k]: v }));
  const { definitions, loading: attrLoading } = useCategoryAttributes(group === 'attrs' ? attrCategoryId : null);
  const label = groupsFor(type).find(g => g.key === group)?.label ?? 'Details';

  const err = (() => {
    if (group === 'book') {
      for (const k of ['author', 'publisher', 'edition'] as const) if (d[k].trim().length > BOOK_DETAIL_LIMITS[k]) return `${k[0].toUpperCase()}${k.slice(1)} can be at most ${BOOK_DETAIL_LIMITS[k]} characters.`;
      for (const k of ['originalTitle', 'originalAuthor', 'translator', 'commentator'] as const) if (d[k].trim().length > BOOK_VERSION_LIMITS[k]) return `That name can be at most ${BOOK_VERSION_LIMITS[k]} characters.`;
      return bookVersionError(d) ?? pagesError(d.pages) ?? isbnError(d.isbn) ?? '';
    }
    if (group === 'variants') return variantsError(d.variants, { currency: currencyCode }) ?? '';
    if (group === 'parcel') return packageSizeError(d.pkgL, d.pkgW, d.pkgH) ?? dispatchOverrideError(d.dispatchDays) ?? '';
    if (group === 'license') return tiersError(d.tiers) ?? '';
    if (group === 'offers') {
      if (flags.premiumBlank) return PREMIUM_BLANK_MESSAGE;
      if (flags.conflict) return OFFER_CONFLICT_MESSAGE;
      return premiumPercentError(d.premiumPct) ?? '';
    }
    if (group === 'attrs') { const m = findMissingRequiredAttribute(definitions, d.attrs); return m ? `${m.label} is required` : ''; }
    return '';
  })();

  const save = () => {
    if (err) return;
    const patch: Partial<BulkRow> = {};
    for (const k of KEYS[group] ?? []) (patch as Record<string, unknown>)[k] = d[k];
    // Campaign sales and the Premium offer exclude each other (same rule as the single form).
    if (group === 'offers' && d.campaignIds.length > 0) { patch.premiumPct = ''; patch.premiumOptOut = true; }
    onPatch(patch);
    onClose();
  };

  const body = (() => {
    switch (group) {
      case 'variants':
        return (
          <>
            <p className={`${hintCls} !mt-0`}>Name the options (Size, Colour, Format or your own). Every combination becomes a variant with its own photo, price and stock. Buyers pick one on the product page. The shipping weight set on the row is used for all variants.</p>
            <VariantsEditor value={d.variants} onChange={v => set('variants', v)} currencySymbol={currencySymbol} currency={currencyCode} showToggle={false} idPrefix='bxv' />
            <button type="button" onClick={() => { setD(x => ({ ...x, variants: EMPTY_VARIANTS })); }} className="self-start text-[12px] text-slate underline bg-transparent border-none cursor-pointer">Remove all variants (one plain product)</button>
          </>
        );
      case 'descImages':
        return <><p className={`${hintCls} !mt-0`}>Optional, up to 6. Buyers see these under your description.</p><ProductPhotosUploader value={d.descriptionImages} onChange={u => set('descriptionImages', u)} max={6} /></>;
      case 'samplePages':
        return <><p className={`${hintCls} !mt-0`}>Optional, up to 6, in reading order. Buyers get a “Look inside” button.</p><ProductPhotosUploader value={d.samplePages} onChange={u => set('samplePages', u)} max={6} /></>;
      case 'video':
        return <><p className={`${hintCls} !mt-0`}>Optional. One short video (mp4, mov or webm, up to 60 MB).</p><ProductVideoField value={d.video} onChange={v => set('video', v)} /></>;
      case 'cardStyle':
        return (
          <>
            <CoverStyleField value={d.coverStyle} onChange={v => set('coverStyle', v)} categoryNames={categoryNames} />
            <ImageFitField value={d.imageFit} onChange={v => set('imageFit', v)} previewUrl={d.images[0]} />
            <p className={`${hintCls} !mt-0`}>Left empty, the card style is chosen from the category.</p>
          </>
        );
      case 'board':
        return (
          <>
            <div>
              <span className={lab}>Exam board / syllabus</span>
              <div className="flex flex-wrap gap-2" role="group" aria-label="Exam boards">
                {CURRICULA.map(c => {
                  const on = d.curricula.includes(c.value);
                  return (
                    <button key={c.value} type="button" aria-pressed={on}
                      onClick={() => set('curricula', on ? d.curricula.filter(x => x !== c.value) : [...d.curricula, c.value])}
                      className={`px-3 py-[7px] rounded-full text-[12.5px] border cursor-pointer ${on ? 'border-brand-orange bg-brand-pale-orange text-brand-orange font-bold' : 'border-bone bg-white text-graphite hover:bg-cream'}`}>{on ? '✓ ' : ''}{c.label}</button>
                  );
                })}
              </div>
            </div>
            <div>
              <label htmlFor="bx-lang" className={lab}>Language</label>
              <select id="bx-lang" className={inp} value={d.language} onChange={e => set('language', e.target.value as '' | ProductLanguage)}>
                <option value="">Not stated</option>
                {PRODUCT_LANGUAGES.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
              </select>
            </div>
          </>
        );
      case 'book': {
        const isbnMsg = isbnError(d.isbn); const pagesMsg = pagesError(d.pages);
        return (
          <div className="grid gap-3 sm:grid-cols-2">
            {([['author', 'Author', 'e.g. Ahmed Khan'], ['publisher', 'Publisher', 'e.g. Oxford University Press'], ['edition', 'Edition', 'e.g. 3rd edition, 2024']] as const).map(([k, l, ph]) => (
              <div key={k}>
                <label htmlFor={`bx-${k}`} className={lab}>{l}</label>
                <input id={`bx-${k}`} className={inp} maxLength={BOOK_DETAIL_LIMITS[k]} placeholder={ph} value={d[k]} onChange={e => set(k, e.target.value)} />
              </div>
            ))}
            <div>
              <label htmlFor="bx-pages" className={lab}>Pages</label>
              <input id="bx-pages" type="number" min={1} inputMode="numeric" className={`${inp} ${pagesMsg ? 'border-error' : ''}`} value={d.pages} onChange={e => set('pages', e.target.value)} />
              {pagesMsg && <p role="alert" className="m-0 mt-1 text-[12px] text-error">{pagesMsg}</p>}
            </div>
            <div>
              <label htmlFor="bx-isbn" className={lab}>ISBN</label>
              <input id="bx-isbn" maxLength={17} className={`${inp} ${isbnMsg ? 'border-error' : ''}`} placeholder="e.g. 978-0-306-40615-7" value={d.isbn} onChange={e => set('isbn', e.target.value)} />
              {isbnMsg && <p role="alert" className="m-0 mt-1 text-[12px] text-error">{isbnMsg}</p>}
            </div>
            <div>
              <label htmlFor="bx-binding" className={lab}>Binding</label>
              <select id="bx-binding" className={inp} value={d.binding} onChange={e => set('binding', e.target.value as '' | Binding)}>
                <option value="">Not stated</option>
                {BINDINGS.map(b => <option key={b.value} value={b.value}>{b.label}</option>)}
              </select>
            </div>
            <div className="sm:col-span-2 mt-1 rounded-xl border border-bone bg-cream/40 p-3">
              <span className="block text-[12.5px] font-semibold text-charcoal">Original book, translation or commentary (Sharh)</span>
              <p className={hintCls}>Optional. Leave the type on Not stated for an ordinary book. If you pick a type, the original title and author are required (plus the translator for a translation, or the commentator for a sharh). Write them the same way on every version.</p>
              <div className="grid gap-3 sm:grid-cols-2 mt-2">
                <div>
                  <label htmlFor="bx-booktype" className={lab}>This listing is</label>
                  <select id="bx-booktype" className={inp} value={d.bookType} onChange={e => set('bookType', e.target.value as '' | BookType)}>
                    <option value="">Not stated</option>
                    {BOOK_TYPES.map(b => <option key={b.value} value={b.value}>{b.label}</option>)}
                  </select>
                </div>
                <div />
                {([['originalTitle', 'Original book title', 'e.g. Seerat Abu Bakr As-Siddiq'], ['originalAuthor', 'Original author', 'Who wrote the original'], ['commentator', 'Commentary (Sharh) written by', 'If this is a sharh'], ['translator', 'Translator', 'If this is a translation']] as const).map(([k, l, ph]) => (
                  <div key={k}>
                    <label htmlFor={`bx-${k}`} className={lab}>{l}</label>
                    <input id={`bx-${k}`} className={inp} maxLength={BOOK_VERSION_LIMITS[k]} placeholder={ph} value={d[k]} onChange={e => set(k, e.target.value)} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        );
      }
      case 'attrs':
        return <DynamicAttributeFields definitions={definitions} loading={attrLoading} value={d.attrs} onChange={v => set('attrs', v)} />;
      case 'offers':
        return (
          <ProductOffersCard
            storeId={storeId} currency={currencyCode} productType={type} price={row.free ? '0' : row.price} compareAtPrice={row.compareAt}
            storePremiumPct={premiumPct} premiumPct={d.premiumPct} setPremiumPct={v => set('premiumPct', v)}
            premiumOptOut={d.premiumOptOut} setPremiumOptOut={v => set('premiumOptOut', v)}
            campaignIds={d.campaignIds} setCampaignIds={v => set('campaignIds', v)} onFlags={setFlags}
          />
        );
      case 'publishing':
        return (
          <>
            <div className="flex items-center justify-between gap-4">
              <div>
                <p className="m-0 text-[13.5px] font-bold text-carbon">Show on Edudeen marketplace</p>
                <p className="m-0 mt-0.5 text-[12px] text-slate">Switch off to keep it only on your own store page.</p>
              </div>
              <Toggle label="Show on Edudeen marketplace" checked={d.listed} onChange={v => set('listed', v)} />
            </div>
            <div>
              <span className={lab}>Go-live date (optional, Pakistan time)</span>
              <button type="button" onClick={() => setPickDate(true)}
                className="flex items-center gap-2 px-3 py-2 rounded-lg border border-bone bg-cream text-[12.5px] text-carbon cursor-pointer w-full text-start">
                <CalendarClock size={14} className="text-brand-orange shrink-0" />
                <span className="truncate">{d.scheduledAt ? pktWallLabel(d.scheduledAt) : 'Set date & time'}</span>
              </button>
              {d.scheduledAt && <button type="button" onClick={() => set('scheduledAt', '')} className="mt-1.5 text-[12px] font-bold text-brand-royal bg-transparent border-none cursor-pointer p-0">Remove date</button>}
              <p className={hintCls}>Used when you press Publish. Without a date the product goes live as soon as Edudeen approves it. Drafts ignore the date.</p>
            </div>
            {pickDate && <DateTimePickerModal value={d.scheduledAt} onChange={iso => { set('scheduledAt', iso); setPickDate(false); }} onClose={() => setPickDate(false)} />}
          </>
        );
      case 'parcel':
        return (
          <>
            <div>
              <label htmlFor="bx-parcel" className={lab}>Parcel type</label>
              <select id="bx-parcel" className={inp} value={d.parcelType} onChange={e => set('parcelType', e.target.value as ParcelType)}>
                <option value="document">Documents / books</option>
                <option value="standard">Standard</option>
                <option value="fragile">Fragile</option>
                <option value="bulky">Bulky</option>
              </select>
            </div>
            <div>
              <span className={lab}>Packed size (cm) - all three or none</span>
              <div className="flex items-center gap-2">
                {([['pkgL', 'Length'], ['pkgW', 'Width'], ['pkgH', 'Height']] as const).map(([k, ph]) => (
                  <input key={k} type="number" min={1} max={200} inputMode="decimal" aria-label={`${ph} (cm)`} placeholder={ph} className={inp} value={d[k]} onChange={e => set(k, e.target.value)} />
                ))}
              </div>
            </div>
            <div>
              <label htmlFor="bx-dispatch" className={lab}>Dispatch time (days)</label>
              <input id="bx-dispatch" type="number" min={1} max={7} step={1} inputMode="numeric" className={inp} placeholder="Store default" value={d.dispatchDays} onChange={e => set('dispatchDays', e.target.value)} />
              <p className={hintCls}>Working days to ship (1-7). Empty uses your store's dispatch time.</p>
            </div>
            <div>
              <span className={lab}>Options (size, colour...)</span>
              <VariantOptionsField options={d.options} onChange={v => set('options', v)} />
            </div>
          </>
        );
      case 'license':
        return (
          <>
            <div>
              <span className={lab}>Licence type</span>
              <div role="radiogroup" aria-label="Licence type" className="flex gap-2 flex-wrap">
                {(['personal', 'single_classroom', 'school', 'commercial'] as const).map(l => (
                  <button key={l} type="button" role="radio" aria-checked={d.licenseType === l} onClick={() => set('licenseType', l)}
                    className={`flex-1 min-w-[110px] py-[9px] rounded-lg cursor-pointer text-[13px] capitalize border ${d.licenseType === l ? 'border-brand-orange bg-brand-pale-orange text-brand-orange font-bold' : 'border-bone bg-white text-graphite hover:bg-cream'}`}>{l.replace('_', ' ')}</button>
                ))}
              </div>
            </div>
            {d.licenseType !== 'commercial' && (
              <div>
                <span className={lab}>Classroom &amp; school licences</span>
                <LicenseTiersField baseLicense={d.licenseType} tiers={d.tiers} onChange={v => set('tiers', v)} currencySymbol={currencySymbol} />
              </div>
            )}
            <div className="flex items-center justify-between gap-4">
              <div><p className="m-0 text-[13.5px] font-bold text-carbon">PDF stamping</p><p className="m-0 mt-0.5 text-[12px] text-slate">Watermark PDFs with the buyer's name</p></div>
              <Toggle label="PDF stamping" checked={d.pdfStamping} onChange={v => set('pdfStamping', v)} />
            </div>
            <div className="flex items-center justify-between gap-4">
              <div><p className="m-0 text-[13.5px] font-bold text-carbon">Buyer preview</p><p className="m-0 mt-0.5 text-[12px] text-slate">Let buyers see a trimmed preview before purchase</p></div>
              <Toggle label="Buyer preview" checked={d.previewEnabled} onChange={v => set('previewEnabled', v)} />
            </div>
          </>
        );
      case 'extraFiles':
        return <><p className={`${hintCls} !mt-0`}>Buyers receive these together with the main file.</p><DeliverableFilesField files={d.extraFiles} onChange={f => set('extraFiles', f)} /></>;
      default:
        return null;
    }
  })();

  return (
    <Modal
      title={`${label} - ${row.title || 'Untitled product'}`} onClose={onClose} width={group === 'variants' ? 1020 : 560} mobileSheet
      footer={<>
        <button type="button" onClick={onClose} className="px-4 py-2 rounded-lg text-[13px] font-bold bg-white text-graphite border border-bone cursor-pointer">Cancel</button>
        <button type="button" onClick={save} disabled={!!err} data-testid="detail-save" className="px-4 py-2 rounded-lg text-[13px] font-bold bg-brand-royal text-white border-none cursor-pointer disabled:opacity-50">Save</button>
      </>}
    >
      <div className="flex flex-col gap-3">
        {body}
        {err && <p role="alert" className="m-0 text-[13px] text-error">{err}</p>}
      </div>
    </Modal>
  );
}

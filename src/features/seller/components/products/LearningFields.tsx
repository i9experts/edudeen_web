import { clsx } from 'clsx';
import { Plus, Trash2 } from 'lucide-react';
import { FileUpload, type PrivateUploadData } from '@/components/comman/ui';
import { BINDINGS, CURRICULA, LICENSE_LABEL, PRODUCT_LANGUAGES, type Binding, type ProductLanguage } from '@/constants/learning';
import { CLASS_LEVELS, classIndex } from '@/constants/classLevels';
import { COVER_STYLES, suggestCoverStyle, type CoverStyle } from '@/constants/coverStyle';
import { IMAGE_FITS, type ImageFit } from '@/constants/imageFit';
import { RESOURCE_TYPES, resourceTypeLabel } from '@/constants/resourceTypes';
import { suggestResourceType } from '@/utils/resourceTypeSuggest';

// Seller product-form fields that make a listing findable by teachers and
// parents: exam board, age range, a free sample, extra files and
// classroom/school licenses. Shared by Add Product and Edit Product.

const inp = 'w-full px-3 py-[9px] text-[13px] border border-bone rounded-lg outline-none text-charcoal bg-white focus:border-brand-orange focus:ring-2 focus:ring-brand-orange/10';
const lbl = 'block text-[12.5px] font-semibold text-charcoal mb-1.5';

export interface LearningValue { curricula: string[]; ageMin: string; ageMax: string; classFrom: string; classTo: string; coverStyle?: '' | CoverStyle; imageFit?: ImageFit; language?: '' | ProductLanguage; author?: string; publisher?: string; edition?: string; pages?: string; isbn?: string; binding?: '' | Binding; series?: string; seriesOrder?: string; unit?: string; resourceType?: string; bookType?: '' | BookType; originalTitle?: string; originalAuthor?: string; translator?: string; commentator?: string }
export type BookType = 'original' | 'translation' | 'commentary' | 'summary';
export const BOOK_TYPES: { value: BookType; label: string }[] = [
  { value: 'original', label: 'Original book' },
  { value: 'translation', label: 'Translation (Urdu / English ...)' },
  { value: 'commentary', label: 'Commentary (Sharh / Tashreeh)' },
  { value: 'summary', label: 'Summary' },
];
/** Same limits as the API (`BOOK_VERSION_LIMITS`). */
export const BOOK_VERSION_LIMITS = { originalTitle: 150, originalAuthor: 120, translator: 120, commentator: 120 } as const;
export const EMPTY_LEARNING: LearningValue = { curricula: [], ageMin: '', ageMax: '', classFrom: '', classTo: '', coverStyle: '', language: '', author: '', publisher: '', edition: '', pages: '', isbn: '', binding: '' };
/** Same limits as the API (`BOOK_DETAIL_LIMITS`, `BOOK_PAGES_MAX`). */
export const BOOK_DETAIL_LIMITS = { author: 120, publisher: 120, edition: 60 } as const;
export const BOOK_PAGES_MAX = Number.MAX_SAFE_INTEGER; // no practical limit
/** Same limit as the API (`unit`, product-input.util). */
export const UNIT_MAX = 80;

/** Same ISBN-10 / ISBN-13 checksum as the API (`isValidIsbn`). Input may have hyphens or spaces. */
export function isbnError(raw: string | undefined): string | null {
  const d = (raw ?? '').replace(/[\s-]/g, '').toUpperCase();
  if (!d) return null;
  let ok = false;
  if (/^\d{13}$/.test(d)) ok = [...d].reduce((s, c, i) => s + Number(c) * (i % 2 === 0 ? 1 : 3), 0) % 10 === 0;
  else if (/^\d{9}[\dX]$/.test(d)) ok = [...d].reduce((s, c, i) => s + (c === 'X' ? 10 : Number(c)) * (10 - i), 0) % 11 === 0;
  return ok ? null : 'Check the ISBN: it must be a valid 10 or 13 digit number.';
}
/** The pages value as a number when it is valid, else null. */
const pagesNumber = (v: string | undefined) => { const n = Number((v ?? '').trim()); return (v ?? '').trim() !== '' && Number.isInteger(n) && n >= 1 && n <= BOOK_PAGES_MAX ? n : null; };
export function pagesError(raw: string | undefined): string | null {
  return (raw ?? '').trim() === '' || pagesNumber(raw) != null ? null : 'Pages must be a whole number, 1 or more.';
}

/** Required choice: how the product card looks (book cover or plain photo). Hint follows the picked category. */
export function CoverStyleField({ value, onChange, categoryNames }: { value: '' | CoverStyle; onChange: (v: CoverStyle) => void; categoryNames: (string | null | undefined)[] }) {
  const suggested = suggestCoverStyle(categoryNames);
  const suggestedLabel = COVER_STYLES.find(s => s.value === suggested)?.label;
  return (
    <div>
      <span className={lbl}>Product card style <span className="text-error">*</span></span>
      <div role="radiogroup" aria-label="Product card style" className="grid gap-2 sm:grid-cols-2">
        {COVER_STYLES.map(s => {
          const on = value === s.value;
          return (
            <button key={s.value} type="button" role="radio" aria-checked={on} onClick={() => onChange(s.value)}
              className={clsx('text-start rounded-xl border p-3 cursor-pointer transition-colors', on ? 'border-brand-orange bg-brand-pale-orange' : 'border-bone bg-white hover:bg-cream')}>
              <b className={clsx('block text-[13px]', on ? 'text-brand-orange' : 'text-carbon')}>{s.label}</b>
              <span className="block text-[12px] text-slate mt-0.5">{s.hint}</span>
            </button>
          );
        })}
      </div>
      <p className="text-[12px] text-slate mt-1.5">
        Required. If your product is related to books, choose “Book / printed material”.
        {suggestedLabel && !value && <> For your category we suggest <b>{suggestedLabel}</b>.</>}
      </p>
    </div>
  );
}

/** How photos sit in product tiles: fill (crop) or show the whole photo. */
export function ImageFitField({ value, onChange, previewUrl }: { value: ImageFit | undefined; onChange: (v: ImageFit) => void; previewUrl?: string }) {
  const cur: ImageFit = value === 'contain' ? 'contain' : 'cover';
  return (
    <div>
      <span className={lbl}>How photos show in tiles</span>
      <div role="radiogroup" aria-label="How photos show in tiles" className="grid gap-2 sm:grid-cols-2">
        {IMAGE_FITS.map(f => {
          const on = cur === f.value;
          return (
            <button key={f.value} type="button" role="radio" aria-checked={on} onClick={() => onChange(f.value)}
              className={clsx('flex items-start gap-3 text-start rounded-xl border p-3 cursor-pointer transition-colors', on ? 'border-brand-orange bg-brand-pale-orange' : 'border-bone bg-white hover:bg-cream')}>
              {previewUrl && (
                <span className="shrink-0 w-12 h-16 rounded-md overflow-hidden bg-cream border border-bone">
                  <img src={previewUrl} alt="" className={clsx('w-full h-full', f.value === 'contain' ? 'object-contain' : 'object-cover')} />
                </span>
              )}
              <span>
                <b className={clsx('block text-[13px]', on ? 'text-brand-orange' : 'text-carbon')}>{f.label}</b>
                <span className="block text-[12px] text-slate mt-0.5">{f.hint}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function learningPayload(v: LearningValue) {
  return {
    coverStyle: v.coverStyle || null,
    imageFit: (v.imageFit === 'contain' ? 'contain' : 'cover') as ImageFit,
    language: v.language || null,
    // Empty = cleared (the API stores null); optional book details.
    author: (v.author ?? '').trim() || null,
    publisher: (v.publisher ?? '').trim() || null,
    edition: (v.edition ?? '').trim() || null,
    pages: pagesNumber(v.pages),
    isbn: (v.isbn ?? '').trim() || null, // the API strips hyphens and stores digits
    binding: v.binding || null,
    bookType: v.bookType || null,
    originalTitle: (v.originalTitle ?? '').trim() || null,
    originalAuthor: (v.originalAuthor ?? '').trim() || null,
    translator: (v.translator ?? '').trim() || null,
    commentator: (v.commentator ?? '').trim() || null,
    unit: (v.unit ?? '').trim() || null,
    resourceType: v.resourceType || null,
    series: (v.series ?? '').trim() || null,
    seriesOrder: (v.seriesOrder ?? '').trim() === '' ? null : Number(v.seriesOrder),
    curricula: v.curricula,
    ageMin: v.ageMin === '' ? null : Number(v.ageMin),
    ageMax: v.ageMax === '' ? null : Number(v.ageMax),
    // One side only = that single class (the server does the same).
    classFrom: v.classFrom || v.classTo || null,
    classTo: v.classTo || v.classFrom || null,
  };
}

/** When a listing type is picked, the names that make it a real version are required (picking none is fine). */
export function bookVersionError(v: { bookType?: string; originalTitle?: string; originalAuthor?: string; translator?: string; commentator?: string }): string | null {
  if (!v.bookType) return null;
  if (!(v.originalTitle ?? '').trim()) return 'Add the original book title (needed when a listing type is chosen).';
  if (!(v.originalAuthor ?? '').trim()) return 'Add the original author (needed when a listing type is chosen).';
  if (v.bookType === 'translation' && !(v.translator ?? '').trim()) return 'Add the translator name for a translation.';
  if (v.bookType === 'commentary' && !(v.commentator ?? '').trim()) return 'Add who wrote the commentary (Sharh).';
  return null;
}

/** Problem with the age range, or null. */
export function learningError(v: LearningValue): string | null {
  const min = v.ageMin === '' ? null : Number(v.ageMin);
  const max = v.ageMax === '' ? null : Number(v.ageMax);
  if ((min != null && (!Number.isInteger(min) || min < 0 || min > 99)) || (max != null && (!Number.isInteger(max) || max < 0 || max > 99))) {
    return 'Ages must be whole numbers from 0 to 99.';
  }
  if (min != null && max != null && min > max) return 'The youngest age can’t be more than the oldest.';
  if (v.classFrom && v.classTo && classIndex(v.classFrom) > classIndex(v.classTo)) return '"From class" can’t come after "To class".';
  for (const k of ['author', 'publisher', 'edition'] as const) {
    if ((v[k] ?? '').trim().length > BOOK_DETAIL_LIMITS[k]) return `${k[0].toUpperCase()}${k.slice(1)} can be at most ${BOOK_DETAIL_LIMITS[k]} characters.`;
  }
  for (const k of ['originalTitle', 'originalAuthor', 'translator', 'commentator'] as const) {
    if ((v[k] ?? '').trim().length > BOOK_VERSION_LIMITS[k]) return `${VERSION_LABEL[k]} can be at most ${BOOK_VERSION_LIMITS[k]} characters.`;
  }
  const versionMsg = bookVersionError(v); if (versionMsg) return versionMsg;
  if ((v.unit ?? '').trim().length > UNIT_MAX) return `Chapter / unit can be at most ${UNIT_MAX} characters.`;
  if ((v.series ?? '').trim().length > 80) return 'Series name can be at most 80 characters.';
  const so = (v.seriesOrder ?? '').trim();
  if (so !== '' && (!Number.isInteger(Number(so)) || Number(so) < 1 || Number(so) > 999)) return 'Series position must be a whole number from 1 to 999.';
  return pagesError(v.pages) ?? isbnError(v.isbn);
}

/** True when any book detail already has a value (so an old listing never hides what it has). */
const hasBookDetails = (v: LearningValue) => !!(v.author || v.publisher || v.edition || v.pages || v.isbn || v.binding || v.bookType || v.originalTitle || v.originalAuthor || v.translator || v.commentator);
const VERSION_LABEL = { originalTitle: 'Original book title', originalAuthor: 'Original author', translator: 'Translator', commentator: 'Commentator' } as const;

/**
 * Series dropdown fed by the store's own list (Store settings -> Product series). A series already saved on the product
 * but missing from the list stays selectable, so an old product never loses it.
 */
export function SeriesSelect({ id, value, options, settingsHref, onChange }: { id: string; value: string; options: string[]; settingsHref?: string; onChange: (series: string) => void }) {
  const list = value && !options.includes(value) ? [value, ...options] : options;
  return (
    <div>
      <label htmlFor={id} className="block text-[12px] font-semibold text-graphite mb-1">Series (optional)</label>
      <select id={id} value={value} onChange={e => onChange(e.target.value)} className={inp}>
        <option value="">No series</option>
        {list.map(s => <option key={s} value={s}>{s}</option>)}
      </select>
      {options.length === 0 && (
        <p className="text-[12px] text-slate mt-1 mb-0">
          No series yet.{settingsHref ? <> <a href={settingsHref} target="_blank" rel="noreferrer" className="font-semibold text-brand-royal">Add series in Store settings</a>, then reload this list.</> : ' Add series in Store settings.'}
        </p>
      )}
    </div>
  );
}

export function LearningFields({ value, onChange, classRequired = false, classWarning = null, bookCategory = false, seriesOptions, seriesSettingsHref, showSeries = false, showResourceType = false, titleHint }: { /** Product title (and tags) the resource-type suggestion is read from. */ titleHint?: { title?: string; tags?: readonly string[] }; /** Digital products only: optional "Resource type" select (browse filter). */ showResourceType?: boolean; value: LearningValue; onChange: (v: LearningValue) => void; /** Store's series names for the dropdown. */ seriesOptions?: string[]; /** Link to the Store settings card where series are added. */ seriesSettingsHref?: string; /** Always show the Series block (physical products). It also shows for books and when the product already has a series. */ showSeries?: boolean; /** Digital products need a class range to be published. */ classRequired?: boolean; /** Non-blocking message when the title and the class range disagree. */ classWarning?: string | null; /** Book categories only: the book-details block is shown for these (or when a value already exists). */ bookCategory?: boolean }) {
  const suggestedType = showResourceType ? suggestResourceType(titleHint?.title, titleHint?.tags) : null;
  const showBook = bookCategory || value.coverStyle === 'book' || hasBookDetails(value);
  const showSeriesBlock = showSeries || showBook || !!(value.series ?? '').trim();
  const isbnMsg = isbnError(value.isbn);
  const pagesMsg = pagesError(value.pages);
  const versionMsg = bookVersionError(value);
  const toggle = (c: string) => onChange({
    ...value,
    curricula: value.curricula.includes(c) ? value.curricula.filter(x => x !== c) : [...value.curricula, c],
  });
  return (
    <div className="flex flex-col gap-5">
      <div>
        <span className={lbl}>Exam board / syllabus</span>
        <p className="text-[12px] text-slate -mt-1 mb-2">Pick every board this follows. Parents filter by this.</p>
        <div className="flex flex-wrap gap-2" role="group" aria-label="Exam boards">
          {CURRICULA.map(c => {
            const on = value.curricula.includes(c.value);
            return (
              <button
                key={c.value} type="button" aria-pressed={on} onClick={() => toggle(c.value)}
                className={clsx('px-3 py-[7px] rounded-full text-[12.5px] border cursor-pointer transition-colors', on ? 'border-brand-orange bg-brand-pale-orange text-brand-orange font-bold' : 'border-bone bg-white text-graphite hover:bg-cream')}
              >{on ? '✓ ' : ''}{c.label}</button>
            );
          })}
        </div>
      </div>
      <div>
        <span className={lbl}>Suitable classes{classRequired && <span className="text-error"> *</span>}</span>
        <div className="flex items-center gap-2 max-w-[420px]">
          <select id="lf-class-from" aria-label="From class" value={value.classFrom} onChange={e => onChange({ ...value, classFrom: e.target.value })} className={inp}>
            <option value="">From class</option>
            {CLASS_LEVELS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
          <span className="text-slate text-[13px]">to</span>
          <select id="lf-class-to" aria-label="To class" value={value.classTo} onChange={e => onChange({ ...value, classTo: e.target.value })} className={inp}>
            <option value="">To class</option>
            {CLASS_LEVELS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </div>
        <p className="text-[12px] text-slate mt-1.5">{classRequired ? 'Required to publish. ' : 'Optional. '}Parents filter by exact class, e.g. Class 2 to Class 4. Pick one side for a single class.</p>
        {classWarning && <p role="status" className="text-[12.5px] text-[#8a6100] bg-[#fff6d6] border border-[#f1d98a] rounded-lg px-3 py-2 mt-2 mb-0">{classWarning}</p>}
      </div>
      <div>
        <span className={lbl}>Suitable ages</span>
        <div className="flex items-center gap-2 max-w-[320px]">
          <input id="lf-age-min" aria-label="Youngest age" type="number" min={0} max={99} inputMode="numeric" placeholder="From" value={value.ageMin} onChange={e => onChange({ ...value, ageMin: e.target.value })} className={inp} />
          <span className="text-slate text-[13px]">to</span>
          <input id="lf-age-max" aria-label="Oldest age" type="number" min={0} max={99} inputMode="numeric" placeholder="To" value={value.ageMax} onChange={e => onChange({ ...value, ageMax: e.target.value })} className={inp} />
          <span className="text-slate text-[13px] shrink-0">years</span>
        </div>
        <p className="text-[12px] text-slate mt-1.5">Leave one side empty for an open range, e.g. “from 10”.</p>
      </div>
      <div>
        <label htmlFor="lf-language" className={lbl}>Language</label>
        <select id="lf-language" value={value.language ?? ''} onChange={e => onChange({ ...value, language: e.target.value as '' | ProductLanguage })} className={clsx(inp, 'max-w-[260px]')}>
          <option value="">Not stated</option>
          {PRODUCT_LANGUAGES.map(l => <option key={l.value} value={l.value}>{l.label}</option>)}
        </select>
        <p className="text-[12px] text-slate mt-1.5">Optional. Shown to buyers on the product page.</p>
      </div>
      {(showResourceType || !!value.resourceType) && <div>
        <label htmlFor="lf-resource-type" className={lbl}>Resource type</label>
        <select id="lf-resource-type" value={value.resourceType ?? ''} onChange={e => onChange({ ...value, resourceType: e.target.value })} className={clsx(inp, 'max-w-[320px]')}>
          <option value="">Not stated</option>
          {RESOURCE_TYPES.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
        {!value.resourceType && suggestedType && (
          <p className="text-[13px] text-carbon mt-2 mb-0 flex flex-wrap items-center gap-2" data-testid="resource-type-suggestion">
            <span>Looks like: <strong>{resourceTypeLabel(suggestedType)}</strong>.</span>
            <button type="button" onClick={() => onChange({ ...value, resourceType: suggestedType })} style={{ minHeight: 44 }} className="rounded-full border border-brand-royal/40 bg-white px-3 py-1 text-[13px] font-semibold text-brand-royal cursor-pointer hover:bg-[#eaf2f8]">Use “{resourceTypeLabel(suggestedType)}”</button>
          </p>
        )}
        <p className="text-[12px] text-slate mt-1.5">Optional. Buyers can filter by it (worksheet, lesson, assessment...).</p>
      </div>}
      <div>
        <label htmlFor="lf-unit" className={lbl}>Chapter / unit</label>
        <input id="lf-unit" type="text" maxLength={UNIT_MAX} placeholder="e.g. Unit 3: Fractions" value={value.unit ?? ''}
          onChange={e => onChange({ ...value, unit: e.target.value })} className={clsx(inp, 'max-w-[360px]')} />
        <p className="text-[12px] text-slate mt-1.5">Optional. The chapter or unit of the textbook this resource covers. Teachers can find it by searching this.</p>
      </div>
      {showBook && <div>
        <span className={lbl}>Book details</span>
        <p className="text-[12px] text-slate -mt-1 mb-2">Optional. Only the ones you fill in are shown to buyers.</p>
        <div className="grid gap-3 sm:grid-cols-3">
          {([
            ['author', 'Author', 'e.g. Ahmed Khan'],
            ['publisher', 'Publisher', 'e.g. Oxford University Press'],
            ['edition', 'Edition', 'e.g. 3rd edition, 2024'],
          ] as const).map(([k, label, ph]) => (
            <div key={k}>
              <label htmlFor={`lf-${k}`} className="block text-[12px] font-semibold text-graphite mb-1">{label}</label>
              <input
                id={`lf-${k}`} type="text" maxLength={BOOK_DETAIL_LIMITS[k]} placeholder={ph}
                value={value[k] ?? ''} onChange={e => onChange({ ...value, [k]: e.target.value })} className={inp}
              />
              <span className="block text-[11.5px] text-slate mt-0.5 text-end">{(value[k] ?? '').length}/{BOOK_DETAIL_LIMITS[k]}</span>
            </div>
          ))}
          <div>
            <label htmlFor="lf-pages" className="block text-[12px] font-semibold text-graphite mb-1">Pages</label>
            <input id="lf-pages" type="number" min={1} step={1} inputMode="numeric" placeholder="e.g. 240"
              value={value.pages ?? ''} onChange={e => onChange({ ...value, pages: e.target.value })}
              aria-invalid={!!pagesMsg} aria-describedby={pagesMsg ? 'lf-pages-err' : undefined} className={clsx(inp, pagesMsg && 'border-error')} />
            {pagesMsg && <p id="lf-pages-err" role="alert" className="text-[12px] text-error mt-1 mb-0">{pagesMsg}</p>}
          </div>
          <div>
            <label htmlFor="lf-isbn" className="block text-[12px] font-semibold text-graphite mb-1">ISBN</label>
            <input id="lf-isbn" type="text" maxLength={17} inputMode="text" autoComplete="off" placeholder="e.g. 978-0-306-40615-7"
              value={value.isbn ?? ''} onChange={e => onChange({ ...value, isbn: e.target.value })}
              aria-invalid={!!isbnMsg} aria-describedby={isbnMsg ? 'lf-isbn-err' : undefined} className={clsx(inp, isbnMsg && 'border-error')} />
            {isbnMsg && <p id="lf-isbn-err" role="alert" className="text-[12px] text-error mt-1 mb-0">{isbnMsg}</p>}
          </div>
          <div>
            <label htmlFor="lf-binding" className="block text-[12px] font-semibold text-graphite mb-1">Binding</label>
            <select id="lf-binding" value={value.binding ?? ''} onChange={e => onChange({ ...value, binding: e.target.value as '' | Binding })} className={inp}>
              <option value="">Not stated</option>
              {BINDINGS.map(b => <option key={b.value} value={b.value}>{b.label}</option>)}
            </select>
          </div>
        </div>
        <div className="mt-4 rounded-xl border border-bone bg-cream/40 p-3">
          <span className="block text-[12.5px] font-semibold text-charcoal">Original book, translation or commentary (Sharh)</span>
          <span className="block text-[12.5px] font-semibold text-charcoal">Original book, translation or commentary (Sharh)</span>
          <p className="text-[12px] text-slate mt-0.5 mb-2">
            Optional. Leave “This listing is” on <b>Not stated</b> if this is an ordinary book. If you choose a type, the <b>original title</b> and <b>original author</b> are required
            (plus the translator for a translation, or the commentator for a sharh). Write them the same way on every version so buyers see all versions of the book together, even from other sellers.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="lf-booktype" className="block text-[12px] font-semibold text-graphite mb-1">This listing is</label>
              <select id="lf-booktype" value={value.bookType ?? ''} onChange={e => onChange({ ...value, bookType: e.target.value as '' | BookType })} className={inp}>
                <option value="">Not stated</option>
                {BOOK_TYPES.map(b => <option key={b.value} value={b.value}>{b.label}</option>)}
              </select>
            </div>
            <div />
            {([
              ['originalTitle', 'Original book title', 'e.g. Seerat Abu Bakr As-Siddiq', !!value.bookType],
              ['originalAuthor', 'Original author', 'Who wrote the original book', !!value.bookType],
              ['commentator', 'Commentary (Sharh) written by', 'If this is a sharh / tashreeh', value.bookType === 'commentary'],
              ['translator', 'Translator', 'If this is a translation', value.bookType === 'translation'],
            ] as const).map(([k, label, ph, req]) => {
              const empty = !(value[k] ?? '').trim();
              return (
                <div key={k}>
                  <label htmlFor={`lf-${k}`} className="block text-[12px] font-semibold text-graphite mb-1">{label}{req && <span className="text-error"> *</span>}</label>
                  <input id={`lf-${k}`} type="text" maxLength={BOOK_VERSION_LIMITS[k]} placeholder={ph} aria-required={req || undefined} aria-invalid={req && empty ? true : undefined}
                    value={value[k] ?? ''} onChange={e => onChange({ ...value, [k]: e.target.value })} className={clsx(inp, req && empty && 'border-error')} />
                </div>
              );
            })}
          </div>
          {versionMsg && <p role="alert" id="lf-version-err" className="text-[12px] text-error mt-2 mb-0">{versionMsg}</p>}
          {!value.bookType && !!((value.originalTitle ?? '') + (value.originalAuthor ?? '') + (value.translator ?? '') + (value.commentator ?? '')).trim() && (
            <p className="text-[12px] text-amber-700 mt-2 mb-0">Choose what this listing is (Original, Translation, Sharh or Summary), otherwise it is not linked to the other versions.</p>
          )}
        </div>
      </div>}
      {showSeriesBlock && <div>
        <span className={lbl}>Series</span>
        <p className="text-[12px] text-slate -mt-1 mb-2">Optional. Pick the series this product belongs to; buyers see the whole series together.</p>
        <div className="grid gap-3 sm:grid-cols-2 max-w-[560px]">
          <SeriesSelect id="lf-series" value={value.series ?? ''} options={seriesOptions ?? []} settingsHref={seriesSettingsHref} onChange={s => onChange({ ...value, series: s, ...(s ? {} : { seriesOrder: '' }) })} />
          {(value.series ?? '').trim() !== '' && (
            <div>
              <label htmlFor="lf-series-order" className="block text-[12px] font-semibold text-graphite mb-1">Position in series</label>
              <input id="lf-series-order" type="number" min={1} max={999} step={1} inputMode="numeric" placeholder="e.g. 2" value={value.seriesOrder ?? ''} onChange={e => onChange({ ...value, seriesOrder: e.target.value })} className={inp} />
            </div>
          )}
        </div>
      </div>}
    </div>
  );
}

// ── Extra licenses ───────────────────────────────────────────────────────────

export interface LicenseTierValue { license: 'single_classroom' | 'school' | 'commercial'; price: string; enabled: boolean }
export const EMPTY_TIERS: LicenseTierValue[] = [
  { license: 'single_classroom', price: '', enabled: false },
  { license: 'school', price: '', enabled: false },
];

export function tiersPayload(tiers: LicenseTierValue[]) {
  return tiers.filter(t => t.enabled && t.price !== '').map(t => ({ license: t.license, price: Number(t.price) }));
}

export function tiersError(tiers: LicenseTierValue[]): string | null {
  const bad = tiers.find(t => t.enabled && (t.price === '' || !(Number(t.price) >= 0)));
  return bad ? `Enter a price for the ${LICENSE_LABEL[bad.license].toLowerCase()} license.` : null;
}

export function LicenseTiersField({ baseLicense, tiers, onChange, currencySymbol }: {
  baseLicense: string; tiers: LicenseTierValue[]; onChange: (t: LicenseTierValue[]) => void; currencySymbol: string;
}) {
  const visible = tiers.filter(t => t.license !== baseLicense);
  const set = (license: string, patch: Partial<LicenseTierValue>) => onChange(tiers.map(t => (t.license === license ? { ...t, ...patch } : t)));
  return (
    <div className="flex flex-col gap-3">
      <p className="text-[12px] text-slate">
        Your main price is for <b>{LICENSE_LABEL[baseLicense] ?? baseLicense}</b>. Schools and teachers can also buy a wider license at its own price.
      </p>
      {visible.map(t => (
        <div key={t.license} className="flex items-center gap-3 flex-wrap">
          <label className="flex items-center gap-2 min-w-[180px] min-h-[40px] cursor-pointer">
            <input
              type="checkbox" id={`lt-on-${t.license}`} checked={t.enabled}
              onChange={e => set(t.license, { enabled: e.target.checked })}
              className="w-4 h-4 accent-brand-orange"
            />
            <span className="text-[13px] font-semibold text-carbon">Offer {LICENSE_LABEL[t.license].toLowerCase()}</span>
          </label>
          {t.enabled && (
            <div className="flex items-center gap-2">
              <span className="text-[13px] text-slate">{currencySymbol}</span>
              <input
                id={`lt-${t.license}`} aria-label={`${LICENSE_LABEL[t.license]} price`} type="number" min={0} inputMode="decimal"
                value={t.price} onChange={e => set(t.license, { price: e.target.value })} placeholder="Price" className={clsx(inp, 'w-[140px]')}
              />
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

// ── Files buyers get (several) and the free sample ──────────────────────────

export function DeliverableFilesField({ files, onChange }: { files: PrivateUploadData[]; onChange: (f: PrivateUploadData[]) => void }) {
  return (
    <div className="flex flex-col gap-3">
      {files.map((f, i) => (
        <div key={f.publicId} className="flex items-center gap-3 rounded-lg border border-bone px-3 py-2">
          <span className="flex-1 min-w-0 truncate text-[13px] text-carbon">{f.fileName}</span>
          <span className="text-[12px] text-slate shrink-0">{(f.fileSize / 1024 / 1024).toFixed(1)} MB</span>
          <button type="button" aria-label={`Remove ${f.fileName}`} onClick={() => onChange(files.filter((_, idx) => idx !== i))} className="size-8 rounded-lg flex items-center justify-center text-slate hover:text-error hover:bg-error-bg border-none bg-transparent cursor-pointer">
            <Trash2 size={14} />
          </button>
        </div>
      ))}
      {files.length < 10 && (
        <FileUpload
          key={files.length}
          value={null}
          onChange={v => { if (v) onChange([...files, v]); }}
          label={files.length ? 'Add another file' : 'Click to upload the file buyers receive'}
        />
      )}
      {files.length > 0 && <p className="text-[12px] text-slate inline-flex items-center gap-1"><Plus size={12} /> Up to 10 files — e.g. worksheet, answer key, slides.</p>}
    </div>
  );
}

export function SampleFileField({ value, onChange }: { value: PrivateUploadData | null; onChange: (v: PrivateUploadData | null) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[12px] text-slate">Required. A few pages or one worksheet that shows buyers what is inside (shown to Edudeen when reviewing your listing).</p>
      <FileUpload value={value} onChange={onChange} label="Upload a free sample (required)" />
    </div>
  );
}

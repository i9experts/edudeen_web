import { useEffect, useMemo, useState } from 'react';
import { clsx } from 'clsx';
import { AlertTriangle, Check, Clock, Copy, Lightbulb, RefreshCw, Search, Sparkles, X } from 'lucide-react';
import { Button, Input, Select, Textarea, Toggle } from '@/components/comman/ui';
import { useToast } from '@/contexts/ToastContext';
import type { SocialContent, SocialIdea, SocialPlatform, SocialScope, SocialSubjectType, SocialSuggestions } from '@/api/services/socialPosts';
import { socialApi } from '@/api/services/socialPosts';
import { FB_HASHTAG_COUNT, GOALS, IG_CAPTION_MAX, IG_HASHTAG_MAX, LANGS, TONES, langMeta, type LangKey } from './socialConfig';
import { captionForCopy, errMsg } from './socialText';

export function Section({ n, title, hint, children, right }: { n: number; title: string; hint?: string; children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-bone bg-white">
      <header className="flex flex-wrap items-start justify-between gap-2 px-4 sm:px-5 pt-4">
        <div className="flex items-start gap-3 min-w-0">
          <span className="size-7 shrink-0 rounded-full bg-brand-pale-orange text-brand-orange text-[13px] font-bold flex items-center justify-center">{n}</span>
          <div className="min-w-0">
            <h2 className="m-0 text-[15px] font-bold text-carbon">{title}</h2>
            {hint && <p className="m-0 mt-0.5 text-[12.5px] text-slate">{hint}</p>}
          </div>
        </div>
        {right}
      </header>
      <div className="px-4 sm:px-5 pb-4 pt-3">{children}</div>
    </section>
  );
}

/** Chip toggle used for languages, platforms and tones. */
export function Chip({ active, onClick, children, title }: { active: boolean; onClick: () => void; children: React.ReactNode; title?: string }) {
  return (
    <button type="button" onClick={onClick} title={title} aria-pressed={active}
      className={clsx('inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-[12.5px] cursor-pointer transition',
        active ? 'border-brand-orange bg-brand-pale-orange text-brand-orange font-semibold' : 'border-bone bg-white text-charcoal hover:border-border-hover')}>
      {active && <Check size={12} />}{children}
    </button>
  );
}

// ── Ideas ──────────────────────────────────────────────────────────────────────

export function IdeasPanel({ scope, onUse }: { scope: SocialScope; onUse: (idea: SocialIdea) => void }) {
  const api = useMemo(() => socialApi(scope), [scope]);
  const [data, setData] = useState<SocialSuggestions | null>(null);
  const [error, setError] = useState('');
  const [showTimes, setShowTimes] = useState(false);
  useEffect(() => {
    let alive = true;
    api.suggestions().then((r) => { if (alive) setData(r.data); }).catch((e) => { if (alive) setError(errMsg(e, 'Could not load ideas.')); });
    return () => { alive = false; };
  }, [api]);

  if (error) return <p className="m-0 text-[12.5px] text-error">{error}</p>;
  if (!data) return <div className="h-24 rounded-xl bg-cream animate-pulse" />;
  return (
    <div className="flex flex-col gap-3">
      {data.ideas.length === 0 && <p className="m-0 text-[12.5px] text-slate">No ideas yet. Pick a product below.</p>}
      <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
        {data.ideas.map((idea) => (
          <div key={idea.id} className="flex gap-3 rounded-xl border border-bone p-3 bg-cream/40">
            {idea.preview?.image
              ? <img src={idea.preview.image} alt="" className={clsx('size-14 shrink-0 rounded-lg bg-white', idea.preview.imageFit === 'contain' ? 'object-contain' : 'object-cover')} loading="lazy" />
              : <span className="size-14 shrink-0 rounded-lg bg-brand-pale-orange text-brand-orange flex items-center justify-center"><Lightbulb size={20} /></span>}
            <div className="min-w-0 flex-1">
              <p className="m-0 text-[13px] font-semibold text-carbon line-clamp-2">{idea.title}</p>
              <p className="m-0 mt-0.5 text-[12px] text-slate line-clamp-3">{idea.reason}</p>
              <button type="button" onClick={() => onUse(idea)} className="mt-1.5 text-[12.5px] font-semibold text-brand-royal cursor-pointer hover:underline bg-transparent border-0 p-0">Create post →</button>
            </div>
          </div>
        ))}
      </div>
      <button type="button" onClick={() => setShowTimes((v) => !v)} className="self-start inline-flex items-center gap-1.5 text-[12.5px] text-brand-royal bg-transparent border-0 p-0 cursor-pointer hover:underline">
        <Clock size={13} /> {showTimes ? 'Hide' : 'Show'} best times to post and a weekly plan
      </button>
      {showTimes && (
        <div className="grid gap-3 md:grid-cols-2 text-[12.5px]">
          <div className="rounded-xl border border-bone p-3">
            <p className="m-0 font-semibold text-carbon">Good times to post</p>
            <ul className="m-0 mt-1.5 p-0 list-none flex flex-col gap-1">
              {data.postingTimes.slots.map((s) => <li key={`${s.days}-${s.time}`}><strong>{s.time}</strong> · {s.days} <span className="text-slate">({s.why})</span></li>)}
            </ul>
            <p className="m-0 mt-2 text-[11.5px] text-slate">{data.postingTimes.note}</p>
          </div>
          <div className="rounded-xl border border-bone p-3">
            <p className="m-0 font-semibold text-carbon">A simple weekly plan</p>
            <ul className="m-0 mt-1.5 p-0 list-none flex flex-col gap-1">
              {data.weeklyMix.map((d) => <li key={d.day}><strong>{d.day}:</strong> {d.idea}</li>)}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Subject picker ─────────────────────────────────────────────────────────────

export interface PickedSubject { type: SocialSubjectType; items: { id: string; label: string; image?: string | null }[] }

export function SubjectPicker({ scope, value, onChange }: { scope: SocialScope; value: PickedSubject; onChange: (v: PickedSubject) => void }) {
  const api = useMemo(() => socialApi(scope), [scope]);
  const types: { key: SocialSubjectType; label: string }[] = [
    { key: 'product', label: 'Product(s)' }, { key: 'sale', label: 'Sale' }, { key: 'category', label: 'Category' },
    ...(scope.kind === 'platform' ? [{ key: 'store' as const, label: 'Store' }, { key: 'academy' as const, label: 'Edudeen Academy' }] : []),
    { key: 'brand', label: scope.kind === 'platform' ? 'Edudeen brand' : 'My store' },
  ];
  const [q, setQ] = useState('');
  // Results are kept with the search they answer, so "loading" is simply "the shown results are for another search".
  const key = `${value.type}|${q}`;
  const [result, setResult] = useState<{ key: string; rows: { id: string; label: string; image?: string | null; detail?: string }[] }>({ key: '', rows: [] });
  const loading = value.type !== 'brand' && result.key !== key;
  const rows = result.rows;
  const max = value.type === 'product' ? 4 : 1;

  useEffect(() => {
    if (value.type === 'brand') return;
    let alive = true;
    const t = setTimeout(() => {
      api.subjects(value.type, q).then((r) => { if (alive) setResult({ key, rows: r.data }); }).catch(() => { if (alive) setResult({ key, rows: [] }); });
    }, 250);
    return () => { alive = false; clearTimeout(t); };
  }, [api, value.type, q, key]);

  const toggle = (row: { id: string; label: string; image?: string | null }) => {
    const has = value.items.some((i) => i.id === row.id);
    if (has) onChange({ ...value, items: value.items.filter((i) => i.id !== row.id) });
    else onChange({ ...value, items: max === 1 ? [row] : [...value.items, row].slice(0, max) });
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {types.map((t) => <Chip key={t.key} active={value.type === t.key} onClick={() => { onChange({ type: t.key, items: [] }); setQ(''); }}>{t.label}</Chip>)}
      </div>
      {value.type === 'brand' ? (
        <p className="m-0 text-[12.5px] text-slate">{scope.kind === 'platform' ? 'A post about Edudeen itself.' : 'A post about your store.'}</p>
      ) : (
        <>
          {value.items.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {value.items.map((i) => (
                <span key={i.id} className="inline-flex items-center gap-1.5 rounded-full bg-mist pl-2.5 pr-1.5 py-1 text-[12.5px] text-carbon">
                  {i.label}
                  <button type="button" aria-label={`Remove ${i.label}`} onClick={() => toggle(i)} className="size-5 rounded-full flex items-center justify-center hover:bg-bone cursor-pointer bg-transparent border-0"><X size={12} /></button>
                </span>
              ))}
            </div>
          )}
          <div className="relative">
            <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate pointer-events-none" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Search ${types.find((t) => t.key === value.type)?.label.toLowerCase()}…`}
              className="w-full py-[9px] pl-8 pr-3 rounded-md border border-bone bg-white text-[13px] outline-none focus:border-brand-orange" />
          </div>
          <div className="max-h-64 overflow-y-auto rounded-xl border border-bone divide-y divide-bone">
            {loading && <p className="m-0 p-3 text-[12.5px] text-slate">Searching…</p>}
            {!loading && rows.length === 0 && <p className="m-0 p-3 text-[12.5px] text-slate">Nothing found.</p>}
            {!loading && rows.map((r) => {
              const on = value.items.some((i) => i.id === r.id);
              return (
                <button key={r.id} type="button" onClick={() => toggle(r)} className={clsx('w-full flex items-center gap-3 px-3 py-2 text-left cursor-pointer border-0', on ? 'bg-brand-pale-orange' : 'bg-white hover:bg-fog')}>
                  {r.image !== undefined && (r.image ? <img src={r.image} alt="" className="size-9 rounded-md object-cover bg-cream shrink-0" loading="lazy" /> : <span className="size-9 rounded-md bg-cream shrink-0" />)}
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] text-carbon truncate">{r.label}</span>
                    {r.detail && <span className="block text-[11.5px] text-slate">{r.detail}</span>}
                  </span>
                  {on && <Check size={14} className="text-brand-orange shrink-0" />}
                </button>
              );
            })}
          </div>
          {value.type === 'product' && <p className="m-0 text-[11.5px] text-slate">Up to 4 products (for a collage). Only published products can be used.</p>}
        </>
      )}
    </div>
  );
}

// ── Options ────────────────────────────────────────────────────────────────────

export interface PostOptions {
  goal: string; tone: string; platforms: SocialPlatform[]; languages: LangKey[];
  includePrice: boolean; includeCta: boolean; occasion: string; customNote: string;
}

export function OptionsPanel({ value, onChange }: { value: PostOptions; onChange: (v: PostOptions) => void }) {
  const set = <K extends keyof PostOptions>(k: K, v: PostOptions[K]) => onChange({ ...value, [k]: v });
  const flip = <T,>(list: T[], item: T) => (list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  const review = value.languages.filter((l) => langMeta(l).nativeReview);
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Select label="Goal of the post" value={value.goal} onChange={(e) => set('goal', e.target.value)}>
        {GOALS.map((g) => <option key={g.key} value={g.key}>{g.label}</option>)}
      </Select>
      <div>
        <p className="m-0 mb-1.5 text-[12px] font-medium text-charcoal">Tone</p>
        <div className="flex flex-wrap gap-2">{TONES.map((t) => <Chip key={t.key} active={value.tone === t.key} onClick={() => set('tone', t.key)}>{t.label}</Chip>)}</div>
      </div>
      <div>
        <p className="m-0 mb-1.5 text-[12px] font-medium text-charcoal">Platforms</p>
        <div className="flex flex-wrap gap-2">
          {(['facebook', 'instagram'] as SocialPlatform[]).map((p) => (
            <Chip key={p} active={value.platforms.includes(p)} onClick={() => { const next = flip(value.platforms, p); if (next.length) set('platforms', next); }}>{p === 'facebook' ? 'Facebook' : 'Instagram'}</Chip>
          ))}
        </div>
      </div>
      <div>
        <p className="m-0 mb-1.5 text-[12px] font-medium text-charcoal">Languages</p>
        <div className="flex flex-wrap gap-2">
          {LANGS.map((l) => (
            <Chip key={l.key} active={value.languages.includes(l.key)} onClick={() => { const next = flip(value.languages, l.key); if (next.length) set('languages', next); }} title={l.label}>
              <span className={l.rtl ? 'font-urdu' : undefined}>{l.native}</span>{l.native !== l.label && <span className="text-slate font-normal">· {l.label}</span>}
            </Chip>
          ))}
        </div>
        {review.length > 0 && <p className="m-0 mt-1.5 text-[11.5px] text-warning-text">{review.map((l) => langMeta(l).label).join(', ')}: AI writing is less reliable. Ask a native speaker to check before posting.</p>}
      </div>
      <div className="flex flex-col gap-2.5">
        <label className="flex items-center justify-between gap-3 text-[13px] text-charcoal"><span>Mention the price</span><Toggle checked={value.includePrice} onChange={(v) => set('includePrice', v)} label="Mention the price" /></label>
        <label className="flex items-center justify-between gap-3 text-[13px] text-charcoal"><span>Strong call to action</span><Toggle checked={value.includeCta} onChange={(v) => set('includeCta', v)} label="Strong call to action" /></label>
      </div>
      <Input label="Occasion (optional)" placeholder="e.g. Ramadan, 14 August, Winter vacation" value={value.occasion} maxLength={80} onChange={(e) => set('occasion', e.target.value)} />
      <div className="md:col-span-2">
        <Textarea label="Anything true you want mentioned (optional)" rows={2} maxLength={300} placeholder="e.g. Free delivery in Karachi this week" value={value.customNote} onChange={(e) => set('customNote', e.target.value)} />
        <p className="m-0 mt-1 text-[11.5px] text-slate">The AI only uses real facts: product names, prices and sale dates from Edudeen, plus what you write here.</p>
      </div>
    </div>
  );
}

// ── Text editor ────────────────────────────────────────────────────────────────

const counter = (n: number, max: number) => <span className={clsx('text-[11px] tabular-nums', n > max ? 'text-error font-semibold' : 'text-slate')}>{n}/{max}</span>;

export function TextEditor({ content, active, onActive, onChange, onRegenerate, regenerating, platforms }: {
  content: SocialContent[]; active: string; onActive: (l: string) => void; onChange: (c: SocialContent) => void;
  onRegenerate: (lang: LangKey) => void; regenerating: string | null; platforms: SocialPlatform[];
}) {
  const toast = useToast();
  const c = content.find((x) => x.lang === active) ?? content[0];
  if (!c) return null;
  const meta = langMeta(c.lang);
  const dir = meta.rtl ? 'rtl' : 'ltr';
  const font = meta.rtl ? 'font-urdu' : undefined;
  const set = (k: keyof SocialContent, v: unknown) => onChange({ ...c, [k]: v });
  const copy = async (platform: SocialPlatform) => {
    try { await navigator.clipboard.writeText(captionForCopy(c, platform, FB_HASHTAG_COUNT)); toast.success(`${platform === 'facebook' ? 'Facebook' : 'Instagram'} caption copied.`); }
    catch { toast.error('Copy failed. Select the text and copy it by hand.'); }
  };
  const hashtagsText = c.hashtags.join(' ');
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        {content.map((x) => (
          <Chip key={x.lang} active={x.lang === c.lang} onClick={() => onActive(x.lang)}>
            <span className={langMeta(x.lang).rtl ? 'font-urdu' : undefined}>{langMeta(x.lang).native}</span>
            {(x.nativeReviewRecommended || x.factWarnings.length > 0) && <AlertTriangle size={12} className="text-warning" />}
          </Chip>
        ))}
      </div>
      {c.nativeReviewRecommended && (
        <p className="m-0 rounded-lg border border-warning-border bg-warning-bg px-3 py-2 text-[12.5px] text-warning-text">Please have a native {meta.label} speaker check this text before posting.</p>
      )}
      {c.factWarnings.map((w) => <p key={w} className="m-0 rounded-lg border border-error-border bg-error-bg px-3 py-2 text-[12.5px] text-error">{w}</p>)}
      <div className="grid gap-3 md:grid-cols-2">
        <div>
          <div className="flex items-center justify-between"><span className="text-[12px] font-medium text-charcoal">Headline (on the image)</span>{counter(c.headline.length, 40)}</div>
          <input dir={dir} value={c.headline} maxLength={60} onChange={(e) => set('headline', e.target.value)} className={clsx('mt-1.5 w-full py-[9px] px-3 rounded-md border border-bone text-[14px] outline-none focus:border-brand-orange', font)} />
        </div>
        <div>
          <div className="flex items-center justify-between"><span className="text-[12px] font-medium text-charcoal">Second line (on the image)</span>{counter(c.subline.length, 90)}</div>
          <input dir={dir} value={c.subline} maxLength={120} onChange={(e) => set('subline', e.target.value)} className={clsx('mt-1.5 w-full py-[9px] px-3 rounded-md border border-bone text-[14px] outline-none focus:border-brand-orange', font)} />
        </div>
        {platforms.includes('facebook') && (
          <div>
            <div className="flex items-center justify-between"><span className="text-[12px] font-medium text-charcoal">Facebook caption</span>{counter(c.captionFacebook.length, 2000)}</div>
            <textarea dir={dir} rows={8} value={c.captionFacebook} onChange={(e) => set('captionFacebook', e.target.value)} className={clsx('mt-1.5 w-full py-2 px-3 rounded-md border border-bone text-[13.5px] outline-none focus:border-brand-orange', font)} />
            <Button size="sm" variant="outline" icon={<Copy size={13} />} onClick={() => void copy('facebook')}>Copy for Facebook</Button>
          </div>
        )}
        {platforms.includes('instagram') && (
          <div>
            <div className="flex items-center justify-between"><span className="text-[12px] font-medium text-charcoal">Instagram caption</span>{counter(c.captionInstagram.length + hashtagsText.length + 2, IG_CAPTION_MAX)}</div>
            <textarea dir={dir} rows={8} value={c.captionInstagram} onChange={(e) => set('captionInstagram', e.target.value)} className={clsx('mt-1.5 w-full py-2 px-3 rounded-md border border-bone text-[13.5px] outline-none focus:border-brand-orange', font)} />
            <Button size="sm" variant="outline" icon={<Copy size={13} />} onClick={() => void copy('instagram')}>Copy for Instagram</Button>
          </div>
        )}
        <div className="md:col-span-2">
          <div className="flex items-center justify-between"><span className="text-[12px] font-medium text-charcoal">Hashtags (space separated)</span>{counter(c.hashtags.length, IG_HASHTAG_MAX)}</div>
          <input value={hashtagsText} onChange={(e) => set('hashtags', e.target.value.split(/\s+/).filter(Boolean).map((t) => (t.startsWith('#') ? t : `#${t}`)))}
            className={clsx('mt-1.5 w-full py-[9px] px-3 rounded-md border border-bone text-[13px] outline-none focus:border-brand-orange', font)} />
          <p className="m-0 mt-1 text-[11.5px] text-slate">Facebook copy uses the first {FB_HASHTAG_COUNT}; Instagram uses all.</p>
        </div>
        <Input label="Button text (on the image)" dir={dir} value={c.cta} maxLength={40} onChange={(e) => set('cta', e.target.value)} className={font} />
        <Input label="Alt text (for screen readers)" dir={dir} value={c.altText} maxLength={300} onChange={(e) => set('altText', e.target.value)} className={font} />
      </div>
      <div>
        <Button size="sm" variant="ghost" icon={regenerating === c.lang ? <RefreshCw size={13} className="animate-spin" /> : <Sparkles size={13} />} disabled={!!regenerating} onClick={() => onRegenerate(c.lang)}>
          Write {meta.label} again
        </Button>
      </div>
    </div>
  );
}

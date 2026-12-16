import { clsx } from 'clsx';
import { Check, RotateCcw } from 'lucide-react';
import {
  BRAND_PRESETS, DEFAULT_BRAND, EDUDEEN_BRAND_PRIMARY, STORE_LAYOUTS, brandColorError, isHex, onColor, type BrandScope, type StoreBrand, type StoreLayout,
} from '@/utils/storeBrand';

/** Why the current choice cannot be saved (custom colour only); null = fine. Used by the page to block Save / Publish. */
export function brandError(b: StoreBrand): string | null {
  if (b.preset !== 'custom') return null;
  const e = brandColorError(b.primary ?? '');
  if (e) return e;
  if (b.accent && !isHex(b.accent)) return 'The second colour must look like #CCB000.';
  return null;
}

function ColorInput({ label, value, onChange, error, optional }: {
  label: string; value: string; onChange: (v: string) => void; error?: string | null; optional?: boolean;
}) {
  const valid = isHex(value);
  return (
    <div>
      <label className="text-[12.5px] font-semibold text-charcoal block mb-1.5">
        {label}{optional && <span className="font-normal text-slate"> (optional)</span>}
      </label>
      <div className="flex items-center gap-2">
        <input
          type="color" aria-label={`${label} picker`} value={valid ? value : '#2f6aa8'}
          onChange={e => onChange(e.target.value)}
          className="size-11 rounded-lg border border-bone bg-white p-1 cursor-pointer"
        />
        <input
          type="text" inputMode="text" spellCheck={false} maxLength={7} value={value} placeholder="#2F6AA8"
          aria-label={`${label} hex code`} aria-invalid={!!error} aria-describedby={error ? `${label}-err` : undefined}
          onChange={e => onChange(e.target.value.trim())}
          className={clsx('w-32 min-h-[44px] rounded-lg border px-3 text-[14px] font-mono outline-none', error ? 'border-error' : 'border-bone focus:border-brand-royal')}
        />
      </div>
      {error && <p id={`${label}-err`} role="alert" className="text-[12px] text-error mt-1">{error}</p>}
    </div>
  );
}

/**
 * "Theme & buttons": the colour of the buyer-facing store page. Ready-made themes (logo-matched Edudeen colours first), the
 * seller's own colour, and a scope switch: the whole store theme, or buttons only. Controlled; the page saves it with the draft.
 */
export function StoreThemeCard({ value, onChange }: { value: StoreBrand; onChange: (b: StoreBrand) => void }) {
  const pick = (id: string) => {
    if (id === 'default') return onChange({ ...DEFAULT_BRAND, scope: value.scope, layout: value.layout });
    if (id === 'custom') {
      const base = BRAND_PRESETS.find(p => p.id === value.preset);
      return onChange({ layout: value.layout, preset: 'custom', primary: value.primary ?? base?.primary ?? '#2f6aa8', accent: value.accent ?? base?.accent ?? null, scope: value.scope });
    }
    const p = BRAND_PRESETS.find(x => x.id === id);
    if (p) onChange({ layout: value.layout, preset: p.id, primary: p.primary.toLowerCase(), accent: p.accent.toLowerCase(), scope: value.scope });
  };
  const setScope = (scope: BrandScope) => onChange({ ...value, scope });

  const cards = [
    { id: 'default', label: 'Edudeen default', primary: EDUDEEN_BRAND_PRIMARY },
    ...BRAND_PRESETS.map(p => ({ id: p.id, label: p.label, primary: p.primary })),
  ];
  const isCustom = value.preset === 'custom';

  return (
    <div className="flex flex-col gap-5">
      <div role="radiogroup" aria-label="Store theme" className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
        {cards.map(c => {
          const on = value.preset === c.id || (c.id === 'default' && !value.preset);
          return (
            <button key={c.id} type="button" role="radio" aria-checked={on} onClick={() => pick(c.id)}
              className={clsx('relative text-start rounded-xl border p-3 min-h-[44px] cursor-pointer bg-white transition-colors', on ? 'border-brand-royal ring-2 ring-brand-royal/25' : 'border-bone hover:border-slate')}>
              {on && <span className="absolute top-2 end-2 size-5 rounded-full bg-brand-royal text-white flex items-center justify-center"><Check size={12} aria-hidden /></span>}
              <span className="flex items-center gap-1.5 mb-2">
                <span className="size-4 rounded-full border border-black/10" style={{ background: c.primary }} aria-hidden />
                <span className="text-[13px] font-semibold text-carbon">{c.label}</span>
              </span>
              <span className="inline-block px-2.5 py-1 rounded-md text-[12px] font-semibold" style={{ background: c.primary, color: onColor(c.primary) }}>Add to cart</span>
            </button>
          );
        })}
        <button type="button" role="radio" aria-checked={isCustom} onClick={() => pick('custom')}
          className={clsx('relative text-start rounded-xl border p-3 min-h-[44px] cursor-pointer bg-white transition-colors', isCustom ? 'border-brand-royal ring-2 ring-brand-royal/25' : 'border-bone hover:border-slate')}>
          {isCustom && <span className="absolute top-2 end-2 size-5 rounded-full bg-brand-royal text-white flex items-center justify-center"><Check size={12} aria-hidden /></span>}
          <span className="flex items-center gap-1.5 mb-2">
            <span className="size-4 rounded-full border border-black/10" style={{ background: 'conic-gradient(#d33, #e90, #cb0, #2a6, #27c, #63b, #d33)' }} aria-hidden />
            <span className="text-[13px] font-semibold text-carbon">My own colour</span>
          </span>
          <span className="text-[12px] text-slate">Pick any colour</span>
        </button>
      </div>

      {isCustom && (
        <div className="rounded-xl border border-bone bg-cream/40 p-4 flex flex-col gap-4">
          <ColorInput label="Main colour" value={value.primary ?? ''} error={brandColorError(value.primary ?? '')}
            onChange={v => onChange({ ...value, primary: v })} />
          <ColorInput label="Second colour" optional value={value.accent ?? ''} error={value.accent && !isHex(value.accent) ? 'The second colour must look like #CCB000.' : null}
            onChange={v => onChange({ ...value, accent: v || null })} />
          <p className="text-[12px] text-slate m-0">Button text turns black or white by itself so it stays easy to read. Very light colours are not allowed because they cannot be read on a white page.</p>
        </div>
      )}

      <div role="radiogroup" aria-label="Where the colour is used" className="grid sm:grid-cols-2 gap-2.5">
        {([
          ['all', 'Whole store theme', 'Buttons, links, tabs, chips, badges and the default banner use your colour.'],
          ['buttons', 'Buttons only', 'Only the buttons use your colour. The rest keeps Edudeen colours.'],
        ] as const).map(([id, title, text]) => (
          <button key={id} type="button" role="radio" aria-checked={value.scope === id} onClick={() => setScope(id)}
            className={clsx('text-start rounded-xl border p-3 min-h-[44px] cursor-pointer bg-white', value.scope === id ? 'border-brand-royal ring-2 ring-brand-royal/25' : 'border-bone hover:border-slate')}>
            <span className="block text-[13px] font-semibold text-carbon">{title}</span>
            <span className="block text-[12px] text-slate mt-0.5">{text}</span>
          </button>
        ))}
      </div>

      {value.preset !== 'default' && (
        <button type="button" onClick={() => pick('default')}
          className="self-start inline-flex items-center gap-1.5 min-h-[44px] px-1 text-[13px] font-semibold text-brand-royal bg-transparent border-none cursor-pointer underline">
          <RotateCcw size={13} aria-hidden /> Reset to Edudeen theme
        </button>
      )}
    </div>
  );
}

/** A small wireframe of each header layout (banner = tinted bar, info = grey blocks) so the choice is visible at a glance. */
function LayoutWire({ id, color }: { id: StoreLayout; color: string }) {
  const banner = (h: string) => <span className={`block w-full rounded-t-md ${h}`} style={{ background: color, opacity: 0.85 }} />;
  const dot = (cls: string) => <span className={`block rounded-full bg-slate/50 ${cls}`} />;
  const line = (w: string, dark = false) => <span className={`block h-1.5 rounded-full ${w} ${dark ? 'bg-carbon/70' : 'bg-slate/30'}`} />;
  const btn = <span className="block h-3 w-8 rounded" style={{ background: color }} />;
  return (
    <span aria-hidden className="block rounded-md border border-bone bg-white overflow-hidden">
      {id === 'classic' && (
        <span className="relative block h-[70px]" style={{ background: color, opacity: 0.9 }}>
          <span className="absolute bottom-2 start-2 end-2 flex items-center gap-1.5">
            <span className="size-6 rounded bg-white/90" />
            <span className="flex-1 flex flex-col gap-1"><span className="block h-1.5 w-16 rounded-full bg-white" /><span className="block h-1 w-10 rounded-full bg-white/60" /></span>
            <span className="block h-3 w-8 rounded bg-white/90" />
          </span>
        </span>
      )}
      {id === 'below' && (
        <>
          {banner('h-8')}
          <span className="flex items-end gap-1.5 px-2 pb-2 -mt-3">
            <span className="size-7 rounded-lg bg-white border border-bone shadow-sm" />
            <span className="flex-1 flex flex-col gap-1 pb-0.5">{line('w-16', true)}{line('w-10')}</span>
            {btn}
          </span>
        </>
      )}
      {id === 'centered' && (
        <>
          {banner('h-8')}
          <span className="flex flex-col items-center gap-1 pb-2 -mt-3">
            <span className="size-7 rounded-full bg-white border border-bone shadow-sm" />
            {line('w-16', true)}{line('w-10')}
          </span>
        </>
      )}
      {id === 'bar' && (
        <>
          {banner('h-4')}
          <span className="flex items-center gap-1.5 px-2 py-2">
            {dot('size-5')}
            <span className="flex-1 flex flex-col gap-1">{line('w-14', true)}{line('w-8')}</span>
            {btn}
          </span>
        </>
      )}
      {id === 'card' && (
        <span className="block bg-cream/60">
          {banner('h-8')}
          <span className="mx-2 -mt-3 mb-2 flex items-center gap-1.5 rounded-md bg-white border border-bone shadow p-1.5 relative">
            {dot('size-5')}
            <span className="flex-1 flex flex-col gap-1">{line('w-12', true)}{line('w-8')}</span>
            {btn}
          </span>
        </span>
      )}
    </span>
  );
}

/**
 * "Store layout": how the top of your store page is arranged. Five ready layouts: details over the banner, below it,
 * centred, in a slim bar, or on a floating card. Saved with the same draft as the colour theme.
 */
export function StoreLayoutCard({ value, onChange }: { value: StoreBrand; onChange: (b: StoreBrand) => void }) {
  const color = value.primary && isHex(value.primary) ? value.primary : EDUDEEN_BRAND_PRIMARY;
  return (
    <div role="radiogroup" aria-label="Store layout" className="grid grid-cols-2 lg:grid-cols-3 gap-2.5">
      {STORE_LAYOUTS.map(l => {
        const on = (value.layout ?? 'classic') === l.id;
        return (
          <button key={l.id} type="button" role="radio" aria-checked={on} onClick={() => onChange({ ...value, layout: l.id })}
            className={clsx('relative text-start rounded-xl border p-3 cursor-pointer bg-white transition-colors', on ? 'border-brand-royal ring-2 ring-brand-royal/25' : 'border-bone hover:border-slate')}>
            {on && <span className="absolute top-2 end-2 z-[1] size-5 rounded-full bg-brand-royal text-white flex items-center justify-center"><Check size={12} aria-hidden /></span>}
            <LayoutWire id={l.id} color={color} />
            <span className="block text-[13px] font-semibold text-carbon mt-2">{l.label}</span>
            <span className="block text-[12px] text-slate mt-0.5">{l.text}</span>
          </button>
        );
      })}
    </div>
  );
}
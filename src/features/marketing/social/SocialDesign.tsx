import { useEffect, useMemo, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { Download, FileArchive } from 'lucide-react';
import { Button, Toggle } from '@/components/comman/ui';
import { useToast } from '@/contexts/ToastContext';
import type { SocialContent, SocialDesign as Design, SocialFacts, SocialFormat, SocialTemplate } from '@/api/services/socialPosts';
import { FORMATS, TEMPLATES, formatMeta, langMeta } from './socialConfig';
import { canvasToPng, loadAssets, loadSocialFonts, renderPost, type SocialAssets } from './socialRender';
import { errMsg, imageFileName } from './socialText';
import { buildZip } from './zipStore';
import { Chip } from './SocialCreateParts';

const saveBlob = (blob: Blob, name: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};

export function SocialDesign({ facts, content, design, onDesign, activeLang, onActiveLang, brandName, brandLogoUrl, title }: {
  facts: SocialFacts; content: SocialContent[]; design: Design; onDesign: (d: Design) => void;
  activeLang: string; onActiveLang: (l: string) => void; brandName: string; brandLogoUrl: string | null; title: string;
}) {
  const toast = useToast();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const formats = useMemo(() => (design.formats?.length ? design.formats : ['ig_square']) as SocialFormat[], [design.formats]);
  const [pickedFormat, setPreviewFormat] = useState<SocialFormat>(formats[0]);
  // A size that was just removed from the list falls back to the first one still chosen.
  const previewFormat = formats.includes(pickedFormat) ? pickedFormat : formats[0];
  const [assets, setAssets] = useState<SocialAssets | null>(null);
  const [busy, setBusy] = useState<'one' | 'zip' | null>(null);
  const options = { showPrice: design.options?.showPrice !== false, showLogo: design.options?.showLogo !== false, showUrl: design.options?.showUrl !== false };
  const siteHost = useMemo(() => {
    try { return new URL(window.location.origin).host.replace(/^www\./, ''); } catch { return 'edudeen.com'; }
  }, []);
  const assetKey = `${facts.products.map((p) => p.image).join('|')}|${brandLogoUrl ?? ''}`;

  useEffect(() => {
    let alive = true;
    void Promise.all([loadSocialFonts(), loadAssets(facts, brandLogoUrl)]).then(([, a]) => { if (alive) setAssets(a); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reload only when the pictures change
  }, [assetKey]);

  const inputFor = (lang: string, fmt: SocialFormat) => {
    const c = content.find((x) => x.lang === lang) ?? content[0];
    const f = formatMeta(fmt);
    return {
      template: design.template, w: f.w, h: f.h, lang: c?.lang ?? 'en', headline: c?.headline ?? '', subline: c?.subline ?? '', cta: c?.cta ?? '',
      facts, assets: assets!, options, brandName, siteHost,
    };
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !assets || !content.length) return;
    const f = formatMeta(previewFormat);
    canvas.width = f.w; canvas.height = f.h;
    const ctx = canvas.getContext('2d');
    if (ctx) renderPost(ctx, inputFor(activeLang, previewFormat));
  });

  const draw = async (lang: string, fmt: SocialFormat): Promise<Blob> => {
    const f = formatMeta(fmt);
    const canvas = document.createElement('canvas');
    canvas.width = f.w; canvas.height = f.h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Your browser cannot draw images.');
    renderPost(ctx, inputFor(lang, fmt));
    return canvasToPng(canvas);
  };

  const downloadOne = async () => {
    setBusy('one');
    try { saveBlob(await draw(activeLang, previewFormat), imageFileName(title, activeLang, previewFormat)); }
    catch (e) { toast.error(errMsg(e, 'Download failed.')); } finally { setBusy(null); }
  };

  const downloadAll = async () => {
    setBusy('zip');
    try {
      const entries = [];
      for (const c of content) {
        for (const fmt of formats) {
          const blob = await draw(c.lang, fmt);
          entries.push({ name: imageFileName(title, c.lang, fmt), data: new Uint8Array(await blob.arrayBuffer()) });
        }
      }
      const zip = buildZip(entries);
      saveBlob(new Blob([zip as BlobPart], { type: 'application/zip' }), imageFileName(title, 'all', 'images').replace(/\.png$/, '.zip'));
      toast.success(`${entries.length} images downloaded.`);
    } catch (e) { toast.error(errMsg(e, 'Download failed.')); } finally { setBusy(null); }
  };

  const setTemplate = (t: SocialTemplate) => onDesign({ ...design, template: t });
  const toggleFormat = (k: SocialFormat) => {
    const next = formats.includes(k) ? formats.filter((x) => x !== k) : [...formats, k];
    if (next.length) onDesign({ ...design, formats: next });
  };
  const setOpt = (k: keyof typeof options, v: boolean) => onDesign({ ...design, options: { ...design.options, [k]: v } });

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <div className="flex flex-col gap-4 min-w-0">
        <div>
          <p className="m-0 mb-1.5 text-[12px] font-medium text-charcoal">Template</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {TEMPLATES.map((t) => (
              <button key={t.key} type="button" onClick={() => setTemplate(t.key)} aria-pressed={design.template === t.key}
                className={clsx('rounded-xl border px-3 py-2 text-left cursor-pointer transition', design.template === t.key ? 'border-brand-orange bg-brand-pale-orange' : 'border-bone bg-white hover:border-border-hover')}>
                <span className="block text-[13px] font-semibold text-carbon">{t.label}</span>
                <span className="block text-[11.5px] text-slate leading-snug">{t.hint}</span>
              </button>
            ))}
          </div>
        </div>
        <div>
          <p className="m-0 mb-1.5 text-[12px] font-medium text-charcoal">Sizes to download</p>
          <div className="flex flex-wrap gap-2">
            {FORMATS.map((f) => <Chip key={f.key} active={formats.includes(f.key)} onClick={() => toggleFormat(f.key)}>{f.label} <span className="text-slate font-normal">{f.w}×{f.h}</span></Chip>)}
          </div>
        </div>
        <div className="flex flex-col gap-2.5">
          <label className="flex items-center justify-between gap-3 text-[13px] text-charcoal"><span>Show price</span><Toggle checked={options.showPrice} onChange={(v) => setOpt('showPrice', v)} label="Show price" /></label>
          <label className="flex items-center justify-between gap-3 text-[13px] text-charcoal"><span>Show logo</span><Toggle checked={options.showLogo} onChange={(v) => setOpt('showLogo', v)} label="Show logo" /></label>
          <label className="flex items-center justify-between gap-3 text-[13px] text-charcoal"><span>Show website address</span><Toggle checked={options.showUrl} onChange={(v) => setOpt('showUrl', v)} label="Show website address" /></label>
        </div>
        {assets && assets.missing > 0 && (
          <p className="m-0 rounded-lg border border-warning-border bg-warning-bg px-3 py-2 text-[12.5px] text-warning-text">
            {assets.missing} picture{assets.missing === 1 ? '' : 's'} could not be used in the design (its website blocks it). A placeholder is shown instead.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <Button icon={<Download size={14} />} loading={busy === 'one'} disabled={!!busy || !assets} onClick={() => void downloadOne()}>Download this image</Button>
          <Button variant="outline" icon={<FileArchive size={14} />} loading={busy === 'zip'} disabled={!!busy || !assets} onClick={() => void downloadAll()}>
            Download all ({content.length * formats.length})
          </Button>
        </div>
        <p className="m-0 text-[11.5px] text-slate">All = every language × every chosen size, in one .zip file.</p>
      </div>

      <div className="min-w-0 flex flex-col gap-2">
        <div className="flex flex-wrap gap-1.5">
          {content.map((c) => <Chip key={c.lang} active={c.lang === activeLang} onClick={() => onActiveLang(c.lang)}><span className={langMeta(c.lang).rtl ? 'font-urdu' : undefined}>{langMeta(c.lang).native}</span></Chip>)}
        </div>
        <div className="flex flex-wrap gap-1.5">
          {formats.map((k) => <Chip key={k} active={k === previewFormat} onClick={() => setPreviewFormat(k)}>{formatMeta(k).label}</Chip>)}
        </div>
        <div className="rounded-2xl border border-bone bg-cream p-3 flex justify-center">
          {assets
            ? <canvas ref={canvasRef} className="max-w-full h-auto rounded-lg shadow-sm" style={{ maxHeight: 640, width: formatMeta(previewFormat).h > formatMeta(previewFormat).w ? 'auto' : '100%' }} aria-label="Post preview" />
            : <div className="w-full aspect-square rounded-lg bg-bone animate-pulse" />}
        </div>
      </div>
    </div>
  );
}

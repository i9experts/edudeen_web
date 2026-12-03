import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown, ArrowUp, Box, Crosshair, ExternalLink, FileAudio, HelpCircle, ImagePlus, Loader2, Plus, Save, Tag, Trash2, Upload, Video, Wand2,
} from 'lucide-react';
import { Button, Input, Textarea } from '@/components/comman/ui';
import { ProgressBar } from '@/components/comman/ui/ProgressBar';
import { useToast } from '@/contexts/ToastContext';
import {
  apiAdminArSavePages, apiAdminArSetTargets, apiAdminArUpload, pagesSignature,
  type AdminArProject, type ArAssetKind, type ArItem, type ArPage,
} from '@/api/services/ar';
import { Section } from '@/features/ar/ArShared';

const msg = (e: unknown, d: string) => (e instanceof Error ? e.message : d);
const rid = (p: string) => `${p}_${Math.random().toString(36).slice(2, 10)}`;
/** Page images are compiled at this size at most: plenty for tracking and much faster. */
const COMPILE_MAX_PX = 1000;
/** MindAR's compiler, served from public/ar-vendor (not bundled: it is large and only this page needs it). */
const MINDAR_COMPILER_URL = '/ar-vendor/mindar-1.2.5/mindar-image.prod.js';

type ItemType = ArItem['type'];
const ITEM_META: Record<ItemType, { label: string; Icon: typeof Box; hint: string }> = {
  model: { label: '3D model', Icon: Box, hint: 'A .glb file (up to 25 MB). It stands on the page; click the page to place it.' },
  video: { label: 'Video', Icon: Video, hint: 'An mp4 or webm (up to 60 MB). It plays flat on the page.' },
  audio: { label: 'Audio', Icon: FileAudio, hint: 'mp3 or m4a narration. Readers get a Listen button.' },
  label: { label: 'Label', Icon: Tag, hint: 'Text on the page, with an optional arrow to a point.' },
  quiz: { label: 'Quiz', Icon: HelpCircle, hint: 'Up to 10 questions with 2 to 4 answers each.' },
};

function newItem(type: ItemType): ArItem {
  const id = rid('item');
  switch (type) {
    case 'model': return { id, type, name: '', url: '', u: 0.5, v: 0.5, z: 0.02, scale: 0.4, rotX: 0, rotY: 0, rotZ: 0, animate: true, spin: false };
    case 'video': return { id, type, name: '', url: '', u: 0.5, v: 0.5, w: 0.8, aspect: 0.5625, loop: true };
    case 'audio': return { id, type, name: '', url: '', title: 'Listen', titleUr: 'سنیں', autoplay: false };
    case 'label': return { id, type, name: '', text: '', textUr: '', u: 0.3, v: 0.2, tu: null, tv: null, size: 0.05, color: '#1E3A8A', bg: '#FFFFFF' };
    case 'quiz': return { id, type, name: '', title: 'Quick quiz', questions: [{ q: '', options: ['', ''], answer: 0 }] };
  }
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('A page image could not be loaded for compiling'));
    img.src = url;
  });
}
function downscale(img: HTMLImageElement): HTMLCanvasElement {
  const k = Math.min(1, COMPILE_MAX_PX / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement('canvas');
  c.width = Math.round(img.naturalWidth * k);
  c.height = Math.round(img.naturalHeight * k);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return c;
}

interface MindCompiler {
  compileImageTargets: (images: HTMLCanvasElement[], progress: (pct: number) => void) => Promise<{ trackingData?: { points?: unknown[] }[]; matchingData?: { maximaPoints?: unknown[]; minimaPoints?: unknown[] }[] }[]>;
  exportData: () => Uint8Array | ArrayBuffer;
}

/** Loads MindAR's compiler with a module script tag (it registers itself on window.MINDAR.IMAGE). */
function loadMindarCompiler(): Promise<new () => MindCompiler> {
  type W = { MINDAR?: { IMAGE?: { Compiler?: new () => MindCompiler } } };
  const ready = () => (window as unknown as W).MINDAR?.IMAGE?.Compiler;
  const have = ready();
  if (have) return Promise.resolve(have);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.type = 'module';
    s.src = MINDAR_COMPILER_URL;
    s.onload = () => { const C = ready(); if (C) resolve(C); else reject(new Error('The AR engine did not load')); };
    s.onerror = () => reject(new Error('The AR engine could not be downloaded'));
    document.head.append(s);
  });
}

/**
 * How well a phone will recognise the page: from the features MindAR found. Busy pictures score high; plain text,
 * empty backgrounds and repeating patterns score low.
 */
function trackingScore(d: { trackingData?: { points?: unknown[] }[]; matchingData?: { maximaPoints?: unknown[]; minimaPoints?: unknown[] }[] }): number {
  const match = (d.matchingData ?? []).reduce((s, m) => s + (m.maximaPoints?.length ?? 0) + (m.minimaPoints?.length ?? 0), 0);
  const track = (d.trackingData ?? []).reduce((s, t) => s + (t.points?.length ?? 0), 0);
  return Math.max(0, Math.min(100, Math.round(Math.min(match / 8, 60) + Math.min(track / 2, 40))));
}

export default function ArBuilder({ project, canManage, onSaved }: { project: AdminArProject; canManage: boolean; onSaved: (p: AdminArProject) => void }) {
  const toast = useToast();
  const [pages, setPages] = useState<ArPage[]>(project.pages);
  const [version, setVersion] = useState(project.contentVersion);
  const [sel, setSel] = useState(0);
  const [itemId, setItemId] = useState<string | null>(null);
  const [pickTarget, setPickTarget] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState('');
  const [compile, setCompile] = useState<{ pct: number; step: string } | null>(null);

  // A newer saved version (our own save, or a reload) replaces the local copy unless there are unsaved edits.
  const [syncedVersion, setSyncedVersion] = useState(project.contentVersion);
  if (project.contentVersion !== syncedVersion && !dirty) {
    setSyncedVersion(project.contentVersion);
    setPages(project.pages);
    setVersion(project.contentVersion);
  }
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => { if (dirty) e.preventDefault(); };
    addEventListener('beforeunload', warn);
    return () => removeEventListener('beforeunload', warn);
  }, [dirty]);

  const page = pages[sel] as ArPage | undefined;
  const item = page?.items.find(i => i.id === itemId) ?? null;
  const scores = project.targets?.scores ?? {};
  const savedSignature = pagesSignature(project.pages);
  const targetsFresh = !!project.targets && project.targets.signature === savedSignature && !dirty;

  const change = (fn: (ps: ArPage[]) => ArPage[]) => { setPages(ps => fn(ps)); setDirty(true); };
  const updatePage = (patch: Partial<ArPage>) => change(ps => ps.map((p, i) => (i === sel ? { ...p, ...patch } : p)));
  const updateItem = (patch: Partial<ArItem>) => change(ps => ps.map((p, i) => (i === sel ? { ...p, items: p.items.map(it => (it.id === itemId ? { ...it, ...patch } as ArItem : it)) } : p)));

  const upload = async (kind: ArAssetKind, file: File, tag: string) => {
    setUploading(tag);
    try { return (await apiAdminArUpload(project._id, kind, file)).data; } finally { setUploading(''); }
  };

  const addPages = async (files: FileList | null) => {
    if (!files?.length) return;
    const added: ArPage[] = [];
    for (const f of Array.from(files)) {
      try {
        const r = await upload('image', f, `Uploading ${f.name}…`);
        added.push({ id: rid('page'), name: f.name.replace(/\.[^.]+$/, '').slice(0, 80), imageUrl: r.url, width: r.width ?? 1000, height: r.height ?? 1400, items: [] });
      } catch (e) { toast.error(`${f.name}: ${msg(e, 'upload failed')}`); }
    }
    if (added.length) { change(ps => [...ps, ...added]); setSel(pages.length); setItemId(null); }
  };

  const save = async () => {
    setSaving(true);
    try {
      const r = await apiAdminArSavePages(project._id, pages, version);
      setDirty(false);
      setVersion(r.data.contentVersion);
      onSaved(r.data);
      toast.success('Saved');
      return r.data;
    } catch (e) { toast.error(msg(e, 'Could not save')); return null; } finally { setSaving(false); }
  };

  const compileTargets = async () => {
    let saved = project;
    if (dirty) { const r = await save(); if (!r) return; saved = r; }
    if (!saved.pages.length) { toast.error('Add page images first'); return; }
    setCompile({ pct: 0, step: 'Loading the AR engine…' });
    try {
      const Compiler = await loadMindarCompiler();
      setCompile({ pct: 2, step: 'Loading page images…' });
      const images = (await Promise.all(saved.pages.map(p => loadImage(p.imageUrl)))).map(downscale);
      const compiler = new Compiler();
      const data = await compiler.compileImageTargets(images, pct => setCompile({ pct: Math.min(95, Math.round(pct)), step: 'Finding what makes each page recognisable…' }));
      const buf = compiler.exportData();
      setCompile({ pct: 96, step: 'Uploading…' });
      const blob = new Blob([buf instanceof Uint8Array ? buf.slice() : new Uint8Array(buf)], { type: 'application/octet-stream' });
      const up = await apiAdminArUpload(project._id, 'targets', blob, 'targets.mind');
      const sc: Record<string, number> = {};
      saved.pages.forEach((p, i) => { sc[p.id] = trackingScore(data[i] ?? {}); });
      const r = await apiAdminArSetTargets(project._id, { url: up.data.url, signature: pagesSignature(saved.pages), scores: sc });
      onSaved(r.data);
      const weak = saved.pages.filter(p => sc[p.id] < 35).length;
      toast.success(weak ? `Compiled. ${weak} page(s) may be hard to recognise: see the scores.` : 'Compiled. All pages should be easy to recognise.');
    } catch (e) {
      toast.error(msg(e, 'Compiling failed'));
    } finally { setCompile(null); }
  };

  const onPageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!item || !canManage) return;
    const r = e.currentTarget.getBoundingClientRect();
    const u = Math.round(((e.clientX - r.left) / r.width) * 1000) / 1000;
    const v = Math.round(((e.clientY - r.top) / r.height) * 1000) / 1000;
    if (pickTarget && item.type === 'label') { updateItem({ tu: u, tv: v }); setPickTarget(false); return; }
    if ('u' in item) updateItem({ u, v });
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-bone bg-white px-4 py-3">
        <span className="text-[13px] text-charcoal flex-1 min-w-[200px]">
          {pages.length} page(s) · {dirty ? <strong className="text-warning-text">Unsaved changes</strong> : 'Saved'}
          {' · '}{targetsFresh ? <span className="text-success font-semibold">Targets up to date</span> : <span className="text-warning-text font-semibold">Targets need compiling</span>}
        </span>
        <a href={project.previewUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-[13px] font-semibold text-brand-royal no-underline"><ExternalLink size={13} />Preview</a>
        {canManage && <Button size="sm" variant="outline" icon={<Save size={13} />} loading={saving} disabled={!dirty} onClick={() => { void save(); }}>Save</Button>}
        {canManage && <Button size="sm" icon={<Wand2 size={13} />} disabled={!!compile || !pages.length} onClick={() => { void compileTargets(); }}>Compile targets</Button>}
      </div>
      {compile && (
        <div className="rounded-xl border border-bone bg-white px-4 py-3">
          <div className="flex justify-between text-[12.5px] text-slate mb-1.5"><span>{compile.step}</span><span>{compile.pct}%</span></div>
          <ProgressBar value={compile.pct} color="blue" />
          <p className="m-0 mt-1.5 text-[12px] text-slate">Keep this tab open. About 5 to 15 seconds per page.</p>
        </div>
      )}
      {uploading && <p className="m-0 text-[12.5px] text-slate flex items-center gap-1.5"><Loader2 size={13} className="animate-spin" />{uploading}</p>}

      <div className="grid gap-4 lg:grid-cols-[220px_minmax(0,1fr)_340px]">
        {/* Pages */}
        <Section title="Pages">
          <ul className="m-0 p-0 list-none flex flex-col gap-2 max-h-[640px] overflow-auto">
            {pages.map((p, i) => {
              const s = scores[p.id];
              return (
                <li key={p.id}>
                  <button type="button" onClick={() => { setSel(i); setItemId(null); setPickTarget(false); }}
                    className={`w-full text-start flex gap-2 items-center rounded-lg border p-1.5 cursor-pointer bg-white ${i === sel ? 'border-brand-royal ring-1 ring-brand-royal' : 'border-bone'}`}>
                    <img src={p.imageUrl} alt="" className="w-10 h-14 object-cover rounded" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-[12.5px] font-semibold text-carbon truncate">{i + 1}. {p.name}</span>
                      <span className="block text-[11.5px] text-slate">{p.items.length} item(s)</span>
                      {targetsFresh && s !== undefined && (
                        <span className={`block text-[11px] font-semibold ${s >= 60 ? 'text-success' : s >= 35 ? 'text-warning-text' : 'text-error'}`}>Tracking {s}/100</span>
                      )}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
          {canManage && (
            <label className="mt-3 flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-bone px-3 py-2.5 text-[13px] font-semibold text-brand-royal cursor-pointer hover:bg-cream">
              <ImagePlus size={14} />Add page images
              <input type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={e => { void addPages(e.target.files); e.target.value = ''; }} />
            </label>
          )}
          <p className="m-0 mt-2 text-[11.5px] text-slate">Use the exact artwork that will be printed (jpg/png, up to 10 MB). Tracking: 60+ good, 35 to 59 fair, under 35 weak.</p>
        </Section>

        {/* Page canvas */}
        <Section title={page ? page.name : 'No page'} actions={page && canManage ? (
          <div className="flex gap-1">
            <Button size="xs" variant="ghost" aria-label="Move page up" disabled={sel === 0} onClick={() => { change(ps => { const a = [...ps]; [a[sel - 1], a[sel]] = [a[sel], a[sel - 1]]; return a; }); setSel(sel - 1); }}><ArrowUp size={13} /></Button>
            <Button size="xs" variant="ghost" aria-label="Move page down" disabled={sel === pages.length - 1} onClick={() => { change(ps => { const a = [...ps]; [a[sel + 1], a[sel]] = [a[sel], a[sel + 1]]; return a; }); setSel(sel + 1); }}><ArrowDown size={13} /></Button>
            <Button size="xs" variant="ghost" aria-label="Delete page" onClick={() => { if (window.confirm(`Delete "${page.name}" and its items?`)) { change(ps => ps.filter((_, i) => i !== sel)); setSel(Math.max(0, sel - 1)); setItemId(null); } }}><Trash2 size={13} /></Button>
          </div>
        ) : null}>
          {!page ? <p className="m-0 text-[13px] text-slate">Add the page images that will have AR.</p> : (
            <div className="flex flex-col gap-3">
              {canManage && <Input label="Page name" value={page.name} onChange={e => updatePage({ name: e.target.value })} maxLength={80} />}
              <p className="m-0 text-[12px] text-slate">
                {pickTarget ? 'Click the point the arrow should point to.' : item && 'u' in item ? 'Click the page to move the selected item.' : 'Select an item to place it.'}
              </p>
              <div role="presentation" onClick={onPageClick} className={`relative w-full select-none rounded-lg overflow-hidden border border-bone ${item && canManage ? 'cursor-crosshair' : ''}`}
                style={{ aspectRatio: `${page.width} / ${page.height}` }}>
                <img src={page.imageUrl} alt={page.name} className="absolute inset-0 w-full h-full object-cover pointer-events-none" draggable={false} />
                <svg className="absolute inset-0 w-full h-full pointer-events-none" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
                  {page.items.map(it => it.type === 'label' && it.tu !== null && it.tv !== null ? (
                    <line key={it.id} x1={it.u * 100} y1={it.v * 100} x2={it.tu * 100} y2={(it.tv ?? 0) * 100} stroke={it.color} strokeWidth={0.5} vectorEffect="non-scaling-stroke" />
                  ) : null)}
                </svg>
                {page.items.map(it => {
                  if (!('u' in it)) return null;
                  const M = ITEM_META[it.type];
                  const on = it.id === itemId;
                  return (
                    <button key={it.id} type="button" onClick={e => { e.stopPropagation(); setItemId(it.id); setPickTarget(false); }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold cursor-pointer shadow ${on ? 'bg-brand-royal text-white border-brand-royal' : 'bg-white text-carbon border-bone'}`}
                      style={{ left: `${it.u * 100}%`, top: `${it.v * 100}%` }}>
                      <M.Icon size={11} />{it.type === 'label' ? (it.text || it.textUr || 'Label').slice(0, 18) : it.name || M.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </Section>

        {/* Items */}
        <Section title="On this page">
          {!page ? null : (
            <div className="flex flex-col gap-3">
              <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
                {page.items.map(it => {
                  const M = ITEM_META[it.type];
                  return (
                    <li key={it.id}>
                      <button type="button" onClick={() => { setItemId(it.id); setPickTarget(false); }}
                        className={`w-full text-start flex items-center gap-2 rounded-lg border px-2.5 py-2 text-[12.5px] cursor-pointer bg-white ${it.id === itemId ? 'border-brand-royal ring-1 ring-brand-royal' : 'border-bone'}`}>
                        <M.Icon size={14} className="text-slate shrink-0" />
                        <span className="truncate flex-1 text-carbon font-semibold">{it.name || (it.type === 'label' ? it.text || it.textUr : it.type === 'quiz' ? it.title : M.label)}</span>
                        {'url' in it && !it.url && <span className="text-error text-[11px]">no file</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
              {canManage && (
                <div className="flex flex-wrap gap-1.5">
                  {(Object.keys(ITEM_META) as ItemType[]).map(t => {
                    const M = ITEM_META[t];
                    return (
                      <Button key={t} size="xs" variant="outline" icon={<Plus size={11} />} onClick={() => {
                        const it = newItem(t);
                        change(ps => ps.map((p, i) => (i === sel ? { ...p, items: [...p.items, it] } : p)));
                        setItemId(it.id);
                      }}>{M.label}</Button>
                    );
                  })}
                </div>
              )}
              {item && (
                <ItemEditor
                  key={item.id} item={item} canManage={canManage} busy={!!uploading} pickTarget={pickTarget}
                  onPickTarget={() => setPickTarget(v => !v)}
                  onChange={updateItem}
                  onUpload={async (kind, file) => upload(kind, file, `Uploading ${file.name}…`)}
                  onDelete={() => { change(ps => ps.map((p, i) => (i === sel ? { ...p, items: p.items.filter(x => x.id !== item.id) } : p))); setItemId(null); }}
                />
              )}
            </div>
          )}
        </Section>
      </div>
    </div>
  );
}

function Num({ label, value, onChange, step = 0.01, min, max, disabled }: { label: string; value: number; onChange: (n: number) => void; step?: number; min?: number; max?: number; disabled?: boolean }) {
  return <Input label={label} type="number" step={step} min={min} max={max} value={String(value)} disabled={disabled} onChange={e => { const n = Number(e.target.value); if (Number.isFinite(n)) onChange(n); }} />;
}

function Check({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (b: boolean) => void; disabled?: boolean }) {
  return <label className="flex items-center gap-2 text-[13px] text-charcoal"><input type="checkbox" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)} />{label}</label>;
}

function ItemEditor({ item, canManage, busy, pickTarget, onPickTarget, onChange, onUpload, onDelete }: {
  item: ArItem; canManage: boolean; busy: boolean; pickTarget: boolean; onPickTarget: () => void;
  onChange: (patch: Partial<ArItem>) => void; onUpload: (kind: ArAssetKind, file: File) => Promise<{ url: string; width: number | null; height: number | null }>; onDelete: () => void;
}) {
  const toast = useToast();
  const d = !canManage;
  const M = ITEM_META[item.type];
  const fileKind: ArAssetKind | null = item.type === 'model' ? 'model' : item.type === 'video' ? 'video' : item.type === 'audio' ? 'audio' : null;
  const accept = useMemo(() => ({ model: '.glb', video: 'video/mp4,video/webm,video/quicktime', audio: 'audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/ogg' } as Record<string, string>)[item.type] ?? '', [item.type]);
  const fileRef = useRef<HTMLInputElement>(null);

  return (
    <div className="rounded-xl border border-bone bg-cream/40 p-3 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-[13px] font-bold text-carbon"><M.Icon size={14} />{M.label}</span>
        {canManage && <Button size="xs" variant="ghost" icon={<Trash2 size={12} />} onClick={onDelete}>Remove</Button>}
      </div>
      <p className="m-0 text-[11.5px] text-slate">{M.hint}</p>
      <Input label="Name (for your team)" value={item.name} disabled={d} onChange={e => onChange({ name: e.target.value })} maxLength={80} />

      {fileKind && 'url' in item && (
        <div className="flex flex-col gap-1.5">
          {item.url ? <a href={item.url} target="_blank" rel="noreferrer" className="text-[12px] text-brand-royal break-all">{item.url.split('/').pop()}</a> : <span className="text-[12px] text-error">No file yet</span>}
          {canManage && (
            <>
              <Button size="xs" variant="outline" icon={<Upload size={12} />} disabled={busy} onClick={() => fileRef.current?.click()}>{item.url ? 'Replace file' : 'Upload file'}</Button>
              <input ref={fileRef} type="file" accept={accept} className="sr-only" onChange={async e => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (!f) return;
                try {
                  const r = await onUpload(fileKind, f);
                  onChange(item.type === 'video' && r.width && r.height ? { url: r.url, aspect: r.height / r.width } as Partial<ArItem> : { url: r.url });
                } catch (err) { toast.error(msg(err, 'Upload failed')); }
              }} />
            </>
          )}
        </div>
      )}

      {item.type === 'model' && (
        <div className="grid grid-cols-2 gap-2">
          <Num label="Size (page widths)" value={item.scale} min={0.01} max={5} disabled={d} onChange={n => onChange({ scale: n })} />
          <Num label="Height above page" value={item.z} min={0} max={2} disabled={d} onChange={n => onChange({ z: n })} />
          <Num label="Turn X°" value={item.rotX} step={5} disabled={d} onChange={n => onChange({ rotX: n })} />
          <Num label="Turn Y°" value={item.rotY} step={5} disabled={d} onChange={n => onChange({ rotY: n })} />
          <Num label="Turn Z°" value={item.rotZ} step={5} disabled={d} onChange={n => onChange({ rotZ: n })} />
          <div className="flex flex-col justify-end gap-1.5 pb-1">
            <Check label="Play animation" checked={item.animate} disabled={d} onChange={b => onChange({ animate: b })} />
            <Check label="Slowly spin" checked={item.spin} disabled={d} onChange={b => onChange({ spin: b })} />
          </div>
        </div>
      )}
      {item.type === 'video' && (
        <div className="grid grid-cols-2 gap-2">
          <Num label="Width (page widths)" value={item.w} min={0.05} max={2} disabled={d} onChange={n => onChange({ w: n })} />
          <div className="flex items-end pb-2"><Check label="Loop" checked={item.loop} disabled={d} onChange={b => onChange({ loop: b })} /></div>
        </div>
      )}
      {item.type === 'audio' && (
        <div className="flex flex-col gap-2">
          <Input label="Button text (English)" value={item.title} disabled={d} onChange={e => onChange({ title: e.target.value })} maxLength={80} />
          <Input label="Button text (Urdu)" dir="rtl" value={item.titleUr} disabled={d} onChange={e => onChange({ titleUr: e.target.value })} maxLength={80} />
          <Check label="Play as soon as the page is found" checked={item.autoplay} disabled={d} onChange={b => onChange({ autoplay: b })} />
        </div>
      )}
      {item.type === 'label' && (
        <div className="flex flex-col gap-2">
          <Input label="Text (English)" value={item.text} disabled={d} onChange={e => onChange({ text: e.target.value })} maxLength={120} />
          <Input label="Text (Urdu)" dir="rtl" value={item.textUr} disabled={d} onChange={e => onChange({ textUr: e.target.value })} maxLength={120} />
          <div className="grid grid-cols-3 gap-2">
            <Num label="Text size" value={item.size} min={0.02} max={0.2} step={0.005} disabled={d} onChange={n => onChange({ size: n })} />
            <Input label="Text colour" type="color" className="p-1! h-[42px] cursor-pointer" value={item.color} disabled={d} onChange={e => onChange({ color: e.target.value.toUpperCase() })} />
            <Input label="Background" type="color" className="p-1! h-[42px] cursor-pointer" value={item.bg} disabled={d} onChange={e => onChange({ bg: e.target.value.toUpperCase() })} />
          </div>
          {canManage && (
            <div className="flex flex-wrap gap-2">
              <Button size="xs" variant={pickTarget ? 'primary' : 'outline'} icon={<Crosshair size={12} />} onClick={onPickTarget}>{pickTarget ? 'Click the page…' : item.tu !== null ? 'Move arrow point' : 'Add arrow'}</Button>
              {item.tu !== null && <Button size="xs" variant="ghost" onClick={() => onChange({ tu: null, tv: null })}>Remove arrow</Button>}
            </div>
          )}
        </div>
      )}
      {item.type === 'quiz' && <QuizEditor item={item} disabled={d} onChange={onChange} />}
    </div>
  );
}

function QuizEditor({ item, disabled, onChange }: { item: Extract<ArItem, { type: 'quiz' }>; disabled: boolean; onChange: (patch: Partial<ArItem>) => void }) {
  const qs = item.questions;
  const setQ = (i: number, patch: Partial<(typeof qs)[number]>) => onChange({ questions: qs.map((q, j) => (j === i ? { ...q, ...patch } : q)) });
  return (
    <div className="flex flex-col gap-3">
      <Input label="Quiz title" value={item.title} disabled={disabled} onChange={e => onChange({ title: e.target.value })} maxLength={80} />
      {qs.map((q, i) => (
        <div key={i} className="rounded-lg border border-bone bg-white p-2.5 flex flex-col gap-2">
          <Textarea label={`Question ${i + 1}`} rows={2} value={q.q} disabled={disabled} onChange={e => setQ(i, { q: e.target.value })} maxLength={200} />
          {q.options.map((o, k) => (
            <div key={k} className="flex items-center gap-2">
              <input type="radio" name={`ans-${item.id}-${i}`} aria-label={`Answer ${k + 1} is right`} checked={q.answer === k} disabled={disabled} onChange={() => setQ(i, { answer: k })} />
              <Input aria-label={`Answer ${k + 1}`} value={o} disabled={disabled} onChange={e => setQ(i, { options: q.options.map((x, m) => (m === k ? e.target.value : x)) })} maxLength={80} />
              {q.options.length > 2 && !disabled && (
                <button type="button" aria-label="Remove answer" className="bg-transparent border-0 text-slate cursor-pointer" onClick={() => setQ(i, { options: q.options.filter((_, m) => m !== k), answer: q.answer >= k && q.answer > 0 ? q.answer - 1 : q.answer })}><Trash2 size={13} /></button>
              )}
            </div>
          ))}
          {!disabled && (
            <div className="flex gap-3">
              {q.options.length < 4 && <button type="button" className="bg-transparent border-0 p-0 text-[12px] font-semibold text-brand-royal cursor-pointer" onClick={() => setQ(i, { options: [...q.options, ''] })}>Add answer</button>}
              {qs.length > 1 && <button type="button" className="bg-transparent border-0 p-0 text-[12px] font-semibold text-error cursor-pointer" onClick={() => onChange({ questions: qs.filter((_, j) => j !== i) })}>Remove question</button>}
            </div>
          )}
          <span className="text-[11px] text-slate">Tick the right answer.</span>
        </div>
      ))}
      {!disabled && qs.length < 10 && (
        <Button size="xs" variant="outline" icon={<Plus size={11} />} onClick={() => onChange({ questions: [...qs, { q: '', options: ['', ''], answer: 0 }] })}>Add question</Button>
      )}
    </div>
  );
}

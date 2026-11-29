import { useCallback, useEffect, useMemo, useState } from 'react';
import { clsx } from 'clsx';
import { CheckCircle2, Copy, FilePlus2, Library, Pencil, Save, Send, Sparkles, Trash2 } from 'lucide-react';
import { Badge, Button, ConfirmActionModal, Input, Modal, Select } from '@/components/comman/ui';
import { useToast } from '@/contexts/ToastContext';
import {
  socialApi, type GenerateResult, type SocialContent, type SocialDesign as Design, type SocialFacts, type SocialIdea,
  type SocialPlatform, type SocialPost, type SocialScope, type SocialStatus,
} from '@/api/services/socialPosts';
import { langMeta, type LangKey } from './socialConfig';
import { IdeasPanel, OptionsPanel, Section, SubjectPicker, TextEditor, type PickedSubject, type PostOptions } from './SocialCreateParts';
import { errMsg } from './socialText';
import { SocialDesign } from './SocialDesign';

const DEFAULT_OPTIONS: PostOptions = { goal: 'new_arrival', tone: 'friendly', platforms: ['facebook', 'instagram'], languages: ['en', 'ur'], includePrice: true, includeCta: true, occasion: '', customNote: '' };
const DEFAULT_DESIGN: Design = { template: 'premium', formats: ['ig_square', 'ig_portrait', 'fb_feed'], options: { showPrice: true, showLogo: true, showUrl: true } };
const STATUS_TONE: Record<SocialStatus, 'gray' | 'blue' | 'green'> = { draft: 'gray', ready: 'blue', posted: 'green' };
const STATUS_LABEL: Record<SocialStatus, string> = { draft: 'Draft', ready: 'Ready', posted: 'Posted' };

/**
 * Social post builder, shared by super admin Marketing (Edudeen's own pages) and each store's Marketing.
 * Text comes from the AI (only real facts from Edudeen); images are drawn in the browser from branded templates.
 */
export function SocialPostBuilder({ scope, brandName, brandLogoUrl }: { scope: SocialScope; brandName: string; brandLogoUrl: string | null }) {
  const api = useMemo(() => socialApi(scope), [scope]);
  const toast = useToast();
  const [view, setView] = useState<'create' | 'library'>('create');

  // Editor state
  const [postId, setPostId] = useState<string | null>(null);
  const [status, setStatus] = useState<SocialStatus>('draft');
  const [subject, setSubject] = useState<PickedSubject>({ type: 'product', items: [] });
  const [opts, setOpts] = useState<PostOptions>(DEFAULT_OPTIONS);
  const [facts, setFacts] = useState<SocialFacts | null>(null);
  const [content, setContent] = useState<SocialContent[]>([]);
  const [activeLang, setActiveLang] = useState<string>('en');
  const [design, setDesign] = useState<Design>(DEFAULT_DESIGN);
  const [notice, setNotice] = useState<string>('');
  const [failed, setFailed] = useState<GenerateResult['failed']>([]);
  const [generating, setGenerating] = useState(false);
  const [regenerating, setRegenerating] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [posting, setPosting] = useState(false);
  const [dirty, setDirty] = useState(false);

  const canGenerate = subject.type === 'brand' || subject.items.length > 0;
  const creditNote = scope.kind === 'store' ? `Uses 5 AI credits per language (${opts.languages.length * 5} credits).` : 'No credits are used for Edudeen\'s own posts.';
  const title = facts?.title ?? subject.items[0]?.label ?? brandName;

  const resetEditor = () => {
    setPostId(null); setStatus('draft'); setSubject({ type: 'product', items: [] }); setOpts(DEFAULT_OPTIONS);
    setFacts(null); setContent([]); setDesign(DEFAULT_DESIGN); setNotice(''); setFailed([]); setDirty(false);
  };

  const useIdea = (idea: SocialIdea) => {
    resetEditor();
    setSubject({ type: idea.subject.type, items: idea.subject.ids.map((id) => ({ id, label: idea.title, image: idea.preview?.image ?? null })) });
    setOpts((o) => ({ ...o, goal: idea.goal, tone: idea.tone, occasion: idea.occasion ?? '' }));
    setDesign((d) => ({ ...d, template: idea.template }));
    document.getElementById('social-step-2')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const generate = async (langs?: LangKey[]) => {
    const only = !!langs;
    if (only) setRegenerating(langs[0]); else setGenerating(true);
    try {
      const r = await api.generate({
        subject: { type: subject.type, ids: subject.items.map((i) => i.id) }, goal: opts.goal as never, tone: opts.tone as never,
        platforms: opts.platforms, languages: langs ?? opts.languages, includePrice: opts.includePrice, includeCta: opts.includeCta,
        occasion: opts.occasion || undefined, customNote: opts.customNote || undefined,
      });
      const d = r.data;
      setFacts(d.facts);
      setContent((prev) => {
        if (!only) return d.content;
        const map = new Map(prev.map((c) => [c.lang, c]));
        d.content.forEach((c) => map.set(c.lang, c));
        return [...map.values()];
      });
      if (!only) setActiveLang(d.content[0]?.lang ?? 'en');
      setFailed(d.failed);
      setNotice(d.isSample ? d.sampleNotice ?? 'Sample text.' : '');
      setDirty(true);
      if (d.failed.length) toast.error(`Could not write: ${d.failed.map((f) => langMeta(f.lang).label).join(', ')}.`);
      else toast.success(only ? 'Rewritten.' : 'Post written. Check the text, then design the images.');
      if (!only) setTimeout(() => document.getElementById('social-step-3')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50);
    } catch (e) {
      toast.error(errMsg(e, 'Could not write the post.'));
    } finally {
      setGenerating(false); setRegenerating(null);
    }
  };

  const save = async (nextStatus?: 'draft' | 'ready') => {
    setSaving(true);
    try {
      const body = {
        title, subject: { type: subject.type, ids: subject.items.map((i) => i.id) }, goal: opts.goal as never, tone: opts.tone as never,
        platforms: opts.platforms, content, design, status: nextStatus ?? (status === 'posted' ? undefined : status) as 'draft' | 'ready' | undefined,
      };
      const r = postId ? await api.update(postId, body) : await api.create(body);
      setPostId(r.data._id); setStatus(r.data.status); setFacts(r.data.facts ?? facts); setDirty(false);
      toast.success(nextStatus === 'ready' ? 'Saved as ready to post.' : 'Saved.');
    } catch (e) { toast.error(errMsg(e, 'Could not save.')); } finally { setSaving(false); }
  };

  const open = async (id: string) => {
    try {
      const r = await api.get(id);
      const p = r.data;
      setPostId(p._id); setStatus(p.status);
      setSubject({ type: p.subject.type, items: p.subject.ids.map((sid) => ({ id: sid, label: p.subject.label ?? p.title })) });
      setOpts({ ...DEFAULT_OPTIONS, goal: p.goal ?? DEFAULT_OPTIONS.goal, tone: p.tone ?? DEFAULT_OPTIONS.tone, platforms: p.platforms.length ? p.platforms : DEFAULT_OPTIONS.platforms, languages: (p.languages.length ? p.languages : DEFAULT_OPTIONS.languages) as LangKey[] });
      setFacts(p.facts); setContent(p.content); setActiveLang(p.content[0]?.lang ?? 'en');
      setDesign(p.design ?? DEFAULT_DESIGN); setNotice(''); setFailed([]); setDirty(false);
      setView('create');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e) { toast.error(errMsg(e, 'Could not open the post.')); }
  };

  const [postedOpen, setPostedOpen] = useState(false);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-full border border-bone bg-white p-1">
          {([['create', 'Create', <Sparkles key="c" size={14} />], ['library', 'Saved posts', <Library key="l" size={14} />]] as const).map(([k, label, icon]) => (
            <button key={k} type="button" onClick={() => setView(k)} className={clsx('inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] cursor-pointer border-0', view === k ? 'bg-brand-orange text-white font-semibold' : 'bg-transparent text-charcoal hover:bg-fog')}>
              {icon}{label}
            </button>
          ))}
        </div>
        {view === 'create' && (content.length > 0 || postId) && (
          <Button size="sm" variant="ghost" icon={<FilePlus2 size={14} />} onClick={resetEditor}>New post</Button>
        )}
      </div>

      {view === 'library' ? <SocialLibrary scope={scope} onOpen={(id) => void open(id)} /> : (
        <>
          {!postId && (
            <Section n={1} title="Best to post now" hint="Ideas from your sales, bestsellers, new arrivals and the Pakistani calendar.">
              <IdeasPanel scope={scope} onUse={useIdea} />
            </Section>
          )}
          <div id="social-step-2" className="flex flex-col gap-4 scroll-mt-20">
            <Section n={postId ? 1 : 2} title="What is the post about?">
              <SubjectPicker scope={scope} value={subject} onChange={(v) => { setSubject(v); setDirty(true); }} />
            </Section>
            <Section n={postId ? 2 : 3} title="Goal, platforms and languages" hint={creditNote}
              right={<Button icon={<Sparkles size={14} />} loading={generating} disabled={!canGenerate || generating} onClick={() => void generate()}>{content.length ? 'Write again' : 'Write the post'}</Button>}>
              <OptionsPanel value={opts} onChange={(v) => { setOpts(v); setDirty(true); }} />
            </Section>
          </div>

          {notice && <p className="m-0 rounded-lg border border-info-border bg-info-bg px-3 py-2 text-[12.5px] text-info-text">{notice}</p>}
          {failed.length > 0 && <p className="m-0 rounded-lg border border-error-border bg-error-bg px-3 py-2 text-[12.5px] text-error">{failed.map((f) => `${langMeta(f.lang).label}: ${f.reason}`).join(' · ')}</p>}

          {content.length > 0 && facts && (
            <>
              <div id="social-step-3" className="scroll-mt-20">
                <Section n={postId ? 3 : 4} title="Check and edit the text" hint="Edit anything. Copy the caption with hashtags in one click.">
                  <TextEditor content={content} active={activeLang} onActive={setActiveLang} platforms={opts.platforms}
                    onChange={(c) => { setContent((prev) => prev.map((x) => (x.lang === c.lang ? c : x))); setDirty(true); }}
                    onRegenerate={(lang) => void generate([lang])} regenerating={regenerating} />
                </Section>
              </div>
              <Section n={postId ? 4 : 5} title="Design the images" hint="Branded templates in the right sizes for Facebook and Instagram.">
                <SocialDesign facts={facts} content={content} design={design} onDesign={(d) => { setDesign(d); setDirty(true); }}
                  activeLang={activeLang} onActiveLang={setActiveLang} brandName={facts.storeName && scope.kind === 'store' ? facts.storeName : brandName}
                  brandLogoUrl={scope.kind === 'store' ? facts.storeLogo : brandLogoUrl} title={title} />
              </Section>
              <div className="sticky bottom-0 z-10 -mx-1 rounded-2xl border border-bone bg-white/95 backdrop-blur px-4 py-3 flex flex-wrap items-center gap-2 shadow-sm">
                <span className="text-[12.5px] text-slate mr-auto">
                  {postId ? <>Saved · <Badge size="sm" color={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge>{dirty && ' · unsaved changes'}</> : 'Not saved yet'}
                </span>
                <Button size="sm" variant="outline" icon={<Save size={14} />} loading={saving} disabled={saving} onClick={() => void save('draft')}>Save draft</Button>
                <Button size="sm" variant="outline" icon={<CheckCircle2 size={14} />} disabled={saving} onClick={() => void save('ready')}>Save as ready</Button>
                <Button size="sm" icon={<Send size={14} />} disabled={!postId || dirty || posting} onClick={() => setPostedOpen(true)} title={!postId || dirty ? 'Save first' : undefined}>Mark as posted</Button>
              </div>
            </>
          )}
        </>
      )}

      {postedOpen && postId && (
        <MarkPostedModal platforms={opts.platforms} busy={posting} onClose={() => setPostedOpen(false)}
          onSubmit={async (platform, url) => {
            setPosting(true);
            try { const r = await api.markPosted(postId, { platform, url: url || undefined }); setStatus(r.data.status); setPostedOpen(false); toast.success('Marked as posted.'); }
            catch (e) { toast.error(errMsg(e, 'Could not save.')); } finally { setPosting(false); }
          }} />
      )}
    </div>
  );
}

function MarkPostedModal({ platforms, busy, onClose, onSubmit }: { platforms: SocialPlatform[]; busy: boolean; onClose: () => void; onSubmit: (p: SocialPlatform, url: string) => void }) {
  const [platform, setPlatform] = useState<SocialPlatform>(platforms[0] ?? 'facebook');
  const [url, setUrl] = useState('');
  const bad = !!url && !/^https?:\/\/\S+$/i.test(url);
  return (
    <Modal mobileSheet title="Mark as posted" onClose={() => { if (!busy) onClose(); }}
      footer={<><Button variant="ghost" onClick={onClose} disabled={busy}>Cancel</Button><Button loading={busy} disabled={busy || bad} onClick={() => onSubmit(platform, url.trim())}>Save</Button></>}>
      <div className="flex flex-col gap-3">
        <Select label="Where did you post it?" value={platform} onChange={(e) => setPlatform(e.target.value as SocialPlatform)}>
          <option value="facebook">Facebook</option><option value="instagram">Instagram</option>
        </Select>
        <Input label="Link to the post (optional)" placeholder="https://www.facebook.com/…" value={url} onChange={(e) => setUrl(e.target.value)} error={bad ? 'Paste the full link, starting with https://' : undefined} />
        <p className="m-0 text-[12px] text-slate">Visits from the link in your caption are tagged (utm_source = facebook / instagram), so you can see them in your analytics.</p>
      </div>
    </Modal>
  );
}

function SocialLibrary({ scope, onOpen }: { scope: SocialScope; onOpen: (id: string) => void }) {
  const api = useMemo(() => socialApi(scope), [scope]);
  const toast = useToast();
  const [status, setStatus] = useState<SocialStatus | ''>('');
  const [q, setQ] = useState('');
  const [data, setData] = useState<{ items: SocialPost[]; total: number } | null>(null);
  const [error, setError] = useState('');
  const [deleting, setDeleting] = useState<SocialPost | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => {
    api.list({ status: status || undefined, q: q.trim() || undefined }).then((r) => { setData(r.data); setError(''); }).catch((e) => setError(errMsg(e, 'Could not load saved posts.')));
  }, [api, status, q]);
  useEffect(() => { const t = setTimeout(load, 200); return () => clearTimeout(t); }, [load]);

  const duplicate = async (id: string) => {
    try { await api.duplicate(id); toast.success('Copied.'); load(); } catch (e) { toast.error(errMsg(e, 'Could not copy.')); }
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2 items-end">
        <div className="w-40"><Select label="Status" value={status} onChange={(e) => setStatus(e.target.value as SocialStatus | '')}><option value="">All</option><option value="draft">Draft</option><option value="ready">Ready</option><option value="posted">Posted</option></Select></div>
        <div className="flex-1 min-w-[180px]"><Input label="Search" placeholder="Post title" value={q} onChange={(e) => setQ(e.target.value)} /></div>
      </div>
      {error && <p className="m-0 text-[12.5px] text-error">{error}</p>}
      {!data && !error && <div className="h-32 rounded-xl bg-cream animate-pulse" />}
      {data && data.items.length === 0 && <p className="m-0 rounded-xl border border-bone bg-white p-6 text-center text-[13px] text-slate">No saved posts yet.</p>}
      {data && data.items.length > 0 && (
        <ul className="m-0 p-0 list-none rounded-xl border border-bone bg-white divide-y divide-bone">
          {data.items.map((p) => (
            <li key={p._id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <button type="button" onClick={() => onOpen(p._id)} className="text-left text-[13.5px] font-semibold text-carbon bg-transparent border-0 p-0 cursor-pointer hover:underline">{p.title}</button>
                <p className="m-0 mt-0.5 text-[12px] text-slate">
                  {p.languages.map((l) => langMeta(l).label).join(', ')} · {p.platforms.map((x) => (x === 'facebook' ? 'Facebook' : 'Instagram')).join(' + ')} · updated {new Date(p.updatedAt).toLocaleDateString()}
                  {p.postings.length > 0 && ` · posted ${p.postings.length}×`}
                </p>
              </div>
              <Badge color={STATUS_TONE[p.status]}>{STATUS_LABEL[p.status]}</Badge>
              <div className="flex gap-1">
                <Button size="sm" variant="ghost" aria-label="Open" icon={<Pencil size={14} />} onClick={() => onOpen(p._id)} />
                <Button size="sm" variant="ghost" aria-label="Duplicate" icon={<Copy size={14} />} onClick={() => void duplicate(p._id)} />
                <Button size="sm" variant="ghost" aria-label="Delete" icon={<Trash2 size={14} />} onClick={() => setDeleting(p)} />
              </div>
            </li>
          ))}
        </ul>
      )}
      {deleting && (
        <ConfirmActionModal title="Delete this post?" message={`"${deleting.title}" will be deleted. Images you already downloaded are not affected.`} confirmLabel="Delete" danger busy={busy}
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            setBusy(true);
            try { await api.remove(deleting._id); setDeleting(null); load(); } catch (e) { toast.error(errMsg(e, 'Could not delete.')); } finally { setBusy(false); }
          }} />
      )}
    </div>
  );
}

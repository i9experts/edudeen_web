import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, ArrowDown, ArrowLeft, ArrowUp, CheckCircle2, ExternalLink, Eye, FileText, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { Badge, Button, Input, Modal, TabBar, Textarea } from '@/components/comman/ui';
import { AdminStudioHeader, ADMIN_GUTTER } from '@/features/admin/components/studio';
import { useAdminAccess } from '@/hooks/admin/useAdminAccess';
import { useLoad, fmtDateTime } from '@/features/admin/pages/premium/useLoad';
import { useCategoryTree } from '@/hooks/marketplace/useCategoryTree';
import { CLASS_LEVELS } from '@/constants/classLevels';
import {
  apiAdminGuide, apiAdminGuideAiDraft, apiAdminGuideCreate, apiAdminGuideDelete, apiAdminGuidePreview, apiAdminGuidePublish,
  apiAdminGuideStarters, apiAdminGuideUnpublish, apiAdminGuideUpdate, apiAdminGuides,
  type AdminGuide, type GuideEdit, type GuideFaq, type GuidePicks, type GuideSection,
} from '@/api/services/guides';
import { apiUploadPublicFile } from '@/api/upload';
import { GuideView } from '@/features/buyer/pages/guides/GuideView';

const errText = (e: unknown, f: string) => (e instanceof Error ? e.message : f);

/** Admin -> Guides: SEO guide pages for parents (list). */
export function AdminGuides({ kind = 'guide' }: { kind?: 'guide' | 'post' }) {
  const post = kind === 'post';
  const base = post ? '/admin/blog' : '/admin/guides';
  const pub = post ? '/blog' : '/guides';
  usePageTitle(post ? 'Blog' : 'Guides');
  const navigate = useNavigate();
  const { can } = useAdminAccess();
  const canEdit = can('seo.manage');
  const list = useLoad(() => apiAdminGuides().then(r => r.data), []);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [creating, setCreating] = useState(false);
  const guides = (list.data?.guides ?? []).filter(g => (g.kind ?? 'guide') === kind);
  const live = guides.filter(g => g.status === 'published').length;

  return (
    <div>
      <AdminStudioHeader
        eyebrow="Edudeen team workspace · Growth"
        title={post ? 'Blog' : 'Guides'}
        subtitle={post ? 'News and stories for the public blog (/blog). Write a post, add a cover picture, then publish.' : 'Helpful guide pages for parents (/guides). Google ranks pages that answer questions; each guide also shows live product picks and links to the matching class pages.'}
      />
      <div className={`${ADMIN_GUTTER} pt-5 pb-10 flex flex-col gap-4`}>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[13px] text-slate m-0">{guides.length} {post ? 'posts' : 'guides'} · {live} published</p>
          <span className="flex-1" />
          {live > 0 && <a href={pub} target="_blank" rel="noreferrer" className="text-[13px] text-brand-orange inline-flex items-center gap-1">Open {pub} <ExternalLink size={12} /></a>}
          {canEdit && (
            <>
              {!post && <Button size="sm" variant="outline" loading={busy === 'starters'}
                onClick={async () => { setBusy('starters'); setMsg(null); try { const r = await apiAdminGuideStarters(); setMsg({ ok: true, text: r.data.added ? `Added ${r.data.added} starter guides as drafts. Open one and press "Write with AI".` : 'All starter guides are already here.' }); void list.refetch(); } catch (e) { setMsg({ ok: false, text: errText(e, 'Could not add them.') }); } finally { setBusy(''); } }}>
                Add starter guides
              </Button>}
              <Button size="sm" icon={<Plus size={14} />} onClick={() => setCreating(true)}>{post ? 'New post' : 'New guide'}</Button>
            </>
          )}
        </div>
        {msg && <p role={msg.ok ? 'status' : 'alert'} className={`text-[13px] m-0 ${msg.ok ? 'text-success' : 'text-error'}`}>{msg.text}</p>}
        {!post && list.data && !list.data.aiAvailable && <p className="text-[12.5px] text-warning m-0">AI drafting is off: the server has no ANTHROPIC_API_KEY. Guides can still be written by hand.</p>}

        {list.error ? <p className="text-[13px] text-error">{list.error}</p> : (
          <div className="bg-white border border-bone rounded-xl overflow-hidden">
            {list.loading && !list.data ? <p className="px-5 py-6 text-[13px] text-slate m-0">Loading…</p> : !guides.length ? (
              <div className="px-5 py-10 text-center">
                <FileText size={28} className="text-slate mx-auto mb-2" />
                <p className="text-[13px] font-semibold text-carbon m-0">{post ? 'No posts yet' : 'No guides yet'}</p>
                <p className="text-[12px] text-slate mt-1 m-0">{post ? 'Press "New post" to write the first one.' : 'Press "Add starter guides" for the first 12 topics, then write each one with AI and review it.'}</p>
              </div>
            ) : (
              <ul className="m-0 p-0 list-none">
                {guides.map(g => (
                  <li key={g._id}>
                    <Link to={`${base}/${g._id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-[#f0eee6] last:border-b-0 no-underline hover:bg-cream/60">
                      <span className="min-w-0">
                        <span className="block text-[13.5px] font-semibold text-carbon truncate">{g.title}</span>
                        <span className="block text-[12px] text-slate">
                          {pub}/{g.slug} · {g.words} words{g.classRange ? ` · ${g.classRange}` : ''}
                          {g.status === 'draft' && g.problems.length ? ` · ${g.problems.length} to do` : ''}
                          {g.aiDraftedAt ? ' · AI draft' : ''}
                        </span>
                      </span>
                      <Badge color={g.status === 'published' ? 'green' : g.problems.length ? 'gray' : 'blue'} dot>
                        {g.status === 'published' ? 'Published' : g.problems.length ? 'Draft' : 'Ready to publish'}
                      </Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
      {creating && <NewGuide kind={kind} onClose={() => setCreating(false)} onCreated={id => navigate(`${base}/${id}`)} />}
    </div>
  );
}

function NewGuide({ kind, onClose, onCreated }: { kind: 'guide' | 'post'; onClose: () => void; onCreated: (id: string) => void }) {
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <Modal mobileSheet title={kind === 'post' ? 'New post' : 'New guide'} width={480} onClose={onClose} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={busy} disabled={title.trim().length < 10}
        onClick={async () => { setBusy(true); setError(''); try { onCreated((await apiAdminGuideCreate({ title: title.trim(), kind })).data._id); } catch (e) { setError(errText(e, 'Could not create it.')); setBusy(false); } }}>Create</Button>
    </>}>
      <Input label={kind === 'post' ? 'Post title' : 'Title (what parents would search)'} value={title} onChange={e => setTitle(e.target.value)} placeholder={kind === 'post' ? 'How we choose books for Edudeen' : 'Best Urdu story books for Class 3'} />
      {error && <p role="alert" className="text-[12px] text-error mt-2 mb-0">{error}</p>}
    </Modal>
  );
}

// ── editor ──────────────────────────────────────────────────────────────────

function Counter({ n, max, min }: { n: number; max: number; min?: number }) {
  const bad = n > max || (min != null && n > 0 && n < min);
  return <span className={`text-[11.5px] ${bad ? 'text-error' : 'text-slate'}`}>{n}/{max}</span>;
}

/** Admin -> Guides -> one guide: edit, AI draft, preview, publish. */
export function AdminGuideEdit({ kind = 'guide' }: { kind?: 'guide' | 'post' }) {
  const post = kind === 'post';
  const base = post ? '/admin/blog' : '/admin/guides';
  const pub = post ? '/blog' : '/guides';
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { can } = useAdminAccess();
  const canEdit = can('seo.manage');
  const loaded = useLoad(() => apiAdminGuide(id).then(r => r.data), [id]);
  const [form, setForm] = useState<GuideEdit | null>(null);
  const [tab, setTab] = useState('edit');
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const guide: AdminGuide | undefined = loaded.data?.guide;
  const f: GuideEdit = form ?? guide ?? {};
  usePageTitle(guide ? `Guide: ${guide.title}` : 'Guide');
  const dirty = !!form && !!guide && JSON.stringify(pickEdit(form)) !== JSON.stringify(pickEdit(guide));
  const set = (patch: GuideEdit) => setForm({ ...(form ?? pickEdit(guide ?? ({} as AdminGuide))), ...patch });

  async function run(key: string, fn: () => Promise<string | void>) {
    setBusy(key); setMsg(null);
    try { const t = await fn(); if (t) setMsg({ ok: true, text: t }); } catch (e) { setMsg({ ok: false, text: errText(e, 'That did not work.') }); } finally { setBusy(''); }
  }
  const reload = async () => { setForm(null); await loaded.refetch(); };
  const save = () => run('save', async () => { await apiAdminGuideUpdate(id, pickEdit(f as AdminGuide)); await reload(); return 'Saved.'; });

  if (loaded.error) return <div className={`${ADMIN_GUTTER} py-10 text-[13px] text-error`}>{loaded.error} <Link to={base}>Back</Link></div>;
  if (!guide) return <div className={`${ADMIN_GUTTER} py-10 text-[13px] text-slate`}>Loading…</div>;
  const published = guide.status === 'published';
  const hasText = !!(guide.intro || guide.sections.length);

  return (
    <div>
      <div className={`${ADMIN_GUTTER} pt-5 flex flex-col gap-3`}>
        <Link to={base} className="text-[13px] text-slate no-underline inline-flex items-center gap-1 w-fit"><ArrowLeft size={14} /> {post ? 'All posts' : 'All guides'}</Link>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h1 className="font-serif font-normal text-[26px] text-carbon m-0 leading-tight">{guide.title}</h1>
            <p className="text-[12.5px] text-slate m-0 mt-1">
              {pub}/{guide.slug} · {guide.words} words · updated {fmtDateTime(guide.updatedAt)}{guide.aiDraftedAt ? ` · AI draft ${fmtDateTime(guide.aiDraftedAt)}` : ''}
            </p>
          </div>
          <div className="flex flex-wrap gap-2 items-center">
            <Badge color={published ? 'green' : 'gray'} dot>{published ? 'Published' : 'Draft'}</Badge>
            {published && <a href={`${pub}/${guide.slug}`} target="_blank" rel="noreferrer" className="text-[13px] text-brand-orange inline-flex items-center gap-1">View live <ExternalLink size={12} /></a>}
            {canEdit && !post && !published && loaded.data && (
              <Button size="sm" variant="outline" icon={<Sparkles size={14} />} loading={busy === 'ai'} disabled={dirty}
                title={dirty ? 'Save or discard your changes first' : undefined}
                onClick={() => { if (hasText && !window.confirm('Write with AI replaces the title, Google text, short answer, sections and FAQs. Continue?')) return; void run('ai', async () => { await apiAdminGuideAiDraft(id); await reload(); setTab('preview'); return 'AI draft written. Read it carefully, fix anything wrong, then publish.'; }); }}>
                {busy === 'ai' ? 'Writing (about a minute)…' : 'Write with AI'}
              </Button>
            )}
            {canEdit && dirty && <Button size="sm" variant="ghost" onClick={() => setForm(null)}>Discard</Button>}
            {canEdit && <Button size="sm" variant={dirty ? 'primary' : 'outline'} loading={busy === 'save'} disabled={!dirty} onClick={() => void save()}>Save</Button>}
            {canEdit && (published
              ? <Button size="sm" variant="outline" loading={busy === 'unpub'} onClick={() => void run('unpub', async () => { await apiAdminGuideUnpublish(id); await reload(); return 'Unpublished. The page is no longer public.'; })}>Unpublish</Button>
              : <Button size="sm" loading={busy === 'pub'} disabled={dirty || guide.problems.length > 0} title={guide.problems[0]}
                  onClick={() => void run('pub', async () => { await apiAdminGuidePublish(id); await reload(); return 'Published. It is live and in the sitemap; Google usually picks it up within days.'; })}>Publish</Button>)}
          </div>
        </div>
        {msg && <p role={msg.ok ? 'status' : 'alert'} className={`text-[13px] m-0 ${msg.ok ? 'text-success' : 'text-error'}`}>{msg.text}</p>}
        {!published && guide.problems.length > 0 && (
          <div className="rounded-xl border border-warning/30 bg-warning-bg px-4 py-2.5 text-[12.5px] text-carbon">
            <p className="m-0 font-semibold flex items-center gap-1.5 text-warning"><AlertTriangle size={13} /> Before publishing</p>
            <ul className="m-0 mt-1 ps-5">{guide.problems.map(p => <li key={p}>{p}</li>)}</ul>
          </div>
        )}
        {!published && !guide.problems.length && <p className="m-0 text-[12.5px] text-success flex items-center gap-1.5"><CheckCircle2 size={13} /> Ready to publish. Read the preview first.</p>}
        <TabBar tabs={[{ id: 'edit', label: 'Edit' }, { id: 'preview', label: 'Preview', icon: <Eye size={14} /> }]} active={tab} onChange={setTab} />
      </div>

      <div className={`${ADMIN_GUTTER} pt-4 pb-12`}>
        {tab === 'preview' ? <Preview id={id} version={guide.updatedAt} /> : (
          <fieldset disabled={!canEdit} className="m-0 p-0 border-0 grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] items-start">
            <div className="flex flex-col gap-5 min-w-0">
              <Card title="Page">
                <Input label="Title (the big heading)" value={f.title ?? ''} onChange={e => set({ title: e.target.value })} />
                <div>
                  <Input label="Web address" value={f.slug ?? ''} onChange={e => set({ slug: e.target.value })} disabled={published} />
                  <p className="m-0 mt-1 text-[11.5px] text-slate">{published ? 'Unpublish to change the address (old links would break).' : `www.edudeen.com${pub}/${f.slug ?? ''}`}</p>
                </div>
                <div className="grid sm:grid-cols-2 gap-3">
                  <Input label="Main search phrase" value={f.targetKeyword ?? ''} onChange={e => set({ targetKeyword: e.target.value })} placeholder="noorani qaida for kids" />
                  <Input label="Other phrases (comma separated)" value={(f.keywords ?? []).join(', ')} onChange={e => set({ keywords: e.target.value.split(',').map(s => s.trimStart()) })} placeholder="bachon ka qaida, nazra quran" />
                </div>
                <Textarea label="Brief for the AI draft (what the guide should cover)" rows={3} value={f.topic ?? ''} onChange={e => set({ topic: e.target.value })} />
              </Card>

              <Card title="How it looks on Google">
                <div><Input label="Google title" value={f.metaTitle ?? ''} onChange={e => set({ metaTitle: e.target.value })} /><Counter n={(f.metaTitle ?? '').length} max={60} /></div>
                <div><Textarea label="Google description" rows={2} value={f.metaDescription ?? ''} onChange={e => set({ metaDescription: e.target.value })} /><Counter n={(f.metaDescription ?? '').length} max={160} min={70} /></div>
                <div className="rounded-lg border border-bone px-3 py-2.5 bg-white">
                  <p className="m-0 text-[12px] text-[#4d5156]">www.edudeen.com › {pub.slice(1)} › {f.slug}</p>
                  <p className="m-0 text-[17px] text-[#1a0dab] leading-snug truncate">{f.metaTitle || f.title}</p>
                  <p className="m-0 text-[13px] text-[#4d5156] line-clamp-2">{f.metaDescription || f.intro}</p>
                </div>
              </Card>

              {post && <PostFields f={f} set={set} />}
              <Card title={post ? 'Opening paragraph' : 'Short answer (shown first)'}>
                <Textarea rows={3} value={f.intro ?? ''} onChange={e => set({ intro: e.target.value })} placeholder="Start a child on Noorani Qaida around age 4 or 5, with 10-15 minutes a day…" />
              </Card>

              <SectionsEditor sections={f.sections ?? []} onChange={sections => set({ sections })} />
              {!post && <FaqEditor faqs={f.faqs ?? []} onChange={faqs => set({ faqs })} />}
            </div>

            <div className="flex flex-col gap-5 lg:sticky lg:top-4">
              {!post && <PicksEditor picks={f.picks ?? guide.picks} onChange={picks => set({ picks })} />}
              {!post && <Card title={`Live picks (${loaded.data?.pickTotal ?? 0} products match)`}>
                {loaded.data?.picks.length ? (
                  <ul className="m-0 p-0 list-none flex flex-col gap-1.5 max-h-[260px] overflow-y-auto">
                    {loaded.data.picks.map(p => <li key={p.slug} className="text-[12.5px] text-carbon truncate">{p.name} <span className="text-slate">· {p.store}</span></li>)}
                  </ul>
                ) : <p className="m-0 text-[12.5px] text-slate">No products match yet. Pick other categories or widen the classes.</p>}
                <p className="m-0 text-[11.5px] text-slate">Saved changes to picks show here after Save.</p>
              </Card>}
              {canEdit && !published && (
                <Button variant="ghost" size="sm" icon={<Trash2 size={14} />} className="text-error w-fit"
                  onClick={() => { if (window.confirm('Delete this guide?')) void run('del', async () => { await apiAdminGuideDelete(id); navigate(base); }); }}>{post ? 'Delete post' : 'Delete guide'}</Button>
              )}
            </div>
          </fieldset>
        )}
      </div>
    </div>
  );
}

function pickEdit(g: AdminGuide | GuideEdit): GuideEdit {
  return {
    slug: g.slug, title: g.title, topic: g.topic, metaTitle: g.metaTitle, metaDescription: g.metaDescription, targetKeyword: g.targetKeyword,
    keywords: (g.keywords ?? []).map(k => k.trim()).filter(Boolean), intro: g.intro, sections: g.sections, faqs: g.faqs, picks: g.picks,
    coverImage: g.coverImage ?? '', authorName: g.authorName ?? '', excerpt: g.excerpt ?? '', category: g.category ?? '',
    ctaType: g.ctaType === 'seller' ? 'seller' : 'none',
  };
}

function PostFields({ f, set }: { f: GuideEdit; set: (p: GuideEdit) => void }) {
  const [up, setUp] = useState(false);
  const [err, setErr] = useState('');
  async function pickFile(file?: File) {
    if (!file) return;
    setUp(true); setErr('');
    try { const r = await apiUploadPublicFile(file); set({ coverImage: r.data.url }); } catch (e) { setErr(errText(e, 'Could not upload the picture.')); } finally { setUp(false); }
  }
  return (
    <Card title="Post details">
      <div>
        <p className="m-0 mb-1 text-[13px] text-carbon">Cover picture</p>
        {f.coverImage && <img src={f.coverImage} alt="" className="max-h-40 rounded-lg border border-bone mb-2" />}
        <div className="flex flex-wrap gap-2 items-center">
          <label className="inline-flex items-center px-3 py-2 min-h-[44px] rounded-lg border border-bone text-[13px] cursor-pointer bg-white">
            {up ? 'Uploading…' : f.coverImage ? 'Replace picture' : 'Upload picture'}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={up} onChange={e => { void pickFile(e.target.files?.[0]); e.target.value = ''; }} />
          </label>
          {f.coverImage && <Button size="sm" variant="ghost" onClick={() => set({ coverImage: '' })}>Remove</Button>}
        </div>
        {err && <p role="alert" className="m-0 mt-1 text-[12px] text-error">{err}</p>}
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        <Input label="Author name (optional)" value={f.authorName ?? ''} onChange={e => set({ authorName: e.target.value })} placeholder="Edudeen team" />
        <Input label="Category (optional)" value={f.category ?? ''} onChange={e => set({ category: e.target.value })} placeholder="News" />
      </div>
      <div><Textarea label="Short summary (shown on the blog list, 40-300 characters)" rows={2} value={f.excerpt ?? ''} onChange={e => set({ excerpt: e.target.value })} /><Counter n={(f.excerpt ?? '').length} max={300} min={40} /></div>
      <div>
        <label htmlFor="post-cta" className="block m-0 mb-1 text-[13px] text-carbon">Card at the end of the post</label>
        <select id="post-cta" value={f.ctaType === 'seller' ? 'seller' : 'none'} onChange={e => set({ ctaType: e.target.value === 'seller' ? 'seller' : 'none' })} className="w-full sm:w-auto min-h-[44px] px-3 rounded-lg border border-bone bg-white text-[14px]">
          <option value="none">None</option>
          <option value="seller">Start selling on Edudeen (links to Become a seller)</option>
        </select>
      </div>
    </Card>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="bg-white border border-bone rounded-xl px-4 py-4 flex flex-col gap-3">
      <h2 className="text-[14px] font-semibold text-carbon m-0">{title}</h2>
      {children}
    </section>
  );
}

function move<T>(list: T[], i: number, d: -1 | 1): T[] {
  const j = i + d;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

function SectionsEditor({ sections, onChange }: { sections: GuideSection[]; onChange: (s: GuideSection[]) => void }) {
  const upd = (i: number, patch: Partial<GuideSection>) => onChange(sections.map((s, k) => (k === i ? { ...s, ...patch } : s)));
  return (
    <Card title={`Sections (${sections.length})`}>
      <p className="m-0 text-[12px] text-slate">Text rules: blank line = new paragraph · lines starting with "- " = bullet list · **bold** · links to Edudeen pages as [Class 1 Urdu](/browse/class-1/urdu-language).</p>
      {sections.map((s, i) => (
        <div key={i} className="border border-bone rounded-lg p-3 flex flex-col gap-2">
          <div className="flex gap-2 items-end">
            <div className="flex-1"><Input label={`Heading ${i + 1}`} value={s.heading} onChange={e => upd(i, { heading: e.target.value })} /></div>
            <Button type="button" size="xs" variant="ghost" aria-label="Move up" onClick={() => onChange(move(sections, i, -1))}><ArrowUp size={14} /></Button>
            <Button type="button" size="xs" variant="ghost" aria-label="Move down" onClick={() => onChange(move(sections, i, 1))}><ArrowDown size={14} /></Button>
            <Button type="button" size="xs" variant="ghost" aria-label="Remove section" onClick={() => onChange(sections.filter((_, k) => k !== i))}><X size={14} /></Button>
          </div>
          <Textarea rows={7} value={s.body} onChange={e => upd(i, { body: e.target.value })} />
        </div>
      ))}
      <Button type="button" size="sm" variant="outline" icon={<Plus size={14} />} className="w-fit" onClick={() => onChange([...sections, { heading: '', body: '' }])}>Add section</Button>
    </Card>
  );
}

function FaqEditor({ faqs, onChange }: { faqs: GuideFaq[]; onChange: (f: GuideFaq[]) => void }) {
  const upd = (i: number, patch: Partial<GuideFaq>) => onChange(faqs.map((f, k) => (k === i ? { ...f, ...patch } : f)));
  return (
    <Card title={`Questions parents ask (${faqs.length})`}>
      <p className="m-0 text-[12px] text-slate">Google can show these right in search results. Keep answers short and direct.</p>
      {faqs.map((f, i) => (
        <div key={i} className="border border-bone rounded-lg p-3 flex flex-col gap-2">
          <div className="flex gap-2 items-end">
            <div className="flex-1"><Input label={`Question ${i + 1}`} value={f.q} onChange={e => upd(i, { q: e.target.value })} /></div>
            <Button type="button" size="xs" variant="ghost" aria-label="Remove question" onClick={() => onChange(faqs.filter((_, k) => k !== i))}><X size={14} /></Button>
          </div>
          <Textarea rows={3} value={f.a} onChange={e => upd(i, { a: e.target.value })} />
        </div>
      ))}
      <Button type="button" size="sm" variant="outline" icon={<Plus size={14} />} className="w-fit" onClick={() => onChange([...faqs, { q: '', a: '' }])}>Add question</Button>
    </Card>
  );
}

function PicksEditor({ picks, onChange }: { picks: GuidePicks; onChange: (p: GuidePicks) => void }) {
  const { tree, bySlug } = useCategoryTree();
  const [adding, setAdding] = useState('');
  const options = useMemo(() => {
    const out: { slug: string; label: string }[] = [];
    const walk = (nodes: typeof tree, prefix: string) => {
      for (const n of nodes) {
        if (n.slug) out.push({ slug: n.slug.toLowerCase(), label: `${prefix}${n.name}` });
        walk(n.children ?? [], `${prefix}${n.name} › `);
      }
    };
    walk(tree, '');
    return out;
  }, [tree]);
  const set = (patch: Partial<GuidePicks>) => onChange({ ...picks, ...patch });
  const sel = 'w-full py-[8px] px-2 text-[13px] border border-bone rounded-lg bg-white text-charcoal';
  return (
    <Card title="Product picks">
      <p className="m-0 text-[12px] text-slate">Live products from these categories (and their sub-categories) show on the page. The guide is also linked from these class pages.</p>
      <div className="flex flex-wrap gap-1.5">
        {picks.categorySlugs.map(s => (
          <span key={s} className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-cream border border-bone text-[12px] text-carbon">
            {bySlug.get(s)?.node.name ?? s}
            <button type="button" aria-label={`Remove ${s}`} className="bg-transparent border-0 p-0 cursor-pointer text-slate" onClick={() => set({ categorySlugs: picks.categorySlugs.filter(x => x !== s) })}><X size={12} /></button>
          </span>
        ))}
        {!picks.categorySlugs.length && <span className="text-[12px] text-slate">No categories yet.</span>}
      </div>
      <select aria-label="Add a category" className={sel} value={adding} onChange={e => { const v = e.target.value; setAdding(''); if (v && !picks.categorySlugs.includes(v)) set({ categorySlugs: [...picks.categorySlugs, v] }); }}>
        <option value="">+ Add a category…</option>
        {options.map(o => <option key={o.slug} value={o.slug}>{o.label}</option>)}
      </select>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-[12px] text-slate flex flex-col gap-1">From class
          <select className={sel} value={picks.classFrom ?? ''} onChange={e => set({ classFrom: e.target.value || null })}>
            <option value="">Any</option>{CLASS_LEVELS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </label>
        <label className="text-[12px] text-slate flex flex-col gap-1">To class
          <select className={sel} value={picks.classTo ?? ''} onChange={e => set({ classTo: e.target.value || null })}>
            <option value="">Any</option>{CLASS_LEVELS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
          </select>
        </label>
      </div>
      <Input label="Only products whose name has (optional, comma separated)" value={picks.keywords.join(', ')} onChange={e => set({ keywords: e.target.value.split(',').map(s => s.trimStart()).filter((s, i, a) => s || i === a.length - 1) })} placeholder="qaida, tajweed" />
      <label className="text-[12px] text-slate flex flex-col gap-1">How many to show
        <select className={sel} value={picks.limit} onChange={e => set({ limit: Number(e.target.value) })}>
          {[6, 8, 12, 18, 24].map(n => <option key={n} value={n}>{n}</option>)}
        </select>
      </label>
    </Card>
  );
}

function Preview({ id, version }: { id: string; version: string }) {
  const p = useLoad(() => apiAdminGuidePreview(id).then(r => r.data), [id, version]);
  if (p.error) return <p className="text-[13px] text-error">{p.error}</p>;
  if (!p.data) return <p className="text-[13px] text-slate">Loading preview…</p>;
  return (
    <div className="bg-white border border-bone rounded-xl px-4 md:px-8 py-6">
      <p className="m-0 mb-4 text-[12px] text-slate">This is the saved version, exactly as visitors will see it. Unsaved edits are not shown.</p>
      <GuideView guide={p.data} preview />
    </div>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Box, Lock, Paperclip, Plus, ScanLine, Sparkles, Video, X } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { StorePageHeader, useStoreWorkspace } from '@/components/layouts/StoreLayout';
import { Button, Input, Select, Textarea } from '@/components/comman/ui';
import { Modal } from '@/components/comman/ui/Modal';
import { useToast } from '@/contexts/ToastContext';
import { apiUploadPublicFile } from '@/api/upload';
import { localeDate } from '@/utils/localeTime';
import { apiArCreate, apiArOverview, money, type ArLanguage, type ArSummary } from '@/api/services/ar';
import { ArStatusBadge } from '@/features/ar/ArShared';

const MAX_FILE_MB = 10;

/** AR Studio for sellers: what AR is, the seller's AR projects, and the request form (paid plans). */
export default function ArStudio() {
  usePageTitle('AR Studio');
  const { storeId } = useStoreWorkspace();
  const [data, setData] = useState<{ eligible: boolean; planName: string; reason: string; projects: ArSummary[] } | null>(null);
  const [error, setError] = useState('');
  const [asking, setAsking] = useState(false);

  const load = useCallback(() => {
    apiArOverview(storeId).then(r => { setData(r.data); setError(''); }).catch(e => setError(e instanceof Error ? e.message : 'Could not load AR Studio'));
  }, [storeId]);
  useEffect(() => { load(); }, [load]);

  return (
    <>
      <StorePageHeader
        title="AR Studio"
        subtitle="Make your printed books come alive on readers' phones"
        actions={data?.eligible ? <Button size="sm" icon={<Plus size={14} />} onClick={() => setAsking(true)}>Request AR</Button> : null}
      />
      <div className="px-4 md:px-8 py-6 flex flex-col gap-5 max-w-[1100px]">
        <Pitch />
        {error && <p role="alert" className="m-0 text-[13px] text-error">{error}</p>}
        {!data && !error && <div className="h-32 rounded-xl bg-cream animate-pulse" />}
        {data && !data.eligible && (
          <div className="rounded-xl border border-bone bg-white p-4 flex flex-col sm:flex-row sm:items-center gap-3">
            <Lock size={18} className="text-slate shrink-0" />
            <p className="m-0 flex-1 text-[13.5px] text-charcoal">{data.reason}</p>
            <Link to={`/store/${storeId}/plan-billing`} className="text-[13px] font-semibold text-brand-royal no-underline whitespace-nowrap">See plans</Link>
          </div>
        )}
        {data && (
          <section>
            <h2 className="m-0 mb-3 text-[15px] font-bold text-carbon">Your AR projects</h2>
            {data.projects.length === 0 ? (
              <div className="rounded-xl border border-dashed border-bone bg-white p-6 text-center text-[13.5px] text-slate">
                No AR projects yet.{data.eligible && <> <button type="button" className="text-brand-royal font-semibold bg-transparent border-0 p-0 cursor-pointer" onClick={() => setAsking(true)}>Request AR for a book</button></>}
              </div>
            ) : (
              <ul className="m-0 p-0 list-none grid gap-3 sm:grid-cols-2">
                {data.projects.map(p => (
                  <li key={p._id}>
                    <Link to={`/store/${storeId}/ar/${p._id}`} className="block rounded-xl border border-bone bg-white p-4 no-underline hover:border-brand-royal transition-colors">
                      <div className="flex items-start justify-between gap-3">
                        <span className="font-semibold text-carbon text-[14.5px] min-w-0 truncate">{p.title}</span>
                        <ArStatusBadge status={p.status} />
                      </div>
                      <div className="mt-2 text-[12.5px] text-slate flex flex-wrap gap-x-3 gap-y-1">
                        <span>{p.pageCount || p.requestedPages || 0} pages</span>
                        {p.total !== null && <span>{money(p.total, p.currency)}</span>}
                        {p.status === 'live' && <span>{p.scanCount.toLocaleString()} scans</span>}
                        <span>Updated {localeDate(new Date(p.updatedAt), { dateStyle: 'medium' })}</span>
                      </div>
                      {p.lastMessageFrom === 'admin' && <div className="mt-2 text-[12px] font-semibold text-brand-royal">New message from Edudeen</div>}
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}
      </div>
      {asking && <RequestModal storeId={storeId} onClose={() => setAsking(false)} onDone={() => { setAsking(false); load(); }} />}
    </>
  );
}

function Pitch() {
  const items = [
    { Icon: Box, title: '3D models', text: 'A beating heart, the solar system or a molecule rises off the page.' },
    { Icon: Video, title: 'Video and sound', text: 'Experiments, explanations or recitation play right on the page.' },
    { Icon: Sparkles, title: 'Labels and quizzes', text: 'Arrows name the parts of a picture in English and Urdu, then a quick quiz checks understanding.' },
    { Icon: ScanLine, title: 'No app needed', text: 'Readers scan one QR code in the book and point the camera. Works on Android and iPhone.' },
  ];
  return (
    <section className="rounded-2xl bg-gradient-to-br from-[#1E3A8A] to-[#0B1F44] text-white p-5 sm:p-6">
      <p className="m-0 text-[12px] font-semibold uppercase tracking-wide opacity-80">Edudeen exclusive</p>
      <h2 className="m-0 mt-1 text-[20px] font-bold">Augmented reality for your books</h2>
      <p className="m-0 mt-1.5 text-[13.5px] opacity-90 max-w-[640px]">Tell us which pages should come alive. Our team builds the AR, you check it on your phone, then print one QR code in the book. You see how many readers scan each page, and from which cities.</p>
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {items.map(({ Icon, title, text }) => (
          <div key={title} className="rounded-xl bg-white/10 p-3">
            <Icon size={18} aria-hidden />
            <div className="mt-1.5 font-semibold text-[13.5px]">{title}</div>
            <div className="text-[12.5px] opacity-85">{text}</div>
          </div>
        ))}
      </div>
    </section>
  );
}

function RequestModal({ storeId, onClose, onDone }: { storeId: string; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [f, setF] = useState({ title: '', pageCount: '10', description: '', subjects: '', classLevel: '', language: 'both' as ArLanguage, deadline: '', contactPhone: '' });
  const [files, setFiles] = useState<{ url: string; name: string; kind: string }[]>([]);
  const [uploading, setUploading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setF(s => ({ ...s, [k]: e.target.value }));

  const addFiles = async (list: FileList | null) => {
    if (!list?.length) return;
    setUploading(true);
    setError('');
    try {
      for (const file of Array.from(list).slice(0, 20 - files.length)) {
        if (file.size > MAX_FILE_MB * 1024 * 1024) { setError(`${file.name} is over ${MAX_FILE_MB} MB.`); continue; }
        const r = await apiUploadPublicFile(file);
        setFiles(s => [...s, { url: r.data.url, name: file.name, kind: file.type.startsWith('image/') ? 'image' : 'file' }]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Upload failed');
    } finally { setUploading(false); }
  };

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await apiArCreate(storeId, {
        title: f.title, pageCount: Number(f.pageCount), description: f.description, subjects: f.subjects, classLevel: f.classLevel,
        language: f.language, deadline: f.deadline || null, contactPhone: f.contactPhone, attachments: files,
      });
      toast.success('Request sent. Edudeen will reply with a quote.');
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not send the request');
    } finally { setBusy(false); }
  };

  return (
    <Modal title="Request AR for a book" onClose={onClose} width={620} mobileSheet fullHeightMobile footer={
      <>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button loading={busy} disabled={uploading || !f.title.trim() || f.description.trim().length < 10} onClick={() => { void submit(); }}>Send request</Button>
      </>
    }>
      <div className="flex flex-col gap-3">
        <Input label="Book title" value={f.title} onChange={set('title')} maxLength={150} placeholder="e.g. General Science, Class 5" />
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="How many pages should have AR?" type="number" min={1} max={1000} value={f.pageCount} onChange={set('pageCount')} />
          <Select label="Language" value={f.language} onChange={set('language')}>
            <option value="both">English and Urdu</option>
            <option value="en">English</option>
            <option value="ur">Urdu</option>
          </Select>
          <Input label="Subjects (optional)" value={f.subjects} onChange={set('subjects')} maxLength={200} placeholder="Science, Maths" />
          <Input label="Class / age (optional)" value={f.classLevel} onChange={set('classLevel')} maxLength={100} placeholder="Class 5" />
          <Input label="Needed by (optional)" type="date" value={f.deadline} onChange={set('deadline')} />
          <Input label="Phone for this project (optional)" value={f.contactPhone} onChange={set('contactPhone')} maxLength={30} />
        </div>
        <Textarea label="What should come alive?" rows={5} value={f.description} onChange={set('description')} maxLength={4000}
          placeholder={'For each page or chapter: what should appear. e.g.\np. 12 Human heart: 3D beating heart with labels\np. 20 Volcano: video of an eruption\np. 31 Fractions: quiz with 3 questions'} />
        <div>
          <span className="block text-[12px] font-medium text-charcoal mb-1.5">Page photos or the book PDF (optional, up to 20 files, {MAX_FILE_MB} MB each)</span>
          <label className="inline-flex items-center gap-2 rounded-lg border border-dashed border-bone px-3 py-2 text-[13px] font-semibold text-brand-royal cursor-pointer hover:bg-cream">
            <Paperclip size={14} />{uploading ? 'Uploading…' : 'Add files'}
            <input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf" className="sr-only" disabled={uploading} onChange={e => { void addFiles(e.target.files); e.target.value = ''; }} />
          </label>
          {files.length > 0 && (
            <ul className="m-0 mt-2 p-0 list-none flex flex-wrap gap-2">
              {files.map((x, i) => (
                <li key={x.url} className="flex items-center gap-1.5 rounded-full bg-cream ps-3 pe-1 py-1 text-[12px] text-charcoal">
                  <span className="max-w-[180px] truncate">{x.name}</span>
                  <button type="button" aria-label={`Remove ${x.name}`} className="size-6 rounded-full flex items-center justify-center bg-transparent border-0 cursor-pointer text-slate hover:bg-white" onClick={() => setFiles(s => s.filter((_, j) => j !== i))}><X size={12} /></button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <p className="m-0 text-[12.5px] text-slate">You pay nothing now. Edudeen replies with a quote; work starts after you accept it and pay.</p>
        {error && <p role="alert" className="m-0 text-[13px] text-error">{error}</p>}
      </div>
    </Modal>
  );
}

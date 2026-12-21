import { useState } from 'react';
import { ExternalLink, Plus, Trash2 } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { Badge, Button, Input, Modal, Textarea } from '@/components/comman/ui';
import { AdminStudioHeader, ADMIN_GUTTER } from '@/features/admin/components/studio';
import { useAdminAccess } from '@/hooks/admin/useAdminAccess';
import { useLoad } from '@/features/admin/pages/premium/useLoad';
import {
  apiAdminCareerClose, apiAdminCareerCreate, apiAdminCareerDelete, apiAdminCareerOpen, apiAdminCareers, apiAdminCareerUpdate,
  JOB_TYPE_LABEL, type AdminJob, type JobEdit, type JobType,
} from '@/api/services/careers';

const errText = (e: unknown, f: string) => (e instanceof Error ? e.message : f);

/** Admin -> Content -> Careers: add, edit, open/close and delete job roles shown on /careers. */
export function AdminCareers() {
  usePageTitle('Careers');
  const { can } = useAdminAccess();
  const canEdit = can('content.manage');
  const list = useLoad(() => apiAdminCareers().then(r => r.data), []);
  const [editing, setEditing] = useState<AdminJob | 'new' | null>(null);
  const [busy, setBusy] = useState('');
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const jobs = list.data?.jobs ?? [];

  async function act(id: string, kind: 'open' | 'close' | 'delete') {
    if (kind === 'delete' && !window.confirm('Delete this role for good?')) return;
    setBusy(id + kind); setMsg(null);
    try {
      if (kind === 'open') await apiAdminCareerOpen(id);
      else if (kind === 'close') await apiAdminCareerClose(id);
      else await apiAdminCareerDelete(id);
      await list.refetch();
    } catch (e) { setMsg({ ok: false, text: errText(e, 'That did not work.') }); } finally { setBusy(''); }
  }

  return (
    <div>
      <AdminStudioHeader eyebrow="Edudeen team workspace · Content" title="Careers" subtitle="Roles shown on the public Careers page (/careers). Candidates apply by e-mail; no CVs are stored on the site." />
      <div className={`${ADMIN_GUTTER} pt-5 pb-10 flex flex-col gap-4`}>
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-[13px] text-slate m-0">{jobs.length} roles · {jobs.filter(j => j.status === 'open').length} open{list.data ? ` · default apply e-mail: ${list.data.fallbackEmail}` : ''}</p>
          <span className="flex-1" />
          <a href="/careers" target="_blank" rel="noreferrer" className="text-[13px] text-brand-orange inline-flex items-center gap-1">Open /careers <ExternalLink size={12} /></a>
          {canEdit && <Button size="sm" icon={<Plus size={14} />} onClick={() => setEditing('new')}>New role</Button>}
        </div>
        {msg && <p role="alert" className="text-[13px] m-0 text-error">{msg.text}</p>}
        {list.error ? <p className="text-[13px] text-error">{list.error}</p> : (
          <div className="bg-white border border-bone rounded-xl overflow-hidden">
            {list.loading && !list.data ? <p className="px-5 py-6 text-[13px] text-slate m-0">Loading…</p> : !jobs.length ? (
              <p className="px-5 py-10 text-center text-[13px] text-slate m-0">No roles yet. Press "New role" to add one. With no open roles the public page says there is nothing open and invites CVs.</p>
            ) : (
              <ul className="m-0 p-0 list-none">
                {jobs.map(j => (
                  <li key={j._id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3 border-b border-[#f0eee6] last:border-b-0">
                    <span className="min-w-0">
                      <span className="block text-[13.5px] font-semibold text-carbon truncate">{j.title}</span>
                      <span className="block text-[12px] text-slate">/careers/{j.slug} · {[j.department, j.location, JOB_TYPE_LABEL[j.type]].filter(Boolean).join(' · ')}</span>
                    </span>
                    <span className="flex flex-wrap items-center gap-2">
                      <Badge color={j.status === 'open' ? 'green' : 'gray'} dot>{j.status === 'open' ? 'Open' : 'Closed'}</Badge>
                      {canEdit && <Button size="sm" variant="outline" onClick={() => setEditing(j)}>Edit</Button>}
                      {canEdit && (j.status === 'open'
                        ? <Button size="sm" variant="outline" loading={busy === j._id + 'close'} onClick={() => void act(j._id, 'close')}>Close</Button>
                        : <Button size="sm" loading={busy === j._id + 'open'} onClick={() => void act(j._id, 'open')}>Open</Button>)}
                      {canEdit && j.status !== 'open' && <Button size="sm" variant="ghost" aria-label="Delete role" icon={<Trash2 size={14} />} className="text-error" loading={busy === j._id + 'delete'} onClick={() => void act(j._id, 'delete')} />}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>
      {editing && <JobForm job={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void list.refetch(); }} />}
    </div>
  );
}

function JobForm({ job, onClose, onSaved }: { job: AdminJob | null; onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState<JobEdit>({
    title: job?.title ?? '', slug: job?.slug ?? '', department: job?.department ?? '', location: job?.location ?? '', type: job?.type ?? 'full_time',
    remote: job?.remote ?? false, description: job?.description ?? '', requirements: job?.requirements ?? '', applyEmail: job?.applyEmail ?? '',
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const set = (p: JobEdit) => setF(prev => ({ ...prev, ...p }));
  const open = job?.status === 'open';

  async function save() {
    if ((f.title ?? '').trim().length < 3) { setError('Give the role a title of at least 3 characters.'); return; }
    setBusy(true); setError('');
    try {
      const body: JobEdit = { ...f, ...(job ? {} : { slug: undefined }) };
      if (job) await apiAdminCareerUpdate(job._id, body); else await apiAdminCareerCreate(body);
      onSaved();
    } catch (e) { setError(errText(e, 'Could not save.')); setBusy(false); }
  }

  return (
    <Modal mobileSheet title={job ? 'Edit role' : 'New role'} width={640} onClose={onClose} footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={busy} onClick={() => void save()}>Save</Button>
    </>}>
      <div className="flex flex-col gap-3">
        <Input label="Title" value={f.title ?? ''} onChange={e => set({ title: e.target.value })} placeholder="Content editor" />
        {job && <Input label="Web address" value={f.slug ?? ''} disabled={open} onChange={e => set({ slug: e.target.value })} />}
        <div className="grid sm:grid-cols-2 gap-3">
          <Input label="Team (optional)" value={f.department ?? ''} onChange={e => set({ department: e.target.value })} placeholder="Content" />
          <Input label="Location (optional)" value={f.location ?? ''} onChange={e => set({ location: e.target.value })} placeholder="Lahore" />
        </div>
        <div className="grid sm:grid-cols-2 gap-3 items-end">
          <label className="flex flex-col gap-1 text-[13px] text-carbon">Type
            <select className="min-h-[44px] rounded-lg border border-bone px-3 bg-white" value={f.type} onChange={e => set({ type: e.target.value as JobType })}>
              {(Object.keys(JOB_TYPE_LABEL) as JobType[]).map(t => <option key={t} value={t}>{JOB_TYPE_LABEL[t]}</option>)}
            </select>
          </label>
          <label className="flex items-center gap-2 text-[13px] text-carbon min-h-[44px]"><input type="checkbox" checked={!!f.remote} onChange={e => set({ remote: e.target.checked })} /> Remote possible</label>
        </div>
        <Textarea label="About the role (at least 80 characters to open it)" rows={6} value={f.description ?? ''} onChange={e => set({ description: e.target.value })} />
        <Textarea label="What we are looking for (optional)" rows={4} value={f.requirements ?? ''} onChange={e => set({ requirements: e.target.value })} />
        <p className="m-0 text-[11.5px] text-slate">Text rules: blank line = new paragraph · lines starting with "- " = bullet list · **bold**.</p>
        <Input label="Apply e-mail (optional, default is used when empty)" value={f.applyEmail ?? ''} onChange={e => set({ applyEmail: e.target.value })} placeholder="careers@edudeen.com" />
        {error && <p role="alert" className="m-0 text-[12.5px] text-error">{error}</p>}
      </div>
    </Modal>
  );
}

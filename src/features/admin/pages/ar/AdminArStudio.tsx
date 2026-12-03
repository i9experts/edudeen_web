import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { Plus, Tags } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { usePageSize } from '@/hooks/usePageSize';
import { AdminStudioHeader, ADMIN_GUTTER } from '@/features/admin/components/studio';
import { EntitySearchSelect } from '@/features/admin/components/analytics/EntitySearchSelect';
import { searchStoresByName } from '@/api/services/adminStoreLookup';
import { Button, Input, SearchInput, Select, Textarea } from '@/components/comman/ui';
import { Modal } from '@/components/comman/ui/Modal';
import { ListFooter } from '@/components/comman/ui/ListFooter';
import { useAdminAccess } from '@/hooks/admin/useAdminAccess';
import { localeDate } from '@/utils/localeTime';
import { AR_STATUS_LABEL, apiAdminArCreate, apiAdminArList, money, type ArStatus, type ArSummary } from '@/api/services/ar';
import { ArStatusBadge } from '@/features/ar/ArShared';
import { RateCardModal } from './ArRateCard';

const FILTERS: { id: string; label: string; statuses?: ArStatus[] }[] = [
  { id: 'open', label: 'Open' },
  { id: 'new', label: AR_STATUS_LABEL.new },
  { id: 'quoted', label: AR_STATUS_LABEL.quoted },
  { id: 'accepted', label: AR_STATUS_LABEL.accepted },
  { id: 'in_production', label: AR_STATUS_LABEL.in_production },
  { id: 'in_review', label: AR_STATUS_LABEL.in_review },
  { id: 'approved', label: AR_STATUS_LABEL.approved },
  { id: 'live', label: AR_STATUS_LABEL.live },
  { id: 'all', label: 'All' },
];

/** Super Admin AR Studio: the AR request queue (sellers' requests and projects opened after a pitch). */
export function AdminArStudio() {
  usePageTitle('AR Studio');
  const navigate = useNavigate();
  const { can } = useAdminAccess();
  const canManage = can('ar.manage');
  const [params, setParams] = useSearchParams();
  const status = params.get('status') || 'open';
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = usePageSize('admin-ar');
  const [data, setData] = useState<{ rows: ArSummary[]; total: number; counts: Record<string, number>; revenue: { currency: string; amount: number }[] } | null>(null);
  const [error, setError] = useState('');
  const [creating, setCreating] = useState(false);
  const [rateCard, setRateCard] = useState(false);

  const load = useCallback(() => {
    apiAdminArList({ status: status === 'all' ? undefined : status, search: search || undefined, page, limit: pageSize })
      .then(r => { setData(r.data); setError(''); })
      .catch(e => setError(e instanceof Error ? e.message : 'Could not load AR projects'));
  }, [status, search, page, pageSize]);
  useEffect(() => { load(); }, [load]);

  const counts = data?.counts ?? {};
  const openCount = Object.entries(counts).filter(([k]) => !['live', 'cancelled', 'declined', 'paused'].includes(k)).reduce((s, [, n]) => s + n, 0);

  return (
    <div>
      <AdminStudioHeader
        eyebrow="Edudeen team workspace · Commerce"
        title="AR Studio"
        subtitle="Augmented reality for publishers' books: requests, quotes, payments, building and scans."
        actions={<div className="flex gap-2">
          <Button size="sm" variant="outline" icon={<Tags size={14} />} onClick={() => setRateCard(true)}>Rate card</Button>
          {canManage && <Button size="sm" icon={<Plus size={14} />} onClick={() => setCreating(true)}>New project</Button>}
        </div>}
      />
      <div className={`${ADMIN_GUTTER} pt-5 pb-8 flex flex-col gap-4`}>
        <div className="grid gap-3 sm:grid-cols-4">
          <Tile label="Open projects" value={openCount.toLocaleString()} />
          <Tile label="Waiting for a quote" value={(counts.new ?? 0).toLocaleString()} />
          <Tile label="Live books" value={(counts.live ?? 0).toLocaleString()} />
          <Tile label="Received" value={data?.revenue.length ? data.revenue.map(r => money(r.amount, r.currency)).join(' · ') : '—'} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {FILTERS.map(f => {
            const n = f.id === 'open' ? openCount : f.id === 'all' ? null : counts[f.id] ?? 0;
            const on = status === f.id;
            return (
              <button key={f.id} type="button" aria-pressed={on} onClick={() => { setPage(1); setParams(f.id === 'open' ? {} : { status: f.id }); }}
                className={`rounded-full border px-3 py-1.5 text-[12.5px] font-semibold cursor-pointer ${on ? 'bg-carbon text-white border-carbon' : 'bg-white text-charcoal border-bone hover:bg-cream'}`}>
                {f.label}{n !== null && <span className={on ? 'opacity-80' : 'text-slate'}> {n}</span>}
              </button>
            );
          })}
          <SearchInput value={search} onChange={v => { setSearch(v); setPage(1); }} placeholder="Book title or code…" className="ms-auto w-[220px]" />
        </div>
        {error && <p role="alert" className="m-0 text-[13px] text-error">{error}</p>}
        <div className="rounded-xl border border-bone bg-white overflow-x-auto">
          <table className="w-full text-[13px] border-collapse min-w-[760px]">
            <thead>
              <tr className="text-slate bg-cream/60">
                <th className="text-start font-medium px-4 py-2.5">Book</th>
                <th className="text-start font-medium px-4 py-2.5">Store</th>
                <th className="text-start font-medium px-4 py-2.5">Status</th>
                <th className="text-end font-medium px-4 py-2.5">Quote</th>
                <th className="text-end font-medium px-4 py-2.5">Paid</th>
                <th className="text-end font-medium px-4 py-2.5">Pages</th>
                <th className="text-end font-medium px-4 py-2.5">Updated</th>
              </tr>
            </thead>
            <tbody>
              {!data && <tr><td colSpan={7} className="px-4 py-8"><div className="h-6 rounded bg-cream animate-pulse" /></td></tr>}
              {data?.rows.length === 0 && <tr><td colSpan={7} className="px-4 py-10 text-center text-slate">No AR projects here.</td></tr>}
              {data?.rows.map(r => (
                <tr key={r._id} className="border-t border-bone hover:bg-cream/50 cursor-pointer" onClick={() => navigate(`/admin/ar/${r._id}`)}>
                  <td className="px-4 py-2.5">
                    <Link to={`/admin/ar/${r._id}`} className="font-semibold text-carbon no-underline" onClick={e => e.stopPropagation()}>{r.title}</Link>
                    <div className="text-[11.5px] text-slate">{r.code}{r.source === 'admin' ? ' · opened by Edudeen' : ''}{r.lastMessageFrom === 'seller' ? ' · new message' : ''}</div>
                  </td>
                  <td className="px-4 py-2.5 text-charcoal">{r.storeName}</td>
                  <td className="px-4 py-2.5"><ArStatusBadge status={r.status} />{r.awaitingProof && <div className="text-[11.5px] font-semibold text-warning-text mt-1">Receipt to check</div>}</td>
                  <td className="px-4 py-2.5 text-end tabular-nums">{money(r.total, r.currency)}</td>
                  <td className="px-4 py-2.5 text-end tabular-nums">{r.paid ? money(r.paid, r.currency) : '—'}</td>
                  <td className="px-4 py-2.5 text-end tabular-nums">{r.pageCount || r.requestedPages || 0}</td>
                  <td className="px-4 py-2.5 text-end text-slate">{localeDate(new Date(r.updatedAt), { dateStyle: 'medium' })}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {data && <ListFooter page={page} perPage={pageSize} total={data.total} label="projects" onPageChange={setPage} onPerPageChange={n => { setPageSize(n); setPage(1); }} />}
      </div>
      {creating && <CreateModal onClose={() => setCreating(false)} onCreated={id => navigate(`/admin/ar/${id}`)} />}
      {rateCard && <RateCardModal canManage={canManage} onClose={() => setRateCard(false)} />}
    </div>
  );
}

function Tile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl border border-bone bg-white px-4 py-3">
      <div className="text-[20px] font-bold text-carbon tabular-nums truncate">{value}</div>
      <div className="text-[12px] text-slate">{label}</div>
    </div>
  );
}

function CreateModal({ onClose, onCreated }: { onClose: () => void; onCreated: (id: string) => void }) {
  const [storeId, setStoreId] = useState('');
  const [f, setF] = useState({ title: '', pageCount: '10', description: '', language: 'both' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async () => {
    setBusy(true); setError('');
    try {
      const r = await apiAdminArCreate({ storeId, title: f.title, pageCount: Number(f.pageCount), description: f.description, language: f.language as 'en' | 'ur' | 'both' });
      onCreated(r.data._id);
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not create the project'); } finally { setBusy(false); }
  };
  return (
    <Modal title="New AR project" onClose={onClose} width={560} mobileSheet footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={busy} disabled={!storeId || !f.title.trim() || f.description.trim().length < 10} onClick={() => { void submit(); }}>Create</Button>
    </>}>
      <div className="flex flex-col gap-3">
        <p className="m-0 text-[13px] text-slate">For a publisher you pitched: the project appears in their AR Studio, where they accept the quote and pay.</p>
        <EntitySearchSelect label="Store" placeholder="Search by store name…" selectedId={storeId} onSelect={o => setStoreId(o?.id ?? '')} search={searchStoresByName} />
        <Input label="Book title" value={f.title} onChange={e => setF(s => ({ ...s, title: e.target.value }))} maxLength={150} />
        <div className="grid gap-3 sm:grid-cols-2">
          <Input label="AR pages" type="number" min={1} max={1000} value={f.pageCount} onChange={e => setF(s => ({ ...s, pageCount: e.target.value }))} />
          <Select label="Language" value={f.language} onChange={e => setF(s => ({ ...s, language: e.target.value }))}>
            <option value="both">English and Urdu</option><option value="en">English</option><option value="ur">Urdu</option>
          </Select>
        </div>
        <Textarea label="What was agreed" rows={4} value={f.description} onChange={e => setF(s => ({ ...s, description: e.target.value }))} maxLength={4000} />
        {error && <p role="alert" className="m-0 text-[13px] text-error">{error}</p>}
      </div>
    </Modal>
  );
}

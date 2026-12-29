import { useUrlParam, useUrlPage } from '@/hooks/useUrlParam';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useModerationStats, useModerationQueue, useModerationActions } from '@/hooks/admin/useAdminModeration';
import type { ModerationReportRow, ModerationTargetType, RiskLevel } from '@/api/services/moderation/adminModeration';
import { Table, Badge, Button, Modal, SkeletonBox, SearchInput, FilterDropdown, MetricCard } from '@/components/comman/ui';
import { AdminStudioHeader } from '@/features/admin/components/studio';
import type { TableColumn } from '@/components/comman/ui';
import type { BadgeColor } from '@/types';
import { AnalyticsErrorState } from '@/components/comman/analytics/AnalyticsErrorState';
import { formatDate } from '@/components/comman/analytics/format';
import { AlertCircle, AlertTriangle, Info, SearchX, Eye, Check, Trash2, ShieldCheck, ClipboardCheck, Loader2, Play } from 'lucide-react';
import { safeHttpUrl } from '@/utils/safeRedirect';
import { useToast } from '@/contexts/ToastContext';
import type { LucideIcon } from 'lucide-react';
import { usePageSize } from '@/hooks/usePageSize';

const RISK: Record<RiskLevel, { label: string; color: BadgeColor; Icon: LucideIcon }> = {
  high:   { label: 'High',   color: 'red',    Icon: AlertCircle },
  medium: { label: 'Medium', color: 'yellow', Icon: AlertTriangle },
  low:    { label: 'Low',    color: 'gray',   Icon: Info },
};

const TYPE_COLOR: Record<ModerationTargetType, BadgeColor> = { listing: 'blue', seller: 'orange', review: 'gray' };
const TYPE_LABEL: Record<ModerationTargetType, string> = { listing: 'Listing', seller: 'Seller', review: 'Review' };

const TYPE_OPTIONS = [
  { value: 'listing', label: 'Listing' },
  { value: 'seller', label: 'Seller' },
  { value: 'review', label: 'Review' },
];
const RISK_OPTIONS = [
  { value: 'high', label: 'High' },
  { value: 'medium', label: 'Medium' },
  { value: 'low', label: 'Low' },
];

/** Readable names for the buyer "Report this resource" reason codes (older reports keep their own text). */
const PRODUCT_REASON_LABEL: Record<string, string> = {
  copyright: 'Copyright',
  wrong_content: 'Wrong content',
  offensive: 'Offensive or unsuitable',
  spam: 'Spam or misleading',
  other: 'Other',
  file_wont_open: 'File problem: does not open',
  file_wrong_content: 'File problem: wrong content',
  file_missing_pages: 'File problem: pages missing',
  file_other: 'File problem: other',
};

function RiskBadge({ risk }: { risk: RiskLevel }) {
  const r = RISK[risk];
  return <Badge color={r.color} size="sm"><r.Icon size={10} /> {r.label}</Badge>;
}

/** Photos + video attached to a reported review (open in a new tab). */
function ReviewMediaThumbs({ media }: { media?: ModerationReportRow['reviewMedia'] }) {
  const photos = (media?.photos ?? []).map(u => safeHttpUrl(u)).filter((u): u is string => !!u);
  const video = media?.video ? safeHttpUrl(media.video.url) : null;
  const poster = media?.video?.posterUrl ? safeHttpUrl(media.video.posterUrl) : null;
  if (photos.length === 0 && !video) return null;
  return (
    <div>
      <p className="text-[12px] font-medium text-graphite mb-1">Photos and video in the review</p>
      <div className="flex flex-wrap gap-2">
        {photos.map((u, i) => (
          <a key={u} href={u} target="_blank" rel="noopener noreferrer" className="block w-16 h-16 rounded-lg overflow-hidden border border-bone">
            <img src={u} alt={`Review photo ${i + 1}`} loading="lazy" className="w-full h-full object-cover" />
          </a>
        ))}
        {video && (
          <a href={video} target="_blank" rel="noopener noreferrer" aria-label="Open review video"
            className="relative block w-16 h-16 rounded-lg overflow-hidden border border-bone bg-charcoal">
            {poster && <img src={poster} alt="" loading="lazy" className="w-full h-full object-cover" />}
            <span className="absolute inset-0 flex items-center justify-center text-white"><Play size={20} fill="currentColor" /></span>
          </a>
        )}
      </div>
    </div>
  );
}

// ── Report detail modal ───────────────────────────────────────────────────────
function ReportDetailModal({ report, onClose, onDone, onRemove }: {
  report: ModerationReportRow; onClose: () => void; onDone: (msg: string) => void; onRemove: (note: string) => void;
}) {
  const { approve, markReviewed, hideListing, processingId, error } = useModerationActions();
  const [busy, setBusy] = useState<'approve' | 'review' | 'hide' | null>(null);
  const [note, setNote] = useState('');
  const [confirmHide, setConfirmHide] = useState(false);
  const canHide = report.targetType === 'listing' && (report.listingStatus === 'active' || report.listingStatus === 'scheduled');

  async function handleHide() {
    setBusy('hide');
    const ok = await hideListing(report._id, note.trim() || undefined);
    setBusy(null);
    if (ok) onDone('Listing hidden and report closed');
  }

  async function handleApprove() {
    setBusy('approve');
    const ok = await approve(report._id, note.trim() || undefined);
    setBusy(null);
    if (ok) onDone(report.targetType === 'review' ? 'Report dismissed' : 'Report approved');
  }

  async function handleMarkReviewed() {
    setBusy('review');
    const ok = await markReviewed(report._id);
    setBusy(null);
    if (ok) onDone('Report marked as reviewed');
  }

  const working = processingId === report._id;

  return (
    <Modal mobileSheet
      title="Report Details"
      onClose={onClose}
      footer={<div className="flex w-full flex-wrap items-center justify-end gap-2">
        <Button variant="ghost" onClick={onClose}>Close</Button>
        {report.status !== 'reviewed' && (
          <Button variant="outline" onClick={handleMarkReviewed} loading={busy === 'review'} disabled={working}>Mark reviewed</Button>
        )}
        <Button variant="secondary" onClick={handleApprove} loading={busy === 'approve'} disabled={working}>
          {report.targetType === 'review' ? 'Dismiss report' : 'Approve — No Action'}
        </Button>
        {canHide && (
          confirmHide
            ? <Button variant="danger" onClick={handleHide} loading={busy === 'hide'} disabled={working}>Confirm hide listing</Button>
            : <Button variant="outline" onClick={() => setConfirmHide(true)} disabled={working}>Hide listing</Button>
        )}
        <Button variant="danger" onClick={() => onRemove(note.trim())} disabled={working}>
          {report.targetType === 'seller' ? 'Suspend' : report.targetType === 'review' ? 'Remove review' : 'Remove'}
        </Button>
      </div>}
    >
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-2">
          <Badge color={TYPE_COLOR[report.targetType]} size="sm">{TYPE_LABEL[report.targetType]}</Badge>
          <RiskBadge risk={report.riskLevel} />
        </div>
        <div>
          <p className="text-[13px] font-semibold text-charcoal">{report.itemLabel}</p>
          {report.sellerName && <p className="text-[12px] text-slate">Seller: {report.sellerName}</p>}
          {report.targetType === 'listing' && report.listingSlug && (
            <Link to={`/product/${report.listingSlug}`} target="_blank" className="text-[13px] text-brand-royal underline">Open the product page{report.listingStatus ? ` (${report.listingStatus})` : ''}</Link>
          )}
        </div>
        <div>
          <p className="text-[12px] font-medium text-graphite mb-1">Reason</p>
          <p className="text-[13px] text-charcoal">{PRODUCT_REASON_LABEL[report.reason] ?? report.reason}</p>
        </div>
        {canHide && (
          <>
            <p className="text-[12px] text-slate bg-cream border border-bone rounded-md px-2.5 py-2">
              Hide listing takes the product off the marketplace (the seller can reactivate it) and closes this report. The note below is the reason that is logged.
            </p>
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-medium text-graphite">Note (optional)</span>
              <textarea value={note} onChange={e => setNote(e.target.value.slice(0, 300))} rows={2} maxLength={300}
                className="w-full border border-bone rounded-lg px-3 py-2 text-[13px] text-charcoal outline-none box-border resize-y" />
            </label>
          </>
        )}
        {report.details && (
          <div>
            <p className="text-[12px] font-medium text-graphite mb-1">Details</p>
            <p className="text-[13px] text-charcoal leading-[1.6]">{report.details}</p>
          </div>
        )}
        <p className="text-[12px] text-slate">
          Reported {formatDate(report.createdAt)}{report.status === 'reviewed' ? ' · Marked reviewed' : ''}
        </p>
        {report.targetType === 'review' && (
          <>
            {report.orderId && (
              <Link to={`/admin/orders?order=${report.orderId}`} target="_blank" className="text-[13px] text-brand-royal underline">View the order</Link>
            )}
            <ReviewMediaThumbs media={report.reviewMedia} />
            <p className="text-[12px] text-slate bg-cream border border-bone rounded-md px-2.5 py-2">
              Dismissing closes this report and keeps the review published. Removing hides the review and updates the product's and store's star rating.
              {report.reporterRole === 'seller' ? ' The seller is told your decision and note.' : ''}
            </p>
            <label className="flex flex-col gap-1">
              <span className="text-[12px] font-medium text-graphite">Note (optional, shown to the seller)</span>
              <textarea value={note} onChange={e => setNote(e.target.value.slice(0, 300))} rows={2} maxLength={300}
                className="w-full border border-bone rounded-lg px-3 py-2 text-[13px] text-charcoal outline-none box-border resize-y" />
            </label>
          </>
        )}
        {error && <p className="text-[12px] text-error">{error}</p>}
      </div>
    </Modal>
  );
}

export function AdminModeration() {
  usePageTitle('Moderation');
  const { data: stats, loading: statsLoading, error: statsError, refetch: refetchStats } = useModerationStats();

  const [search, setSearch] = useUrlParam('q');
  const [typeFilter, setTypeFilter] = useUrlParam('type');
  const [riskFilter, setRiskFilter] = useUrlParam('risk');
  const [page, setPage] = useUrlPage();
  const [perPage, setPerPage] = usePageSize('admin.moderation');

  const query = useMemo(
    () => ({
      search: search || undefined,
      targetType: (typeFilter || undefined) as ModerationTargetType | undefined,
      riskLevel: (riskFilter || undefined) as RiskLevel | undefined,
      page,
      limit: perPage,
    }),
    [search, typeFilter, riskFilter, page, perPage],
  );

  const { data, loading, error, refetch } = useModerationQueue(query);
  const { approve, remove, markReviewed, processingId, error: actionError } = useModerationActions();
  const toast = useToast();

  const [viewing, setViewing] = useState<ModerationReportRow | null>(null);
  const [removing, setRemoving] = useState<ModerationReportRow | null>(null);
  const [removeNote, setRemoveNote] = useState('');

  function refreshAll() { refetchStats(); refetch(); }

  async function handleApprove(report: ModerationReportRow) {
    const ok = await approve(report._id);
    if (ok) { toast.success(report.targetType === 'review' ? 'Report dismissed' : 'Report approved'); refreshAll(); }
  }

  async function handleMarkReviewed(report: ModerationReportRow) {
    const ok = await markReviewed(report._id);
    if (ok) { toast.success('Report marked as reviewed'); refreshAll(); }
  }

  async function handleRemove() {
    if (!removing) return;
    const target = removing.targetType;
    const ok = await remove(removing._id, removeNote || undefined);
    if (ok) {
      setRemoving(null);
      setRemoveNote('');
      toast.success(target === 'seller' ? 'Seller suspended' : target === 'review' ? 'Review removed' : 'Listing removed');
      refreshAll();
    }
  }

  const columns: TableColumn<ModerationReportRow>[] = [
    { key: 'targetType', header: 'Type', render: (r) => <Badge color={TYPE_COLOR[r.targetType]} size="sm">{TYPE_LABEL[r.targetType]}</Badge> },
    { key: 'itemLabel', header: 'Item', render: (r) => <p className="text-[13px] font-medium text-charcoal max-w-[180px] truncate m-0">{r.itemLabel}</p> },
    { key: 'sellerName', header: 'Seller', render: (r) => <span className="text-[13px] text-graphite whitespace-nowrap">{r.sellerName ?? '—'}</span> },
    { key: 'reason', header: 'Reason', render: (r) => <span className="text-[13px] text-graphite max-w-[200px] block truncate">{PRODUCT_REASON_LABEL[r.reason] ?? r.reason}</span> },
    { key: 'riskLevel', header: 'Risk', render: (r) => <RiskBadge risk={r.riskLevel} /> },
    { key: 'createdAt', header: 'Reported', render: (r) => <span className="text-[13px] text-slate whitespace-nowrap">{formatDate(r.createdAt)}</span> },
    {
      key: 'actions',
      header: 'Actions',
      render: (r) => (
        <div className="flex gap-[6px]">
          <Button size="xs" variant="outline" icon={<Eye size={11} />} onClick={() => setViewing(r)}>Review</Button>
          {r.status === 'reviewed' ? (
            <Badge color="gray" size="sm">Reviewed</Badge>
          ) : (
            <Button size="xs" variant="outline" icon={<ClipboardCheck size={11} />} disabled={processingId === r._id} onClick={() => handleMarkReviewed(r)}>
              Mark reviewed
            </Button>
          )}
          <Button size="xs" variant="secondary" icon={<Check size={11} />} disabled={processingId === r._id} onClick={() => handleApprove(r)}>
            {r.targetType === 'review' ? 'Dismiss report' : 'Approve'}
          </Button>
          {/* "Remove" delists a listing, suspends a seller, or hides a review
              (and recomputes its product/store rating) — server-side. */}
          <Button size="xs" variant="danger" icon={<Trash2 size={11} />} disabled={processingId === r._id} onClick={() => setRemoving(r)}>
            {r.targetType === 'seller' ? 'Suspend' : 'Remove'}
          </Button>
          {processingId === r._id && <Loader2 size={13} className="animate-spin text-slate self-center" />}
        </div>
      ),
    },
  ];

  return (
    <>
      <AdminStudioHeader eyebrow="Edudeen team workspace · People" title="Content Moderation" subtitle="Review flagged listings, sellers, and reports." />
      <div className="px-4 sm:px-7 pt-6 pb-8 flex flex-col gap-5">
      {actionError && <div className="bg-error-bg border border-error-border rounded-lg px-4 py-2.5 text-[12.5px] text-error">{actionError}</div>}

      {statsError ? (
        <AnalyticsErrorState message={statsError} onRetry={refetchStats} />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {statsLoading && !stats ? (
            Array.from({ length: 4 }).map((_, i) => <SkeletonBox key={i} height={92} rounded="10px" />)
          ) : stats ? (
            <>
              <MetricCard label="Queue Total" value={String(stats.queueTotal)} sub="Items to review" />
              <MetricCard label="Urgent" value={String(stats.urgent)} sub="High-risk flags" />
              <MetricCard label="Approved Today" value={String(stats.approvedToday)} />
              <MetricCard label="Avg Review Time" value={`${stats.avgReviewMinutes} min`} />
            </>
          ) : null}
        </div>
      )}

      <div className="bg-white border border-bone rounded-xl overflow-hidden">
        <div className="px-5 py-[14px] border-b border-bone flex gap-[10px] items-center flex-wrap">
          <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search flagged items…" className="flex-1 max-w-[280px]" />
          <FilterDropdown placeholder="All Types" options={TYPE_OPTIONS} value={typeFilter} onChange={(v) => { setTypeFilter(v); setPage(1); }} />
          <FilterDropdown placeholder="All Priority" options={RISK_OPTIONS} value={riskFilter} onChange={(v) => { setRiskFilter(v); setPage(1); }} />
        </div>

        {error ? (
          <div className="p-5"><AnalyticsErrorState message={error} onRetry={refetch} /></div>
        ) : (
          <Table
            columns={columns}
            data={data?.items ?? []}
            keyExtractor={(r) => r._id}
            loading={loading}
            emptyState={search || typeFilter || riskFilter
              ? { icon: <SearchX size={28} className="text-slate/50" />, title: 'No flagged items match your filters', description: 'Try adjusting your search or clearing the type/priority filters.' }
              : { icon: <ShieldCheck size={28} className="text-slate/50" />, title: 'Nothing to review', description: 'Reports appear here when buyers or sellers report a listing, a seller or a review. There are no open reports right now.' }}
            pagination={{ page, total: data?.total ?? 0, perPage, onChange: setPage, onPerPageChange: (n: number) => { setPerPage(n); setPage(1); }, label: 'reports' }}
          />
        )}
      </div>

      {viewing && (
        <ReportDetailModal
          report={viewing}
          onClose={() => setViewing(null)}
          onDone={msg => { setViewing(null); toast.success(msg); refreshAll(); }}
          onRemove={note => { setRemoving(viewing); setRemoveNote(note); setViewing(null); }}
        />
      )}

      {removing && (
        <Modal mobileSheet
          title="Remove Flagged Item"
          onClose={() => setRemoving(null)}
          footer={<>
            <Button variant="ghost" onClick={() => setRemoving(null)}>Cancel</Button>
            <Button variant="danger" onClick={handleRemove} loading={processingId === removing._id}>
              {removing.targetType === 'seller' ? 'Suspend Seller' : removing.targetType === 'review' ? 'Remove Review' : 'Remove Listing'}
            </Button>
          </>}
        >
          <p className="text-[13px] text-charcoal leading-[1.6]">
            {removing.targetType === 'seller'
              ? <>Suspend "<strong>{removing.itemLabel}</strong>"? Their account will be immediately blocked from the platform.</>
              : removing.targetType === 'review'
                ? <>Remove this review ({removing.itemLabel})? It will be hidden from the product page and the product's and store's ratings will be recalculated.</>
                : <>Remove "<strong>{removing.itemLabel}</strong>" from the marketplace? It will be delisted immediately.</>}
          </p>
          {actionError && <p className="text-[12px] text-error mt-2">{actionError}</p>}
        </Modal>
      )}
      </div>
    </>
  );
}

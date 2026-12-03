import { useCallback, useEffect, useState } from 'react';
import { Mail } from 'lucide-react';
import { Table, Badge, SearchInput, FilterDropdown, MetricCard, type TableColumn } from '@/components/comman/ui';
import { AnalyticsErrorState } from '@/components/comman/analytics/AnalyticsErrorState';
import { formatDate, formatNumber } from '@/components/comman/analytics/format';
import { ExportCsvButton } from '@/features/admin/components/ExportCsvButton';
import { useUrlParam, useUrlPage } from '@/hooks/useUrlParam';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';
import { apiAdminNewsletterSubscribers, type NewsletterListData, type NewsletterSubscriberRow } from '@/api/services/adminNewsletter';

const STATUS_OPTIONS = [{ value: 'active', label: 'Subscribed' }, { value: 'unsubscribed', label: 'Unsubscribed' }];
const PER_PAGE = 25;

/** Admin -> Email alerts -> Subscribers: everyone on the newsletter list (footer / home / app-notify), with filters + CSV. */
export function SubscribersTab() {
  const [search, setSearch] = useUrlParam('q');
  const [status, setStatus] = useUrlParam('status');
  const [source, setSource] = useUrlParam('source');
  const [page, setPage] = useUrlPage('page');
  const [data, setData] = useState<NewsletterListData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback((quiet = false) => {
    if (!quiet) setLoading(true);
    setError('');
    apiAdminNewsletterSubscribers({ search, status, source, page, limit: PER_PAGE })
      .then((r) => setData(r.data))
      .catch((e) => setError(e instanceof Error ? e.message : 'Could not load subscribers.'))
      .finally(() => setLoading(false));
  }, [search, status, source, page]);

  useEffect(() => {
    const id = setTimeout(() => load(), search ? 300 : 0);
    return () => clearTimeout(id);
  }, [load, search]);
  useLiveRefresh(['newsletter'], () => load(true));

  const columns: TableColumn<NewsletterSubscriberRow>[] = [
    { key: 'email', header: 'Email', render: (r) => <span className="text-charcoal break-all">{r.email}</span> },
    { key: 'status', header: 'Status', render: (r) => <Badge color={r.isActive ? 'green' : 'gray'}>{r.isActive ? 'Subscribed' : 'Unsubscribed'}</Badge> },
    { key: 'source', header: 'Source', render: (r) => <span className="text-slate">{r.source || '-'}</span> },
    { key: 'date', header: 'Joined', render: (r) => <span className="text-slate">{r.subscribedAt ? formatDate(r.subscribedAt) : '-'}</span> },
    { key: 'left', header: 'Unsubscribed', render: (r) => <span className="text-slate">{r.unsubscribedAt ? formatDate(r.unsubscribedAt) : '-'}</span> },
  ];

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <MetricCard label="Total on the list" value={data ? formatNumber(data.stats.total) : '-'} />
        <MetricCard label="Subscribed" value={data ? formatNumber(data.stats.active) : '-'} sub="These receive the weekly digest" />
        <MetricCard label="Unsubscribed" value={data ? formatNumber(data.stats.unsubscribed) : '-'} />
      </div>

      <div className="bg-white border border-bone rounded-xl overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 p-4 border-b border-bone">
          <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder="Search by email..." className="flex-1 min-w-[200px] max-w-[280px]" />
          <FilterDropdown placeholder="All statuses" options={STATUS_OPTIONS} value={status} onChange={(v) => { setStatus(v); setPage(1); }} />
          <FilterDropdown placeholder="All sources" options={(data?.sources ?? []).map((s) => ({ value: s, label: s }))} value={source} onChange={(v) => { setSource(v); setPage(1); }} />
          <span className="ms-auto"><ExportCsvButton kind="newsletter" params={{ search, status, source }} /></span>
        </div>
        {error ? (
          <div className="p-5"><AnalyticsErrorState message={error} onRetry={() => load()} /></div>
        ) : (
          <Table
            cardsBelow="md"
            columns={columns}
            data={data?.items ?? []}
            keyExtractor={(r) => r.id}
            loading={loading}
            emptyState={{ icon: <Mail size={28} className="text-slate/50" />, title: 'No subscribers match', description: 'People who sign up from the website footer or home page appear here.' }}
            pagination={{ page, total: data?.total ?? 0, perPage: PER_PAGE, onChange: setPage, label: 'subscribers' }}
          />
        )}
      </div>
    </div>
  );
}

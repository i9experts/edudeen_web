import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Mail, MessageSquare, Users } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { usePageSize } from '@/hooks/usePageSize';
import { StorePageHeader, useStoreWorkspace } from '@/components/layouts/StoreLayout';
import { Badge, Table, type TableColumn } from '@/components/comman/ui';
import { SearchInput } from '@/components/comman/ui/SearchInput';
import { formatPrice } from '@/utils/formatPrice';
import { localeDate } from '@/utils/localeTime';
import { errorMessage } from '@/utils/bulkRun';
import { apiShopifyContacts, type ShopifyContact, type ShopifyContactSort } from '@/api/services/shopifyImport';

const SORTS: { value: ShopifyContactSort; label: string }[] = [
  { value: 'spent', label: 'Most spent' },
  { value: 'orders', label: 'Most orders' },
  { value: 'recent', label: 'Latest order' },
  { value: 'name', label: 'Name (A–Z)' },
];

/**
 * Customers brought over from Shopify (store contacts). They are the store's own records, not Edudeen accounts:
 * nobody was signed up or e-mailed. "On Edudeen" = someone with the same e-mail has an Edudeen account.
 */
export default function ShopifyContacts() {
  usePageTitle('Shopify contacts');
  const { storeId } = useStoreWorkspace();
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = usePageSize('seller.shopifyContacts');
  const [search, setSearch] = useState('');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<ShopifyContactSort>('spent');
  const [marketing, setMarketing] = useState(false);
  const [rows, setRows] = useState<ShopifyContact[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Search runs 300 ms after the last key press and starts again at page 1.
  useEffect(() => {
    const t = setTimeout(() => { if (search.trim() !== q) { setQ(search.trim()); setPage(1); } }, 300);
    return () => clearTimeout(t);
  }, [search, q]);

  useEffect(() => {
    let alive = true;
    apiShopifyContacts(storeId, { page, limit: perPage, q, sort, marketing })
      .then(res => { if (!alive) return; setRows(res.data.contacts); setTotal(res.data.total); setError(''); })
      .catch(err => { if (alive) setError(errorMessage(err) || 'Could not load the contacts.'); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [storeId, page, perPage, q, sort, marketing]);

  const columns: TableColumn<ShopifyContact>[] = [
    {
      key: 'name', header: 'Customer',
      render: c => (
        <div className="min-w-0 max-w-[260px]">
          <p className="m-0 font-semibold text-carbon truncate flex items-center gap-1.5">
            {c.name}
            {c.onEdudeen && <Badge color="green" size="sm">On Edudeen</Badge>}
          </p>
          {c.email && <p className="m-0 text-[12px] text-slate truncate">{c.email}</p>}
          {c.phone && <p className="m-0 text-[12px] text-slate truncate">{c.phone}</p>}
        </div>
      ),
    },
    { key: 'place', header: 'City / country', render: c => <span className="text-graphite">{[c.city, c.country].filter(Boolean).join(', ') || '—'}</span> },
    { key: 'orders', header: 'Orders', render: c => <span className="text-carbon">{c.ordersCount.toLocaleString()}</span> },
    { key: 'spent', header: 'Total spent', render: c => <span className="font-semibold text-carbon whitespace-nowrap">{formatPrice(c.totalSpent, c.currency || undefined)}</span> },
    { key: 'last', header: 'Last order', hideBelowXl: true, render: c => <span className="text-slate whitespace-nowrap">{c.lastOrderAt ? localeDate(new Date(c.lastOrderAt), { day: 'numeric', month: 'short', year: 'numeric' }) : '—'}</span> },
    {
      key: 'consent', header: 'Marketing',
      render: c => (
        <span className="flex flex-wrap gap-1">
          {c.acceptsEmailMarketing && <Badge color="blue" size="sm"><Mail size={11} className="inline -mt-px me-0.5" />Email</Badge>}
          {c.acceptsSmsMarketing && <Badge color="blue" size="sm"><MessageSquare size={11} className="inline -mt-px me-0.5" />SMS</Badge>}
          {!c.acceptsEmailMarketing && !c.acceptsSmsMarketing && <span className="text-[12px] text-slate">No consent</span>}
        </span>
      ),
    },
  ];

  return (
    <>
      <StorePageHeader title="Shopify contacts" subtitle="Customers brought over from your Shopify store." />
      <div className="px-4 md:px-7 pt-4 pb-8 flex flex-col gap-4">
        <Link to={`/store/${storeId}/customer/list`} className="self-start inline-flex items-center gap-1.5 min-h-[36px] text-[13px] font-semibold text-brand-orange no-underline hover:underline">
          <ArrowLeft size={14} /> Edudeen customers
        </Link>
        <p className="m-0 rounded-lg bg-cream/70 px-3 py-2.5 text-[12.5px] text-graphite">
          These are your own customer records from Shopify. They are <strong>not</strong> Edudeen accounts and nobody was e-mailed. Only message people who agreed to marketing.
          A green <strong>On Edudeen</strong> badge means the same e-mail now has an Edudeen account.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <SearchInput value={search} onChange={setSearch} placeholder="Search name, email, phone or tag" aria-label="Search contacts" className="flex-1 min-w-[220px] max-w-[420px]" />
          <select aria-label="Sort contacts" value={sort} onChange={e => { setSort(e.target.value as ShopifyContactSort); setPage(1); }} className="h-10 rounded-md border border-bone bg-white px-3 text-[13px] text-carbon">
            {SORTS.map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
          </select>
          <label className="inline-flex items-center gap-2 text-[13px] text-graphite cursor-pointer min-h-[40px]">
            <input type="checkbox" checked={marketing} onChange={e => { setMarketing(e.target.checked); setPage(1); }} className="size-4 accent-brand-orange" />
            Agreed to email marketing
          </label>
        </div>
        {error && <p role="alert" className="m-0 text-[13px] text-error">{error}</p>}
        <div className="bg-white border border-bone rounded-xl overflow-hidden">
          <Table
            columns={columns}
            data={rows}
            keyExtractor={c => c._id}
            loading={loading && rows.length === 0}
            emptyState={{ icon: <Users size={26} className="text-brand-orange opacity-60" />, title: q || marketing ? 'No contacts match' : 'No Shopify contacts yet', description: q || marketing ? 'Try another search or clear the filter.' : 'Import your customers from the Move from Shopify page.' }}
            pagination={{ page, total, perPage, onChange: setPage, onPerPageChange: (n: number) => { setPerPage(n); setPage(1); }, label: 'contacts' }}
          />
        </div>
      </div>
    </>
  );
}

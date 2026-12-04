import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button, Input, SearchInput, Select } from '@/components/comman/ui';
import { useToast } from '@/contexts/ToastContext';
import { localeDate } from '@/utils/localeTime';
import { apiTrustAddBlock, apiTrustBlocks, apiTrustRemoveBlock } from '@/api/services/trust';
import { Card, ErrorLine, Loading } from '../growth/shared';
import { useLoad } from '../growth/growthKit';

const KIND = { phone: 'Phone', email: 'Email', address: 'Address' } as const;

/** Phones, emails and delivery addresses that may not use cash on delivery (they can still pay online). */
export function BlocklistTab({ canManage }: { canManage: boolean }) {
  const toast = useToast();
  const [kind, setKind] = useState('');
  const [search, setSearch] = useState('');
  const { data, error, loading, reload } = useLoad(() => apiTrustBlocks({ kind: kind || undefined, search: search || undefined }), [kind, search]);
  const [form, setForm] = useState({ kind: 'phone', value: '', reason: '' });
  const [busy, setBusy] = useState(false);

  return (
    <div className="flex flex-col gap-4">
      {canManage && (
        <Card title="Add to the blocklist" subtitle="Matches however it is written (0300-1234567 = +92 300 1234567; addresses ignore spacing and commas). Buyers keep online payment.">
          <div className="grid gap-2 sm:grid-cols-[140px_1fr_1fr_auto] items-end">
            <Select label="Type" value={form.kind} onChange={e => setForm(f => ({ ...f, kind: e.target.value }))}>
              <option value="phone">Phone</option><option value="email">Email</option><option value="address">Address</option>
            </Select>
            <Input label={form.kind === 'address' ? 'Full address (house, street, area, city)' : form.kind === 'email' ? 'Email' : 'Mobile number'} value={form.value} maxLength={200} onChange={e => setForm(f => ({ ...f, value: e.target.value }))} />
            <Input label="Reason" value={form.reason} maxLength={300} onChange={e => setForm(f => ({ ...f, reason: e.target.value }))} placeholder="e.g. 3 fake orders in October" />
            <Button size="sm" icon={<Plus size={13} />} loading={busy} disabled={!form.value.trim()} onClick={async () => {
              setBusy(true);
              try { await apiTrustAddBlock(form); setForm(f => ({ ...f, value: '', reason: '' })); toast.success('Added'); reload(); }
              catch (e) { toast.error(e instanceof Error ? e.message : 'Could not add'); } finally { setBusy(false); }
            }}>Add</Button>
          </div>
        </Card>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-[150px]">
          <Select aria-label="Type" value={kind} onChange={e => setKind(e.target.value)}>
            <option value="">All types</option><option value="phone">Phones</option><option value="email">Emails</option><option value="address">Addresses</option>
          </Select>
        </div>
        <SearchInput value={search} onChange={setSearch} placeholder="Search…" className="ms-auto w-[220px]" />
      </div>
      {error && <ErrorLine text={error} />}
      {!data && loading && <Loading h={200} />}
      {data && (
        <div className="rounded-xl border border-bone bg-white overflow-x-auto">
          <table className="w-full text-[13px] border-collapse min-w-[640px]">
            <thead><tr className="text-slate bg-cream/60"><th className="text-start font-medium px-4 py-2.5">Type</th><th className="text-start font-medium px-4 py-2.5">Value</th><th className="text-start font-medium px-4 py-2.5">Reason</th><th className="text-start font-medium px-4 py-2.5">Added</th><th /></tr></thead>
            <tbody>
              {data.length === 0 && <tr><td colSpan={5} className="px-4 py-8 text-center text-slate">The blocklist is empty.</td></tr>}
              {data.map(b => (
                <tr key={b._id} className="border-t border-bone">
                  <td className="px-4 py-2">{KIND[b.kind]}</td>
                  <td className="px-4 py-2 font-semibold text-carbon">{b.display}</td>
                  <td className="px-4 py-2 text-charcoal">{b.reason || '—'}</td>
                  <td className="px-4 py-2 text-slate whitespace-nowrap">{localeDate(new Date(b.createdAt))}{b.addedByName ? ` · ${b.addedByName}` : ''}</td>
                  <td className="px-4 py-2 text-end">
                    {canManage && <button type="button" aria-label={`Remove ${b.display}`} className="bg-transparent border-0 text-slate hover:text-error cursor-pointer" onClick={async () => {
                      try { await apiTrustRemoveBlock(b._id); toast.success('Removed'); reload(); } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not remove'); }
                    }}><Trash2 size={14} /></button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

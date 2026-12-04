import { useState } from 'react';
import { Button, Input, SearchInput } from '@/components/comman/ui';
import { useToast } from '@/contexts/ToastContext';
import { localeDate, localeDateTime } from '@/utils/localeTime';
import { apiTrustBuyer, apiTrustBuyerStatus, apiTrustBuyers, pkr, type BuyerProfile } from '@/api/services/trust';
import { Card, ErrorLine, Loading } from '../growth/shared';
import { useLoad } from '../growth/growthKit';
import { LevelBadge } from './parts';

const KIND_LABEL = { refused: 'Refused', returned: 'Returned', failed: 'Failed attempt' } as const;

/** Look up a buyer by name, email or phone; see their COD record; trust or block them. */
export function BuyersTab({ canManage }: { canManage: boolean }) {
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const results = useLoad(() => (search.trim().length >= 2 ? apiTrustBuyers(search) : Promise.resolve({ data: [] })), [search]);
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,320px)_1fr]">
      <div className="flex flex-col gap-2">
        <SearchInput value={search} onChange={setSearch} placeholder="Name, email or phone…" aria-label="Find a buyer" />
        {results.error && <ErrorLine text={results.error} />}
        <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
          {search.trim().length < 2 && <li className="text-[12.5px] text-slate">Type at least 2 characters.</li>}
          {results.data?.length === 0 && search.trim().length >= 2 && !results.loading && <li className="text-[12.5px] text-slate">No buyers found.</li>}
          {results.data?.map(b => (
            <li key={b._id}>
              <button type="button" onClick={() => setSelected(b._id)} aria-pressed={selected === b._id}
                className={`w-full text-start rounded-lg border px-3 py-2 cursor-pointer ${selected === b._id ? 'border-carbon bg-cream' : 'border-bone bg-white hover:bg-cream'}`}>
                <span className="block text-[13px] font-semibold text-carbon">{b.name}{b.status !== 'none' && <span className={`ms-1.5 text-[11px] ${b.status === 'blocked' ? 'text-error' : 'text-success'}`}>{b.status === 'blocked' ? 'Blocked' : 'Trusted'}</span>}</span>
                <span className="block text-[12px] text-slate truncate">{b.email}{b.phone ? ` · ${b.phone}` : ''}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <div>{selected ? <BuyerPanel userId={selected} canManage={canManage} /> : <p className="m-0 text-[13px] text-slate">Pick a buyer to see their cash-on-delivery record.</p>}</div>
    </div>
  );
}

function BuyerPanel({ userId, canManage }: { userId: string; canManage: boolean }) {
  const toast = useToast();
  const { data: b, error, setData } = useLoad(() => apiTrustBuyer(userId), [userId]);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  if (error) return <ErrorLine text={error} />;
  if (!b) return <Loading h={300} />;
  const set = async (status: BuyerProfile['status']) => {
    setBusy(true);
    try { const r = await apiTrustBuyerStatus(userId, { status, reason }); setData(r.data); setReason(''); toast.success(status === 'blocked' ? 'Buyer blocked from cash on delivery' : status === 'trusted' ? 'Buyer marked trusted' : 'Buyer set back to normal'); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Failed'); } finally { setBusy(false); }
  };
  return (
    <div className="flex flex-col gap-4">
      <Card title={b.name} subtitle={`${b.email}${b.phone ? ` · ${b.phone}${b.phoneVerified ? ' (verified)' : ''}` : ''} · since ${localeDate(new Date(b.createdAt))}`}>
        <div className="grid grid-cols-3 gap-3 text-center">
          {[['COD orders', b.codOrders], ['Delivered', b.deliveredCod], ['Refused / returned', b.refused]].map(([l, v]) => (
            <div key={l as string} className="rounded-lg bg-cream p-2"><div className="text-[20px] font-bold tabular-nums">{v}</div><div className="text-[12px] text-slate">{l}</div></div>
          ))}
        </div>
        <p className="m-0 mt-3 text-[13px]">
          Status: <b>{b.status === 'none' ? 'Normal (scored at each checkout)' : b.status === 'trusted' ? 'Trusted (never stopped)' : 'Blocked from cash on delivery'}</b>
          {b.statusReason && <span className="text-slate"> · {b.statusReason}</span>}
          {b.statusBy && <span className="text-slate"> · {b.statusBy}{b.statusAt ? `, ${localeDateTime(new Date(b.statusAt))}` : ''}</span>}
        </p>
        {canManage && (
          <div className="mt-3 flex flex-wrap items-end gap-2">
            <div className="flex-1 min-w-[200px]"><Input label="Reason" value={reason} maxLength={300} onChange={e => setReason(e.target.value)} placeholder="Required to block" /></div>
            {b.status !== 'trusted' && <Button size="sm" variant="outline" loading={busy} onClick={() => { void set('trusted'); }}>Mark trusted</Button>}
            {b.status !== 'blocked' && <Button size="sm" variant="danger" loading={busy} disabled={!reason.trim()} onClick={() => { void set('blocked'); }}>Block COD</Button>}
            {b.status !== 'none' && <Button size="sm" variant="ghost" loading={busy} onClick={() => { void set('none'); }}>Back to normal</Button>}
          </div>
        )}
      </Card>
      <Card title="Refused and failed parcels">
        {b.incidents.length === 0 ? <p className="m-0 text-[12.5px] text-slate">None recorded.</p> : (
          <table className="w-full text-[12.5px] border-collapse">
            <thead><tr className="text-slate"><th className="text-start font-medium pb-1.5">When</th><th className="text-start font-medium pb-1.5">Order</th><th className="text-start font-medium pb-1.5">What</th><th className="text-end font-medium pb-1.5">Cash</th></tr></thead>
            <tbody>
              {b.incidents.map(i => (
                <tr key={i.key} className="border-t border-bone">
                  <td className="py-1.5 pe-2 whitespace-nowrap">{localeDate(new Date(i.at))}</td>
                  <td className="py-1.5 pe-2">#{i.orderNumber}</td>
                  <td className="py-1.5 pe-2">{KIND_LABEL[i.kind]}{i.note ? <span className="text-slate"> · {i.note}</span> : null}</td>
                  <td className="py-1.5 text-end tabular-nums">{pkr(i.amountPKR)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>
      <Card title="Recent orders">
        <table className="w-full text-[12.5px] border-collapse">
          <tbody>
            {b.orders.map(o => (
              <tr key={o._id} className="border-t border-bone first:border-t-0">
                <td className="py-1.5 pe-2">#{o.orderNumber}</td>
                <td className="py-1.5 pe-2 text-slate">{localeDate(new Date(o.createdAt))}</td>
                <td className="py-1.5 pe-2">{o.paymentType === 'cash_on_delivery' ? 'COD' : o.paymentType}</td>
                <td className="py-1.5 pe-2">{o.orderStatus}{o.adminHold?.onHold ? ' · on hold' : ''}</td>
                <td className="py-1.5 pe-2">{o.trustRisk ? <LevelBadge level={o.trustRisk.level} score={o.trustRisk.score} /> : null}</td>
                <td className="py-1.5 text-end tabular-nums">{o.currency} {o.totalAmount.toLocaleString('en-US')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

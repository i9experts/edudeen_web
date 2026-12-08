import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { clsx } from 'clsx';
import { Download, Plus, Truck, Upload } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { AdminPageHeader } from '@/components/comman/ui/AdminPageHeader';
import { Button } from '@/components/comman/ui/Button';
import { Input, Select } from '@/components/comman/ui/Input';
import { Modal } from '@/components/comman/ui/Modal';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { useToast } from '@/contexts/ToastContext';
import { fmtAmount, fmtDay, todayStr } from '@/api/services/accounting';
import {
  apiCodCreate, apiCodList, apiCodOutstanding, apiCodOutstandingExport, apiCodPreview, COD_COURIERS, courierLabel,
  type CodCourier, type CodRemittance, type ColumnMapping, type OutstandingCod, type StatementPreview,
} from '@/api/services/settlements';
import { AccountSelect, Card, DateField, ErrorBox, Tile } from './acctShared';
import { errMsg, useAcctRights } from './acctUtils';
import { RemittanceStatusPill } from './codShared';
import { PostexPayoutStrip } from '../postex/PostexPayoutStrip';

/** Courier cash-on-delivery statements (prepare -> approve -> posted) and the COD still with couriers. */
export function AdminCodRemittances() {
  usePageTitle('COD remittances');
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') === 'outstanding' ? 'outstanding' : 'remittances';
  const { canPrepare } = useAcctRights();
  const [adding, setAdding] = useState(false);
  const setTab = (t: string) => { const n = new URLSearchParams(sp); if (t === 'remittances') n.delete('tab'); else n.set('tab', t); setSp(n, { replace: true }); };

  return (
    <>
      <AdminPageHeader title="COD remittances" subtitle="Upload a courier's statement, check the parcels, then approve to clear the cash from couriers in the books." icon={<Truck size={18} />}
        actions={canPrepare && <Button size="sm" icon={<Plus size={14} />} onClick={() => setAdding(true)}>New remittance</Button>} />
      <div className="px-4 sm:px-7 pt-4">
        <div role="tablist" className="inline-flex rounded-lg border border-bone bg-white p-0.5">
          {[{ id: 'remittances', label: 'Remittances' }, { id: 'outstanding', label: 'Outstanding COD' }].map(t => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
              className={clsx('px-3 py-1.5 rounded-md text-[13px] cursor-pointer border-none', tab === t.id ? 'bg-brand-orange text-white font-semibold' : 'bg-transparent text-graphite hover:bg-fog')}>{t.label}</button>
          ))}
        </div>
      </div>
      <div className="px-4 sm:px-7 py-4 flex flex-col gap-4">
        {tab === 'remittances' && <PostexPayoutStrip />}
        {tab === 'remittances' ? <RemittanceList status={sp.get('status') ?? ''} /> : <Outstanding />}
      </div>
      {adding && <NewRemittance onClose={() => setAdding(false)} />}
    </>
  );
}

function RemittanceList({ status: initial }: { status: string }) {
  const [status, setStatus] = useState(initial);
  const [courier, setCourier] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: CodRemittance[]; total: number; limit: number } | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    apiCodList({ status: status || undefined, courier: courier || undefined, page }).then(r => { setData(r.data); setError(''); }).catch(e => setError(errMsg(e, 'Could not load remittances.')));
  }, [status, courier, page]);
  useEffect(load, [load]);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  return (
    <Card title="Remittances" actions={<>
      <Select aria-label="Status" value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>
        <option value="">All statuses</option><option value="draft">Draft</option><option value="submitted">Waiting approval</option><option value="approved">Approved</option><option value="void">Discarded</option>
      </Select>
      <Select aria-label="Courier" value={courier} onChange={e => { setCourier(e.target.value); setPage(1); }}>
        <option value="">All couriers</option>{COD_COURIERS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
      </Select>
    </>}>
      {error && <div className="px-4 py-3"><ErrorBox message={error} onRetry={load} /></div>}
      {!data && !error && <div className="p-4"><SkeletonBox className="h-24 w-full" /></div>}
      {data && (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px] min-w-[760px]">
            <thead><tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-bone">
              <th className="px-4 py-2.5 font-semibold">Date</th><th className="px-4 py-2.5 font-semibold">Courier</th><th className="px-4 py-2.5 font-semibold">Statement</th>
              <th className="px-4 py-2.5 font-semibold text-right">Parcels</th><th className="px-4 py-2.5 font-semibold text-right">Collected</th><th className="px-4 py-2.5 font-semibold text-right">Net to bank</th><th className="px-4 py-2.5 font-semibold">Status</th>
            </tr></thead>
            <tbody>
              {data.items.length === 0 && <tr><td colSpan={7} className="px-4 py-6 text-center text-slate">No remittances yet. Use “New remittance” to upload a courier statement.</td></tr>}
              {data.items.map(r => {
                const c = r.lineCounts ?? {};
                const total = Object.values(c).reduce((s, n) => s + (n ?? 0), 0);
                const issues = (c.short ?? 0) + (c.over ?? 0) + (c.unknown ?? 0) + (c.duplicate ?? 0);
                return (
                  <tr key={r._id} className="border-b border-bone last:border-0">
                    <td className="px-4 py-2.5 whitespace-nowrap"><Link to={`/admin/accounting/cod/${r._id}`} className="text-carbon no-underline hover:underline">{fmtDay(r.remittanceDate)}</Link></td>
                    <td className="px-4 py-2.5">{courierLabel(r.courier)}</td>
                    <td className="px-4 py-2.5 text-graphite">{r.statementRef ?? '—'}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{total}{issues > 0 && <span className="block text-[11.5px] text-warning-text">{issues} to check</span>}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{fmtAmount(r.grossCollected)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{fmtAmount(r.netReceived)}</td>
                    <td className="px-4 py-2.5"><RemittanceStatusPill status={r.status} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {pages > 1 && (
            <div className="flex items-center justify-end gap-2 px-4 py-2.5 border-t border-bone text-[12.5px] text-slate">
              <Button size="sm" variant="ghost" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Previous</Button>
              <span>Page {page} of {pages}</span>
              <Button size="sm" variant="ghost" disabled={page >= pages} onClick={() => setPage(p => p + 1)}>Next</Button>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}

/** Upload -> check the columns -> header details -> draft. */
function NewRemittance({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const navigate = useNavigate();
  const [courier, setCourier] = useState<CodCourier>('tcs');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<StatementPreview | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [date, setDate] = useState(todayStr());
  const [ref, setRef] = useState('');
  const [bank, setBank] = useState('1010');
  const [net, setNet] = useState('');
  const [other, setOther] = useState('');
  const [otherAcc, setOtherAcc] = useState('6900');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const read = async (f: File, c: CodCourier, m?: Partial<ColumnMapping> | null) => {
    setBusy(true); setError('');
    try {
      const r = await apiCodPreview(f, c, m);
      setPreview(r.data); setMapping(r.data.mapping);
      if (!r.data.mapping) setError('Could not find the tracking number and COD amount columns. Choose them below.');
    } catch (e) { setPreview(null); setError(errMsg(e, 'Could not read the file.')); } finally { setBusy(false); }
  };
  const pickFile = (f: File | null) => { setFile(f); setPreview(null); setMapping(null); if (f) void read(f, courier); };
  const remap = (patch: Partial<ColumnMapping>) => { const m = { tracking: mapping?.tracking ?? '', cod: mapping?.cod ?? '', charges: mapping?.charges ?? null, ...patch }; setMapping(m); if (file && m.tracking && m.cod) void read(file, courier, m); };

  const lines = preview?.lines ?? [];
  const gross = lines.reduce((s, l) => s + l.codCollected, 0);
  const charges = lines.reduce((s, l) => s + l.charges, 0);
  const expected = gross - charges - (Number(other) || 0);

  const create = async () => {
    if (!file || !mapping) { setError('Upload the statement and choose its columns.'); return; }
    if (!bank) { setError('Choose the bank account.'); return; }
    setBusy(true); setError('');
    try {
      const r = await apiCodCreate({ courier, statementRef: ref.trim() || undefined, remittanceDate: date, bankAccount: bank, netReceived: Number(net) || 0, otherDeductions: Number(other) || 0, otherDeductionsAccount: otherAcc }, file, mapping);
      toast.success('Draft saved. Check the parcels, then submit it for approval.');
      navigate(`/admin/accounting/cod/${r.data._id}`);
    } catch (e) { setError(errMsg(e, 'Could not save the remittance.')); } finally { setBusy(false); }
  };

  return (
    <Modal title="New COD remittance" onClose={onClose} width={640} mobileSheet fullHeightMobile
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!preview?.mapping || !lines.length} onClick={() => void create()}>Save draft</Button></>}>
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select label="Courier" value={courier} onChange={e => { const c = e.target.value as CodCourier; setCourier(c); if (file) void read(file, c); }}>
            {COD_COURIERS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
          </Select>
          <label className="flex flex-col gap-1.5 text-[12px] font-medium text-charcoal">
            Courier statement (.xlsx or .csv)
            <span className="relative flex items-center gap-2 h-[38px] rounded-lg border border-dashed border-bone bg-cream/60 px-3 text-[13px] text-graphite">
              <Upload size={14} /> <span className="truncate">{file ? file.name : 'Choose file'}</span>
              <input type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="absolute inset-0 opacity-0 cursor-pointer" onChange={e => pickFile(e.target.files?.[0] ?? null)} />
            </span>
          </label>
        </div>

        {preview && (
          <div className="rounded-lg border border-bone">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 border-b border-bone">
              {(['tracking', 'cod', 'charges'] as const).map(k => (
                <Select key={k} label={k === 'tracking' ? 'Tracking number column' : k === 'cod' ? 'COD collected column' : 'Charges column'} value={mapping?.[k] ?? ''} onChange={e => remap({ [k]: e.target.value || (k === 'charges' ? null : '') })}>
                  <option value="">{k === 'charges' ? 'None' : 'Choose…'}</option>
                  {preview.headers.filter(Boolean).map(h => <option key={h} value={h}>{h}</option>)}
                </Select>
              ))}
            </div>
            <div className="overflow-x-auto max-h-48">
              <table className="w-full text-[12px]">
                <thead><tr className="text-left text-slate">{preview.headers.map((h, i) => <th key={i} className={clsx('px-2 py-1.5 font-semibold whitespace-nowrap', [mapping?.tracking, mapping?.cod, mapping?.charges].includes(h) && 'text-brand-royal')}>{h}</th>)}</tr></thead>
                <tbody>{preview.sample.map((r, i) => <tr key={i} className="border-t border-bone">{preview.headers.map((_, j) => <td key={j} className="px-2 py-1.5 whitespace-nowrap text-graphite">{r[j] ?? ''}</td>)}</tr>)}</tbody>
              </table>
            </div>
            <p className="m-0 px-3 py-2 border-t border-bone text-[12.5px] text-carbon">
              <strong>{lines.length}</strong> parcels · collected <strong>{fmtAmount(gross)}</strong> · charges <strong>{fmtAmount(charges)}</strong>
            </p>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <DateField label="Date the money reached the bank" value={date} onChange={setDate} />
          <Input label="Statement / invoice no. (optional)" value={ref} maxLength={80} onChange={e => setRef(e.target.value)} />
          <AccountSelect label="Paid into" value={bank} onChange={setBank} filter={a => a.type === 'asset' && (a.subtype === 'bank' || a.subtype === 'cash')} />
          <Input label="Net received in the bank (PKR)" type="number" inputMode="decimal" value={net} onChange={e => setNet(e.target.value)} placeholder={preview ? String(Math.round(expected * 100) / 100) : ''} />
          <Input label="Other deductions (PKR, optional)" type="number" inputMode="decimal" value={other} onChange={e => setOther(e.target.value)} />
          <AccountSelect label="Book other deductions to" value={otherAcc} onChange={setOtherAcc} filter={a => a.type === 'expense' || a.subtype === 'tax_payable' || a.subtype === 'receivable'} />
        </div>
        {preview && net !== '' && Math.abs((Number(net) || 0) - expected) >= 1 && (
          <p className="m-0 text-[12.5px] text-warning-text">The statement adds up to {fmtAmount(expected)}; the difference of {fmtAmount((Number(net) || 0) - expected)} will go to Suspense for review.</p>
        )}
        {error && <p className="m-0 text-[12.5px] text-error">{error}</p>}
      </div>
    </Modal>
  );
}

function Outstanding() {
  const toast = useToast();
  const [courier, setCourier] = useState('');
  const [data, setData] = useState<OutstandingCod | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => { apiCodOutstanding(courier || undefined).then(r => { setData(r.data); setError(''); }).catch(e => setError(errMsg(e, 'Could not load outstanding COD.'))); }, [courier]);
  useEffect(load, [load]);
  const exp = async (f: 'csv' | 'xlsx' | 'pdf') => { try { await apiCodOutstandingExport(f, courier || undefined); } catch (e) { toast.error(errMsg(e, 'Export failed.')); } };
  return (
    <>
      {error && <ErrorBox message={error} onRetry={load} />}
      {!data && !error && <SkeletonBox className="h-48 w-full" />}
      {data && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <Tile label="With couriers" value={fmtAmount(data.amount)} sub={`${data.count} parcel${data.count === 1 ? '' : 's'} · PKR`} />
            {data.byBucket.map(b => <Tile key={b.bucket} label={`${b.bucket} days`} value={fmtAmount(b.amount)} sub={`${b.count} parcel${b.count === 1 ? '' : 's'}`} tone={(b.bucket === '16-30' || b.bucket === '30+') && b.amount > 0 ? 'bad' : undefined} />)}
          </div>
          <Card title="By courier" actions={<>
            <Select aria-label="Courier" value={courier} onChange={e => setCourier(e.target.value)}>
              <option value="">All couriers</option>{COD_COURIERS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
            </Select>
            {(['xlsx', 'csv', 'pdf'] as const).map(f => <Button key={f} size="sm" variant="ghost" icon={<Download size={13} />} onClick={() => void exp(f)}>{f.toUpperCase()}</Button>)}
          </>}>
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] min-w-[620px]">
                <thead><tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-bone">
                  <th className="px-4 py-2.5 font-semibold">Courier</th><th className="px-4 py-2.5 font-semibold text-right">Parcels</th>
                  {data.byBucket.map(b => <th key={b.bucket} className="px-4 py-2.5 font-semibold text-right">{b.bucket} d</th>)}<th className="px-4 py-2.5 font-semibold text-right">Total</th>
                </tr></thead>
                <tbody>
                  {data.byCourier.length === 0 && <tr><td colSpan={7} className="px-4 py-4 text-slate">Nothing outstanding: every delivered COD parcel has been remitted.</td></tr>}
                  {data.byCourier.map(c => (
                    <tr key={c.courier} className="border-b border-bone last:border-0">
                      <td className="px-4 py-2.5 font-semibold text-carbon">{courierLabel(c.courier)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{c.count}</td>
                      {data.byBucket.map(b => <td key={b.bucket} className="px-4 py-2.5 text-right tabular-nums">{fmtAmount(Number(c[b.bucket]) || 0)}</td>)}
                      <td className="px-4 py-2.5 text-right tabular-nums font-semibold">{fmtAmount(c.amount)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <Card title={`Parcels (${data.rows.length})`}>
            <div className="overflow-x-auto max-h-[480px]">
              <table className="w-full text-[13px] min-w-[720px]">
                <thead className="sticky top-0 bg-white"><tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-bone">
                  <th className="px-4 py-2.5 font-semibold">Delivered</th><th className="px-4 py-2.5 font-semibold">Courier</th><th className="px-4 py-2.5 font-semibold">Tracking</th>
                  <th className="px-4 py-2.5 font-semibold">Order</th><th className="px-4 py-2.5 font-semibold">Store</th><th className="px-4 py-2.5 font-semibold text-right">Days</th><th className="px-4 py-2.5 font-semibold text-right">COD</th>
                </tr></thead>
                <tbody>
                  {data.rows.slice(0, 300).map(r => (
                    <tr key={`${r.orderId}:${r.trackingNumber}`} className="border-b border-bone last:border-0">
                      <td className="px-4 py-2 whitespace-nowrap">{fmtDay(r.deliveredAt)}</td>
                      <td className="px-4 py-2">{courierLabel(r.courier)}</td>
                      <td className="px-4 py-2 font-mono text-[12px]">{r.trackingNumber ?? <span className="text-error font-sans">no tracking</span>}</td>
                      <td className="px-4 py-2">{r.orderNumber ? `#${r.orderNumber}` : '—'}</td>
                      <td className="px-4 py-2 text-graphite">{r.storeName ?? '—'}</td>
                      <td className={clsx('px-4 py-2 text-right tabular-nums', r.days > 15 && 'text-error font-semibold')}>{r.days}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{fmtAmount(r.codExpected)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {data.rows.length > 300 && <p className="m-0 px-4 py-2 border-t border-bone text-[12px] text-slate">Showing the 300 oldest. Export for the full list.</p>}
          </Card>
          <p className="m-0 text-[12px] text-slate">Cash-on-delivery parcels delivered since the books started and collected by Edudeen's courier, not yet in an approved remittance. Returned parcels are left out.</p>
        </>
      )}
    </>
  );
}

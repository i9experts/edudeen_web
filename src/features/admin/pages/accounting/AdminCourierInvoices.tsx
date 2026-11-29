import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { clsx } from 'clsx';
import { Download, Package, Plus, Upload } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { AdminPageHeader } from '@/components/comman/ui/AdminPageHeader';
import { Button } from '@/components/comman/ui/Button';
import { Input, Select } from '@/components/comman/ui/Input';
import { Modal } from '@/components/comman/ui/Modal';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { useToast } from '@/contexts/ToastContext';
import { fmtAmount, fmtDay, todayStr } from '@/api/services/accounting';
import {
  apiInvoiceCreate, apiInvoiceList, apiInvoicePreview, apiShippingPnl, apiShippingPnlExport, COD_COURIERS, courierLabel,
  type CodCourier, type CourierInvoice, type InvoiceMapping, type InvoicePreview, type ShippingPnl,
} from '@/api/services/settlements';
import { AccountSelect, Card, DateField, ErrorBox, Tile } from './acctShared';
import { errMsg, useAcctRights } from './acctUtils';
import { PaymentStatusPill, RemittanceStatusPill } from './codShared';

/** Courier invoices for prepaid parcels Edudeen booked (prepare -> approve -> pay), and the shipping P&L. */
export function AdminCourierInvoices() {
  usePageTitle('Courier invoices');
  const [sp, setSp] = useSearchParams();
  const tab = sp.get('tab') === 'pnl' ? 'pnl' : 'invoices';
  const { canPrepare } = useAcctRights();
  const [adding, setAdding] = useState(false);
  const setTab = (t: string) => { const n = new URLSearchParams(sp); if (t === 'invoices') n.delete('tab'); else n.set('tab', t); setSp(n, { replace: true }); };

  return (
    <>
      <AdminPageHeader title="Courier invoices" subtitle="What couriers charge Edudeen for the parcels it books, and how that compares with the shipping buyers paid." icon={<Package size={18} />}
        actions={canPrepare && tab === 'invoices' && <Button size="sm" icon={<Plus size={14} />} onClick={() => setAdding(true)}>New invoice</Button>} />
      <div className="px-4 sm:px-7 pt-4">
        <div role="tablist" className="inline-flex rounded-lg border border-bone bg-white p-0.5">
          {[{ id: 'invoices', label: 'Invoices' }, { id: 'pnl', label: 'Shipping P&L' }].map(t => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
              className={clsx('px-3 py-1.5 rounded-md text-[13px] cursor-pointer border-none', tab === t.id ? 'bg-brand-orange text-white font-semibold' : 'bg-transparent text-graphite hover:bg-fog')}>{t.label}</button>
          ))}
        </div>
      </div>
      <div className="px-4 sm:px-7 py-4 flex flex-col gap-4">
        {tab === 'invoices' ? <InvoiceList status={sp.get('status') ?? ''} paymentStatus={sp.get('payment') ?? ''} /> : <Pnl />}
      </div>
      {adding && <NewInvoice onClose={() => setAdding(false)} />}
    </>
  );
}

function InvoiceList({ status: initialStatus, paymentStatus: initialPayment }: { status: string; paymentStatus: string }) {
  const [status, setStatus] = useState(initialStatus);
  const [payment, setPayment] = useState(initialPayment);
  const [courier, setCourier] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<{ items: CourierInvoice[]; total: number; limit: number } | null>(null);
  const [error, setError] = useState('');
  const load = useCallback(() => {
    apiInvoiceList({ status: status || undefined, paymentStatus: payment || undefined, courier: courier || undefined, page })
      .then(r => { setData(r.data); setError(''); })
      .catch(e => setError(errMsg(e, 'Could not load courier invoices.')));
  }, [status, payment, courier, page]);
  useEffect(load, [load]);
  const pages = data ? Math.max(1, Math.ceil(data.total / data.limit)) : 1;
  return (
    <Card title="Invoices" actions={<>
      <Select aria-label="Status" value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}>
        <option value="">All statuses</option><option value="draft">Draft</option><option value="submitted">Waiting approval</option><option value="approved">Approved</option><option value="void">Discarded</option>
      </Select>
      <Select aria-label="Payment" value={payment} onChange={e => { setPayment(e.target.value); setPage(1); }}>
        <option value="">Paid or not</option><option value="unpaid">Unpaid</option><option value="pending">Payment waiting approval</option><option value="paid">Paid</option>
      </Select>
      <Select aria-label="Courier" value={courier} onChange={e => { setCourier(e.target.value); setPage(1); }}>
        <option value="">All couriers</option>{COD_COURIERS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
      </Select>
    </>}>
      {error && <div className="px-4 py-3"><ErrorBox message={error} onRetry={load} /></div>}
      {!data && !error && <div className="p-4"><SkeletonBox className="h-24 w-full" /></div>}
      {data && (
        <div className="overflow-x-auto">
          <table className="w-full text-[13px] min-w-[820px]">
            <thead><tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-bone">
              <th className="px-4 py-2.5 font-semibold">Date</th><th className="px-4 py-2.5 font-semibold">Courier</th><th className="px-4 py-2.5 font-semibold">Invoice</th>
              <th className="px-4 py-2.5 font-semibold text-right">Parcels</th><th className="px-4 py-2.5 font-semibold text-right">Total</th><th className="px-4 py-2.5 font-semibold text-right">Left to pay</th>
              <th className="px-4 py-2.5 font-semibold">Status</th>
            </tr></thead>
            <tbody>
              {data.items.length === 0 && <tr><td colSpan={7} className="px-4 py-6 text-center text-slate">No courier invoices yet. Use “New invoice” to upload one.</td></tr>}
              {data.items.map(r => {
                const c = r.lineCounts ?? {};
                const total = Object.values(c).reduce((s, n) => s + (n ?? 0), 0);
                const issues = (c.unknown ?? 0) + (c.duplicate ?? 0);
                return (
                  <tr key={r._id} className="border-b border-bone last:border-0">
                    <td className="px-4 py-2.5 whitespace-nowrap"><Link to={`/admin/accounting/courier-invoices/${r._id}`} className="text-carbon no-underline hover:underline">{fmtDay(r.invoiceDate)}</Link></td>
                    <td className="px-4 py-2.5">{courierLabel(r.courier)}</td>
                    <td className="px-4 py-2.5 text-graphite">{r.invoiceRef ?? '—'}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{total}{issues > 0 && <span className="block text-[11.5px] text-warning-text">{issues} to check</span>}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{fmtAmount(r.invoiceTotal)}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{r.status === 'approved' ? fmtAmount(r.remaining) : '—'}</td>
                    <td className="px-4 py-2.5"><span className="flex flex-wrap gap-1"><RemittanceStatusPill status={r.status} />{r.status === 'approved' && <PaymentStatusPill status={r.paymentStatus} />}</span></td>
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

/** Upload -> check the columns -> invoice details -> draft. */
function NewInvoice({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const navigate = useNavigate();
  const [courier, setCourier] = useState<CodCourier>('tcs');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<InvoicePreview | null>(null);
  const [mapping, setMapping] = useState<InvoiceMapping | null>(null);
  const [date, setDate] = useState(todayStr());
  const [due, setDue] = useState('');
  const [ref, setRef] = useState('');
  const [total, setTotal] = useState('');
  const [other, setOther] = useState('');
  const [otherAcc, setOtherAcc] = useState('5010');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const read = async (f: File, c: CodCourier, m?: Partial<InvoiceMapping> | null) => {
    setBusy(true); setError('');
    try {
      const r = await apiInvoicePreview(f, c, m);
      setPreview(r.data); setMapping(r.data.mapping);
      if (!r.data.mapping) setError('Could not find the tracking number and charge columns. Choose them below.');
    } catch (e) { setPreview(null); setError(errMsg(e, 'Could not read the file.')); } finally { setBusy(false); }
  };
  const pickFile = (f: File | null) => { setFile(f); setPreview(null); setMapping(null); if (f) void read(f, courier); };
  const remap = (patch: Partial<InvoiceMapping>) => { const m = { tracking: mapping?.tracking ?? '', charge: mapping?.charge ?? '', ...patch }; setMapping(m); if (file && m.tracking && m.charge) void read(file, courier, m); };

  const lines = preview?.lines ?? [];
  const parcels = lines.reduce((s, l) => s + l.charge, 0);
  const expected = parcels + (Number(other) || 0);

  const create = async () => {
    if (!file || !mapping) { setError('Upload the invoice and choose its columns.'); return; }
    if (!(Number(total) > 0)) { setError('Enter the invoice total.'); return; }
    setBusy(true); setError('');
    try {
      const r = await apiInvoiceCreate({ courier, invoiceRef: ref.trim() || undefined, invoiceDate: date, dueDate: due || undefined, invoiceTotal: Number(total) || 0, otherCharges: Number(other) || 0, otherChargesAccount: otherAcc }, file, mapping);
      toast.success('Draft saved. Check the parcels, then submit it for approval.');
      navigate(`/admin/accounting/courier-invoices/${r.data._id}`);
    } catch (e) { setError(errMsg(e, 'Could not save the invoice.')); } finally { setBusy(false); }
  };

  return (
    <Modal title="New courier invoice" onClose={onClose} width={640} mobileSheet fullHeightMobile
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={busy} disabled={!preview?.mapping || !lines.length} onClick={() => void create()}>Save draft</Button></>}>
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Select label="Courier" value={courier} onChange={e => { const c = e.target.value as CodCourier; setCourier(c); if (file) void read(file, c); }}>
            {COD_COURIERS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
          </Select>
          <label className="flex flex-col gap-1.5 text-[12px] font-medium text-charcoal">
            Courier invoice (.xlsx or .csv)
            <span className="relative flex items-center gap-2 h-[38px] rounded-lg border border-dashed border-bone bg-cream/60 px-3 text-[13px] text-graphite">
              <Upload size={14} /> <span className="truncate">{file ? file.name : 'Choose file'}</span>
              <input type="file" accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="absolute inset-0 opacity-0 cursor-pointer" onChange={e => pickFile(e.target.files?.[0] ?? null)} />
            </span>
          </label>
        </div>

        {preview && (
          <div className="rounded-lg border border-bone">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 border-b border-bone">
              {(['tracking', 'charge'] as const).map(k => (
                <Select key={k} label={k === 'tracking' ? 'Tracking number column' : 'Charge column'} value={mapping?.[k] ?? ''} onChange={e => remap({ [k]: e.target.value })}>
                  <option value="">Choose…</option>
                  {preview.headers.filter(Boolean).map(h => <option key={h} value={h}>{h}</option>)}
                </Select>
              ))}
            </div>
            <div className="overflow-x-auto max-h-48">
              <table className="w-full text-[12px]">
                <thead><tr className="text-left text-slate">{preview.headers.map((h, i) => <th key={i} className={clsx('px-2 py-1.5 font-semibold whitespace-nowrap', [mapping?.tracking, mapping?.charge].includes(h) && 'text-brand-royal')}>{h}</th>)}</tr></thead>
                <tbody>{preview.sample.map((r, i) => <tr key={i} className="border-t border-bone">{preview.headers.map((_, j) => <td key={j} className="px-2 py-1.5 whitespace-nowrap text-graphite">{r[j] ?? ''}</td>)}</tr>)}</tbody>
              </table>
            </div>
            <p className="m-0 px-3 py-2 border-t border-bone text-[12.5px] text-carbon"><strong>{lines.length}</strong> parcels · charges <strong>{fmtAmount(parcels)}</strong></p>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <DateField label="Invoice date" value={date} onChange={setDate} />
          <DateField label="Due date (optional)" value={due} onChange={setDue} />
          <Input label="Invoice no. (optional)" value={ref} maxLength={80} onChange={e => setRef(e.target.value)} />
          <Input label="Invoice total (PKR)" type="number" inputMode="decimal" value={total} onChange={e => setTotal(e.target.value)} placeholder={preview ? String(Math.round(expected * 100) / 100) : ''} />
          <Input label="Other charges, e.g. fuel surcharge (PKR)" type="number" inputMode="decimal" value={other} onChange={e => setOther(e.target.value)} />
          <AccountSelect label="Book other charges to" value={otherAcc} onChange={setOtherAcc} filter={a => a.type === 'expense' || a.subtype === 'tax_payable'} />
        </div>
        {preview && total !== '' && Math.abs((Number(total) || 0) - expected) >= 1 && (
          <p className="m-0 text-[12.5px] text-warning-text">The parcels and other charges add up to {fmtAmount(expected)}; the difference of {fmtAmount((Number(total) || 0) - expected)} will go to Suspense for review.</p>
        )}
        {error && <p className="m-0 text-[12.5px] text-error">{error}</p>}
      </div>
    </Modal>
  );
}

function Pnl() {
  const toast = useToast();
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [courier, setCourier] = useState('');
  const [data, setData] = useState<ShippingPnl | null>(null);
  const [error, setError] = useState('');
  const params = { from: from || undefined, to: to || undefined, courier: courier || undefined };
  const load = useCallback(() => {
    apiShippingPnl({ from: from || undefined, to: to || undefined, courier: courier || undefined })
      .then(r => { setData(r.data); setError(''); })
      .catch(e => setError(errMsg(e, 'Could not load the shipping P&L.')));
  }, [from, to, courier]);
  useEffect(load, [load]);
  const exp = async (f: 'csv' | 'xlsx' | 'pdf') => { try { await apiShippingPnlExport(f, params); } catch (e) { toast.error(errMsg(e, 'Export failed.')); } };
  return (
    <>
      <div className="flex flex-wrap items-end gap-3">
        <div className="w-[170px]"><DateField label="Delivered from" value={from} onChange={setFrom} /></div>
        <div className="w-[170px]"><DateField label="to" value={to} onChange={setTo} /></div>
        <Select label="Courier" value={courier} onChange={e => setCourier(e.target.value)}>
          <option value="">All couriers</option>{COD_COURIERS.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}
        </Select>
        <span className="flex-1" />
        {(['xlsx', 'csv', 'pdf'] as const).map(f => <Button key={f} size="sm" variant="ghost" icon={<Download size={13} />} onClick={() => void exp(f)}>{f.toUpperCase()}</Button>)}
      </div>
      {error && <ErrorBox message={error} onRetry={load} />}
      {!data && !error && <SkeletonBox className="h-48 w-full" />}
      {data && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <Tile label="Parcels shipped" value={String(data.totals.parcels)} sub="delivered in the range" />
            <Tile label="Shipping income" value={fmtAmount(data.totals.income)} sub="PKR paid by buyers" />
            <Tile label="Courier cost" value={fmtAmount(data.totals.cost)} sub="invoices + COD statements" />
            <Tile label="Margin" value={fmtAmount(data.totals.margin)} sub="on parcels with a cost" tone={data.totals.margin < 0 ? 'bad' : 'good'} />
            <Tile label="No cost yet" value={String(data.totals.uncosted)} sub={data.uncostedOver30 ? `${data.uncostedOver30} older than 30 days` : 'parcels'} tone={data.uncostedOver30 ? 'bad' : undefined} />
          </div>
          <Card title="By month and courier">
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] min-w-[680px]">
                <thead><tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-bone">
                  <th className="px-4 py-2.5 font-semibold">Month</th><th className="px-4 py-2.5 font-semibold">Courier</th><th className="px-4 py-2.5 font-semibold text-right">Parcels</th>
                  <th className="px-4 py-2.5 font-semibold text-right">Income</th><th className="px-4 py-2.5 font-semibold text-right">Cost</th><th className="px-4 py-2.5 font-semibold text-right">Margin</th><th className="px-4 py-2.5 font-semibold text-right">No cost yet</th>
                </tr></thead>
                <tbody>
                  {data.byMonth.length === 0 && <tr><td colSpan={7} className="px-4 py-4 text-slate">No parcels shipped by Edudeen in this range.</td></tr>}
                  {data.byMonth.map(g => (
                    <tr key={`${g.month}${g.courier}`} className="border-b border-bone last:border-0">
                      <td className="px-4 py-2.5">{g.month}</td><td className="px-4 py-2.5">{courierLabel(g.courier)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{g.parcels}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{fmtAmount(g.income)}</td>
                      <td className="px-4 py-2.5 text-right tabular-nums">{fmtAmount(g.cost)}</td>
                      <td className={clsx('px-4 py-2.5 text-right tabular-nums font-semibold', g.margin < 0 && 'text-error')}>{fmtAmount(g.margin)}</td>
                      <td className={clsx('px-4 py-2.5 text-right tabular-nums', g.uncosted > 0 && 'text-warning-text')}>{g.uncosted}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <Card title={`Parcels without a courier cost (${data.uncosted.length})`}>
            <div className="overflow-x-auto max-h-[420px]">
              <table className="w-full text-[13px] min-w-[680px]">
                <thead className="sticky top-0 bg-white"><tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-bone">
                  <th className="px-4 py-2.5 font-semibold">Delivered</th><th className="px-4 py-2.5 font-semibold">Courier</th><th className="px-4 py-2.5 font-semibold">Tracking</th>
                  <th className="px-4 py-2.5 font-semibold">Order</th><th className="px-4 py-2.5 font-semibold">Store</th><th className="px-4 py-2.5 font-semibold text-right">Days</th><th className="px-4 py-2.5 font-semibold text-right">Income</th>
                </tr></thead>
                <tbody>
                  {data.uncosted.length === 0 && <tr><td colSpan={7} className="px-4 py-4 text-slate">Every parcel in this range has a courier cost recorded.</td></tr>}
                  {data.uncosted.slice(0, 300).map(r => (
                    <tr key={r.sellerOrderId} className="border-b border-bone last:border-0">
                      <td className="px-4 py-2 whitespace-nowrap">{fmtDay(r.deliveredAt)}</td>
                      <td className="px-4 py-2">{courierLabel(r.courier)}</td>
                      <td className="px-4 py-2 font-mono text-[12px]">{r.trackingNumber ?? <span className="text-error font-sans">no tracking</span>}</td>
                      <td className="px-4 py-2">{r.orderNumber ? `#${r.orderNumber}` : '—'}</td>
                      <td className="px-4 py-2 text-graphite">{r.storeName ?? '—'}</td>
                      <td className={clsx('px-4 py-2 text-right tabular-nums', (r.days ?? 0) > 30 && 'text-error font-semibold')}>{r.days ?? '—'}</td>
                      <td className="px-4 py-2 text-right tabular-nums">{fmtAmount(r.income)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {data.uncosted.length > 300 && <p className="m-0 px-4 py-2 border-t border-bone text-[12px] text-slate">Showing the 300 oldest.</p>}
          </Card>
          <p className="m-0 text-[12px] text-slate">
            Parcels Edudeen shipped itself, or delivered with its own cash-on-delivery courier. Income is the shipping the buyer paid (0 on free shipping);
            cost is what approved courier invoices and COD statements charged for that tracking number.
          </p>
        </>
      )}
    </>
  );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import { MapPin, Plus, Pencil, Trash2, Upload } from 'lucide-react';
import { clsx } from 'clsx';
import { usePageTitle } from '@/hooks/usePageTitle';
import { Button, Modal, EmptyState, SkeletonBox } from '@/components/comman/ui';
import { AdminStudioHeader, ADMIN_GUTTER } from '@/features/admin/components/studio';
import {
  apiAdminListPickupPoints, apiAdminCreatePickupPoint, apiAdminUpdatePickupPoint, apiAdminDeletePickupPoint, apiAdminImportPickupPoints,
  PICKUP_COURIERS, PICKUP_COURIER_LABEL,
  type PickupPoint, type PickupPointPayload, type PickupCourier, type PickupImportResult,
} from '@/api/services/pickupPoints';
import { parseDelimited } from '@/utils/parseDelimited';

const INPUT = 'w-full py-[9px] px-3 text-[13px] border border-bone rounded-lg outline-none bg-white text-charcoal focus:border-brand-orange focus:ring-2 focus:ring-brand-orange/10';
const LABEL = 'block text-[12px] font-medium text-graphite mb-[6px]';
const FEE_MAX = 5000;

type Draft = { name: string; city: string; province: string; address: string; phone: string; hours: string; fee: string; notes: string; active: boolean; courier: '' | PickupCourier; code: string };
const EMPTY: Draft = { name: '', city: '', province: '', address: '', phone: '', hours: '', fee: '0', notes: '', active: true, courier: '', code: '' };
const toDraft = (p: PickupPoint): Draft => ({
  name: p.name, city: p.city, province: p.province ?? '', address: p.address, phone: p.phone ?? '',
  hours: p.hours ?? '', fee: String(p.fee ?? 0), notes: p.notes ?? '', active: p.status !== 'inactive',
  courier: p.courier ?? '', code: p.externalCode ?? '',
});

// Column names a courier's office list may use -> the fields we store.
const COLUMN_ALIASES: Record<string, string> = {
  name: 'name', branch: 'name', 'branch name': 'name', office: 'name', 'office name': 'name', center: 'name', centre: 'name', 'center name': 'name', 'centre name': 'name',
  city: 'city', town: 'city',
  province: 'province', state: 'province', region: 'province',
  address: 'address', 'full address': 'address', location: 'address', street: 'address',
  phone: 'phone', contact: 'phone', 'phone number': 'phone', mobile: 'phone', tel: 'phone',
  hours: 'hours', timing: 'hours', timings: 'hours', 'opening hours': 'hours', 'office hours': 'hours',
  fee: 'fee', notes: 'notes', note: 'notes',
  code: 'externalCode', 'branch code': 'externalCode', 'center code': 'externalCode', 'centre code': 'externalCode', 'station code': 'externalCode',
  lat: 'lat', latitude: 'lat', lng: 'lng', lon: 'lng', long: 'lng', longitude: 'lng',
  courier: 'courier', company: 'courier',
};

function ImportModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const [courier, setCourier] = useState<'' | PickupCourier>('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<PickupImportResult | null>(null);

  const rows = useMemo(() => {
    const parsed = parseDelimited(text);
    return parsed.rows.map(r => {
      const o: Record<string, string> = {};
      for (const [k, v] of Object.entries(r)) { const f = COLUMN_ALIASES[k]; if (f && v !== '') o[f] = v; }
      return o;
    });
  }, [text]);

  const onFile = async (f: File | undefined) => {
    if (!f) return;
    if (f.size > 2_000_000) { setError('That file is too big. Use a CSV under 2 MB.'); return; }
    setError('');
    setText(await f.text());
  };

  const run = async () => {
    if (rows.length === 0 || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await apiAdminImportPickupPoints(rows, courier || null);
      setResult(res.data);
      if (res.data.added + res.data.updated > 0) onDone();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Import failed. Nothing was changed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Import courier offices"
      onClose={onClose}
      width={620}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy}>{result ? 'Close' : 'Cancel'}</Button>
          {!result && <Button variant="primary" onClick={run} loading={busy} disabled={rows.length === 0 || rows.length > 1000}>Import {rows.length ? `${rows.length} rows` : ''}</Button>}
        </>
      }
    >
      <div className="flex flex-col gap-3 text-[13px]">
        <p className="text-slate m-0">
          Paste or upload a CSV of one courier's offices. Columns it understands: name, city, address (required), province, phone, hours, fee, notes, code, latitude, longitude, courier.
          An office that is already saved (same courier + code, or same name + city) is updated; its fee and on/off setting are kept. Nothing is deleted.
        </p>
        <div>
          <label className={LABEL} htmlFor="imp-courier">Courier for every row</label>
          <select id="imp-courier" className={INPUT} value={courier} onChange={e => setCourier(e.target.value as '' | PickupCourier)}>
            <option value="">Use the courier column in the file</option>
            {PICKUP_COURIERS.map(c => <option key={c} value={c}>{PICKUP_COURIER_LABEL[c]}</option>)}
          </select>
        </div>
        <div>
          <label className={LABEL} htmlFor="imp-file">CSV file</label>
          <input id="imp-file" type="file" accept=".csv,.txt,text/csv" onChange={e => void onFile(e.target.files?.[0])} className="text-[12.5px]" />
        </div>
        <div>
          <label className={LABEL} htmlFor="imp-text">…or paste it here (first line = column names)</label>
          <textarea id="imp-text" className={clsx(INPUT, 'font-mono text-[12px]')} rows={6} value={text} onChange={e => { setText(e.target.value); setResult(null); }} placeholder={'name,city,address,phone,hours\nTCS Express Center Gulshan,Karachi,"Block 13-A, Gulshan-e-Iqbal",021-111-123-456,Mon-Sat 10am-8pm'} />
        </div>
        {text && <p className="text-slate m-0">{rows.length} row{rows.length === 1 ? '' : 's'} found{rows.length > 1000 ? ' - the limit is 1000 per import, split the file' : ''}.</p>}
        {error && <p role="alert" className="text-error m-0">{error}</p>}
        {result && (
          <div className="rounded-lg border border-bone bg-cream px-3 py-2" role="status">
            <p className="font-semibold text-carbon m-0">{result.added} added · {result.updated} updated · {result.skipped} skipped{result.duplicatesInFile ? ` · ${result.duplicatesInFile} repeated in the file` : ''}</p>
            {result.problems.length > 0 && (
              <ul className="m-0 mt-1.5 ps-4 text-[12px] text-error max-h-[140px] overflow-y-auto">
                {result.problems.map(p => <li key={p.row}>Row {p.row}: {p.reason}</li>)}
              </ul>
            )}
          </div>
        )}
      </div>
    </Modal>
  );
}

function PointModal({ point, onClose, onSaved }: { point: PickupPoint | null; onClose: () => void; onSaved: () => void }) {
  const [d, setD] = useState<Draft>(point ? toDraft(point) : EMPTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const set = (k: keyof Draft, v: string | boolean) => setD(p => ({ ...p, [k]: v }));

  const save = async () => {
    const fee = Number(d.fee);
    if (d.name.trim().length < 2) { setError('Enter a name for this point.'); return; }
    if (!d.city.trim()) { setError('City is required.'); return; }
    if (d.address.trim().length < 5) { setError('Enter the full address.'); return; }
    if (d.fee.trim() === '' || !Number.isInteger(fee) || fee < 0 || fee > FEE_MAX) { setError(`Fee must be a whole number from 0 to ${FEE_MAX} (PKR).`); return; }
    const payload: PickupPointPayload = {
      name: d.name.trim(), city: d.city.trim(), province: d.province.trim(), address: d.address.trim(),
      phone: d.phone.trim(), hours: d.hours.trim(), fee, notes: d.notes.trim(), status: d.active ? 'active' : 'inactive',
      courier: d.courier || null, externalCode: d.code.trim(),
    };
    setSaving(true);
    setError('');
    try {
      if (point) await apiAdminUpdatePickupPoint(point._id, payload);
      else await apiAdminCreatePickupPoint(payload);
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save this pickup point.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={point ? 'Edit pickup point' : 'New pickup point'}
      onClose={onClose}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button variant="primary" onClick={save} loading={saving}>{point ? 'Save changes' : 'Create point'}</Button>
        </>
      }
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className={LABEL} htmlFor="pp-courier">Courier</label>
          <select id="pp-courier" className={INPUT} value={d.courier} onChange={e => set('courier', e.target.value)}>
            <option value="">Edudeen partner point</option>
            {PICKUP_COURIERS.map(c => <option key={c} value={c}>{PICKUP_COURIER_LABEL[c]}</option>)}
          </select>
        </div>
        <div>
          <label className={LABEL} htmlFor="pp-code">Branch code (optional)</label>
          <input id="pp-code" className={INPUT} maxLength={40} value={d.code} onChange={e => set('code', e.target.value)} placeholder="The courier's own code" />
        </div>
        <div className="sm:col-span-2">
          <label className={LABEL} htmlFor="pp-name">Name</label>
          <input id="pp-name" className={INPUT} maxLength={80} value={d.name} onChange={e => set('name', e.target.value)} placeholder="e.g. Edudeen Hub - Gulshan" />
        </div>
        <div>
          <label className={LABEL} htmlFor="pp-city">City</label>
          <input id="pp-city" className={INPUT} value={d.city} onChange={e => set('city', e.target.value)} placeholder="e.g. Karachi" />
        </div>
        <div>
          <label className={LABEL} htmlFor="pp-province">Province</label>
          <input id="pp-province" className={INPUT} value={d.province} onChange={e => set('province', e.target.value)} placeholder="e.g. Sindh" />
        </div>
        <div className="sm:col-span-2">
          <label className={LABEL} htmlFor="pp-address">Address</label>
          <textarea id="pp-address" className={INPUT} rows={2} maxLength={250} value={d.address} onChange={e => set('address', e.target.value)} />
        </div>
        <div>
          <label className={LABEL} htmlFor="pp-phone">Phone</label>
          <input id="pp-phone" className={INPUT} inputMode="tel" value={d.phone} onChange={e => set('phone', e.target.value)} />
        </div>
        <div>
          <label className={LABEL} htmlFor="pp-hours">Opening hours</label>
          <input id="pp-hours" className={INPUT} value={d.hours} onChange={e => set('hours', e.target.value)} placeholder="e.g. Mon-Sat 10am-7pm" />
        </div>
        <div>
          <label className={LABEL} htmlFor="pp-fee">Pickup fee (PKR)</label>
          <input id="pp-fee" className={INPUT} inputMode="numeric" value={d.fee} onChange={e => set('fee', e.target.value)} placeholder="0 = free" />
        </div>
        <div className="sm:col-span-2">
          <label className={LABEL} htmlFor="pp-notes">Notes for buyers (optional)</label>
          <input id="pp-notes" className={INPUT} maxLength={200} value={d.notes} onChange={e => set('notes', e.target.value)} placeholder="e.g. Bring your order number and ID" />
        </div>
        <label className="sm:col-span-2 flex items-center gap-2 text-[12.5px] text-graphite cursor-pointer">
          <input type="checkbox" checked={d.active} onChange={e => set('active', e.target.checked)} className="w-[15px] h-[15px] accent-brand-orange" />
          Offer this point at checkout
        </label>
      </div>
      {error && <p role="alert" className="text-[12px] text-error mt-3">{error}</p>}
    </Modal>
  );
}

export function AdminPickupPoints() {
  usePageTitle('Pickup points');
  const [points, setPoints] = useState<PickupPoint[] | null>(null);
  const [error, setError] = useState('');
  const [q, setQ] = useState('');
  const [editing, setEditing] = useState<PickupPoint | 'new' | null>(null);
  const [deleting, setDeleting] = useState<PickupPoint | null>(null);
  const [importing, setImporting] = useState(false);
  const [courierFilter, setCourierFilter] = useState<'all' | 'edudeen' | PickupCourier>('all');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setError('');
    apiAdminListPickupPoints()
      .then(res => setPoints(res.data ?? []))
      .catch(err => { setPoints([]); setError(err instanceof Error ? err.message : 'Failed to load pickup points.'); });
  }, []);
  useEffect(load, [load]);

  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!points) return [];
    const byCourier = courierFilter === 'all' ? points : points.filter(p => (p.courier ?? 'edudeen') === courierFilter);
    if (!t) return byCourier;
    return byCourier.filter(p => [p.name, p.city, p.province, p.address].some(v => (v ?? '').toLowerCase().includes(t)));
  }, [points, q, courierFilter]);

  const toggle = async (p: PickupPoint) => {
    setBusy(true);
    setError('');
    try { await apiAdminUpdatePickupPoint(p._id, { status: p.status === 'inactive' ? 'active' : 'inactive' }); load(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not change the status.'); }
    finally { setBusy(false); }
  };

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try { await apiAdminDeletePickupPoint(deleting._id); setDeleting(null); load(); }
    catch (err) { setError(err instanceof Error ? err.message : 'Failed to delete pickup point.'); }
    finally { setBusy(false); }
  };

  const feeText = (p: PickupPoint) => (p.fee > 0 ? `Rs ${p.fee.toLocaleString()}` : 'Free');
  const badge = (p: PickupPoint) => (
    <span className={clsx('text-[12px] font-semibold px-2 py-[2px] rounded-full', p.status === 'inactive' ? 'bg-bone text-slate' : 'bg-success-bg text-success')}>
      {p.status === 'inactive' ? 'Off' : 'Active'}
    </span>
  );
  const actions = (p: PickupPoint) => (
    <div className="flex items-center justify-end gap-1">
      <button type="button" disabled={busy} onClick={() => toggle(p)} className="px-2 h-8 rounded-lg text-[12px] font-medium text-graphite hover:bg-cream cursor-pointer bg-transparent border border-bone disabled:opacity-50">
        {p.status === 'inactive' ? 'Activate' : 'Deactivate'}
      </button>
      <button type="button" aria-label={`Edit ${p.name}`} onClick={() => setEditing(p)} className="size-8 rounded-lg flex items-center justify-center text-slate hover:text-carbon hover:bg-cream cursor-pointer bg-transparent border-0"><Pencil size={14} /></button>
      <button type="button" aria-label={`Delete ${p.name}`} onClick={() => setDeleting(p)} className="size-8 rounded-lg flex items-center justify-center text-slate hover:text-error hover:bg-error-bg cursor-pointer bg-transparent border-0"><Trash2 size={14} /></button>
    </div>
  );

  return (
    <div>
      <AdminStudioHeader
        eyebrow="Edudeen team workspace · Commerce"
        title="Pickup points"
        subtitle="Places where buyers can collect physical orders. Fees are a flat amount in PKR. Cash on Delivery is not offered for pickup."
        actions={
          <div className="flex gap-2 flex-wrap">
            <Button variant="outline" icon={<Upload size={15} />} onClick={() => setImporting(true)}>Import courier offices</Button>
            <Button variant="primary" icon={<Plus size={15} />} onClick={() => setEditing('new')}>New pickup point</Button>
          </div>
        }
      />

      <div className={clsx(ADMIN_GUTTER, 'pt-6 pb-8 flex flex-col gap-4')}>
        <div className="flex flex-col sm:flex-row gap-2">
          <input
            className={clsx(INPUT, 'sm:max-w-sm')} type="search" value={q} onChange={e => setQ(e.target.value)}
            placeholder="Search name, city or address" aria-label="Search pickup points"
          />
          <select className={clsx(INPUT, 'sm:max-w-[200px]')} value={courierFilter} onChange={e => setCourierFilter(e.target.value as typeof courierFilter)} aria-label="Filter by courier">
            <option value="all">All couriers</option>
            {PICKUP_COURIERS.map(c => <option key={c} value={c}>{PICKUP_COURIER_LABEL[c]}</option>)}
            <option value="edudeen">Edudeen partner points</option>
          </select>
        </div>
        {error && (
          <p role="alert" className="text-[13px] text-error">
            {error} <button type="button" onClick={load} className="underline cursor-pointer bg-transparent border-0 text-error">Try again</button>
          </p>
        )}

        <div className="bg-white border border-bone rounded-xl overflow-hidden">
          {points === null ? (
            <div className="p-5 flex flex-col gap-3"><SkeletonBox height={40} rounded="8px" /><SkeletonBox height={40} rounded="8px" /></div>
          ) : shown.length === 0 ? (
            <EmptyState
              icon={<MapPin size={28} className="text-slate" />}
              title={points.length === 0 ? 'No pickup points' : 'Nothing matches your search'}
              description={points.length === 0 ? 'Add one so buyers can collect orders instead of home delivery.' : 'Try a different word.'}
            />
          ) : (
            <>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left text-[13px]">
                  <thead className="bg-cream text-[12px] uppercase tracking-[0.06em] text-slate">
                    <tr>
                      <th className="px-5 py-3 font-semibold">Point</th>
                      <th className="px-5 py-3 font-semibold">City</th>
                      <th className="px-5 py-3 font-semibold">Fee</th>
                      <th className="px-5 py-3 font-semibold">Hours</th>
                      <th className="px-5 py-3 font-semibold">Status</th>
                      <th className="px-5 py-3" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-bone">
                    {shown.map(p => (
                      <tr key={p._id}>
                        <td className="px-5 py-3"><p className="font-semibold text-carbon">{p.name}{p.courier && <span className="ms-2 text-[11px] font-bold px-1.5 py-[1px] rounded bg-[#eaf2f8] text-brand-royal align-middle">{PICKUP_COURIER_LABEL[p.courier]}</span>}</p><p className="text-[12px] text-slate">{p.address}</p></td>
                        <td className="px-5 py-3 text-charcoal">{p.city}{p.province ? `, ${p.province}` : ''}</td>
                        <td className="px-5 py-3 font-semibold text-carbon">{feeText(p)}</td>
                        <td className="px-5 py-3 text-charcoal">{p.hours || '—'}</td>
                        <td className="px-5 py-3">{badge(p)}</td>
                        <td className="px-5 py-3">{actions(p)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <ul className="md:hidden divide-y divide-bone">
                {shown.map(p => (
                  <li key={p._id} className="p-4 flex flex-col gap-2">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-carbon text-[14px] min-w-0 break-words">{p.name}{p.courier && <span className="ms-2 text-[11px] font-bold px-1.5 py-[1px] rounded bg-[#eaf2f8] text-brand-royal">{PICKUP_COURIER_LABEL[p.courier]}</span>}</p>
                      {badge(p)}
                    </div>
                    <p className="text-[12.5px] text-charcoal">{p.address}, {p.city}</p>
                    <p className="text-[12.5px] text-slate">{feeText(p)}{p.hours ? ` · ${p.hours}` : ''}{p.phone ? ` · ${p.phone}` : ''}</p>
                    {actions(p)}
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>

      {editing && (
        <PointModal
          point={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); load(); }}
        />
      )}
      {importing && <ImportModal onClose={() => setImporting(false)} onDone={load} />}
      {deleting && (
        <Modal
          title="Delete pickup point?"
          onClose={() => setDeleting(null)}
          footer={
            <>
              <Button variant="ghost" onClick={() => setDeleting(null)} disabled={busy}>Cancel</Button>
              <Button variant="primary" onClick={remove} loading={busy}>Delete</Button>
            </>
          }
        >
          <p className="text-[13px] text-charcoal">
            "{deleting.name}" will no longer be offered at checkout. Orders already placed keep their pickup details.
          </p>
        </Modal>
      )}
    </div>
  );
}

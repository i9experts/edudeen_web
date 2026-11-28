import { useCallback, useEffect, useState } from 'react';
import { HardDrive, Play, Plus } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { AdminPageHeader } from '@/components/comman/ui/AdminPageHeader';
import { Button } from '@/components/comman/ui/Button';
import { Input, Select } from '@/components/comman/ui/Input';
import { Modal } from '@/components/comman/ui/Modal';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { useToast } from '@/contexts/ToastContext';
import { apiAcctAssets, apiAcctCreateAsset, apiAcctDisposeAsset, apiAcctRunDepreciation, fmtAmount, fmtDay, todayStr, type FixedAsset } from '@/api/services/accounting';
import { AccountSelect, DateField, ErrorBox, Tile } from './acctShared';
import { errMsg, useAcctRights } from './acctUtils';

const CATEGORIES = [{ value: 'computers', label: 'Computers & equipment' }, { value: 'furniture', label: 'Furniture & fixtures' }, { value: 'vehicles', label: 'Vehicles' }, { value: 'other', label: 'Other' }];

/** Fixed-asset register with straight-line monthly depreciation (posted automatically). */
export function AdminFixedAssets() {
  usePageTitle('Fixed assets');
  const toast = useToast();
  const { canPrepare, canApprove } = useAcctRights();
  const [rows, setRows] = useState<FixedAsset[] | null>(null);
  const [error, setError] = useState('');
  const [adding, setAdding] = useState(false);
  const [disposing, setDisposing] = useState<FixedAsset | null>(null);
  const [running, setRunning] = useState(false);
  const load = useCallback(() => { apiAcctAssets().then(r => { setRows(r.data); setError(''); }).catch(e => setError(errMsg(e, 'Could not load assets.'))); }, []);
  useEffect(load, [load]);
  const runDep = async () => {
    setRunning(true);
    try { const r = await apiAcctRunDepreciation(); toast.success(r.data.posted ? `${r.data.posted} depreciation entr${r.data.posted === 1 ? 'y' : 'ies'} posted.` : 'Depreciation is up to date.'); load(); }
    catch (e) { toast.error(errMsg(e, 'Could not run depreciation.')); } finally { setRunning(false); }
  };
  const active = rows?.filter(a => a.status === 'active') ?? [];
  const sum = (k: 'cost' | 'accumulatedDepreciation' | 'netBookValue') => active.reduce((s, a) => s + a[k], 0);

  return (
    <>
      <AdminPageHeader title="Fixed assets" subtitle="Straight-line depreciation posts automatically each month, starting the month after purchase." icon={<HardDrive size={18} />}
        actions={<>
          {canPrepare && <Button size="sm" variant="ghost" icon={<Play size={13} />} loading={running} onClick={() => void runDep()}>Run depreciation</Button>}
          {canPrepare && <Button size="sm" icon={<Plus size={14} />} onClick={() => setAdding(true)}>Add asset</Button>}
        </>} />
      <div className="px-4 sm:px-7 py-5 flex flex-col gap-4">
        {error && <ErrorBox message={error} onRetry={load} />}
        {!rows && !error && <SkeletonBox className="h-48 w-full" />}
        {rows && (
          <>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <Tile label="Cost (in use)" value={fmtAmount(sum('cost'))} />
              <Tile label="Accumulated depreciation" value={fmtAmount(sum('accumulatedDepreciation'))} sub="Posted since the books started" />
              <Tile label="Net book value" value={fmtAmount(sum('netBookValue'))} />
            </div>
            {rows.length === 0 ? <div className="rounded-xl border border-bone bg-white px-4 py-8 text-center text-[13px] text-slate">No assets yet. Assets bought before the books start belong in the opening balances too.</div> : (
              <div className="rounded-xl border border-bone bg-white overflow-x-auto">
                <table className="w-full text-[13px] min-w-[760px]">
                  <thead><tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-bone">
                    <th className="px-3 py-2.5 font-semibold">Asset</th><th className="px-3 py-2.5 font-semibold">Bought</th><th className="px-3 py-2.5 font-semibold text-right">Cost</th>
                    <th className="px-3 py-2.5 font-semibold text-right">Life</th><th className="px-3 py-2.5 font-semibold text-right">Depreciated</th><th className="px-3 py-2.5 font-semibold text-right">Book value</th><th className="px-3 py-2.5" />
                  </tr></thead>
                  <tbody>
                    {rows.map(a => (
                      <tr key={a._id} className="border-b border-bone last:border-0">
                        <td className="px-3 py-2.5">{a.name}<span className="block text-[11.5px] text-slate">{CATEGORIES.find(c => c.value === a.category)?.label}{a.tag ? ` · ${a.tag}` : ''}{a.status === 'disposed' ? ` · disposed ${fmtDay(a.disposedAt)}` : ''}</span></td>
                        <td className="px-3 py-2.5 whitespace-nowrap">{fmtDay(a.purchaseDate)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{fmtAmount(a.cost)}</td>
                        <td className="px-3 py-2.5 text-right">{a.usefulLifeMonths} mo</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{fmtAmount(a.accumulatedDepreciation)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{a.status === 'disposed' ? '—' : fmtAmount(a.netBookValue)}</td>
                        <td className="px-3 py-2.5 text-right">{a.status === 'active' && canApprove && <Button size="sm" variant="ghost" onClick={() => setDisposing(a)}>Dispose</Button>}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )}
      </div>
      {adding && <AssetForm onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load(); }} />}
      {disposing && <DisposeForm asset={disposing} onClose={() => setDisposing(null)} onSaved={() => { setDisposing(null); load(); }} />}
    </>
  );
}

function AssetForm({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [f, setF] = useState({ name: '', category: 'computers', tag: '', purchaseDate: todayStr(), cost: '', salvage: '0', usefulLifeMonths: '36', postPurchase: true, purchaseCreditAccount: '1010', notes: '' });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const beforeBooks = f.purchaseDate < '2026-07-01';
  const save = async () => {
    setSaving(true); setError('');
    try {
      await apiAcctCreateAsset({
        name: f.name, category: f.category, tag: f.tag || null, purchaseDate: f.purchaseDate, cost: Number(f.cost), salvage: Number(f.salvage || 0),
        usefulLifeMonths: Number(f.usefulLifeMonths), postPurchase: !beforeBooks && f.postPurchase, purchaseCreditAccount: f.purchaseCreditAccount, notes: f.notes || null,
      });
      onSaved();
    } catch (e) { setError(errMsg(e, 'Could not add the asset.')); } finally { setSaving(false); }
  };
  return (
    <Modal title="Add fixed asset" onClose={onClose} width={560} fullHeightMobile footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={saving} onClick={() => void save()}>Add asset</Button></>}>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="sm:col-span-2"><Input label="Name" value={f.name} maxLength={160} onChange={e => setF({ ...f, name: e.target.value })} placeholder="e.g. MacBook Pro for design team" /></div>
        <Select label="Category" value={f.category} onChange={e => setF({ ...f, category: e.target.value })}>{CATEGORIES.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}</Select>
        <Input label="Tag / serial (optional)" value={f.tag} maxLength={60} onChange={e => setF({ ...f, tag: e.target.value })} />
        <DateField label="Purchase date" value={f.purchaseDate} onChange={v => setF({ ...f, purchaseDate: v })} />
        <Input label="Cost (PKR)" inputMode="decimal" value={f.cost} onChange={e => setF({ ...f, cost: e.target.value })} />
        <Input label="Salvage value (PKR)" inputMode="decimal" value={f.salvage} onChange={e => setF({ ...f, salvage: e.target.value })} />
        <Input label="Useful life (months)" inputMode="numeric" value={f.usefulLifeMonths} onChange={e => setF({ ...f, usefulLifeMonths: e.target.value })} />
        {beforeBooks ? (
          <p className="sm:col-span-2 m-0 text-[12.5px] text-slate">Bought before the books start: include its cost and accumulated depreciation in the opening balances. Depreciation from July 2026 posts automatically.</p>
        ) : (
          <div className="sm:col-span-2 flex flex-col gap-2">
            <label className="flex items-center gap-2 text-[13px] cursor-pointer"><input type="checkbox" checked={f.postPurchase} onChange={e => setF({ ...f, postPurchase: e.target.checked })} /> Post the purchase now (Dr asset / Cr the account below)</label>
            {f.postPurchase && <AccountSelect label="Paid from / owed on" value={f.purchaseCreditAccount} onChange={c => setF({ ...f, purchaseCreditAccount: c })} filter={a => a.type === 'asset' || a.type === 'liability'} />}
          </div>
        )}
        <div className="sm:col-span-2"><Input label="Notes (optional)" value={f.notes} maxLength={400} onChange={e => setF({ ...f, notes: e.target.value })} /></div>
        {error && <p role="alert" className="sm:col-span-2 m-0 text-[12.5px] text-error">{error}</p>}
      </div>
    </Modal>
  );
}

function DisposeForm({ asset, onClose, onSaved }: { asset: FixedAsset; onClose: () => void; onSaved: () => void }) {
  const [date, setDate] = useState(todayStr());
  const [proceeds, setProceeds] = useState('0');
  const [account, setAccount] = useState('1010');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const save = async () => {
    setSaving(true); setError('');
    try { await apiAcctDisposeAsset(asset._id, { date, proceeds: Number(proceeds || 0), proceedsAccount: account }); onSaved(); } catch (e) { setError(errMsg(e, 'Could not dispose the asset.')); } finally { setSaving(false); }
  };
  return (
    <Modal title={`Dispose ${asset.name}`} onClose={onClose} mobileSheet footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button variant="danger" loading={saving} onClick={() => void save()}>Dispose</Button></>}>
      <div className="flex flex-col gap-3">
        <p className="m-0 text-[13px] text-slate">Depreciation is brought up to date first. The difference between the sale price and the book value is posted as a gain (Other income) or loss (Miscellaneous).</p>
        <DateField label="Disposal date" value={date} onChange={setDate} />
        <Input label="Sale price (PKR, 0 if scrapped)" inputMode="decimal" value={proceeds} onChange={e => setProceeds(e.target.value)} />
        {Number(proceeds) > 0 && <AccountSelect label="Received into" value={account} onChange={setAccount} filter={a => a.type === 'asset'} />}
        {error && <p role="alert" className="m-0 text-[12.5px] text-error">{error}</p>}
      </div>
    </Modal>
  );
}

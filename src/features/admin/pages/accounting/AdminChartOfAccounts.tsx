import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ListTree, Plus } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { AdminPageHeader } from '@/components/comman/ui/AdminPageHeader';
import { Button } from '@/components/comman/ui/Button';
import { Input, Select } from '@/components/comman/ui/Input';
import { Modal } from '@/components/comman/ui/Modal';
import { TabBar } from '@/components/comman/ui/TabBar';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { useToast } from '@/contexts/ToastContext';
import {
  ACCOUNT_SUBTYPES, ACCOUNT_TYPES, apiAcctCreateAccount, apiAcctDeleteAccount, apiAcctSaveVendor, apiAcctUpdateAccount, apiAcctVendors,
  type Account, type AccountType, type Vendor,
} from '@/api/services/accounting';
import { ErrorBox } from './acctShared';
import { errMsg, reloadAccounts, useAccounts, useAcctRights } from './acctUtils';

/** Chart of accounts (and the vendor list used on payable lines). */
export function AdminChartOfAccounts() {
  usePageTitle('Chart of accounts');
  const [tab, setTab] = useState<'accounts' | 'vendors'>('accounts');
  return (
    <>
      <AdminPageHeader title="Chart of accounts" subtitle="Account codes are permanent once used. System accounts receive automatic postings: rename them freely, but they can't be removed." icon={<ListTree size={18} />} />
      <div className="px-4 sm:px-7 py-5 flex flex-col gap-4">
        <TabBar tabs={[{ id: 'accounts', label: 'Accounts' }, { id: 'vendors', label: 'Vendors' }]} active={tab} onChange={id => setTab(id as 'accounts' | 'vendors')} />
        {tab === 'accounts' ? <AccountsTab /> : <VendorsTab />}
      </div>
    </>
  );
}

function AccountsTab() {
  const toast = useToast();
  const accounts = useAccounts();
  const { canPrepare } = useAcctRights();
  const [editing, setEditing] = useState<Account | 'new' | null>(null);
  const [showInactive, setShowInactive] = useState(false);
  const remove = async (a: Account) => {
    if (!window.confirm(`Delete account ${a.code} ${a.name}?`)) return;
    try { await apiAcctDeleteAccount(a.code); toast.success('Account deleted.'); void reloadAccounts(); } catch (e) { toast.error(errMsg(e, 'Could not delete.')); }
  };
  if (!accounts) return <SkeletonBox className="h-64 w-full" />;
  const list = accounts.filter(a => showInactive || a.isActive);
  return (
    <>
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <label className="flex items-center gap-2 text-[13px] text-graphite cursor-pointer"><input type="checkbox" checked={showInactive} onChange={e => setShowInactive(e.target.checked)} /> Show inactive accounts</label>
        {canPrepare && <Button size="sm" icon={<Plus size={14} />} onClick={() => setEditing('new')}>Add account</Button>}
      </div>
      {ACCOUNT_TYPES.map(t => {
        const rows = list.filter(a => a.type === t.value);
        if (!rows.length) return null;
        return (
          <section key={t.value} className="rounded-xl border border-bone bg-white overflow-hidden">
            <h2 className="m-0 px-4 py-2.5 text-[13px] font-semibold text-carbon bg-cream/60 border-b border-bone">{t.label}</h2>
            <ul className="m-0 p-0 list-none">
              {rows.map(a => (
                <li key={a.code} className="flex items-center gap-3 px-4 py-2.5 border-b border-bone last:border-0 text-[13px]">
                  <span className="font-mono text-[12px] text-graphite w-12 shrink-0">{a.code}</span>
                  <div className="flex-1 min-w-0">
                    <Link to={`/admin/accounting/reports/general-ledger?account=${a.code}`} className="text-carbon no-underline hover:underline">{a.name}</Link>
                    <span className="ms-2 text-[11.5px] text-slate">{ACCOUNT_SUBTYPES[a.type]?.find(s => s.value === a.subtype)?.label ?? a.subtype}{a.isSystem ? ' · system' : ''}{!a.isActive ? ' · inactive' : ''}{a.currency ? ` · ${a.currency}` : ''}</span>
                    {a.description && <p className="m-0 text-[12px] text-slate line-clamp-1">{a.description}</p>}
                  </div>
                  {canPrepare && <Button size="sm" variant="ghost" onClick={() => setEditing(a)}>Edit</Button>}
                  {canPrepare && !a.isSystem && !a.inUse && <Button size="sm" variant="ghost" onClick={() => void remove(a)}>Delete</Button>}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {editing && <AccountForm account={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void reloadAccounts(); }} />}
    </>
  );
}

function AccountForm({ account, onClose, onSaved }: { account: Account | null; onClose: () => void; onSaved: () => void }) {
  const [code, setCode] = useState(account?.code ?? '');
  const [name, setName] = useState(account?.name ?? '');
  const [type, setType] = useState<AccountType>(account?.type ?? 'expense');
  const [subtype, setSubtype] = useState(account?.subtype ?? 'opex');
  const [description, setDescription] = useState(account?.description ?? '');
  const [isActive, setIsActive] = useState(account?.isActive ?? true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const save = async () => {
    setSaving(true); setError('');
    try {
      if (account) await apiAcctUpdateAccount(account.code, { name, description: description || null, isActive, ...(account.isSystem ? {} : { subtype }) });
      else await apiAcctCreateAccount({ code, name, type, subtype, description: description || null });
      onSaved();
    } catch (e) { setError(errMsg(e, 'Could not save the account.')); } finally { setSaving(false); }
  };
  return (
    <Modal title={account ? `Edit ${account.code}` : 'Add account'} onClose={onClose} mobileSheet
      footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={saving} onClick={() => void save()}>Save</Button></>}>
      <div className="flex flex-col gap-3">
        {!account && <Input label="Code (3–6 digits)" value={code} inputMode="numeric" maxLength={6} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} placeholder="e.g. 6110" />}
        <Input label="Name" value={name} maxLength={120} onChange={e => setName(e.target.value)} />
        {!account && (
          <Select label="Type" value={type} onChange={e => { const t = e.target.value as AccountType; setType(t); setSubtype(ACCOUNT_SUBTYPES[t][0].value); }}>
            {ACCOUNT_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
          </Select>
        )}
        <Select label="Subtype" value={subtype} disabled={!!account?.isSystem} onChange={e => setSubtype(e.target.value)}>
          {ACCOUNT_SUBTYPES[account?.type ?? type].map(s => <option key={s.value} value={s.value}>{s.label}</option>)}
        </Select>
        <Input label="Description (optional)" value={description} maxLength={400} onChange={e => setDescription(e.target.value)} />
        {account && !account.isSystem && <label className="flex items-center gap-2 text-[13px] cursor-pointer"><input type="checkbox" checked={isActive} onChange={e => setIsActive(e.target.checked)} /> Active</label>}
        {error && <p role="alert" className="m-0 text-[12.5px] text-error">{error}</p>}
      </div>
    </Modal>
  );
}

function VendorsTab() {
  const { canPrepare } = useAcctRights();
  const [rows, setRows] = useState<Vendor[] | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<Vendor | 'new' | null>(null);
  const load = useCallback(() => { apiAcctVendors().then(r => { setRows(r.data); setError(''); }).catch(e => setError(errMsg(e, 'Could not load vendors.'))); }, []);
  useEffect(load, [load]);
  return (
    <>
      <div className="flex justify-between items-center gap-3 flex-wrap">
        <p className="m-0 text-[12.5px] text-slate">Suppliers you owe money to (hosting, couriers, rent). Pick them on payable lines; their balances appear in the vendor ledger.</p>
        {canPrepare && <Button size="sm" icon={<Plus size={14} />} onClick={() => setEditing('new')}>Add vendor</Button>}
      </div>
      {error && <ErrorBox message={error} onRetry={load} />}
      {!rows && !error && <SkeletonBox className="h-32 w-full" />}
      {rows && rows.length === 0 && <div className="rounded-xl border border-bone bg-white px-4 py-8 text-center text-[13px] text-slate">No vendors yet.</div>}
      {rows && rows.length > 0 && (
        <ul className="m-0 p-0 list-none rounded-xl border border-bone bg-white">
          {rows.map(v => (
            <li key={v._id} className="flex items-center gap-3 px-4 py-2.5 border-b border-bone last:border-0 text-[13px]">
              <div className="flex-1 min-w-0">
                <Link to={`/admin/accounting/reports/party-ledger?partyType=vendor&partyId=${v._id}`} className="text-carbon no-underline hover:underline">{v.name}</Link>
                <span className="ms-2 text-[12px] text-slate">{[v.contact, v.email, v.phone, v.taxId && `NTN ${v.taxId}`].filter(Boolean).join(' · ')}{!v.isActive ? ' · inactive' : ''}</span>
              </div>
              {canPrepare && <Button size="sm" variant="ghost" onClick={() => setEditing(v)}>Edit</Button>}
            </li>
          ))}
        </ul>
      )}
      {editing && <VendorForm vendor={editing === 'new' ? null : editing} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
    </>
  );
}

function VendorForm({ vendor, onClose, onSaved }: { vendor: Vendor | null; onClose: () => void; onSaved: () => void }) {
  const [v, setV] = useState({ name: vendor?.name ?? '', contact: vendor?.contact ?? '', email: vendor?.email ?? '', phone: vendor?.phone ?? '', taxId: vendor?.taxId ?? '', isActive: vendor?.isActive ?? true });
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const save = async () => {
    setSaving(true); setError('');
    try { await apiAcctSaveVendor(vendor?._id ?? null, v); onSaved(); } catch (e) { setError(errMsg(e, 'Could not save the vendor.')); } finally { setSaving(false); }
  };
  return (
    <Modal title={vendor ? 'Edit vendor' : 'Add vendor'} onClose={onClose} mobileSheet footer={<><Button variant="ghost" onClick={onClose}>Cancel</Button><Button loading={saving} onClick={() => void save()}>Save</Button></>}>
      <div className="flex flex-col gap-3">
        <Input label="Name" value={v.name} maxLength={160} onChange={e => setV({ ...v, name: e.target.value })} />
        <Input label="Contact person" value={v.contact} maxLength={160} onChange={e => setV({ ...v, contact: e.target.value })} />
        <Input label="Email" value={v.email} maxLength={160} onChange={e => setV({ ...v, email: e.target.value })} />
        <Input label="Phone" value={v.phone} maxLength={40} onChange={e => setV({ ...v, phone: e.target.value })} />
        <Input label="Tax number (NTN)" value={v.taxId} maxLength={40} onChange={e => setV({ ...v, taxId: e.target.value })} />
        {vendor && <label className="flex items-center gap-2 text-[13px] cursor-pointer"><input type="checkbox" checked={v.isActive} onChange={e => setV({ ...v, isActive: e.target.checked })} /> Active</label>}
        {error && <p role="alert" className="m-0 text-[12.5px] text-error">{error}</p>}
      </div>
    </Modal>
  );
}

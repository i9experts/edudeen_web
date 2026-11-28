import { useEffect, useMemo, useState } from 'react';
import { clsx } from 'clsx';
import { Plus, Trash2 } from 'lucide-react';
import { Modal } from '@/components/comman/ui/Modal';
import { Button } from '@/components/comman/ui/Button';
import { Input, Select } from '@/components/comman/ui/Input';
import { useToast } from '@/contexts/ToastContext';
import {
  apiAcctCreateJournal, apiAcctCreateOpening, apiAcctJournalAction, apiAcctUpdateJournal, apiAcctVendors, fmtAmount, todayStr,
  type JournalEntry, type JournalInput, type Vendor,
} from '@/api/services/accounting';
import { AccountSelect, DateField } from './acctShared';
import { errMsg } from './acctUtils';

interface Row { key: number; accountCode: string; description: string; debit: string; credit: string; vendorId: string }
let seq = 0;
const blank = (): Row => ({ key: ++seq, accountCode: '', description: '', debit: '', credit: '', vendorId: '' });
const num = (s: string) => { const n = Number(String(s).replace(/,/g, '')); return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0; };

/**
 * Balanced-lines editor for a manual journal (or the opening balances). Saves a draft, optionally submitting it
 * for approval in the same step. Opening balances may be left unbalanced: the server puts the difference on
 * Opening balance equity.
 */
export function JournalEditor({ entry, mode = 'manual', booksStart, onClose, onSaved }: {
  entry: JournalEntry | null; mode?: 'manual' | 'opening'; booksStart?: string; onClose: () => void; onSaved: () => void;
}) {
  const toast = useToast();
  const opening = mode === 'opening' || entry?.kind === 'opening';
  const [date, setDate] = useState(entry ? entry.date.slice(0, 10) : opening ? (booksStart ?? '2026-07-01') : todayStr());
  const [memo, setMemo] = useState(entry?.memo ?? '');
  const [rows, setRows] = useState<Row[]>(() => {
    const fromEntry = (entry?.lines ?? [])
      .filter(l => !(opening && l.accountCode === '3900' && l.description === 'Balancing figure'))
      .map(l => ({ key: ++seq, accountCode: l.accountCode, description: l.description ?? '', debit: l.debit ? String(l.debit) : '', credit: l.credit ? String(l.credit) : '', vendorId: l.party?.type === 'vendor' ? l.party.id : '' }));
    return fromEntry.length ? fromEntry : [blank(), blank()];
  });
  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [saving, setSaving] = useState<'draft' | 'submit' | null>(null);
  const [error, setError] = useState('');
  useEffect(() => { apiAcctVendors().then(r => setVendors(r.data.filter(v => v.isActive))).catch(() => {}); }, []);

  const totals = useMemo(() => {
    const dr = rows.reduce((s, r) => s + Math.round(num(r.debit) * 100), 0) / 100;
    const cr = rows.reduce((s, r) => s + Math.round(num(r.credit) * 100), 0) / 100;
    return { dr, cr, diff: Math.round((dr - cr) * 100) / 100 };
  }, [rows]);
  const set = (key: number, patch: Partial<Row>) => setRows(rs => rs.map(r => (r.key === key ? { ...r, ...patch } : r)));

  const save = async (submit: boolean) => {
    const used = rows.filter(r => r.accountCode || num(r.debit) || num(r.credit));
    if (used.some(r => !r.accountCode)) return setError('Choose an account on every line.');
    if (used.some(r => (num(r.debit) > 0) === (num(r.credit) > 0))) return setError('Each line needs either a debit or a credit.');
    if (!opening && used.length < 2) return setError('A journal needs at least two lines.');
    if (!opening && totals.diff !== 0) return setError('Debits and credits must be equal.');
    if (opening && !used.length) return setError('Enter at least one opening balance.');
    const body: JournalInput = {
      date, memo: memo.trim() || undefined,
      lines: used.map(r => {
        const v = vendors.find(x => x._id === r.vendorId);
        return { accountCode: r.accountCode, debit: num(r.debit) || undefined, credit: num(r.credit) || undefined, description: r.description.trim() || null, party: v ? { type: 'vendor', id: v._id, name: v.name } : null };
      }),
    };
    setError('');
    setSaving(submit ? 'submit' : 'draft');
    try {
      const saved = entry
        ? (await apiAcctUpdateJournal(entry._id, body)).data
        : opening ? (await apiAcctCreateOpening(body)).data : (await apiAcctCreateJournal(body)).data;
      if (submit) await apiAcctJournalAction(saved._id, 'submit');
      toast.success(submit ? 'Sent for approval.' : 'Draft saved.');
      onSaved();
    } catch (e) {
      setError(errMsg(e, 'Could not save the entry.'));
    } finally {
      setSaving(null);
    }
  };

  return (
    <Modal title={entry ? 'Edit draft' : opening ? 'Opening balances' : 'New journal entry'} onClose={onClose} width={920} fullHeightMobile
      footer={<>
        <Button variant="ghost" onClick={onClose}>Cancel</Button>
        <Button variant="outline" loading={saving === 'draft'} disabled={!!saving} onClick={() => void save(false)}>Save draft</Button>
        <Button loading={saving === 'submit'} disabled={!!saving} onClick={() => void save(true)}>Save & send for approval</Button>
      </>}>
      <div className="flex flex-col gap-4">
        {opening ? (
          <p className="m-0 text-[13px] text-slate leading-relaxed">
            Enter what each account held at the close of <strong>{booksStart ?? '2026-07-01'}</strong>, in PKR: bank and cash balances, fixed assets at cost and their accumulated depreciation, loans, money owed to sellers, capital.
            Assets go in Debit; liabilities, accumulated depreciation and capital in Credit. Any difference is posted to <em>Opening balance equity (3900)</em> automatically.
          </p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-[180px_1fr] gap-3">
            <DateField label="Date" value={date} onChange={setDate} />
            <Input label="Description" value={memo} maxLength={500} onChange={e => setMemo(e.target.value)} placeholder="e.g. Office rent for August" />
          </div>
        )}

        <div className="rounded-lg border border-bone overflow-x-auto">
          <table className="w-full text-[13px] min-w-[760px]">
            <thead>
              <tr className="text-left text-[11.5px] uppercase tracking-wide text-slate border-b border-bone bg-cream/60">
                <th className="px-2 py-2 font-semibold w-[34%]">Account</th>
                <th className="px-2 py-2 font-semibold">Line note</th>
                <th className="px-2 py-2 font-semibold w-[16%]">Vendor</th>
                <th className="px-2 py-2 font-semibold text-right w-[12%]">Debit</th>
                <th className="px-2 py-2 font-semibold text-right w-[12%]">Credit</th>
                <th className="w-9" />
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.key} className="border-b border-bone last:border-0 align-top">
                  <td className="px-2 py-1.5"><AccountSelect value={r.accountCode} onChange={c => set(r.key, { accountCode: c })} aria-label={`Account, line ${i + 1}`} /></td>
                  <td className="px-2 py-1.5"><Input value={r.description} maxLength={300} onChange={e => set(r.key, { description: e.target.value })} aria-label={`Note, line ${i + 1}`} /></td>
                  <td className="px-2 py-1.5">
                    <Select value={r.vendorId} onChange={e => set(r.key, { vendorId: e.target.value })} aria-label={`Vendor, line ${i + 1}`}>
                      <option value="">—</option>
                      {vendors.map(v => <option key={v._id} value={v._id}>{v.name}</option>)}
                    </Select>
                  </td>
                  <td className="px-2 py-1.5"><Input inputMode="decimal" className="text-right" value={r.debit} onChange={e => set(r.key, { debit: e.target.value, credit: e.target.value ? '' : r.credit })} aria-label={`Debit, line ${i + 1}`} /></td>
                  <td className="px-2 py-1.5"><Input inputMode="decimal" className="text-right" value={r.credit} onChange={e => set(r.key, { credit: e.target.value, debit: e.target.value ? '' : r.debit })} aria-label={`Credit, line ${i + 1}`} /></td>
                  <td className="px-1 py-1.5 text-center">
                    <Button size="sm" variant="ghost" aria-label={`Remove line ${i + 1}`} icon={<Trash2 size={14} />} disabled={rows.length <= (opening ? 1 : 2)} onClick={() => setRows(rs => rs.filter(x => x.key !== r.key))} />
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t border-bone bg-cream/60 font-semibold">
                <td className="px-2 py-2" colSpan={3}>
                  <Button size="sm" variant="ghost" icon={<Plus size={13} />} onClick={() => setRows(rs => [...rs, blank()])}>Add line</Button>
                </td>
                <td className="px-2 py-2 text-right tabular-nums">{fmtAmount(totals.dr)}</td>
                <td className="px-2 py-2 text-right tabular-nums">{fmtAmount(totals.cr)}</td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
        <p className={clsx('m-0 text-[12.5px]', totals.diff === 0 ? 'text-success' : opening ? 'text-slate' : 'text-error')}>
          {totals.diff === 0 ? 'Balanced.' : opening
            ? `Difference ${fmtAmount(Math.abs(totals.diff))} will be posted to Opening balance equity as a ${totals.diff > 0 ? 'credit' : 'debit'}.`
            : `Out of balance by ${fmtAmount(Math.abs(totals.diff))}.`}
        </p>
        {error && <p role="alert" className="m-0 text-[12.5px] text-error">{error}</p>}
      </div>
    </Modal>
  );
}

import { useCallback, useEffect, useState } from 'react';
import { Landmark, Plus } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { AdminPageHeader } from '@/components/comman/ui/AdminPageHeader';
import { Button } from '@/components/comman/ui/Button';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { apiAcctOpening, fmtAmount, fmtDay, type JournalEntry } from '@/api/services/accounting';
import { Card, ErrorBox, StatusPill } from './acctShared';
import { accountLabel, errMsg, useAccounts, useAcctRights } from './acctUtils';
import { JournalEditor } from './JournalEditor';
import { JournalDetail } from './AdminJournals';

/** Opening balances as at the books start (1 July 2026): one entry, prepared and then approved. */
export function AdminOpeningBalances() {
  usePageTitle('Opening balances');
  const accounts = useAccounts();
  const { canPrepare } = useAcctRights();
  const [data, setData] = useState<{ booksStart: string; posted: JournalEntry | null; drafts: JournalEntry[] } | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<JournalEntry | 'new' | null>(null);
  const [open, setOpen] = useState<string | null>(null);
  const load = useCallback(() => {
    apiAcctOpening().then(r => { setData(r.data); setError(''); }).catch(e => setError(errMsg(e, 'Could not load opening balances.')));
  }, []);
  useEffect(load, [load]);

  return (
    <>
      <AdminPageHeader title="Opening balances" subtitle={`What every account held when the books started (${data?.booksStart ?? '2026-07-01'}). Posted once, after approval.`} icon={<Landmark size={18} />}
        actions={canPrepare && data && !data.posted && <Button size="sm" icon={<Plus size={14} />} onClick={() => setEditing('new')}>Enter opening balances</Button>} />
      <div className="px-4 sm:px-7 py-5 flex flex-col gap-4">
        {error && <ErrorBox message={error} onRetry={load} />}
        {!data && !error && <SkeletonBox className="h-40 w-full" />}
        {data?.posted && (
          <Card title={<>Posted · {data.posted.number}</>} actions={<span className="text-[12.5px] text-slate">Approved {fmtDay(data.posted.approvedAt)}</span>}>
            <table className="w-full text-[13px]">
              <tbody>
                {data.posted.lines.map((l, i) => (
                  <tr key={i} className="border-b border-bone last:border-0">
                    <td className="px-4 py-2">{accountLabel(accounts, l.accountCode)}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{l.debit ? fmtAmount(l.debit) : ''}</td>
                    <td className="px-4 py-2 text-right tabular-nums">{l.credit ? fmtAmount(l.credit) : ''}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="m-0 px-4 py-3 text-[12.5px] text-slate">To correct an opening balance, post a journal entry dated on or after {data.booksStart}.</p>
          </Card>
        )}
        {data && !data.posted && data.drafts.length === 0 && (
          <div className="rounded-xl border border-bone bg-white px-4 py-8 text-[13px] text-slate leading-relaxed">
            <p className="m-0 text-carbon font-semibold">No opening balances yet.</p>
            <p className="m-0 mt-1">Enter the balance of each bank and cash account, fixed assets at cost and their accumulated depreciation, loans, money owed to sellers and vendors, and the owner's capital as at {data.booksStart}.
              Sales, payouts and subscriptions from {data.booksStart} onwards post automatically, so don't include them here.</p>
          </div>
        )}
        {data && data.drafts.map(d => (
          <button key={d._id} type="button" onClick={() => setOpen(d._id)} className="text-left rounded-xl border border-bone bg-white px-4 py-3 flex items-center justify-between gap-3 cursor-pointer hover:bg-fog">
            <span className="text-[13px] text-carbon">{d.memo || 'Opening balances'} · {d.lines.length} lines · {fmtAmount(d.total)}</span>
            <StatusPill status={d.status} />
          </button>
        ))}
      </div>
      {editing && <JournalEditor entry={editing === 'new' ? null : editing} mode="opening" booksStart={data?.booksStart} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); load(); }} />}
      {open && <JournalDetail id={open} onClose={() => setOpen(null)} onChanged={load} onEdit={j => { setOpen(null); setEditing(j); }} />}
    </>
  );
}

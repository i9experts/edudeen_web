import { useCallback, useEffect, useState } from 'react';
import { Megaphone, Trash2 } from 'lucide-react';
import { Button, Card } from '@/components/comman/ui';
import { useToast } from '@/contexts/ToastContext';
import { apiDeleteAnnouncement, apiGetSellerAnnouncements, apiPostAnnouncement, type CourseAnnouncement } from '@/api/services/classroom';

/** Course builder: post a message to everyone enrolled (3 a day). Posting and deleting are instant; they are not part of "Save course content". */
export function CourseAnnouncements({ storeId, productId }: { storeId: string; productId: string }) {
  const toast = useToast();
  const [rows, setRows] = useState<CourseAnnouncement[] | null>(null);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setError('');
    return apiGetSellerAnnouncements(storeId, productId).then(r => setRows(r.data)).catch(e => { setRows([]); setError(e instanceof Error ? e.message : 'Could not load announcements.'); });
  }, [storeId, productId]);
  useEffect(() => { void load(); }, [load]);

  const post = async () => {
    if (busy || text.trim().length < 5) return;
    setBusy(true);
    try {
      const res = await apiPostAnnouncement(storeId, productId, text.trim());
      toast.success(res.message ?? 'Announcement posted');
      setText('');
      await load();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not post the announcement.'); }
    finally { setBusy(false); }
  };
  const remove = async (id: string) => {
    try { await apiDeleteAnnouncement(storeId, productId, id); setRows(r => (r ?? []).filter(a => a._id !== id)); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Could not delete it.'); }
  };

  return (
    <Card>
      <p className="m-0 flex items-center gap-1.5 text-[13.5px] font-bold text-carbon"><Megaphone size={15} className="text-brand-royal" /> Announcements</p>
      <p className="m-0 mt-0.5 text-[12.5px] text-slate">Send a short message to everyone enrolled (new worksheet, schedule change...). They see it in the course player and get a notification. Up to 3 a day.</p>
      <textarea aria-label="Announcement" rows={3} maxLength={1000} value={text} onChange={e => setText(e.target.value)} placeholder="Write your announcement"
        className="mt-3 w-full rounded-lg border border-bone px-3 py-2 text-[14px] text-carbon resize-y focus:outline-none focus:border-brand-royal" />
      <div className="mt-2 flex items-center gap-3 flex-wrap">
        <Button variant="primary" size="sm" loading={busy} disabled={text.trim().length < 5} onClick={post}>Post announcement</Button>
        <span className="text-[12px] text-slate ms-auto">{text.length}/1000</span>
      </div>
      {error && <p role="alert" className="m-0 mt-3 text-[13px] text-error">{error} <button type="button" onClick={() => { setRows(null); void load(); }} className="bg-transparent border-none p-0 cursor-pointer text-brand-royal font-semibold">Try again</button></p>}
      {rows === null && !error && <p className="m-0 mt-3 text-[13px] text-slate">Loading...</p>}
      {rows && rows.length === 0 && !error && <p className="m-0 mt-3 text-[13px] text-slate">No announcements yet.</p>}
      {rows && rows.length > 0 && (
        <ul className="list-none m-0 mt-3 p-0 flex flex-col gap-2">
          {rows.map(a => (
            <li key={a._id} className="flex items-start gap-2 rounded-lg border border-bone px-3 py-2">
              <div className="flex-1 min-w-0">
                <p className="m-0 text-[13.5px] text-carbon whitespace-pre-line break-words">{a.message}</p>
                <p className="m-0 mt-0.5 text-[12px] text-slate">{new Date(a.createdAt).toLocaleString()}{typeof a.notified === 'number' ? ` · ${a.notified} notified` : ''}</p>
              </div>
              <button type="button" aria-label="Delete announcement" onClick={() => remove(a._id)} className="p-2 bg-transparent border-none cursor-pointer text-slate hover:text-error"><Trash2 size={14} /></button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

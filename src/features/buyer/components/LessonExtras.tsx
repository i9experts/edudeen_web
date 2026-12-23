import { useCallback, useEffect, useState } from 'react';
import { Download, FileText, MessageCircleQuestion, Loader2, Megaphone, NotebookPen, Trash2 } from 'lucide-react';
import { Button } from '@/components/comman/ui';
import { useToast } from '@/contexts/ToastContext';
import { localeDate } from '@/utils/localeTime';
import {
  apiAddLessonNote, apiAskTeacher, apiGetAllCourseNotes, apiDeleteLessonNote, apiGetLearnerAnnouncements, apiGetLessonNotes, apiGetLessonQuestions,
  type CourseAnnouncement, type LessonContent, type LessonNote, type LessonQuestion,
} from '@/api/services/classroom';

const sizeLabel = (n: number | null) => (!n ? '' : n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);

/** Files the teacher attached to this lesson (worksheet, notes...). Links are short-lived and signed by the API. */
export function LessonResources({ resources }: { resources?: LessonContent['resources'] }) {
  if (!resources?.length) return null;
  return (
    <section aria-label="Downloads for this lesson" className="rounded-xl border border-bone bg-cream/50 p-4 flex flex-col gap-2">
      <h2 className="m-0 text-[14px] font-bold text-carbon">Downloads for this lesson</h2>
      <ul className="list-none m-0 p-0 flex flex-col gap-1.5">
        {resources.map((r, i) => (
          <li key={`${r.url}-${i}`}>
            <a href={r.url} target="_blank" rel="noreferrer" download={r.name}
              className="flex items-center gap-2.5 rounded-lg border border-bone bg-white px-3 py-2.5 min-h-[44px] no-underline text-carbon hover:bg-fog">
              <FileText size={16} className="text-slate shrink-0" aria-hidden />
              <span className="flex-1 min-w-0 truncate text-[13.5px]" title={r.name} translate="no">{r.name}</span>
              {sizeLabel(r.size) && <span className="text-[12px] text-slate shrink-0" translate="no">{sizeLabel(r.size)}</span>}
              <Download size={15} className="text-brand-royal shrink-0" aria-hidden />
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

const seenKey = (slug: string) => `edudeen.announcementsSeen.${slug}`;
const readSeen = (slug: string) => { try { return localStorage.getItem(seenKey(slug)) ?? ''; } catch { return ''; } };

/** Teacher announcements for this course: one collapsed card above the lesson ("New" until opened). Hidden when there are none or the call fails. */
export function CourseAnnouncementsCard({ slug }: { slug: string }) {
  const [rows, setRows] = useState<CourseAnnouncement[]>([]);
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState(() => readSeen(slug));
  useEffect(() => {
    let alive = true;
    apiGetLearnerAnnouncements(slug).then(r => { if (alive) setRows(r.data); }).catch(() => undefined);
    return () => { alive = false; };
  }, [slug]);
  if (!rows.length) return null;
  const latest = rows[0];
  const unread = !seen || new Date(latest.createdAt).getTime() > new Date(seen).getTime();
  const toggle = () => {
    setOpen(o => !o);
    if (unread) { try { localStorage.setItem(seenKey(slug), latest.createdAt); } catch { /* private mode */ } setSeen(latest.createdAt); }
  };
  return (
    <section aria-label="Announcements" className="mb-5 rounded-xl border border-brand-gold/40 bg-brand-pale-orange/40">
      <button type="button" onClick={toggle} aria-expanded={open} className="w-full flex items-center gap-2 px-4 py-3 min-h-[44px] bg-transparent border-none cursor-pointer text-start">
        <Megaphone size={16} className="text-brand-royal shrink-0" aria-hidden />
        <span className="flex-1 min-w-0 text-[13.5px] font-semibold text-carbon truncate">{open ? 'Announcements from your teacher' : latest.message}</span>
        {unread && <span className="rounded-full bg-brand-royal text-white text-[11px] font-bold px-2 py-0.5 shrink-0">New</span>}
        <span className="text-[12px] text-slate shrink-0" aria-hidden>{rows.length}</span>
      </button>
      {open && (
        <ul className="list-none m-0 px-4 pb-3 flex flex-col gap-2.5">
          {rows.map(a => (
            <li key={a._id} className="text-[13.5px] text-charcoal">
              <p className="m-0 whitespace-pre-line break-words">{a.message}</p>
              <p className="m-0 text-[12px] text-slate"><bdi>{localeDate(new Date(a.createdAt), { month: 'short', day: 'numeric', year: 'numeric' })}</bdi></p>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const mediaEl = () => document.querySelector('main video, main audio') as HTMLMediaElement | null;

/** The learner's private notes on this lesson. On video / voice lessons a note can be pinned to the current moment (tap the time to jump back). */
export function LessonNotes({ slug, lessonId, timed }: { slug: string; lessonId: string; timed: boolean }) {
  const toast = useToast();
  const [rows, setRows] = useState<LessonNote[] | null>(null);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [pin, setPin] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setError('');
    return apiGetLessonNotes(slug, lessonId).then(r => setRows(r.data)).catch(e => { setRows([]); setError(e instanceof Error ? e.message : 'Could not load your notes.'); });
  }, [slug, lessonId]);
  useEffect(() => { setRows(null); void load(); }, [load]);

  // Course-wide count so the download button knows whether there is anything to save.
  const [total, setTotal] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);
  useEffect(() => {
    let alive = true;
    setTotal(null);
    apiGetAllCourseNotes(slug).then(r => { if (alive) setTotal(r.data.notes.length); }).catch(() => { if (alive) setTotal(null); });
    return () => { alive = false; };
  }, [slug]);

  const downloadNotes = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const { data } = await apiGetAllCourseNotes(slug);
      if (!data.notes.length) { setTotal(0); toast.error('You have no notes in this course yet.'); return; }
      const lines: string[] = [`${data.courseName} - my notes`, ''];
      let last = '';
      for (const n of data.notes) {
        if (n.lessonId !== last) { if (last) lines.push(''); lines.push(`== ${n.lessonTitle} ==`); last = n.lessonId; }
        lines.push(`${n.atSeconds !== null ? `[${clock(n.atSeconds)}] ` : ''}${n.text}`);
      }
      const blob = new Blob(['\uFEFF', lines.join('\r\n'), '\r\n'], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `${data.courseSlug || slug}-notes.txt`;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not download your notes.'); }
    finally { setExporting(false); }
  };

  const add = async () => {
    if (busy || !text.trim()) return;
    const at = timed && pin ? mediaEl()?.currentTime : undefined;
    setBusy(true);
    try {
      const res = await apiAddLessonNote(slug, lessonId, text.trim(), at !== undefined && Number.isFinite(at) ? Math.round(at) : null);
      setRows(r => [...(r ?? []), res.data]);
      setTotal(t => (t ?? 0) + 1);
      setText('');
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not save your note.'); }
    finally { setBusy(false); }
  };
  const remove = async (id: string) => {
    const before = rows;
    setRows(r => (r ?? []).filter(n => n._id !== id));
    setTotal(t => (t === null ? t : Math.max(0, t - 1)));
    try { await apiDeleteLessonNote(slug, id); }
    catch (e) { setRows(before); setTotal(t => (t === null ? t : t + 1)); toast.error(e instanceof Error ? e.message : 'Could not delete the note.'); }
  };
  const jump = (s: number) => { const m = mediaEl(); if (m) { m.currentTime = s; void m.play().catch(() => undefined); } };

  return (
    <section aria-label="My notes" className="rounded-xl border border-bone p-4 flex flex-col gap-3">
      <h2 className="m-0 text-[14px] font-bold text-carbon inline-flex items-center gap-1.5"><NotebookPen size={16} aria-hidden /> My notes <span className="text-[12px] font-normal text-slate">(only you can see these)</span></h2>
      <textarea aria-label="Write a note" rows={2} maxLength={1000} value={text} onChange={e => setText(e.target.value)} placeholder="Write a note for yourself"
        className="w-full rounded-lg border border-bone px-3 py-2 text-[14px] text-carbon resize-y focus:outline-none focus:border-brand-royal" />
      <div className="flex items-center gap-3 flex-wrap">
        <Button variant="outline" size="sm" loading={busy} disabled={!text.trim()} onClick={add}>Save note</Button>
        {timed && (
          <label className="inline-flex items-center gap-1.5 text-[12.5px] text-charcoal cursor-pointer min-h-[32px]">
            <input type="checkbox" checked={pin} onChange={e => setPin(e.target.checked)} className="accent-brand-royal" /> Save at the current time
          </label>
        )}
        <button type="button" onClick={downloadNotes} disabled={exporting || total === 0}
          title={total === 0 ? 'Write a note first, then you can download all your notes.' : undefined}
          className="inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[36px] px-3 rounded-lg border border-bone bg-white text-[12.5px] font-semibold text-carbon cursor-pointer hover:bg-fog disabled:opacity-50 disabled:cursor-not-allowed">
          {exporting ? <Loader2 size={14} className="animate-spin" aria-hidden /> : <Download size={14} aria-hidden />} Download my notes
        </button>
      </div>
      {total === 0 && <p className="m-0 text-[12px] text-slate">Write a note first, then you can download all your notes.</p>}
      {rows === null && <div className="flex justify-center py-2"><Loader2 size={18} className="animate-spin text-slate" aria-label="Loading notes" /></div>}
      {error && <p role="alert" className="m-0 text-[13px] text-error">{error} <button type="button" onClick={() => { setRows(null); void load(); }} className="bg-transparent border-none p-0 cursor-pointer text-brand-royal font-semibold">Try again</button></p>}
      {rows && !error && rows.length === 0 && <p className="m-0 text-[13px] text-slate">No notes on this lesson yet.</p>}
      {rows && rows.length > 0 && (
        <ul className="list-none m-0 p-0 flex flex-col gap-2">
          {rows.map(n => (
            <li key={n._id} className="flex items-start gap-2 rounded-lg bg-cream/60 px-3 py-2">
              {n.atSeconds !== null && timed && (
                <button type="button" onClick={() => jump(n.atSeconds!)} aria-label={`Jump to ${clock(n.atSeconds)}`}
                  className="shrink-0 rounded-full border border-brand-royal text-brand-royal bg-white px-2 py-0.5 text-[12px] font-semibold tabular-nums cursor-pointer min-h-[28px]"><bdi>{clock(n.atSeconds)}</bdi></button>
              )}
              <p className="m-0 flex-1 min-w-0 text-[13.5px] text-carbon whitespace-pre-line break-words">{n.text}</p>
              <button type="button" aria-label="Delete note" onClick={() => remove(n._id)} className="p-2 -m-1 bg-transparent border-none cursor-pointer text-slate hover:text-error"><Trash2 size={14} /></button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** "Ask the teacher" under a lesson: the learner's questions plus answered ones, in the player. The teacher answers on the Questions page. */
export function LessonQuestions({ slug, lessonId }: { slug: string; lessonId: string }) {
  const toast = useToast();
  const [rows, setRows] = useState<LessonQuestion[] | null>(null);
  const [error, setError] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    setError('');
    return apiGetLessonQuestions(slug, lessonId).then(r => setRows(r.data)).catch(err => { setRows([]); setError(err instanceof Error ? err.message : 'Could not load questions.'); });
  }, [slug, lessonId]);

  useEffect(() => { setRows(null); void load(); }, [load]);

  const tooShort = text.trim().length > 0 && text.trim().length < 8;
  const submit = async () => {
    if (busy || text.trim().length < 8) return;
    setBusy(true);
    try {
      const res = await apiAskTeacher(slug, lessonId, text.trim());
      toast.success(res.message ?? 'Question sent');
      setText('');
      await load();
    } catch (err) { toast.error(err instanceof Error ? err.message : 'Could not send your question.'); }
    finally { setBusy(false); }
  };

  return (
    <section aria-label="Ask the teacher" className="rounded-xl border border-bone p-4 flex flex-col gap-3">
      <h2 className="m-0 text-[14px] font-bold text-carbon inline-flex items-center gap-1.5"><MessageCircleQuestion size={16} aria-hidden /> Ask the teacher</h2>
      <div className="flex flex-col gap-2">
        <textarea aria-label="Your question about this lesson" rows={2} maxLength={500} value={text} onChange={e => setText(e.target.value)}
          placeholder="Stuck on something in this lesson? Ask here." aria-invalid={tooShort}
          className="w-full rounded-lg border border-bone px-3 py-2 text-[14px] text-carbon resize-y focus:outline-none focus:border-brand-royal" />
        <div className="flex items-center gap-3 flex-wrap">
          <Button variant="primary" size="sm" loading={busy} disabled={text.trim().length < 8} onClick={submit}>Send question</Button>
          {tooShort && <span role="alert" className="text-[12.5px] text-error">Write your question in a sentence or two.</span>}
          <span className="text-[12px] text-slate ms-auto" aria-hidden>{text.length}/500</span>
        </div>
      </div>
      {rows === null && <div className="flex justify-center py-3"><Loader2 size={18} className="animate-spin text-slate" aria-label="Loading questions" /></div>}
      {error && (
        <p role="alert" className="m-0 text-[13px] text-error">{error} <button type="button" onClick={() => { setRows(null); void load(); }} className="bg-transparent border-none p-0 cursor-pointer text-brand-royal font-semibold">Try again</button></p>
      )}
      {rows && !error && rows.length === 0 && <p className="m-0 text-[13px] text-slate">No questions about this lesson yet.</p>}
      {rows && rows.length > 0 && (
        <ul className="list-none m-0 p-0 flex flex-col gap-3">
          {rows.map(q => (
            <li key={q._id} className="flex flex-col gap-1.5 text-[13.5px]">
              <p className="m-0 text-carbon">{q.isMine ? <span className="font-semibold">You</span> : <span className="font-semibold" translate="no">{q.askerName}</span>}: {q.question}</p>
              {q.answer
                ? <p className="m-0 ms-3 ps-3 border-s-2 border-brand-royal text-charcoal whitespace-pre-line"><span className="font-semibold text-brand-royal">Teacher</span>: {q.answer}{q.answeredAt && <span className="text-slate text-[12px]"> · <bdi>{localeDate(new Date(q.answeredAt))}</bdi></span>}</p>
                : <p className="m-0 ms-3 text-[12.5px] text-slate">Waiting for the teacher's answer</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

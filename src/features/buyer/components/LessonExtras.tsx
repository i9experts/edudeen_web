import { useCallback, useEffect, useState } from 'react';
import { Download, FileText, MessageCircleQuestion, Loader2 } from 'lucide-react';
import { Button } from '@/components/comman/ui';
import { useToast } from '@/contexts/ToastContext';
import { localeDate } from '@/utils/localeTime';
import { apiAskTeacher, apiGetLessonQuestions, type LessonContent, type LessonQuestion } from '@/api/services/classroom';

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

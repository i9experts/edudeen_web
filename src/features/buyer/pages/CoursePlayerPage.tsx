import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { lessonLengthLabel } from '@/utils/lessonLength';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Circle, Video, Headphones, FileText, AlignLeft, ListChecks, Award, ChevronLeft, ChevronRight, Loader2, Menu, X, IdCard } from 'lucide-react';
import { clsx } from 'clsx';
import { titleCaseName } from '@/utils/formatName';
import { Button, ProgressBar } from '@/components/comman/ui';
import { EdudeenLogo } from '@/components/comman/ui/EdudeenLogo';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useToast } from '@/contexts/ToastContext';
import { LessonVideo } from '@/features/buyer/components/LessonVideo';
import { LessonAudio } from '@/features/buyer/components/LessonAudio';
import { LessonSubtitles } from '@/features/buyer/components/LessonSubtitles';
import { CourseAnnouncementsCard, LessonResources, LessonQuestions, LessonNotes } from '@/features/buyer/components/LessonExtras';
import { CertificateDetailsModal } from '@/features/buyer/components/CertificateDetailsModal';
import { useGetProfile } from '@/hooks/auth/useGetProfile';
import {
  apiGetLearnView, apiGetLesson, apiCompleteLesson, apiReportPlayed, apiSubmitQuiz,
  type LearnView, type CertificateDetails, type LessonContent, type LessonType, type QuizResult,
} from '@/api/services/classroom';

const ICON: Record<LessonType, typeof Video> = { video: Video, audio: Headphones, pdf: FileText, text: AlignLeft, quiz: ListChecks };

function Quiz({ lesson, onResult }: { lesson: LessonContent; onResult: (r: QuizResult) => void }) {
  const [answers, setAnswers] = useState<number[]>([]);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [busy, setBusy] = useState(false);
  const { slug = '' } = useParams();
  const toast = useToast();
  const qs = lesson.quiz?.questions ?? [];

  const submit = async () => {
    setBusy(true);
    try {
      const res = await apiSubmitQuiz(slug, lesson._id, answers);
      setResult(res.data);
      onResult(res.data);
    } catch (err) { toast.error(err instanceof Error ? err.message : 'Could not submit.'); }
    finally { setBusy(false); }
  };

  return (
    <div className="flex flex-col gap-4">
      <p className="text-[13px] text-slate m-0">Pass mark: {lesson.quiz?.passPercent}%</p>
      {qs.map((q, i) => (
        <fieldset key={i} className="border border-bone rounded-xl p-4 m-0">
          <legend className="text-[14px] font-semibold text-carbon px-1">{i + 1}. {q.question}</legend>
          <div className="flex flex-col gap-2 mt-1">
            {q.options.map((o, k) => {
              const chosen = answers[i] === k;
              const right = result && result.answers[i] === k;
              const wrong = result && chosen && result.answers[i] !== k;
              return (
                <label key={k} className={clsx('flex items-center gap-2 rounded-lg border px-3 py-2 text-[13.5px] cursor-pointer',
                  right ? 'border-success bg-green-50' : wrong ? 'border-error bg-red-50' : chosen ? 'border-brand-royal bg-brand-pale-orange/40' : 'border-bone bg-white')}>
                  <input type="radio" name={`q${i}`} checked={chosen} disabled={!!result?.passed} onChange={() => { setResult(null); setAnswers(a => { const n = [...a]; n[i] = k; return n; }); }} className="accent-brand-royal" />
                  {o}
                </label>
              );
            })}
          </div>
        </fieldset>
      ))}
      {result && (
        <p role="status" className={clsx('text-[14px] font-semibold m-0', result.passed ? 'text-success' : 'text-error')}>
          {result.correct}/{result.total} correct ({result.percent}%) — {result.passed ? 'passed!' : `you need ${result.passPercent}%. Change your answers and try again.`}
        </p>
      )}
      {!result?.passed && (
        <Button variant="primary" size="md" loading={busy} disabled={answers.filter(a => a !== undefined).length < qs.length} onClick={submit} className="self-start">Submit answers</Button>
      )}
    </div>
  );
}

/** `/course/:slug` — the learner's course player: outline, lesson viewer, progress and certificate. */
export function CoursePlayerPage() {
  const { slug = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const toast = useToast();
  const [view, setView] = useState<LearnView | null>(null);
  const [error, setError] = useState('');
  const [lesson, setLesson] = useState<LessonContent | null>(null);
  const [marking, setMarking] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const asked = useRef(false);
  const { profile } = useGetProfile();
  usePageTitle(view?.product.name ?? 'Course');

  useEffect(() => {
    apiGetLearnView(slug).then(res => setView(res.data)).catch(err => setError(err instanceof Error ? err.message : 'Could not open this course.'));
  }, [slug]);

  // Starting a course with a certificate: ask what to print on it (once per visit; a banner + button remain if they skip).
  const needsDetails = !!view && !!view.certificateEnabled && !!view.certificateDetailsRequired && !view.certificateDetails && !view.progress.certificateCode;
  useEffect(() => {
    if (needsDetails && !asked.current) { asked.current = true; setDetailsOpen(true); }
  }, [needsDetails]);

  const flat = useMemo(() => (view?.sections ?? []).flatMap(s => s.lessons), [view]);
  const done = new Set(view?.progress.completedLessonIds ?? []);
  const currentId = params.get('lesson') ?? view?.progress.lastLessonId ?? flat.find(l => !done.has(l._id))?._id ?? flat[0]?._id ?? null;
  const idx = flat.findIndex(l => l._id === currentId);

  // A video lesson must be watched to the end (not skipped) before the learner can move on.
  const [watchedId, setWatchedId] = useState<string | null>(null);
  const open = useCallback((id: string) => { setParams({ lesson: id }, { replace: false }); setMenuOpen(false); }, [setParams]);

  useEffect(() => {
    if (!currentId || !view) return;
    let alive = true;
    apiGetLesson(slug, currentId)
      .then(res => { if (alive) setLesson(res.data); })
      .catch(err => toast.error(err instanceof Error ? err.message : 'Could not load the lesson.'));
    return () => { alive = false; };
  }, [slug, currentId, view?.product._id]); // eslint-disable-line react-hooks/exhaustive-deps

  const applyProgress = (p: { completedLessonIds: string[]; completedAt: string | null; certificateCode: string | null; certificateDetailsRequired?: boolean } | null) => {
    if (!p) return;
    const { certificateDetailsRequired, ...progress } = p;
    setView(v => v ? { ...v, ...(certificateDetailsRequired !== undefined ? { certificateDetailsRequired } : {}), progress: { ...v.progress, ...progress } } : v);
    if (p.completedAt && !view?.progress.completedAt) {
      if (p.certificateCode) toast.success('Course complete — your certificate is ready!');
      else if (view?.certificateEnabled && (certificateDetailsRequired || !view.certificateDetails)) { toast.success('Course complete! Add your details to get your certificate.'); setDetailsOpen(true); }
      else toast.success('Course complete!');
    }
  };

  // Audio/video: report really-played seconds; the server decides when >= 90% is reached. Done lessons are not tracked.
  const reportPlayed = (!lesson || done.has(lesson._id)) ? undefined
    : (seconds: number, durationSeconds: number | null) => apiReportPlayed(slug, lesson._id, seconds, durationSeconds).then(r => r.data.enough);

  const markDone = async () => {
    if (!lesson) return;
    setMarking(true);
    try {
      const res = await apiCompleteLesson(slug, lesson._id);
      applyProgress(res.data);
      if (idx >= 0 && idx < flat.length - 1) open(flat[idx + 1]._id);
    } catch (err) { toast.error(err instanceof Error ? err.message : 'Could not save progress.'); }
    finally { setMarking(false); }
  };

  const onDetailsSaved = (d: CertificateDetails) => {
    setDetailsOpen(false);
    setView(v => v ? { ...v, certificateDetails: d, certificateDetailsRequired: false } : v);
    toast.success('Certificate details saved');
    // The certificate is issued once details exist and the course is finished: re-read to pick up its code.
    if (view?.progress.completedAt) apiGetLearnView(slug).then(res => setView(res.data)).catch(() => undefined);
  };

  if (error) {
    return (
      <div className="min-h-screen flex flex-col items-center justify-center gap-3 p-6 text-center bg-cream">
        <p className="text-[15px] text-carbon font-semibold">{/ended/i.test(error) ? 'Your access to this course has ended. Message the seller to ask for access again.' : error}</p>
        <div className="flex gap-2 flex-wrap justify-center">
          <Button variant="primary" size="md" to={`/product/${slug}`}>Go to the course page</Button>
          <Button variant="outline" size="md" to="/account/downloads">My Library</Button>
        </div>
      </div>
    );
  }
  if (!view) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="animate-spin text-slate" /></div>;

  const pct = flat.length ? Math.round((done.size / flat.length) * 100) : 0;
  const isDone = lesson ? done.has(lesson._id) : false;
  // The shown lesson lags the URL until the new one arrives.
  const loadingLesson = !lesson || lesson._id !== currentId;
  // A video or voice lesson must be watched / heard to the end before it can be completed.
  const hasVideo = !!lesson && (lesson.type === 'video' || lesson.type === 'audio') && !!(lesson.file || lesson.videoUrl);
  const mustWatch = hasVideo && !isDone && watchedId !== lesson?._id;
  const goTo = (id: string) => {
    const target = flat.findIndex(l => l._id === id);
    if (mustWatch && target > idx) { toast.error(lesson?.type === 'audio' ? 'Finish listening to this recording to continue.' : 'Finish watching this video to continue.'); return; }
    open(id);
  };

  const outline = (
    <nav aria-label="Course content" className="flex flex-col gap-4">
      {view.sections.map((s, si) => (
        <div key={s._id}>
          <p className="text-[12px] font-bold uppercase tracking-[0.08em] text-slate mb-1.5">Section {si + 1} · {s.title}</p>
          <ul className="list-none p-0 m-0 flex flex-col gap-0.5">
            {s.lessons.map(l => {
              const Icon = ICON[l.type];
              const active = l._id === currentId;
              return (
                <li key={l._id}>
                  <button type="button" onClick={() => goTo(l._id)} aria-current={active ? 'true' : undefined}
                    className={clsx('w-full flex items-center gap-2 rounded-lg px-2 py-2 text-start text-[13px] border-none cursor-pointer', active ? 'bg-brand-pale-orange text-carbon font-semibold' : 'bg-transparent text-charcoal hover:bg-fog')}>
                    {done.has(l._id) ? <CheckCircle2 size={15} className="text-success shrink-0" /> : <Circle size={15} className="text-bone shrink-0" />}
                    <Icon size={13} className="text-slate shrink-0" />
                    <span className="flex-1 min-w-0 truncate">{l.title}</span>
                    {l.durationMinutes ? <span className="text-[12px] text-slate">{lessonLengthLabel(l.durationMinutes)}</span> : null}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen bg-white flex flex-col">
      <header className="sticky top-0 z-30 bg-carbon text-white px-4 md:px-6 h-[56px] flex items-center gap-3">
        <Link to="/account/downloads" className="shrink-0 inline-flex items-center gap-0.5 text-[13px] font-semibold text-white no-underline" aria-label="My Library">
          <ChevronLeft size={18} className="rtl:rotate-180" /><span className="hidden sm:inline">My Library</span>
        </Link>
        <Link to="/" className="shrink-0" aria-label="Edudeen home"><EdudeenLogo size={26} variant="light" /></Link>
        <span className="hidden sm:block w-px h-5 bg-white/20" />
        <Link to={`/product/${view.product.slug}`} className="text-[13.5px] font-semibold text-white no-underline truncate">{view.product.name}</Link>
        <div className="ms-auto flex items-center gap-3">
          <div className="hidden md:flex items-center gap-2 w-[200px]"><ProgressBar value={pct} className="flex-1" /><span className="text-[12px] tabular-nums">{pct}%</span></div>
          {view.certificateEnabled && !view.progress.certificateCode && (
            <button type="button" onClick={() => setDetailsOpen(true)} className="hidden sm:inline-flex items-center gap-1 rounded-lg bg-white/10 text-white px-3 py-1.5 text-[12.5px] font-semibold border-none cursor-pointer"><IdCard size={14} /> Certificate details</button>
          )}
          {view.progress.certificateCode && (
            <Link to={`/certificates/${view.progress.certificateCode}`} className="inline-flex items-center gap-1 rounded-lg bg-brand-gold text-carbon px-3 py-1.5 text-[12.5px] font-bold no-underline"><Award size={14} /> Certificate</Link>
          )}
          <button type="button" className="lg:hidden bg-transparent border-none text-white cursor-pointer p-1" aria-label={menuOpen ? 'Close lessons' : 'Show lessons'} onClick={() => setMenuOpen(o => !o)}>{menuOpen ? <X size={20} /> : <Menu size={20} />}</button>
        </div>
      </header>

      <div className="flex-1 grid grid-cols-1 lg:grid-cols-[1fr_340px]">
        <main className="min-w-0 px-4 md:px-8 py-6 max-w-[960px] w-full mx-auto">
          <CourseAnnouncementsCard slug={slug} />
          {needsDetails && !detailsOpen && (
            <div role="status" className="mb-5 rounded-xl bg-brand-pale-orange/50 border border-brand-gold/40 px-4 py-3 flex items-center gap-3 flex-wrap">
              <Award size={18} className="text-brand-royal shrink-0" />
              <p className="m-0 text-[13px] text-carbon flex-1 min-w-[200px]">Add the name to print on your certificate before you finish the course.</p>
              <button type="button" onClick={() => setDetailsOpen(true)} className="text-[13px] font-semibold text-brand-royal bg-transparent border-none cursor-pointer p-0">Add details</button>
            </div>
          )}
          {view.progress.completedAt && (
            <div className="mb-5 rounded-xl bg-green-50 border border-success/30 px-4 py-3 flex items-center gap-3 flex-wrap">
              <Award size={20} className="text-success" />
              <p className="m-0 text-[13.5px] text-carbon flex-1">You've finished this course{view.progress.certificateCode ? ' — well done!' : '.'}</p>
              {view.progress.certificateCode && <Link to={`/certificates/${view.progress.certificateCode}`} className="text-[13px] font-semibold text-success">View certificate</Link>}
            </div>
          )}
          {loadingLesson || !lesson ? (
            <div className="flex justify-center py-20"><Loader2 className="animate-spin text-slate" /></div>
          ) : (
            <article className="flex flex-col gap-4">
              <h1 className="text-[22px] md:text-[26px] font-bold text-carbon m-0">{lesson.title}</h1>
              {lesson.type === 'video' && (lesson.file || lesson.videoUrl) && (
                <LessonVideo key={lesson._id} file={lesson.file} videoUrl={lesson.videoUrl} title={lesson.title} subtitles={lesson.subtitles}
                  guard lockSeek={!isDone} onFinished={() => setWatchedId(lesson._id)} onPlayed={reportPlayed} />
              )}
              {lesson.type === 'video' && !lesson.file && !lesson.videoUrl && (
                <p className="text-[13px] text-slate m-0">The video for this lesson is not available yet.</p>
              )}
              {lesson.type === 'video' && !!lesson.subtitles?.length && (lesson.file || lesson.videoUrl) && (
                <LessonSubtitles key={`sub-${lesson._id}`} subtitles={lesson.subtitles} />
              )}
              {lesson.type === 'audio' && lesson.file && (
                <LessonAudio key={lesson._id} file={lesson.file} title={lesson.title} subtitles={lesson.subtitles}
                  lockSeek={!isDone} onFinished={() => setWatchedId(lesson._id)} onPlayed={reportPlayed} />
              )}
              {lesson.type === 'audio' && !lesson.file && (
                <p className="text-[13px] text-slate m-0">The voice recording for this lesson is not available yet.</p>
              )}
              {lesson.type === 'pdf' && lesson.file && (
                <div className="flex flex-col gap-2">
                  <iframe key={lesson._id} src={lesson.file.url} title={lesson.title} className="w-full h-[70dvh] rounded-xl border border-bone" />
                  <a href={lesson.file.url} target="_blank" rel="noreferrer" className="text-[12.5px] text-brand-orange self-start">Open the PDF in a new tab</a>
                </div>
              )}
              {lesson.type === 'quiz' ? (
                <Quiz key={lesson._id} lesson={lesson} onResult={r => applyProgress(r.progress)} />
              ) : lesson.text ? (
                <div className="text-[15px] leading-[1.75] text-charcoal whitespace-pre-line">{lesson.text}</div>
              ) : null}

              <LessonResources resources={lesson.resources} />
              <LessonNotes key={`n-${lesson._id}`} slug={slug} lessonId={lesson._id} timed={(lesson.type === 'video' && !!lesson.file) || (lesson.type === 'audio' && !!lesson.file)} />
              {!view.isTeacher && <LessonQuestions key={lesson._id} slug={slug} lessonId={lesson._id} />}

              <div className="flex items-center gap-2 flex-wrap border-t border-bone pt-4 mt-2">
                <Button variant="ghost" size="sm" disabled={idx <= 0} onClick={() => idx > 0 && open(flat[idx - 1]._id)}><ChevronLeft size={14} /> Previous</Button>
                {lesson.type !== 'quiz' && (
                  isDone
                    ? <span className="inline-flex items-center gap-1 text-[13px] text-success font-semibold"><CheckCircle2 size={15} /> Completed</span>
                    : <Button variant="primary" size="sm" loading={marking} disabled={mustWatch} onClick={markDone}>Mark complete{idx < flat.length - 1 ? ' & next' : ''}</Button>
                )}
                {mustWatch && <span role="status" className="text-[12.5px] text-slate">{lesson?.type === 'audio' ? 'Listen to the full recording to unlock the next lesson.' : 'Watch the full video to unlock the next lesson.'}</span>}
                <Button variant="ghost" size="sm" className="ms-auto" disabled={mustWatch || idx < 0 || idx >= flat.length - 1} onClick={() => open(flat[idx + 1]._id)}>Next <ChevronRight size={14} /></Button>
              </div>
            </article>
          )}
        </main>
        <aside className={clsx('border-s border-bone bg-cream/40 px-4 py-5 lg:block lg:sticky lg:top-[56px] lg:h-[calc(100vh-56px)] lg:overflow-y-auto', menuOpen ? 'block fixed inset-x-0 top-[56px] bottom-0 z-20 overflow-y-auto bg-white' : 'hidden')}>
          <div className="md:hidden flex items-center gap-2 mb-4"><ProgressBar value={pct} className="flex-1" /><span className="text-[12px] tabular-nums">{pct}%</span></div>
          <p className="text-[12.5px] text-slate mb-3">{done.size} of {flat.length} lessons done{view.product.storeName ? ` · by ${view.product.storeName}` : ''}</p>
          {outline}
        </aside>
      </div>
      {detailsOpen && view.certificateEnabled && !view.progress.certificateCode && (
        <CertificateDetailsModal idOrSlug={slug} initial={view.certificateDetails} defaultName={titleCaseName(profile?.name)} onClose={() => setDetailsOpen(false)} onSaved={onDetailsSaved} />
      )}
    </div>
  );
}
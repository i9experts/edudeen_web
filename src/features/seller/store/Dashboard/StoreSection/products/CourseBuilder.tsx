import { useEffect, useRef, useState } from 'react';
import { minutesFromSeconds } from '@/utils/lessonLength';
import { Plus, Trash2, ChevronUp, ChevronDown, Video, Mic, Scissors, Loader2, Award, Users, FileText } from 'lucide-react';
import { isAllowedExternalVideo } from '@/utils/externalVideo';
import { clsx } from 'clsx';
import { useStoreWorkspace } from '@/components/layouts/StoreLayout';
import { Button, Card, Input, Textarea, Toggle, FileUpload, type PrivateUploadData } from '@/components/comman/ui';
import { useToast } from '@/contexts/ToastContext';
import { CourseAnnouncements } from './CourseAnnouncements';
import { CertificateDesigner, EMPTY_DESIGN, designFromConfig, configFromDesign, type CertDesign } from './CertificateDesigner';
import { LessonSubtitlesEditor } from './LessonSubtitlesEditor';
import { VoiceRecorder } from './VoiceRecorder';
import { VoiceEditor } from './VoiceEditor';
import { normalizeSubtitle, parseCues, vttFromCues } from '@/utils/subtitles';
import {
  apiGetCourseBuilder, apiGetLessonVoice, apiSaveCourse,
  type CourseBuilderData, type CourseLessonInput, type CourseSectionInput, type LessonType,
} from '@/api/services/classroom';

// New lessons start as video; its source switcher also offers Voice (which makes the lesson type `audio`).
// PDF / text / quiz lessons that already exist keep working (their editor still renders).
const TYPES: { value: LessonType; label: string; Icon: typeof Video }[] = [
  { value: 'video', label: 'Lesson (video or voice)', Icon: Video },
];

const newLesson = (type: LessonType = 'video'): CourseLessonInput => ({
  title: '', type, file: null, videoUrl: null, subtitles: [], resources: [], text: '', durationMinutes: null, isPreview: false,
  quiz: type === 'quiz' ? { passPercent: 60, questions: [{ question: '', options: ['', ''], answerIndex: 0 }] } : null,
});

function move<T>(list: T[], i: number, d: -1 | 1) {
  const j = i + d;
  if (j < 0 || j >= list.length) return list;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  return next;
}

const toUpload = (f: CourseLessonInput['file']): PrivateUploadData | null =>
  f ? { publicId: f.url, fileName: f.name, fileSize: f.size ?? 0, mimeType: f.mimeType ?? '', resourceType: 'raw' } : null;

/** Reads a chosen video's or voice recording's real length from its metadata (minutes with 2 decimals, so 29 seconds = 0.48). 0 when it cannot be read. */
function readVideoMinutes(file: File): Promise<number> {
  return new Promise(resolve => {
    const url = URL.createObjectURL(file);
    const v = document.createElement(file.type.startsWith('audio/') || /\.(mp3|m4a|wav|ogg)$/i.test(file.name) ? 'audio' : 'video');
    const done = (m: number) => { URL.revokeObjectURL(url); v.removeAttribute('src'); resolve(m); };
    v.preload = 'metadata';
    v.onloadedmetadata = () => done(Number.isFinite(v.duration) && v.duration > 0 ? minutesFromSeconds(v.duration) : 0);
    v.onerror = () => done(0);
    v.src = url;
  });
}

const AUDIO_ACCEPT = 'audio/mpeg,audio/mp4,audio/x-m4a,audio/wav,audio/x-wav,audio/ogg,.mp3,.m4a,.wav,.ogg';

/**
 * Lesson source, three ways: upload an MP4, paste a YouTube / Vimeo link, or a voice lesson (record in the
 * browser, or upload an MP3 / M4A / WAV / OGG). Picking Voice makes the lesson type `audio`; the other two are `video`.
 */
function VideoSource({ lesson, onChange, loadVoice }: { lesson: CourseLessonInput; onChange: (l: CourseLessonInput) => void; loadVoice: () => Promise<ArrayBuffer> }) {
  const pickedMinutes = useRef(0);
  const [editingVoice, setEditingVoice] = useState(false);
  const [mode, setMode] = useState<'upload' | 'link' | 'voice'>(lesson.type === 'audio' ? 'voice' : lesson.videoUrl ? 'link' : 'upload');
  const [voiceHow, setVoiceHow] = useState<'record' | 'upload'>('record');
  const url = lesson.videoUrl ?? '';
  const bad = mode === 'link' && url.trim() !== '' && !isAllowedExternalVideo(url);
  const pick = (m: 'upload' | 'link' | 'voice') => {
    if (m === mode) return;
    setMode(m);
    // A video file and a voice file are different things, so switching between them never keeps the old file.
    if (m === 'voice') onChange({ ...lesson, type: 'audio', file: null, videoUrl: null });
    else if (m === 'link') onChange({ ...lesson, type: 'video', file: null });
    else onChange({ ...lesson, type: 'video', videoUrl: null, file: lesson.type === 'audio' ? null : lesson.file });
  };
  const pickedUrl = useRef<string | null>(null);
  const fileOf = (d: PrivateUploadData | null, playUrl?: string | null): CourseLessonInput['file'] =>
    (d ? { url: d.publicId, name: d.fileName, size: d.fileSize, mimeType: d.mimeType, ...(playUrl ? { playUrl } : {}) } : null);
  return (
    <div className="flex flex-col gap-2">
      <div role="radiogroup" aria-label="Lesson source" className="inline-flex flex-wrap rounded-lg border border-bone overflow-hidden self-start">
        {([['upload', 'Upload MP4'], ['link', 'Paste YouTube / Vimeo link'], ['voice', 'Voice (record / upload)']] as const).map(([m, label]) => (
          <button key={m} type="button" role="radio" aria-checked={mode === m} onClick={() => pick(m)}
            className={clsx('px-3 py-1.5 text-[12.5px] border-none cursor-pointer inline-flex items-center gap-1.5', mode === m ? 'bg-carbon text-white' : 'bg-white text-graphite hover:bg-cream')}>
            {m === 'voice' && <Mic size={13} aria-hidden />}{label}
          </button>
        ))}
      </div>
      {mode === 'voice' ? (
        lesson.file ? (
          <div className="flex flex-col gap-2">
            <FileUpload value={toUpload(lesson.file)} onChange={d => onChange({ ...lesson, file: fileOf(d) })} />
            <Button variant="outline" size="sm" className="self-start" onClick={() => setEditingVoice(true)}><Scissors size={13} /> Edit voice — cut parts or add more voice</Button>
            {editingVoice && (
              <VoiceEditor
                loadOriginal={loadVoice}
                onClose={() => setEditingVoice(false)}
                onApplied={r => {
                  // Subtitles that were timed to the old voice follow the cuts; plain-text ones are untouched.
                  const subtitles = (lesson.subtitles ?? []).flatMap(s => {
                    const cues = parseCues(s.content);
                    if (!cues.length) return [s];
                    const content = vttFromCues(r.mapCues(cues));
                    return content ? [{ ...s, kind: 'timed' as const, content }] : [];
                  });
                  onChange({ ...lesson, type: 'audio', videoUrl: null, file: fileOf(r.file, r.localUrl), durationMinutes: r.minutes, subtitles });
                  setEditingVoice(false);
                }}
              />
            )}
          </div>
        ) : (
          <div className="flex flex-col gap-2">
            <div role="radiogroup" aria-label="Voice source" className="inline-flex rounded-lg border border-bone overflow-hidden self-start">
              {([['record', 'Record now'], ['upload', 'Upload a file']] as const).map(([h, label]) => (
                <button key={h} type="button" role="radio" aria-checked={voiceHow === h} onClick={() => setVoiceHow(h)}
                  className={clsx('px-3 py-1 text-[12px] border-none cursor-pointer', voiceHow === h ? 'bg-brand-pale-orange text-carbon font-semibold' : 'bg-white text-graphite hover:bg-cream')}>{label}</button>
              ))}
            </div>
            {voiceHow === 'record' ? (
              <VoiceRecorder onUseUpload={() => setVoiceHow('upload')} onSaved={(d, minutes, localUrl) => onChange({ ...lesson, type: 'audio', videoUrl: null, file: fileOf(d, localUrl), durationMinutes: minutes })} />
            ) : (
              <FileUpload
                value={null} accept={AUDIO_ACCEPT} label="Upload the voice recording (MP3, M4A, WAV or OGG)"
                onFilePicked={f => { pickedUrl.current = URL.createObjectURL(f); readVideoMinutes(f).then(m => { pickedMinutes.current = m; }); }}
                onChange={d => onChange({ ...lesson, type: 'audio', videoUrl: null, file: fileOf(d, pickedUrl.current), ...(d && pickedMinutes.current ? { durationMinutes: pickedMinutes.current } : {}) })}
              />
            )}
          </div>
        )
      ) : mode === 'upload' ? (
        <FileUpload
          value={toUpload(lesson.file)} accept="video/mp4,video/*" label="Upload the video (MP4)"
          onFilePicked={f => readVideoMinutes(f).then(m => { pickedMinutes.current = m; })}
          onChange={d => onChange({
            ...lesson, videoUrl: null,
            file: d ? { url: d.publicId, name: d.fileName, size: d.fileSize, mimeType: d.mimeType } : null,
            // The real length from the video file itself (the seller can still edit the minutes).
            ...(d && pickedMinutes.current ? { durationMinutes: pickedMinutes.current } : {}),
          })}
        />
      ) : (
        <>
          <Input
            label="Video link" type="url" value={url} maxLength={300} placeholder="https://www.youtube.com/watch?v=…  or  https://vimeo.com/…"
            error={bad ? 'Use a https:// YouTube or Vimeo link (unlisted links work too).' : undefined}
            onChange={e => onChange({ ...lesson, file: null, videoUrl: e.target.value })}
          />
          <p className="text-[12px] text-slate m-0">Anyone with the link can still watch on YouTube/Vimeo, so use an unlisted video and Edudeen only shows it to enrolled students.</p>
        </>
      )}
    </div>
  );
}

function QuizEditor({ quiz, onChange }: { quiz: NonNullable<CourseLessonInput['quiz']>; onChange: (q: NonNullable<CourseLessonInput['quiz']>) => void }) {
  const setQ = (i: number, patch: Partial<(typeof quiz.questions)[number]>) =>
    onChange({ ...quiz, questions: quiz.questions.map((q, k) => k === i ? { ...q, ...patch } : q) });
  return (
    <div className="flex flex-col gap-3">
      <div className="w-[160px]"><Input label="Pass mark (%)" type="number" min={0} max={100} value={String(quiz.passPercent)} onChange={e => onChange({ ...quiz, passPercent: Number(e.target.value) || 0 })} /></div>
      {quiz.questions.map((q, i) => (
        <fieldset key={i} className="border border-bone rounded-lg p-3 flex flex-col gap-2">
          <legend className="text-[12px] font-semibold text-slate px-1">Question {i + 1}</legend>
          <Input aria-label={`Question ${i + 1}`} value={q.question} maxLength={500} onChange={e => setQ(i, { question: e.target.value })} placeholder="Type the question" />
          {q.options.map((o, k) => (
            <div key={k} className="flex items-center gap-2">
              <input type="radio" name={`ans-${i}-${quiz.questions.length}`} checked={q.answerIndex === k} onChange={() => setQ(i, { answerIndex: k })} aria-label={`Option ${k + 1} is correct`} className="accent-brand-orange" />
              <Input aria-label={`Option ${k + 1}`} value={o} maxLength={200} onChange={e => setQ(i, { options: q.options.map((x, m) => m === k ? e.target.value : x) })} placeholder={`Option ${k + 1}`} />
              {q.options.length > 2 && (
                <button type="button" aria-label="Remove option" onClick={() => setQ(i, { options: q.options.filter((_, m) => m !== k), answerIndex: q.answerIndex >= k && q.answerIndex > 0 ? q.answerIndex - 1 : q.answerIndex })} className="bg-transparent border-none cursor-pointer text-slate hover:text-error p-1"><Trash2 size={13} /></button>
              )}
            </div>
          ))}
          <div className="flex gap-3">
            {q.options.length < 6 && <button type="button" onClick={() => setQ(i, { options: [...q.options, ''] })} className="bg-transparent border-none p-0 text-[12px] font-semibold text-brand-orange cursor-pointer">+ Option</button>}
            {quiz.questions.length > 1 && <button type="button" onClick={() => onChange({ ...quiz, questions: quiz.questions.filter((_, k) => k !== i) })} className="bg-transparent border-none p-0 text-[12px] text-slate hover:text-error cursor-pointer ml-auto">Remove question</button>}
          </div>
        </fieldset>
      ))}
      {quiz.questions.length < 30 && (
        <Button variant="outline" size="sm" onClick={() => onChange({ ...quiz, questions: [...quiz.questions, { question: '', options: ['', ''], answerIndex: 0 }] })}><Plus size={13} /> Add question</Button>
      )}
      <p className="text-[12px] text-slate m-0">Select the radio button next to the correct answer.</p>
    </div>
  );
}

/** What stops a lesson from being saved (mirrors the API's cleanCourseInput), or null when it is complete. */
function lessonProblem(l: CourseLessonInput): string | null {
  if (!l.title.trim()) return 'needs a title';
  if (l.type === 'video') {
    if (l.videoUrl?.trim()) return isAllowedExternalVideo(l.videoUrl) ? null : 'has an invalid video link (use https YouTube or Vimeo)';
    if (!l.file) return 'needs a video (upload an MP4 or paste a YouTube/Vimeo link)';
  }
  if (l.type === 'audio' && !l.file) return 'needs a voice recording (record or upload one)';
  if (l.type === 'pdf' && !l.file) return 'needs a PDF';
  if (l.type === 'text' && !l.text.trim()) return 'needs its lesson text';
  if (l.type === 'quiz') {
    const qs = l.quiz?.questions ?? [];
    if (!qs.length) return 'needs at least one question';
    for (let i = 0; i < qs.length; i++) {
      if (!qs[i].question.trim()) return `has an empty question ${i + 1}`;
      if (qs[i].options.filter(o => o.trim()).length < 2) return `needs at least 2 options in question ${i + 1}`;
      if (!qs[i].options[qs[i].answerIndex]?.trim()) return `needs a correct answer marked in question ${i + 1}`;
    }
  }
  return null;
}

interface BuilderIssue { message: string; /** element id to scroll to */ target?: string; /** does not stop a save, only publishing */ publishOnly?: boolean }

function LessonEditor({ id, lesson, index, count, onChange, onMove, onRemove, loadVoice }: {
  id: string; lesson: CourseLessonInput; index: number; count: number;
  onChange: (l: CourseLessonInput) => void; onMove: (d: -1 | 1) => void; onRemove: () => void;
  /** Bytes of this lesson's voice, for the voice editor. */
  loadVoice: (l: CourseLessonInput) => Promise<ArrayBuffer>;
}) {
  const set = <K extends keyof CourseLessonInput>(k: K, v: CourseLessonInput[K]) => onChange({ ...lesson, [k]: v });
  return (
    <div id={id} className="rounded-xl border border-bone bg-white p-3 md:p-4 flex flex-col gap-3 scroll-mt-[160px]">
      <div className="flex items-center gap-2 flex-wrap">
        <span className="text-[12px] font-bold text-slate w-6">{index + 1}.</span>
        <div className="flex-1 min-w-[180px]"><Input aria-label="Lesson title" value={lesson.title} maxLength={150} onChange={e => set('title', e.target.value)} placeholder="Lesson title" /></div>
        {lesson.type !== 'video' && <span className="rounded-md border border-bone bg-fog px-2 py-1.5 text-[12px] text-slate capitalize">{lesson.type === 'audio' ? 'Voice' : lesson.type}</span>}
        <div className="flex">
          <button type="button" aria-label="Move lesson up" disabled={index === 0} onClick={() => onMove(-1)} className="p-1 bg-transparent border-none cursor-pointer text-slate disabled:opacity-30"><ChevronUp size={15} /></button>
          <button type="button" aria-label="Move lesson down" disabled={index === count - 1} onClick={() => onMove(1)} className="p-1 bg-transparent border-none cursor-pointer text-slate disabled:opacity-30"><ChevronDown size={15} /></button>
          <button type="button" aria-label="Delete lesson" onClick={onRemove} className="p-1 bg-transparent border-none cursor-pointer text-slate hover:text-error"><Trash2 size={14} /></button>
        </div>
      </div>

      {(lesson.type === 'video' || lesson.type === 'audio') && (
        <VideoSource lesson={lesson} onChange={onChange} loadVoice={() => loadVoice(lesson)} />
      )}
      {(lesson.type === 'video' || lesson.type === 'audio') && (
        <LessonSubtitlesEditor subtitles={lesson.subtitles ?? []} onChange={s => set('subtitles', s)} external={lesson.type === 'video' && !!lesson.videoUrl}
          audioUrl={lesson.type === 'audio' ? lesson.file?.playUrl ?? null : null} voiceMissing={lesson.type === 'audio' && !lesson.file} />
      )}
      {lesson.type === 'pdf' && (
        <FileUpload
          value={toUpload(lesson.file)}
          accept="application/pdf"
          label="Upload the PDF"
          onChange={d => set('file', d ? { url: d.publicId, name: d.fileName, size: d.fileSize, mimeType: d.mimeType } : null)}
        />
      )}
      {lesson.type === 'text' && (
        <Textarea aria-label="Lesson text" rows={6} maxLength={20000} value={lesson.text} onChange={e => set('text', e.target.value)} placeholder="Write the lesson. Blank lines start new paragraphs." />
      )}
      {lesson.type !== 'text' && lesson.type !== 'quiz' && (
        <Textarea aria-label="Lesson notes" rows={2} maxLength={2000} value={lesson.text} onChange={e => set('text', e.target.value)} placeholder="Notes under the lesson (optional)" />
      )}
      {lesson.type === 'quiz' && lesson.quiz && <QuizEditor quiz={lesson.quiz} onChange={q => set('quiz', q)} />}

      {lesson.type !== 'quiz' && <ResourcesEditor resources={lesson.resources ?? []} onChange={r => set('resources', r)} />}

      <div className="flex items-center gap-4 flex-wrap">
        {lesson.type !== 'quiz' && (
          <div className="w-[150px]"><Input aria-label="Length in minutes" type="number" min={0.01} step="0.01" placeholder="Minutes" value={lesson.durationMinutes ?? ''} onChange={e => set('durationMinutes', e.target.value ? Number(e.target.value) : null)} /></div>
        )}
        {lesson.type !== 'quiz' && (
          <label className="inline-flex items-center gap-2 text-[12.5px] text-charcoal cursor-pointer">
            <Toggle label="Free preview lesson" size="sm" checked={lesson.isPreview} onChange={v => set('isPreview', v)} /> Free preview <span className="text-slate">(anyone can watch)</span>
          </label>
        )}
      </div>
    </div>
  );
}

const MAX_RESOURCES = 5;

/** Files learners can download next to a lesson (worksheet, notes, answer key). Not shown in the free preview. */
function ResourcesEditor({ resources, onChange }: { resources: NonNullable<CourseLessonInput['resources']>; onChange: (r: NonNullable<CourseLessonInput['resources']>) => void }) {
  const full = resources.length >= MAX_RESOURCES;
  return (
    <div className="flex flex-col gap-2">
      <p className="m-0 text-[12.5px] font-semibold text-carbon">Downloads for this lesson <span className="font-normal text-slate">(optional, up to {MAX_RESOURCES}: worksheet, notes, answer key)</span></p>
      {resources.length > 0 && (
        <ul className="list-none m-0 p-0 flex flex-col gap-1.5">
          {resources.map((r, i) => (
            <li key={`${r.url}-${i}`} className="flex items-center gap-2 rounded-lg border border-bone bg-white px-3 py-2 text-[13px]">
              <FileText size={14} className="text-slate shrink-0" />
              <span className="flex-1 min-w-0 truncate" title={r.name}>{r.name}</span>
              <button type="button" aria-label={`Remove ${r.name}`} onClick={() => onChange(resources.filter((_, k) => k !== i))} className="p-1 bg-transparent border-none cursor-pointer text-slate hover:text-error"><Trash2 size={14} /></button>
            </li>
          ))}
        </ul>
      )}
      {!full
        ? <FileUpload value={null} label="Attach a file (PDF, Word, image, ZIP...)" onChange={d => { if (d) onChange([...resources, { url: d.publicId, name: d.fileName, size: d.fileSize, mimeType: d.mimeType }].slice(0, MAX_RESOURCES)); }} />
        : <p className="m-0 text-[12px] text-slate">You reached the limit of {MAX_RESOURCES} files for this lesson.</p>}
    </div>
  );
}

/** What the product wizard needs to know about the builder: unsaved edits and what still blocks publishing. */
export interface CourseBuilderStatus {
  dirty: boolean;
  lessonCount: number;
  issues: { message: string; target?: string }[];
}

/**
 * The "Course builder" step (step 6) of the Edit product wizard: sections, lessons, quizzes and the certificate.
 * It saves its own content (the course lives in its own collection); the wizard's Review step publishes the listing.
 */
/** A course needs this many lessons before its FIRST publish (same constant as the API). Already-live courses are not held to it. */
const COURSE_MIN_LESSONS = 5;

export default function CourseBuilder({ productId, onStatus, alreadyLive = false }: { productId: string; onStatus?: (s: CourseBuilderStatus) => void; alreadyLive?: boolean }) {
  const toast = useToast();
  const { storeId, store } = useStoreWorkspace();
  /** The bytes of a lesson's voice for the voice editor: a recording from this browser, or the saved one through the API. */
  const loadVoice = async (l: CourseLessonInput): Promise<ArrayBuffer> => {
    const local = l.file?.playUrl;
    if (local?.startsWith('blob:')) return (await fetch(local)).arrayBuffer();
    if (!l._id) throw new Error('Save the course once, then you can edit this voice.');
    return apiGetLessonVoice(storeId, productId, l._id);
  };
  const [data, setData] = useState<CourseBuilderData | null>(null);
  const [sections, setSections] = useState<CourseSectionInput[]>([]);
  const [certificate, setCertificate] = useState(true);
  const [design, setDesign] = useState<CertDesign>(EMPTY_DESIGN);
  const [designDirty, setDesignDirty] = useState(false);
  const [outcomes, setOutcomes] = useState<string[]>([]);
  const [instructor, setInstructor] = useState({ name: '', bio: '' });
  const [accessMode, setAccessMode] = useState<'lifetime' | 'days'>('lifetime');
  const [accessDays, setAccessDays] = useState('365');
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  const [loadError, setLoadError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    apiGetCourseBuilder(storeId, productId)
      .then(res => {
        setLoadError('');
        setData(res.data);
        setSections(res.data.sections.length ? res.data.sections : [{ title: 'Getting started', lessons: [newLesson('video')] }]);
        setCertificate(res.data.certificateEnabled);
        setDesign(designFromConfig(res.data.certificateConfig));
        setOutcomes(res.data.outcomes ?? []);
        setInstructor({ name: res.data.instructor?.name ?? '', bio: res.data.instructor?.bio ?? '' });
        if (res.data.accessDays) { setAccessMode('days'); setAccessDays(String(res.data.accessDays)); }
      })
      .catch(err => setLoadError(err instanceof Error ? err.message : 'Could not open the course.'));
  }, [storeId, productId, reloadKey]);

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return;
    const h = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', h);
    return () => window.removeEventListener('beforeunload', h);
  }, [dirty]);

  const edit = (next: CourseSectionInput[]) => { setSections(next); setDirty(true); };
  const setSection = (i: number, patch: Partial<CourseSectionInput>) => edit(sections.map((s, k) => k === i ? { ...s, ...patch } : s));
  const setLesson = (si: number, li: number, l: CourseLessonInput) => setSection(si, { lessons: sections[si].lessons.map((x, k) => k === li ? l : x) });

  const lessonCount = sections.reduce((n, s) => n + s.lessons.length, 0);
  const minutes = sections.reduce((n, s) => n + s.lessons.reduce((m, l) => m + (l.durationMinutes ?? 0), 0), 0);

  const daysNum = Number(accessDays);
  const daysBad = accessMode === 'days' && (!Number.isInteger(daysNum) || daysNum < 1 || daysNum > 3650);
  const badVideo = sections.some(s => s.lessons.some(l => l.type === 'video' && !!l.videoUrl?.trim() && !isAllowedExternalVideo(l.videoUrl)));

  // ── Everything that would make Save fail (or the course unpublishable), each with a link to where it is fixed ──
  // Listing problems (photo, class range) are other wizard steps and are reported there.
  const issues: BuilderIssue[] = [];
  if (data) {
    if (!lessonCount) issues.push({ message: alreadyLive ? 'Add at least one lesson to the course' : `A course needs at least ${COURSE_MIN_LESSONS} lessons before it can be published. You have 0.`, target: 'course-lessons', publishOnly: true });
    else if (!alreadyLive && lessonCount < COURSE_MIN_LESSONS) issues.push({ message: `A course needs at least ${COURSE_MIN_LESSONS} lessons before it can be published. You have ${lessonCount}.`, target: 'course-lessons', publishOnly: true });
    sections.forEach((s, si) => s.lessons.forEach((l, li) => {
      const p = lessonProblem(l);
      if (p) issues.push({ message: `Section ${si + 1}, lesson ${li + 1}${l.title.trim() ? ` "${l.title.trim()}"` : ''} ${p}`, target: `lesson-${si}-${li}` });
    }));
    if (daysBad) issues.push({ message: 'Access days must be a whole number from 1 to 3650', target: 'course-access' });
  }
  const [attempted, setAttempted] = useState(false);
  // Tell the wizard (unsaved edits / blockers) so it can stop a publish that would fail on this step.
  const issuesKey = issues.map(i => i.message).join('|');
  const lessonTotal = lessonCount;
  useEffect(() => {
    onStatus?.({ dirty, lessonCount: lessonTotal, issues: issues.map(i => ({ message: i.message, target: i.target })) });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dirty, lessonTotal, issuesKey]);
  const goTo = (target?: string) => {
    const el = target ? document.getElementById(target) : null;
    el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el?.querySelector<HTMLElement>('input,textarea,button')?.focus({ preventScroll: true });
  };

  const save = async () => {
    const blocking = issues.filter(i => !i.publishOnly);
    if (blocking.length) {
      setAttempted(true);
      goTo(blocking.find(i => i.target)?.target);
      toast.error(blocking.length === 1 ? blocking[0].message : `${blocking.length} things need fixing first — see the list at the top`);
      return;
    }
    if (badVideo) { toast.error('One of the video links is not a valid https YouTube or Vimeo link.'); return; }
    setSaving(true);
    try {
      const cleanOutcomes = outcomes.map(o => o.trim()).filter(Boolean);
      const res = await apiSaveCourse(storeId, productId, {
        sections: sections.map(s => ({
          ...s,
          lessons: s.lessons.map(l => ({
            ...l,
            videoUrl: l.type === 'video' && l.videoUrl?.trim() ? l.videoUrl.trim() : null,
            // Subtitles: SRT is converted to WebVTT, empty boxes are dropped.
            subtitles: l.type === 'video' || l.type === 'audio'
              ? (l.subtitles ?? []).filter(x => x.content.trim()).map(x => ({ lang: x.lang, ...normalizeSubtitle(x.content) }))
              : [],
          })),
        })),
        certificateEnabled: certificate,
        // Only sent when the seller touched the design (null values clear a field).
        ...(designDirty ? { certificateConfig: configFromDesign(design) } : {}),
        outcomes: cleanOutcomes,
        instructor: instructor.name.trim() ? { name: instructor.name.trim(), bio: instructor.bio.trim() } : null,
        accessDays: accessMode === 'days' ? daysNum : null,
      });
      setSections(res.data.sections);
      setDirty(false);
      setDesignDirty(false);
      setAttempted(false);
      toast.success('Course content saved');
    } catch (err) {
      // Network drops / 5xx can arrive as plain objects (no Error), so read the message from any shape.
      const e = err as { message?: unknown; response?: { data?: { message?: unknown } } } | string | null;
      const raw = typeof e === 'string' ? e : e?.response?.data?.message ?? e?.message;
      const msg = Array.isArray(raw) ? raw.join(', ') : typeof raw === 'string' ? raw : '';
      toast.error(msg || 'Could not save the course. Check your connection and try again.');
    }
    finally { setSaving(false); }
  };

  if (loadError) {
    return (
      <Card>
        <p role="alert" className="m-0 mb-3 text-[13px] text-error">{loadError}</p>
        <Button variant="outline" size="sm" onClick={() => { setLoadError(''); setReloadKey(k => k + 1); }}>Try again</Button>
      </Card>
    );
  }
  if (!data) return <div className="flex justify-center py-20"><Loader2 className="animate-spin text-slate" /></div>;

  return (
    <div className="flex flex-col gap-4 min-w-0">
      <Card>
        <div className="flex items-center gap-3 flex-wrap">
          <div className="flex-1 min-w-[200px]">
            <h2 className="text-[16px] font-bold text-carbon m-0">Course content</h2>
            <p className="text-[12.5px] text-slate m-0 mt-0.5">
              {lessonCount} {lessonCount === 1 ? 'lesson' : 'lessons'}{minutes ? ` · ${Math.round(minutes / 6) / 10} h` : ''}{data.learners ? ` · ${data.learners} learners` : ''}
              {' · '}{dirty ? <b className="text-brand-orange">Unsaved changes</b> : 'All saved'}
            </p>
          </div>
          <Button variant="ghost" size="sm" to={`/store/${storeId}/products/${productId}/course/students`}><Users size={13} /> Students</Button>
          <Button variant={dirty ? 'primary' : 'outline'} size="sm" loading={saving} onClick={() => save()}>{dirty ? 'Save course content' : 'Saved'}</Button>
        </div>
        <p className="text-[12px] text-slate m-0 mt-2">Save here before leaving this step. Publishing the listing happens on the last step, Review &amp; publish.</p>
      </Card>
      <div className="flex flex-col gap-4">

        {attempted && issues.length > 0 && (
          <div role="alert" className="rounded-xl border border-error-border bg-error-bg px-4 py-3">
            <p className="text-[13px] font-bold text-error m-0 mb-1.5">Fix these before you continue ({issues.length})</p>
            <ul className="list-none p-0 m-0 flex flex-col gap-1">
              {issues.map((x, i) => (
                <li key={i}>
                  <button type="button" onClick={() => goTo(x.target)} className="bg-transparent border-none p-0 cursor-pointer text-[13px] text-error underline underline-offset-2 text-start">{x.message}</button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div id="course-lessons" className="flex flex-col gap-4">
        {sections.map((s, si) => (
          <Card key={s._id ?? `new-${si}`} padding="none">
            <div className="px-4 md:px-5 py-3 border-b border-bone flex items-center gap-2">
              <span className="text-[12px] font-bold uppercase tracking-[0.08em] text-slate shrink-0">Section {si + 1}</span>
              <div className="flex-1"><Input aria-label="Section title" value={s.title} maxLength={120} onChange={e => setSection(si, { title: e.target.value })} /></div>
              <button type="button" aria-label="Move section up" disabled={si === 0} onClick={() => edit(move(sections, si, -1))} className="p-1 bg-transparent border-none cursor-pointer text-slate disabled:opacity-30"><ChevronUp size={15} /></button>
              <button type="button" aria-label="Move section down" disabled={si === sections.length - 1} onClick={() => edit(move(sections, si, 1))} className="p-1 bg-transparent border-none cursor-pointer text-slate disabled:opacity-30"><ChevronDown size={15} /></button>
              <button type="button" aria-label="Delete section" onClick={() => { if (!s.lessons.length || window.confirm(`Delete "${s.title}" and its ${s.lessons.length} lessons?`)) edit(sections.filter((_, k) => k !== si)); }} className="p-1 bg-transparent border-none cursor-pointer text-slate hover:text-error"><Trash2 size={14} /></button>
            </div>
            <div className="p-3 md:p-4 flex flex-col gap-3 bg-cream/40">
              {s.lessons.map((l, li) => (
                <LessonEditor
                  key={l._id ?? `n-${si}-${li}`} id={`lesson-${si}-${li}`} lesson={l} index={li} count={s.lessons.length}
                  onChange={next => setLesson(si, li, next)}
                  onMove={d => setSection(si, { lessons: move(s.lessons, li, d) })}
                  onRemove={() => setSection(si, { lessons: s.lessons.filter((_, k) => k !== li) })}
                  loadVoice={loadVoice}
                />
              ))}
              <div className="flex gap-2 flex-wrap">
                {TYPES.map(t => (
                  <Button key={t.value} variant="ghost" size="sm" onClick={() => setSection(si, { lessons: [...s.lessons, newLesson(t.value)] })}><Plus size={13} /> {t.label}</Button>
                ))}
              </div>
            </div>
          </Card>
        ))}
        <Button variant="outline" size="md" onClick={() => edit([...sections, { title: `Section ${sections.length + 1}`, lessons: [] }])}><Plus size={14} /> Add section</Button>
        </div>

        <Card>
          <h2 className="text-[14px] font-bold text-carbon m-0 mb-1">About this course</h2>
          <p className="text-[12.5px] text-slate m-0 mb-3">Shown on the course page to help buyers decide.</p>
          <div className="flex flex-col gap-4">
            <div>
              <p className="text-[13px] font-bold text-carbon m-0 mb-1.5">What students will learn <span className="font-normal text-slate">(up to 10)</span></p>
              <div className="flex flex-col gap-2">
                {outcomes.map((o, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <div className="flex-1"><Input aria-label={`Outcome ${i + 1}`} value={o} maxLength={200} placeholder="e.g. Read the Quran with correct Tajweed" onChange={e => { setOutcomes(outcomes.map((x, k) => k === i ? e.target.value : x)); setDirty(true); }} /></div>
                    <button type="button" aria-label="Remove outcome" onClick={() => { setOutcomes(outcomes.filter((_, k) => k !== i)); setDirty(true); }} className="p-1 bg-transparent border-none cursor-pointer text-slate hover:text-error"><Trash2 size={14} /></button>
                  </div>
                ))}
                {outcomes.length < 10 && <Button variant="ghost" size="sm" className="self-start" onClick={() => { setOutcomes([...outcomes, '']); setDirty(true); }}><Plus size={13} /> Add outcome</Button>}
              </div>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <Input label="Instructor name" value={instructor.name} maxLength={100} onChange={e => { setInstructor({ ...instructor, name: e.target.value }); setDirty(true); }} />
              <div className="md:col-span-2">
                <Textarea label="Instructor bio" rows={3} maxLength={1000} value={instructor.bio} onChange={e => { setInstructor({ ...instructor, bio: e.target.value }); setDirty(true); }} placeholder="Qualifications, experience, teaching style…" />
              </div>
            </div>
            <div id="course-access">
              <p className="text-[13px] font-bold text-carbon m-0 mb-1.5">How long do students keep access?</p>
              <div className="flex items-center gap-3 flex-wrap">
                <div role="radiogroup" aria-label="Access duration" className="inline-flex rounded-lg border border-bone overflow-hidden">
                  {([['lifetime', 'Lifetime'], ['days', 'Limited days']] as const).map(([m, label]) => (
                    <button key={m} type="button" role="radio" aria-checked={accessMode === m} onClick={() => { setAccessMode(m); setDirty(true); }}
                      className={clsx('px-3 py-1.5 text-[12.5px] border-none cursor-pointer', accessMode === m ? 'bg-carbon text-white' : 'bg-white text-graphite hover:bg-cream')}>{label}</button>
                  ))}
                </div>
                {accessMode === 'days' && (
                  <div className="w-[140px]"><Input aria-label="Access days" type="number" min={1} max={3650} value={accessDays} error={daysBad ? '1–3650 days' : undefined} onChange={e => { setAccessDays(e.target.value); setDirty(true); }} /></div>
                )}
              </div>
              <p className="text-[12px] text-slate m-0 mt-1.5">Counted from the day the student pays. Changing it later applies to new and existing students.</p>
            </div>
          </div>
        </Card>

        <Card>
          <label className="flex items-start gap-3 cursor-pointer">
            <Toggle label="Certificate of completion" checked={certificate} onChange={v => { setCertificate(v); setDirty(true); }} />
            <span>
              <span className="flex items-center gap-1.5 text-[13.5px] font-bold text-carbon"><Award size={15} className="text-brand-gold" /> Certificate of completion</span>
              <span className="block text-[12.5px] text-slate mt-0.5">Learners who finish every lesson (and pass every quiz) get a certificate with a code anyone can verify on Edudeen.</span>
            </span>
          </label>
          {certificate && (
            <CertificateDesigner
              value={design}
              onChange={d => { setDesign(d); setDesignDirty(true); setDirty(true); }}
              courseTitle={data?.product.name ?? ''}
              instructorName={instructor.name.trim()}
              storeName={design.issuerName.trim()}
              storeLogo={store?.logo ?? null}
            />
          )}
        </Card>

        <CourseAnnouncements storeId={storeId} productId={productId} />
      </div>
    </div>
  );
}

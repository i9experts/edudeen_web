import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Sparkles, Trash2, X } from 'lucide-react';
import { Button } from '@/components/comman/ui/Button';
import { useAiFeatures } from '@/hooks/useAiFeatures';
import { apiGenerateQuiz, aiErrorInfo } from '@/api/services/aiFeatures';
import { apiGetAiStudioCredits } from '@/api/services/aiStudio';
import {
  apiPracticeFromQuiz, PRACTICE_MAX_PREVIEW, PRACTICE_MAX_QUESTIONS,
  type PracticeQuestion, type PracticeSetInput,
} from '@/api/services/practice';
import { inp, ta } from './ProductFormKit';
import { costLabel } from '@/features/seller/store/Dashboard/Analytic/ai/components/costLabel';

/** Mirrors API classroom/practice.util.ts PRACTICE_LIMITS. */
const LIM = { prompt: 600, explanation: 300, choice: 200, minChoices: 2, maxChoices: 6, maxAccepted: 5, accepted: 100, minPairs: 2, maxPairs: 6, pairText: 100, minItems: 2, maxItems: 6, itemText: 100 } as const;

export type PracticeValue = PracticeSetInput;
export const EMPTY_PRACTICE: PracticeValue = { questions: [], previewCount: 3 };

const t = (s: string | undefined) => (s ?? '').trim();
const TYPE_LABEL: Record<PracticeQuestion['type'], string> = { mcq: 'Multiple choice', short: 'Short answer', match: 'Matching', order: 'Ordering' };

/** One message per question (null = fine). Same rules as the API. */
export function questionErrors(v: PracticeValue): (string | null)[] {
  return v.questions.map(q => {
    if (!t(q.prompt)) return 'Write the question.';
    if (t(q.prompt).length > LIM.prompt) return `The question can be up to ${LIM.prompt} characters.`;
    if (t(q.explanation).length > LIM.explanation) return `The explanation can be up to ${LIM.explanation} characters.`;
    if (q.type === 'mcq') {
      const ch = (q.choices ?? []).map(t);
      if (ch.length < LIM.minChoices) return `Give at least ${LIM.minChoices} choices.`;
      if (ch.some(c => !c)) return 'Fill in every choice or remove the empty one.';
      if (ch.some(c => c.length > LIM.choice)) return `Each choice can be up to ${LIM.choice} characters.`;
      if (new Set(ch.map(c => c.toLowerCase())).size !== ch.length) return 'Choices must be different from each other.';
      if (q.answerIndex == null || q.answerIndex < 0 || q.answerIndex >= ch.length) return 'Mark the correct choice.';
      return null;
    }
    if (q.type === 'match') {
      const pr = (q.pairs ?? []).map(x => ({ left: t(x.left), right: t(x.right) }));
      if (pr.length < LIM.minPairs) return `Give at least ${LIM.minPairs} pairs.`;
      if (pr.some(x => !x.left || !x.right)) return 'Fill in both sides of every pair or remove the empty one.';
      if (pr.some(x => x.left.length > LIM.pairText || x.right.length > LIM.pairText)) return `Each side can be up to ${LIM.pairText} characters.`;
      if (new Set(pr.map(x => x.left.toLowerCase())).size !== pr.length) return 'Left sides must be different from each other.';
      if (new Set(pr.map(x => x.right.toLowerCase())).size !== pr.length) return 'Right sides must be different from each other.';
      return null;
    }
    if (q.type === 'order') {
      const it = (q.items ?? []).map(t);
      if (it.length < LIM.minItems) return `Give at least ${LIM.minItems} items.`;
      if (it.some(x => !x)) return 'Fill in every item or remove the empty one.';
      if (it.some(x => x.length > LIM.itemText)) return `Each item can be up to ${LIM.itemText} characters.`;
      if (new Set(it.map(x => x.toLowerCase())).size !== it.length) return 'Items must be different from each other.';
      return null;
    }
    const ans = (q.acceptedAnswers ?? []).map(t);
    if (ans.length < 1) return 'Add at least one accepted answer.';
    if (ans.length > LIM.maxAccepted) return `Up to ${LIM.maxAccepted} accepted answers.`;
    if (ans.some(a => !a || a.length > LIM.accepted)) return `Each answer must be 1 to ${LIM.accepted} characters.`;
    return null;
  });
}

/** First problem as one line (for the wizard's issue list), or null. */
export function practiceError(v: PracticeValue): string | null {
  if (v.questions.length > PRACTICE_MAX_QUESTIONS) return `Use at most ${PRACTICE_MAX_QUESTIONS} practice questions.`;
  const errs = questionErrors(v);
  const i = errs.findIndex(Boolean);
  return i >= 0 ? `Practice question ${i + 1}: ${errs[i]}` : null;
}

/** What to send in the product payload. undefined = leave alone, null = clear. */
export function practicePayload(v: PracticeValue, mode: 'add' | 'edit'): PracticeSetInput | null | undefined {
  if (!v.questions.length) return mode === 'edit' ? null : undefined;
  return {
    previewCount: Math.min(PRACTICE_MAX_PREVIEW, Math.max(0, v.previewCount)),
    questions: v.questions.map(q => q.type === 'match'
      ? { ...(q._id ? { _id: q._id } : {}), type: 'match' as const, prompt: t(q.prompt), ...(t(q.explanation) ? { explanation: t(q.explanation) } : {}), pairs: (q.pairs ?? []).map(x => ({ left: t(x.left), right: t(x.right) })) }
      : q.type === 'order'
      ? { ...(q._id ? { _id: q._id } : {}), type: 'order' as const, prompt: t(q.prompt), ...(t(q.explanation) ? { explanation: t(q.explanation) } : {}), items: (q.items ?? []).map(t) }
      : q.type === 'mcq'
      ? { ...(q._id ? { _id: q._id } : {}), type: 'mcq' as const, prompt: t(q.prompt), ...(t(q.explanation) ? { explanation: t(q.explanation) } : {}), choices: (q.choices ?? []).map(t), answerIndex: q.answerIndex ?? 0 }
      : { ...(q._id ? { _id: q._id } : {}), type: 'short' as const, prompt: t(q.prompt), ...(t(q.explanation) ? { explanation: t(q.explanation) } : {}), acceptedAnswers: (q.acceptedAnswers ?? []).map(t) }),
  };
}

/** Prefill from a seller product read. */
export function practiceFromProduct(p: { practice?: PracticeSetInput | null } | null | undefined): PracticeValue {
  const pr = p?.practice;
  if (!pr || !pr.questions?.length) return { ...EMPTY_PRACTICE, questions: [] };
  return { previewCount: typeof pr.previewCount === 'number' ? pr.previewCount : 3, questions: pr.questions.map(q => ({ ...q, choices: q.choices ? [...q.choices] : undefined, acceptedAnswers: q.acceptedAnswers ? [...q.acceptedAnswers] : undefined, pairs: q.pairs ? q.pairs.map(x => ({ ...x })) : undefined, items: q.items ? [...q.items] : undefined })) };
}

const btn = 'inline-flex items-center justify-center gap-1.5 min-h-[44px] px-3 rounded-lg border border-bone bg-white text-[13px] font-semibold text-carbon cursor-pointer hover:bg-cream disabled:opacity-40 disabled:cursor-not-allowed';
const iconBtn = 'inline-flex items-center justify-center size-11 rounded-lg border border-bone bg-white text-slate cursor-pointer hover:bg-cream disabled:opacity-30 disabled:cursor-not-allowed';

interface Props {
  value: PracticeValue;
  onChange: (v: PracticeValue) => void;
  storeId: string;
  /** Product description: the default source text for the AI writer. */
  description: string;
}

export function PracticeBuilder({ value, onChange, storeId, description }: Props) {
  const { questions } = value;
  const [touched, setTouched] = useState<Set<number>>(() => new Set());
  const errs = questionErrors(value);
  const full = questions.length >= PRACTICE_MAX_QUESTIONS;

  const setQ = (i: number, patch: Partial<PracticeQuestion>) =>
    onChange({ ...value, questions: questions.map((q, k) => (k === i ? { ...q, ...patch } : q)) });
  const addQ = (type: PracticeQuestion['type']) => {
    if (full) return;
    const q: PracticeQuestion = type === 'mcq'
      ? { type, prompt: '', choices: ['', ''], answerIndex: 0 }
      : type === 'match' ? { type, prompt: '', pairs: [{ left: '', right: '' }, { left: '', right: '' }] }
      : type === 'order' ? { type, prompt: '', items: ['', ''] }
      : { type, prompt: '', acceptedAnswers: [] };
    onChange({ ...value, questions: [...questions, q] });
  };
  const removeQ = (i: number) => {
    onChange({ ...value, questions: questions.filter((_, k) => k !== i) });
    setTouched(new Set());
  };
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= questions.length) return;
    const next = [...questions];
    [next[i], next[j]] = [next[j], next[i]];
    onChange({ ...value, questions: next });
    setTouched(s => { const n = new Set<number>(); s.forEach(x => n.add(x === i ? j : x === j ? i : x)); return n; });
  };
  const mark = (i: number) => setTouched(s => (s.has(i) ? s : new Set(s).add(i)));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-end gap-4">
        <div>
          <label htmlFor="pr-preview" className="text-[13px] font-bold text-carbon block mb-1.5">Free preview: first questions</label>
          <select id="pr-preview" value={value.previewCount} onChange={e => onChange({ ...value, previewCount: Number(e.target.value) })} className={`${inp} !w-auto min-h-[44px]`}>
            {Array.from({ length: PRACTICE_MAX_PREVIEW + 1 }, (_, n) => <option key={n} value={n}>{n === 0 ? 'None (buyers only)' : `${n} question${n === 1 ? '' : 's'}`}</option>)}
          </select>
        </div>
        <p className="text-[12px] text-slate m-0 flex-1 min-w-[220px]">Buyers can try these without buying. The rest unlock after purchase.</p>
        <p className="text-[12.5px] font-semibold text-carbon m-0" aria-live="polite">{questions.length} of {PRACTICE_MAX_QUESTIONS} questions</p>
      </div>

      {questions.length === 0 && (
        <p className="text-[13px] text-slate bg-cream border border-bone rounded-lg px-4 py-4 m-0">No questions yet. Add one below or let AI write a first set for you to review.</p>
      )}

      <ol className="list-none p-0 m-0 flex flex-col gap-3">
        {questions.map((q, i) => (
          <li key={q._id ?? `n${i}`} className="border border-bone rounded-xl bg-white p-3 sm:p-4" onBlurCapture={() => mark(i)}>
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-[12.5px] font-bold text-carbon">
                Question {i + 1} <span className="ms-1 font-normal text-slate">{TYPE_LABEL[q.type]}</span>
                {i < value.previewCount && <span className="ms-2 text-[12px] font-bold text-[#3b6720] bg-[#eaf3e3] rounded-full px-2 py-px">Free preview</span>}
              </span>
              <span className="flex items-center gap-1">
                <button type="button" className={iconBtn} aria-label={`Move question ${i + 1} up`} disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp size={16} /></button>
                <button type="button" className={iconBtn} aria-label={`Move question ${i + 1} down`} disabled={i === questions.length - 1} onClick={() => move(i, 1)}><ArrowDown size={16} /></button>
                <button type="button" className={`${iconBtn} hover:!text-error`} aria-label={`Delete question ${i + 1}`} onClick={() => removeQ(i)}><Trash2 size={16} /></button>
              </span>
            </div>

            <label htmlFor={`pq-${i}-prompt`} className="sr-only">Question {i + 1} text</label>
            <textarea id={`pq-${i}-prompt`} dir="auto" rows={2} maxLength={LIM.prompt} value={q.prompt} placeholder="Write the question"
              onChange={e => setQ(i, { prompt: e.target.value })} className={`${ta} !min-h-[64px]`} />

            {q.type === 'mcq' ? (
              <fieldset className="border-0 p-0 m-0 mt-3">
                <legend className="text-[12.5px] font-bold text-carbon mb-1.5">Choices <span className="font-normal text-slate">(tick the correct one)</span></legend>
                <div className="flex flex-col gap-2">
                  {(q.choices ?? []).map((c, ci) => (
                    <div key={ci} className="flex items-center gap-2">
                      <label className="inline-flex items-center justify-center size-11 shrink-0 cursor-pointer" title="Correct answer">
                        <input type="radio" name={`pq-${i}-ans`} checked={q.answerIndex === ci} onChange={() => setQ(i, { answerIndex: ci })}
                          aria-label={`Choice ${ci + 1} is correct`} className="size-5 accent-[#174771]" />
                      </label>
                      <input dir="auto" value={c} maxLength={LIM.choice} placeholder={`Choice ${ci + 1}`} aria-label={`Question ${i + 1} choice ${ci + 1}`}
                        onChange={e => setQ(i, { choices: (q.choices ?? []).map((x, k) => (k === ci ? e.target.value : x)) })} className={inp} />
                      <button type="button" className={iconBtn} aria-label={`Remove choice ${ci + 1}`} disabled={(q.choices ?? []).length <= LIM.minChoices}
                        onClick={() => {
                          const choices = (q.choices ?? []).filter((_, k) => k !== ci);
                          const ai = q.answerIndex ?? 0;
                          setQ(i, { choices, answerIndex: ai === ci ? 0 : ai > ci ? ai - 1 : ai });
                        }}><X size={16} /></button>
                    </div>
                  ))}
                </div>
                <button type="button" className={`${btn} mt-2`} disabled={(q.choices ?? []).length >= LIM.maxChoices}
                  onClick={() => setQ(i, { choices: [...(q.choices ?? []), ''] })}><Plus size={14} /> Add choice</button>
              </fieldset>
            ) : q.type === 'match' ? (
              <PairsEditor index={i} pairs={q.pairs ?? []} onChange={p => setQ(i, { pairs: p })} />
            ) : q.type === 'order' ? (
              <ItemsEditor index={i} items={q.items ?? []} onChange={p => setQ(i, { items: p })} />
            ) : (
              <AcceptedAnswers index={i} answers={q.acceptedAnswers ?? []} onChange={a => setQ(i, { acceptedAnswers: a })} />
            )}

            <label htmlFor={`pq-${i}-exp`} className="text-[12.5px] font-bold text-carbon block mt-3 mb-1.5">Explanation <span className="font-normal text-slate">(optional, shown after answering)</span></label>
            <input id={`pq-${i}-exp`} dir="auto" value={q.explanation ?? ''} maxLength={LIM.explanation} onChange={e => setQ(i, { explanation: e.target.value })} className={inp} />

            {touched.has(i) && errs[i] && <p role="alert" className="text-[12px] text-error mt-2 mb-0">{errs[i]}</p>}
          </li>
        ))}
      </ol>

      <div className="flex flex-wrap gap-2">
        <button type="button" className={btn} disabled={full} onClick={() => addQ('mcq')}><Plus size={14} /> Add multiple choice</button>
        <button type="button" className={btn} disabled={full} onClick={() => addQ('short')}><Plus size={14} /> Add short answer</button>
        <button type="button" className={btn} disabled={full} onClick={() => addQ('match')}><Plus size={14} /> Add matching</button>
        <button type="button" className={btn} disabled={full} onClick={() => addQ('order')}><Plus size={14} /> Add ordering</button>
      </div>
      {full && <p className="text-[12px] text-slate m-0">You have reached {PRACTICE_MAX_QUESTIONS} questions.</p>}

      <AiWriter storeId={storeId} description={description} remaining={PRACTICE_MAX_QUESTIONS - questions.length}
        onAppend={qs => onChange({ ...value, questions: [...questions, ...qs] })} />
    </div>
  );
}


/** Matching: 2-6 pairs. The order here is the correct pairing; buyers see the right sides shuffled. */
function PairsEditor({ index, pairs, onChange }: { index: number; pairs: { left: string; right: string }[]; onChange: (p: { left: string; right: string }[]) => void }) {
  const set = (k: number, patch: Partial<{ left: string; right: string }>) => onChange(pairs.map((p, x) => (x === k ? { ...p, ...patch } : p)));
  return (
    <fieldset className="border-0 p-0 m-0 mt-3">
      <legend className="text-[12.5px] font-bold text-carbon mb-1.5">Pairs <span className="font-normal text-slate">({LIM.minPairs} to {LIM.maxPairs}; buyers match each left side with its right side)</span></legend>
      <div className="flex flex-col gap-2">
        {pairs.map((p, k) => (
          <div key={k} className="flex items-center gap-2">
            <input dir="auto" value={p.left} maxLength={LIM.pairText} placeholder="Left side" aria-label={`Question ${index + 1} pair ${k + 1} left side`} onChange={e => set(k, { left: e.target.value })} className={inp} />
            <span aria-hidden className="text-slate text-[14px] shrink-0">=</span>
            <input dir="auto" value={p.right} maxLength={LIM.pairText} placeholder="Right side" aria-label={`Question ${index + 1} pair ${k + 1} right side`} onChange={e => set(k, { right: e.target.value })} className={inp} />
            <button type="button" className={iconBtn} aria-label={`Remove pair ${k + 1}`} disabled={pairs.length <= LIM.minPairs} onClick={() => onChange(pairs.filter((_, x) => x !== k))}><X size={16} /></button>
          </div>
        ))}
      </div>
      <button type="button" className={`${btn} mt-2`} disabled={pairs.length >= LIM.maxPairs} onClick={() => onChange([...pairs, { left: '', right: '' }])}><Plus size={14} /> Add pair</button>
    </fieldset>
  );
}

/** Ordering: 2-6 items written in the CORRECT order; buyers see them shuffled. */
function ItemsEditor({ index, items, onChange }: { index: number; items: string[]; onChange: (p: string[]) => void }) {
  const move = (k: number, d: -1 | 1) => { const j = k + d; if (j < 0 || j >= items.length) return; const n = [...items]; [n[k], n[j]] = [n[j], n[k]]; onChange(n); };
  return (
    <fieldset className="border-0 p-0 m-0 mt-3">
      <legend className="text-[12.5px] font-bold text-carbon mb-1.5">Items in the CORRECT order <span className="font-normal text-slate">({LIM.minItems} to {LIM.maxItems}; buyers see them mixed up)</span></legend>
      <div className="flex flex-col gap-2">
        {items.map((it, k) => (
          <div key={k} className="flex items-center gap-2">
            <span className="w-6 shrink-0 text-center text-[13px] font-bold text-slate" aria-hidden>{k + 1}</span>
            <input dir="auto" value={it} maxLength={LIM.itemText} placeholder={`Item ${k + 1}`} aria-label={`Question ${index + 1} item ${k + 1}`} onChange={e => onChange(items.map((x, y) => (y === k ? e.target.value : x)))} className={inp} />
            <button type="button" className={iconBtn} aria-label={`Move item ${k + 1} up`} disabled={k === 0} onClick={() => move(k, -1)}><ArrowUp size={16} /></button>
            <button type="button" className={iconBtn} aria-label={`Move item ${k + 1} down`} disabled={k === items.length - 1} onClick={() => move(k, 1)}><ArrowDown size={16} /></button>
            <button type="button" className={iconBtn} aria-label={`Remove item ${k + 1}`} disabled={items.length <= LIM.minItems} onClick={() => onChange(items.filter((_, x) => x !== k))}><X size={16} /></button>
          </div>
        ))}
      </div>
      <button type="button" className={`${btn} mt-2`} disabled={items.length >= LIM.maxItems} onClick={() => onChange([...items, ''])}><Plus size={14} /> Add item</button>
    </fieldset>
  );
}
function AcceptedAnswers({ index, answers, onChange }: { index: number; answers: string[]; onChange: (a: string[]) => void }) {
  const [draft, setDraft] = useState('');
  const add = () => {
    const v = draft.trim();
    if (!v || answers.length >= LIM.maxAccepted || answers.some(a => a.trim().toLowerCase() === v.toLowerCase())) { setDraft(''); return; }
    onChange([...answers, v]); setDraft('');
  };
  return (
    <div className="mt-3">
      <label htmlFor={`pq-${index}-acc`} className="text-[12.5px] font-bold text-carbon block mb-1.5">Accepted answers <span className="font-normal text-slate">(up to {LIM.maxAccepted}; spelling and capitals are forgiven)</span></label>
      {answers.length > 0 && (
        <ul className="list-none p-0 m-0 mb-2 flex flex-wrap gap-2">
          {answers.map((a, k) => (
            <li key={`${a}-${k}`} className="inline-flex items-center gap-1 ps-3 pe-1 min-h-[36px] rounded-full bg-mist text-[13px] text-carbon">
              <span dir="auto">{a}</span>
              <button type="button" aria-label={`Remove answer ${a}`} className="inline-flex items-center justify-center size-8 rounded-full bg-transparent border-none cursor-pointer text-slate hover:text-error"
                onClick={() => onChange(answers.filter((_, x) => x !== k))}><X size={14} /></button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex gap-2">
        <input id={`pq-${index}-acc`} dir="auto" value={draft} maxLength={LIM.accepted} disabled={answers.length >= LIM.maxAccepted} placeholder="Type an answer and press Enter"
          onChange={e => setDraft(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(); } }} className={inp} />
        <button type="button" className={btn} disabled={!draft.trim() || answers.length >= LIM.maxAccepted} onClick={add}>Add</button>
      </div>
    </div>
  );
}

/** "Write questions with AI": same gating, credit cost and error text as the AI Studio quiz tool. New questions are APPENDED. */
function AiWriter({ storeId, description, remaining, onAppend }: { storeId: string; description: string; remaining: number; onAppend: (q: PracticeQuestion[]) => void }) {
  const { loading, enabled } = useAiFeatures(storeId);
  const aiOn = enabled('quiz_generator');
  const [open, setOpen] = useState(false);
  const [mcq, setMcq] = useState('5');
  const [short, setShort] = useState('2');
  const [language, setLanguage] = useState<'en' | 'ur'>('en');
  const [source, setSource] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [cost, setCost] = useState<number | undefined>();
  const [balance, setBalance] = useState<number | undefined>();
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const loadCredits = () => {
    apiGetAiStudioCredits(storeId)
      .then(r => { if (alive.current) { setCost((r.data.toolCosts as Record<string, number> | undefined)?.quiz_generator); setBalance(r.data.balance); } })
      .catch(() => { /* cost label simply stays empty; the server still enforces credits */ });
  };
  useEffect(() => { if (open && aiOn) loadCredits(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [open, aiOn, storeId]);

  const n = (v: string, max: number) => Math.min(max, Math.max(0, Math.floor(Number(v) || 0)));
  const text = source.trim() || description.trim();
  const total = n(mcq, 15) + n(short, 10);
  const lowCredits = cost != null && balance != null && balance < cost;
  const reason = !aiOn ? 'AI is not available right now.'
    : remaining <= 0 ? 'You already have the maximum number of questions.'
    : text.length < 40 ? 'Add a longer description above, or paste lesson text here (at least 40 characters).'
    : total === 0 ? 'Choose how many questions to write.'
    : lowCredits ? 'Not enough AI credits. Buy more credits in AI Studio.' : '';

  async function generate() {
    setBusy(true); setError(''); setNote('');
    try {
      const res = await apiGenerateQuiz(storeId, { sourceText: text.slice(0, 6000), language, mcq: n(mcq, 15), trueFalse: 0, short: n(short, 10) });
      const conv = await apiPracticeFromQuiz(res.data.quiz);
      const incoming = conv.data.questions ?? [];
      const take = incoming.slice(0, remaining).map(({ _id: _unused, ...q }) => { void _unused; return q as PracticeQuestion; });
      if (!take.length) { setError('The AI did not return usable questions. Try again with more text.'); }
      else {
        onAppend(take);
        setNote(`${take.length} question${take.length === 1 ? '' : 's'} added at the end${incoming.length > take.length ? ` (${incoming.length - take.length} left out: 30 is the limit)` : ''}. Please read and edit each one before publishing.`);
      }
      loadCredits();
    } catch (e) {
      setError(aiErrorInfo(e).message);
    } finally { if (alive.current) setBusy(false); }
  }

  return (
    <div className="border border-bone rounded-xl bg-cream/60 p-3 sm:p-4">
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} disabled={!loading && !aiOn}
        title={!loading && !aiOn ? 'AI is not available right now.' : undefined}
        className="inline-flex items-center gap-2 min-h-[44px] bg-transparent border-none cursor-pointer text-[14px] font-bold text-carbon disabled:opacity-50 disabled:cursor-not-allowed p-0">
        <Sparkles size={16} className="text-brand-royal" /> Write questions with AI
        {!loading && !aiOn && <span className="text-[12px] font-normal text-slate">(not available)</span>}
      </button>
      {open && aiOn && (
        <div className="mt-3 flex flex-col gap-3">
          <p className="text-[12.5px] text-slate m-0">New questions are added at the end of your list. They are drafts: check every answer before you publish.</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="pai-mcq" className="text-[12.5px] font-bold text-carbon block mb-1.5">Multiple choice</label>
              <input id="pai-mcq" type="number" min={0} max={15} value={mcq} onChange={e => setMcq(e.target.value)} className={inp} />
            </div>
            <div>
              <label htmlFor="pai-short" className="text-[12.5px] font-bold text-carbon block mb-1.5">Short answer</label>
              <input id="pai-short" type="number" min={0} max={10} value={short} onChange={e => setShort(e.target.value)} className={inp} />
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label htmlFor="pai-lang" className="text-[12.5px] font-bold text-carbon block mb-1.5">Language</label>
              <select id="pai-lang" value={language} onChange={e => setLanguage(e.target.value as 'en' | 'ur')} className={inp}>
                <option value="en">English</option>
                <option value="ur">Urdu</option>
              </select>
            </div>
          </div>
          <div>
            <label htmlFor="pai-src" className="text-[12.5px] font-bold text-carbon block mb-1.5">Lesson text <span className="font-normal text-slate">(optional)</span></label>
            <textarea id="pai-src" dir="auto" rows={4} maxLength={6000} value={source} onChange={e => setSource(e.target.value)} className={ta}
              placeholder={description.trim().length >= 40 ? 'Leave empty to use your product description' : 'Paste the lesson, chapter summary or notes'} />
          </div>
          {error && <p role="alert" className="text-[12px] text-error bg-error-bg rounded-md px-3 py-2 m-0">{error}</p>}
          {note && <p role="status" className="text-[12.5px] text-[#3b6720] bg-[#eaf3e3] rounded-md px-3 py-2 m-0">{note}</p>}
          {reason && !busy && <p className="text-[12px] text-slate m-0">{reason}</p>}
          <div>
            <Button variant="primary" size="md" loading={busy} disabled={!!reason} onClick={generate} icon={<Sparkles size={14} />}>
              Write questions{costLabel(cost)}
            </Button>
            {balance != null && <span className="ms-3 text-[12px] text-slate">{balance} credit{balance === 1 ? '' : 's'} left</span>}
          </div>
        </div>
      )}
    </div>
  );
}

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowDown, ArrowUp, CheckCircle2, ClipboardList, Lock, XCircle } from 'lucide-react';
import { BuyerNavbar, Breadcrumb, Footer, EmptyState, SkeletonBox } from '@/components/comman/ui';
import { usePageMeta } from '@/hooks/usePageMeta';
import {
  apiGetPractice, apiSubmitPractice,
  type PracticeAnswers, type PracticeData, type PracticeSubmitResult,
} from '@/api/services/practice';

const errStatus = (e: unknown) => (e as { status?: number })?.status;

/** Matching: one select per left side (accessible, works on touch). The value is the picked right side ('' = none yet). */
function MatchQuestion({ id, lefts, rights, value, locked, onChange }: { id: string; lefts: string[]; rights: string[]; value: string[]; locked: boolean; onChange: (v: string[]) => void }) {
  return (
    <div className="flex flex-col gap-2">
      <p className="text-[12.5px] text-slate m-0">Match each item with its pair.</p>
      {lefts.map((l, k) => (
        <div key={k} className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3">
          <span className="sm:w-1/2 text-[14.5px] font-semibold text-carbon" dir="auto">{l}</span>
          <label htmlFor={`m-${id}-${k}`} className="sr-only">Choose a match</label>
          <select id={`m-${id}-${k}`} dir="auto" disabled={locked} value={value[k] ?? ''}
            onChange={e => { const n = lefts.map((_, x) => value[x] ?? ''); n[k] = e.target.value; onChange(n); }}
            className="sm:w-1/2 min-h-[48px] px-3 text-[14.5px] border border-bone rounded-xl text-carbon bg-white outline-none focus:border-brand-royal focus:ring-2 focus:ring-brand-royal/15 disabled:bg-cream">
            <option value="">Choose a match</option>
            {rights.map(r => <option key={r} value={r}>{r}</option>)}
          </select>
        </div>
      ))}
    </div>
  );
}

/** Ordering: Up / Down buttons per item (required, work everywhere); desktop can also drag an item. */
function OrderQuestion({ items, locked, onChange }: { items: string[]; locked: boolean; onChange: (v: string[]) => void }) {
  const [drag, setDrag] = useState<number | null>(null);
  const move = (from: number, to: number) => {
    if (to < 0 || to >= items.length || from === to) return;
    const n = [...items]; const [it] = n.splice(from, 1); n.splice(to, 0, it); onChange(n);
  };
  return (
    <div>
      <p className="text-[12.5px] text-slate m-0 mb-2">Put the items in the correct order.</p>
      <ol className="list-none p-0 m-0 flex flex-col gap-2">
        {items.map((it, k) => (
          <li key={it} draggable={!locked} onDragStart={() => setDrag(k)} onDragEnd={() => setDrag(null)}
            onDragOver={e => { if (drag != null) e.preventDefault(); }} onDrop={e => { e.preventDefault(); if (drag != null) move(drag, k); setDrag(null); }}
            className={`flex items-center gap-2 min-h-[48px] ps-3 pe-1 py-1 rounded-xl border bg-white ${drag === k ? 'border-brand-royal opacity-60' : 'border-bone'}`}>
            <span className="w-6 shrink-0 text-center text-[13px] font-bold text-slate" aria-hidden>{k + 1}</span>
            <span className="flex-1 text-[14.5px] text-carbon" dir="auto">{it}</span>
            <button type="button" disabled={locked || k === 0} onClick={() => move(k, k - 1)} aria-label="Move up"
              className="inline-flex items-center justify-center size-11 rounded-lg border border-bone bg-white text-slate cursor-pointer hover:bg-cream disabled:opacity-30 disabled:cursor-not-allowed"><ArrowUp size={16} /></button>
            <button type="button" disabled={locked || k === items.length - 1} onClick={() => move(k, k + 1)} aria-label="Move down"
              className="inline-flex items-center justify-center size-11 rounded-lg border border-bone bg-white text-slate cursor-pointer hover:bg-cream disabled:opacity-30 disabled:cursor-not-allowed"><ArrowDown size={16} /></button>
          </li>
        ))}
      </ol>
    </div>
  );
}
/** `/practice/:slug` - answer the product's online practice questions and see the marked result. Works signed out (free preview). */
export function PracticePage() {
  const { slug = '' } = useParams<{ slug: string }>();
  const navigate = useNavigate();
  usePageMeta({ title: 'Online practice', noindex: true });

  const [data, setData] = useState<PracticeData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<'none' | 'missing' | 'failed'>('none');
  const [answers, setAnswers] = useState<PracticeAnswers>({});
  const [result, setResult] = useState<PracticeSubmitResult | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const load = useCallback(() => {
    setLoading(true); setError('none');
    apiGetPractice(slug)
      .then(r => { setData(r.data); setAnswers({}); setResult(null); })
      .catch(e => setError(errStatus(e) === 404 ? 'missing' : 'failed'))
      .finally(() => setLoading(false));
  }, [slug]);
  useEffect(() => { load(); }, [load]);

  const answered = useMemo(
    () => Object.values(answers).filter(v => (typeof v === 'number' ? true : Array.isArray(v) ? v.some(x => x !== '') : String(v).trim() !== '')).length,
    [answers],
  );

  async function submit() {
    if (!data || submitting || answered === 0) return;
    setSubmitting(true); setSubmitError('');
    // Blank short answers are left out so they count as "not answered".
    const clean: PracticeAnswers = {};
    for (const [k, v] of Object.entries(answers)) {
      if (Array.isArray(v)) { if (v.some(x => x !== '')) clean[k] = v; }
      else if (typeof v === 'number' || String(v).trim() !== '') clean[k] = v;
    }
    try {
      const r = await apiSubmitPractice(slug, clean);
      setResult(r.data);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      // Refresh best score / attempts for owners.
      if (r.data.saved) apiGetPractice(slug).then(x => setData(x.data)).catch(() => { /* keep the old numbers */ });
    } catch {
      setSubmitError('Something went wrong. Please try again.');
    } finally { setSubmitting(false); }
  }

  const productLink = data ? `/product/${slug}` : '/';
  const preview = data?.access === 'preview';
  const resultById = useMemo(() => new Map((result?.results ?? []).map(r => [r.id, r])), [result]);

  return (
    <div className="bg-white min-h-full">
      <div className="sticky top-[var(--navbar-top,0px)] z-50"><BuyerNavbar /></div>
      <main className="max-w-[820px] mx-auto px-[5%] md:px-[4%] pt-4 md:pt-6 pb-16">
        <Breadcrumb className="mb-1" items={[{ label: 'Home', path: '/' }, ...(data ? [{ label: data.name, path: productLink }] : []), { label: 'Online practice' }]} />

        {loading ? (
          <div className="flex flex-col gap-4 mt-4" aria-busy="true">
            <SkeletonBox height={36} width="60%" rounded="8px" />
            <SkeletonBox height={56} rounded="12px" />
            <SkeletonBox height={150} rounded="12px" />
            <SkeletonBox height={150} rounded="12px" />
          </div>
        ) : error === 'missing' ? (
          <EmptyState icon={<ClipboardList size={22} />} title="No practice for this product" description="This product does not have practice questions." action={{ label: 'Back to the product', onClick: () => navigate(`/product/${slug}`) }} />
        ) : error === 'failed' || !data ? (
          <div role="alert" className="text-center py-16">
            <p className="text-[16px] font-bold text-carbon mb-2">Could not load the practice</p>
            <p className="text-[13px] text-slate mb-4">Please check your connection and try again.</p>
            <button type="button" onClick={load} className="min-h-[44px] px-6 rounded-lg bg-brand-royal text-white border-none text-[14px] font-semibold cursor-pointer">Retry</button>
          </div>
        ) : data.access === 'none' || data.questions.length === 0 ? (
          <EmptyState icon={<Lock size={22} />} title="This practice is not available to you" description="Buy this resource to unlock the practice questions." action={{ label: 'Back to the product', onClick: () => navigate(productLink) }} />
        ) : (
          <>
            <header className="mb-4 mt-2">
              <p className="text-[12px] font-bold tracking-[0.15em] uppercase text-brand-royal mb-1">Online practice</p>
              <h1 className="font-serif font-normal text-[26px] md:text-[32px] leading-[1.2] text-carbon m-0" dir="auto">{data.name}</h1>
            </header>

            {preview ? (
              <div role="status" className="rounded-xl border border-[#f1d98a] bg-[#fff6d6] px-4 py-3 mb-5 text-[13.5px] text-[#6b4a00]">
                <p className="font-bold m-0 flex items-center gap-2"><Lock size={14} /> Free preview</p>
                <p className="m-0 mt-1">{data.previewCount} <span>of</span> {data.total} <span>questions are free to try.</span> <span>Buy this resource to unlock all the questions.</span></p>
                <Link to={productLink} className="inline-flex min-h-[44px] items-center font-semibold text-brand-royal underline">Back to the product</Link>
              </div>
            ) : (
              <p className="text-[13px] text-slate mb-5 mt-0">
                {data.total} <span>questions</span>
                {data.attempts > 0 && <> · <span>Best score</span> {data.bestPercent ?? 0}% · <span>Attempts</span> {data.attempts}</>}
              </p>
            )}

            {result && (
              <section aria-live="polite" className="rounded-2xl border border-bone bg-cream/60 px-5 py-5 mb-6 text-center">
                <p className="text-[12px] font-bold uppercase tracking-[0.1em] text-slate m-0">Your score</p>
                <p className="font-serif text-[44px] leading-none text-carbon my-2" translate="no">{result.percent}%</p>
                <p className="text-[14px] text-graphite m-0">{result.correct} <span>of</span> {result.total} <span>correct</span></p>
                {result.access === 'preview' && (
                  <div className="mt-4">
                    <Link to={productLink} className="inline-flex min-h-[44px] items-center justify-center rounded-lg bg-brand-royal px-5 text-[14px] font-semibold text-white no-underline">Buy to unlock all questions</Link>
                  </div>
                )}
                <div className="mt-3">
                  <button type="button" onClick={() => { setAnswers({}); setResult(null); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                    className="min-h-[44px] px-5 rounded-lg border border-bone bg-white text-[14px] font-semibold text-carbon cursor-pointer hover:bg-cream">Try again</button>
                </div>
              </section>
            )}

            <ol className="list-none p-0 m-0 flex flex-col gap-4">
              {data.questions.map((q, i) => {
                const res = resultById.get(q.id);
                const val = answers[q.id];
                return (
                  <li key={q.id} className={`rounded-2xl border p-4 sm:p-5 ${res ? (res.correct ? 'border-[#a3d9b5] bg-[#f3fbf6]' : 'border-[#fecdd3] bg-[#fff8f9]') : 'border-bone bg-white'}`}>
                    <p className="text-[12px] font-bold text-slate m-0 mb-1"><span>Question</span> {i + 1}</p>
                    <p className="text-[15.5px] font-semibold text-carbon m-0 mb-3 whitespace-pre-wrap" dir="auto">{q.prompt}</p>

                    {q.type === 'mcq' ? (
                      <fieldset className="border-0 p-0 m-0 flex flex-col gap-2" disabled={!!result}>
                        <legend className="sr-only">Choose one answer</legend>
                        {(q.choices ?? []).map((c, ci) => {
                          const on = val === ci;
                          return (
                            <label key={ci} className={`flex items-center gap-3 min-h-[48px] px-3 py-2 rounded-xl border cursor-pointer transition-colors ${on ? 'border-brand-royal bg-[#eaf2f8]' : 'border-bone bg-white hover:bg-cream'} ${result ? 'cursor-default' : ''}`}>
                              <input type="radio" name={`q-${q.id}`} checked={on} onChange={() => setAnswers(a => ({ ...a, [q.id]: ci }))} className="size-5 shrink-0 accent-[#174771]" />
                              <span className="text-[14.5px] text-carbon" dir="auto">{c}</span>
                            </label>
                          );
                        })}
                      </fieldset>
                    ) : q.type === 'match' ? (
                      <MatchQuestion id={q.id} lefts={q.lefts ?? []} rights={q.rights ?? []} locked={!!result}
                        value={Array.isArray(val) ? val : []} onChange={v => setAnswers(a => ({ ...a, [q.id]: v }))} />
                    ) : q.type === 'order' ? (
                      <OrderQuestion items={Array.isArray(val) ? val : (q.items ?? [])} locked={!!result} onChange={v => setAnswers(a => ({ ...a, [q.id]: v }))} />
                    ) : (
                      <>
                        <label htmlFor={`q-${q.id}`} className="sr-only">Type your answer</label>
                        <input id={`q-${q.id}`} dir="auto" disabled={!!result} maxLength={200} value={typeof val === 'string' ? val : ''} placeholder="Type your answer"
                          onChange={e => setAnswers(a => ({ ...a, [q.id]: e.target.value }))}
                          className="w-full min-h-[48px] px-3 text-[14.5px] border border-bone rounded-xl text-carbon bg-white outline-none focus:border-brand-royal focus:ring-2 focus:ring-brand-royal/15 disabled:bg-cream" />
                      </>
                    )}

                    {res && (
                      <div className="mt-3 text-[13.5px]" role="status">
                        <p className={`m-0 flex items-center gap-1.5 font-bold ${res.correct ? 'text-success' : 'text-error'}`}>
                          {res.correct ? <CheckCircle2 size={16} /> : <XCircle size={16} />} {res.correct ? 'Correct' : 'Not quite'}
                        </p>
                        {!res.correct && res.correctPairs?.length ? (
                          <div className="m-0 mt-1 text-carbon"><p className="m-0 font-semibold">Correct matches:</p>
                            <ul className="m-0 mt-1 ps-5">{res.correctPairs.map(pr => <li key={pr.left} dir="auto">{pr.left} = {pr.right}</li>)}</ul></div>
                        ) : !res.correct && res.correctOrder?.length ? (
                          <div className="m-0 mt-1 text-carbon"><p className="m-0 font-semibold">Correct order:</p>
                            <ol className="m-0 mt-1 ps-5">{res.correctOrder.map(x => <li key={x} dir="auto">{x}</li>)}</ol></div>
                        ) : !res.correct && <p className="m-0 mt-1 text-carbon"><span className="font-semibold">Correct answer:</span> <span dir="auto">{res.correctAnswer}</span></p>}
                        {res.explanation && <p className="m-0 mt-1 text-graphite"><span className="font-semibold">Explanation:</span> <span dir="auto">{res.explanation}</span></p>}
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>

            {!result && (
              <div className="mt-6">
                {submitError && <p role="alert" className="text-[13px] text-error mb-2">{submitError}</p>}
                <button type="button" onClick={submit} disabled={answered === 0 || submitting}
                  className="w-full sm:w-auto min-h-[48px] px-8 rounded-xl bg-brand-royal text-white border-none text-[15px] font-semibold cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed">
                  {submitting ? '…' : 'Submit answers'}
                </button>
                {answered === 0 && <p className="text-[12.5px] text-slate mt-2 mb-0">Answer at least one question to submit.</p>}
              </div>
            )}
          </>
        )}
      </main>
      <Footer />
    </div>
  );
}

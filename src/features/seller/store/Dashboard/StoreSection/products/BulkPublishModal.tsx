import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Clock, Rocket } from 'lucide-react';
import { Modal } from '@/components/comman/ui/Modal';
import { Button } from '@/components/comman/ui';
import { ProgressBar } from '@/components/comman/ui/ProgressBar';
import { apiBulkPublish, apiDraftIds, type BulkPublishResult } from '@/api/services/product';

/** Drafts sent per request (the server checks each one exactly like its own Publish button). */
const BATCH = 25;

type Phase = 'confirm' | 'loading' | 'running' | 'done';
const empty = (): BulkPublishResult => ({ live: [], review: [], failed: [], skipped: [] });

/**
 * Publish many drafts at once. `ids` = the ticked products; `'all'` = every draft in the store (fetched when the seller
 * confirms). Each draft goes through the same checks as its own Publish button: those that pass go live (or to
 * Edudeen review where the store / category needs it); the rest stay drafts and are listed with the reason.
 */
export function BulkPublishModal({ storeId, ids, draftCount, onClose, onFinished }: {
  storeId: string;
  ids: string[] | 'all';
  /** For the "all" wording before the ids are fetched. */
  draftCount?: number;
  onClose: () => void;
  /** Called once publishing stopped (done or stopped), so the list reloads. */
  onFinished: () => void;
}) {
  const [phase, setPhase] = useState<Phase>('confirm');
  const [total, setTotal] = useState(ids === 'all' ? draftCount ?? 0 : ids.length);
  const [done, setDone] = useState(0);
  const [result, setResult] = useState<BulkPublishResult>(empty);
  const [error, setError] = useState('');
  const [more, setMore] = useState(false);
  const stopRef = useRef(false);
  const [stopping, setStopping] = useState(false);
  const [stopped, setStopped] = useState(false);

  async function run() {
    setError('');
    stopRef.current = false;
    setStopped(false);
    let list: string[] = ids === 'all' ? [] : ids;
    if (ids === 'all') {
      setPhase('loading');
      try {
        const r = await apiDraftIds(storeId);
        list = r.data.ids;
        setMore(r.data.more);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not load your drafts.');
        setPhase('confirm');
        return;
      }
    }
    setTotal(list.length);
    setDone(0);
    setResult(empty());
    setPhase('running');
    const acc = empty();
    for (let i = 0; i < list.length; i += BATCH) {
      if (stopRef.current) { setStopped(true); break; }
      const chunk = list.slice(i, i + BATCH);
      try {
        const r = await apiBulkPublish(chunk);
        acc.live.push(...r.data.live); acc.review.push(...r.data.review);
        acc.failed.push(...r.data.failed); acc.skipped.push(...r.data.skipped);
      } catch (e) {
        // A batch that fails as a whole (connection, session): its drafts are untouched; carry on with the next one.
        const reason = e instanceof Error ? e.message : 'Could not reach Edudeen. These stay drafts.';
        acc.failed.push(...chunk.map(id => ({ id, name: 'Product', reason })));
      }
      setDone(Math.min(list.length, i + chunk.length));
      setResult({ ...acc, live: [...acc.live], review: [...acc.review], failed: [...acc.failed], skipped: [...acc.skipped] });
    }
    setPhase('done');
    setStopping(false);
    onFinished();
  }

  const pct = total ? Math.round((done / total) * 100) : 0;
  const busy = phase === 'loading' || phase === 'running';
  const n = (k: number, one: string, many: string) => `${k.toLocaleString()} ${k === 1 ? one : many}`;
  const howMany = ids === 'all' ? (draftCount ? `all ${n(draftCount, 'draft', 'drafts')}` : 'all your drafts') : n(ids.length, 'product', 'products');

  const footer = phase === 'confirm' ? (
    <>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button icon={<Rocket size={14} />} onClick={() => { void run(); }}>Publish {howMany}</Button>
    </>
  ) : busy ? (
    <Button variant="outline" loading={stopping} onClick={() => { stopRef.current = true; setStopping(true); }} disabled={phase === 'loading'}>
      Stop
    </Button>
  ) : (
    <Button onClick={onClose}>Done</Button>
  );

  return (
    <Modal title="Publish drafts" onClose={busy ? () => {} : onClose} footer={footer} width={520} mobileSheet>
      {phase === 'confirm' && (
        <div className="flex flex-col gap-3 text-[13.5px] text-charcoal">
          <p className="m-0">Publish {howMany}?</p>
          <ul className="m-0 ps-5 list-disc flex flex-col gap-1.5 text-[13px] text-graphite">
            <li>Each draft gets the same checks as its own <strong>Publish</strong> button (photo, class range, card style, description…).</li>
            <li>Those that pass go live, or go to Edudeen for a quick review first where your store or category needs it.</li>
            <li>Those that are not ready stay drafts. You get a list of what to fix.</li>
          </ul>
          {error && <p role="alert" className="m-0 flex items-start gap-2 rounded-lg bg-error-bg border border-error-border px-3 py-2 text-[13px] text-error"><AlertTriangle size={15} className="shrink-0 mt-px" /><span>{error}</span></p>}
        </div>
      )}

      {phase === 'loading' && <p className="m-0 text-[13px] text-slate">Finding your drafts…</p>}

      {(phase === 'running' || phase === 'done') && (
        <div className="flex flex-col gap-3">
          <div>
            <div className="flex items-center justify-between text-[12.5px] text-slate mb-1.5">
              <span>{phase === 'done' ? (stopped ? 'Stopped' : 'Finished') : 'Publishing…'}</span>
              <span>{done.toLocaleString()} of {total.toLocaleString()}</span>
            </div>
            <ProgressBar value={pct} color={phase === 'done' ? 'green' : 'blue'} />
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <Tally icon={<CheckCircle2 size={15} className="text-success" />} label="Live now" value={result.live.length} />
            <Tally icon={<Clock size={15} className="text-info" />} label="Sent for review" value={result.review.length} />
            <Tally icon={<AlertTriangle size={15} className="text-warning-text" />} label="Need changes" value={result.failed.length} />
          </div>
          {phase === 'done' && result.review.length > 0 && (
            <p className="m-0 text-[12.5px] text-slate">Products in review go live as soon as Edudeen approves them (usually within a day). You will get a notification for each one.</p>
          )}
          {phase === 'done' && more && (
            <p className="m-0 text-[12.5px] text-slate">You have more drafts than one run handles. Press "Publish all drafts" again for the rest.</p>
          )}
          {phase === 'done' && result.failed.length > 0 && (
            <div>
              <p className="m-0 mb-1.5 text-[13px] font-semibold text-carbon">Still drafts: fix these, then publish again</p>
              <ul className="list-none m-0 p-0 flex flex-col gap-1.5 max-h-[260px] overflow-auto">
                {result.failed.map(f => (
                  <li key={f.id} className="flex items-start gap-2 rounded-lg border border-bone bg-cream/60 px-3 py-2 text-[12.5px]">
                    <span className="flex-1 min-w-0">
                      <span className="block font-semibold text-charcoal truncate">{f.name}</span>
                      <span className="block text-slate">{f.reason}</span>
                    </span>
                    <Link to={`/store/${storeId}/products/edit/${f.id}`} onClick={onClose} className="shrink-0 font-semibold text-brand-royal no-underline hover:underline">Fix</Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

function Tally({ icon, label, value }: { icon: React.ReactNode; label: string; value: number }) {
  return (
    <div className="rounded-lg border border-bone bg-white px-2 py-2.5">
      <div className="flex items-center justify-center gap-1.5 text-[18px] font-bold text-carbon">{icon}{value.toLocaleString()}</div>
      <div className="text-[11.5px] text-slate mt-0.5">{label}</div>
    </div>
  );
}

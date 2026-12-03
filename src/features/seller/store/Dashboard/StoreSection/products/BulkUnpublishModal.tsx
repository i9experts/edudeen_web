import { useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, EyeOff, MinusCircle } from 'lucide-react';
import { Modal } from '@/components/comman/ui/Modal';
import { Button } from '@/components/comman/ui';
import { ProgressBar } from '@/components/comman/ui/ProgressBar';
import { apiBulkUnpublish, apiLiveIds, type BulkUnpublishResult } from '@/api/services/product';

/** Products sent per request (the server limit for bulk changes). */
const BATCH = 100;

type Phase = 'confirm' | 'loading' | 'running' | 'done';
const empty = (): BulkUnpublishResult => ({ unpublished: [], skipped: [], changedMeanwhile: 0 });

/**
 * Take many products off the shop at once: they go back to drafts. `ids` = the ticked products; `'all'` = every live
 * product in the store (fetched when the seller confirms, and only after they tick the "I understand" box).
 * Buyers who already bought keep their downloads and courses. Publishing again later skips Edudeen review for
 * products Edudeen already approved.
 */
export function BulkUnpublishModal({ storeId, ids, liveCount, onClose, onFinished }: {
  storeId: string;
  ids: string[] | 'all';
  /** For the "all" wording before the ids are fetched. */
  liveCount?: number;
  onClose: () => void;
  /** Called once unpublishing stopped (done or stopped), so the list reloads. */
  onFinished: () => void;
}) {
  const all = ids === 'all';
  const [phase, setPhase] = useState<Phase>('confirm');
  const [total, setTotal] = useState(all ? liveCount ?? 0 : ids.length);
  const [done, setDone] = useState(0);
  const [result, setResult] = useState<BulkUnpublishResult>(empty);
  const [failed, setFailed] = useState(0);
  const [error, setError] = useState('');
  const [more, setMore] = useState(false);
  const [understood, setUnderstood] = useState(false);
  const stopRef = useRef(false);
  const [stopping, setStopping] = useState(false);
  const [stopped, setStopped] = useState(false);

  async function run() {
    setError('');
    stopRef.current = false;
    setStopped(false);
    let list: string[] = all ? [] : ids;
    if (all) {
      setPhase('loading');
      try {
        const r = await apiLiveIds(storeId);
        list = r.data.ids;
        setMore(r.data.more);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Could not load your live products.');
        setPhase('confirm');
        return;
      }
    }
    setTotal(list.length);
    setDone(0);
    setFailed(0);
    setResult(empty());
    setPhase('running');
    const acc = empty();
    let lost = 0;
    let firstError = '';
    for (let i = 0; i < list.length; i += BATCH) {
      if (stopRef.current) { setStopped(true); break; }
      const chunk = list.slice(i, i + BATCH);
      try {
        const r = await apiBulkUnpublish(chunk);
        acc.unpublished.push(...r.data.unpublished);
        acc.skipped.push(...r.data.skipped);
        acc.changedMeanwhile += r.data.changedMeanwhile ?? 0;
      } catch (e) {
        // A batch that fails as a whole (connection, session): those products are untouched and stay on the shop.
        lost += chunk.length;
        firstError ||= e instanceof Error ? e.message : 'Could not reach Edudeen.';
      }
      setDone(Math.min(list.length, i + chunk.length));
      setFailed(lost);
      setResult({ ...acc, unpublished: [...acc.unpublished], skipped: [...acc.skipped] });
    }
    if (firstError) setError(firstError);
    setPhase('done');
    setStopping(false);
    onFinished();
  }

  const pct = total ? Math.round((done / total) * 100) : 0;
  const busy = phase === 'loading' || phase === 'running';
  const n = (k: number, one: string, many: string) => `${k.toLocaleString()} ${k === 1 ? one : many}`;
  const howMany = all
    ? (liveCount ? `all ${n(liveCount, 'live product', 'live products')}` : 'all your live products')
    : n(ids.length, 'product', 'products');

  const footer = phase === 'confirm' ? (
    <>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button variant="danger" icon={<EyeOff size={14} />} disabled={all && !understood} onClick={() => { void run(); }}>Unpublish {howMany}</Button>
    </>
  ) : busy ? (
    <Button variant="outline" loading={stopping} onClick={() => { stopRef.current = true; setStopping(true); }} disabled={phase === 'loading'}>
      Stop
    </Button>
  ) : (
    <Button onClick={onClose}>Done</Button>
  );

  return (
    <Modal title="Unpublish products" onClose={busy ? () => {} : onClose} footer={footer} width={520} mobileSheet>
      {phase === 'confirm' && (
        <div className="flex flex-col gap-3 text-[13.5px] text-charcoal">
          <p className="m-0">Unpublish {howMany}?</p>
          <ul className="m-0 ps-5 list-disc flex flex-col gap-1.5 text-[13px] text-graphite">
            <li>They come off your shop straight away and move to <strong>Drafts</strong>. Buyers can no longer find or buy them.</li>
            <li>Nothing is deleted. Photos, files, prices and stock stay as they are.</li>
            <li>Buyers who already bought keep their downloads and courses.</li>
            <li>Publish them again any time. Products Edudeen already approved go live without a new review.</li>
          </ul>
          {all && (
            <label className="flex items-start gap-2 rounded-lg border border-warning-border bg-warning-bg px-3 py-2 text-[13px] text-charcoal cursor-pointer">
              <input type="checkbox" className="mt-0.5" checked={understood} onChange={e => setUnderstood(e.target.checked)} />
              <span>I understand my shop will show no products until I publish them again.</span>
            </label>
          )}
          {error && <p role="alert" className="m-0 flex items-start gap-2 rounded-lg bg-error-bg border border-error-border px-3 py-2 text-[13px] text-error"><AlertTriangle size={15} className="shrink-0 mt-px" /><span>{error}</span></p>}
        </div>
      )}

      {phase === 'loading' && <p className="m-0 text-[13px] text-slate">Finding your live products…</p>}

      {(phase === 'running' || phase === 'done') && (
        <div className="flex flex-col gap-3">
          <div>
            <div className="flex items-center justify-between text-[12.5px] text-slate mb-1.5">
              <span>{phase === 'done' ? (stopped ? 'Stopped' : 'Finished') : 'Unpublishing…'}</span>
              <span>{done.toLocaleString()} of {total.toLocaleString()}</span>
            </div>
            <ProgressBar value={pct} color={phase === 'done' ? 'green' : 'blue'} />
          </div>
          <div className="grid grid-cols-2 gap-2 text-center">
            <Tally icon={<CheckCircle2 size={15} className="text-success" />} label="Moved to drafts" value={result.unpublished.length} />
            <Tally icon={<MinusCircle size={15} className="text-slate" />} label="Skipped" value={result.skipped.length + failed} />
          </div>
          {phase === 'done' && result.unpublished.length > 0 && (
            <p className="m-0 text-[12.5px] text-slate">To put them back on your shop, open the Draft tab, tick them and press Publish.</p>
          )}
          {phase === 'done' && more && (
            <p className="m-0 text-[12.5px] text-slate">You have more live products than one run handles. Press "Unpublish all live" again for the rest.</p>
          )}
          {phase === 'done' && failed > 0 && (
            <p role="alert" className="m-0 flex items-start gap-2 rounded-lg bg-error-bg border border-error-border px-3 py-2 text-[12.5px] text-error">
              <AlertTriangle size={15} className="shrink-0 mt-px" />
              <span>{n(failed, 'product was', 'products were')} not changed and are still on your shop{error ? ` (${error})` : ''}. Try again.</span>
            </p>
          )}
          {phase === 'done' && result.skipped.length > 0 && (
            <div>
              <p className="m-0 mb-1.5 text-[13px] font-semibold text-carbon">Skipped</p>
              <ul className="list-none m-0 p-0 flex flex-col gap-1.5 max-h-[220px] overflow-auto">
                {result.skipped.map(s => (
                  <li key={s.id} className="rounded-lg border border-bone bg-cream/60 px-3 py-2 text-[12.5px]">
                    <span className="block font-semibold text-charcoal truncate">{s.name}</span>
                    <span className="block text-slate">{s.reason}</span>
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

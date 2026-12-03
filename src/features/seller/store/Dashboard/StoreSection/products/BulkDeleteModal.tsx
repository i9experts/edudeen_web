import { useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, MinusCircle, Trash2 } from 'lucide-react';
import { Modal } from '@/components/comman/ui/Modal';
import { Button, Input } from '@/components/comman/ui';
import { ProgressBar } from '@/components/comman/ui/ProgressBar';
import { apiBulkDelete, apiDraftIds, type BulkDeleteResult } from '@/api/services/product';

/** Products sent per request (the server limit for bulk changes). */
const BATCH = 100;
/** Typed to confirm deleting every draft at once. */
const CONFIRM_WORD = 'DELETE';

type Phase = 'confirm' | 'loading' | 'running' | 'done';
const empty = (): BulkDeleteResult => ({ deleted: [], skipped: [] });

/**
 * Delete many products at once (the same soft delete as each product's own Delete). `ids` = the ticked products;
 * `'drafts'` = every draft in the store, fetched on confirm and only after the seller types DELETE.
 * Orders, downloads and courses that buyers already bought keep working.
 */
export function BulkDeleteModal({ storeId, ids, draftCount, onClose, onFinished, onUnpublishInstead }: {
  storeId: string;
  ids: string[] | 'drafts';
  /** For the "all drafts" wording before the ids are fetched. */
  draftCount?: number;
  onClose: () => void;
  /** Called once deleting stopped (done or stopped), so the list reloads. */
  onFinished: () => void;
  /** Offered for ticked products: hide them instead of deleting. */
  onUnpublishInstead?: () => void;
}) {
  const drafts = ids === 'drafts';
  const [phase, setPhase] = useState<Phase>('confirm');
  const [total, setTotal] = useState(drafts ? draftCount ?? 0 : ids.length);
  const [done, setDone] = useState(0);
  const [result, setResult] = useState<BulkDeleteResult>(empty);
  const [failed, setFailed] = useState(0);
  const [error, setError] = useState('');
  const [more, setMore] = useState(false);
  const [typed, setTyped] = useState('');
  const stopRef = useRef(false);
  const [stopping, setStopping] = useState(false);
  const [stopped, setStopped] = useState(false);

  async function run() {
    setError('');
    stopRef.current = false;
    setStopped(false);
    let list: string[] = drafts ? [] : ids;
    if (drafts) {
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
        const r = await apiBulkDelete(chunk);
        acc.deleted.push(...r.data.deleted);
        acc.skipped.push(...r.data.skipped);
      } catch (e) {
        // A batch that fails as a whole (connection, session): those products are untouched.
        lost += chunk.length;
        firstError ||= e instanceof Error ? e.message : 'Could not reach Edudeen.';
      }
      setDone(Math.min(list.length, i + chunk.length));
      setFailed(lost);
      setResult({ deleted: [...acc.deleted], skipped: [...acc.skipped] });
    }
    if (firstError) setError(firstError);
    setPhase('done');
    setStopping(false);
    onFinished();
  }

  const pct = total ? Math.round((done / total) * 100) : 0;
  const busy = phase === 'loading' || phase === 'running';
  const n = (k: number, one: string, many: string) => `${k.toLocaleString()} ${k === 1 ? one : many}`;
  const howMany = drafts
    ? (draftCount ? `all ${n(draftCount, 'draft', 'drafts')}` : 'all your drafts')
    : n(ids.length, 'product', 'products');
  const confirmed = !drafts || typed.trim().toUpperCase() === CONFIRM_WORD;

  const footer = phase === 'confirm' ? (
    <>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button variant="danger" icon={<Trash2 size={14} />} disabled={!confirmed} onClick={() => { void run(); }}>Delete {howMany}</Button>
    </>
  ) : busy ? (
    <Button variant="outline" loading={stopping} onClick={() => { stopRef.current = true; setStopping(true); }} disabled={phase === 'loading'}>
      Stop
    </Button>
  ) : (
    <Button onClick={onClose}>Done</Button>
  );

  return (
    <Modal title={drafts ? 'Delete drafts' : 'Delete products'} onClose={busy ? () => {} : onClose} footer={footer} width={520} mobileSheet>
      {phase === 'confirm' && (
        <div className="flex flex-col gap-3 text-[13.5px] text-charcoal">
          <p className="m-0">Delete {howMany}?</p>
          <ul className="m-0 ps-5 list-disc flex flex-col gap-1.5 text-[13px] text-graphite">
            <li>They are removed from your store and the marketplace, with their photos, files and prices. <strong>You cannot undo this.</strong></li>
            <li>Orders, downloads and courses that buyers already bought keep working.</li>
            {!drafts && <li>Only want them off your shop for now? Unpublish them instead: they move to Drafts and you can publish them again later.</li>}
          </ul>
          {drafts && (
            <Input
              label={`Type ${CONFIRM_WORD} to confirm`}
              value={typed}
              onChange={e => setTyped(e.target.value)}
              autoComplete="off"
              placeholder={CONFIRM_WORD}
            />
          )}
          {error && <p role="alert" className="m-0 flex items-start gap-2 rounded-lg bg-error-bg border border-error-border px-3 py-2 text-[13px] text-error"><AlertTriangle size={15} className="shrink-0 mt-px" /><span>{error}</span></p>}
          {!drafts && onUnpublishInstead && (
            <button type="button" onClick={onUnpublishInstead} className="self-start p-0 bg-transparent border-0 text-[13px] font-semibold text-brand-royal cursor-pointer hover:underline">
              Unpublish instead
            </button>
          )}
        </div>
      )}

      {phase === 'loading' && <p className="m-0 text-[13px] text-slate">Finding your drafts…</p>}

      {(phase === 'running' || phase === 'done') && (
        <div className="flex flex-col gap-3">
          <div>
            <div className="flex items-center justify-between text-[12.5px] text-slate mb-1.5">
              <span>{phase === 'done' ? (stopped ? 'Stopped' : 'Finished') : 'Deleting…'}</span>
              <span>{done.toLocaleString()} of {total.toLocaleString()}</span>
            </div>
            <ProgressBar value={pct} color={phase === 'done' ? 'green' : 'blue'} />
          </div>
          <div className="grid grid-cols-2 gap-2 text-center">
            <Tally icon={<CheckCircle2 size={15} className="text-success" />} label="Deleted" value={result.deleted.length} />
            <Tally icon={<MinusCircle size={15} className="text-slate" />} label="Skipped" value={result.skipped.length + failed} />
          </div>
          {phase === 'done' && more && (
            <p className="m-0 text-[12.5px] text-slate">You have more drafts than one run handles. Press "Delete all drafts" again for the rest.</p>
          )}
          {phase === 'done' && failed > 0 && (
            <p role="alert" className="m-0 flex items-start gap-2 rounded-lg bg-error-bg border border-error-border px-3 py-2 text-[12.5px] text-error">
              <AlertTriangle size={15} className="shrink-0 mt-px" />
              <span>{n(failed, 'product was', 'products were')} not deleted{error ? ` (${error})` : ''}. Try again.</span>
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

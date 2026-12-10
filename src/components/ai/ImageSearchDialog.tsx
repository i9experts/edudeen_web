import { useCallback, useEffect, useRef, useState, type DragEvent, type KeyboardEvent } from 'react';
import { Camera, ClipboardPaste, ImagePlus, Loader2, ShieldCheck, Upload } from 'lucide-react';
import { clsx } from 'clsx';
import { Modal } from '@/components/comman/ui/Modal';
import { useT } from '@/contexts/languageCtx';
import { shrinkPhoto } from '@/utils/imageSearchPhoto';

const MAX_BYTES = 15 * 1024 * 1024;

/** An image out of a drop / paste payload: a real file first, else an image address dragged from another page. */
async function imageFrom(dt: DataTransfer | null): Promise<File | null> {
  if (!dt) return null;
  const file = Array.from(dt.files ?? []).find((f) => f.type.startsWith('image/'));
  if (file) return file;
  const item = Array.from(dt.items ?? []).find((i) => i.kind === 'file' && i.type.startsWith('image/'));
  const asFile = item?.getAsFile();
  if (asFile) return asFile;
  const url = dt.getData('text/uri-list') || dt.getData('text/plain');
  if (/^https?:\/\/\S+$/i.test(url.trim())) {
    const res = await fetch(url.trim());
    const blob = await res.blob();
    if (blob.type.startsWith('image/')) return new File([blob], 'photo', { type: blob.type });
  }
  return dt.files?.[0] ?? null; // a non-image file: handed on so the dialog can say "that is not an image"
}

/**
 * Search-by-photo dialog: drag & drop, paste (Ctrl/Cmd+V or the Paste button), upload, and on phones "Take a photo".
 * The picked photo is shrunk in the browser and handed to `onPhoto`; nothing is uploaded from here.
 */
export function ImageSearchDialog({ onClose, onPhoto }: { onClose: () => void; onPhoto: (photo: Blob) => void }) {
  const t = useT();
  const fileInput = useRef<HTMLInputElement>(null);
  const cameraInput = useRef<HTMLInputElement>(null);
  const depth = useRef(0); // dragenter/leave fire for every child element
  const [dragging, setDragging] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [hasTouch] = useState(() => typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches);
  const canReadClipboard = typeof navigator !== 'undefined' && typeof navigator.clipboard?.read === 'function';

  const handle = useCallback(async (file: File | null) => {
    if (!file) { setError(t('Please choose a photo.')); return; }
    if (!file.type.startsWith('image/')) { setError(t('That is not an image. Please choose a JPG, PNG or WebP photo.')); return; }
    if (file.size > MAX_BYTES) { setError(t('That photo is too large (maximum 15 MB).')); return; }
    setBusy(true); setError('');
    try {
      onPhoto(await shrinkPhoto(file));
    } catch (e) {
      setError(e instanceof Error ? t(e.message) : t('We could not open this photo. Try another one.'));
      setBusy(false);
    }
  }, [onPhoto, t]);

  // Ctrl/Cmd+V anywhere while the dialog is open, and keep a stray drop outside the zone from navigating away to the image.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const f = Array.from(e.clipboardData?.files ?? []).find((x) => x.type.startsWith('image/'))
        ?? Array.from(e.clipboardData?.items ?? []).find((i) => i.kind === 'file' && i.type.startsWith('image/'))?.getAsFile();
      if (!f) return; // plain text paste: leave it alone
      e.preventDefault();
      void handle(f);
    };
    const stop = (e: Event) => e.preventDefault();
    document.addEventListener('paste', onPaste);
    window.addEventListener('dragover', stop);
    window.addEventListener('drop', stop);
    return () => { document.removeEventListener('paste', onPaste); window.removeEventListener('dragover', stop); window.removeEventListener('drop', stop); };
  }, [handle]);

  const onDrop = async (e: DragEvent) => {
    e.preventDefault(); depth.current = 0; setDragging(false);
    if (busy) return;
    try { await handle(await imageFrom(e.dataTransfer)); }
    catch { setError(t('We could not read that image. Save it to your device and upload it instead.')); }
  };

  const pasteButton = async () => {
    setError('');
    try {
      const items = await navigator.clipboard.read();
      for (const item of items) {
        const type = item.types.find((x) => x.startsWith('image/'));
        if (type) { const blob = await item.getType(type); await handle(new File([blob], 'pasted', { type })); return; }
      }
      setError(t('There is no image on your clipboard. Copy a photo first, then paste.'));
    } catch {
      setError(t('Your browser blocked clipboard access. Press Ctrl+V (⌘V on Mac) to paste instead.'));
    }
  };

  const openPicker = () => { if (!busy) fileInput.current?.click(); };
  const onZoneKey = (e: KeyboardEvent) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPicker(); } };
  const picked = (e: { target: HTMLInputElement }) => { const f = e.target.files?.[0] ?? null; e.target.value = ''; if (f) void handle(f); };

  return (
    <Modal title={t('Search by photo')} onClose={onClose} width={560} mobileSheet>
      <p className="text-[13px] text-slate m-0 mb-4">{t('Add a photo of a book, worksheet or learning toy and we will show the closest matches first.')}</p>

      <div
        role="button" tabIndex={0} aria-busy={busy} aria-label={t('Drop a photo here, or press Enter to choose one')}
        onClick={openPicker} onKeyDown={onZoneKey}
        onDragEnter={(e) => { e.preventDefault(); depth.current += 1; setDragging(true); }}
        onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; }}
        onDragLeave={() => { depth.current = Math.max(0, depth.current - 1); if (depth.current === 0) setDragging(false); }}
        onDrop={(e) => void onDrop(e)}
        className={clsx(
          'rounded-2xl border-2 border-dashed px-4 py-8 sm:py-10 text-center transition-colors outline-none',
          'focus-visible:ring-2 focus-visible:ring-brand-royal focus-visible:ring-offset-2',
          busy ? 'cursor-progress border-bone bg-cream' : 'cursor-pointer',
          dragging ? 'border-brand-royal bg-sky-50' : !busy && 'border-bone bg-cream/60 hover:border-brand-royal hover:bg-sky-50/60',
        )}
      >
        <div className={clsx('mx-auto mb-3 w-14 h-14 rounded-full flex items-center justify-center', dragging ? 'bg-brand-royal text-white' : 'bg-white text-brand-royal shadow-sm')}>
          {busy ? <Loader2 size={24} className="animate-spin" /> : <ImagePlus size={24} />}
        </div>
        <p className="m-0 text-[15px] font-semibold text-carbon">
          {busy ? t('Preparing your photo…') : dragging ? t('Drop your photo to search') : t('Drag & drop a photo here')}
        </p>
        {!busy && <p className="m-0 mt-1 text-[12px] text-slate">{t('or choose one using the buttons below · JPG, PNG or WebP')}</p>}
      </div>

      <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-2">
        <button type="button" disabled={busy} onClick={openPicker}
          className="inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-full bg-[#174771] text-white text-[13px] font-semibold border-0 cursor-pointer hover:bg-[#0F3354] transition-colors disabled:opacity-60 disabled:cursor-not-allowed">
          <Upload size={15} /> {t('Upload a photo')}
        </button>
        {hasTouch ? (
          <button type="button" disabled={busy} onClick={() => cameraInput.current?.click()}
            className="inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-full border border-bone bg-white text-charcoal text-[13px] font-semibold cursor-pointer hover:bg-cream disabled:opacity-60 disabled:cursor-not-allowed">
            <Camera size={15} /> {t('Take a photo')}
          </button>
        ) : canReadClipboard ? (
          <button type="button" disabled={busy} onClick={() => void pasteButton()}
            className="inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-full border border-bone bg-white text-charcoal text-[13px] font-semibold cursor-pointer hover:bg-cream disabled:opacity-60 disabled:cursor-not-allowed">
            <ClipboardPaste size={15} /> {t('Paste from clipboard')}
          </button>
        ) : null}
      </div>
      {hasTouch && canReadClipboard && (
        <button type="button" disabled={busy} onClick={() => void pasteButton()}
          className="mt-2 w-full inline-flex items-center justify-center gap-2 min-h-11 px-4 rounded-full border border-bone bg-white text-charcoal text-[13px] font-semibold cursor-pointer hover:bg-cream disabled:opacity-60">
          <ClipboardPaste size={15} /> {t('Paste from clipboard')}
        </button>
      )}

      {!hasTouch && <p className="m-0 mt-3 text-center text-[12px] text-slate">{t('Tip: copy any picture and press Ctrl+V (⌘V on Mac) right here.')}</p>}

      <div aria-live="polite">
        {error && <p role="alert" className="m-0 mt-3 text-[12px] text-error bg-red-50 rounded-lg px-3 py-2">{error}</p>}
      </div>

      <p className="m-0 mt-4 flex items-start gap-2 text-[11px] text-slate leading-snug">
        <ShieldCheck size={14} className="shrink-0 mt-px text-brand-royal" />
        <span>{t('Your photo is only used to find similar products. It is not saved.')}</span>
      </p>

      <input ref={fileInput} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={picked} />
      <input ref={cameraInput} type="file" accept="image/*" capture="environment" className="sr-only" tabIndex={-1} aria-hidden onChange={picked} />
    </Modal>
  );
}

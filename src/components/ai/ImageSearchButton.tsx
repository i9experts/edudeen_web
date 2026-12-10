import { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera } from 'lucide-react';
import { clsx } from 'clsx';
import { useLanguage } from '@/contexts/languageCtx';
import { useAiFeatures } from '@/hooks/useAiFeatures';
import { setPendingPhoto, shrinkPhoto } from '@/utils/imageSearchPhoto';

/**
 * Camera button for the buyer search box: take or pick a photo, it is shrunk in the browser and the results page
 * sends it to OUR API (Claude runs server-side; no key ever reaches the browser). Hidden unless the server has AI
 * configured and the admin has not switched `image_search` off.
 */
export function ImageSearchButton({ className, onPicked }: { className?: string; onPicked?: () => void }) {
  const { t } = useLanguage();
  const { enabled } = useAiFeatures();
  const navigate = useNavigate();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (!enabled('image_search')) return null;

  const label = t('Search by photo');
  const onFile = async (file?: File | null) => {
    if (!file) return;
    setBusy(true); setError('');
    try {
      setPendingPhoto(await shrinkPhoto(file));
      onPicked?.();
      navigate('/image-search');
    } catch (e) {
      setError(e instanceof Error ? e.message : t('We could not open this photo. Try another one.'));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  };

  return (
    <span className="relative inline-flex shrink-0">
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={busy}
        aria-label={label}
        title={label}
        className={clsx('w-10 h-10 flex items-center justify-center rounded-full border-none cursor-pointer transition-colors bg-transparent text-slate hover:text-charcoal hover:bg-cream disabled:opacity-60', className)}
      >
        <Camera size={16} />
      </button>
      <input ref={input} type="file" accept="image/*" className="sr-only" tabIndex={-1} aria-hidden onChange={(e) => void onFile(e.target.files?.[0])} />
      {error && <span role="alert" className="absolute top-full end-0 mt-1 z-40 w-56 rounded-md bg-white border border-bone shadow-card-hover px-3 py-2 text-[12px] text-graphite">{error}</span>}
    </span>
  );
}

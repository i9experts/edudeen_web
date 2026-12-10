import { lazy, Suspense, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { Camera } from 'lucide-react';
import { clsx } from 'clsx';
import { useLanguage } from '@/contexts/languageCtx';
import { useAiFeatures } from '@/hooks/useAiFeatures';
import { IMAGE_SEARCH_PHOTO_EVENT, setPendingPhoto } from '@/utils/imageSearchPhoto';

const ImageSearchDialog = lazy(() => import('./ImageSearchDialog').then((m) => ({ default: m.ImageSearchDialog })));

/**
 * Camera button for the buyer search box. It opens a dialog (drag & drop, paste, upload, take a photo); the photo is shrunk in
 * the browser and the results page sends it to OUR API (Claude runs server-side; no key ever reaches the browser). Hidden
 * unless the server has AI configured and the admin has not switched `image_search` off.
 */
export function ImageSearchButton({ className, onPicked }: { className?: string; onPicked?: () => void }) {
  const { t } = useLanguage();
  const { enabled } = useAiFeatures();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  if (!enabled('image_search')) return null;

  const label = t('Search by photo');
  const onPhoto = (photo: Blob) => {
    setPendingPhoto(photo);
    setOpen(false);
    onPicked?.();
    navigate('/image-search');
    window.dispatchEvent(new Event(IMAGE_SEARCH_PHOTO_EVENT)); // already on the results page: it does not remount, so tell it
  };

  return (
    <span className="relative inline-flex shrink-0">
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={label}
        aria-haspopup="dialog"
        title={label}
        className={clsx('w-10 h-10 flex items-center justify-center rounded-full border-none cursor-pointer transition-colors bg-transparent text-slate hover:text-charcoal hover:bg-cream', className)}
      >
        <Camera size={16} />
      </button>
      {/* Portal: the header has blur / overflow rules that would trap a position:fixed dialog (it broke on phones). */}
      {open && createPortal(<Suspense fallback={null}><ImageSearchDialog onClose={() => setOpen(false)} onPhoto={onPhoto} /></Suspense>, document.body)}
    </span>
  );
}

import { useOnlineStatus } from '@/hooks/useOnlineStatus';

/** Slim bar shown while the device has no internet: the page is a saved copy and buying is paused. */
export function OfflineBanner() {
  const online = useOnlineStatus();
  if (online) return null;
  return (
    <div role="status" className="fixed top-0 inset-x-0 z-[9998] bg-amber-100 text-amber-900 text-[12.5px] text-center px-3 py-1.5 border-b border-amber-200">
      You're offline. Showing saved items, prices may be out of date.
    </div>
  );
}

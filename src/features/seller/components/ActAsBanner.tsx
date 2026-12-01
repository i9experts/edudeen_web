import { useEffect, useState } from 'react';
import { ShieldAlert } from 'lucide-react';
import client from '@/api/client';
import { endActAsSession, getActAsSession } from '@/utils/authCookie';
import { storeColor, storeFaviconDataUrl, storeInitials } from '@/utils/storeIdentity';

/** Shown on every seller page while an admin manages this store, or a store team member works in it (store-locked session, this tab only). */
export function ActAsBanner() {
  const [session] = useState(getActAsSession);
  const [left, setLeft] = useState(() => (session ? Math.max(0, session.expiresAt - Date.now()) : 0));
  const [leaving, setLeaving] = useState(false);
  const member = session?.kind === 'collaborator';
  const home = member ? '/' : '/admin';

  useEffect(() => {
    if (!session) return;
    const t = window.setInterval(() => {
      const ms = session.expiresAt - Date.now();
      setLeft(Math.max(0, ms));
      if (ms <= 0) { endActAsSession(); window.location.assign(home); }
    }, 15_000);
    return () => window.clearInterval(t);
  }, [session, home]);

  // This tab's store, everywhere the browser shows the tab: its initials on its colour as the tab icon, and its
  // name in the title (pages that set their own title add it via usePageTitle).
  useEffect(() => {
    if (!session) return;
    const link = document.querySelector<HTMLLinkElement>('link[rel~="icon"]');
    const icon = storeFaviconDataUrl(storeInitials(session.storeName), storeColor(session.storeId));
    const prevHref = link?.href ?? null;
    if (link && icon) link.href = icon;
    if (!document.title.includes(session.storeName)) document.title = `${session.storeName} | Edudeen`;
    return () => { if (link && prevHref) link.href = prevHref; };
  }, [session]);

  if (!session) return null;
  const color = storeColor(session.storeId);

  async function exit() {
    if (leaving) return;
    setLeaving(true);
    // Best effort: revoke the token on the server too, then drop it from this tab and go back.
    try { await client.post('/api/auth/logout', {}); } catch { /* the token expires on its own */ }
    endActAsSession();
    window.location.assign(home);
  }

  const minutes = Math.ceil(left / 60_000);
  return (
    <div
      role="status"
      // Each store has its own colour (the same every time), so two store tabs never look alike.
      style={{ background: color.tint, borderColor: color.border, color: color.text, boxShadow: `inset 4px 0 0 ${color.solid}` }}
      className="shrink-0 border-b px-4 py-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12.5px]"
    >
      <span
        aria-hidden="true"
        style={{ background: color.solid }}
        className="shrink-0 inline-flex items-center justify-center min-w-[26px] h-[22px] px-1 rounded-md text-white text-[11px] font-bold tracking-wide"
      >
        {storeInitials(session.storeName)}
      </span>
      <ShieldAlert size={15} className="shrink-0" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        {member ? (
          <>You are working in <strong>{session.storeName}</strong> as <strong>{session.roleName ?? 'a team member'}</strong>. Every change is recorded. </>
        ) : (
          <>You are managing <strong>{session.storeName}</strong> as Edudeen admin. Every change is recorded. Payouts, plan billing and account settings are locked. </>
        )}
        <span className="whitespace-nowrap">({minutes} min left)</span>
      </span>
      <button type="button" onClick={exit} disabled={leaving} style={{ background: color.text }} className="rounded-md text-white px-3 py-1.5 text-[12px] font-semibold disabled:opacity-60 min-h-[32px]">
        {leaving ? 'Exiting…' : 'Exit'}
      </button>
    </div>
  );
}

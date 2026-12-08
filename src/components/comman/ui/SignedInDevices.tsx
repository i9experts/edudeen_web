import { useCallback, useEffect, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { Loader2, Monitor } from 'lucide-react';
import { apiListSessions, apiLogoutOtherDevices, apiRevokeSession, type SignedInDevice } from '@/api/services/users';
import { localeDateTime } from '@/utils/localeTime';

/** "Where you're signed in": the devices of this account, with a Sign out button per other device and one for all of
 *  them. Used on the buyer Security page and in seller Account settings. */
export function SignedInDevices({ className }: { className?: string }) {
  const [rows, setRows] = useState<SignedInDevice[] | null>(null);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [allBusy, setAllBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const alive = useRef(true);

  const load = useCallback(async () => {
    setError('');
    try {
      const res = await apiListSessions();
      if (alive.current) setRows(Array.isArray(res.data) ? res.data : []);
    } catch (e) {
      if (alive.current) { setRows(null); setError(e instanceof Error ? e.message : 'Could not load your devices.'); }
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    void load();
    return () => { alive.current = false; };
  }, [load]);

  const signOutOne = async (id: string) => {
    if (busyId) return;
    setBusyId(id); setMsg(null);
    try {
      await apiRevokeSession(id);
      setRows(r => (r ?? []).filter(x => x.id !== id));
      setMsg({ ok: true, text: 'That device was signed out.' });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not sign that device out.' });
      void load();
    } finally {
      setBusyId(null);
    }
  };

  const signOutAll = async () => {
    if (allBusy) return;
    setAllBusy(true); setMsg(null);
    try {
      await apiLogoutOtherDevices();
      setMsg({ ok: true, text: 'Signed out of all other devices. This device stays signed in.' });
      await load();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : 'Could not sign out other devices.' });
    } finally {
      setAllBusy(false);
    }
  };

  const others = (rows ?? []).filter(r => !r.current).length;

  return (
    <section className={clsx('rounded-2xl border border-bone bg-white overflow-hidden', className)} aria-labelledby="signed-in-devices-title">
      <div className="px-6 py-4 border-b border-bone flex items-center gap-2.5">
        <div className="w-8 h-8 rounded-[9px] bg-brand-pale-orange flex items-center justify-center shrink-0">
          <Monitor size={14} className="text-brand-orange" />
        </div>
        <div className="min-w-0">
          <h2 id="signed-in-devices-title" className="text-[13px] font-bold text-charcoal">Where you're signed in</h2>
          <p className="text-[12px] text-slate mt-0.5">If you see a device you do not know, sign it out and change your password.</p>
        </div>
      </div>

      <div className="p-6 flex flex-col gap-3">
        {rows === null && !error && (
          <div className="flex flex-col gap-2" aria-busy="true">
            {[0, 1].map(i => <div key={i} className="h-14 rounded-[10px] bg-cream animate-pulse" />)}
          </div>
        )}

        {error && (
          <div className="flex items-center gap-3 flex-wrap">
            <p className="text-[12px] text-error font-medium">{error}</p>
            <button type="button" onClick={() => void load()} className="px-3 py-[6px] rounded-[8px] text-[12px] font-semibold border border-bone bg-white text-charcoal cursor-pointer hover:border-brand-orange">
              Try again
            </button>
          </div>
        )}

        {rows !== null && rows.length === 0 && (
          <p className="text-[12px] text-slate">
            No other devices to show. Devices appear here the next time you sign in.
          </p>
        )}

        {rows?.map(r => (
          <div key={r.id} className="flex items-center gap-3 rounded-[10px] border border-bone px-4 py-3">
            <div className="flex-1 min-w-0">
              <p className="text-[13px] font-semibold text-charcoal flex items-center gap-2 flex-wrap">
                <span translate="no">{r.device}</span>
                {r.current && <span className="text-[11px] font-semibold text-success bg-success/10 rounded-full px-2 py-[1px]">This device</span>}
              </p>
              <p className="text-[12px] text-slate mt-0.5 truncate">
                <span translate="no">{r.ip || '—'}</span> · Last active {localeDateTime(new Date(r.lastActiveAt))}
              </p>
            </div>
            {!r.current && (
              <button
                type="button"
                onClick={() => void signOutOne(r.id)}
                disabled={busyId !== null}
                className={clsx(
                  'px-3 py-[8px] rounded-[8px] text-[12px] font-semibold border border-bone bg-white text-charcoal flex items-center gap-1.5 shrink-0',
                  busyId !== null ? 'cursor-wait opacity-70' : 'cursor-pointer hover:border-error hover:text-error',
                )}
              >
                {busyId === r.id && <Loader2 size={12} className="animate-spin" />}
                Sign out
              </button>
            )}
          </div>
        ))}

        <div className="flex items-center gap-3 flex-wrap pt-1">
          <button
            type="button"
            onClick={() => void signOutAll()}
            disabled={allBusy}
            className={clsx(
              'px-5 py-[10px] rounded-[10px] text-[13px] font-semibold border border-bone bg-white text-charcoal flex items-center gap-2',
              allBusy ? 'cursor-wait opacity-70' : 'cursor-pointer hover:border-brand-orange',
            )}
          >
            {allBusy && <Loader2 size={13} className="animate-spin" />}
            Log out of all other devices
          </button>
          {rows !== null && others === 0 && rows.length > 0 && (
            <span className="text-[12px] text-slate">You are signed in on this device only.</span>
          )}
        </div>
        {msg && <p role="status" className={clsx('text-[12px] font-medium', msg.ok ? 'text-success' : 'text-error')}>{msg.text}</p>}
      </div>
    </section>
  );
}

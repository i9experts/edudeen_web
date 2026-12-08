import { useCallback, useEffect, useRef, useState } from 'react';
import { clsx } from 'clsx';
import { Loader2, ShieldCheck } from 'lucide-react';
import {
  apiTwoFactorDisable, apiTwoFactorEnable, apiTwoFactorSetup, apiTwoFactorStatus, type TwoFactorStatus,
} from '@/api/services/users';

const INPUT = 'w-full px-3 py-[9px] text-[13px] border border-bone rounded-lg outline-none text-charcoal bg-white box-border focus:border-brand-orange';
const BTN = 'px-5 py-[10px] rounded-lg text-[13px] font-semibold flex items-center gap-2';

type Step = 'idle' | 'password' | 'scan' | 'codes' | 'disable';

/** Seller account -> Two-step sign-in: turn the authenticator app (Google Authenticator, Authy, 1Password...) on or off. */
export function SellerTwoFactor() {
  const [status, setStatus] = useState<TwoFactorStatus | null>(null);
  const [loadError, setLoadError] = useState('');
  const [step, setStep] = useState<Step>('idle');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [setup, setSetup] = useState<{ secret: string; qr: string } | null>(null);
  const [recovery, setRecovery] = useState<string[]>([]);
  const alive = useRef(true);

  const load = useCallback(async () => {
    setLoadError('');
    try {
      const res = await apiTwoFactorStatus();
      if (alive.current && res.data) setStatus(res.data);
    } catch (e) {
      if (alive.current) setLoadError(e instanceof Error ? e.message : 'Could not load this setting.');
    }
  }, []);

  useEffect(() => {
    alive.current = true;
    void load();
    return () => { alive.current = false; };
  }, [load]);

  const reset = () => { setStep('idle'); setPassword(''); setCode(''); setError(''); setSetup(null); };

  const startSetup = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const res = await apiTwoFactorSetup(password || undefined);
      if (!res.data) throw new Error('Could not start set up.');
      const QRCode = (await import('qrcode')).default;
      const qr = await QRCode.toDataURL(res.data.otpauthUrl, { margin: 1, width: 176 });
      if (!alive.current) return;
      setSetup({ secret: res.data.secret, qr });
      setStep('scan'); setPassword('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start set up.');
    } finally {
      setBusy(false);
    }
  };

  const confirm = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      const res = await apiTwoFactorEnable(code.trim());
      setRecovery(res.data?.recoveryCodes ?? []);
      setStep('codes'); setCode(''); setSetup(null);
      void load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'That code did not work.');
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    if (busy) return;
    setBusy(true); setError('');
    try {
      await apiTwoFactorDisable(code.trim(), password || undefined);
      reset();
      void load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not turn it off.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="bg-white border border-bone rounded-[10px] px-4 sm:px-[26px] py-6">
      <p className="text-base font-bold text-carbon mb-1 flex items-center gap-2"><ShieldCheck size={18} className="text-brand-orange" /> Two-step sign-in</p>
      <p className="text-[13px] text-slate mb-5">
        Add an authenticator app (Google Authenticator, Authy, 1Password) so a stolen password alone cannot open your store or your payouts.
      </p>

      {!status && !loadError && <div className="h-10 rounded-lg bg-cream animate-pulse" aria-busy="true" />}

      {loadError && (
        <div className="flex items-center gap-3 flex-wrap">
          <p className="text-[12px] text-error font-medium">{loadError}</p>
          <button type="button" onClick={() => void load()} className="px-3 py-[6px] rounded-lg text-[12px] font-semibold border border-bone bg-white cursor-pointer">Try again</button>
        </div>
      )}

      {status && step === 'idle' && (
        <div className="flex items-center gap-3 flex-wrap">
          <span className={clsx('text-[12px] font-semibold rounded-full px-3 py-1', status.enabled ? 'bg-success/10 text-success' : 'bg-cream text-slate')}>
            {status.enabled ? 'On' : 'Off'}
          </span>
          {status.enabled && <span className="text-[12px] text-slate">{status.recoveryCodesLeft} recovery code{status.recoveryCodesLeft === 1 ? '' : 's'} left</span>}
          {status.enabled ? (
            <button type="button" onClick={() => setStep('disable')} className={clsx(BTN, 'border border-bone bg-white text-charcoal cursor-pointer hover:border-error')}>Turn off</button>
          ) : (
            <button type="button" onClick={() => (status.hasPassword ? setStep('password') : void startSetup())} className={clsx(BTN, 'bg-brand-orange text-white border-none cursor-pointer')}>Turn on</button>
          )}
        </div>
      )}

      {step === 'password' && (
        <div className="max-w-sm flex flex-col gap-3">
          <label className="text-[12px] font-medium text-slate">Confirm your password to continue</label>
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" className={INPUT} autoFocus />
          <div className="flex gap-2">
            <button type="button" onClick={() => void startSetup()} disabled={busy || !password} className={clsx(BTN, 'bg-brand-orange text-white border-none', (busy || !password) ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer')}>
              {busy && <Loader2 size={13} className="animate-spin" />} Continue
            </button>
            <button type="button" onClick={reset} className={clsx(BTN, 'border border-bone bg-white text-charcoal cursor-pointer')}>Cancel</button>
          </div>
        </div>
      )}

      {step === 'scan' && setup && (
        <div className="flex flex-col gap-4">
          <ol className="text-[13px] text-charcoal list-decimal ps-5 flex flex-col gap-1">
            <li>Open your authenticator app and add an account by scanning this picture.</li>
            <li>Type the 6-digit code the app shows to finish.</li>
          </ol>
          <div className="flex items-center gap-4 flex-wrap">
            <img src={setup.qr} width={176} height={176} alt="QR code for your authenticator app" className="rounded-lg border border-bone" />
            <div className="text-[12px] text-slate">
              Cannot scan? Type this key into the app:
              <p className="mt-1 font-mono text-[13px] text-charcoal break-all select-all" translate="no">{setup.secret}</p>
            </div>
          </div>
          <div className="max-w-xs flex flex-col gap-3">
            <input inputMode="numeric" autoComplete="one-time-code" maxLength={8} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} placeholder="6-digit code" className={INPUT} />
            <div className="flex gap-2">
              <button type="button" onClick={() => void confirm()} disabled={busy || code.length < 6} className={clsx(BTN, 'bg-brand-orange text-white border-none', (busy || code.length < 6) ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer')}>
                {busy && <Loader2 size={13} className="animate-spin" />} Turn on
              </button>
              <button type="button" onClick={reset} className={clsx(BTN, 'border border-bone bg-white text-charcoal cursor-pointer')}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {step === 'codes' && (
        <div className="flex flex-col gap-3">
          <p className="text-[13px] font-semibold text-success">Two-step sign-in is on.</p>
          <p className="text-[13px] text-charcoal">Save these recovery codes somewhere safe. Each works once if you lose your phone. <strong>They are shown only now.</strong></p>
          <div className="grid grid-cols-2 gap-2 max-w-xs font-mono text-[13px]" translate="no">
            {recovery.map(c => <span key={c} className="bg-cream rounded-lg px-3 py-1.5 select-all">{c}</span>)}
          </div>
          <div>
            <button type="button" onClick={() => { setRecovery([]); reset(); }} className={clsx(BTN, 'bg-brand-orange text-white border-none cursor-pointer')}>I saved them</button>
          </div>
        </div>
      )}

      {step === 'disable' && (
        <div className="max-w-sm flex flex-col gap-3">
          <p className="text-[13px] text-charcoal">To turn it off, enter {status?.hasPassword ? 'your password and ' : ''}a code from your app (or a recovery code).</p>
          {status?.hasPassword && (
            <input type="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password" placeholder="Password" className={INPUT} />
          )}
          <input value={code} onChange={e => setCode(e.target.value.replace(/\s/g, ''))} maxLength={12} placeholder="Code" className={INPUT} autoComplete="one-time-code" />
          <div className="flex gap-2">
            <button type="button" onClick={() => void turnOff()} disabled={busy || code.length < 6 || (!!status?.hasPassword && !password)} className={clsx(BTN, 'bg-error text-white border-none', (busy || code.length < 6 || (!!status?.hasPassword && !password)) ? 'opacity-70 cursor-not-allowed' : 'cursor-pointer')}>
              {busy && <Loader2 size={13} className="animate-spin" />} Turn off
            </button>
            <button type="button" onClick={reset} className={clsx(BTN, 'border border-bone bg-white text-charcoal cursor-pointer')}>Cancel</button>
          </div>
        </div>
      )}

      {error && <p role="alert" className="text-[12px] text-error font-medium mt-3">{error}</p>}
    </div>
  );
}

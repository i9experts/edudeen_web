import { useEffect, useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Button, Input } from '@/components/comman/ui';
import { apiSendCodOtp, apiVerifyCodOtp } from '@/api/services/trust';

/**
 * Some cash-on-delivery orders need the delivery phone confirmed with a code before they are placed
 * (new accounts, unverified numbers, past refused parcels). One code covers this buyer's checkouts for a day.
 */
export function CodPhoneConfirm({ checkoutId, phone, onVerified }: { checkoutId: string; phone: string | null; onVerified: () => void }) {
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState<'send' | 'verify' | ''>('');
  const [error, setError] = useState('');
  const [wait, setWait] = useState(0);

  useEffect(() => {
    if (wait <= 0) return;
    const t = setTimeout(() => setWait(w => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const send = async () => {
    setBusy('send'); setError('');
    try {
      const r = await apiSendCodOtp(checkoutId, document.documentElement.lang === 'ur' ? 'ur' : 'en');
      setSentTo(r.data.sentTo); setCode(''); setWait(r.data.cooldownSeconds ?? 60);
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not send the code.'); } finally { setBusy(''); }
  };
  const verify = async () => {
    setBusy('verify'); setError('');
    try {
      await apiVerifyCodOtp(checkoutId, code.trim());
      onVerified();
    } catch (err) { setError(err instanceof Error ? err.message : 'That code did not work.'); } finally { setBusy(''); }
  };

  return (
    <div className="rounded-[10px] border border-brand-royal/30 bg-brand-royal/5 px-3.5 py-3 mb-3" role="group" aria-labelledby="cod-otp-title">
      <p id="cod-otp-title" className="m-0 text-[13px] font-semibold text-carbon flex items-center gap-1.5">
        <ShieldCheck size={15} className="text-brand-royal" aria-hidden />Confirm your phone for Cash on Delivery
      </p>
      <p className="m-0 mt-1 text-[12.5px] text-slate">
        {sentTo
          ? <>We sent a 6-digit code to <span className="font-semibold text-carbon">{sentTo}</span> on WhatsApp or SMS.</>
          : <>To keep cash orders safe for sellers, we send a one-time code to your delivery number{phone ? <> <span className="font-semibold text-carbon">{phone}</span></> : null}. You can also pay online instead.</>}
      </p>
      <div className="mt-2.5 flex flex-wrap items-end gap-2">
        {sentTo && (
          <div className="w-[150px]">
            <Input aria-label="Code" inputMode="numeric" autoComplete="one-time-code" maxLength={6} placeholder="6-digit code"
              value={code} onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
              onKeyDown={e => { if (e.key === 'Enter' && code.length === 6) void verify(); }} />
          </div>
        )}
        {sentTo && <Button size="sm" loading={busy === 'verify'} disabled={code.length !== 6} onClick={() => { void verify(); }}>Confirm</Button>}
        <Button size="sm" variant={sentTo ? 'ghost' : 'primary'} loading={busy === 'send'} disabled={wait > 0} onClick={() => { void send(); }}>
          {sentTo ? (wait > 0 ? `Send again in ${wait}s` : 'Send again') : 'Send code'}
        </Button>
      </div>
      {error && <p role="alert" className="m-0 mt-2 text-[12px] text-error">{error}</p>}
    </div>
  );
}

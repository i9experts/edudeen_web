import { useCallback, useRef, useState, type ReactNode } from 'react';
import { Button } from '@/components/comman/ui/Button';
import { Modal } from '@/components/comman/ui/Modal';
import { apiTwoFactorStatus } from '@/api/services/users';

// Whether this seller has a password at all (a Google-only seller has none, so nothing can be asked). Asked once per page load.
let hasPasswordCache: boolean | null = null;
async function sellerHasPassword(): Promise<boolean> {
  if (hasPasswordCache !== null) return hasPasswordCache;
  try {
    const res = await apiTwoFactorStatus();
    hasPasswordCache = res.data?.hasPassword !== false;
  } catch {
    hasPasswordCache = true; // cannot tell: ask, the server decides
  }
  return hasPasswordCache;
}

/**
 * "Type your password again" before a sensitive seller action (payout request, payout-method change).
 *   const { ask, dialog } = useSellerPasswordPrompt();
 *   const pw = await ask('Confirm payout');   // null = cancelled, '' = this account has no password
 * Render `dialog` anywhere in the component. The server re-checks the password; a wrong one comes back as an error
 * from the action itself, so the caller shows it like any other error.
 */
export function useSellerPasswordPrompt(): { ask: (title?: string) => Promise<string | null>; dialog: ReactNode } {
  const [open, setOpen] = useState<{ title: string } | null>(null);
  const [value, setValue] = useState('');
  const resolver = useRef<((v: string | null) => void) | null>(null);

  const ask = useCallback(async (title = 'Confirm with your password') => {
    if (!(await sellerHasPassword())) return '';
    return new Promise<string | null>(resolve => {
      resolver.current = resolve;
      setValue('');
      setOpen({ title });
    });
  }, []);

  const finish = (v: string | null) => {
    const r = resolver.current;
    resolver.current = null;
    setOpen(null);
    setValue('');
    r?.(v);
  };

  const dialog = open ? (
    <Modal stacked title={open.title} width={380} onClose={() => finish(null)} footer={
      <>
        <Button variant="ghost" onClick={() => finish(null)}>Cancel</Button>
        <Button variant="primary" disabled={!value} onClick={() => finish(value)}>Continue</Button>
      </>
    }>
      <form onSubmit={e => { e.preventDefault(); if (value) finish(value); }} className="flex flex-col gap-2">
        <p className="text-[12.5px] text-slate m-0">For your security, enter your password to continue.</p>
        <label htmlFor="seller-confirm-pw" className="text-[12px] font-medium text-charcoal">Password</label>
        <input id="seller-confirm-pw" type="password" autoComplete="current-password" autoFocus value={value}
          onChange={e => setValue(e.target.value)}
          className="w-full px-3 py-2 border border-bone rounded-lg text-[14px] outline-none" />
      </form>
    </Modal>
  ) : null;

  return { ask, dialog };
}

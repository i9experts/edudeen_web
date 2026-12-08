import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { apiLogin, apiResendOtp, AuthContext, TokenStorage, getRoleRedirect, LastRolePreference, RememberedAccount, type LoginPayload, type AppRole } from '@/api/services/auth';
import { resolveSellerDestinationRemote } from '@/utils/sellerRouting';
import { useToast } from '@/contexts/ToastContext';

export function useLogin() {
  const navigate = useNavigate();
  const toast = useToast();
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState('');
  // Set when the API asks for the e-mailed code of a NEW device (DEVICE_CODE_REQUIRED / _INVALID).
  const [deviceCodeStep, setDeviceCodeStep] = useState(false);
  // Seller with an authenticator app on: the 6-digit app code (or a recovery code) is needed (TOTP_REQUIRED / _INVALID / _REPLAY).
  const [totpStep, setTotpStep] = useState(false);

  // `redirectTo` is the page the user was trying to reach before being
  // bounced to login (see client.ts's 401 interceptor / RequireRole guards,
  // which both append `?redirect=`) — only ever a same-origin relative path
  // (validated by the caller), so a successful login returns them to where
  // they actually were instead of always the role's default dashboard.
  async function execute(payload: LoginPayload, redirectTo?: string | null) {
    setError('');
    setLoading(true);
    try {
      const res        = await apiLogin(payload);
      const { token, user } = res.data;
      TokenStorage.save(token.accessToken, token.refreshToken);
      TokenStorage.saveUser(user);
      const serverRole = (user.role ?? payload.role) as AppRole;
      LastRolePreference.set(serverRole);
      RememberedAccount.set({ name: user.name, email: user.email, role: serverRole, image: user.image ?? null, authMethod: 'password' });
      toast.success('Logged in successfully');
      if (redirectTo) {
        navigate(redirectTo, { replace: true });
        return;
      }
      // An existing seller's own real store state (not a hardcoded guess)
      // decides where they land — onboarding if they never finished setup,
      // their store dashboard once a store exists.
      const destination = serverRole === 'seller' ? await resolveSellerDestinationRemote() : getRoleRedirect(serverRole);
      navigate(destination, { replace: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      const code = (err as { code?: string } | null)?.code;
      if (code === 'TOTP_REQUIRED' || code === 'TOTP_INVALID' || code === 'TOTP_REPLAY') {
        setTotpStep(true);
        setError(code === 'TOTP_REQUIRED' ? '' : message);
        return;
      }
      if (code === 'DEVICE_CODE_REQUIRED' || code === 'DEVICE_CODE_INVALID') {
        setDeviceCodeStep(true);
        // A fresh prompt is a hint, not an error; a wrong/expired code is shown as the error.
        setError(code === 'DEVICE_CODE_INVALID' ? message : '');
        return;
      }
      // A registered-but-unverified account can't sign in until its email is confirmed:
      // send a fresh code and continue on the verify page (which also has Resend).
      if (/not verified/i.test(message)) {
        AuthContext.set({ email: payload.email, role: payload.role, flow: 'register' });
        try { await apiResendOtp({ email: payload.email, role: payload.role }); toast.success('We sent a new verification code to your email.'); }
        catch { toast.error('Please verify your email — use Resend code on the next page if the code does not arrive.'); }
        navigate('/verify-otp');
        return;
      }
      setError(message || 'Invalid credentials. Please try again.');
    } finally {
      setLoading(false);
    }
  }

  return {
    execute, loading, error, deviceCodeStep, totpStep,
    resetDeviceCode: () => { setDeviceCodeStep(false); setTotpStep(false); setError(''); },
  };
}

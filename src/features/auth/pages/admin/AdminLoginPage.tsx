import { useState, type KeyboardEvent } from 'react';
import { useSearchParams } from 'react-router-dom';
import { safeRedirectPath } from '@/utils/safeRedirect';
import { usePageTitle } from '@/hooks/usePageTitle';
import { Button } from '@/components/comman/ui/Button';
import { Input } from '@/components/comman/ui/Input';
import { AlertTriangle, Eye, EyeOff, KeyRound, LineChart, ShieldCheck, Store } from 'lucide-react';
import { useForm } from '@/hooks/useForm';
import { loginSchema, type LoginFormData } from '@/utils/validation/schemas';
import { useLogin } from '@/hooks/auth/useLogin';

const PILLARS = [
  { Icon: Store,     title: 'Marketplace',  text: 'Sellers, stores, listings and orders in one place.' },
  { Icon: LineChart, title: 'Finance',      text: 'Books, payouts, payroll and reports, kept in step.' },
  { Icon: KeyRound,  title: 'Access',       text: 'Role-based rights and two-step sign-in for staff.' },
];

/** Faint eight-point star lattice (the same motif as the Islamic home tiles), drawn once as an SVG pattern. */
function StarPattern() {
  return (
    <svg aria-hidden className="absolute inset-0 w-full h-full" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <pattern id="admin-login-stars" width="96" height="96" patternUnits="userSpaceOnUse">
          <g fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="1.2">
            <rect x="28" y="28" width="40" height="40" />
            <rect x="28" y="28" width="40" height="40" transform="rotate(45 48 48)" />
            <path d="M0 48 H16 M80 48 H96 M48 0 V16 M48 80 V96" />
          </g>
        </pattern>
        <radialGradient id="admin-login-fade" cx="30%" cy="35%" r="75%">
          <stop offset="0" stopColor="#fff" stopOpacity="1" />
          <stop offset="1" stopColor="#fff" stopOpacity="0" />
        </radialGradient>
        <mask id="admin-login-mask"><rect width="100%" height="100%" fill="url(#admin-login-fade)" /></mask>
      </defs>
      <rect width="100%" height="100%" fill="url(#admin-login-stars)" mask="url(#admin-login-mask)" />
    </svg>
  );
}

function BrandPanel() {
  return (
    <aside className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-[linear-gradient(150deg,#0F3354_0%,#174771_55%,#1F5A8C_100%)] text-white px-12 xl:px-16 py-12">
      <StarPattern />
      <div aria-hidden className="absolute -right-40 -bottom-40 size-[520px] rounded-full border border-white/10" />
      <div aria-hidden className="absolute -right-24 -bottom-24 size-[360px] rounded-full bg-white/[0.04]" />

      <div className="relative flex items-center gap-3">
        <span className="inline-flex items-center rounded-2xl bg-white px-4 py-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.18)]">
          <img src="/edudeen-logo-640.png" alt="Edudeen" width={160} height={46} className="h-10 w-auto" />
        </span>
        <span className="text-[11px] font-bold tracking-[0.22em] text-[#E8C76A]">ADMIN CONSOLE</span>
      </div>

      <div className="relative max-w-[460px]">
        <p className="flex items-center gap-3 text-[12px] font-bold tracking-[0.24em] text-[#E8C76A] m-0">
          <span className="h-[3px] w-10 rounded-full bg-[#E8C76A]" /> EDUDEEN MARKETPLACE
        </p>
        <h2 className="font-serif font-normal text-[44px] xl:text-[52px] leading-[1.05] tracking-tight mt-5 mb-0">
          Run the marketplace<br />with clarity.
        </h2>
        <p className="text-[15px] leading-relaxed text-white/75 mt-5 mb-0">
          One console for the people, products and money behind Edudeen.
        </p>
        <ul className="list-none p-0 m-0 mt-9 flex flex-col gap-5">
          {PILLARS.map(({ Icon, title, text }) => (
            <li key={title} className="flex items-start gap-4">
              <span className="size-10 shrink-0 rounded-xl bg-white/10 ring-1 ring-white/15 flex items-center justify-center">
                <Icon size={18} className="text-[#E8C76A]" />
              </span>
              <span>
                <span className="block text-[14px] font-semibold">{title}</span>
                <span className="block text-[13px] text-white/65 leading-snug mt-0.5">{text}</span>
              </span>
            </li>
          ))}
        </ul>
      </div>

      <p className="relative text-[12px] text-white/50 m-0">© {new Date().getFullYear()} Edudeen. Authorised staff only.</p>
    </aside>
  );
}

// ── Component ─────────────────────────────────────────────────────────────────
export function AdminLoginPage() {
  const [searchParams] = useSearchParams();
  const redirectTo = safeRedirectPath(searchParams.get('redirect'));
  usePageTitle('Admin Login');

  const [showPass, setShowPass] = useState(false);
  const [capsOn, setCapsOn] = useState(false);
  const [totp, setTotp] = useState('');
  const [showForgot, setShowForgot] = useState(false);
  const { execute: login, loading, error: apiError } = useLogin();

  const { values, errors, set, blur, handleSubmit } = useForm(
    loginSchema,
    { email: '', password: '' },
    {
      onSubmit: (data: LoginFormData) => login({
        email:    data.email,
        password: data.password,
        role:     'admin',
        ...(totp.trim() ? { totp: totp.trim() } : {}),
      }, redirectTo),
    },
  );

  const needsCode = !!totp || /authenticator|wrong code|emailed|sign-in code/i.test(apiError ?? '');
  const onPasswordKey = (e: KeyboardEvent<HTMLInputElement>) => {
    setCapsOn(e.getModifierState?.('CapsLock') ?? false);
    if (e.key === 'Enter') handleSubmit();
  };

  return (
    <div className="min-h-dvh grid lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] bg-cream">
      <BrandPanel />

      <main className="relative flex flex-col items-center justify-center px-4 sm:px-8 py-10">
        {/* Phones and tablets: a slim brand strip instead of the side panel. */}
        <div aria-hidden className="lg:hidden absolute inset-x-0 top-0 h-1.5 bg-[linear-gradient(90deg,#174771_0_70%,#66AD36_70%_100%)]" />

        <div className="w-full max-w-[420px]">
          <div className="flex flex-col items-center lg:items-start">
            <img src="/edudeen-logo-640.png" alt="Edudeen" width={168} height={48} className="h-11 w-auto lg:hidden mb-8" />
            <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-pale-orange text-brand-orange text-[11.5px] font-semibold px-3 py-1">
              <ShieldCheck size={13} /> Admin console
            </span>
            <h1 className="font-serif font-normal text-[32px] sm:text-[36px] leading-tight tracking-tight text-carbon mt-4 mb-0 text-center lg:text-start">
              Welcome back
            </h1>
            <p className="text-[14px] text-slate mt-2 mb-0 text-center lg:text-start">
              Sign in with your Edudeen administrator account.
            </p>
          </div>

          <form
            noValidate
            onSubmit={e => { e.preventDefault(); handleSubmit(); }}
            className="mt-8 rounded-2xl bg-white border border-bone shadow-[0_20px_60px_-24px_rgba(21,45,67,0.25)] p-6 sm:p-8 flex flex-col gap-5"
          >
            <Input
              id="admin-login-email"
              label="Email address"
              type="email"
              placeholder="you@edudeen.com"
              autoComplete="username"
              autoFocus
              value={values.email}
              onChange={set('email')}
              onBlur={blur('email')}
              error={errors.email}
            />

            <div>
              <Input
                id="admin-login-password"
                label="Password"
                type={showPass ? 'text' : 'password'}
                placeholder="Enter your password"
                autoComplete="current-password"
                value={values.password}
                onChange={set('password')}
                onBlur={() => { setCapsOn(false); blur('password')(); }}
                onKeyDown={onPasswordKey}
                onKeyUp={e => setCapsOn(e.getModifierState?.('CapsLock') ?? false)}
                error={errors.password}
                rightIcon={
                  <button
                    type="button"
                    onClick={() => setShowPass(s => !s)}
                    aria-label={showPass ? 'Hide password' : 'Show password'}
                    className="bg-transparent border-none cursor-pointer text-slate p-0 flex hover:text-charcoal transition-colors"
                  >
                    {showPass ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                }
              />
              {capsOn && (
                <p className="flex items-center gap-1.5 text-[12px] text-warning-text mt-1.5 mb-0" role="status">
                  <AlertTriangle size={13} /> Caps Lock is on
                </p>
              )}
              <div className="flex flex-col items-end mt-2">
                <Button type="button" variant="link" size="sm" onClick={() => setShowForgot(s => !s)} aria-expanded={showForgot}>
                  Forgot password?
                </Button>
                {showForgot && (
                  <p className="text-[12px] text-slate mt-1 mb-0 text-right max-w-[36ch] leading-relaxed">
                    Admin passwords are not reset by email. Staff: ask the owner to re-send your invitation. Owner: run the server command <b>admin:reset-password</b>.
                  </p>
                )}
              </div>
            </div>

            {needsCode && (
              <div>
                <Input
                  id="admin-login-totp"
                  label="Sign-in code"
                  placeholder="6-digit code"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  value={totp}
                  onChange={e => setTotp(e.target.value)}
                  onKeyDown={e => e.key === 'Enter' && handleSubmit()}
                />
                <p className="text-[12px] text-slate mt-1.5 mb-0">Staff accounts use two-step sign-in. Enter the code from your email or authenticator app.</p>
              </div>
            )}

            {apiError && (
              <div role="alert" className="flex items-start gap-2 rounded-lg bg-error-bg border border-error-border px-3.5 py-2.5 text-[13px] text-error">
                <AlertTriangle size={15} className="shrink-0 mt-px" />
                <span>{apiError}</span>
              </div>
            )}

            <Button type="submit" variant="primary" size="lg" fullWidth loading={loading}>
              Sign in
            </Button>
          </form>

          <p className="flex items-center justify-center gap-1.5 text-[12px] text-slate mt-6 mb-0">
            <ShieldCheck size={13} className="text-brand-green" /> Restricted area for authorised Edudeen staff.
          </p>
        </div>
      </main>
    </div>
  );
}

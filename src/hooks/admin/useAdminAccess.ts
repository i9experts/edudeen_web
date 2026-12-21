import { useEffect, useSyncExternalStore } from 'react';
import { apiStaffMe, type StaffMember } from '@/api/services/staff';
import { TokenStorage } from '@/api/services/auth';
import { apiMyPay } from '@/api/services/payroll';

// One shared copy of "who am I and what may I do" for the admin panel.
// FAIL CLOSED: until the profile has loaded (or if it cannot be loaded) nothing that needs a permission is shown;
// the server enforces the same rules either way, this only decides what the sidebar/buttons offer.
type Status = 'idle' | 'loading' | 'ready' | 'error';
let me: StaffMember | null = null;
let status: Status = 'idle';
let attempt = 0;
let retryTimer: ReturnType<typeof setTimeout> | null = null;
const MAX_ATTEMPTS = 4;
// "My pay": whether this person has a compensation profile, and how many people's claims they review (as a manager).
// Loaded once after the profile; a failure just keeps both pages hidden (the server still decides everything).
export interface PayAccess { hasProfile: boolean; reports: number; pendingClaims: number }
let pay: PayAccess | null = null;
const subs = new Set<() => void>();
const emit = () => subs.forEach(s => s());

export function loadAdminAccess(force = false) {
  if (!TokenStorage.isLoggedIn()) return;
  if (status === 'loading' || (status === 'ready' && !force)) return;
  if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
  if (force) attempt = 0;
  status = 'loading'; emit();
  apiStaffMe()
    .then(r => { me = r.data; status = 'ready'; attempt = 0; loadPayAccess(); })
    .catch(() => {
      attempt += 1;
      if (attempt < MAX_ATTEMPTS && TokenStorage.isLoggedIn()) {
        status = 'idle';
        retryTimer = setTimeout(() => { retryTimer = null; loadAdminAccess(); }, 1500 * 2 ** (attempt - 1));
      } else {
        status = 'error';
      }
    })
    .finally(emit);
}
function loadPayAccess() {
  apiMyPay()
    .then(r => {
      const d = r.data as { hasProfile?: boolean; reports?: number; pendingClaims?: number };
      pay = { hasProfile: !!d.hasProfile, reports: Number(d.reports) || 0, pendingClaims: Number(d.pendingClaims) || 0 };
    })
    .catch(() => { pay = { hasProfile: false, reports: 0, pendingClaims: 0 }; })
    .finally(emit);
}
/** Re-reads "My pay" access (e.g. after someone's pay profile or manager changes). */
export const refreshPayAccess = () => { if (me) loadPayAccess(); };

/** Forgets the loaded profile (sign-out, account switch). */
export const resetAdminAccess = () => {
  me = null; status = 'idle'; attempt = 0; pay = null;
  if (retryTimer) { clearTimeout(retryTimer); retryTimer = null; }
  emit();
};
// A different admin signing in on the same tab must never inherit the previous person's rights.
if (typeof window !== 'undefined') {
  window.addEventListener('edudeen:auth-logout', resetAdminAccess);
  window.addEventListener('edudeen:auth-login', resetAdminAccess);
}

/** Which sidebar page needs which permission (the server enforces the same rules; this only hides what would be refused). */
// An array = any one of them is enough.
const NAV_PERMISSION: Record<string, string | string[] | null> = {
  overview: null, settings: null, collaboration: 'staff.view', analytics: 'analytics.view', growth: 'analytics.view', 'activity-log': 'activity.view',
  users: 'users.view', leads: 'marketplace.view', stores: 'managed.manage', 'my-stores': 'stores.operate',
  // Everyone with operations.view sees all stores; a store operator sees the stores assigned to them.
  operations: ['operations.view', 'stores.operate'],
  dispatch: ['dispatch.view', 'dispatch.manage', 'stores.operate'], postex: ['dispatch.view', 'dispatch.manage', 'accounting.view', 'config.view'], riders: ['riders.manage', 'dispatch.view', 'dispatch.manage', 'accounting.view', 'accounting.approve'],
  'seller-credit': ['dispatch.view', 'dispatch.manage', 'managed.manage', 'accounting.view', 'accounting.prepare', 'accounting.approve'], 'team-performance': 'operations.view', moderation: 'moderation.view', messages: 'support.view',
  orders: 'orders.view', refunds: 'orders.view', 'shipping-zones': 'config.view', 'pickup-points': 'config.view', marketplace: 'marketplace.view', categories: 'categories.manage',
  'platform-plans': 'plans.view', premium: 'plans.view', 'ar-studio': ['ar.view', 'ar.manage'], trust: ['trust.view', 'trust.manage'], marketing: 'marketing.view', 'email-alerts': 'marketing.view', picks: 'marketing.view',
  finance: 'finance.view', 'monthly-payouts': 'finance.view', 'manual-payments': 'payments.view', 'bank-payments': 'payments.view', 'fx-settings': 'finance.view',
  seo: 'seo.view', guides: 'seo.view', blog: 'seo.view', careers: 'content.view', 'ai-studio': 'ai.manage', banners: 'content.view', 'home-cards': 'content.view', faqs: 'content.view', testimonials: 'content.view', announcements: 'content.view', academy: 'content.view',
  'app-slides': 'content.view', config: 'config.view',
  accounting: 'accounting.view', 'acct-journals': 'accounting.view', 'acct-opening': 'accounting.view', 'acct-reports': 'accounting.view',
  'acct-accounts': 'accounting.view', 'acct-assets': 'accounting.view', 'acct-periods': 'accounting.view', 'acct-posting': 'accounting.view', 'acct-stripe': 'accounting.view', 'acct-cod': 'accounting.view', 'acct-courier': 'accounting.view', 'acct-giftcards': 'accounting.view',
  payroll: 'payroll.view', 'pay-profiles': 'payroll.view', 'pay-advances': 'payroll.view', 'pay-tax': 'payroll.view', 'pay-reports': 'payroll.view',
  // Managers decide their own team's claims without any payroll right (see DYNAMIC_NAV); the server shows only what each may review.
  'pay-claims': ['payroll.view', 'claims.approve', 'payroll.approve'],
  // Tax & EOBI payments are run by payroll OR accounting staff.
  'pay-statutory': ['payroll.view', 'accounting.view', 'payroll.prepare', 'accounting.prepare', 'payroll.approve', 'accounting.approve'],
  // Anyone with a compensation profile (see DYNAMIC_NAV).
  'my-pay': [],
  // /api/admin/learning-paths is not mapped for staff on the server (default-deny) -> owner only
  'learning-paths': 'staff.manage',
  // KYC shows ID and tax numbers; /api/admin/seller-kyc has no staff rule on the server (default-deny) -> owner only
  'seller-kyc': 'staff.manage',
};

/** Pages that also open for reasons other than a permission: My pay (has a pay profile), Claims (manages someone). */
const DYNAMIC_NAV: Record<string, (p: PayAccess | null) => boolean> = {
  'my-pay': p => !!p?.hasProfile,
  'pay-claims': p => (p?.reports ?? 0) > 0,
};

const allows = (m: StaffMember | null, perm: string | string[] | null | undefined) =>
  !perm || (Array.isArray(perm) && !perm.length) || (!!m && (m.isOwner || (Array.isArray(perm) ? perm.some(p => m.permissions.includes(p)) : m.permissions.includes(perm))));

/** Synchronous check used by the sidebar lists (AdminLayout re-renders them when access loads). */
export function navAllowed(id: string): boolean {
  return navCheck(me, pay, id);
}

function navCheck(m: StaffMember | null, p: PayAccess | null, id: string): boolean {
  const dyn = DYNAMIC_NAV[id];
  if (id === 'my-pay') return !!m && dyn(p); // never by permission alone: it only exists for people on payroll
  return allows(m, NAV_PERMISSION[id] ?? null) || (!!m && !!dyn?.(p));
}

export function useAdminAccess() {
  useEffect(() => { loadAdminAccess(); }, []);
  const current = useSyncExternalStore(cb => { subs.add(cb); return () => { subs.delete(cb); }; }, () => me);
  const state = useSyncExternalStore(cb => { subs.add(cb); return () => { subs.delete(cb); }; }, () => status);
  const payAccess = useSyncExternalStore(cb => { subs.add(cb); return () => { subs.delete(cb); }; }, () => pay);
  const can = (perm: string | string[] | null | undefined) => allows(current, perm);
  return {
    me: current,
    /** true only once the server confirmed this account is an owner */
    isOwner: !!current?.isOwner,
    ready: state === 'ready',
    failed: state === 'error',
    retry: () => loadAdminAccess(true),
    can,
    canNav: (id: string) => navCheck(current, payAccess, id),
    /** "My pay" access: null until loaded. */
    pay: payAccess,
  };
}

/** A staff account whose only right is the Rider app: it lives in /rider, never in the admin panel. */
export function isRiderOnly(m: StaffMember | null): boolean {
  return !!m && !m.isOwner && m.permissions.length > 0 && m.permissions.every(p => p === 'rider.app');
}

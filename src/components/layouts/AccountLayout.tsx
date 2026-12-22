import { useT } from '@/contexts/languageCtx';
import { useState, useEffect, Suspense } from 'react';
import { usePublicPlatformConfig } from '@/hooks/usePublicPlatformConfig';
import { apiGetMyReferral } from '@/api/services/retention';
import { TokenStorage } from '@/api/services/auth';
import { Link, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { clsx } from 'clsx';
import {
  LayoutDashboard, ShoppingBag, Heart, Star, Baby, Store,
  MessageSquare, Landmark, Download,
  User, Shield, MapPin, Bell, Crown, Undo2, Gift, Wallet,
  ChevronLeft, PanelLeftClose, PanelLeftOpen, type LucideIcon,
} from 'lucide-react';
import { useWishlistContext } from '@/contexts/WishlistContext';
import { useNotification } from '@/contexts/NotificationContext';
import { useConversations } from '@/hooks/messaging/useConversations';
import { EdudeenIcon } from '@/components/comman/ui/EdudeenLogo';
import { PlatformTopBar } from '@/components/comman/ui/PlatformTopBar';
import { useLockPageScroll } from '@/hooks/useLockPageScroll';
import { AnnouncementBanner } from '@/components/comman/ui';
import { useEdgeSwipeBack } from '@/hooks/useEdgeSwipeBack';
import { usePageMeta } from '@/hooks/usePageMeta';

// One shared lookup (the nav model is built in several places); false until the API says the programme is on.
let referralsEnabledPromise: Promise<boolean> | null = null;
function useReferralsEnabled(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let alive = true;
    // Signed-out visitors and non-buyer sessions have no referral programme: skip the call (it would 401/403).
    if (!TokenStorage.isLoggedIn() || TokenStorage.getUser<{ role?: string }>()?.role !== 'user') { referralsEnabledPromise = null; setOn(false); return; }
    referralsEnabledPromise ??= apiGetMyReferral().then(r => r.data?.enabled === true).catch(() => { referralsEnabledPromise = null; return false; });
    void referralsEnabledPromise.then(v => { if (alive) setOn(v); });
    return () => { alive = false; };
  }, []);
  return on;
}

// ── Nav model ─────────────────────────────────────────────────────────────────
export interface NavItem { id: string; label: string; Icon: LucideIcon; path: string; badge?: number }
export interface NavGroup { group: string; items: NavItem[] }

export function useNavGroups(): NavGroup[] {
  const t = useT();
  const { wishlistCount } = useWishlistContext();
  // Reuses the same live-updating (socket-backed) conversations hook the
  // Messages page itself uses, so this badge tracks in real time just like
  // the Wishlist badge already does.
  const { conversations } = useConversations();
  const messagesUnread = conversations.reduce((n, c) => n + c.buyerUnread, 0);
  // NotificationContext already tracks the unread count (initial fetch +
  // socket `notification:unread-count` pushes) — reuse it, no extra request.
  const { unreadCount: notificationsUnread } = useNotification();
  // Hide pages for features the admin hasn't enabled: bank-transfer proofs need the platform bank account, Refer & Earn needs the programme on.
  const { config } = usePublicPlatformConfig();
  const bankTransferOn = config?.commerce?.paymentMethods?.bankTransfer === true;
  const referralsOn = useReferralsEnabled();

  return [
    {
      group: t('Overview'),
      items: [
        { id: 'dashboard', label: t('Dashboard'), Icon: LayoutDashboard, path: 'dashboard' },
      ],
    },
    {
      group: t('Shopping'),
      items: [
        { id: 'orders',   label: t('Orders'),   Icon: ShoppingBag, path: 'orders' },
        { id: 'returns',  label: t('Returns & refunds'),  Icon: Undo2,       path: 'returns' },
        { id: 'downloads', label: t('My Library'), Icon: Download,  path: 'downloads' },
        { id: 'wishlist', label: t('Saved'), Icon: Heart,       path: 'wishlist', badge: wishlistCount },
        { id: 'following', label: t('Following'), Icon: Store,      path: 'following' },
        { id: 'reviews',  label: t('Reviews'),  Icon: Star,        path: 'reviews' },
        ...(bankTransferOn ? [{ id: 'payments', label: t('Bank Transfers'), Icon: Landmark, path: 'payments' }] : []),
      ],
    },
    {
      group: t('Updates'),
      items: [
        { id: 'messages',      label: t('Messages'),      Icon: MessageSquare, path: 'messages', badge: messagesUnread },
        { id: 'notifications', label: t('Notifications'), Icon: Bell,          path: 'notifications', badge: notificationsUnread },
      ],
    },
    {
      group: t('Account'),
      items: [
        { id: 'profile',       label: t('Profile'),        Icon: User,      path: 'profile' },
        { id: 'security',      label: t('Login & Security'), Icon: Shield,  path: 'security' },
        { id: 'addresses',     label: t('Addresses'),      Icon: MapPin,    path: 'addresses' },
        { id: 'children',      label: t('My Children'),    Icon: Baby,      path: 'children' },
        { id: 'premium',       label: t('Premium'),        Icon: Crown,     path: 'premium' },
        { id: 'wallet',        label: t('Wallet'),         Icon: Wallet,    path: 'wallet' },
        ...(referralsOn ? [{ id: 'referrals', label: t('Refer & Earn'), Icon: Gift, path: 'referrals' }] : []),
      ],
    },
  ];
}

export function findAccountNavLabel(pathname: string, groups: NavGroup[]): string {
  for (const g of groups) {
    for (const item of g.items) {
      if (pathname === `/account/${item.path}` || pathname.startsWith(`/account/${item.path}/`)) {
        return item.label;
      }
    }
  }
  return 'My Account';
}

// ── Sidebar (same light studio sidebar as the seller/admin panels) — desktop only.
// Mobile navigation lives entirely in AccountDashboard's own menu list now
// (native-app style: a flat list of destinations + a back arrow on each
// sub-page), not a hamburger-triggered copy of this same rail. ─────────────
interface SidebarProps { open: boolean; onToggle: () => void }

function AccountSidebar({ open, onToggle }: SidebarProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const navGroups = useNavGroups();

  const isActive = (path: string) => pathname === `/account/${path}` || pathname.startsWith(`/account/${path}/`);

  return (
    <aside className={clsx(
      'hidden lg:flex bg-[#f3f7fa] border-e border-[#d5dfe6] flex-col shrink-0 h-dvh',
      'transition-[width] duration-300 ease-in-out',
      open ? 'w-[220px]' : 'w-[60px]',
    )}>

        {/* Back to home + toggle */}
        <div className={clsx('flex items-center pt-[14px] pb-[10px] shrink-0', open ? 'px-4 gap-2' : 'flex-col gap-[6px] px-[10px]')}>
          {open ? (
            <>
              <button
                onClick={() => navigate('/')}
                className="flex items-center gap-[7px] flex-1 bg-transparent border-0 cursor-pointer text-carbon text-[13px] font-semibold transition-colors duration-150 text-start hover:text-brand-orange"
              >
                <ChevronLeft size={14} /> Home
              </button>
              <button
                onClick={onToggle}
                title="Collapse sidebar"
                className="size-9 rounded-md flex items-center justify-center shrink-0 text-charcoal hover:text-brand-orange hover:bg-[#e3ecf3] transition-colors cursor-pointer"
              >
                <PanelLeftClose size={15} />
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() => navigate('/')}
                title="Home"
                className="size-9 rounded-md flex items-center justify-center text-charcoal hover:text-brand-orange hover:bg-[#e3ecf3] transition-colors cursor-pointer"
              >
                <ChevronLeft size={15} />
              </button>
              <button
                onClick={onToggle}
                title="Expand sidebar"
                className="size-9 rounded-md flex items-center justify-center shrink-0 text-charcoal hover:text-brand-orange hover:bg-[#e3ecf3] transition-colors cursor-pointer"
              >
                <PanelLeftOpen size={15} />
              </button>
            </>
          )}
        </div>

        <div className="h-px bg-[#d5dfe6] mx-3 mb-[6px]" />

        {/* Nav */}
        <nav className={clsx('flex-1 overflow-y-auto', open ? 'px-[10px] pt-1' : 'px-[10px] pt-2')}>
          {navGroups.map(section => (
            <div key={section.group} className="mb-1">
              {open
                ? <p className="text-[12px] font-bold text-graphite px-2 py-1 uppercase tracking-[0.12em] mb-0.5">{section.group}</p>
                : <div className="h-px bg-[#d5dfe6] mx-1 mb-2" />
              }
              {section.items.map(item => {
                const active = isActive(item.path);
                return (
                  <Link
                    key={item.id}
                    to={`/account/${item.path}`}
                    title={!open ? item.label : undefined}
                    aria-label={item.label}
                    aria-current={active ? 'page' : undefined}
                    className={clsx(
                      'flex items-center gap-[10px] min-h-11 py-[9px] px-[10px] rounded-md mb-0.5 cursor-pointer no-underline',
                      'transition-colors duration-150',
                      !open && 'lg:justify-center lg:px-0',
                      active ? 'bg-brand-orange shadow-[0_2px_8px_rgba(23,71,113,0.28)]' : 'bg-transparent hover:bg-[#e3ecf3]',
                    )}
                  >
                    <item.Icon size={15} className={clsx('shrink-0', active ? 'text-white' : 'text-charcoal')} />
                    {open && (
                      <>
                        <span className={clsx('text-[13.5px] flex-1', active ? 'font-semibold text-white' : 'font-medium text-carbon')}>
                          {item.label}
                        </span>
                        {!!item.badge && item.badge > 0 && (
                          <span className={clsx(
                            'text-[12px] font-bold px-[6px] py-[1px] rounded-full leading-[14px] shrink-0',
                            active ? 'bg-white text-brand-orange' : 'bg-brand-orange text-white',
                          )}>
                            {item.badge > 99 ? '99+' : item.badge}
                          </span>
                        )}
                      </>
                    )}
                  </Link>
                );
              })}
            </div>
          ))}
        </nav>

        {/* Footer */}
        {open ? (
          <div className="px-4 py-3 border-t border-[#d5dfe6] shrink-0 flex items-center gap-2">
            <EdudeenIcon size={20} />
            <p className="text-[12px] font-semibold text-graphite">My Account</p>
          </div>
        ) : (
          <div className="py-3 border-t border-[#d5dfe6] flex justify-center shrink-0">
            <EdudeenIcon size={20} />
          </div>
        )}
      </aside>
  );
}

// ── Content loading fallback (keeps the sidebar mounted between tabs) ─────────
function AccountContentSkeleton() {
  return (
    <div className="flex flex-col gap-4 animate-pulse">
      <div className="h-6 w-48 bg-bone rounded-md" />
      <div className="h-4 w-72 bg-bone rounded-md" />
      <div className="h-40 w-full bg-bone rounded-2xl mt-2" />
      <div className="h-24 w-full bg-bone rounded-2xl" />
    </div>
  );
}

// ── Mobile top bar — plain title on the account "home" (dashboard) screen,
// a back arrow (to that same home) on every other account page. Replaces the
// old hamburger-opens-a-drawer pattern: mobile navigation now happens by
// tapping a row in AccountDashboard's own menu list, so there's no separate
// drawer left to open. ─────────────────────────────────────────────────────
function MobileTopBar({ label, isRoot, onBack }: { label: string; isRoot: boolean; onBack: () => void }) {
  return (
    <div className="lg:hidden flex items-center gap-2 px-4 py-3 bg-white border-b border-bone shrink-0">
      {!isRoot && (
        <button
          onClick={onBack}
          aria-label="Back to My Account"
          className="w-9 h-9 -ms-1 flex items-center justify-center rounded-full bg-transparent border-0 cursor-pointer text-charcoal hover:bg-cream transition-colors"
        >
          <ChevronLeft size={18} />
        </button>
      )}
      <span className="text-[14px] font-semibold text-charcoal">{isRoot ? 'My Account' : label}</span>
    </div>
  );
}

const ACCOUNT_TITLES: Record<string, string> = {
  dashboard: 'My Dashboard', orders: 'My Orders', returns: 'Returns & refunds', downloads: 'My Library',
  wishlist: 'Saved Items', following: 'Stores I follow', reviews: 'My Reviews', payments: 'Bank Transfers', messages: 'Messages',
  notifications: 'Notifications', profile: 'My Profile', security: 'Login & Security',
  addresses: 'My Addresses', children: 'My Children', premium: 'Edudeen Premium', wallet: 'Wallet', referrals: 'Refer & Earn',
};

// ── Layout ────────────────────────────────────────────────────────────────────
export function AccountLayout() {
  // Only the dashboard's own content area scrolls — never the page around it.
  useLockPageScroll();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const navGroups = useNavGroups();
  const currentLabel = findAccountNavLabel(pathname, navGroups);
  // Browser-tab title per account page ("My Orders | Edudeen"); private pages, so noindex.
  usePageMeta({ title: ACCOUNT_TITLES[pathname.split('/')[2] ?? ''] ?? 'My Account', noindex: true });
  const isRoot = pathname === '/account/dashboard';
  const goHome = () => navigate('/account/dashboard');
  // Edge-swipe-back on every account sub-page, same gesture ProductDetail
  // uses — no-op on the root screen itself (nothing to swipe back to here).
  const swipeHandlers = useEdgeSwipeBack(isRoot ? undefined : goHome);

  const toggle = () => setSidebarOpen(o => !o);

  return (
    <div
      className={clsx(
        'bg-cream flex overflow-hidden',
        // 64px = BuyerLayout's fixed bottom tab bar (mobile-only); nothing is
        // subtracted on desktop, where that bar is hidden.
        'h-[calc(100vh-64px)] md:h-dvh',
      )}
      {...swipeHandlers}
    >
      <AccountSidebar open={sidebarOpen} onToggle={toggle} />

      <div className="flex flex-col flex-1 min-w-0 min-h-0">
        <PlatformTopBar showAccount />
        {/* Inside the column (not above the layout) so the page never grows past the screen. */}
        <AnnouncementBanner audience="buyers" />
        <MobileTopBar label={currentLabel} isRoot={isRoot} onBack={goHome} />
        <main className="flex-1 min-h-0 min-w-0 px-4 md:px-7 pt-4 md:pt-6 pb-10 md:pb-12 overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <Suspense fallback={<AccountContentSkeleton />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}

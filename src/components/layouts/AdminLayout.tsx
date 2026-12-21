import { useState, useEffect, Suspense } from 'react';
import { useAdminBadges } from '@/hooks/admin/useAdminBadges';
import { useToast } from '@/contexts/ToastContext';
import { useAdminAccess, navAllowed, isRiderOnly } from '@/hooks/admin/useAdminAccess';
import { Outlet, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { clsx } from 'clsx';
import {
  LayoutDashboard, Users, Shield, Store, DollarSign, Bell, Settings, UserCog,
  PanelLeftClose, PanelLeftOpen, MessageSquare, Image as ImageIcon, HelpCircle, FolderTree,
  BarChart3, Layers, Search, Sparkles, Tag, LogOut, Coins, UserPlus, Activity,
  ChevronDown, TrendingUp, ChevronRight, Quote, CalendarCheck, Undo2, Truck, ShoppingBag, BookMarked, Smartphone, Landmark, Crown, Bike, Mail,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useGetProfile } from '@/hooks/auth/useGetProfile';
import { useLogout } from '@/hooks/auth/useLogout';
import { useCommandPalette } from '@/hooks/useCommandPalette';
import { TokenStorage, type AppRole } from '@/api/services/auth';
import { CommandPalette } from '@/components/comman/ui/CommandPalette';
import { Modal, Button, CopyIconButton } from '@/components/comman/ui';
import { EdudeenLogo, EdudeenIcon } from '@/components/comman/ui/EdudeenLogo';
import { PlatformTopBar } from '@/components/comman/ui/PlatformTopBar';
import { MoreSheet } from '@/components/comman/ui/MoreSheet';
import { MoreHorizontal, LayoutGrid, GraduationCap, ShieldCheck, Building2, Briefcase, Gauge, Award, Calculator, BookOpen, FileBarChart, ListTree, HardDrive, Workflow, Wallet, Receipt, HandCoins, Percent, CreditCard, Gift, Package, ScanLine, ShieldAlert } from 'lucide-react';
import { ReauthProvider } from '@/contexts/ReauthProvider';
import { useLockPageScroll } from '@/hooks/useLockPageScroll';

interface AdminNavItem {
  id:    string;
  Icon:  LucideIcon;
  label: string;
  /** May carry a query string (e.g. a specific Finance tab) — see isNavItemActive. */
  path:  string;
}

export const ADMIN_NAV: AdminNavItem[] = [
  { id: 'overview',      Icon: LayoutDashboard, label: 'Overview',        path: '/admin'               },
  { id: 'analytics',     Icon: BarChart3,       label: 'Analytics',       path: '/admin/analytics'     },
  { id: 'growth',        Icon: TrendingUp,      label: 'Growth',          path: '/admin/growth'        },
  { id: 'users',         Icon: Users,           label: 'Users & Sellers', path: '/admin/users'         },
  { id: 'moderation',    Icon: Shield,          label: 'Moderation',      path: '/admin/moderation'    },
  { id: 'activity-log',  Icon: Activity,        label: 'Activity Log',    path: '/admin/activity-log'  },
  { id: 'messages',      Icon: MessageSquare,   label: 'Messages',        path: '/admin/messages'      },
  { id: 'leads',         Icon: UserPlus,        label: 'Store approvals', path: '/admin/leads'     },
  { id: 'operations',    Icon: Gauge,           label: 'Operations',      path: '/admin/operations'    },
  { id: 'dispatch',      Icon: Truck,           label: 'Dispatch board',  path: '/admin/dispatch'      },
  { id: 'postex',        Icon: Package,         label: 'PostEx',          path: '/admin/postex'        },
  { id: 'riders',        Icon: Bike,            label: 'Riders',          path: '/admin/riders'        },
  { id: 'seller-credit', Icon: HandCoins,       label: 'Seller credit',   path: '/admin/seller-credit' },
  { id: 'stores',        Icon: Building2,       label: 'Stores',          path: '/admin/stores'        },
  { id: 'my-stores',     Icon: Briefcase,       label: 'My stores',       path: '/admin/my-stores'     },
  { id: 'team-performance', Icon: Award,        label: 'Team performance', path: '/admin/team'        },
  { id: 'orders',        Icon: ShoppingBag,     label: 'Orders',          path: '/admin/orders'        },
  { id: 'refunds',       Icon: Undo2,           label: 'Refunds',         path: '/admin/refunds'       },
  { id: 'shipping-zones',Icon: Truck,           label: 'Shipping Zones',  path: '/admin/shipping-zones' },
  { id: 'pickup-points', Icon: Store,           label: 'Pickup points',   path: '/admin/pickup-points' },
  { id: 'marketplace',   Icon: Store,           label: 'Listings',        path: '/admin/marketplace'   },
  { id: 'categories',    Icon: FolderTree,      label: 'Categories',      path: '/admin/categories'    },
  { id: 'marketing',     Icon: Tag,             label: 'Marketing',       path: '/admin/marketing'     },
  { id: 'picks',         Icon: BookMarked,      label: 'Edudeen Picks',   path: '/admin/picks'         },
  { id: 'learning-paths', Icon: BookMarked,     label: 'Learning Paths',  path: '/admin/learning-paths' },
  { id: 'premium',       Icon: Crown,          label: 'Premium',         path: '/admin/premium'       },
  { id: 'ar-studio',     Icon: ScanLine,       label: 'AR Studio',       path: '/admin/ar'            },
  { id: 'trust',         Icon: ShieldAlert,    label: 'Trust & Safety',  path: '/admin/trust'         },
  { id: 'platform-plans',Icon: Layers,          label: 'Platform Plans',  path: '/admin/platform-plans' },
  { id: 'finance',       Icon: DollarSign,      label: 'Finance',         path: '/admin/finance'       },
  { id: 'monthly-payouts', Icon: CalendarCheck, label: 'Monthly Payouts', path: '/admin/finance?tab=monthly-payouts' },
  { id: 'manual-payments', Icon: Landmark,     label: 'Payment proofs',  path: '/admin/manual-payments' },
  { id: 'bank-payments', Icon: Landmark,       label: 'Plan payments',   path: '/admin/bank-payments' },
  { id: 'seller-kyc',    Icon: ShieldCheck,     label: 'Seller KYC',      path: '/admin/seller-kyc'    },
  { id: 'fx-settings',   Icon: Coins,          label: 'FX Settings',     path: '/admin/fx-settings'   },
  { id: 'accounting',    Icon: Calculator,      label: 'Accounting home', path: '/admin/accounting'    },
  { id: 'acct-journals', Icon: BookOpen,        label: 'Journal entries', path: '/admin/accounting/journals' },
  { id: 'acct-reports',  Icon: FileBarChart,    label: 'Reports',         path: '/admin/accounting/reports' },
  { id: 'acct-opening',  Icon: Landmark,        label: 'Opening balances', path: '/admin/accounting/opening-balances' },
  { id: 'acct-accounts', Icon: ListTree,        label: 'Chart of accounts', path: '/admin/accounting/accounts' },
  { id: 'acct-assets',   Icon: HardDrive,       label: 'Fixed assets',    path: '/admin/accounting/assets' },
  { id: 'acct-periods',  Icon: CalendarCheck,   label: 'Periods',         path: '/admin/accounting/periods' },
  { id: 'acct-stripe',   Icon: CreditCard,      label: 'Stripe settlements', path: '/admin/accounting/stripe' },
  { id: 'acct-cod',      Icon: Truck,           label: 'COD remittances', path: '/admin/accounting/cod' },
  { id: 'acct-courier',  Icon: Package,         label: 'Courier invoices', path: '/admin/accounting/courier-invoices' },
  { id: 'acct-giftcards', Icon: Gift,           label: 'Gift card settlements', path: '/admin/accounting/gift-card-settlements' },
  { id: 'acct-posting',  Icon: Workflow,        label: 'Posting status',  path: '/admin/accounting/posting' },
  { id: 'my-pay',        Icon: Coins,           label: 'My pay',          path: '/admin/my-pay' },
  { id: 'payroll',       Icon: Wallet,          label: 'Payroll runs',    path: '/admin/payroll' },
  { id: 'pay-profiles',  Icon: UserCog,         label: 'Pay profiles',    path: '/admin/payroll/profiles' },
  { id: 'pay-claims',    Icon: Receipt,         label: 'Claims',          path: '/admin/payroll/claims' },
  { id: 'pay-advances',  Icon: HandCoins,       label: 'Advances',        path: '/admin/payroll/advances' },
  { id: 'pay-tax',       Icon: Percent,         label: 'Tax settings',    path: '/admin/payroll/tax' },
  { id: 'pay-statutory', Icon: Landmark,        label: 'Tax & EOBI payments', path: '/admin/statutory-payments' },
  { id: 'pay-reports',   Icon: FileBarChart,    label: 'Payroll reports', path: '/admin/payroll/reports' },
  { id: 'seo',           Icon: Search,          label: 'SEO',             path: '/admin/seo'           },
  { id: 'guides',        Icon: BookOpen,        label: 'Guides',          path: '/admin/guides'        },
  { id: 'ai-studio',     Icon: Sparkles,        label: 'AI Studio',       path: '/admin/ai-studio'     },
  { id: 'banners',       Icon: ImageIcon,       label: 'Banners',         path: '/admin/banners'       },
  { id: 'home-cards',    Icon: LayoutGrid,      label: 'Home cards',      path: '/admin/home-cards'    },
  { id: 'blog',          Icon: BookOpen,        label: 'Blog',            path: '/admin/blog'          },
  { id: 'careers',       Icon: Briefcase,       label: 'Careers',         path: '/admin/careers'       },
  { id: 'faqs',          Icon: HelpCircle,      label: 'FAQs',            path: '/admin/faqs'          },
  { id: 'email-alerts',  Icon: Mail,            label: 'Email alerts',    path: '/admin/email-alerts'  },
  { id: 'testimonials',  Icon: Quote,          label: 'Testimonials',   path: '/admin/testimonials'  },
  { id: 'announcements', Icon: Bell,            label: 'Announcements',   path: '/admin/announcements' },
  { id: 'academy',       Icon: GraduationCap,   label: 'Edudeen Academy', path: '/admin/academy' },
  { id: 'app-slides',    Icon: Smartphone,      label: 'App Intro Slides', path: '/admin/app-slides'  },
  { id: 'config',        Icon: Settings,        label: 'Platform Config', path: '/admin/config'        },
  { id: 'collaboration', Icon: Users,           label: 'Collaboration',   path: '/admin/collaboration' },
  { id: 'settings',      Icon: UserCog,         label: 'My Settings',     path: '/admin/settings'      },
];

interface AdminModule {
  id:    string;
  label: string;
  Icon:  LucideIcon;
  ids:   AdminNavItem['id'][];
}

// Sidebar presentation only — every route/page listed in ADMIN_NAV above
// still exists and works exactly as before; this only controls how they're
// grouped and revealed. 'settings' is deliberately excluded from every
// module here — "My Settings" moves to the account menu in the sidebar
// footer instead of taking up a primary navigation slot (see AdminSidebar's
// footer + accountMenuItems below). A module with exactly one id (Overview,
// Analytics) renders as a plain link, not a collapsible group — there's
// nothing to expand for a "section" that's really just one page.
export const ADMIN_MODULES: AdminModule[] = [
  { id: 'overview',  label: 'Overview',             Icon: LayoutDashboard, ids: ['overview'] },
  { id: 'sellers',   label: 'Sellers',              Icon: Building2,       ids: ['dispatch', 'postex', 'riders', 'seller-credit', 'operations', 'stores', 'my-stores', 'team-performance'] },
  { id: 'commerce',  label: 'Commerce',             Icon: Store,           ids: ['orders', 'trust', 'marketplace', 'categories', 'refunds', 'shipping-zones', 'pickup-points', 'platform-plans', 'premium', 'ar-studio'] },
  { id: 'people',    label: 'Users & Communication', Icon: Users,          ids: ['users', 'leads', 'moderation', 'messages', 'collaboration'] },
  { id: 'growth',    label: 'Growth',                Icon: TrendingUp,     ids: ['marketing', 'email-alerts', 'picks', 'learning-paths', 'seo', 'guides', 'ai-studio'] },
  { id: 'finance',   label: 'Finance',               Icon: DollarSign,     ids: ['finance', 'monthly-payouts', 'manual-payments', 'bank-payments', 'seller-kyc', 'fx-settings'] },
  { id: 'accounting', label: 'Accounting',          Icon: Calculator,     ids: ['accounting', 'acct-journals', 'acct-reports', 'acct-stripe', 'acct-cod', 'acct-courier', 'acct-opening', 'acct-accounts', 'acct-assets', 'acct-periods', 'acct-posting'] },
  { id: 'payroll',   label: 'Payroll',               Icon: Wallet,         ids: ['my-pay', 'payroll', 'pay-profiles', 'pay-claims', 'pay-advances', 'pay-tax', 'pay-statutory', 'pay-reports'] },
  { id: 'content',   label: 'Content',               Icon: ImageIcon,      ids: ['banners', 'home-cards', 'blog', 'careers', 'faqs', 'testimonials', 'announcements', 'academy', 'app-slides'] },
  { id: 'analytics', label: 'Analytics',             Icon: BarChart3,       ids: ['analytics', 'growth'] },
  { id: 'system',    label: 'System',                Icon: Settings,       ids: ['activity-log', 'config'] },
];

// A nav path may carry a query (e.g. '/admin/finance?tab=monthly-payouts' —
// a Finance tab promoted to its own sidebar entry). Such an item is active only
// when every one of its query params matches; its plain-path sibling
// ('/admin/finance') then steps aside so only one entry is highlighted.
function isPathActive(path: string, pathname: string, search = ''): boolean {
  const [base, query] = path.split('?');
  // A deeper sidebar page (e.g. /admin/accounting/journals) wins over its parent (/admin/accounting).
  const deeper = ADMIN_NAV.some(n => { const b = n.path.split('?')[0]; return b.startsWith(`${base}/`) && pathname.startsWith(b); });
  const baseMatch = base === '/admin' ? pathname === '/admin' : pathname.startsWith(base) && !deeper;
  if (!baseMatch) return false;
  const current = new URLSearchParams(search);
  if (query) {
    let all = true;
    new URLSearchParams(query).forEach((v, k) => { if (current.get(k) !== v) all = false; });
    return all;
  }
  return !ADMIN_NAV.some(n => n.path.includes('?') && n.path.split('?')[0] === base && isPathActive(n.path, pathname, search));
}

function isNavItemActive(item: AdminNavItem, pathname: string, search = '') {
  return isPathActive(item.path, pathname, search);
}

// Which module should be expanded for a given route — the module whose
// child list contains the currently active page. Used both for the
// sidebar's initial state and to re-sync whenever the route changes (e.g.
// navigating via the command palette), without fighting a manual
// expand/collapse the admin made while staying on the same page.
function moduleForPath(pathname: string, search = ''): string | null {
  for (const m of ADMIN_MODULES) {
    if (m.ids.some(id => {
      const item = ADMIN_NAV.find(n => n.id === id);
      return item ? isNavItemActive(item, pathname, search) : false;
    })) return m.id;
  }
  return null;
}

// ── Shared grouped nav menu — the mobile "account hub" content for the admin
// panel, mirroring StoreLayout's StoreNavMenu/StoreSettings pattern: every
// module except 'overview' (its own bottom-nav tab) lives here, reached via
// the bottom nav's "Settings" tab rather than the dashboard — one source of
// truth for the full page list instead of a hamburger-triggered copy of the
// desktop sidebar. `excludeItemIds` lets a caller drop whatever it already
// covers itself (AdminSettings drops 'settings', the page it already is).
export function AdminNavMenu({ excludeItemIds = [] }: { excludeItemIds?: string[] }) {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const hiddenItems = new Set(excludeItemIds);

  return (
    <div className="flex flex-col gap-4">
      {ADMIN_MODULES.filter(m => m.id !== 'overview')
        .map(module => ({ ...module, items: module.ids.map(id => ADMIN_NAV.find(n => n.id === id)).filter((n): n is AdminNavItem => !!n && !hiddenItems.has(n.id) && navAllowed(n.id)) }))
        .filter(module => module.items.length > 0)
        .map(module => (
        <div key={module.id} className="bg-white border border-bone rounded-xl overflow-hidden">
          <div className="px-5 pt-4 pb-2">
            <p className="text-[12px] font-bold text-brand-royal uppercase tracking-[0.15em]">{module.label}</p>
          </div>
          <div className="divide-y divide-bone">
            {module.items.map(item => {
              const active = isNavItemActive(item, pathname, search);
              return (
                <button
                  key={item.id}
                  onClick={() => navigate(item.path)}
                  aria-current={active ? 'page' : undefined}
                  className="w-full flex items-center gap-3 px-5 py-[13px] bg-transparent border-0 cursor-pointer text-left hover:bg-cream transition-colors outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-orange/40"
                >
                  <div className={clsx('w-8 h-8 rounded-[9px] flex items-center justify-center shrink-0', active ? 'bg-brand-orange' : 'bg-brand-pale-orange')}>
                    <item.Icon size={15} className={active ? 'text-white' : 'text-brand-orange'} />
                  </div>
                  <span className={clsx('flex-1 text-[13px] font-medium', active ? 'text-brand-deep-orange' : 'text-charcoal')}>{item.label}</span>
                  <ChevronRight size={15} className="text-slate shrink-0" />
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Mobile bottom tab bar — real navigation for the most frequent
// destinations, same icon-only pattern as SellerBottomNav/StoreBottomNav.
// The last tab ("Settings") is where every other module lives (via
// AdminSettings' own mobile menu) — the dashboard stays a pure glance page,
// it doesn't double as a menu of everything.
const ADMIN_TABS: { id: string; Icon: LucideIcon; label: string; path: string }[] = [
  { id: 'overview',   Icon: LayoutDashboard, label: 'Overview',    path: '/admin'            },
  { id: 'users',      Icon: Users,           label: 'Users',       path: '/admin/users'      },
  { id: 'marketplace',Icon: Store,           label: 'Listings', path: '/admin/marketplace' },
  { id: 'moderation', Icon: Shield,          label: 'Moderation',  path: '/admin/moderation' },
];

function AdminBottomNav() {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { search } = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const isActive = (path: string) => (path === '/admin' ? pathname === '/admin' : pathname.startsWith(path));
  // 5th tab: every admin module, grouped like the desktop sidebar.
  const groups = ADMIN_MODULES.filter(m => m.id !== 'overview').map(m => ({
    label: m.label,
    items: m.ids.map(id => ADMIN_NAV.find(n => n.id === id)).filter((n): n is AdminNavItem => !!n && navAllowed(n.id)).map(n => ({ id: n.id, label: n.label, Icon: n.Icon, active: isNavItemActive(n, pathname, search), onSelect: () => navigate(n.path) })),
  })).filter(g => g.items.length > 0);
  const accountNav = ADMIN_NAV.find(n => n.id === 'settings');
  if (accountNav) {
    groups.push({ label: 'Account', items: [{ id: accountNav.id, label: accountNav.label, Icon: accountNav.Icon, active: isNavItemActive(accountNav, pathname, search), onSelect: () => navigate(accountNav.path) }] });
  }
  const moreActive = !ADMIN_TABS.some(t => isActive(t.path)) && pathname.startsWith('/admin');

  return (
    <nav aria-label="Admin quick navigation" className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-bone pb-[env(safe-area-inset-bottom)]">
      <div className="flex items-stretch">
        {ADMIN_TABS.map(tab => {
          const active = isActive(tab.path);
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => navigate(tab.path)}
              aria-current={active ? 'page' : undefined}
              aria-label={tab.label}
              className="flex-1 flex flex-col items-center justify-center py-[8px] gap-[4px] cursor-pointer bg-transparent border-none outline-none focus-visible:bg-brand-pale-orange"
            >
              <tab.Icon
                size={21}
                strokeWidth={active ? 2.2 : 1.8}
                className={clsx('transition-colors duration-150', active ? 'text-brand-orange' : 'text-slate')}
              />
              <span className={clsx('text-[12px] leading-none font-medium', active ? 'text-brand-orange' : 'text-slate')}>{tab.label}</span>
            </button>
          );
        })}
        <button type="button" onClick={() => setMoreOpen(true)} aria-haspopup="dialog" aria-label="More modules" className="flex-1 flex flex-col items-center justify-center py-[8px] gap-[4px] cursor-pointer bg-transparent border-none outline-none focus-visible:bg-brand-pale-orange">
          <MoreHorizontal size={21} strokeWidth={moreActive ? 2.2 : 1.8} className={clsx('transition-colors duration-150', moreActive ? 'text-brand-orange' : 'text-slate')} />
          <span className={clsx('text-[12px] leading-none font-medium', moreActive ? 'text-brand-orange' : 'text-slate')}>More</span>
        </button>
      </div>
      <MoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} groups={groups} title="All admin modules" />
    </nav>
  );
}

interface AdminSidebarProps { open: boolean; onToggle: () => void; }

// Shared classes for the light "team workspace" rail — navy text/icon on a
// pale-blue fill for the active entry, a soft cream hover otherwise.
const NAV_FOCUS = 'outline-none focus-visible:ring-2 focus-visible:ring-brand-orange/40';
const NAV_ROW_ACTIVE = 'bg-brand-orange text-white shadow-[0_2px_8px_rgba(23,71,113,0.28)]';
const NAV_ROW_IDLE = 'bg-transparent text-carbon hover:bg-[#e3ecf3]';

// Desktop only now — mobile navigation is AdminBottomNav below, a real
// bottom tab bar plus a "Settings" tab that hosts every other module's
// AdminNavMenu, instead of a hamburger-triggered copy of this same rail.
function AdminSidebar({ open, onToggle }: AdminSidebarProps) {
  const navigate     = useNavigate();
  const { pathname, search } = useLocation();
  const { profile, loading: profileLoading } = useGetProfile();
  const { open: paletteOpen, setOpen: setPaletteOpen } = useCommandPalette();
  const logout = useLogout();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  // Accordion state — only the module containing the current page is open
  // by default; re-synced on every route change, but a manual
  // expand/collapse while staying on the same page is left alone.
  const [expandedModuleId, setExpandedModuleId] = useState<string | null>(() => moduleForPath(pathname, search));
  // Sidebar badges (listings, premium proofs, chats, team) come from one shared 60 s poller.
  const badges = useAdminBadges();
  const badgeFor = (id: string) => (id === 'marketplace' ? badges.listings : id === 'premium' ? badges.premium : id === 'collaboration' ? badges.team
    : id === 'finance' ? badges.payouts : id === 'manual-payments' ? badges.proofs : id === 'refunds' ? badges.refunds : id === 'marketing' ? badges.promotions : id === 'seller-kyc' ? badges.kyc : 0);
  /** Where a click on an item that has a badge goes: straight to the waiting items. */
  const badgeTarget = (id: string, path: string, badge: number) => {
    if (!badge) return path;
    if (id === 'premium') return `${path}?tab=payments&status=pending`;
    if (id === 'marketplace') return `${path}?status=pending_review`;
    if (id === 'finance') return `${path}?tab=payouts&payoutStatus=pending`;
    return path;
  };
  useEffect(() => { setExpandedModuleId(moduleForPath(pathname, search)); }, [pathname, search]);

  const handleLogout = async () => {
    setLoggingOut(true);
    await logout('/admin/login');
  };

  const isActive = (path: string) => isPathActive(path, pathname, search);

  const goTo = (path: string) => navigate(path);

  const paletteItems = ADMIN_NAV.filter(item => navAllowed(item.id)).map(item => ({
    id:       item.id,
    label:    item.label,
    icon:     item.Icon,
    onSelect: () => navigate(item.path),
  }));

  const toggleBtn = (
    <button
      type="button"
      onClick={onToggle}
      title={open ? 'Collapse sidebar' : 'Expand sidebar'}
      aria-label={open ? 'Collapse sidebar' : 'Expand sidebar'}
      aria-expanded={open}
      className={clsx('size-8 rounded-md flex items-center justify-center shrink-0 text-slate hover:text-carbon hover:bg-cream transition-colors duration-150 cursor-pointer border-0 bg-transparent', NAV_FOCUS)}
    >
      {open ? <PanelLeftClose size={15} /> : <PanelLeftOpen size={15} />}
    </button>
  );

  const paletteHint = (
    <button
      type="button"
      onClick={() => setPaletteOpen(true)}
      title="Search (Ctrl+K)"
      aria-label="Search admin pages (Ctrl+K)"
      className={clsx(
        'flex items-center gap-1 rounded-md border border-bone bg-white text-slate hover:text-carbon hover:bg-cream transition-colors duration-150 cursor-pointer shrink-0',
        NAV_FOCUS,
        open ? 'px-[7px] py-[3px] text-[12px] font-semibold' : 'size-8 justify-center text-[12px] font-semibold',
      )}
    >
      {open ? '⌘K' : 'K'}
    </button>
  );

  return (
    <>
      <aside
        aria-label="Admin navigation"
        className={clsx(
          'hidden lg:flex bg-[#f3f7fa] border-r border-[#d5dfe6] flex-col shrink-0',
          'transition-[width] duration-300 ease-in-out',
          'h-dvh',
          open ? 'w-[236px]' : 'w-[64px]',
        )}
      >

        {/* Header: Edudeen lockup + workspace label, palette + collapse toggle */}
        {open ? (
          <div className="px-4 pt-5 pb-4 shrink-0 border-b border-bone">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => goTo('/admin')}
                aria-label="Edudeen team workspace — overview"
                className={clsx('flex-1 min-w-0 flex items-center bg-transparent border-0 p-0 cursor-pointer rounded-md', NAV_FOCUS)}
              >
                <EdudeenLogo size={24} />
              </button>
              {paletteHint}
              {toggleBtn}
            </div>
            <p className="mt-3 text-[12px] font-bold text-brand-royal uppercase tracking-[0.15em]">Team workspace</p>
          </div>
        ) : (
          <div className="pt-5 pb-4 flex flex-col items-center gap-[6px] shrink-0 border-b border-bone">
            <button
              type="button"
              onClick={() => goTo('/admin')}
              aria-label="Edudeen team workspace — overview"
              className={clsx('bg-transparent border-0 p-0 cursor-pointer rounded-md mb-1', NAV_FOCUS)}
            >
              <EdudeenIcon size={30} />
            </button>
            {paletteHint}
            {toggleBtn}
          </div>
        )}

        {/* Nav — module-based accordion. Each module is either a single
            direct link (Overview, Analytics — nothing to expand) or a
            collapsible group; only one group is open at a time. */}
        <nav aria-label="Admin sections" className={clsx('flex-1 overflow-y-auto py-3', open ? 'px-3' : 'px-[10px]')}>
          {ADMIN_MODULES.map(module => {
            const children = module.ids
              .map(id => ADMIN_NAV.find(n => n.id === id))
              .filter((n): n is AdminNavItem => !!n && navAllowed(n.id));
            if (!children.length) return null;

            const single = children.length === 1 ? children[0] : null;

            if (single) {
              const active = isActive(single.path);
              return (
                <button
                  key={module.id}
                  type="button"
                  onClick={() => goTo(single.path)}
                  title={!open ? module.label : undefined}
                  aria-label={module.label}
                  aria-current={active ? 'page' : undefined}
                  className={clsx(
                    'w-full flex items-center gap-[10px] py-[9px] px-[10px] rounded-lg mb-0.5 border-none text-left',
                    'cursor-pointer transition-colors duration-150 active:scale-[0.98]',
                    NAV_FOCUS,
                    !open && 'justify-center px-0',
                    active ? NAV_ROW_ACTIVE : NAV_ROW_IDLE,
                  )}
                >
                  <module.Icon size={16} className={clsx('shrink-0', active ? 'text-white' : 'text-charcoal')} />
                  {open && (
                    <span className={clsx('text-[13px] flex-1 truncate', active ? 'font-semibold' : 'font-medium')}>
                      {module.label}
                    </span>
                  )}
                </button>
              );
            }

            const expanded = open && expandedModuleId === module.id;
            const moduleHasActive = children.some(c => isActive(c.path));
            const groupId = `admin-nav-group-${module.id}`;

            return (
              <div key={module.id} className="mb-0.5">
                <button
                  type="button"
                  onClick={() => {
                    if (!open) {
                      // Collapsed icon-rail: reopen the sidebar straight into this module.
                      onToggle();
                      setExpandedModuleId(module.id);
                      return;
                    }
                    setExpandedModuleId(curr => (curr === module.id ? null : module.id));
                  }}
                  title={!open ? module.label : undefined}
                  aria-label={module.label}
                  aria-expanded={expanded}
                  aria-controls={groupId}
                  className={clsx(
                    'w-full flex items-center gap-[10px] py-[9px] px-[10px] rounded-lg border-none text-left',
                    'cursor-pointer transition-colors duration-150 active:scale-[0.98]',
                    NAV_FOCUS,
                    !open && 'justify-center px-0',
                    !open && moduleHasActive
                      ? NAV_ROW_ACTIVE
                      : clsx('bg-transparent hover:bg-[#e3ecf3] text-carbon', moduleHasActive && 'bg-[#e3ecf3]'),
                  )}
                >
                  <module.Icon size={16} className={clsx('shrink-0', moduleHasActive ? 'text-brand-orange' : 'text-charcoal')} />
                  {open && (
                    <>
                      <span className={clsx('text-[13px] flex-1 truncate', moduleHasActive ? 'font-semibold' : 'font-medium')}>
                        {module.label}
                      </span>
                      <ChevronDown
                        size={14}
                        className={clsx('shrink-0 text-graphite transition-transform duration-200', expanded && 'rotate-180')}
                      />
                    </>
                  )}
                </button>

                {expanded && (
                  <div id={groupId} role="group" aria-label={module.label} className="mt-0.5 mb-1 ml-[18px] pl-[10px] border-l-2 border-[#cdd9e2] flex flex-col gap-0.5">
                    {children.map(item => {
                      const active = isActive(item.path);
                      const badge = badgeFor(item.id);
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => goTo(badgeTarget(item.id, item.path, badge))}
                          aria-current={active ? 'page' : undefined}
                          className={clsx(
                            'w-full flex items-center gap-[8px] py-[8px] px-[9px] rounded-lg border-none text-left',
                            'cursor-pointer transition-colors duration-150 active:scale-[0.98]',
                            NAV_FOCUS,
                            active ? NAV_ROW_ACTIVE : NAV_ROW_IDLE,
                          )}
                        >
                          <item.Icon size={14} className={clsx('shrink-0', active ? 'text-white' : 'text-charcoal')} />
                          <span className={clsx('text-[13px] flex-1 truncate', active ? 'font-semibold' : 'font-medium')}>
                            {item.label}
                          </span>
                          {badge > 0 && (
                            <span aria-label={item.id === 'messages' ? `${badge} unread` : item.id === 'collaboration' ? `${badge} need your attention` : `${badge} waiting for review`} className={clsx('text-[12px] font-bold px-[6px] py-[1px] rounded-full leading-[14px] shrink-0', active ? 'bg-white text-brand-orange' : 'bg-info text-white')}>
                              {badge > 99 ? '99+' : badge}
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </nav>

        {/* User footer — the row itself is a direct link to My Settings,
            plus a copy-email control and a separate Logout button. */}
        <div className="px-3 py-3 border-t border-bone shrink-0">
          <div className={clsx('flex items-center gap-1', !open && 'flex-col gap-2')}>
            <button
              type="button"
              onClick={() => goTo('/admin/settings')}
              title="My Settings"
              aria-label="My Settings"
              aria-current={isActive('/admin/settings') ? 'page' : undefined}
              className={clsx(
                'flex items-center gap-2 rounded-lg py-1.5 px-1 border-none text-left flex-1 min-w-0 bg-transparent',
                'cursor-pointer transition-colors duration-150 hover:bg-[#e3ecf3]',
                NAV_FOCUS,
                !open && 'flex-col justify-center',
                isActive('/admin/settings') && 'bg-[#e3ecf3]',
              )}
            >
              <div className="size-8 rounded-full shrink-0 bg-brand-orange flex items-center justify-center overflow-hidden text-[12px] font-bold text-white">
                {profileLoading
                  ? <div className="animate-pulse w-full h-full bg-bone" />
                  : profile?.profileImage
                    ? <img loading="lazy" decoding="async" src={profile.profileImage} alt={profile.name} className="w-full h-full object-cover" />
                    : (profile?.name?.slice(0, 2).toUpperCase() ?? 'AD')}
              </div>
              {open && (
                <div className="flex-1 min-w-0">
                  {profileLoading ? (
                    <>
                      <div className="animate-pulse w-20 h-[11px] rounded-[3px] bg-bone mb-1" />
                      <div className="animate-pulse w-[110px] h-[9px] rounded-[3px] bg-bone" />
                    </>
                  ) : (
                    <>
                      <p className="text-[12.5px] font-semibold text-carbon leading-[1.3] truncate">{profile?.name ?? 'Admin'}</p>
                      <p className="text-[12px] text-slate leading-[1.3] truncate">{profile?.email ?? '—'}</p>
                    </>
                  )}
                </div>
              )}
            </button>
            {open && profile?.email && (
              <CopyIconButton value={profile.email} title="Copy email" size={13} className="text-slate hover:text-carbon" />
            )}
            <button
              type="button"
              onClick={() => setShowLogoutConfirm(true)}
              title="Logout"
              aria-label="Logout"
              className={clsx('size-8 rounded-md flex items-center justify-center shrink-0 text-slate hover:text-error hover:bg-error-bg transition-colors duration-150 cursor-pointer border-0 bg-transparent', NAV_FOCUS)}
            >
              <LogOut size={14} />
            </button>
          </div>
        </div>
      </aside>

      <CommandPalette items={paletteItems} open={paletteOpen} onClose={() => setPaletteOpen(false)} />

      {showLogoutConfirm && (
        <Modal title="Log out?" onClose={() => setShowLogoutConfirm(false)} footer={
          <>
            <Button variant="ghost" onClick={() => setShowLogoutConfirm(false)} disabled={loggingOut}>Cancel</Button>
            <Button variant="primary" onClick={handleLogout} loading={loggingOut}>Logout</Button>
          </>
        }>
          <p className="text-[13px] text-slate">You'll need to sign in again to access the admin panel.</p>
        </Modal>
      )}
    </>
  );
}

export function AdminLayout() {
  const { me } = useAdminAccess(); // loads the signed-in person's permissions; the sidebar hides what they can't use
  const approvalToast = useToast();
  useEffect(() => {
    const on = (e: Event) => approvalToast.success(String((e as CustomEvent).detail ?? 'Sent for approval.'));
    window.addEventListener('edudeen:approval-required', on);
    return () => window.removeEventListener('edudeen:approval-required', on);
  }, [approvalToast]);
  // Only the dashboard's own content area scrolls — never the page around it.
  useLockPageScroll();
  const { pathname: currentPath } = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const toggle = () => setSidebarOpen(o => !o);

  const user = TokenStorage.getUser<{ role?: AppRole }>();
  if (!TokenStorage.isLoggedIn() || user?.role !== 'admin') {
    return <Navigate to={`/admin/login?redirect=${encodeURIComponent(currentPath)}`} replace />;
  }
  // Riders have no admin panel: their account opens the Rider app.
  if (isRiderOnly(me)) return <Navigate to="/rider" replace />;

  return (
    <ReauthProvider>
    <div className={clsx('flex bg-white overflow-hidden', 'h-dvh')}>
      <AdminSidebar open={sidebarOpen} onToggle={toggle} />
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <PlatformTopBar variant="admin" showAccount />
        {/* Mobile top bar — brand only; navigation lives in AdminBottomNav. */}
        <div className="lg:hidden shrink-0 flex items-center justify-between gap-3 px-4 py-2.5 bg-white border-b border-bone">
          <EdudeenLogo size={20} />
          <span className="text-[12px] font-bold text-brand-royal uppercase tracking-[0.15em]">Team workspace</span>
        </div>
        <main id="admin-main" className="flex-1 overflow-y-auto overscroll-contain pb-[72px] lg:pb-10">
          <Suspense fallback={null}><Outlet /></Suspense>
        </main>
      </div>
      <AdminBottomNav />
    </div>
    </ReauthProvider>
  );
}

import { useState, useEffect, useLayoutEffect, useContext, createContext, useRef, useMemo, useCallback, type ReactNode, Suspense } from 'react';
import { IncomingOrderAlert } from '@/features/dispatch/IncomingOrderAlert';
import { PageTabsCtx } from './PageTabsContext';
import { Outlet, Navigate, Link, useNavigate, useLocation, useParams } from 'react-router-dom';
import { TokenStorage, type AppRole } from '@/api/services/auth';
import { clsx } from 'clsx';
import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard, Package, ShoppingBag, Users, BarChart2,
  Settings, Sparkles, ChevronLeft, ChevronRight,
  Megaphone, Star, Search, Wallet, Truck, Boxes, Palette,
  MessageSquare, FolderTree, Undo2, CreditCard,
  HeartPulse, GraduationCap, ShieldCheck, Lock, ArrowRightLeft, ScanLine, MoreHorizontal, PanelLeftClose, Loader2, PanelLeftOpen, AlertTriangle, AlertCircle, XCircle, Clock, LogOut,
} from 'lucide-react';
import { EdudeenIcon, EdudeenLogo } from '@/components/comman/ui/EdudeenLogo';
import { apiGetStoreById, apiGetMyStores, type StoreData } from '@/api/services/store';
import { apiGetAiStudioCredits } from '@/api/services/aiStudio';
import { apiGetStoreEntitlements } from '@/api/services/platformPlans';
import { useAiFeatures } from '@/hooks/useAiFeatures';
import { useCommandPalette } from '@/hooks/useCommandPalette';
import { useLogout } from '@/hooks/auth/useLogout';
import { AnnouncementBanner, Modal, Button } from '@/components/comman/ui';
import { ActAsBanner } from '@/features/seller/components/ActAsBanner';
import { getActAsSession } from '@/utils/authCookie';
import { storeColor } from '@/utils/storeIdentity';
import { PlatformTopBar } from '@/components/comman/ui/PlatformTopBar';
import { MoreSheet } from '@/components/comman/ui/MoreSheet';
import { useLockPageScroll } from '@/hooks/useLockPageScroll';
import { CommandPalette, type CommandPaletteItem } from '@/components/comman/ui/CommandPalette';
import { StoreWorkspaceCtx, useStoreWorkspace } from './StoreWorkspaceContext';
import { SellerStoreRedirect } from '@/router/SellerStoreRedirect';
import { useStorePlan, sidebarPlanInfo } from '@/hooks/store/useStorePlan';
import { useStoreVisibility } from '@/hooks/store/useStoreVisibility';
import { useStoreCampaigns } from '@/hooks/store/useStoreCampaigns';
import { useStoreActionItems } from '@/hooks/store/useStoreDashboardSummary';

// ── Store Workspace Context ───────────────────────────────────────────────────
// Defined in ./StoreWorkspaceContext (see the note there); re-exported so every
// existing `import { useStoreWorkspace } from '@/components/layouts/StoreLayout'` keeps working.
export { useStoreWorkspace };

// ── Sidebar Nav ───────────────────────────────────────────────────────────────
export interface NavItem {
  id: string; Icon: LucideIcon; label: string; path: string;
  /** Item only shows when the store has this kind of product (the route itself always stays reachable). */
  visibleIf?: 'physical' | 'digital';
  /** Plan entitlement flag; a `false` flag shows a small lock instead of hiding the item. */
  lockedBy?: string;
  /** One of the phone bottom-bar tabs (everything else lives in "More"). */
  phone?: boolean;
}

// ONE config: desktop sidebar, collapsed rail, phone "More" sheet, phone bottom bar and Ctrl+K all read this.
export const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: 'Overview',
    items: [
      { id: 'dashboard', Icon: LayoutDashboard, label: 'Dashboard', path: 'dashboard', phone: true },
      { id: 'analytics', Icon: BarChart2,       label: 'Analytics', path: 'analytics' },
      { id: 'health',    Icon: HeartPulse,      label: 'Store Health', path: 'health' },
    ],
  },
  {
    group: 'Orders',
    items: [
      { id: 'orders',   Icon: ShoppingBag, label: 'Orders',   path: 'orders', phone: true },
      { id: 'returns',  Icon: Undo2,       label: 'Returns',  path: 'returns' },
      { id: 'shipping', Icon: Truck,       label: 'Shipping', path: 'shipping' },
    ],
  },
  {
    group: 'Products',
    items: [
      { id: 'products',   Icon: Package,    label: 'Products',             path: 'products', phone: true },
      { id: 'inventory',  Icon: Boxes,      label: 'Inventory',            path: 'inventory', visibleIf: 'physical' },
      { id: 'categories', Icon: FolderTree, label: 'Categories & Bundles', path: 'categories' },
      { id: 'shopify',    Icon: ArrowRightLeft, label: 'Move from Shopify', path: 'shopify' },
      { id: 'ar',         Icon: ScanLine,   label: 'AR Studio',            path: 'ar' },
    ],
  },
  {
    group: 'Customers',
    items: [
      { id: 'customers', Icon: Users,         label: 'Customers',           path: 'customer/list' },
      { id: 'students',  Icon: GraduationCap, label: 'Students',            path: 'students', visibleIf: 'digital' },
      { id: 'reviews',   Icon: Star,         label: 'Reviews & Questions', path: 'reviews' },
      { id: 'messages',  Icon: MessageSquare, label: 'Messages',            path: 'messages', phone: true },
    ],
  },
  {
    group: 'Marketing',
    items: [
      { id: 'marketing', Icon: Megaphone, label: 'Marketing', path: 'marketing' },
      { id: 'seo',       Icon: Search,    label: 'SEO',       path: 'seo', lockedBy: 'advancedSeoToolsAllowed' },
      { id: 'ai',        Icon: Sparkles,  label: 'AI Studio', path: 'ai/studio' },
    ],
  },
  {
    group: 'Storefront',
    items: [
      { id: 'store-builder', Icon: Palette, label: 'Customize Store', path: 'storebuilder' },
    ],
  },
  {
    group: 'Finance',
    items: [
      // One page: balance, monthly statement, transactions, payout method.
      { id: 'earnings',     Icon: Wallet,     label: 'Earnings',       path: 'finance' },
      { id: 'verification', Icon: ShieldCheck, label: 'Verification (KYC)', path: 'verification' },
      { id: 'plan-billing', Icon: CreditCard, label: 'Plan & Billing', path: 'plan-billing' },
    ],
  },
  {
    group: 'Learn',
    items: [
      { id: 'academy', Icon: GraduationCap, label: 'Edudeen Academy', path: 'academy' },
    ],
  },
  {
    group: 'Settings',
    items: [
      { id: 'settings', Icon: Settings, label: 'Store Settings', path: 'settings' },
    ],
  },
];

// ── Shared nav state (one fetch for sidebar + phone bars): plan locks, product-type visibility, badges. ──
interface StoreNavState {
  entitlements: Record<string, unknown> | null;
  isLocked: (item: NavItem) => boolean;
  isVisible: (item: NavItem, active: boolean) => boolean;
  /** Item id -> count (orders = to ship, returns = pending requests, messages = unread chats). */
  badges: Record<string, number>;
}
const StoreNavCtx = createContext<StoreNavState | null>(null);
function useStoreNav(): StoreNavState {
  const v = useContext(StoreNavCtx);
  if (!v) throw new Error('useStoreNav outside StoreNavProvider');
  return v;
}

function StoreNavProvider({ children }: { children: ReactNode }) {
  const { store, storeId } = useStoreWorkspace();
  const [entitlements, setEntitlements] = useState<Record<string, unknown> | null>(null);
  useEffect(() => {
    if (!storeId) return;
    let cancelled = false;
    apiGetStoreEntitlements(storeId).then(res => { if (!cancelled) setEntitlements(res.data ?? null); }).catch(() => {});
    return () => { cancelled = true; };
  }, [storeId]);
  // Orders / Returns / Messages badges come from ONE light request (GET /action-items); the Dashboard's Action-required card
  // reads the same copy. No per-page conversation list or full summary is fetched just for badges.
  const { items: actionItems } = useStoreActionItems(storeId);
  const toShip = actionItems?.ordersToShip ?? 0;
  const returnsPending = actionItems?.returnsPending ?? 0;
  const unreadMessages = actionItems?.unreadMessages ?? 0;

  const value = useMemo<StoreNavState>(() => {
    const types = (store as { productTypes?: string[] } | null)?.productTypes;
    // Unknown product types -> show it (never hide a tool because data has not loaded).
    // Stored store.productTypes values are 'physical_products' / 'digital_downloads' / 'educational_resources' (not 'physical').
    const hasPhysical = !types || types.length === 0 || types.includes('physical_products');
    const hasDigital = !types || types.length === 0 || types.some(t => t === 'digital_downloads' || t === 'educational_resources');
    return {
      entitlements,
      isLocked: item => !!item.lockedBy && entitlements?.[item.lockedBy] === false,
      // Plan & Billing (card charges) is locked in an admin "manage as seller" session.
      isVisible: (item, active) => ((item.id === 'plan-billing' && !!getActAsSession()) || (item.id === 'earnings' && getActAsSession()?.kind === 'collaborator')) ? false : active
        || (item.visibleIf === 'physical' ? hasPhysical : item.visibleIf === 'digital' ? hasDigital : true),
      badges: { orders: toShip, returns: returnsPending, messages: unreadMessages },
    };
  }, [store, entitlements, toShip, returnsPending, unreadMessages]);
  return <StoreNavCtx.Provider value={value}>{children}</StoreNavCtx.Provider>;
}

// ── Shared grouped nav menu — the mobile "account hub" content for a store
// workspace, reused wherever the full list of store sections needs to be
// browsable (currently StoreSettings' mobile menu) — one source of truth
// instead of a duplicate copy per page, per the project's "never create
// duplicate logic" rule. `excludeGroups` always drops 'Overview' (Dashboard
// has its own bottom-nav tab, Analytics is reachable from the dashboard
// page's own metric cards) plus whatever else the caller already covers
// some other way (e.g. StoreSettings excludes 'settings' from Settings
// group since its own General tab already covers that destination).
export function StoreNavMenu({ storeId, onNavigate, excludeGroups = [], excludeItemIds = [] }: {
  storeId: string; onNavigate?: () => void;
  excludeGroups?: string[]; excludeItemIds?: string[];
}) {
  const navigate = useNavigate();
  const nav = useStoreNav();
  const hiddenGroups = new Set(['Overview', ...excludeGroups]);
  const hiddenItems = new Set(excludeItemIds);
  return (
    <div className="flex flex-col gap-4">
      {NAV.filter(section => !hiddenGroups.has(section.group))
        .map(section => ({ ...section, items: section.items.filter(item => !hiddenItems.has(item.id) && nav.isVisible(item, false)) }))
        .filter(section => section.items.length > 0)
        .map(section => (
        <div key={section.group} className="bg-white border border-bone rounded-2xl overflow-hidden">
          <div className="px-5 pt-4 pb-2">
            <p className="text-[12px] font-bold text-slate uppercase tracking-[0.06em]">{section.group}</p>
          </div>
          <div className="divide-y divide-[#f3f2ec]">
            {section.items.map(item => {
              const go = () => {
                onNavigate?.();
                navigate(`/store/${storeId}/${item.path}`);
              };
              return (
                <button
                  key={item.id}
                  onClick={go}
                  className="w-full flex items-center gap-3 px-5 py-[13px] bg-transparent border-0 cursor-pointer text-left hover:bg-cream transition-colors"
                >
                  <div className="w-8 h-8 rounded-[9px] bg-brand-pale-orange flex items-center justify-center shrink-0">
                    <item.Icon size={15} className="text-brand-orange" />
                  </div>
                  <span className="flex-1 text-[13px] font-medium text-charcoal">{item.label}</span>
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
// destinations, same icon-only pattern as SellerBottomNav. The last tab
// ("Settings") is where every OTHER section lives (Sales/Catalog/Customers/
// Growth/Finance) via StoreSettings'
// own mobile menu — Dashboard itself stays a pure metrics page, it doesn't
// double as a menu of everything.
const STORE_TABS: NavItem[] = NAV.flatMap(g => g.items).filter(i => i.phone);

function StoreBottomNav() {
  const navigate = useNavigate();
  const { pathname, search } = useLocation();
  const { storeId } = useStoreWorkspace();
  const nav = useStoreNav();

  const isActive = (path: string) => isNavItemActive(path, pathname, search, storeId);

  const goToTab = (path: string) => navigate(`/store/${storeId}/${path}`);
  const [moreOpen, setMoreOpen] = useState(false);
  // 5th tab: every tool, grouped as in the desktop sidebar (same config, same visibility/lock rules).
  // Dashboard is already a bottom-bar tab, but Analytics + Store Health (same group) must stay reachable on phones.
  const groups = NAV.map(g => ({
    label: g.group,
    items: g.items
      .filter(i => i.id !== 'dashboard' && nav.isVisible(i, isActive(i.path)))
      .map(i => ({
        id: i.id, label: i.label, Icon: i.Icon,
        active: isActive(i.path),
        locked: nav.isLocked(i),
        badge: nav.badges[i.id] ?? 0,
        onSelect: () => navigate(`/store/${storeId}/${i.path}`),
      })),
  })).filter(g => g.items.length > 0);
  const moreActive = !STORE_TABS.some(t => isActive(t.path)) && pathname.startsWith(`/store/${storeId}/`);

  return (
    <nav data-chat-avoid className="lg:hidden fixed bottom-0 left-0 right-0 z-50 bg-white border-t border-bone [padding-bottom:env(safe-area-inset-bottom)]">
      <div className="flex items-stretch">
        {STORE_TABS.map(tab => {
          const active = isActive(tab.path);
          const badge = nav.badges[tab.id] ?? 0;
          return (
            <button
              key={tab.id}
              onClick={() => goToTab(tab.path)}
              aria-current={active ? 'page' : undefined}
              aria-label={badge > 0 ? `${tab.label}, ${badge} waiting` : tab.label}
              className="relative flex-1 flex flex-col items-center justify-center py-[8px] gap-[4px] cursor-pointer bg-transparent border-none focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-royal"
            >
              <span className="relative">
                <tab.Icon
                  size={21}
                  strokeWidth={active ? 2.2 : 1.8}
                  className={clsx('transition-colors duration-150', active ? 'text-brand-orange' : 'text-slate')}
                />
                {badge > 0 && <span className="absolute -top-1 -end-2 min-w-[16px] h-4 px-1 rounded-full bg-brand-green text-white text-[12px] font-bold leading-4 text-center" aria-hidden>{badge > 9 ? '9+' : badge}</span>}
              </span>
              <span className={clsx('text-[12px] leading-none font-medium', active ? 'text-brand-orange' : 'text-slate')}>{tab.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMoreOpen(true)}
          aria-haspopup="dialog"
          aria-label="More tools"
          className="flex-1 flex flex-col items-center justify-center py-[8px] gap-[4px] cursor-pointer bg-transparent border-none focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-royal"
        >
          <MoreHorizontal size={21} strokeWidth={moreActive ? 2.2 : 1.8} className={clsx('transition-colors duration-150', moreActive ? 'text-brand-orange' : 'text-slate')} />
          <span className={clsx('text-[12px] leading-none font-medium', moreActive ? 'text-brand-orange' : 'text-slate')}>More</span>
        </button>
      </div>
      <MoreSheet open={moreOpen} onClose={() => setMoreOpen(false)} groups={groups} title="All store tools" />
    </nav>
  );
}

function buildPaletteItems(
  navigate: (path: string) => void,
  storeId: string,
): CommandPaletteItem[] {
  const result: CommandPaletteItem[] = [];
  NAV.forEach(section => {
    section.items.forEach(item => {
      result.push({
        id:       item.id,
        label:    item.label,
        group:    section.group,
        icon:     item.Icon,
        onSelect: () => navigate(item.path.startsWith('/') ? item.path : `/store/${storeId}/${item.path}`),
      });
    });
  });
  return result;
}

// A nav path may carry a query (e.g. 'finance?tab=earnings'). Such an item is
// active only when that query matches; its query-less sibling on the same
// route ('finance') is active only when no query-carrying sibling matches.
const ALL_NAV_PATHS = NAV.flatMap(s => s.items.map(i => i.path));

function queryMatches(query: string, search: string) {
  const want = new URLSearchParams(query);
  const have = new URLSearchParams(search);
  for (const [k, v] of want) if (have.get(k) !== v) return false;
  return true;
}

function isNavItemActive(path: string, pathname: string, search: string, storeId: string) {
  if (path.startsWith('/')) return pathname === path || pathname.startsWith(path + '/');
  const [seg, query] = path.split('?');
  // Merged pages (e.g. Questions lives under Reviews) keep their parent entry highlighted.
  const MERGED: Record<string, string> = { questions: 'reviews', collections: 'categories', bundles: 'categories', loyalty: 'marketing', 'customer/shopify': 'customer/list' };
  const base = `/store/${storeId}/`;
  // Multi-segment routes (e.g. 'ai/studio') compare as many segments as the nav path has.
  const cur = pathname.startsWith(base) ? pathname.slice(base.length).split('/').slice(0, seg.split('/').length).join('/') : '';
  if ((MERGED[cur] ?? cur) !== seg) return false;
  // The only nav entry for this route stays highlighted whatever tab is open.
  const siblings = ALL_NAV_PATHS.filter(p => p.split('?')[0] === seg);
  if (siblings.length === 1) return true;
  if (query) return queryMatches(query, search);
  return !ALL_NAV_PATHS.some(p => {
    const [s, q] = p.split('?');
    return s === seg && !!q && queryMatches(q, search);
  });
}

// ── Sidebar ───────────────────────────────────────────────────────────────────
// Desktop only now — mobile navigation is the "menu" list on StoreDashboard
// (mirrors the buyer Account section's redesign: a real native-app menu
// screen + back-arrow drill-in, not a hamburger-triggered copy of this rail).
interface StoreSidebarProps { open: boolean; onToggle: () => void; }

function StoreSidebar({ open, onToggle }: StoreSidebarProps) {
  const navigate     = useNavigate();
  const { pathname, search } = useLocation();
  const { store, storeId, loading } = useStoreWorkspace();
  const { sub: planSub, loaded: planLoaded } = useStorePlan(storeId);
  const { open: paletteOpen, setOpen: setPaletteOpen } = useCommandPalette();
  const paletteItems = buildPaletteItems(navigate, storeId);
  const logout = useLogout();
  const [showLogoutConfirm, setShowLogoutConfirm] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogout = async () => {
    setLoggingOut(true);
    // Seller-only web login (see LoginPage's SELLER_ONLY_LOGIN) — a signed-out
    // seller belongs back at /login, not the public homepage default.
    await logout('/login');
  };

  const isActive = (path: string) => isNavItemActive(path, pathname, search, storeId);
  // Keep the active item fully inside the scrolling nav when the route changes.
  const navRef = useRef<HTMLElement>(null);
  useEffect(() => {
    navRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' });
  }, [pathname, search]);
  // Admin sale campaigns this store hasn't joined yet — shown as a badge on
  // Marketing, which then opens straight on the Platform Sales tab.
  const { needsAction: campaignsToJoin } = useStoreCampaigns(storeId);
  const itemTarget = (item: NavItem) =>
    item.path.startsWith('/') ? item.path
      : item.id === 'marketing' && campaignsToJoin > 0 ? `/store/${storeId}/marketing?tab=platform`
      : `/store/${storeId}/${item.path}`;

  const initials   = store?.name?.slice(0, 2).toUpperCase() ?? '..';
  // In a store tab opened by staff / a team member: the store's own colour on the card, matching the banner and tab icon.
  const [actAsStore] = useState(() => getActAsSession()?.storeId ?? null);
  const tabColor = actAsStore ? storeColor(actAsStore) : null;
  const badgeStyle = tabColor ? { background: tabColor.solid, color: '#fff' } : undefined;
  // Real plan allowance from entitlements (monthlyAllowance: -1 = unlimited,
  // 0/unknown = no fixed max) — never a made-up ceiling.
  const [aiCredits, setAiCredits] = useState<{ monthlyAllowance: number; balance: number } | null>(null);
  const [creditsState, setCreditsState] = useState<'loading' | 'ready' | 'error'>('loading');
  // Server-side AI switch (shared 60s cache): when AI is not configured the widget is hidden and no credits request is made.
  const { loading: aiLoading, available: aiAvailable } = useAiFeatures(storeId);
  useEffect(() => {
    if (!storeId || aiLoading || !aiAvailable) return;
    let cancelled = false;
    setCreditsState('loading');
    // Same wallet AI Studio and Store Settings read (one source of truth).
    apiGetAiStudioCredits(storeId)
      .then(res => {
        if (cancelled) return;
        setAiCredits(res.data ? { monthlyAllowance: res.data.monthlyAllowance, balance: res.data.balance } : null);
        setCreditsState(res.data ? 'ready' : 'error');
      })
      .catch(() => { if (!cancelled) setCreditsState('error'); });
    return () => { cancelled = true; };
  }, [storeId, aiLoading, aiAvailable]);
  const nav = useStoreNav();
  const entitlements = nav.entitlements;
  const planInfo = sidebarPlanInfo(planSub, storeId, typeof entitlements?.currentPlanName === 'string' ? entitlements.currentPlanName : null);
  const credits    = aiCredits?.balance ?? 0;
  const maxCredits = aiCredits && aiCredits.monthlyAllowance > 0 ? aiCredits.monthlyAllowance : null;
  const unlimited  = aiCredits?.monthlyAllowance === -1;
  const pct        = maxCredits ? Math.min(100, Math.round((credits / maxCredits) * 100)) : 0;

  const toggleBtn = (
    <button
      onClick={onToggle}
      title={open ? 'Collapse sidebar' : 'Expand sidebar'}
      aria-label={open ? 'Collapse sidebar' : 'Expand sidebar'}
      className="size-8 rounded-lg flex items-center justify-center shrink-0 text-slate hover:text-carbon hover:bg-cream transition-colors cursor-pointer"
    >
      {open ? <PanelLeftClose size={16} /> : <PanelLeftOpen size={16} />}
    </button>
  );

  return (
    <>
      <aside className={clsx(
        'hidden lg:flex bg-[#f3f7fa] border-r border-[#d5dfe6] flex-col shrink-0',
        'transition-[width] duration-300 ease-in-out',
        'h-dvh',
        open ? 'w-[248px]' : 'w-[68px]',
      )}>

        {/* Brand row — Edudeen lockup + collapse toggle. */}
        {open ? (
          <div className="px-5 pt-5 pb-4 shrink-0 flex items-center justify-between gap-2">
            <EdudeenLogo size={22} />
            {toggleBtn}
          </div>
        ) : (
          <div className="flex flex-col items-center gap-3 pt-5 pb-3 shrink-0">
            <EdudeenIcon size={28} />
            {toggleBtn}
          </div>
        )}

        {/* Store identity — which workspace you're in. */}
        {open ? (
          <div className="px-4 pb-4 shrink-0">
            <div
              className="flex items-center gap-[10px] rounded-xl border border-bone px-3 py-[10px]"
              style={tabColor ? { boxShadow: `inset 4px 0 0 ${tabColor.solid}`, borderColor: tabColor.border } : undefined}
            >
              <div style={badgeStyle} className="size-9 rounded-[9px] shrink-0 bg-brand-pale-orange overflow-hidden flex items-center justify-center text-[13px] font-bold text-brand-orange">
                {loading
                  ? <div className="animate-pulse size-9 bg-bone rounded-[9px]" />
                  : store?.logo
                    ? <img loading="lazy" decoding="async" src={store.logo} className="w-full h-full object-cover" alt="" />
                    : initials}
              </div>
              <div className="flex-1 min-w-0">
                {loading ? (
                  <>
                    <div className="animate-pulse w-[90px] h-3 rounded-[3px] bg-bone mb-[5px]" />
                    <div className="animate-pulse w-[55px] h-[10px] rounded-[3px] bg-bone" />
                  </>
                ) : (
                  <>
                    <p className="text-[13px] font-bold text-carbon leading-[1.3] truncate">{store?.name ?? 'Loading…'}</p>
                    <p className="text-[12px] text-slate leading-[1.3] truncate">
                      {!planLoaded ? (
                        <span aria-hidden className="inline-block align-middle h-[10px] w-24 rounded bg-mist animate-pulse" />
                      ) : (
                        <>
                          {planInfo.text}
                          {planInfo.to && planInfo.cta && (
                            <>{planInfo.text ? ' · ' : ''}<Link to={planInfo.to} className="font-semibold text-brand-royal underline">{planInfo.cta}</Link></>
                          )}
                          {!planInfo.to && store?.slug ? `${planInfo.text ? ' · ' : ''}/${store.slug}` : ''}
                        </>
                      )}
                    </p>
                  </>
                )}
              </div>
            </div>
          </div>
        ) : (
          <div className="flex justify-center pb-3 shrink-0">
            <div
              title={store?.name}
              style={tabColor ? { ...badgeStyle, boxShadow: `0 0 0 2px ${tabColor.border}` } : undefined}
              className="size-9 rounded-[9px] shrink-0 bg-brand-pale-orange overflow-hidden flex items-center justify-center text-[12px] font-bold text-brand-orange"
            >
              {loading ? '…' : store?.logo ? <img loading="lazy" decoding="async" src={store.logo} className="w-full h-full object-cover" alt="" /> : initials}
            </div>
          </div>
        )}

        {/* Nav */}
        <nav
          aria-label="Store workspace"
          ref={navRef}
          className={clsx('flex-1 overflow-y-auto pb-4', open ? 'px-3 pt-1' : 'px-[12px] pt-1')}
        >
          {NAV.map(section => {
            const mainItems = section.items.filter(i => nav.isVisible(i, isActive(i.path)));
            if (mainItems.length === 0) return null;

            const renderItem = (item: NavItem) => {
              const active = isActive(item.path);
              const unread = nav.badges[item.id] ?? 0;
              const badge = item.id === 'marketing' ? campaignsToJoin : 0;
              const locked = nav.isLocked(item);
              const label = locked ? `${item.label} (not in your plan)` : item.label;
              return (
                <Link
                  key={item.id}
                  to={itemTarget(item)}
                  title={!open ? (badge ? `${label} — ${badge} sale${badge > 1 ? 's' : ''} to join` : label) : undefined}
                  aria-label={badge ? `${item.label}, ${badge} sale${badge > 1 ? 's' : ''} to join` : unread ? `${label}, ${unread} waiting` : label}
                  aria-current={active ? 'page' : undefined}
                  className={clsx(
                    'relative flex items-center gap-[10px] py-[8px] px-3 rounded-lg mb-0.5 no-underline',
                    'transition-colors duration-150 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-brand-royal',
                    !open && 'lg:justify-center lg:px-0',
                    active ? 'bg-brand-orange shadow-[0_2px_8px_rgba(23,71,113,0.28)]' : 'bg-transparent hover:bg-[#e3ecf3]',
                  )}
                >
                  <item.Icon
                    size={16}
                    className={clsx('shrink-0', active ? 'text-white' : 'text-charcoal')}
                  />
                  {open && (
                    <span className={clsx('text-[13.5px] flex-1', active ? 'font-semibold text-white' : 'font-medium text-carbon')}>
                      {item.label}
                    </span>
                  )}
                  {locked && open && <Lock size={12} className={clsx('shrink-0', active ? 'text-white' : 'text-slate')} aria-hidden />}
                  {unread > 0 && (open ? (
                    <span className={clsx(
                      'text-[12px] font-bold px-[6px] py-[1px] rounded-full leading-[14px] shrink-0',
                      active ? 'bg-white text-brand-orange' : 'bg-brand-green text-white',
                    )} aria-hidden>
                      {unread > 99 ? '99+' : unread}
                    </span>
                  ) : (
                    <span className="absolute top-1 right-1 size-2 rounded-full bg-brand-green" aria-hidden />
                  ))}
                  {badge > 0 && (open ? (
                    <span className={clsx(
                      'text-[12px] font-bold px-[6px] py-[1px] rounded-full leading-[14px] shrink-0',
                      active ? 'bg-white text-brand-orange' : 'bg-brand-green text-white',
                    )}>
                      {badge} new sale{badge > 1 ? 's' : ''}
                    </span>
                  ) : (
                    <span className="absolute top-1 right-1 size-2 rounded-full bg-brand-green" aria-hidden />
                  ))}
                </Link>
              );
            };

            return (
              <div key={section.group} className="mb-3">
                {open && section.group !== 'Settings'
                  ? <p className="text-[12px] font-bold text-graphite px-3 py-1 uppercase tracking-[0.12em] mb-0.5">{section.group}</p>
                  : <div className="h-px bg-bone mx-1 mb-2" />
                }
                {mainItems.map(item => renderItem(item))}
              </div>
            );
          })}
        </nav>

        {/* Footer: AI credits + sign out */}
        {open ? (
          <div className="px-4 py-4 border-t border-bone shrink-0">
            {aiAvailable && (
            <Link to={`/store/${storeId}/ai/studio`} aria-label="Open AI Studio" className="block no-underline bg-cream border border-bone rounded-xl px-3 py-[10px] mb-3 hover:bg-[#e3ecf3] transition-colors">
              <div className="flex justify-between mb-[7px]">
                <div className="flex items-center gap-[5px]">
                  <Sparkles size={12} className="text-brand-royal" />
                  <span className="text-[12px] text-graphite">AI Credits</span>
                </div>
                {creditsState === 'loading' ? (
                  <span className="animate-pulse w-10 h-3 rounded-[3px] bg-bone" aria-label="Loading AI credits" role="status" />
                ) : (
                  <span className="text-[12px] font-bold text-brand-orange">
                    {creditsState === 'error' ? '—' : unlimited ? 'Unlimited' : maxCredits ? `${credits}/${maxCredits}` : credits}
                  </span>
                )}
              </div>
              {creditsState === 'ready' && maxCredits && (
                <div className="h-[5px] bg-bone rounded-full" role="progressbar" aria-valuenow={credits} aria-valuemin={0} aria-valuemax={maxCredits} aria-label="AI credits remaining">
                  <div
                    className="h-full bg-brand-orange rounded-full transition-[width] duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>
              )}
            </Link>
            )}
            <div className="flex items-center gap-2">
              <p className="text-[12px] text-slate flex-1 min-w-0 truncate">Edudeen creator studio</p>
              <button
                onClick={() => setShowLogoutConfirm(true)}
                title="Logout"
                aria-label="Logout"
                className="size-8 rounded-lg flex items-center justify-center shrink-0 text-slate hover:text-carbon hover:bg-cream transition-colors cursor-pointer"
              >
                <LogOut size={15} />
              </button>
            </div>
          </div>
        ) : (
          <div className="py-3 border-t border-bone flex flex-col items-center gap-2 shrink-0">
            <button
              onClick={() => setShowLogoutConfirm(true)}
              title="Logout"
              aria-label="Logout"
              className="size-8 rounded-lg flex items-center justify-center shrink-0 text-slate hover:text-carbon hover:bg-cream transition-colors cursor-pointer"
            >
              <LogOut size={15} />
            </button>
          </div>
        )}
      </aside>

      <CommandPalette items={paletteItems} open={paletteOpen} onClose={() => setPaletteOpen(false)} />

      {showLogoutConfirm && (
        <Modal title="Log out?" onClose={() => setShowLogoutConfirm(false)} footer={
          <>
            <Button variant="ghost" onClick={() => setShowLogoutConfirm(false)} disabled={loggingOut}>Cancel</Button>
            <Button variant="primary" onClick={handleLogout} loading={loggingOut}>Logout</Button>
          </>
        }>
          <p className="text-[13px] text-slate">You'll need to sign in again to access this store's dashboard.</p>
        </Modal>
      )}
    </>
  );
}

// ── Page Header (exported for store pages) ────────────────────────────────────
export interface StorePageHeaderProps {
  title:     string;
  subtitle?: string;
  actions?:  ReactNode;
  /** Small royal-blue label above the title. Defaults to the store's name. Pass '' to hide. */
  eyebrow?:  string;
  /** Let a long sub-line wrap onto 2 lines instead of ending in "...". */
  wrapSubtitle?: boolean;
  /** Tab bar rendered inside the sticky header (stays under the title while the page scrolls). */
  tabs?:     ReactNode;
}

// Studio-style sticky page bar: blue letter-spaced eyebrow (store name),
// serif title, muted sub-line, actions on the right.
export function StorePageHeader({ title, subtitle, actions, eyebrow, tabs, wrapSubtitle }: StorePageHeaderProps) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const { storeId, store } = useStoreWorkspace();
  const dashboardPath = `/store/${storeId}/dashboard`;
  const isDashboard = pathname === dashboardPath;
  const eyebrowText = eyebrow ?? store?.name ?? '';
  const tabsCtx = useContext(PageTabsCtx);
  const claimTabs = tabsCtx?.claim;
  useLayoutEffect(() => claimTabs?.(), [claimTabs]);

  return (
    <div className="bg-white border-b border-bone sticky top-0 z-20 shrink-0">
    <div className="px-4 md:px-8 py-[14px] flex items-center justify-between gap-x-3 gap-y-2 max-sm:flex-wrap">
      <div className="flex items-center gap-3 min-w-0 max-sm:flex-1">
        {/* Mobile only, and only away from the dashboard "menu" screen —
           real drill-in navigation (back to the menu) instead of a
           hamburger that used to open a copy of the desktop sidebar. */}
        {!isDashboard && (
          <button
            onClick={() => navigate(dashboardPath)}
            aria-label="Back to Store Dashboard"
            className="lg:hidden size-10 -ms-2 rounded-md flex items-center justify-center text-charcoal hover:bg-cream transition-colors cursor-pointer shrink-0"
          >
            <ChevronLeft size={19} />
          </button>
        )}
        <div className="min-w-0">
          {eyebrowText && (
            <p className="hidden sm:block text-[12px] font-bold text-brand-royal uppercase tracking-[0.15em] mb-[3px] truncate">{eyebrowText}</p>
          )}
          <h1 className="font-serif font-normal text-[21px] md:text-[25px] text-carbon leading-[1.2] tracking-[-0.3px] truncate">{title}</h1>
          {subtitle && <p className={clsx('text-[12.5px] text-slate mt-0.5', wrapSubtitle ? 'max-w-[720px]' : 'truncate')}>{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex items-center gap-[10px] shrink-0 max-sm:w-full max-sm:flex-wrap max-sm:justify-end">{actions}</div>}
    </div>
    {tabsCtx && <div className="px-4 md:px-8">{tabsCtx.tabBar}</div>}
    {!tabsCtx && tabs && <div className="px-4 md:px-8">{tabs}</div>}
    </div>
  );
}

// A seller opening someone else's /store/:id goes to their own dashboard; a buyer / guest
// (who has no workspace at all) goes to the public storefront instead of bouncing through onboarding.
function NotYourStoreRedirect({ publicSlug }: { publicSlug: string }) {
  const [owns, setOwns] = useState<boolean | null>(null);
  useEffect(() => {
    let cancelled = false;
    apiGetMyStores()
      .then(r => { if (!cancelled) setOwns((r.data ?? []).length > 0); })
      .catch(() => { if (!cancelled) setOwns(false); });
    return () => { cancelled = true; };
  }, []);
  if (owns === null) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 size={22} className="text-brand-orange animate-spin" role="status" aria-label="Loading" />
      </div>
    );
  }
  if (owns) return <SellerStoreRedirect to="dashboard" />;
  return <Navigate to={publicSlug ? `/shop/${encodeURIComponent(publicSlug)}` : '/'} replace />;
}

// ── Provider ──────────────────────────────────────────────────────────────────
function StoreWorkspaceProvider({ children }: { children: ReactNode }) {
  const { storeId = '' } = useParams<{ storeId: string }>();
  const [store,   setStore]   = useState<StoreData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState('');
  const [tick,    setTick]    = useState(0);
  // Store this provider last resolved for — the shell (and every store-scoped call in it) waits for it.
  const [resolvedFor, setResolvedFor] = useState('');
  const [denied, setDenied] = useState(false);
  const [publicSlug, setPublicSlug] = useState('');

  // Switching store: tell the notification inbox/badge (it lives above the router) to reload for the new store.
  useEffect(() => {
    if (storeId) window.dispatchEvent(new Event('edudeen:store-scope'));
    // Leaving the workspace (or switching) also re-scopes: the handler compares the URL's store with the last one.
    return () => { window.dispatchEvent(new Event('edudeen:store-scope')); };
  }, [storeId]);

  useEffect(() => {
    if (!storeId) return;
    let cancelled = false;

    async function load() {
      setLoading(true);
      setError('');
      try {
        const res = await apiGetStoreById(storeId);
        // The API hands non-owners the public storefront shape (no order/product counts): not this seller's store.
        const owned = typeof (res.data as { orderCount?: unknown } | null)?.orderCount === 'number';
        if (!cancelled) {
          setDenied(!owned); setStore(owned ? res.data : null);
          setPublicSlug((res.data as { slug?: string } | null)?.slug ?? '');
        }
      } catch (err: unknown) {
        if (!cancelled) setError(err instanceof Error ? err.message : 'Failed to load store.');
      } finally {
        if (!cancelled) { setLoading(false); setResolvedFor(storeId); }
      }
    }

    load();
    return () => { cancelled = true; };
  }, [storeId, tick]);

  const refetch = useCallback(() => setTick(t => t + 1), []);
  // Stable value: consumers (sidebar, banners, every page) only re-render when the workspace really changes.
  const value = useMemo(() => ({ store, storeId, loading, error, refetch }), [store, storeId, loading, error, refetch]);

  // Not this seller's store: send them to their own — the shell never mounts, so no store-scoped API is called.
  if (resolvedFor === storeId && denied) return <NotYourStoreRedirect publicSlug={publicSlug} />;
  if (resolvedFor !== storeId || (error && !store)) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        {error && resolvedFor === storeId
          ? <StoreWorkspaceError error={error} onRetry={refetch} />
          : <Loader2 size={22} className="text-brand-orange animate-spin" role="status" aria-label="Loading" />}
      </div>
    );
  }

  return (
    <StoreWorkspaceCtx.Provider value={value}>
      {children}
    </StoreWorkspaceCtx.Provider>
  );
}


// ── Store approval banner — only for legacy stores an admin has not approved yet (new stores go live at once). ──
function StoreVerificationBanner() {
  const { store, storeId } = useStoreWorkspace();
  const visibility = useStoreVisibility(store);
  if (visibility.state === 'not_visible_no_products') {
    return (
      <Link to={`/store/${storeId}/products/add`} className="flex w-full items-center justify-center gap-2 px-4 py-2 text-[12.5px] font-medium text-[#1a5a8a] bg-info-bg border-b border-[#bfdcf3] text-center no-underline">
        <AlertCircle size={14} className="shrink-0" />
        <span>{visibility.message}</span>
        <span className="underline font-semibold">Add a product</span>
      </Link>
    );
  }
  if (!store || store.status === 'active') return null;

  if (store.status === 'rejected') {
    return (
      <div className="flex w-full items-center justify-center gap-2 px-4 py-2 text-[12.5px] font-medium text-error bg-error-bg border-b border-error-border text-center">
        <XCircle size={14} className="shrink-0" />
        Your store application was rejected{store.rejectionReason ? `: ${store.rejectionReason}` : '.'}
      </div>
    );
  }
  if (store.status === 'pending') {
    return (
      <div className="flex w-full items-center justify-center gap-2 px-4 py-2 text-[12.5px] font-medium text-[#1a5a8a] bg-info-bg border-b border-[#bfdcf3]">
        <Clock size={14} className="shrink-0" />
        Your store is waiting for approval from our team.
      </div>
    );
  }
  return null;
}

// ── Platform-plan billing banner — past-due / scheduled-cancellation / trial-ending,
// surfaced workspace-wide (not just on the Billing Center page) so a seller can't
// miss it just by not visiting that one page. Same source of truth as StorePlanBilling. ──
function PlatformBillingBanner() {
  const navigate = useNavigate();
  const { storeId } = useStoreWorkspace();
  const { sub } = useStorePlan(storeId);
  const { pathname } = useLocation();
  const expired = sub?.status === 'expired' || sub?.status === 'past_due';

  // Already signed in when the plan ended: show the "plan ended" screen once per session,
  // then let the seller look around (banner stays).
  useEffect(() => {
    if (!expired || !storeId) return;
    if (getActAsSession()) return; // admin manage session: never bounce to the plan screens (they are locked there)
    if (/\/(plan-billing|plan-expired)$/.test(pathname)) return;
    const key = `plan-expired-shown:${storeId}`;
    try {
      if (sessionStorage.getItem(key)) return;
      sessionStorage.setItem(key, '1');
    } catch { return; }
    navigate(`/store/${storeId}/plan-expired`, { replace: true });
  }, [expired, storeId, pathname, navigate]);

  if (!sub) return null;
  const goToBilling = () => navigate(`/store/${storeId}/plan-billing`);

  if (sub.status === 'expired') {
    return (
      <button onClick={goToBilling} className="flex w-full items-center justify-center gap-2 px-4 py-2 text-[12.5px] font-medium text-error bg-error-bg border-b border-error-border cursor-pointer">
        <AlertTriangle size={14} className="shrink-0" />
        Your plan has ended — your products are hidden from buyers. Choose a plan to take them live again.
        <span className="underline font-semibold">Choose a plan</span>
      </button>
    );
  }
  if (sub.status === 'past_due') {
    return (
      <button onClick={goToBilling} className="flex w-full items-center justify-center gap-2 px-4 py-2 text-[12.5px] font-medium text-error bg-error-bg border-b border-error-border cursor-pointer">
        <AlertTriangle size={14} className="shrink-0" />
        Your plan payment failed (attempt {sub.failedPaymentAttempts}) — your products are hidden until it is fixed.
        <span className="underline font-semibold">Fix now</span>
      </button>
    );
  }
  if (sub.cancelAtPeriodEnd) {
    return (
      <button onClick={goToBilling} className="flex w-full items-center justify-center gap-2 px-4 py-2 text-[12.5px] font-medium text-[#946200] bg-[#fdf2da] border-b border-[#f5dfa6] cursor-pointer">
        <XCircle size={14} className="shrink-0" />
        Your plan is set to cancel on {new Date(sub.currentPeriodEnd).toDateString()}.
        <span className="underline font-semibold">Reactivate</span>
      </button>
    );
  }
  if (sub.trialEndsAt) {
    const daysLeft = Math.max(0, Math.ceil((new Date(sub.trialEndsAt).getTime() - Date.now()) / (24 * 60 * 60 * 1000)));
    if (daysLeft <= 7) {
      return (
        <button onClick={goToBilling} className="flex w-full items-center justify-center gap-2 px-4 py-2 text-[12.5px] font-medium text-[#1a5a8a] bg-info-bg border-b border-[#bfdcf3] cursor-pointer">
          <Clock size={14} className="shrink-0" />
          Your trial ends in {daysLeft} day{daysLeft === 1 ? '' : 's'}.
          <span className="underline font-semibold">{sub.amountUSD === 0 ? 'Choose a plan' : 'Add a payment method'}</span>
        </button>
      );
    }
  }
  return null;
}

// Shown instead of the real page when the store fetch itself failed (404,
// timeout, 500) — so a genuine backend failure is never indistinguishable
// from "this store just has no data yet" (every nested page would otherwise
// render its fields as blank/zero once `loading` flips false with `store`
// still null). Mirrors `MyStoreCard`'s error state on the top-level seller
// dashboard rather than inventing a second error-state design.
function StoreWorkspaceError({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center text-center gap-4 px-6 py-16 max-w-[440px] mx-auto">
      <div className="size-14 rounded-full bg-error-bg flex items-center justify-center">
        <AlertCircle size={22} className="text-error" />
      </div>
      <div>
        <p className="text-[16px] font-bold text-carbon mb-1.5">Couldn't load your store</p>
        <p className="text-[13px] text-slate leading-[1.6]">{error}</p>
      </div>
      <Button variant="primary" size="md" onClick={onRetry}>Try Again</Button>
    </div>
  );
}

// Swaps in for `<Outlet/>` — renders the real nested route, or a shared
// retry state if the store fetch itself failed, instead of each page
// needing its own error handling.
function GatedOutlet() {
  const { loading, error, refetch } = useStoreWorkspace();
  if (!loading && error) return <StoreWorkspaceError error={error} onRetry={refetch} />;
  // Own boundary: a page chunk still downloading never blanks the sidebar
  // with RootLayout's full-screen spinner.
  // The fallback is a page skeleton (not blank) so a page chunk that is still downloading reads as loading, not broken.
  return (
    <Suspense fallback={<StorePageSkeleton />}>
      <Outlet />
    </Suspense>
  );
}

function StorePageSkeleton() {
  return (
    <div className="px-4 sm:px-6 py-6 animate-pulse" role="status" aria-label="Loading page">
      <div className="h-7 w-48 rounded-lg bg-bone mb-2" />
      <div className="h-4 w-72 max-w-full rounded bg-bone mb-6" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-6">
        {[0, 1, 2, 3].map(i => <div key={i} className="h-24 rounded-2xl bg-bone" />)}
      </div>
      <div className="h-64 rounded-2xl bg-bone" />
    </div>
  );
}

function isFullBleedRoute(pathname: string) {
  return /\/messages(\/|$)/.test(pathname);
}

// Top bar for the store workspace: this store's logo (or its name when it has
// none) and a link to its page — no shopper promos or currency switch.
function StoreTopBar() {
  const { store } = useStoreWorkspace();
  return (
    <PlatformTopBar
      variant="seller"
      store={store ? { name: store.name, logo: store.logo, slug: store.slug } : null}
      showAccount
    />
  );
}

// ── Layout ────────────────────────────────────────────────────────────────────
// "Orders · Store name | Edudeen" — kept in sync with the open seller page (it used to keep the previous page's title).
function StoreDocumentTitle() {
  const { pathname } = useLocation();
  const { store, storeId } = useStoreWorkspace();
  const name = store?.name;
  useEffect(() => {
    const seg = pathname.split('/').filter(Boolean)[2] ?? 'dashboard';
    const item = NAV.flatMap(g => g.items).find(i => i.path.split('?')[0].split('/')[0] === seg);
    const page = item?.label ?? seg.replace(/-/g, ' ').replace(/^./, c => c.toUpperCase());
    const prev = document.title;
    document.title = `${page}${name ? ` · ${name}` : ''} | Edudeen`;
    return () => { document.title = prev; };
  }, [pathname, name, storeId]);
  return null;
}
export function StoreLayout() {
  // Only the dashboard's own content area scrolls — never the page around it.
  useLockPageScroll();
  const { pathname: currentPath } = useLocation();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const toggle = () => setSidebarOpen(o => !o);
  const scrollRef = useRef<HTMLDivElement>(null);
  useEffect(() => { scrollRef.current?.scrollTo({ top: 0 }); }, [currentPath]);

  const user = TokenStorage.getUser<{ role?: AppRole }>();
  if (!TokenStorage.isLoggedIn() || user?.role !== 'seller') {
    // Same `?redirect=` convention as SellerLayout's guard — a buyer/
    // logged-out visitor hitting a store-workspace URL directly (e.g. the
    // verification page) lands back on it after logging in, instead of a
    // bare /login that drops where they were headed.
    return <Navigate to={`/login?redirect=${encodeURIComponent(currentPath)}`} replace />;
  }

  return (
    <StoreWorkspaceProvider>
     <StoreNavProvider>
      <StoreDocumentTitle />
      <div className={clsx('flex bg-white overflow-hidden', 'h-dvh')}>
        <StoreSidebar open={sidebarOpen} onToggle={toggle} />
        <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
          <StoreTopBar />
          <ActAsBanner />
          <AnnouncementBanner audience="sellers" />
          <StoreVerificationBanner />
          <PlatformBillingBanner />
          <div ref={scrollRef} className="flex-1 overflow-y-auto overscroll-contain tap-safe seller-scroll">
            {/* Content column capped at a readable studio width; the builder
               and messages views keep the full canvas they need. */}
            <div className={isFullBleedRoute(currentPath) ? 'min-h-full' : 'w-full max-w-[1440px] mx-auto min-h-full'}>
              <GatedOutlet />
            </div>
          </div>
        </div>
      </div>
      <StoreBottomNav />
      {/* Rings for every new order until it is accepted (needs the store from the workspace). */}
      <IncomingOrderAlert />
     </StoreNavProvider>
    </StoreWorkspaceProvider>
  );
}

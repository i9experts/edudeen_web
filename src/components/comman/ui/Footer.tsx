import { useT } from '@/contexts/languageCtx';
import { useState, type ReactElement } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { clsx } from 'clsx';
import { Send, Check, ChevronDown, ChevronUp, Mail, Phone, MapPin, MessageCircle } from 'lucide-react';
import { scrollRootToTop } from '@/utils/scrollRoot';
import { EdudeenLogo } from './EdudeenLogo';
import { AppleGlyph, GooglePlayGlyph, useGooglePlayUrl, useAppStoreUrl } from './AppPromoParts';
import { usePublicPlatformConfig } from '@/hooks/usePublicPlatformConfig';
import type { SocialNetwork } from '@/api/services/publicPlatformConfig';
import { apiSubscribeNewsletter } from '../../../api/services/newsletter';
import { useSellEntry } from '@/hooks/auth/useSellEntry';
import { isBuyerSession } from '@/hooks/auth/useIsBuyer';
import { TokenStorage } from '@/api/services/auth';
import { EditableHomeSection } from '@/components/admin-edit/EditableHomeSection';
import { EditableSocialLinks } from '@/components/admin-edit/EditableInline';
import { useTopBarDeals } from '@/hooks/useTopBarDeals';
import { useCategoryTree, categoryPath } from '@/hooks/marketplace/useCategoryTree';
import type { CategoryNode } from '@/api/services/categories';
import { useAdminEdit } from '@/contexts/adminEditCtx';
import { effectiveContact } from '@/components/admin-edit/homeDefaults';
import { whatsappLink } from '@/features/buyer/components/home/homeRules';

interface FooterLink {
  label: string;
  path?: string; // omit for links to pages that don't exist yet (rendered inert)
}

const SELLER_ONLY_COLUMNS = new Set(['For Sellers', 'Solutions']);
const SELLER_ONLY_PATHS = new Set(['/sellers', '/pricing', '/onboard', '/seller', '/login', '/sitemap?tab=seller', '/seller-terms']);
const SELLER_HIDDEN_PATHS = new Set(['/login', '/sitemap?tab=buyer', '/account/dashboard', '/premium', '/products/store-builder', '/account/wishlist', '/account/orders', '/#deals', '/sellers', '/pricing']);

const FOOTER_COLUMNS: { heading: string; links: FooterLink[] }[] = [
  {
    heading: 'Shop',
    links: [
      // The all-resources browse view, which has the Class (grade) filter - not the sitemap.
      { label: 'Shop by grade', path: '/?browse=1' },
      { label: 'Flash Sale',    path: '/#deals' },
      { label: 'Sign in / Create account', path: '/login' },   // signed-out visitors only
      { label: 'My account',    path: '/account/dashboard' },   // signed-in buyers only
      { label: 'Track order',   path: '/account/orders' },
      { label: 'Saved',         path: '/account/wishlist' },
      { label: 'Edudeen Premium', path: '/premium' },
    ],
  },
  {
    heading: 'Solutions',
    links: [
      { label: 'Teachers & Tutors',      path: '/solutions/teachers-tutors' },
      { label: 'Islamic Scholars & Teachers', path: '/solutions/islamic-scholars' },
      { label: 'Schools & Academies',    path: '/solutions/schools-academies' },
      { label: 'Publishers & Bookshops', path: '/solutions/publishers-bookshops' },
      { label: 'Educational Creators',   path: '/solutions/creators' },
    ],
  },
  {
    // Resources + Company merged: one fuller column instead of two near-empty ones.
    heading: 'Resources',
    links: [
      { label: 'Guides for parents', path: '/guides' },
      { label: 'Help & FAQ',        path: '/faq' },
      { label: 'Buyer Guide',       path: '/sitemap?tab=buyer' },
      { label: 'Returns & refunds', path: '/returns' },
      { label: 'Contact Us',        path: '/contact-us' },
      { label: 'About',             path: '/about' },
      { label: 'Blog',              path: '/blog' },
      { label: 'Careers',           path: '/careers' },
    ],
  },
  {
    heading: 'For Sellers',
    links: [
      { label: 'Seller Dashboard', path: '/seller' },      // seller accounts only
      { label: 'Sell on Edudeen',  path: '/sellers' },
      { label: 'Seller Login',     path: '/login' },       // signed-out visitors only
      { label: 'Store Builder',    path: '/products/store-builder' },
      { label: 'Pricing',          path: '/pricing' },
      { label: 'Seller Guide',     path: '/sitemap?tab=seller' },
      { label: 'Seller Terms',     path: '/seller-terms' },
    ],
  },
  {
    heading: 'Legal',
    links: [
      { label: 'Privacy Policy',   path: '/privacy-policy' },
      { label: 'Terms of Service', path: '/terms-of-service' },
      { label: 'Cookie Policy',    path: '/cookie-policy' },
      { label: 'Content Policy',   path: '/content-policy' },
      { label: 'Report a violation', path: '/report-violation' },
      { label: 'Delete Account',  path: '/delete-account' },
      { label: 'Sitemap',         path: '/sitemap' },
    ],
  },
];

const CONTACT_EMAIL = 'support@edudeen.com';

/* ── Minimal inline social glyphs — abstract, not brand logo assets ─────────── */
function FacebookGlyph() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z" />
    </svg>
  );
}
function InstagramGlyph() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="2" width="20" height="20" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
    </svg>
  );
}
function XGlyph() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 4l16 16M20 4L4 20" />
    </svg>
  );
}
function LinkedinGlyph() {
  return (
    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="2" y="9" width="4" height="12" />
      <circle cx="4" cy="4" r="2" />
      <path d="M10 21v-7a3 3 0 0 1 6 0v7M13 12v9" />
    </svg>
  );
}

// Which networks get an icon. The URLs come from Admin → Platform Config
// (public config endpoint); a network without a link set shows nothing.
const SOCIALS: { key: SocialNetwork; label: string; Glyph: () => ReactElement }[] = [
  { key: 'facebook',  label: 'Facebook',  Glyph: FacebookGlyph },
  { key: 'instagram', label: 'Instagram', Glyph: InstagramGlyph },
  { key: 'x',         label: 'X',         Glyph: XGlyph },
  { key: 'linkedin',  label: 'LinkedIn',  Glyph: LinkedinGlyph },
];

// Each badge links only to a public store URL (admin config / env); until one exists it is a non-clickable "Coming soon" badge.
function AppBadge({ platform }: { platform: 'ios' | 'android' }) {
  const GOOGLE_PLAY_URL = useGooglePlayUrl();
  const appStoreUrl = useAppStoreUrl();
  const isIos = platform === 'ios';
  const url = isIos ? appStoreUrl : GOOGLE_PLAY_URL;
  const inner = (
    <>
      {isIos ? <AppleGlyph size={18} /> : <GooglePlayGlyph size={16} />}
      <span className="leading-none">
        <span className="block text-[12px] text-white/85 tracking-[0.04em]">{!url ? 'Coming soon on' : isIos ? 'Download on the' : 'GET IT ON'}</span>
        <span className="block text-[12.5px] font-bold mt-[2px]">{isIos ? 'App Store' : 'Google Play'}</span>
      </span>
    </>
  );
  if (url) {
    return (
      <a href={url} target="_blank" rel="noreferrer" aria-label={isIos ? 'Download on the App Store' : 'Get it on Google Play'}
        className="flex items-center gap-2.5 min-h-11 py-1.5 px-3.5 whitespace-nowrap shrink-0 rounded-[9px] bg-carbon text-white no-underline w-fit hover:bg-black transition-colors">
        {inner}
      </a>
    );
  }
  return (
    <div role="img" aria-label={isIos ? 'App Store - coming soon' : 'Google Play - coming soon'} className="flex items-center gap-2.5 min-h-11 py-1.5 px-3.5 whitespace-nowrap shrink-0 rounded-[9px] bg-carbon/85 text-white select-none w-fit">
      {inner}
    </div>
  );
}

function Newsletter() {
  const [email, setEmail]     = useState('');
  const [subscribed, setSub]  = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || loading) return;
    setLoading(true);
    setError('');
    try {
      await apiSubscribeNewsletter(email.trim());
      setSub(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  if (subscribed) {
    return (
      <div className="flex items-center gap-2.5 text-[13px] text-carbon bg-white border border-bone rounded-full px-5 py-3.5">
        <Check size={15} className="text-brand-green shrink-0" />
        You're subscribed — welcome aboard!
      </div>
    );
  }

  return (
    <div className="w-full sm:max-w-[420px]">
      <form onSubmit={submit} className="flex items-stretch border border-[#afbdc6] rounded-full overflow-hidden bg-white focus-within:border-brand-orange transition-colors">
        <Mail size={15} className="ms-4 self-center text-slate shrink-0" />
        <input
          value={email}
          onChange={e => setEmail(e.target.value)}
          type="email"
          required
          placeholder="Your email address"
          aria-label="Email address"
          disabled={loading}
          className="flex-1 min-w-0 px-3 py-[12px] bg-transparent text-[13.5px] text-carbon placeholder:text-slate outline-none border-none disabled:opacity-60"
        />
        <button
          type="submit"
          aria-label="Subscribe"
          disabled={loading}
          className="shrink-0 flex items-center gap-2 px-5 bg-brand-orange text-white text-[13px] font-bold border-none cursor-pointer hover:brightness-95 disabled:opacity-70"
        >
          <Send size={13} /> <span className="hidden sm:inline">{loading ? 'Subscribing…' : 'Subscribe'}</span>
        </button>
      </form>
      {error && <p className="mt-2 ps-3 text-[12px] text-error">{error}</p>}
    </div>
  );
}

// Accordion on mobile (each column independently collapsible), static and
// always-open at sm: and up.
function FooterColumn({ heading, links, navigate }: { heading: string; links: FooterLink[]; navigate: (p: string) => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const contentId = `footer-col-${heading.toLowerCase().replace(/\s+/g, '-')}`;

  return (
    <div className="border-b border-bone sm:border-none">
      <button
        type="button"
        onClick={() => setOpen(o => !o)}
        aria-expanded={open}
        aria-controls={contentId}
        className="w-full min-h-11 flex items-center justify-between gap-2 py-3 sm:py-0 sm:pointer-events-none text-start bg-transparent border-none cursor-pointer sm:cursor-default outline-none"
      >
        <span className="text-[12px] font-bold text-carbon uppercase tracking-[0.12em] sm:mb-4">{t(heading)}</span>
        <ChevronDown size={15} className={clsx('text-slate transition-transform duration-200 sm:hidden shrink-0', open && 'rotate-180')} />
      </button>

      <ul id={contentId} className={clsx(open ? 'flex' : 'hidden', 'sm:!flex flex-col gap-3 pb-4 sm:pb-0 m-0 p-0 list-none')}>
        {links.map(link => (
          <li key={link.label}>
            {link.path === '/onboard' ? (
              <button
                onClick={() => navigate(link.path!)}
                className="min-h-11 sm:min-h-0 text-[13px] text-slate hover:text-brand-orange transition-colors bg-transparent border-none p-0 cursor-pointer text-start"
              >
                {link.label}
              </button>
            ) : link.path ? (
              <Link
                to={link.path}
                className="inline-flex items-center min-h-11 sm:min-h-0 text-[13px] text-slate hover:text-brand-orange transition-colors no-underline text-start"
              >
                {link.label}
              </Link>
            ) : (
              <span className="inline-flex items-center min-h-11 sm:min-h-0 text-[13px] text-slate/60 cursor-default">{link.label}</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

export function Footer({ showNewsletter = true }:{ showNewsletter?: boolean }) {
  const { config } = usePublicPlatformConfig();
  const socialLinks = config?.socialLinks ?? {};
  const socials = SOCIALS.filter(s => !!socialLinks[s.key]);
  // Support details come from Admin -> Homepage content -> Support contact; a blank item is not shown.
  const contact = effectiveContact(config?.homeContent?.contact);
  const supportEmail = contact.email || CONTACT_EMAIL;
  const wa = whatsappLink(contact.whatsapp);
  const hasContact = !!(contact.phone || wa || contact.address);
  const { editing } = useAdminEdit();
  const navigate = useNavigate();
  const sellEntry = useSellEntry();
  // "Start Selling" is the only footer link that means seller intent — route
  // it through the shared entry handler instead of a raw navigate.
  const footerNavigate = (path: string) => path === '/onboard' ? sellEntry.go() : navigate(path);
  // A signed-in buyer can't open a store — drop the seller-recruitment
  // columns and links (store-builder products, solutions, pricing, for sellers).
  const buyer = isBuyerSession();
  const seller = TokenStorage.isLoggedIn() && TokenStorage.getUser<{ role?: string }>()?.role === 'seller';
  const footerColumns = buyer
    ? FOOTER_COLUMNS
        .filter(col => !SELLER_ONLY_COLUMNS.has(col.heading))
        .map(col => ({ ...col, links: col.links.filter(l => !l.path || !SELLER_ONLY_PATHS.has(l.path)) }))
    : seller
      // A seller account has no Edudeen Premium (buyer-only) and already has its own store builder.
      // and no buyer shortcuts (saved, track order, flash sale) or seller-recruitment links (sell on Edudeen, pricing).
      // The whole Shop column is buyer-facing, so sellers don't get it at all.
      ? FOOTER_COLUMNS.filter(col => col.heading !== 'Shop').map(col => ({ ...col, links: col.links.filter(l => !SELLER_HIDDEN_PATHS.has(l.path ?? '')) }))
      // Signed-out visitor: "Seller Dashboard" needs a seller session.
      // Signed-out visitor: no "Seller Dashboard" / "My account" (they need a session) - "Sign in / Create account" instead.
      : FOOTER_COLUMNS.map(col => ({ ...col, links: col.links.filter(l => l.path !== '/seller' && l.path !== '/account/dashboard') }));
  // "Flash Sale" only shows while something is actually on sale (otherwise the #deals section is empty).
  const topBarDeals = useTopBarDeals();
  const hasSale = !!topBarDeals && (topBarDeals.allDeals.length > 0 || topBarDeals.campaigns.length > 0);
  const saleColumns = hasSale ? footerColumns : footerColumns.map(col => ({ ...col, links: col.links.filter(l => l.path !== '/#deals') }));

  // "Explore" (buyers + signed-out visitors, never sellers): the Quran & Islamic category, the busiest main
  // categories straight from the live category tree, free resources and learning paths.
  const { tree } = useCategoryTree();
  const findIslamic = (nodes: CategoryNode[]): CategoryNode | null => {
    for (const n of nodes) {
      if (/quran|islam/i.test(n.name)) return n;
      const hit = findIslamic(n.children ?? []);
      if (hit) return hit;
    }
    return null;
  };
  const islamic = findIslamic(tree);
  const topCategories = tree
    // Catch-all buckets ("Others", "Miscellaneous"...) are not a destination worth a footer link.
    .filter(n => n._id !== islamic?._id && (n.productCount ?? 0) > 0 && !/^(others?|misc\w*|uncategori[sz]ed|general)$/i.test(n.name.trim()))
    .sort((a, b) => (b.productCount ?? 0) - (a.productCount ?? 0))
    .slice(0, 4);
  const exploreColumn: { heading: string; links: FooterLink[] } = {
    heading: 'Explore',
    links: [
      { label: 'Quran & Islamic Studies', path: islamic ? categoryPath(islamic) : '/?q=quran' },
      ...topCategories.map(n => ({ label: n.name, path: categoryPath(n) })),
      { label: 'Free resources', path: '/?free=1' },
      { label: 'Learning Paths', path: '/learning-paths' },
    ],
  };
  // Shop is always first for non-sellers; Explore goes right after it.
  const visibleColumns = seller ? saleColumns : [...saleColumns.slice(0, 1), exploreColumn, ...saleColumns.slice(1)];
  // "Get the App" only shows once at least one store URL is configured (no "Coming soon" badges).
  const showApp = !!(useGooglePlayUrl() || useAppStoreUrl());

  return (
    <footer className="bg-white border-t border-bone text-slate">

      {/* ── Newsletter ── */}
      {/* Shown on every public page by default, for buyers and sellers alike. */}
      {showNewsletter && (
        <div className="bg-[#f5f8fa] border-b border-bone">
          <div className="max-w-[1480px] mx-auto px-[5%] md:px-[4%] py-7 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5">
            <div>
              <p className="text-[12px] font-bold tracking-[0.15em] uppercase text-brand-royal mb-2">Stay in the loop</p>
              <p className="font-serif text-[22px] text-carbon leading-tight">Get new resources &amp; deals before anyone else</p>
              <p className="text-[13px] text-slate mt-1">Sign up for exclusive offers, new arrivals and price-drop alerts.</p>
            </div>
            <Newsletter />
          </div>
        </div>
      )}

      {/* ── Brand + link columns ── */}
      <div className="max-w-[1480px] mx-auto px-[5%] md:px-[4%] py-10 sm:py-12">
        <div
          className="grid grid-cols-1 sm:grid-cols-2 gap-8 lg:gap-6 lg:[grid-template-columns:var(--footer-cols)]"
          style={{ '--footer-cols': `1.4fr repeat(${visibleColumns.length}, 1fr)${(showApp || editing) ? ' 1fr' : ''}` } as React.CSSProperties}
        >

          <div className="sm:col-span-2 lg:col-span-1 pb-2 sm:pb-0">
            <Link to="/" aria-label="Edudeen home" className="inline-block bg-transparent border-none p-0 cursor-pointer">
              <EdudeenLogo size={28} />
            </Link>
            <p className="text-[13px] text-brand-orange mt-3 mb-2">Purposeful learning. Meaningful possibilities.</p>
            <p className="text-[13px] leading-relaxed max-w-[280px]">
              Islamic &amp; educational resources for homes and classrooms — plus your own storefront, digital delivery and AI-powered tools for teachers, scholars, publishers and educational creators.
            </p>
            <EditableHomeSection section="contact" label="support contact" global>
            <div className="mt-3 flex flex-col gap-2 text-[13px]">
              <a href={`mailto:${supportEmail}`} className="inline-flex items-center gap-2 text-carbon font-semibold hover:text-brand-orange w-fit" translate="no">
                <Mail size={14} className="shrink-0 text-slate" aria-hidden />{supportEmail}
              </a>
              {contact.phone && (
                <a href={`tel:${contact.phone.replace(/[^\d+]/g, '')}`} className="inline-flex items-center gap-2 text-carbon font-semibold hover:text-brand-orange w-fit" dir="ltr">
                  <Phone size={14} className="shrink-0 text-slate" aria-hidden />{contact.phone}
                </a>
              )}
              {wa && (
                <a href={wa} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-carbon font-semibold hover:text-brand-orange w-fit">
                  <MessageCircle size={14} className="shrink-0 text-slate" aria-hidden />WhatsApp
                </a>
              )}
              {contact.address && (
                <p className="m-0 inline-flex items-start gap-2 max-w-[280px] leading-snug"><MapPin size={14} className="shrink-0 mt-[2px] text-slate" aria-hidden />{contact.address}</p>
              )}
              {editing && !hasContact && <p className="m-0 text-[12px] text-slate/70">Add a support phone, WhatsApp number and address here.</p>}
            </div>
            </EditableHomeSection>

            {(socials.length > 0 || editing) && (
              <EditableSocialLinks className="mt-5 min-h-[40px] w-fit pe-16">
              <div className="flex items-center gap-2.5 mt-5">
                {socials.map(({ key, label, Glyph }) => (
                  <a
                    key={key}
                    href={socialLinks[key]}
                    target="_blank"
                    rel="noreferrer"
                    aria-label={`Edudeen on ${label}`}
                    className="w-9 h-9 rounded-full border border-bone bg-white flex items-center justify-center text-slate hover:text-brand-orange hover:border-brand-orange/40 transition-colors"
                  >
                    <Glyph />
                  </a>
                ))}
              </div>
              </EditableSocialLinks>
            )}
          </div>

          {visibleColumns.map(col => (
            <FooterColumn key={col.heading} heading={col.heading} links={col.links} navigate={footerNavigate} />
          ))}

          {(showApp || editing) && (
          <div className="pb-2 sm:pb-0">
            <p className="text-[12px] font-bold text-carbon uppercase tracking-[0.12em] mb-4">Get the App</p>
            <EditableHomeSection section="apps" label="app links" global>
            <div className="flex flex-col gap-2.5">
              <AppBadge platform="ios" />
              <AppBadge platform="android" />
            </div>
            </EditableHomeSection>
          </div>
          )}
        </div>
      </div>

      {/* ── Bottom bar ── */}
      <div className="border-t border-bone">
        <div className="max-w-[1480px] mx-auto px-[5%] md:px-[4%] py-4 flex flex-col-reverse sm:flex-row items-center justify-between gap-3 text-[12px]">
          <p className="m-0">© {new Date().getFullYear()} Edudeen LLC. All rights reserved.</p>
          {/* Phones: the floating back-to-top hides while the footer is on screen (it covered the contact details), so it lives here. */}
          <button type="button" onClick={() => scrollRootToTop('smooth')} className="xl:hidden inline-flex items-center gap-1 min-h-11 px-3 rounded-full border border-bone bg-white text-[12px] font-semibold text-carbon cursor-pointer">
            <ChevronUp size={14} aria-hidden /> Back to top
          </button>

        </div>
      </div>
    </footer>
  );
}

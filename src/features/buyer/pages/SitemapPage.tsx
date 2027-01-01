import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';
import {
  BookOpen, ChevronDown, Crown, Gift, GraduationCap, HelpCircle, Home, LayoutGrid,
  Newspaper, Search, Store, type LucideIcon,
} from 'lucide-react';
import { BuyerNavbar, Footer } from '@/components/comman/ui';
import { GuideView } from './guide/GuideView';
import { BUYER_SECTIONS, SELLER_SECTIONS } from './guide/guideData';
import { searchGuides } from './guide/guideSearch';
import { useT } from '@/contexts/languageCtx';
import { usePageMeta } from '@/hooks/usePageMeta';
import { useCategoryTree, categoryPath } from '@/hooks/marketplace/useCategoryTree';
import type { CategoryNode } from '@/api/services/categories';
import { apiGetAllProducts, apiGetFilterCounts } from '@/api/services/marketplace';
import { apiBlogPosts } from '@/api/services/guides';
import { TokenStorage } from '@/api/services/auth';
import { CLASS_LEVELS } from '@/constants/classLevels';
import { RESOURCE_TYPES } from '@/constants/resourceTypes';
import { browsePath } from '@/utils/browsePath';

type LinkItem = { label: string; to: string };

/** Extra words people type when looking for a page. */
const KEYWORDS: Record<string, string> = {
  '/returns': 'refund money back exchange',
  '/faq': 'question support',
  '/contact-us': 'support email phone',
  '/account/downloads': 'download files',
  '/account/orders': 'track parcel delivery',
  '/account/dashboard': 'profile password wallet',
  '/become-a-seller': 'open store sell upload',
  '/delete-account': 'remove close account',
};

const POPULAR: (LinkItem & { hint: string; Icon: LucideIcon })[] = [
  { label: 'Browse everything', to: '/?browse=1', hint: 'Books, worksheets and more', Icon: LayoutGrid },
  { label: 'Online courses', to: '/courses', hint: 'Video and voice lessons', Icon: GraduationCap },
  { label: 'Free resources', to: '/free', hint: 'Download without paying', Icon: Gift },
  { label: 'Edudeen Premium', to: '/premium', hint: 'Member prices and early sales', Icon: Crown },
  { label: 'Sell on Edudeen', to: '/become-a-seller', hint: 'Open your own store', Icon: Store },
  { label: 'Blog', to: '/blog', hint: 'Tips for parents and teachers', Icon: Newspaper },
];

const HELP_GROUPS: { title: string; links: LinkItem[] }[] = [
  {
    title: 'For buyers',
    links: [
      { label: 'Buyer guide', to: '/sitemap?tab=buyer' },
      { label: 'Returns policy', to: '/returns' },
      { label: 'My Orders', to: '/account/orders' },
      { label: 'My Library', to: '/account/downloads' },
    ],
  },
  {
    title: 'For sellers',
    links: [
      { label: 'Seller guide', to: '/sitemap?tab=seller' },
      { label: 'Sell on Edudeen', to: '/become-a-seller' },
      { label: 'Seller Terms', to: '/seller-terms' },
    ],
  },
  {
    title: 'Get help',
    links: [
      { label: 'Help & FAQ', to: '/faq' },
      { label: 'Contact Us', to: '/contact-us' },
      { label: 'Report a violation', to: '/report-violation' },
    ],
  },
];

const ACCOUNT_LINKS: LinkItem[] = [
  { label: 'Sign in', to: '/login' },
  { label: 'Dashboard', to: '/account/dashboard' },
  { label: 'My Orders', to: '/account/orders' },
  { label: 'My Library', to: '/account/downloads' },
  { label: 'Saved', to: '/account/wishlist' },
  { label: 'My children', to: '/account/children' },
];

const COMPANY_LINKS: LinkItem[] = [
  { label: 'Home', to: '/' },
  { label: 'About', to: '/about' },
  { label: 'Blog', to: '/blog' },
  { label: 'Careers', to: '/careers' },
  { label: 'Learn by grade', to: '/learn' },
];

const POLICY_LINKS: LinkItem[] = [
  { label: 'Returns policy', to: '/returns' },
  { label: 'Privacy Policy', to: '/privacy-policy' },
  { label: 'Terms of Service', to: '/terms-of-service' },
  { label: 'Cookie Policy', to: '/cookie-policy' },
  { label: 'Content Policy', to: '/content-policy' },
  { label: 'Seller Terms', to: '/seller-terms' },
  { label: 'Delete Account', to: '/delete-account' },
];

/** Other ways people type a class or a subject. */
const ALIASES: [RegExp, string][] = [
  [/\b(1[0-2]|[1-9])(?:st|nd|rd|th)(?:\s+(?:class|grade))?\b/g, 'class $1'],
  [/\bgrade\b|کلاس|جماعت/g, 'class'],
  [/\bmaths?\b|ریاضی/g, 'mathematics'],
  [/\b(?:qran|quraan|qoran|koran)\b|قرآن/g, 'quran'],
];

/** The words as typed, plus the same search with the aliases applied. Any one of them may match. */
function searchAlternatives(query: string): string[] {
  const raw = query.toLowerCase().trim().replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)));
  const alias = ALIASES.reduce((s, [from, to]) => s.replace(from, to), raw);
  const matric = /\bmatric\b|میٹرک/;
  const extra = matric.test(alias) ? ['class 9', 'class 10'].map(c => alias.replace(matric, c)) : [alias];
  return Array.from(new Set([raw, ...extra]));
}

/** Numbers match whole, so "class 1" does not also find Class 10, 11 and 12. */
const hasWord = (hay: string, w: string) => (/^\d+$/.test(w) ? new RegExp(`(^|\\D)${w}(\\D|$)`).test(hay) : hay.includes(w));

/** Popular cards whose page is empty right now are left out. A failed check keeps the card. */
function usePopularLinks() {
  const [filled, setFilled] = useState<Record<string, boolean>>({});
  useEffect(() => {
    let cancelled = false;
    const check = (to: string, count: Promise<number>) => {
      count
        .then(n => n > 0, () => true)
        .then(show => { if (!cancelled) setFilled(prev => ({ ...prev, [to]: show })); });
    };
    check('/courses', apiGetAllProducts(1, 1, undefined, undefined, undefined, undefined, undefined, undefined, undefined, undefined, 'course').then(r => r.data.total));
    check('/free', apiGetAllProducts(1, 1, undefined, undefined, undefined, undefined, undefined, 0).then(r => r.data.total));
    check('/blog', apiBlogPosts().then(r => r.data.length));
    return () => { cancelled = true; };
  }, []);
  const checked = ['/courses', '/free', '/blog'];
  return POPULAR.filter(p => !checked.includes(p.to) || filled[p.to]);
}

const accountLinks = () => (TokenStorage.isLoggedIn() ? ACCOUNT_LINKS.filter(l => l.to !== '/login') : ACCOUNT_LINKS);

const JUMPS = [
  { id: 'sm-popular', label: 'Popular' },
  { id: 'sm-class', label: 'Classes' },
  { id: 'sm-subject', label: 'Subjects' },
  { id: 'sm-types', label: 'Resource types' },
  { id: 'sm-help', label: 'Help' },
  { id: 'sm-more', label: 'Account and policies' },
];

const linkCls = 'text-[13.5px] text-slate hover:text-brand-orange transition-colors no-underline inline-flex items-center min-h-9';
const pillCls = 'inline-flex items-center justify-center gap-2 min-h-11 rounded-xl border border-bone bg-white px-3.5 text-[13.5px] text-carbon text-center no-underline hover:border-brand-royal hover:text-brand-royal transition-colors';

/** Categories with no live product are hidden; "Others" goes last. */
function visibleNodes(nodes: CategoryNode[]): CategoryNode[] {
  return nodes
    .filter(n => n.productCount !== 0)
    .sort((a, b) => Number(/^others?$/i.test(a.name)) - Number(/^others?$/i.test(b.name)));
}

function flatten(nodes: CategoryNode[], parent = ''): { node: CategoryNode; parent: string }[] {
  return visibleNodes(nodes).flatMap(n => [{ node: n, parent }, ...flatten(n.children ?? [], n.name)]);
}

type ResourceTile = LinkItem & { count: number };

function useResourceTiles() {
  const [tiles, setTiles] = useState<ResourceTile[]>([]);
  useEffect(() => {
    let cancelled = false;
    apiGetFilterCounts({})
      .then(res => {
        const counts: Record<string, number> = res?.data?.resourceType ?? {};
        const list = RESOURCE_TYPES
          .filter(r => r.value !== 'other' && (counts[r.value] ?? 0) > 0)
          .map(r => ({ label: r.label as string, to: `/resources/${r.value}`, count: counts[r.value] }))
          .sort((a, b) => b.count - a.count);
        if (!cancelled) setTiles(list);
      })
      .catch(() => { /* the section is simply not shown */ });
    return () => { cancelled = true; };
  }, []);
  return tiles;
}

type Tab = 'explore' | 'buyer' | 'seller';
const TABS: { id: Tab; label: string }[] = [
  { id: 'explore', label: 'Explore Edudeen' },
  { id: 'buyer', label: 'Buyer guide' },
  { id: 'seller', label: 'Seller guide' },
];

export function SitemapPage() {
  const t = useT();
  const [params, setParams] = useSearchParams();
  const raw = params.get('tab');
  const tab: Tab = raw === 'buyer' || raw === 'seller' ? raw : 'explore';
  // The typed text belongs to one history entry, so opening a result (or switching tab) closes the results.
  const { key: locationKey } = useLocation();
  const [typed, setTyped] = useState({ key: locationKey, text: '' });
  const query = typed.key === locationKey ? typed.text : '';
  const setQuery = (text: string) => setTyped({ key: locationKey, text });
  const setTab = (next: Tab) => setParams(next === 'explore' ? {} : { tab: next }, { replace: true });
  const { tree, loading } = useCategoryTree();
  const tiles = useResourceTiles();
  usePageMeta({
    title: tab === 'seller' ? 'Seller guide: open a store and upload products' : tab === 'buyer' ? 'Buyer guide: how to shop on Edudeen' : 'Sitemap: classes, subjects, help and every page',
    description: 'Find anything on Edudeen: shop by class, subject and resource type, online courses, help, policies, and step-by-step guides with screenshots for buyers and sellers.',
  });
  const q = query.trim();

  return (
    <div className="bg-white">
      <BuyerNavbar />
      <main id="main">
      <div className="bg-[#eaf2f8] border-b border-bone">
        <div className="max-w-[1280px] mx-auto px-[5%] md:px-[4%] py-8 sm:py-12">
          <nav aria-label="Breadcrumb" className="text-[12px] text-slate mb-3">
            <Link to="/" className="hover:text-brand-orange no-underline">{t('Home')}</Link>
            <span className="mx-2" aria-hidden>/</span>
            <span className="text-carbon">{t('Sitemap')}</span>
          </nav>
          <h1 className="font-serif text-[30px] sm:text-[40px] text-carbon leading-tight m-0">{t('Sitemap & guides')}</h1>
          <p className="text-[14px] sm:text-[15px] text-slate mt-2 mb-5 max-w-[640px]">{t('Search once, or pick a class, a subject or a guide below.')}</p>
          <div className="relative max-w-[640px]">
            <Search size={18} aria-hidden className="absolute start-4 top-1/2 -translate-y-1/2 text-slate" />
            <input
              type="search"
              value={query}
              onChange={e => setQuery(e.target.value)}
              placeholder={t('Search: Class 5, Maths, refund, payout...')}
              aria-label={t('Search the sitemap and guides')}
              className="w-full h-12 rounded-xl border border-bone bg-white ps-11 pe-4 text-[14.5px] text-carbon placeholder:text-slate focus:outline-none focus:border-brand-royal"
            />
          </div>
        </div>
      </div>

      <div className="max-w-[1280px] mx-auto px-[5%] md:px-[4%] py-6 sm:py-8">
        {q ? (
          <SearchResults query={q} tree={tree} tiles={tiles} />
        ) : (
          <>
            <div role="tablist" aria-label={t('Guide sections')} className="flex gap-1 shadow-[inset_0_-1px_0_var(--color-bone)] mb-6 overflow-x-auto">
              {TABS.map(x => (
                <button
                  key={x.id}
                  role="tab"
                  type="button"
                  aria-selected={tab === x.id}
                  onClick={() => setTab(x.id)}
                  className={`shrink-0 px-3 sm:px-4 min-h-11 text-[14px] font-semibold border-b-2 bg-transparent cursor-pointer ${tab === x.id ? 'border-brand-royal text-brand-royal' : 'border-transparent text-slate hover:text-carbon'}`}
                >
                  {t(x.label)}
                </button>
              ))}
            </div>
            {tab === 'buyer' ? <GuideView sections={BUYER_SECTIONS} audience="buyer" cta={{ label: 'Start shopping', to: '/?browse=1' }} /> : null}
            {tab === 'seller' ? <GuideView sections={SELLER_SECTIONS} audience="seller" cta={{ label: 'Open my store', to: '/become-a-seller' }} /> : null}
            {tab === 'explore' ? <Directory tree={tree} loading={loading} tiles={tiles} /> : null}
          </>
        )}
      </div>
      </main>
      <Footer />
    </div>
  );
}

function Block({ id, title, hint, children }: { id: string; title: string; hint?: string; children: ReactNode }) {
  const t = useT();
  return (
    <section id={id} aria-labelledby={`${id}-h`} className="scroll-mt-28">
      <h2 id={`${id}-h`} className="m-0 font-serif text-[22px] sm:text-[26px] text-carbon">{t(title)}</h2>
      {hint ? <p className="m-0 mt-1 text-[13.5px] text-slate">{t(hint)}</p> : null}
      <div className="mt-4">{children}</div>
    </section>
  );
}

function LinkList({ title, links }: { title: string; links: LinkItem[] }) {
  const t = useT();
  return (
    <div className="rounded-2xl border border-bone p-4 sm:p-5">
      <h3 className="m-0 mb-2 text-[12px] font-bold text-carbon uppercase tracking-[0.12em]">{t(title)}</h3>
      <ul className="m-0 p-0 list-none flex flex-col">
        {links.map(l => <li key={l.to}><Link to={l.to} className={linkCls}>{t(l.label)}</Link></li>)}
      </ul>
    </div>
  );
}

/** Sub-categories at any depth; each level is indented. */
function CategoryBranch({ nodes, depth }: { nodes: CategoryNode[]; depth: number }) {
  const shown = visibleNodes(nodes);
  if (!shown.length) return null;
  return (
    <ul className={depth ? 'm-0 ms-2 ps-3 list-none border-s border-bone flex flex-col' : 'm-0 p-0 list-none flex flex-col'}>
      {shown.map(n => (
        <li key={n._id}>
          <Link to={categoryPath(n)} className={linkCls}>{n.name}</Link>
          <CategoryBranch nodes={n.children ?? []} depth={depth + 1} />
        </li>
      ))}
    </ul>
  );
}

const PREVIEW = 5;

function SubjectCard({ root }: { root: CategoryNode }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const children = visibleNodes(root.children ?? []);
  const nested = children.some(c => visibleNodes(c.children ?? []).length > 0);
  const hasMore = children.length > PREVIEW || nested;
  return (
    <div className="rounded-2xl border border-bone p-4">
      <div className="flex items-center gap-2">
        <Link to={categoryPath(root)} className="min-w-0 flex-1 text-[15px] font-bold text-carbon hover:text-brand-orange no-underline inline-flex items-center min-h-11">{root.name}</Link>
        {root.productCount ? <span className="shrink-0 text-[12px] font-semibold text-brand-royal bg-brand-royal/10 rounded-full px-2.5 py-0.5">{root.productCount}</span> : null}
        {children.length ? (
          <button
            type="button"
            onClick={() => setOpen(v => !v)}
            aria-expanded={open}
            aria-label={`${root.name}: ${t('Show topics')}`}
            className="sm:hidden shrink-0 w-11 h-11 inline-flex items-center justify-center rounded-lg bg-transparent border border-bone text-slate cursor-pointer"
          >
            <ChevronDown size={16} className={open ? 'rotate-180' : ''} />
          </button>
        ) : null}
      </div>
      {children.length ? (
        <div className={open ? 'mt-1' : 'mt-1 hidden sm:block'}>
          {open ? <CategoryBranch nodes={children} depth={0} /> : (
            <ul className="m-0 p-0 list-none flex flex-col">
              {children.slice(0, PREVIEW).map(c => (
                <li key={c._id}><Link to={categoryPath(c)} className={linkCls}>{c.name}</Link></li>
              ))}
            </ul>
          )}
          {hasMore ? (
            <button type="button" onClick={() => setOpen(v => !v)} aria-expanded={open} className="hidden sm:inline-flex items-center min-h-9 p-0 bg-transparent border-0 text-[13px] font-semibold text-brand-royal cursor-pointer">
              {t(open ? 'Show less' : 'Show all topics')}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function Directory({ tree, loading, tiles }: { tree: CategoryNode[]; loading: boolean; tiles: ResourceTile[] }) {
  const t = useT();
  const roots = visibleNodes(tree);
  const popular = usePopularLinks();
  const jumps = JUMPS.filter(j => j.id !== 'sm-types' || tiles.length > 0);
  return (
    <div className="flex flex-col gap-10">
      <nav aria-label={t('On this page')} className="flex flex-wrap gap-2">
        {jumps.map(j => (
          <a key={j.id} href={`#${j.id}`} className="inline-flex items-center min-h-9 rounded-full bg-bone/60 px-3.5 text-[12.5px] font-semibold text-carbon no-underline hover:bg-brand-royal hover:text-white">{t(j.label)}</a>
        ))}
      </nav>

      <Block id="sm-popular" title="Popular">
        <ul className="m-0 p-0 list-none grid grid-cols-1 min-[420px]:grid-cols-2 lg:grid-cols-3 gap-3">
          {popular.map(p => (
            <li key={p.to}>
              <Link to={p.to} className="flex items-center gap-3 h-full rounded-2xl border border-bone p-4 no-underline hover:border-brand-royal hover:shadow-sm transition">
                <span aria-hidden className="shrink-0 w-10 h-10 rounded-xl bg-brand-royal/10 text-brand-royal flex items-center justify-center"><p.Icon size={19} /></span>
                <span className="min-w-0">
                  <span className="block text-[14px] font-bold text-carbon">{t(p.label)}</span>
                  <span className="block text-[12.5px] text-slate">{t(p.hint)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </Block>

      <Block id="sm-class" title="Shop by class" hint="Pick your child's or your students' class.">
        <ul className="m-0 p-0 list-none grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
          {CLASS_LEVELS.map(c => (
            <li key={c.value} className="flex"><Link to={browsePath(c.value)} className={`${pillCls} w-full`}>{t(c.label)}</Link></li>
          ))}
        </ul>
      </Block>

      <Block id="sm-subject" title="Shop by subject" hint="The number shows how many products are in each subject.">
        {loading && roots.length === 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3" aria-busy="true">
            {[0, 1, 2, 3].map(i => <div key={i} className="h-36 rounded-2xl bg-bone/70 animate-pulse" />)}
          </div>
        ) : roots.length === 0 ? (
          <p className="text-[13.5px] text-slate m-0">{t('Subjects will appear here soon.')}</p>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 items-start">
            {roots.map(r => <SubjectCard key={r._id} root={r} />)}
          </div>
        )}
      </Block>

      {tiles.length ? (
        <Block id="sm-types" title="Shop by resource type">
          <ul className="m-0 p-0 list-none flex flex-wrap gap-2">
            {tiles.map(r => (
              <li key={r.to}>
                <Link to={r.to} className={pillCls}>
                  <BookOpen size={15} aria-hidden className="text-brand-royal" />
                  <span>{t(r.label)}</span>
                  <span className="text-[12px] text-slate">{r.count}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Block>
      ) : null}

      <Block id="sm-help" title="Help">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {HELP_GROUPS.map(g => <LinkList key={g.title} title={g.title} links={g.links} />)}
        </div>
      </Block>

      <Block id="sm-more" title="Account and policies">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <LinkList title="Account" links={accountLinks()} />
          <LinkList title="Edudeen" links={COMPANY_LINKS} />
          <LinkList title="Legal" links={POLICY_LINKS} />
        </div>
      </Block>
    </div>
  );
}

type Hit = { key: string; to: string; label: string; note?: string; translate?: boolean };

function SearchResults({ query, tree, tiles }: { query: string; tree: CategoryNode[]; tiles: ResourceTile[] }) {
  const t = useT();
  const groups = useMemo(() => {
    const alternatives = searchAlternatives(query);
    // Matches the English text and, in Urdu mode, the translated label too.
    const match = (...texts: string[]) => {
      const hay = texts.join(' ').toLowerCase();
      return alternatives.some(a => a.split(/\s+/).every(w => hasWord(hay, w)));
    };

    const seen = new Set<string>();
    const pages: Hit[] = [...POPULAR, ...HELP_GROUPS.flatMap(g => g.links), ...accountLinks(), ...COMPANY_LINKS, ...POLICY_LINKS]
      .filter(l => !seen.has(l.to) && seen.add(l.to) && match(l.label, t(l.label), KEYWORDS[l.to] ?? ''))
      .map(l => ({ key: l.to, to: l.to, label: l.label, translate: true }));
    const classes: Hit[] = CLASS_LEVELS.filter(c => match(c.label, t(c.label)))
      .map(c => ({ key: c.value, to: browsePath(c.value), label: c.label, translate: true }));
    const subjects: Hit[] = flatten(tree).filter(({ node, parent }) => match(node.name, parent, t(node.name)))
      .slice(0, 12).map(({ node, parent }) => ({ key: node._id, to: categoryPath(node), label: node.name, note: parent }));
    const types: Hit[] = tiles.filter(r => match(r.label, t(r.label)))
      .map(r => ({ key: r.to, to: r.to, label: r.label, translate: true }));
    const guideSources = [{ audience: 'buyer' as const, sections: BUYER_SECTIONS }, { audience: 'seller' as const, sections: SELLER_SECTIONS }];
    // As typed first; the aliases only when that finds nothing.
    const guides: Hit[] = (alternatives.map(a => searchGuides(a, guideSources, 8)).find(h => h.length > 0) ?? [])
      .map(h => ({ key: h.id, to: h.to, label: h.title, note: h.audience === 'seller' ? 'Seller guide' : 'Buyer guide', translate: true }));

    return [
      { title: 'Classes', hits: classes },
      { title: 'Subjects', hits: subjects },
      { title: 'Resource types', hits: types },
      { title: 'From the guides', hits: guides },
      { title: 'Pages', hits: pages },
    ].filter(g => g.hits.length > 0);
  }, [query, tree, tiles, t]);

  if (groups.length === 0) {
    return (
      <div className="flex flex-col items-start gap-3 py-6" role="status">
        <p className="m-0 text-[14px] text-slate">{t('Nothing matches your search. Try another word.')}</p>
        <Link to={`/?search=${encodeURIComponent(query)}`} className={pillCls}><Search size={15} aria-hidden />{t('Search products instead')}</Link>
        <Link to="/contact-us" className={pillCls}><HelpCircle size={15} aria-hidden />{t('Contact Us')}</Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6" role="region" aria-label={t('Search results')}>
      <Link to={`/?search=${encodeURIComponent(query)}`} className={`${pillCls} self-start`}><Home size={15} aria-hidden />{t('Search products instead')}</Link>
      {groups.map(g => (
        <section key={g.title}>
          <h2 className="m-0 mb-2 text-[12px] font-bold text-carbon uppercase tracking-[0.12em]">{t(g.title)}</h2>
          <ul className="m-0 p-0 list-none grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {g.hits.map(h => (
              <li key={h.key}>
                <Link to={h.to} className="flex flex-col justify-center h-full min-h-12 rounded-xl border border-bone px-3.5 py-2 no-underline hover:border-brand-royal">
                  <span className="text-[14px] font-semibold text-carbon">{h.translate ? t(h.label) : h.label}</span>
                  {h.note ? <span className="text-[12px] text-slate">{h.translate ? t(h.note) : h.note}</span> : null}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}

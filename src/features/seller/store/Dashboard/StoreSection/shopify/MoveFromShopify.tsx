import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle, CheckCircle2, ChevronDown, Download, ExternalLink, FileSpreadsheet, Info, KeyRound, Loader2,
  PlugZap, RefreshCw, ShieldCheck, Store as StoreIcon, Upload, X, XCircle,
} from 'lucide-react';
import { clsx } from 'clsx';
import { usePageTitle } from '@/hooks/usePageTitle';
import { StorePageHeader, useStoreWorkspace } from '@/components/layouts/StoreLayout';
import { Badge, Button, Input } from '@/components/comman/ui';
import { ConfirmActionModal } from '@/components/comman/ui/ConfirmActionModal';
import { ProgressBar } from '@/components/comman/ui/ProgressBar';
import { ListFooter } from '@/components/comman/ui/ListFooter';
import { usePagedList } from '@/hooks/usePagedList';
import { useNow } from '@/hooks/useNow';
import { useToast } from '@/contexts/ToastContext';
import { saveCsv } from '@/api/services/adminExports';
import { errorMessage } from '@/utils/bulkRun';
import { localeDate, localeDateTime } from '@/utils/localeTime';
import {
  apiShopifyCancelJob, apiShopifyConnect, apiShopifyDisconnect, apiShopifyImport, apiShopifyImportCsv, apiShopifyJob,
  apiShopifyStatus, apiShopifyStopSync, isJobActive, SHOPIFY_CSV_MAX_BYTES, SHOPIFY_ENTITIES,
  type ShopifyConnectResult, type ShopifyEntity, type ShopifyImportIssue, type ShopifyImportJob, type ShopifyStatus,
} from '@/api/services/shopifyImport';

const ENTITY_LABEL: Record<ShopifyEntity, string> = { products: 'Products', customers: 'Customers', orders: 'Past orders' };
const ENTITY_HINT: Record<ShopifyEntity, string> = {
  products: 'Created as drafts with photos, prices, variants, stock and SKUs. You review them, then publish.',
  customers: 'Saved as your store contacts (name, email, phone, address, total spent). No Edudeen accounts are made and no emails are sent.',
  orders: 'Read-only sales history. Kept out of Edudeen payouts, commission, accounts and stock.',
};
const CURRENCIES = ['PKR', 'USD', 'GBP', 'AED', 'SAR', 'EUR', 'CAD', 'AUD'];
const SCOPES = ['read_products', 'read_inventory', 'read_customers', 'read_orders', 'read_all_orders'];
const JOB_STATUS: Record<ShopifyImportJob['status'], { label: string; color: 'gray' | 'blue' | 'green' | 'red' | 'yellow' }> = {
  queued: { label: 'Starting', color: 'blue' },
  running: { label: 'Importing', color: 'blue' },
  done: { label: 'Finished', color: 'green' },
  failed: { label: 'Stopped with an error', color: 'red' },
  cancelled: { label: 'Stopped', color: 'yellow' },
};

const card = 'bg-white border border-bone rounded-xl px-4 sm:px-5 py-4 flex flex-col gap-3';

function csvEscape(v: string) {
  return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v;
}

// ── Step-by-step guide ───────────────────────────────────────────────────────

function AppGuide() {
  return (
    <details className="group rounded-lg border border-bone bg-cream/60 px-4 py-3 text-[13px] text-graphite">
      <summary className="cursor-pointer list-none flex items-center justify-between gap-2 font-semibold text-carbon min-h-[32px]">
        How do I get the Client ID and secret? (5 minutes)
        <ChevronDown size={16} className="shrink-0 transition-transform group-open:rotate-180" />
      </summary>
      <ol className="m-0 mt-3 ps-5 flex flex-col gap-2 leading-relaxed">
        <li>In your <strong>Shopify admin</strong> go to <strong>Settings → Apps</strong> and click <strong>Develop apps</strong>, then <strong>Build apps in Dev Dashboard</strong>.</li>
        <li>Click <strong>Create app</strong> and name it, e.g. <em>Edudeen transfer</em>.</li>
        <li>In the app's <strong>Configuration</strong> (or <strong>Versions</strong>), choose these <strong>Admin API scopes</strong>:
          <span className="flex flex-wrap gap-1.5 mt-1.5">
            {SCOPES.map(s => <code key={s} className="rounded bg-white border border-bone px-1.5 py-0.5 text-[12px] text-carbon">{s}</code>)}
          </span>
        </li>
        <li>Under <strong>Protected customer data</strong>, allow access to <strong>name, email, phone and address</strong> (needed to bring your customers).</li>
        <li><strong>Release</strong> the version, then <strong>Install</strong> the app on your store.</li>
        <li>Open the app's <strong>Settings</strong> and copy the <strong>Client ID</strong> and <strong>Client secret</strong> into the form here.</li>
      </ol>
      <p className="m-0 mt-3 flex items-start gap-2 text-[12.5px] text-slate">
        <ShieldCheck size={15} className="shrink-0 mt-px text-brand-green" />
        <span>The app only <strong>reads</strong>. Edudeen never changes anything in your Shopify store, and your secret is stored encrypted.</span>
      </p>
    </details>
  );
}

// ── Not connected: connect by API ────────────────────────────────────────────

function ConnectCard({ storeId, onConnected }: { storeId: string; onConnected: (r: ShopifyConnectResult) => void }) {
  const [shop, setShop] = useState('');
  const [clientId, setClientId] = useState('');
  const [clientSecret, setClientSecret] = useState('');
  const [legacy, setLegacy] = useState(false);
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const ready = shop.trim() && (legacy ? token.trim() : clientId.trim() && clientSecret.trim());
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!ready || busy) return;
    setBusy(true); setError('');
    try {
      const res = await apiShopifyConnect(storeId, legacy
        ? { shop: shop.trim(), accessToken: token.trim() }
        : { shop: shop.trim(), clientId: clientId.trim(), clientSecret: clientSecret.trim() });
      setClientSecret(''); setToken('');
      onConnected(res.data);
    } catch (err) {
      setError(errorMessage(err) || 'Could not connect to Shopify.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className={card} aria-labelledby="shopify-connect-title">
      <div className="flex items-start gap-3">
        <span className="size-10 shrink-0 rounded-xl bg-brand-pale-orange text-brand-orange flex items-center justify-center"><PlugZap size={18} /></span>
        <div>
          <h2 id="shopify-connect-title" className="text-[15px] font-bold text-carbon m-0">Connect your Shopify store <Badge color="green" size="sm">Recommended</Badge></h2>
          <p className="text-[13px] text-slate m-0 mt-1">Brings everything at once (products with photos and variants, customers, full order history) and keeps syncing new changes for 30 days while you move.</p>
        </div>
      </div>
      <form onSubmit={submit} className="flex flex-col gap-3">
        <Input
          label="Shopify store address" value={shop} onChange={e => setShop(e.target.value)} autoComplete="off"
          placeholder="mystore.myshopify.com" spellCheck={false}
        />
        {legacy ? (
          <Input label="Admin API access token" value={token} onChange={e => setToken(e.target.value)} autoComplete="off" placeholder="shpat_…" type="password" spellCheck={false} />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Client ID" value={clientId} onChange={e => setClientId(e.target.value)} autoComplete="off" spellCheck={false} />
            <Input label="Client secret" value={clientSecret} onChange={e => setClientSecret(e.target.value)} autoComplete="off" type="password" spellCheck={false} />
          </div>
        )}
        <label className="inline-flex items-center gap-2 text-[12.5px] text-graphite cursor-pointer self-start min-h-[32px]">
          <input type="checkbox" checked={legacy} onChange={e => { setLegacy(e.target.checked); setError(''); }} className="size-4 accent-brand-orange" />
          I have an older custom app with an access token (made before 2026)
        </label>
        {error && <p role="alert" className="m-0 flex items-start gap-2 rounded-lg bg-error-bg border border-error-border px-3 py-2 text-[13px] text-error"><AlertTriangle size={15} className="shrink-0 mt-px" />{error}</p>}
        <div><Button type="submit" variant="primary" icon={<KeyRound size={15} />} loading={busy} disabled={!ready}>Check and connect</Button></div>
      </form>
      {!legacy && <AppGuide />}
    </section>
  );
}

// ── Not connected: Shopify export files ─────────────────────────────────────

function CsvCard({ storeId, defaultCurrency, onStarted }: { storeId: string; defaultCurrency: string; onStarted: (j: ShopifyImportJob) => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [currency, setCurrency] = useState(defaultCurrency);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  function add(list: FileList | null) {
    setError('');
    const picked = Array.from(list ?? []);
    if (picked.some(f => !/\.csv$/i.test(f.name))) { setError('Only .csv files exported from Shopify can be used.'); return; }
    if (picked.some(f => f.size > SHOPIFY_CSV_MAX_BYTES)) { setError('A file is larger than 25 MB. Export fewer items at a time.'); return; }
    const next = [...files, ...picked].filter((f, i, all) => all.findIndex(x => x.name === f.name && x.size === f.size) === i);
    if (next.length > 3) { setError('Upload at most 3 files: one Products, one Customers and one Orders export.'); return; }
    setFiles(next);
    if (inputRef.current) inputRef.current.value = '';
  }

  async function start() {
    if (!files.length || busy) return;
    setBusy(true); setError('');
    try { onStarted((await apiShopifyImportCsv(storeId, files, currency)).data); setFiles([]); }
    catch (err) { setError(errorMessage(err) || 'Could not read the files.'); }
    finally { setBusy(false); }
  }

  return (
    <section className={card} aria-labelledby="shopify-csv-title">
      <div className="flex items-start gap-3">
        <span className="size-10 shrink-0 rounded-xl bg-cream text-graphite flex items-center justify-center"><FileSpreadsheet size={18} /></span>
        <div>
          <h2 id="shopify-csv-title" className="text-[15px] font-bold text-carbon m-0">Or upload Shopify export files</h2>
          <p className="text-[13px] text-slate m-0 mt-1">No app needed. In Shopify: <strong>Products → Export</strong>, <strong>Customers → Export</strong> and <strong>Orders → Export</strong>, each as "CSV for Excel, Numbers, or other spreadsheet programs". Upload one, two or all three.</p>
        </div>
      </div>
      <label
        className="flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-bone bg-cream/50 px-4 py-6 text-center cursor-pointer hover:border-brand-orange/60"
        onDragOver={e => e.preventDefault()}
        onDrop={e => { e.preventDefault(); add(e.dataTransfer.files); }}
      >
        <Upload size={20} className="text-slate" />
        <span className="text-[13px] font-semibold text-carbon">Drop the CSV files here or click to choose</span>
        <span className="text-[12px] text-slate">Up to 3 files, 25 MB each. The file type is recognised automatically.</span>
        <input ref={inputRef} type="file" accept=".csv,text/csv" multiple className="sr-only" aria-label="Shopify export files" onChange={e => add(e.target.files)} />
      </label>
      {files.length > 0 && (
        <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
          {files.map(f => (
            <li key={f.name + f.size} className="flex items-center gap-2 rounded-lg border border-bone px-3 py-2 text-[13px]">
              <FileSpreadsheet size={15} className="text-brand-green shrink-0" />
              <span className="flex-1 min-w-0 truncate text-carbon">{f.name}</span>
              <span className="text-[12px] text-slate shrink-0">{(f.size / 1024).toFixed(0)} KB</span>
              <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter(x => x !== f))} className="size-8 inline-flex items-center justify-center rounded-md bg-transparent border-none cursor-pointer text-slate hover:bg-cream"><X size={14} /></button>
            </li>
          ))}
        </ul>
      )}
      <label className="flex flex-col gap-1.5 text-[12px] font-medium text-charcoal max-w-[280px]">
        Currency of your Shopify prices
        <select value={currency} onChange={e => setCurrency(e.target.value)} className="h-10 rounded-md border border-bone bg-white px-3 text-[13px] text-carbon">
          {[...new Set([defaultCurrency, ...CURRENCIES])].map(c => <option key={c} value={c}>{c}</option>)}
        </select>
        <span className="font-normal text-slate">If it differs from your Edudeen store currency, prices are converted at today's rate.</span>
      </label>
      {error && <p role="alert" className="m-0 flex items-start gap-2 rounded-lg bg-error-bg border border-error-border px-3 py-2 text-[13px] text-error"><AlertTriangle size={15} className="shrink-0 mt-px" />{error}</p>}
      <div><Button variant="outline" icon={<Upload size={15} />} loading={busy} disabled={!files.length} onClick={start}>Upload and import</Button></div>
    </section>
  );
}

// ── Connected: what to import ────────────────────────────────────────────────

function ImportOptions({ storeId, counts, missingScopes, warnings, onStarted, disabled }: {
  storeId: string;
  counts: ShopifyConnectResult['counts'] | null;
  missingScopes: string[];
  warnings: string[];
  onStarted: (j: ShopifyImportJob) => void;
  disabled: boolean;
}) {
  const [picked, setPicked] = useState<Record<ShopifyEntity, boolean>>({ products: true, customers: true, orders: true });
  const [archived, setArchived] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const chosen = SHOPIFY_ENTITIES.filter(e => picked[e]);

  async function start() {
    if (!chosen.length || busy) return;
    setBusy(true); setError('');
    try { onStarted((await apiShopifyImport(storeId, { entities: chosen, kind: 'full', includeArchived: archived })).data); }
    catch (err) { setError(errorMessage(err) || 'Could not start the import.'); }
    finally { setBusy(false); }
  }

  return (
    <section className={card} aria-labelledby="shopify-what-title">
      <h2 id="shopify-what-title" className="text-[15px] font-bold text-carbon m-0">What should we bring over?</h2>
      {(warnings.length > 0 || missingScopes.length > 0) && (
        <div className="rounded-lg bg-[#fdf2da] border border-[#f1d9a6] px-3 py-2 text-[12.5px] text-[#7a5200] flex flex-col gap-1">
          {warnings.map(w => <p key={w} className="m-0 flex items-start gap-1.5"><AlertTriangle size={14} className="shrink-0 mt-px" />{w}</p>)}
        </div>
      )}
      <div className="flex flex-col gap-2">
        {SHOPIFY_ENTITIES.map(e => (
          <label key={e} className={clsx('flex items-start gap-3 rounded-lg border px-3 py-3 cursor-pointer', picked[e] ? 'border-brand-orange/50 bg-brand-pale-orange/40' : 'border-bone bg-white')}>
            <input type="checkbox" checked={picked[e]} onChange={ev => setPicked(p => ({ ...p, [e]: ev.target.checked }))} className="size-4 mt-0.5 accent-brand-orange" />
            <span className="min-w-0">
              <span className="block text-[13.5px] font-semibold text-carbon">
                {ENTITY_LABEL[e]}{counts ? <span className="text-slate font-normal"> · {counts[e].toLocaleString()} on Shopify</span> : null}
              </span>
              <span className="block text-[12.5px] text-slate mt-0.5">{ENTITY_HINT[e]}</span>
            </span>
          </label>
        ))}
      </div>
      <label className="inline-flex items-center gap-2 text-[12.5px] text-graphite cursor-pointer self-start min-h-[32px]">
        <input type="checkbox" checked={archived} onChange={e => setArchived(e.target.checked)} className="size-4 accent-brand-orange" />
        Also import products that are archived on Shopify
      </label>
      <p className="m-0 flex items-start gap-2 text-[12.5px] text-slate">
        <Info size={14} className="shrink-0 mt-px" />
        <span>Nothing goes live by itself: imported products arrive as <strong>drafts</strong>. Check them (photos, category, class range), then publish. Running the import again updates what changed and never makes duplicates.</span>
      </p>
      {error && <p role="alert" className="m-0 text-[13px] text-error">{error}</p>}
      <div><Button variant="primary" size="lg" loading={busy} disabled={!chosen.length || disabled} onClick={start}>Start import</Button></div>
    </section>
  );
}

// ── Connected: connection panel ──────────────────────────────────────────────

function ConnectionPanel({ storeId, status, onChanged, onStarted, jobRunning }: {
  storeId: string; status: ShopifyStatus; onChanged: () => void; onStarted: (j: ShopifyImportJob) => void; jobRunning: boolean;
}) {
  const toast = useToast();
  const c = status.connection!;
  const [busy, setBusy] = useState<'' | 'sync' | 'stop' | 'disconnect'>('');
  const [confirm, setConfirm] = useState(false);
  const now = useNow(60_000);
  const syncing = !!c.syncUntil && new Date(c.syncUntil).getTime() > now;

  async function run(kind: 'sync' | 'stop' | 'disconnect') {
    setBusy(kind);
    try {
      if (kind === 'sync') onStarted((await apiShopifyImport(storeId, { entities: SHOPIFY_ENTITIES, kind: 'sync' })).data);
      else if (kind === 'stop') { await apiShopifyStopSync(storeId); toast.success('Automatic sync stopped.'); onChanged(); }
      else { await apiShopifyDisconnect(storeId); toast.success('Shopify disconnected. Everything imported stays.'); setConfirm(false); onChanged(); }
    } catch (err) {
      toast.error(errorMessage(err) || 'Something went wrong.');
    } finally {
      setBusy('');
    }
  }

  return (
    <section className={card} aria-label="Shopify connection">
      <div className="flex flex-wrap items-start gap-3">
        <span className="size-10 shrink-0 rounded-xl bg-[#e9f5df] text-brand-green flex items-center justify-center"><StoreIcon size={18} /></span>
        <div className="flex-1 min-w-[200px]">
          <h2 className="text-[15px] font-bold text-carbon m-0 flex flex-wrap items-center gap-2">
            {c.shopName || c.shopDomain}
            {c.status === 'connected' ? <Badge color="green" size="sm">Connected</Badge> : <Badge color="red" size="sm">Needs attention</Badge>}
          </h2>
          <p className="text-[12.5px] text-slate m-0 mt-0.5">
            {c.shopDomain}{c.shopCurrency ? ` · prices in ${c.shopCurrency}` : ''}
          </p>
        </div>
      </div>
      {c.lastError && (
        <p role="alert" className="m-0 flex items-start gap-2 rounded-lg bg-error-bg border border-error-border px-3 py-2 text-[13px] text-error"><AlertTriangle size={15} className="shrink-0 mt-px" />{c.lastError}</p>
      )}
      <div className="rounded-lg bg-cream/70 px-3 py-2.5 text-[13px] text-graphite flex flex-col gap-1">
        {syncing
          ? <p className="m-0 flex items-start gap-2"><RefreshCw size={14} className="shrink-0 mt-[3px] text-brand-green" /><span>Syncing new Shopify changes every 3 hours until <strong>{localeDate(new Date(c.syncUntil!), { day: 'numeric', month: 'short', year: 'numeric' })}</strong>, so you can keep both shops open while you move.</span></p>
          : <p className="m-0">Automatic sync is off. Use <strong>Sync now</strong> to bring the latest changes.</p>}
        {c.lastSyncAt && <p className="m-0 text-[12px] text-slate">Last synced {localeDateTime(new Date(c.lastSyncAt))}</p>}
        <p className="m-0 text-[12px] text-slate">On Edudeen: {status.imported.products.toLocaleString()} products · {status.imported.contacts.toLocaleString()} contacts · {status.imported.orders.toLocaleString()} past orders</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" size="sm" icon={<RefreshCw size={14} />} loading={busy === 'sync'} disabled={jobRunning || c.status === 'disconnected'} onClick={() => run('sync')}>Sync now</Button>
        {syncing && <Button variant="ghost" size="sm" loading={busy === 'stop'} onClick={() => run('stop')}>Stop automatic sync</Button>}
        <Button variant="ghost" size="sm" className="text-error!" disabled={jobRunning} onClick={() => setConfirm(true)}>Disconnect</Button>
      </div>
      {confirm && (
        <ConfirmActionModal
          title="Disconnect Shopify?"
          message="Edudeen will forget the app's secret and stop syncing. Everything already imported (products, contacts, past orders) stays on Edudeen."
          confirmLabel="Disconnect" danger busy={busy === 'disconnect'}
          onConfirm={() => run('disconnect')} onClose={() => setConfirm(false)}
        />
      )}
    </section>
  );
}

// ── A job: progress, then the report ─────────────────────────────────────────

function EntityProgress({ job, entity }: { job: ShopifyImportJob; entity: ShopifyEntity }) {
  const c = job.counts[entity];
  const total = job.totals[entity];
  const seen = c?.seen ?? 0;
  const pct = total ? Math.round((seen / total) * 100) : job.status === 'done' ? 100 : 0;
  const active = isJobActive(job) && job.stage === entity;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2 text-[13px]">
        <span className="font-semibold text-carbon flex items-center gap-1.5">
          {active && <Loader2 size={13} className="animate-spin text-brand-orange" />}
          {ENTITY_LABEL[entity]}
        </span>
        <span className="text-[12px] text-slate">{seen.toLocaleString()}{total ? ` of ${total.toLocaleString()}` : ''}</span>
      </div>
      {(total || job.status === 'done') && <ProgressBar value={pct} color={job.status === 'failed' ? 'gray' : 'green'} />}
      {c && (
        <p className="m-0 flex flex-wrap gap-x-3 gap-y-0.5 text-[12px] text-slate">
          <span><strong className="text-carbon">{c.created}</strong> added</span>
          <span><strong className="text-carbon">{c.updated}</strong> updated</span>
          <span>{c.unchanged} unchanged</span>
          {c.skipped > 0 && <span className="text-[#946200]">{c.skipped} skipped</span>}
          {c.failed > 0 && <span className="text-error">{c.failed} failed</span>}
        </p>
      )}
    </div>
  );
}

function IssuesReport({ storeId, issues }: { storeId: string; issues: ShopifyImportIssue[] }) {
  const [entity, setEntity] = useState<'' | ShopifyEntity>('');
  const [level, setLevel] = useState<'' | ShopifyImportIssue['level']>('');
  const shown = useMemo(() => issues.filter(i => (!entity || i.entity === entity) && (!level || i.level === level)), [issues, entity, level]);
  const { pageItems, anchor, footer } = usePagedList(shown, 'seller.shopifyIssues', `${entity}|${level}`);

  function download() {
    const rows = [['Type', 'Level', 'Title', 'Message', 'Shopify ref', 'Edudeen product id']];
    for (const i of issues) rows.push([ENTITY_LABEL[i.entity] ?? i.entity, i.level, i.title, i.message, i.ref, i.localId ?? '']);
    saveCsv(rows.map(r => r.map(c => csvEscape(String(c ?? ''))).join(',')).join('\n'), 'shopify-import-report.csv');
  }

  if (!issues.length) return <p className="m-0 flex items-center gap-2 text-[13px] text-success"><CheckCircle2 size={15} /> Nothing needs your attention.</p>;
  const sel = 'h-9 rounded-md border border-bone bg-white px-2 text-[12.5px] text-carbon';
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-[14px] font-bold text-carbon m-0 me-auto">Things to check ({issues.length.toLocaleString()})</h3>
        <select aria-label="Filter by type" value={entity} onChange={e => setEntity(e.target.value as ShopifyEntity | '')} className={sel}>
          <option value="">All types</option>
          {SHOPIFY_ENTITIES.map(e => <option key={e} value={e}>{ENTITY_LABEL[e]}</option>)}
        </select>
        <select aria-label="Filter by level" value={level} onChange={e => setLevel(e.target.value as ShopifyImportIssue['level'] | '')} className={sel}>
          <option value="">All</option>
          <option value="error">Failed</option>
          <option value="warning">Please check</option>
          <option value="info">For information</option>
        </select>
        <Button variant="outline" size="sm" icon={<Download size={13} />} onClick={download}>Download report (CSV)</Button>
      </div>
      <ul ref={anchor} className="m-0 p-0 list-none divide-y divide-[#f0eee6] rounded-lg border border-bone scroll-mt-20">
        {pageItems.map((i, k) => (
          <li key={`${i.ref}-${k}`} className="flex items-start gap-2.5 px-3 py-2.5">
            {i.level === 'error' ? <XCircle size={15} className="shrink-0 mt-0.5 text-error" />
              : i.level === 'warning' ? <AlertTriangle size={15} className="shrink-0 mt-0.5 text-[#c48a00]" />
              : <Info size={15} className="shrink-0 mt-0.5 text-slate" />}
            <div className="min-w-0 flex-1">
              <p className="m-0 text-[13px] font-semibold text-carbon break-words">{i.title || '(no title)'} <span className="font-normal text-slate">· {ENTITY_LABEL[i.entity] ?? i.entity}</span></p>
              <p className="m-0 text-[12.5px] text-graphite break-words">{i.message}</p>
            </div>
            {i.localId && i.entity === 'products' && (
              <Link to={`/store/${storeId}/products/edit/${i.localId}`} className="shrink-0 inline-flex items-center gap-1 min-h-[32px] text-[12.5px] font-semibold text-brand-orange no-underline hover:underline">
                Edit <ExternalLink size={12} />
              </Link>
            )}
          </li>
        ))}
      </ul>
      <ListFooter {...footer} label="items" />
    </div>
  );
}

function JobCard({ storeId, job, onCancel, cancelling }: { storeId: string; job: ShopifyImportJob; onCancel: () => void; cancelling: boolean }) {
  const st = JOB_STATUS[job.status];
  const active = isJobActive(job);
  const finished = !active;
  const has = (e: ShopifyEntity) => job.entities.includes(e);
  const link = 'inline-flex items-center min-h-[40px] px-3.5 rounded-lg border border-bone bg-white text-[13px] font-semibold text-carbon no-underline hover:bg-cream';
  return (
    <section className={card} aria-label="Import progress" aria-live="polite">
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="text-[15px] font-bold text-carbon m-0 me-auto">
          {job.kind === 'sync' ? 'Sync' : 'Import'} from {job.source === 'csv' ? 'export files' : 'Shopify'}
        </h2>
        <Badge color={st.color} size="sm">{st.label}</Badge>
        {active && <Button variant="ghost" size="sm" loading={cancelling} onClick={onCancel}>Stop</Button>}
      </div>
      {active && <p className="m-0 text-[12.5px] text-slate">You can leave this page; the import carries on and you can come back to see the result.</p>}
      <div className="flex flex-col gap-4">
        {job.entities.map(e => <EntityProgress key={e} job={job} entity={e} />)}
      </div>
      {job.status === 'failed' && job.error && (
        <p role="alert" className="m-0 flex items-start gap-2 rounded-lg bg-error-bg border border-error-border px-3 py-2 text-[13px] text-error"><AlertTriangle size={15} className="shrink-0 mt-px" />{job.error}</p>
      )}
      {finished && (
        <>
          <div className="flex flex-wrap gap-2">
            {has('products') && <Link to={`/store/${storeId}/products?status=draft`} className={link}>Review drafts</Link>}
            {has('customers') && <Link to={`/store/${storeId}/customer/shopify`} className={link}>Shopify contacts</Link>}
            {has('orders') && <Link to={`/store/${storeId}/orders/shopify`} className={link}>Shopify order history</Link>}
          </div>
          {job.issues ? <IssuesReport storeId={storeId} issues={job.issues} /> : <p className="m-0 text-[12.5px] text-slate">Loading the report…</p>}
        </>
      )}
    </section>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function MoveFromShopify() {
  usePageTitle('Move from Shopify');
  const { storeId, store } = useStoreWorkspace();
  const toast = useToast();
  const [status, setStatus] = useState<ShopifyStatus | null>(null);
  const [loadError, setLoadError] = useState('');
  const [connectInfo, setConnectInfo] = useState<ShopifyConnectResult | null>(null);
  const [job, setJob] = useState<ShopifyImportJob | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [reload, setReload] = useState(0);

  const refresh = useCallback(() => setReload(r => r + 1), []);

  useEffect(() => {
    let alive = true;
    apiShopifyStatus(storeId)
      .then(res => {
        if (!alive) return;
        setStatus(res.data);
        setLoadError('');
        // Show the running import (or the last one) without waiting for a click.
        const latest = res.data.jobs[0];
        if (latest) setJob(j => (j && j._id === latest._id && j.issues ? j : latest));
      })
      .catch(err => { if (alive) setLoadError(errorMessage(err) || 'Could not load the Shopify connection.'); });
    return () => { alive = false; };
  }, [storeId, reload]);

  // Poll the shown job every 2 s while it runs; once it ends, load its full report and refresh the panel.
  const jobId = job?._id;
  const needsFetch = !!job && (isJobActive(job) || !job.issues);
  useEffect(() => {
    if (!jobId || !needsFetch) return;
    let alive = true;
    const tick = () => apiShopifyJob(storeId, jobId)
      .then(res => {
        if (!alive) return;
        setJob(res.data);
        if (!isJobActive(res.data)) refresh();
      })
      .catch(() => undefined);
    void tick();
    const t = setInterval(() => { void tick(); }, 2000);
    return () => { alive = false; clearInterval(t); };
  }, [storeId, jobId, needsFetch, refresh]);

  // The choices card has done its job once an import starts (it comes back only while no products are imported).
  const started = (j: ShopifyImportJob) => { setJob(j); setConnectInfo(null); toast.success('Import started.'); };
  async function cancel() {
    if (!job) return;
    setCancelling(true);
    try { await apiShopifyCancelJob(storeId, job._id); toast.info('Stopping after the current batch…'); }
    catch (err) { toast.error(errorMessage(err) || 'Could not stop the import.'); }
    finally { setCancelling(false); }
  }

  const connected = !!status?.connection && status.connection.status !== 'disconnected';
  const running = isJobActive(job);
  const pastJobs = (status?.jobs ?? []).filter(j => j._id !== job?._id).slice(0, 6);

  return (
    <>
      <StorePageHeader title="Move from Shopify" subtitle="Bring your products, customers and past orders from Shopify to Edudeen." />
      <div className="px-4 md:px-7 pt-5 pb-10 flex flex-col gap-5 max-w-[980px]">
        {loadError && (
          <div role="alert" className="flex flex-wrap items-center gap-3 rounded-lg bg-error-bg border border-error-border px-3 py-2 text-[13px] text-error">
            <span className="flex-1">{loadError}</span>
            <Button variant="outline" size="sm" onClick={refresh}>Try again</Button>
          </div>
        )}
        {!status && !loadError && <div className="flex items-center gap-2 text-[13px] text-slate"><Loader2 size={15} className="animate-spin" /> Loading…</div>}

        {job && <JobCard storeId={storeId} job={job} onCancel={cancel} cancelling={cancelling} />}

        {status && connected && (
          <>
            <ConnectionPanel storeId={storeId} status={status} onChanged={() => { setConnectInfo(null); refresh(); }} onStarted={started} jobRunning={running} />
            {!running && (connectInfo || !status.imported.products) && (
              <ImportOptions
                storeId={storeId} counts={connectInfo?.counts ?? null}
                missingScopes={connectInfo?.missingScopes ?? []} warnings={connectInfo?.warnings ?? []}
                onStarted={started} disabled={running}
              />
            )}
          </>
        )}

        {status && !connected && !running && (
          <>
            <ConnectCard storeId={storeId} onConnected={r => { setConnectInfo(r); toast.success(`Connected to ${r.shop.name || r.shop.domain}`); refresh(); }} />
            <CsvCard storeId={storeId} defaultCurrency={store?.baseCurrency ?? 'PKR'} onStarted={started} />
          </>
        )}

        {pastJobs.length > 0 && (
          <section className={card} aria-label="Earlier imports">
            <h2 className="text-[14px] font-bold text-carbon m-0">Earlier imports</h2>
            <ul className="m-0 p-0 list-none divide-y divide-[#f0eee6]">
              {pastJobs.map(j => {
                const s = JOB_STATUS[j.status];
                const added = SHOPIFY_ENTITIES.reduce((n, e) => n + (j.counts[e]?.created ?? 0), 0);
                const updated = SHOPIFY_ENTITIES.reduce((n, e) => n + (j.counts[e]?.updated ?? 0), 0);
                return (
                  <li key={j._id} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2.5 text-[13px]">
                    <span className="text-slate w-[150px] shrink-0">{localeDateTime(new Date(j.createdAt))}</span>
                    <span className="text-carbon flex-1 min-w-[160px]">{j.kind === 'sync' ? 'Sync' : 'Import'} · {j.source === 'csv' ? 'files' : 'Shopify'} · {added} added, {updated} updated</span>
                    <Badge color={s.color} size="sm">{s.label}</Badge>
                    <Button variant="link" size="sm" onClick={() => setJob(j)}>View report</Button>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </div>
    </>
  );
}

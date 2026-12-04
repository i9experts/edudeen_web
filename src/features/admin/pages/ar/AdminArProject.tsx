import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, ExternalLink, Minus, Plus, RefreshCw, Send, Trash2, X } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { AdminStudioHeader, ADMIN_GUTTER } from '@/features/admin/components/studio';
import { Button, Input, Select, TabBar, Textarea } from '@/components/comman/ui';
import { Modal } from '@/components/comman/ui/Modal';
import { useToast } from '@/contexts/ToastContext';
import { useAdminAccess } from '@/hooks/admin/useAdminAccess';
import { localeDate, localeDateTime } from '@/utils/localeTime';
import {
  AR_STATUS_LABEL, INSTALMENT_LABEL, apiAdminArApprovePayment, apiAdminArGet, apiAdminArMessage, apiAdminArNewPreviewToken,
  apiAdminArProof, apiAdminArQuote, apiAdminArRateCard, apiAdminArRejectPayment, apiAdminArSendReview, apiAdminArStats, apiAdminArUpdate, money, rateItemLine,
  type AdminArProject as Project, type ArCurrency, type ArPayment, type ArQuoteLine, type ArStatus, type RateCard,
} from '@/api/services/ar';
import { ArQrPack, ArStatsPanel, ArStatusBadge, ArThread, ArTimeline, PreviewQr, QuoteTable, Section } from '@/features/ar/ArShared';

const ArBuilder = lazy(() => import('./ArBuilder'));
const msg = (e: unknown, d: string) => (e instanceof Error ? e.message : d);

export function AdminArProject() {
  const { id = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') || 'overview';
  const toast = useToast();
  const { can } = useAdminAccess();
  const canManage = can('ar.manage');
  const [p, setP] = useState<Project | null>(null);
  const [error, setError] = useState('');
  usePageTitle(p ? `AR: ${p.title}` : 'AR project');

  const load = useCallback(() => {
    apiAdminArGet(id).then(r => { setP(r.data); setError(''); }).catch(e => setError(msg(e, 'Could not load the project')));
  }, [id]);
  useEffect(() => { load(); }, [load]);

  const act = async (fn: () => Promise<{ data: Project }>, ok?: string) => {
    try { const r = await fn(); setP(r.data); if (ok) toast.success(ok); return true; } catch (e) { toast.error(msg(e, 'Something went wrong')); return false; }
  };
  const loadStats = useCallback((days: number) => apiAdminArStats(id, days).then(r => r.data), [id]);

  if (error) return <div className={`${ADMIN_GUTTER} py-8 text-[13px] text-error`}>{error} <Link to="/admin/ar">Back to AR Studio</Link></div>;
  if (!p) return <div className={`${ADMIN_GUTTER} py-8`}><div className="h-48 rounded-xl bg-cream animate-pulse" /></div>;

  const tabs = [
    { id: 'overview', label: 'Overview' },
    { id: 'messages', label: 'Messages', count: p.messages.length || undefined },
    { id: 'builder', label: 'AR builder', count: p.pages.length || undefined },
    { id: 'live', label: 'QR & scans' },
  ];

  return (
    <div>
      <AdminStudioHeader
        eyebrow={`AR Studio · ${p.store?.name ?? 'Store'}`}
        title={p.title}
        subtitle={`Code ${p.code} · ${p.source === 'admin' ? 'opened by Edudeen' : 'requested by the seller'} · ${localeDate(new Date(p.createdAt), { dateStyle: 'medium' })}`}
        actions={<ArStatusBadge status={p.status} />}
      />
      <div className={`${ADMIN_GUTTER} pt-4 pb-10 flex flex-col gap-4`}>
        <Link to="/admin/ar" className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand-royal no-underline"><ArrowLeft size={14} />All AR projects</Link>
        <TabBar tabs={tabs} active={tab} onChange={t => setParams(t === 'overview' ? {} : { tab: t })} />

        {tab === 'overview' && <Overview key={p.updatedAt} p={p} canManage={canManage} act={act} />}
        {tab === 'messages' && (
          <Section title={`Messages with ${p.store?.name ?? 'the seller'}`}>
            <ArThread messages={p.messages} me="admin" placeholder="Write to the seller (they get a notification and an email)…"
              onSend={async body => { await act(() => apiAdminArMessage(id, body)); }} />
          </Section>
        )}
        {tab === 'builder' && (
          <Suspense fallback={<div className="h-64 rounded-xl bg-cream animate-pulse" />}>
            <ArBuilder project={p} canManage={canManage} onSaved={setP} />
          </Suspense>
        )}
        {tab === 'live' && (
          <div className="flex flex-col gap-4">
            <Section title="Preview link (works before going live)" actions={canManage ? (
              <Button size="xs" variant="ghost" icon={<RefreshCw size={12} />} onClick={() => { if (window.confirm('Make a new preview link? The old one stops working.')) void act(() => apiAdminArNewPreviewToken(id), 'New preview link made'); }}>New link</Button>
            ) : null}>
              <PreviewQr url={p.previewUrl} note="For Edudeen and the publisher only. Scans from this link are not counted." />
            </Section>
            <Section title="QR code for the book">
              {p.status === 'live' ? <ArQrPack url={p.viewerUrl} title={p.title} code={p.code} storeName={p.store?.name} />
                : <p className="m-0 text-[13px] text-slate">The public QR code works once the project is live. You can already download it to show the publisher where it goes: <a href={p.viewerUrl} target="_blank" rel="noreferrer" className="text-brand-royal break-all">{p.viewerUrl}</a></p>}
            </Section>
            <Section title="Scans"><ArStatsPanel load={loadStats} /></Section>
          </div>
        )}
      </div>
    </div>
  );
}

function Overview({ p, canManage, act }: { p: Project; canManage: boolean; act: (fn: () => Promise<{ data: Project }>, ok?: string) => Promise<boolean> }) {
  const [quoting, setQuoting] = useState(false);
  const [note, setNote] = useState(p.internalNote);
  const [status, setStatus] = useState<ArStatus>(p.status);
  const canQuote = canManage && ['new', 'quoted', 'declined'].includes(p.status);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="flex flex-col gap-4 min-w-0">
        <Section title="Brief">
          <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px]">
            <dt className="text-slate">AR pages</dt><dd className="m-0">{p.brief.pageCount}</dd>
            <dt className="text-slate">Language</dt><dd className="m-0">{{ en: 'English', ur: 'Urdu', both: 'English and Urdu' }[p.brief.language] ?? p.brief.language}</dd>
            {p.brief.subjects && <><dt className="text-slate">Subjects</dt><dd className="m-0">{p.brief.subjects}</dd></>}
            {p.brief.classLevel && <><dt className="text-slate">Class</dt><dd className="m-0">{p.brief.classLevel}</dd></>}
            {p.brief.deadline && <><dt className="text-slate">Needed by</dt><dd className="m-0">{localeDate(new Date(p.brief.deadline), { dateStyle: 'medium' })}</dd></>}
            {p.brief.contactPhone && <><dt className="text-slate">Phone</dt><dd className="m-0">{p.brief.contactPhone}</dd></>}
          </dl>
          <p className="m-0 mt-3 text-[13px] text-charcoal whitespace-pre-wrap">{p.brief.description}</p>
          {p.brief.attachments.length > 0 && (
            <ul className="m-0 mt-3 p-0 list-none flex flex-wrap gap-2">
              {p.brief.attachments.map(a => (
                <li key={a.url}>
                  <a href={a.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-full bg-cream px-3 py-1 text-[12px] text-brand-royal no-underline"><ExternalLink size={11} />{a.name}</a>
                </li>
              ))}
            </ul>
          )}
        </Section>

        <Section title="Quote" actions={canQuote ? <Button size="sm" onClick={() => setQuoting(true)}>{p.quote ? 'New quote' : 'Write quote'}</Button> : null}>
          {p.quote ? (
            <>
              <QuoteTable quote={p.quote} />
              <p className="m-0 mt-2 text-[12px] text-slate">
                Version {p.quote.version}, sent {localeDateTime(new Date(p.quote.sentAt))}
                {p.quote.acceptedAt && ` · accepted ${localeDateTime(new Date(p.quote.acceptedAt))}`}
                {p.quote.declinedAt && ` · declined${p.quote.declineReason ? `: "${p.quote.declineReason}"` : ''}`}
              </p>
            </>
          ) : <p className="m-0 text-[13px] text-slate">No quote yet.</p>}
        </Section>

        {p.payments.length > 0 && (
          <Section title="Payments">
            <ul className="m-0 p-0 list-none flex flex-col gap-2">
              {p.payments.map(x => <PaymentRow key={x.key} p={p} x={x} canManage={canManage} act={act} />)}
            </ul>
          </Section>
        )}

        {canManage && p.status === 'in_production' && (
          <Section title="Send for the publisher's review">
            <p className="m-0 text-[13px] text-charcoal">When the AR is built and you checked it on a phone, send it to the publisher. They get the preview QR code and approve it or ask for changes.</p>
            {(p.targetsStale || !p.targets) && <p className="m-0 mt-2 text-[12.5px] text-warning-text font-semibold">Compile the targets in the AR builder first.</p>}
            <div className="mt-3 flex justify-end">
              <Button icon={<Send size={14} />} disabled={!p.targets || p.targetsStale} onClick={() => { void act(() => apiAdminArSendReview(p._id), 'Sent for review'); }}>Send for review</Button>
            </div>
          </Section>
        )}
      </div>

      <aside className="flex flex-col gap-4">
        <Section title="Store">
          <div className="text-[13px] flex flex-col gap-1">
            <span className="font-semibold text-carbon">{p.store?.name}</span>
            {p.seller && <span className="text-slate">{p.seller.name} · {p.seller.email}{p.seller.phone ? ` · ${p.seller.phone}` : ''}</span>}
            <span className="text-slate">Plan: {p.plan.planName}{!p.plan.eligible && ' (not a paid plan)'}</span>
          </div>
        </Section>
        {canManage && (
          <Section title="Status and notes">
            <div className="flex flex-col gap-3">
              <Select label="Status (override)" value={status} onChange={e => setStatus(e.target.value as ArStatus)}>
                {(Object.keys(AR_STATUS_LABEL) as ArStatus[]).map(s => <option key={s} value={s}>{AR_STATUS_LABEL[s]}</option>)}
              </Select>
              {status !== p.status && (
                <Button size="sm" onClick={() => { void act(() => apiAdminArUpdate(p._id, { status }), 'Status changed'); }}>Set to "{AR_STATUS_LABEL[status]}"</Button>
              )}
              <Textarea label="Internal note (Edudeen only)" rows={4} value={note} onChange={e => setNote(e.target.value)} maxLength={4000} />
              {note !== p.internalNote && <Button size="sm" variant="outline" onClick={() => { void act(() => apiAdminArUpdate(p._id, { internalNote: note }), 'Note saved'); }}>Save note</Button>}
            </div>
          </Section>
        )}
        <Section title="Timeline"><ArTimeline history={p.history} /></Section>
      </aside>
      {quoting && <QuoteModal p={p} onClose={() => setQuoting(false)} onSent={async body => { if (await act(() => apiAdminArQuote(p._id, body), 'Quote sent to the seller')) setQuoting(false); }} />}
    </div>
  );
}

function PaymentRow({ p, x, canManage, act }: { p: Project; x: ArPayment; canManage: boolean; act: (fn: () => Promise<{ data: Project }>, ok?: string) => Promise<boolean> }) {
  const toast = useToast();
  const [rejecting, setRejecting] = useState(false);
  const [reason, setReason] = useState('');
  const openProof = async () => {
    try { const r = await apiAdminArProof(p._id, x.key); window.open(r.data.url, '_blank', 'noopener'); } catch (e) { toast.error(msg(e, 'Could not open the receipt')); }
  };
  return (
    <li className="rounded-lg border border-bone px-3 py-2.5 flex flex-wrap items-center gap-3">
      <div className="flex-1 min-w-[180px]">
        <div className="font-semibold text-carbon text-[13.5px]">{INSTALMENT_LABEL[x.key]} · {money(x.amount, x.currency)}</div>
        <div className="text-[12px] text-slate">
          {x.status === 'paid' && `Paid ${x.method ? `(${x.method})` : ''}${x.paidAt ? ` on ${localeDate(new Date(x.paidAt), { dateStyle: 'medium' })}` : ''}`}
          {x.status === 'submitted' && `Bank transfer to check${x.reference ? ` · ref ${x.reference}` : ''}`}
          {x.status === 'rejected' && `Receipt rejected: ${x.rejectReason}`}
          {x.status === 'due' && 'Not paid yet'}
        </div>
      </div>
      {x.hasProof && <Button size="xs" variant="outline" icon={<ExternalLink size={12} />} onClick={() => { void openProof(); }}>Receipt</Button>}
      {canManage && x.status === 'submitted' && (
        <>
          <Button size="xs" variant="outline" icon={<X size={12} />} onClick={() => setRejecting(true)}>Reject</Button>
          <Button size="xs" icon={<Check size={12} />} onClick={() => { void act(() => apiAdminArApprovePayment(p._id, x.key), 'Payment confirmed'); }}>Confirm received</Button>
        </>
      )}
      {canManage && (x.status === 'due' || x.status === 'rejected') && (
        <Button size="xs" variant="ghost" onClick={() => {
          const how = window.prompt('Money received another way? Write how (e.g. cheque 1234, cash). It is recorded on the project.');
          if (how && how.trim()) void act(() => apiAdminArApprovePayment(p._id, x.key, { method: 'other', note: how.trim() }), 'Payment recorded');
        }}>Record payment</Button>
      )}
      {rejecting && (
        <Modal title="Reject the receipt" onClose={() => setRejecting(false)} width={440} footer={<>
          <Button variant="ghost" onClick={() => setRejecting(false)}>Cancel</Button>
          <Button variant="danger" disabled={reason.trim().length < 3} onClick={async () => { if (await act(() => apiAdminArRejectPayment(p._id, x.key, reason.trim()), 'The seller was told')) setRejecting(false); }}>Reject</Button>
        </>}>
          <Textarea label="Reason (the seller sees it)" rows={3} value={reason} onChange={e => setReason(e.target.value)} maxLength={300} placeholder="e.g. The amount on the receipt is lower than the advance" />
        </Modal>
      )}
    </li>
  );
}

interface QLine { label: string; qty: string; unitPrice: string; itemId?: string; discount: boolean }

function QuoteModal({ p, onClose, onSent }: { p: Project; onClose: () => void; onSent: (body: { currency: ArCurrency; lines: ArQuoteLine[]; advancePercent: number; note: string; validDays: number }) => Promise<void> }) {
  const pages = p.brief.pageCount || 1;
  const [currency, setCurrency] = useState<ArCurrency>(p.quote?.currency ?? (p.store?.baseCurrency === 'USD' ? 'USD' : 'PKR'));
  const [lines, setLines] = useState<QLine[]>(
    p.quote?.lines.map(l => ({ label: l.label, qty: String(l.qty), unitPrice: String(Math.abs(l.unitPrice)), discount: l.unitPrice < 0 }))
      ?? [{ label: 'Setup and design', qty: '1', unitPrice: '', discount: false }, { label: 'AR page', qty: String(pages), unitPrice: '', discount: false }],
  );
  const [advance, setAdvance] = useState(String(p.quote?.advancePercent ?? 50));
  const [validDays, setValidDays] = useState('14');
  const [note, setNote] = useState(p.quote?.note ?? '');
  const [busy, setBusy] = useState(false);
  const [card, setCard] = useState<RateCard | null>(null);
  // Set once the admin edits a line, so a late-arriving rate card never overwrites their work.
  const touched = useRef(false);

  // A first quote starts from the rate card (its "every quote" items, defaults and note); a revised quote starts from the last one.
  useEffect(() => {
    let live = true;
    apiAdminArRateCard().then(r => {
      if (!live) return;
      setCard(r.data);
      if (p.quote || !r.data.saved) return;
      if (touched.current) return;
      const auto = r.data.items.filter(i => i.auto).map(i => rateItemLine(i, currency, pages));
      if (auto.length) setLines(auto);
      setAdvance(String(r.data.advancePercent)); setValidDays(String(r.data.validDays)); setNote(n => n || r.data.note);
    }).catch(() => undefined);
    return () => { live = false; };
    // Runs once when the form opens; later edits are the admin's.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signed = (l: QLine) => (Number(l.qty) || 0) * (Number(l.unitPrice) || 0) * (l.discount ? -1 : 1);
  const total = lines.reduce((s, l) => s + signed(l), 0);
  const adv = Number(advance) || 0;
  const edit = (fn: (ls: QLine[]) => QLine[]) => { touched.current = true; setLines(fn); };
  const setLine = (i: number, k: 'label' | 'qty' | 'unitPrice', v: string) => edit(ls => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  const changeCurrency = (c: ArCurrency) => {
    setCurrency(c);
    // Lines that came from the rate card take that item's price in the new currency.
    if (card) setLines(ls => ls.map(l => {
      const item = l.itemId ? card.items.find(i => i.id === l.itemId) : undefined;
      if (!item) return l;
      const price = c === 'PKR' ? item.pricePKR : item.priceUSD;
      return { ...l, unitPrice: price === null ? '' : String(price) };
    }));
  };
  const missing = lines.filter(l => l.itemId && l.unitPrice === '').map(l => l.label);
  const others = card?.items.filter(i => !lines.some(l => l.itemId === i.id)) ?? [];

  return (
    <Modal title="Quote for the seller" onClose={onClose} width={680} mobileSheet fullHeightMobile footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={busy} disabled={total < 0} icon={<Send size={14} />} onClick={async () => {
        setBusy(true);
        try {
          await onSent({
            currency, advancePercent: adv, note, validDays: Number(validDays),
            lines: lines.map(l => ({ label: l.label, qty: Number(l.qty), unitPrice: (Number(l.unitPrice) || 0) * (l.discount ? -1 : 1) })),
          });
        } finally { setBusy(false); }
      }}>Send quote</Button>
    </>}>
      <div className="flex flex-col gap-3">
        {card && !card.saved && !p.quote && <p className="m-0 rounded-lg bg-cream px-3 py-2 text-[12.5px] text-charcoal">Tip: save your standard prices in AR Studio → Rate card and new quotes will fill themselves in.</p>}
        <div className="grid gap-3 sm:grid-cols-3">
          <Select label="Currency" value={currency} onChange={e => changeCurrency(e.target.value as ArCurrency)}>
            <option value="PKR">PKR (Pakistani rupee)</option><option value="USD">USD (US dollar)</option>
          </Select>
          <Input label="Advance %" type="number" min={0} max={99} value={advance} onChange={e => setAdvance(e.target.value)} />
          <Input label="Valid for (days)" type="number" min={1} max={180} value={validDays} onChange={e => setValidDays(e.target.value)} />
        </div>
        <div className="flex flex-col gap-2">
          {lines.map((l, i) => (
            <div key={i} className="grid grid-cols-[minmax(0,1fr)_70px_120px_32px] gap-2 items-end">
              <Input label={i === 0 ? 'Item' : undefined} aria-label="Item" value={l.label} onChange={e => setLine(i, 'label', e.target.value)} maxLength={120} />
              <Input label={i === 0 ? 'Qty' : undefined} aria-label="Quantity" type="number" min={1} value={l.qty} onChange={e => setLine(i, 'qty', e.target.value)} />
              <Input label={i === 0 ? 'Price' : undefined} aria-label={l.discount ? 'Discount amount' : 'Price'} type="number" min={0} value={l.unitPrice}
                leftAddon={l.discount ? '−' : undefined} onChange={e => setLine(i, 'unitPrice', e.target.value)} />
              <button type="button" aria-label="Remove line" disabled={lines.length === 1} onClick={() => edit(ls => ls.filter((_, j) => j !== i))}
                className="h-10 rounded-md flex items-center justify-center bg-transparent border-0 text-slate hover:bg-cream cursor-pointer disabled:opacity-40"><Trash2 size={14} /></button>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <button type="button" onClick={() => edit(ls => [...ls, { label: '', qty: '1', unitPrice: '', discount: false }])}
              className="inline-flex items-center gap-1 bg-transparent border-0 p-0 text-[13px] font-semibold text-brand-royal cursor-pointer"><Plus size={13} />Add line</button>
            <button type="button" onClick={() => edit(ls => [...ls, { label: 'Discount', qty: '1', unitPrice: '', discount: true }])}
              className="inline-flex items-center gap-1 bg-transparent border-0 p-0 text-[13px] font-semibold text-brand-royal cursor-pointer"><Minus size={13} />Add discount</button>
            {others.length > 0 && (
              <div className="w-[220px]">
                <Select aria-label="Add from rate card" value="" onChange={e => {
                  const item = card?.items.find(i => i.id === e.target.value);
                  if (item) edit(ls => [...ls, rateItemLine(item, currency, pages)]);
                }}>
                  <option value="">+ Add from rate card…</option>
                  {others.map(i => <option key={i.id} value={i.id}>{i.label}</option>)}
                </Select>
              </div>
            )}
          </div>
          {missing.length > 0 && <p className="m-0 text-[12px] text-warning-text">No {currency} price on the rate card for: {missing.join(', ')}. Enter one here.</p>}
        </div>
        <div className="rounded-lg bg-cream px-3 py-2 text-[13px] flex flex-wrap gap-x-4 gap-y-1">
          <span>Total <strong>{money(total, currency)}</strong></span>
          {total < 0 && <span className="text-error">Discounts are more than the rest of the quote.</span>}
          {adv > 0 && total > 0 && <span>Advance {money(currency === 'PKR' ? Math.round(total * adv / 100) : Math.round(total * adv) / 100, currency)}, balance after approval</span>}
          {total === 0 && <span className="text-slate">A free quote: production starts when the seller accepts.</span>}
        </div>
        <Textarea label="Note for the seller (optional)" rows={3} value={note} onChange={e => setNote(e.target.value)} maxLength={2000} placeholder="What is included, delivery time, revisions…" />
      </div>
    </Modal>
  );
}

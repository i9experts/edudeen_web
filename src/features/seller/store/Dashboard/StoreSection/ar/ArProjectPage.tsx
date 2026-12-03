import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, CreditCard, Landmark, Upload } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { StorePageHeader, useStoreWorkspace } from '@/components/layouts/StoreLayout';
import { Button, Input, Textarea } from '@/components/comman/ui';
import { Modal } from '@/components/comman/ui/Modal';
import { useToast } from '@/contexts/ToastContext';
import { localeDate } from '@/utils/localeTime';
import {
  INSTALMENT_LABEL, apiArAccept, apiArApprove, apiArBankDetails, apiArCancel, apiArConfirmCard, apiArDecline, apiArGet, apiArMessage, apiArPayBank,
  apiArPayCard, apiArRequestChanges, apiArStats, money, type ArPayment, type SellerArProject,
} from '@/api/services/ar';
import { BankDetailsCard, type BankDetailsLike } from '@/features/buyer/components/BankDetailsCard';
import { ArQrPack, ArStatsPanel, ArStatusBadge, ArThread, ArTimeline, PreviewQr, QuoteTable, Section } from '@/features/ar/ArShared';

const msg = (e: unknown, d: string) => (e instanceof Error ? e.message : d);

export default function ArProjectPage() {
  const { storeId, store } = useStoreWorkspace();
  const { projectId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const toast = useToast();
  const [p, setP] = useState<SellerArProject | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [decline, setDecline] = useState(false);
  const [changes, setChanges] = useState(false);
  const [bankFor, setBankFor] = useState<ArPayment | null>(null);
  usePageTitle(p ? `AR: ${p.title}` : 'AR project');

  const load = useCallback(() => {
    apiArGet(storeId, projectId).then(r => { setP(r.data); setError(''); }).catch(e => setError(msg(e, 'Could not load this project')));
  }, [storeId, projectId]);
  useEffect(() => { load(); }, [load]);

  // Back from Stripe: confirm the payment with the server (it checks with Stripe itself).
  const confirmedRef = useRef('');
  const paid = params.get('paid');
  useEffect(() => {
    if (!paid || confirmedRef.current === paid) return;
    confirmedRef.current = paid;
    apiArConfirmCard(storeId, projectId, paid)
      .then(r => { setP(r.data); toast.success('Payment received. Thank you!'); })
      .catch(e => toast.error(msg(e, 'Could not confirm the payment yet. It will update shortly.')))
      .finally(() => { params.delete('paid'); setParams(params, { replace: true }); });
  }, [paid, storeId, projectId, params, setParams, toast]);

  const run = async (key: string, fn: () => Promise<{ data: SellerArProject }>, ok?: string) => {
    setBusy(key);
    try { const r = await fn(); setP(r.data); if (ok) toast.success(ok); } catch (e) { toast.error(msg(e, 'Something went wrong')); } finally { setBusy(''); }
  };
  const payCard = async (key: string) => {
    setBusy(`card-${key}`);
    try { const r = await apiArPayCard(storeId, projectId, key); window.location.assign(r.data.url); } catch (e) { toast.error(msg(e, 'Could not start the card payment')); setBusy(''); }
  };
  const loadStats = useCallback((days: number) => apiArStats(storeId, projectId, days).then(r => r.data), [storeId, projectId]);

  if (error) return <div className="p-6 text-[13px] text-error">{error} <Link to={`/store/${storeId}/ar`}>Back to AR Studio</Link></div>;
  if (!p) return <div className="p-6"><div className="h-48 rounded-xl bg-cream animate-pulse" /></div>;

  const nextDue = p.payments.find((x, i) => x.status !== 'paid' && (i === 0 || p.payments[i - 1].status === 'paid'));
  const paymentsOpen = ['accepted', 'in_production', 'in_review', 'approved', 'live'].includes(p.status);

  return (
    <>
      <StorePageHeader title={p.title} subtitle={`AR project · code ${p.code}`} actions={<ArStatusBadge status={p.status} />} />
      <div className="px-4 md:px-8 py-6 grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px] max-w-[1200px]">
        <div className="flex flex-col gap-5 min-w-0">
          <Link to={`/store/${storeId}/ar`} className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-brand-royal no-underline"><ArrowLeft size={14} />All AR projects</Link>

          {p.status === 'new' && (
            <Section title="Waiting for Edudeen's quote">
              <p className="m-0 text-[13.5px] text-charcoal">We received your request for {p.brief.pageCount} page(s). Edudeen will reply with a quote, usually within 2 working days. You can add details in the messages.</p>
            </Section>
          )}

          {p.quote && ['quoted', 'declined'].includes(p.status) && (
            <Section title={p.status === 'declined' ? 'Quote (declined)' : 'Your quote'}>
              <QuoteTable quote={p.quote} />
              {p.status === 'quoted' && (
                <div className="mt-4 flex flex-wrap gap-2 justify-end">
                  <Button variant="ghost" onClick={() => setDecline(true)}>Decline</Button>
                  <Button loading={busy === 'accept'} icon={<CheckCircle2 size={14} />} onClick={() => { void run('accept', () => apiArAccept(storeId, projectId), 'Quote accepted'); }}>Accept quote</Button>
                </div>
              )}
            </Section>
          )}

          {p.payments.length > 0 && (
            <Section title="Payments">
              <ul className="m-0 p-0 list-none flex flex-col gap-2">
                {p.payments.map(x => (
                  <li key={x.key} className="flex flex-wrap items-center gap-3 rounded-lg border border-bone px-3 py-2.5">
                    <div className="flex-1 min-w-[160px]">
                      <div className="font-semibold text-carbon text-[13.5px]">{INSTALMENT_LABEL[x.key]} · {money(x.amount, x.currency)}</div>
                      <div className="text-[12px] text-slate">
                        {x.status === 'paid' && `Paid${x.paidAt ? ` on ${localeDate(new Date(x.paidAt), { dateStyle: 'medium' })}` : ''}`}
                        {x.status === 'submitted' && 'Bank transfer received: Edudeen is checking it'}
                        {x.status === 'rejected' && `Receipt not accepted: ${x.rejectReason}`}
                        {x.status === 'due' && (x.key === 'balance' ? 'Due after you approve the finished AR' : 'Due now: production starts once it is paid')}
                      </div>
                    </div>
                    {paymentsOpen && nextDue?.key === x.key && x.status !== 'submitted' && (x.key !== 'balance' || ['approved', 'live'].includes(p.status)) && (
                      <div className="flex flex-wrap gap-2">
                        <Button size="sm" icon={<CreditCard size={13} />} loading={busy === `card-${x.key}`} onClick={() => { void payCard(x.key); }}>Pay by card</Button>
                        <Button size="sm" variant="outline" icon={<Landmark size={13} />} onClick={() => setBankFor(x)}>Bank transfer</Button>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </Section>
          )}

          {p.status === 'in_production' && (
            <Section title="In production">
              <p className="m-0 text-[13.5px] text-charcoal">Edudeen is building your AR. You will get a notification when it is ready to check on your phone.</p>
            </Section>
          )}

          {p.previewUrl && p.status === 'in_review' && (
            <Section title="Check your AR">
              <PreviewQr url={p.previewUrl} note="Scan with your phone, then point the camera at the printed pages (or at the pages on a computer screen)." />
              <div className="mt-4 flex flex-wrap gap-2 justify-end">
                <Button variant="outline" onClick={() => setChanges(true)}>Ask for changes</Button>
                <Button loading={busy === 'approve'} icon={<CheckCircle2 size={14} />} onClick={() => { void run('approve', () => apiArApprove(storeId, projectId), 'Approved. Thank you!'); }}>Approve</Button>
              </div>
            </Section>
          )}

          {p.status === 'approved' && (
            <Section title="Approved: pay the balance to go live">
              <p className="m-0 text-[13.5px] text-charcoal">Your AR goes live as soon as the balance is paid.</p>
            </Section>
          )}

          {p.viewerUrl && (
            <Section title="QR code for your book">
              <ArQrPack url={p.viewerUrl} title={p.title} code={p.code} storeName={store?.name} />
            </Section>
          )}

          {(p.status === 'live' || p.status === 'paused') && (
            <Section title="Scans"><ArStatsPanel load={loadStats} /></Section>
          )}

          <Section title="Messages with Edudeen">
            <ArThread messages={p.messages} me="seller" placeholder="Ask a question or add details…" onSend={async body => { const r = await apiArMessage(storeId, projectId, body); setP(r.data); }} />
          </Section>
        </div>

        <aside className="flex flex-col gap-5">
          <Section title="Brief">
            <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[13px]">
              <dt className="text-slate">Pages</dt><dd className="m-0 text-charcoal">{p.brief.pageCount}</dd>
              <dt className="text-slate">Language</dt><dd className="m-0 text-charcoal">{{ en: 'English', ur: 'Urdu', both: 'English and Urdu' }[p.brief.language] ?? p.brief.language}</dd>
              {p.brief.subjects && <><dt className="text-slate">Subjects</dt><dd className="m-0 text-charcoal">{p.brief.subjects}</dd></>}
              {p.brief.classLevel && <><dt className="text-slate">Class</dt><dd className="m-0 text-charcoal">{p.brief.classLevel}</dd></>}
              {p.brief.deadline && <><dt className="text-slate">Needed by</dt><dd className="m-0 text-charcoal">{localeDate(new Date(p.brief.deadline), { dateStyle: 'medium' })}</dd></>}
            </dl>
            <p className="m-0 mt-3 text-[13px] text-charcoal whitespace-pre-wrap">{p.brief.description}</p>
            {p.brief.attachments.length > 0 && (
              <ul className="m-0 mt-3 p-0 list-none flex flex-col gap-1">
                {p.brief.attachments.map(a => <li key={a.url}><a href={a.url} target="_blank" rel="noreferrer" className="text-[12.5px] text-brand-royal break-all">{a.name}</a></li>)}
              </ul>
            )}
            {['new', 'quoted', 'accepted', 'declined'].includes(p.status) && !p.payments.some(x => x.status === 'paid' || x.status === 'submitted') && (
              <Button className="mt-4" size="sm" variant="ghost" loading={busy === 'cancel'} onClick={() => { if (window.confirm('Cancel this AR request?')) void run('cancel', () => apiArCancel(storeId, projectId), 'Request cancelled'); }}>Cancel request</Button>
            )}
          </Section>
          <Section title="Progress"><ArTimeline history={p.history} /></Section>
        </aside>
      </div>

      {decline && <ReasonModal title="Decline the quote" label="Why? (optional, helps Edudeen send a better quote)" optional busy={busy === 'decline'} confirm="Decline quote"
        onClose={() => setDecline(false)} onConfirm={async reason => { await run('decline', () => apiArDecline(storeId, projectId, reason), 'Quote declined'); setDecline(false); }} />}
      {changes && <ReasonModal title="Ask for changes" label="What should Edudeen change? Mention the page." busy={busy === 'changes'} confirm="Send"
        onClose={() => setChanges(false)} onConfirm={async body => { await run('changes', () => apiArRequestChanges(storeId, projectId, body), 'Sent to Edudeen'); setChanges(false); }} />}
      {bankFor && <BankModal storeId={storeId} payment={bankFor} onClose={() => setBankFor(null)} onSend={async (file, ref) => {
        await run('bank', () => apiArPayBank(storeId, projectId, bankFor.key, file, ref), 'Receipt sent. Edudeen will confirm it shortly.');
        setBankFor(null);
      }} />}
    </>
  );
}

function ReasonModal({ title, label, confirm, optional, busy, onClose, onConfirm }: {
  title: string; label: string; confirm: string; optional?: boolean; busy: boolean; onClose: () => void; onConfirm: (text: string) => Promise<void>;
}) {
  const [text, setText] = useState('');
  return (
    <Modal title={title} onClose={onClose} width={480} mobileSheet footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={busy} disabled={!optional && text.trim().length < 5} onClick={() => { void onConfirm(text.trim()); }}>{confirm}</Button>
    </>}>
      <Textarea label={label} rows={4} value={text} onChange={e => setText(e.target.value)} maxLength={2000} />
    </Modal>
  );
}

function BankModal({ storeId, payment, onClose, onSend }: { storeId: string; payment: ArPayment; onClose: () => void; onSend: (file: File, reference: string) => Promise<void> }) {
  const [details, setDetails] = useState<BankDetailsLike | null>(null);
  const [detailsError, setDetailsError] = useState('');
  useEffect(() => {
    apiArBankDetails(storeId).then(r => setDetails(r.data)).catch(e => setDetailsError(msg(e, 'Could not load the bank details')));
  }, [storeId]);
  const [file, setFile] = useState<File | null>(null);
  const [ref, setRef] = useState('');
  const [busy, setBusy] = useState(false);
  return (
    <Modal title={`Bank transfer · ${money(payment.amount, payment.currency)}`} onClose={onClose} width={480} mobileSheet footer={<>
      <Button variant="ghost" onClick={onClose}>Cancel</Button>
      <Button loading={busy} disabled={!file} icon={<Upload size={14} />} onClick={async () => { if (!file) return; setBusy(true); try { await onSend(file, ref); } finally { setBusy(false); } }}>Send receipt</Button>
    </>}>
      <div className="flex flex-col gap-3 text-[13px]">
        {details ? <BankDetailsCard bankDetails={details} amountText={money(payment.amount, payment.currency)} />
          : detailsError ? <p role="alert" className="m-0 text-error">{detailsError}</p> : <div className="h-28 rounded-lg bg-cream animate-pulse" />}
        <p className="m-0 text-charcoal">After the transfer, upload the receipt here. Edudeen confirms it within one working day.</p>
        <Input label="Transaction reference (optional)" value={ref} onChange={e => setRef(e.target.value)} maxLength={120} />
        <label className="flex flex-col gap-1.5">
          <span className="text-[12px] font-medium text-charcoal">Receipt (photo or PDF, up to 10 MB)</span>
          <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e => setFile(e.target.files?.[0] ?? null)} />
        </label>
      </div>
    </Modal>
  );
}

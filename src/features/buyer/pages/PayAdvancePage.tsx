import { useEffect, useRef, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { TokenStorage } from '@/api/services/auth';
import { CheckCircle2, Clock, CreditCard, Landmark, Smartphone, Upload } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { BuyerNavbar } from '@/components/comman/ui';
import { Button } from '@/components/comman/ui/Button';
import { Input } from '@/components/comman/ui';
import { formatPrice } from '@/utils/formatPrice';
import { submitHostedRedirect } from '@/utils/hostedRedirect';
import { CopyButton, PaymentQr } from '@/features/buyer/components/BankDetailsCard';
import {
  HOSTED_LABEL, apiConfirmAdvanceCard, apiGetAdvance, apiPayAdvanceCard, apiPayAdvanceHosted, apiSendAdvanceProof, type BuyerAdvance,
} from '@/api/services/trust';

/** A risky cash-on-delivery order: the buyer pays part online (card, JazzCash, Easypaisa or bank transfer) to confirm it. */
export function PayAdvancePage() {
  usePageTitle('Pay the advance');
  if (!TokenStorage.isLoggedIn()) {
    const back = `${window.location.pathname}${window.location.search}`;
    return <Navigate to={`/login?redirect=${encodeURIComponent(back)}`} replace />;
  }
  return <PayAdvance />;
}

function PayAdvance() {
  const { orderId = '' } = useParams();
  const [params, setParams] = useSearchParams();
  const [adv, setAdv] = useState<BuyerAdvance | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [notice, setNotice] = useState(params.get('status') === 'failed' ? 'The payment did not go through. Please try again or choose another way.' : '');
  const confirming = useRef(false);

  useEffect(() => {
    let alive = true;
    const paid = params.get('paid');
    const load = paid && paid.startsWith('cs_') && !confirming.current
      ? (confirming.current = true, apiConfirmAdvanceCard(orderId, paid))
      : apiGetAdvance(orderId);
    load.then(r => { if (!alive) return; if (r.data) setAdv(r.data); else setError('No advance is due on this order.'); if (paid) setParams({}, { replace: true }); })
      .catch(e => { if (alive) setError(e instanceof Error ? e.message : 'Could not load this advance.'); });
    return () => { alive = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderId]);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key); setNotice('');
    try { await fn(); } catch (e) { setNotice(e instanceof Error ? e.message : 'Something went wrong. Please try again.'); setBusy(''); }
  };

  return (
    <div className="min-h-screen bg-cream">
      <BuyerNavbar variant="minimal" contextLabel="Advance payment" />
      <main className="max-w-[640px] mx-auto px-4 py-8 flex flex-col gap-4">
        {error && <p role="alert" className="m-0 rounded-lg border border-bone bg-white p-4 text-[14px] text-error">{error} <Link to="/account/orders" className="font-semibold">My orders</Link></p>}
        {!adv && !error && <div className="h-48 rounded-xl bg-white animate-pulse" />}
        {adv && <Content adv={adv} busy={busy} notice={notice} run={run} setAdv={setAdv} />}
      </main>
    </div>
  );
}

function Content({ adv, busy, notice, run, setAdv }: {
  adv: BuyerAdvance; busy: string; notice: string;
  run: (key: string, fn: () => Promise<void>) => Promise<void>; setAdv: (a: BuyerAdvance) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [reference, setReference] = useState('');
  const money = (n: number) => formatPrice(n, adv.currency);
  const open = adv.status === 'requested';
  const offer = adv.purpose === 'delivery_offer';

  return (
    <>
      <section className="rounded-xl border border-bone bg-white p-5">
        <h1 className="m-0 font-serif text-[24px] text-carbon">Order #{String(adv.orderNumber).replace(/^#/, '')}</h1>
        <div className="mt-3 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-lg bg-cream p-2.5"><div className="text-[12px] text-slate">Order total</div><div className="text-[16px] font-bold tabular-nums">{money(adv.orderTotal)}</div></div>
          <div className="rounded-lg bg-[#fff4dc] p-2.5"><div className="text-[12px] text-slate">Advance now</div><div className="text-[16px] font-bold tabular-nums text-carbon">{money(adv.amount)}</div></div>
          <div className="rounded-lg bg-cream p-2.5"><div className="text-[12px] text-slate">Cash on delivery</div><div className="text-[16px] font-bold tabular-nums">{money(adv.onDelivery)}</div></div>
        </div>
        {adv.status === 'paid' && <p className="m-0 mt-4 flex items-center gap-2 text-[14px] font-semibold text-success"><CheckCircle2 size={16} aria-hidden />{offer ? 'Advance received. Your delivery is free; pay the rest in cash on delivery.' : 'Advance received. Your order is confirmed; pay the rest in cash on delivery.'}</p>}
        {adv.status === 'waived' && <p className="m-0 mt-4 text-[14px] text-charcoal">No advance is needed any more. Your order is confirmed.</p>}
        {adv.status === 'proof_submitted' && <p className="m-0 mt-4 text-[14px] text-charcoal">Thank you. We are checking your bank transfer and will confirm your order shortly.</p>}
        {(adv.status === 'expired' || adv.status === 'cancelled') && (offer && adv.status === 'expired'
          ? <p className="m-0 mt-4 text-[14px] text-charcoal">The advance was not paid in time, so your order comes as normal cash on delivery with the delivery charge.</p>
          : <p className="m-0 mt-4 text-[14px] text-error">This order was cancelled{adv.status === 'expired' ? ' because the advance was not paid in time' : ''}.</p>)}
        {open && (
          <p className="m-0 mt-4 text-[13px] text-charcoal flex items-start gap-1.5">
            <Clock size={14} className="mt-0.5 shrink-0" aria-hidden />
            {offer
              ? <>Pay this part online by {new Date(adv.dueBy).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })} and your <strong>delivery is free</strong>. If it isn't paid by then, your order still comes, with the normal delivery charge.</>
              : <>To keep cash orders safe for sellers, this order needs part of the payment in advance. Pay by {new Date(adv.dueBy).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })} or the order is cancelled.</>}
          </p>
        )}
        {adv.proof?.rejectReason && open && <p role="alert" className="m-0 mt-2 text-[13px] text-error">Your last receipt was not accepted: {adv.proof.rejectReason}</p>}
        {notice && <p role="alert" className="m-0 mt-2 text-[13px] text-error">{notice}</p>}
      </section>

      {open && (
        <section className="rounded-xl border border-bone bg-white p-5 flex flex-col gap-3">
          <h2 className="m-0 text-[15px] font-bold text-carbon">Pay {money(adv.amount)}</h2>
          {adv.methods.card && (
            <Button size="lg" icon={<CreditCard size={16} />} loading={busy === 'card'} className="justify-center"
              onClick={() => { void run('card', async () => { window.location.href = (await apiPayAdvanceCard(adv.orderId)).data.url; }); }}>
              Pay by card
            </Button>
          )}
          {adv.methods.hosted.map(p => (
            <Button key={p} size="lg" variant="outline" icon={<Smartphone size={16} />} loading={busy === p} className="justify-center"
              onClick={() => { void run(p, async () => { submitHostedRedirect((await apiPayAdvanceHosted(adv.orderId, p)).data); }); }}>
              Pay with {HOSTED_LABEL[p] ?? p}
            </Button>
          ))}
          {adv.methods.bank && adv.bank && (
            <div className="rounded-lg border border-bone p-3.5">
              <p className="m-0 text-[13.5px] font-semibold text-carbon flex items-center gap-1.5"><Landmark size={15} aria-hidden />Bank transfer</p>
              {adv.bank.qrImageUrl && <div className="mt-2"><PaymentQr url={adv.bank.qrImageUrl} compact /></div>}
              <dl className="m-0 mt-2 grid grid-cols-[104px_minmax(0,1fr)] sm:grid-cols-[130px_minmax(0,1fr)] gap-y-1 text-[13px]">
                {([['Bank', adv.bank.bankName], ['Account title', adv.bank.accountTitle], ['Account number', adv.bank.accountNumber], ['IBAN', adv.bank.iban], ['JazzCash', adv.bank.jazzcashNumber], ['Easypaisa', adv.bank.easypaisaNumber]] as const)
                  .filter(([, v]) => v).map(([k, v]) => (<div key={k} className="contents"><dt className="text-slate">{k}</dt><dd className="m-0 font-semibold text-carbon select-all break-all flex items-center gap-1">{v}{v && k !== 'Bank' && k !== 'Account title' && <CopyButton value={v} label={k} />}</dd></div>))}
              </dl>
              {adv.bank.instructions && <p className="m-0 mt-2 text-[12.5px] text-slate">{adv.bank.instructions}</p>}
              <div className="mt-3 grid gap-2 sm:grid-cols-[1fr_1fr_auto] items-end">
                <label className="text-[12px] font-medium text-charcoal">Receipt (photo or PDF)
                  <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" className="mt-1 block w-full text-[12.5px]" onChange={e => setFile(e.target.files?.[0] ?? null)} />
                </label>
                <Input label="Transaction ID (optional)" value={reference} maxLength={120} onChange={e => setReference(e.target.value)} />
                <Button variant="outline" icon={<Upload size={14} />} loading={busy === 'bank'} disabled={!file}
                  onClick={() => { if (file) void run('bank', async () => { setAdv((await apiSendAdvanceProof(adv.orderId, file, reference)).data); }); }}>
                  Send receipt
                </Button>
              </div>
            </div>
          )}
          {!adv.methods.card && !adv.methods.hosted.length && !adv.methods.bank && (
            <p className="m-0 text-[13px] text-slate">Online payment is not available right now. Our team will call you to confirm your order.</p>
          )}
        </section>
      )}
      <Link to={`/account/orders/${adv.orderId}`} className="self-start text-[13px] font-semibold text-brand-royal">View the order</Link>
    </>
  );
}

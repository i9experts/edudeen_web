import type { ReactNode } from 'react';
import { CheckCircle2, CreditCard, Truck, Wallet, X } from 'lucide-react';
import { Modal } from '@/components/comman/ui/Modal';
import { Button } from '@/components/comman/ui/Button';
import { formatPrice } from '@/utils/formatPrice';
import { useFreeDeliveryOffer } from '@/hooks/useFreeDeliveryOffer';
import type { CheckoutDeliveryOffer, OfferChoice } from '@/api/services/deliveryOffer';

const pkr = (n: number) => `Rs ${Math.round(n).toLocaleString()}`;

function OfferOption({ choice, icon, title, lines, tag, busy, onChoose }: { choice: OfferChoice | null; icon: ReactNode; title: string; lines: string[]; tag?: string; busy: OfferChoice | 'none' | null; onChoose: (c: OfferChoice | null) => void }) {
  return (
    <button
      type="button"
      disabled={!!busy}
      onClick={() => onChoose(choice)}
      className={`w-full text-start rounded-[10px] border px-4 py-3 flex gap-3 items-start bg-white cursor-pointer transition-colors disabled:opacity-60 ${choice ? 'border-brand-orange/40 hover:border-brand-orange hover:bg-brand-pale-orange/30' : 'border-bone hover:border-slate/40'}`}
    >
      <span className={`mt-0.5 flex-shrink-0 ${choice ? 'text-brand-orange' : 'text-slate'}`}>{icon}</span>
      <span className="min-w-0 flex-1">
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-[14px] font-semibold text-carbon">{title}</span>
          {tag && <span className="text-[11px] font-bold px-2 py-[1px] rounded-full bg-success-bg text-success">{tag}</span>}
        </span>
        {lines.map((l) => <span key={l} className="block text-[12.5px] text-slate mt-0.5">{l}</span>)}
      </span>
      {busy === (choice ?? 'none') && <span className="text-[12px] text-slate">…</span>}
    </button>
  );
}

/**
 * Checkout popup: free delivery for an eligible order when the buyer pays part online first (rest cash on delivery)
 * or pays everything online. "No thanks" keeps the normal delivery charge.
 */
export function FreeDeliveryModal({ offer, codAvailable, busy, error, onChoose, onClose }: {
  offer: CheckoutDeliveryOffer;
  /** False when a seller in this order doesn't take Cash on Delivery: nothing here may promise it. */
  codAvailable: boolean;
  busy: OfferChoice | 'none' | null;
  error: string;
  onChoose: (choice: OfferChoice | null) => void;
  onClose: () => void;
}) {
  const cur = offer.currency;
  const city = offer.city ?? 'your city';
  const onDelivery = Math.max(0, offer.totalIfFree - offer.advanceAmount);
  return (
    <Modal title={`Free delivery in ${city}`} width={480} mobileSheet onClose={() => !busy && onClose()}>
      <div className="flex flex-col gap-3">
        <div className="flex items-center gap-3 rounded-[10px] bg-success-bg/60 border border-success/20 px-4 py-3">
          <Truck size={22} className="text-success flex-shrink-0" />
          <p className="m-0 text-[13px] text-carbon">
            Your order is <strong>{pkr(offer.minOrderPKR)}</strong> or more, so delivery is <strong>free</strong> — save <strong>{formatPrice(offer.saving, cur)}</strong>. Choose how you'd like to pay:
          </p>
        </div>
        {offer.advanceAvailable && (
          <OfferOption busy={busy} onChoose={onChoose}
            choice="advance" icon={<Wallet size={18} />} tag="Free delivery"
            title={`Pay ${offer.advancePercent}% now, rest on delivery`}
            lines={[
              `${formatPrice(offer.advanceAmount, cur)} online now (card, JazzCash, Easypaisa or bank transfer), ${formatPrice(onDelivery, cur)} cash on delivery.`,
              `Pay within ${offer.payWithinHours} hours after placing the order.`,
            ]}
          />
        )}
        <OfferOption busy={busy} onChoose={onChoose}
          choice="online" icon={<CreditCard size={18} />} tag="Free delivery"
          title="Pay the full amount online"
          lines={[`${formatPrice(offer.totalIfFree, cur)} by card, JazzCash, Easypaisa or bank transfer.`]}
        />
        <OfferOption busy={busy} onChoose={onChoose}
          choice={null} icon={<X size={18} />}
          title={codAvailable ? 'No thanks, cash on delivery' : 'No thanks'}
          lines={[codAvailable
            ? `Pay everything in cash on delivery, with the delivery charge of ${formatPrice(offer.saving, cur)}.`
            : `Keep the delivery charge of ${formatPrice(offer.saving, cur)}.`]}
        />
        {error && <p role="alert" className="text-[12px] text-error m-0">{error}</p>}
      </div>
    </Modal>
  );
}

/** Payment step strip: free delivery taken (with how it is kept), on offer, or how much more to add. */
export function FreeDeliveryBanner({ offer, selectedMethod, busy, onOpen, onChoose }: {
  offer: CheckoutDeliveryOffer;
  selectedMethod: string | null;
  busy: boolean;
  onOpen: () => void;
  onChoose: (choice: OfferChoice | null) => void;
}) {
  const cur = offer.currency;
  if (!offer.eligible) {
    if (offer.reason !== 'minimum' || !(offer.shortByPKR > 0)) return null;
    return (
      <div className="flex items-start gap-2 text-[12.5px] text-charcoal bg-[#eef7f1] border border-[#cfe8d7] rounded-[8px] px-3 py-2.5 mb-3" role="status">
        <Truck size={15} className="mt-[1px] flex-shrink-0 text-success" />
        <span>Add <strong>{pkr(offer.shortByPKR)}</strong> more to get <strong>free delivery in {offer.city ?? 'your city'}</strong> (orders of {pkr(offer.minOrderPKR)}+).</span>
      </div>
    );
  }
  if (!offer.choice) {
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 text-[12.5px] text-charcoal bg-[#eef7f1] border border-[#cfe8d7] rounded-[8px] px-3 py-2.5 mb-3">
        <span className="flex items-start gap-2"><Truck size={15} className="mt-[1px] flex-shrink-0 text-success" />Free delivery is available on this order — save {formatPrice(offer.saving, cur)}.</span>
        <Button size="sm" variant="outline" onClick={onOpen}>See how</Button>
      </div>
    );
  }
  const codWithOnline = offer.choice === 'online' && selectedMethod === 'cash_on_delivery';
  return (
    <div className={`flex flex-col gap-2 text-[12.5px] rounded-[8px] px-3 py-2.5 mb-3 border ${codWithOnline ? 'bg-[#fff8ea] border-[#f1d9a3] text-charcoal' : 'bg-[#eef7f1] border-[#cfe8d7] text-charcoal'}`} role="status">
      <span className="flex items-start gap-2">
        <CheckCircle2 size={15} className="mt-[1px] flex-shrink-0 text-success" />
        <span>
          <strong>Free delivery applied</strong> (you save {formatPrice(offer.saving, cur)}).{' '}
          {offer.choice === 'advance'
            ? (selectedMethod === 'cash_on_delivery'
              ? `After placing the order, pay ${formatPrice(offer.advanceAmount, cur)} (${offer.advancePercent}%) online within ${offer.payWithinHours} hours; the rest is cash on delivery. If it isn't paid in time, the normal delivery charge is added.`
              : 'Paying the full amount online keeps it too.')
            : codWithOnline
              ? `Cash on delivery keeps free delivery only with ${offer.advancePercent}% paid online first.`
              : 'Pay the full amount online to keep it.'}
        </span>
      </span>
      <span className="flex flex-wrap gap-2">
        {codWithOnline && offer.advanceAvailable && <Button size="sm" loading={busy} onClick={() => onChoose('advance')}>Pay {offer.advancePercent}% now instead</Button>}
        <button type="button" disabled={busy} onClick={() => onChoose(null)} className="text-[12px] text-slate underline bg-transparent border-none cursor-pointer p-0">Remove free delivery</button>
      </span>
    </div>
  );
}

/** Product page / cart: "Free delivery in Karachi on orders of PKR 1,000+" for buyers whose address is there. */
export function FreeDeliveryBadge({ subtotalPKR, compact = false }: { subtotalPKR?: number | null; compact?: boolean }) {
  const { offer, city, covered } = useFreeDeliveryOffer();
  if (!covered || !offer) return null;
  const short = subtotalPKR != null ? Math.max(0, Math.ceil(offer.minOrderPKR - subtotalPKR)) : null;
  return (
    <div className={`flex items-start gap-2 rounded-[8px] border border-[#cfe8d7] bg-[#eef7f1] text-charcoal ${compact ? 'px-2.5 py-1.5 text-[12px]' : 'px-3 py-2 text-[12.5px]'}`}>
      <Truck size={compact ? 13 : 15} className="mt-[1px] flex-shrink-0 text-success" />
      <span>
        {short != null && short > 0
          ? <>Add <strong>{pkr(short)}</strong> more for <strong>free delivery in {city}</strong>.</>
          : short === 0
            ? <><strong>Free delivery in {city}</strong> on this order — pay {offer.advancePercent}% online or all online at checkout.</>
            : <><strong>Free delivery in {city}</strong> on orders of {pkr(offer.minOrderPKR)}+ (pay {offer.advancePercent}% online first).</>}
      </span>
    </div>
  );
}

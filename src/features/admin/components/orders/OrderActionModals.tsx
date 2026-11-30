import { useEffect, useMemo, useState } from 'react';
import { Button, Input, Modal, Select, SkeletonBox, Textarea, Toggle } from '@/components/comman/ui';
import { currencySymbol } from '@/utils/currency';
import { FLAG_LABEL, refundablePackages, shippedPhysical } from './orderActionHelpers';
import {
  apiAdminRefundPreview, apiAdminRefundOrder, apiAdminGoodwill, apiAdminHoldOrder, apiAdminReleaseOrder, apiAdminFlagOrder,
  apiAdminCodConfirmation, apiAdminEditAddress, apiAdminStartReturn, apiAdminFailedDelivery, apiAdminRescheduleDelivery,
  apiAdminReturnToSender, apiAdminReopenOrder, apiAdminEditTracking, apiAdminOrderTimeline,
  type AdminOrderDetail, type AdminSellerOrder, type AdminFlagKind, type CodOutcome, type ManualRefundMethod, type RefundPreview, type TimelineEntry,
} from '@/api/services/adminOrders';

// ── Shared bits ───────────────────────────────────────────────────────────────

const COD_OUTCOME_LABEL: Record<CodOutcome, string> = { confirmed: 'Confirmed by buyer', no_answer: 'No answer', refused: 'Buyer refused', wrong_number: 'Wrong number' };
const MANUAL_METHODS: { value: ManualRefundMethod; label: string }[] = [
  { value: 'bank_transfer', label: 'Bank transfer' }, { value: 'jazzcash', label: 'JazzCash' }, { value: 'easypaisa', label: 'Easypaisa' },
  { value: 'cash', label: 'Cash' }, { value: 'other', label: 'Other' },
];

const money = (n: number | null | undefined, currency: string) =>
  `${currencySymbol(currency)} ${(n ?? 0).toLocaleString(undefined, { maximumFractionDigits: currency === 'PKR' ? 0 : 2 })}`;
const errText = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);


interface ActionProps { order: AdminOrderDetail; onClose: () => void; onDone: (message: string) => void }

/** Modal shell every action shares: a reason/confirm footer with busy + error handling. */
function ActionModal({ title, onClose, busy, error, confirmLabel, danger, disabled, onConfirm, children, width = 520 }: {
  title: string; onClose: () => void; busy: boolean; error: string; confirmLabel: string; danger?: boolean; disabled?: boolean;
  onConfirm: () => void; children: React.ReactNode; width?: number;
}) {
  return (
    <Modal title={title} onClose={busy ? () => undefined : onClose} width={width} mobileSheet
      footer={<>
        <Button variant="ghost" onClick={onClose} disabled={busy}>Back</Button>
        <Button variant={danger ? 'danger' : 'primary'} onClick={onConfirm} loading={busy} disabled={busy || disabled}>{confirmLabel}</Button>
      </>}>
      <div className="flex flex-col gap-3 text-[13px]">
        {children}
        {error && <p role="alert" className="text-[12.5px] text-error">{error}</p>}
      </div>
    </Modal>
  );
}

function useAction(onDone: (m: string) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (fn: () => Promise<unknown>, message: string, fallback: string) => {
    setBusy(true); setError('');
    try { await fn(); onDone(message); }
    catch (e) { setError(errText(e, fallback)); }
    finally { setBusy(false); }
  };
  return { busy, error, setError, run };
}

const reasonOk = (s: string, min = 5) => s.trim().length >= min;

function PackagePicker({ packages, value, onChange }: { packages: AdminSellerOrder[]; value: string; onChange: (id: string) => void }) {
  if (packages.length <= 1) return null;
  return (
    <Select label="Package" value={value} onChange={e => onChange(e.target.value)}>
      {packages.map(so => <option key={so.id} value={so.id}>{so.storeName} — {so.status}</option>)}
    </Select>
  );
}

// ── Refund ────────────────────────────────────────────────────────────────────

export function RefundModal({ order, onClose, onDone }: ActionProps) {
  const packages = refundablePackages(order);
  const [pkgId, setPkgId] = useState(packages[0]?.id ?? '');
  const pkg = packages.find(p => p.id === pkgId);
  const openItems = useMemo(() => (pkg?.items ?? []).filter(it => it.status !== 'cancelled' && (it.refundedQuantity ?? 0) < it.quantity && (it.refundedAmount ?? 0) < it.totalPrice), [pkg]);
  const [qty, setQty] = useState<Record<string, number>>({});
  const [reason, setReason] = useState('');
  const [restock, setRestock] = useState(true);
  const [method, setMethod] = useState<ManualRefundMethod>('bank_transfer');
  const [reference, setReference] = useState('');
  const [result, setResult] = useState<{ key: string; preview?: RefundPreview; err?: string } | null>(null);
  const { busy, error, run } = useAction(onDone);

  const changePkg = (id: string) => { setPkgId(id); setQty({}); };
  const lines = Object.entries(qty).filter(([, q]) => q > 0).map(([itemId, quantity]) => ({ itemId, quantity }));
  const linesKey = `${pkgId}:${JSON.stringify(lines)}`;
  const current = result?.key === linesKey ? result : null;
  const preview = lines.length ? current?.preview ?? null : null;
  const previewErr = lines.length ? current?.err ?? '' : '';

  // Live totals: the server works out the amounts (gift card share, seller debit in their currency) so the modal
  // never shows a number the refund wouldn't use.
  useEffect(() => {
    if (!pkgId || lines.length === 0) return;
    let live = true;
    const key = linesKey;
    const t = setTimeout(() => {
      apiAdminRefundPreview(order.id, { sellerOrderId: pkgId, lines })
        .then(r => { if (live) setResult({ key, preview: r.data }); })
        .catch(e => { if (live) setResult({ key, err: errText(e, 'Could not work out the refund.') }); });
    }, 250);
    return () => { live = false; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order.id, linesKey]);

  const manual = preview ? preview.method === 'manual' : order.paymentType !== 'stripe';
  const hasPhysical = openItems.some(it => it.type === 'physical' && (qty[it._id] ?? 0) > 0);
  const canSubmit = lines.length > 0 && reasonOk(reason) && !!preview && !previewErr && (!manual || reference.trim().length > 0);

  const submit = () => run(
    () => apiAdminRefundOrder(order.id, {
      sellerOrderId: pkgId, lines, reason: reason.trim(), restock: hasPhysical ? restock : undefined,
      ...(manual ? { manualMethod: method, manualReference: reference.trim() } : {}),
    }),
    'Refund processed.', 'Could not refund.',
  );

  if (packages.length === 0) {
    return <ActionModal title="Refund" onClose={onClose} busy={false} error="" confirmLabel="Refund" disabled onConfirm={() => undefined}>
      <p className="text-slate">Nothing on this order can be refunded — every line is cancelled or already refunded.</p>
    </ActionModal>;
  }

  return (
    <ActionModal title={`Refund — order ${order.orderNumber}`} onClose={onClose} busy={busy} error={error} width={620}
      confirmLabel={preview ? `Refund ${money(preview.buyerAmount, preview.currency)}` : 'Refund'} danger disabled={!canSubmit} onConfirm={() => void submit()}>
      <PackagePicker packages={packages} value={pkgId} onChange={changePkg} />
      <ul className="rounded-lg border border-bone divide-y divide-bone">
        {openItems.map(it => {
          const left = it.quantity - (it.refundedQuantity ?? 0);
          const q = qty[it._id] ?? 0;
          return (
            <li key={it._id} className="flex items-center gap-3 px-3 py-2">
              <input type="checkbox" aria-label={`Refund ${it.name}`} checked={q > 0} onChange={e => setQty(s => ({ ...s, [it._id]: e.target.checked ? left : 0 }))} />
              <div className="flex-1 min-w-0">
                <p className="font-medium text-carbon truncate">{it.name}</p>
                <p className="text-[12px] text-slate">{left} of {it.quantity} refundable · {money(it.totalPrice, order.currency)} line · {it.type}</p>
              </div>
              {left > 1 && q > 0 && (
                <input type="number" min={1} max={left} value={q} aria-label={`Units of ${it.name}`}
                  onChange={e => setQty(s => ({ ...s, [it._id]: Math.max(1, Math.min(left, Math.floor(Number(e.target.value) || 1))) }))}
                  className="w-16 rounded-md border border-bone px-2 py-1 text-[13px] tabular-nums" />
              )}
            </li>
          );
        })}
      </ul>

      <div className="rounded-lg bg-cream px-3 py-2 tabular-nums">
        {lines.length === 0 ? <p className="text-slate">Tick the lines to refund.</p>
          : previewErr ? <p className="text-error text-[12.5px]">{previewErr}</p>
          : !preview ? <SkeletonBox height={52} rounded="8px" />
          : <dl className="flex flex-col gap-0.5">
              <div className="flex justify-between font-semibold text-carbon"><dt>To the buyer ({preview.method === 'card' ? 'card, via Stripe' : preview.method === 'manual' ? 'paid back by hand' : 'free order'})</dt><dd>{money(preview.buyerAmount, preview.currency)}</dd></div>
              {preview.giftCardRestore > 0 && <div className="flex justify-between"><dt className="text-slate">Back onto the gift card</dt><dd>{money(preview.giftCardRestore, preview.currency)}</dd></div>}
              {preview.sellerDebit != null && <div className="flex justify-between"><dt className="text-slate">{preview.settledViaConnect ? 'Reversed from seller (Stripe Connect)' : 'Taken from seller balance'}</dt><dd>{money(preview.sellerDebit, preview.settlementCurrency)}</dd></div>}
              {!preview.paid && <p className="text-[12px] text-warning">This package isn't marked paid — a refund will be refused.</p>}
            </dl>}
      </div>

      {manual && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <Select label="Paid back by" value={method} onChange={e => setMethod(e.target.value as ManualRefundMethod)}>
            {MANUAL_METHODS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
          </Select>
          <Input label="Reference *" value={reference} onChange={e => setReference(e.target.value)} maxLength={120} placeholder="Transfer id, receipt no." />
        </div>
      )}
      {hasPhysical && (
        <label className="flex items-center gap-2"><Toggle checked={restock} onChange={setRestock} size="sm" label="Put the units back in stock" /> Put the refunded units back in stock</label>
      )}
      <Textarea label="Reason (kept with the refund and shown to the seller) *" value={reason} onChange={e => setReason(e.target.value)} maxLength={500} rows={2} />
      <p className="text-[12px] text-slate">Staff refunds wait for an owner's approval. Shipping fees are not refunded here.</p>
    </ActionModal>
  );
}

// ── Goodwill credit ───────────────────────────────────────────────────────────

export function GoodwillModal({ order, onClose, onDone }: ActionProps) {
  const [type, setType] = useState<'percentage' | 'fixed'>('percentage');
  const [value, setValue] = useState('10');
  const [days, setDays] = useState('30');
  const [reason, setReason] = useState('');
  const { busy, error, run } = useAction(onDone);
  const v = Number(value);
  const valid = type === 'percentage' ? v >= 1 && v <= 50 : v > 0 && v <= order.totalAmount;
  return (
    <ActionModal title="Goodwill credit" onClose={onClose} busy={busy} error={error} confirmLabel="Send credit"
      disabled={!valid || !reasonOk(reason)} onConfirm={() => void run(() => apiAdminGoodwill(order.id, { discountType: type, value: v, expiresInDays: Number(days) || 30, reason: reason.trim() }), 'Goodwill credit sent to the buyer.', 'Could not create the credit.')}>
      <p className="text-slate">A one-time personal coupon for the buyer's next order. Edudeen pays for it — sellers are paid in full.</p>
      <div className="grid grid-cols-3 gap-2">
        <Select label="Type" value={type} onChange={e => setType(e.target.value as 'percentage' | 'fixed')}>
          <option value="percentage">% off</option><option value="fixed">Amount off ({order.currency})</option>
        </Select>
        <Input label={type === 'percentage' ? 'Percent (1–50)' : `Amount (max ${order.totalAmount})`} type="number" value={value} onChange={e => setValue(e.target.value)} error={value && !valid ? 'Out of range' : undefined} />
        <Input label="Valid for (days)" type="number" min={7} max={180} value={days} onChange={e => setDays(e.target.value)} />
      </div>
      <Textarea label="Reason (internal) *" value={reason} onChange={e => setReason(e.target.value)} maxLength={300} rows={2} />
    </ActionModal>
  );
}

// ── Hold & verify ─────────────────────────────────────────────────────────────

export function HoldModal({ order, onClose, onDone }: ActionProps) {
  const [reason, setReason] = useState('');
  const [sellerNote, setSellerNote] = useState('');
  const { busy, error, run } = useAction(onDone);
  return (
    <ActionModal title="Put order on hold" onClose={onClose} busy={busy} error={error} confirmLabel="Hold order" disabled={!reasonOk(reason)}
      onConfirm={() => void run(() => apiAdminHoldOrder(order.id, { reason: reason.trim(), ...(sellerNote.trim() ? { sellerNote: sellerNote.trim() } : {}) }), 'Order on hold. Sellers were told not to ship.', 'Could not hold the order.')}>
      <p className="text-slate">Sellers see a "Don't ship" banner and can't mark the order shipped or book a courier until you release it.</p>
      <Textarea label="Reason (internal) *" value={reason} onChange={e => setReason(e.target.value)} maxLength={300} rows={2} />
      <Input label="Note for the seller (optional)" value={sellerNote} onChange={e => setSellerNote(e.target.value)} maxLength={300} placeholder="e.g. Verifying payment — please wait" />
    </ActionModal>
  );
}

export function ReleaseModal({ order, onClose, onDone }: ActionProps) {
  const [note, setNote] = useState('');
  const { busy, error, run } = useAction(onDone);
  return (
    <ActionModal title="Release hold" onClose={onClose} busy={busy} error={error} confirmLabel="Release"
      onConfirm={() => void run(() => apiAdminReleaseOrder(order.id, note.trim() || undefined), 'Hold released. Sellers can ship again.', 'Could not release the hold.')}>
      {order.adminHold && <p className="text-slate">Held for: <span className="text-carbon">{order.adminHold.reason}</span></p>}
      <Input label="Note (optional)" value={note} onChange={e => setNote(e.target.value)} maxLength={300} placeholder="e.g. Buyer verified by phone" />
    </ActionModal>
  );
}

export function FlagModal({ order, onClose, onDone }: ActionProps) {
  const existing = new Set((order.adminFlags ?? []).map(f => f.kind));
  const options = (Object.keys(FLAG_LABEL) as AdminFlagKind[]).filter(k => !existing.has(k));
  const [kind, setKind] = useState<AdminFlagKind>(options[0] ?? 'other');
  const [note, setNote] = useState('');
  const { busy, error, run } = useAction(onDone);
  return (
    <ActionModal title="Flag order" onClose={onClose} busy={busy} error={error} confirmLabel="Add flag" disabled={options.length === 0}
      onConfirm={() => void run(() => apiAdminFlagOrder(order.id, kind, note.trim() || undefined), 'Flag added.', 'Could not flag the order.')}>
      {options.length === 0 ? <p className="text-slate">Every flag is already on this order.</p> : <>
        <Select label="Flag" value={kind} onChange={e => setKind(e.target.value as AdminFlagKind)}>
          {options.map(k => <option key={k} value={k}>{FLAG_LABEL[k]}</option>)}
        </Select>
        <Input label="Note (internal)" value={note} onChange={e => setNote(e.target.value)} maxLength={300} />
        <p className="text-[12px] text-slate">Flags are internal — buyers and sellers never see them. Put the order on hold too if it shouldn't ship.</p>
      </>}
    </ActionModal>
  );
}

export function CodCallModal({ order, onClose, onDone }: ActionProps) {
  const [outcome, setOutcome] = useState<CodOutcome>('confirmed');
  const [note, setNote] = useState('');
  const { busy, error, run } = useAction(onDone);
  const calls = order.codConfirmations ?? [];
  return (
    <ActionModal title="Log COD confirmation call" onClose={onClose} busy={busy} error={error} confirmLabel="Save call"
      onConfirm={() => void run(() => apiAdminCodConfirmation(order.id, outcome, note.trim() || undefined), 'Call logged.', 'Could not log the call.')}>
      {order.buyer?.phone && <p>Buyer phone: <a className="text-brand-orange font-medium" href={`tel:${order.buyer.phone}`}>{order.buyer.phone}</a></p>}
      <Select label="Outcome" value={outcome} onChange={e => setOutcome(e.target.value as CodOutcome)}>
        {(Object.keys(COD_OUTCOME_LABEL) as CodOutcome[]).map(k => <option key={k} value={k}>{COD_OUTCOME_LABEL[k]}</option>)}
      </Select>
      <Input label="Note" value={note} onChange={e => setNote(e.target.value)} maxLength={300} />
      {calls.length > 0 && (
        <ul className="text-[12px] text-slate flex flex-col gap-0.5">
          {calls.slice(-5).reverse().map((c, i) => <li key={i}>{new Date(c.at).toLocaleString()} — {COD_OUTCOME_LABEL[c.outcome]}{c.note ? ` · ${c.note}` : ''}</li>)}
        </ul>
      )}
    </ActionModal>
  );
}

// ── Edit address ──────────────────────────────────────────────────────────────

const ADDRESS_FIELDS: { key: string; label: string; max: number }[] = [
  { key: 'recipientName', label: 'Recipient', max: 80 }, { key: 'phoneNumber', label: 'Phone', max: 24 },
  { key: 'addressLine1', label: 'Address line 1', max: 160 }, { key: 'addressLine2', label: 'Address line 2', max: 160 },
  { key: 'city', label: 'City', max: 60 }, { key: 'state', label: 'Province / state', max: 60 },
  { key: 'zipCode', label: 'Postal code', max: 16 }, { key: 'country', label: 'Country (2-letter)', max: 3 },
];

export function AddressModal({ order, onClose, onDone }: ActionProps) {
  const current = (order.shippingAddress ?? {}) as unknown as Record<string, string | undefined>;
  const [draft, setDraft] = useState<Record<string, string>>(() => Object.fromEntries(ADDRESS_FIELDS.map(f => [f.key, current[f.key] ?? ''])));
  const [reason, setReason] = useState('');
  const { busy, error, run } = useAction(onDone);
  const changed = Object.fromEntries(ADDRESS_FIELDS.filter(f => (draft[f.key] ?? '').trim() !== (current[f.key] ?? '').trim()).map(f => [f.key, draft[f.key].trim()]));
  return (
    <ActionModal title="Edit shipping address" onClose={onClose} busy={busy} error={error} confirmLabel="Save address" width={600}
      disabled={Object.keys(changed).length === 0 || !reasonOk(reason)}
      onConfirm={() => void run(() => apiAdminEditAddress(order.id, { ...changed, reason: reason.trim() }), 'Address updated. Sellers were notified.', 'Could not update the address.')}>
      <p className="text-slate">Only before any package ships or a courier is booked. Sellers get a notice with the new address.</p>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {ADDRESS_FIELDS.map(f => <Input key={f.key} label={f.label} value={draft[f.key]} maxLength={f.max} onChange={e => setDraft(d => ({ ...d, [f.key]: e.target.value }))} />)}
      </div>
      <Input label="Reason *" value={reason} onChange={e => setReason(e.target.value)} maxLength={300} placeholder="e.g. Buyer called with a corrected house number" />
    </ActionModal>
  );
}

// ── Delivery problems ─────────────────────────────────────────────────────────

function useShippedPackage(order: AdminOrderDetail, preset?: string) {
  const packages = order.sellerOrders.filter(shippedPhysical);
  const [pkgId, setPkgId] = useState(preset && packages.some(p => p.id === preset) ? preset : packages[0]?.id ?? '');
  return { packages, pkgId, setPkgId, pkg: packages.find(p => p.id === pkgId) };
}

const NoShipped = ({ title, onClose }: { title: string; onClose: () => void }) => (
  <ActionModal title={title} onClose={onClose} busy={false} error="" confirmLabel="Save" disabled onConfirm={() => undefined}>
    <p className="text-slate">No package on this order is shipped and out for delivery.</p>
  </ActionModal>
);

export function FailedDeliveryModal({ order, onClose, onDone, sellerOrderId }: ActionProps & { sellerOrderId?: string }) {
  const { packages, pkgId, setPkgId, pkg } = useShippedPackage(order, sellerOrderId);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const [notify, setNotify] = useState(true);
  const { busy, error, run } = useAction(onDone);
  if (!packages.length) return <NoShipped title="Failed delivery" onClose={onClose} />;
  return (
    <ActionModal title="Record failed delivery attempt" onClose={onClose} busy={busy} error={error} confirmLabel="Record attempt" disabled={!reasonOk(reason, 3)}
      onConfirm={() => void run(() => apiAdminFailedDelivery(order.id, { sellerOrderId: pkgId, reason: reason.trim(), note: note.trim() || undefined, notifyBuyer: notify }), 'Failed attempt recorded.', 'Could not record the attempt.')}>
      <PackagePicker packages={packages} value={pkgId} onChange={setPkgId} />
      {(pkg?.deliveryAttempts ?? 0) > 0 && <p className="text-warning text-[12.5px]">{pkg?.deliveryAttempts} earlier failed attempt(s).</p>}
      <Select label="What happened *" value={reason} onChange={e => setReason(e.target.value)}>
        <option value="">Choose…</option>
        {['Buyer not available', 'Buyer unreachable by phone', 'Address not found', 'Buyer refused the parcel', 'Cash not ready (COD)', 'Area not serviceable'].map(r => <option key={r} value={r}>{r}</option>)}
      </Select>
      <Input label="Note" value={note} onChange={e => setNote(e.target.value)} maxLength={300} />
      <label className="flex items-center gap-2"><Toggle checked={notify} onChange={setNotify} size="sm" label="Tell the buyer" /> Tell the buyer</label>
    </ActionModal>
  );
}

export function RescheduleModal({ order, onClose, onDone, sellerOrderId }: ActionProps & { sellerOrderId?: string }) {
  const { packages, pkgId, setPkgId } = useShippedPackage(order, sellerOrderId);
  const [date, setDate] = useState('');
  const [note, setNote] = useState('');
  const [notify, setNotify] = useState(true);
  const { busy, error, run } = useAction(onDone);
  const today = new Date().toISOString().slice(0, 10);
  if (!packages.length) return <NoShipped title="Reschedule delivery" onClose={onClose} />;
  return (
    <ActionModal title="Reschedule delivery" onClose={onClose} busy={busy} error={error} confirmLabel="Reschedule" disabled={!date}
      onConfirm={() => void run(() => apiAdminRescheduleDelivery(order.id, { sellerOrderId: pkgId, date: new Date(`${date}T12:00:00`).toISOString(), note: note.trim() || undefined, notifyBuyer: notify }), 'Delivery rescheduled.', 'Could not reschedule.')}>
      <PackagePicker packages={packages} value={pkgId} onChange={setPkgId} />
      <Input label="New delivery date *" type="date" min={today} value={date} onChange={e => setDate(e.target.value)} />
      <Input label="Note" value={note} onChange={e => setNote(e.target.value)} maxLength={300} />
      <label className="flex items-center gap-2"><Toggle checked={notify} onChange={setNotify} size="sm" label="Tell the buyer" /> Tell the buyer</label>
    </ActionModal>
  );
}

export function ReturnToSenderModal({ order, onClose, onDone, sellerOrderId }: ActionProps & { sellerOrderId?: string }) {
  const { packages, pkgId, setPkgId, pkg } = useShippedPackage(order, sellerOrderId);
  const [reason, setReason] = useState('');
  const [restock, setRestock] = useState(true);
  const [method, setMethod] = useState<ManualRefundMethod>('bank_transfer');
  const [reference, setReference] = useState('');
  const { busy, error, run } = useAction(onDone);
  if (!packages.length) return <NoShipped title="Returned to sender" onClose={onClose} />;
  const paid = !!(order.isPaid || pkg?.packageIsPaid);
  const manual = paid && order.paymentType !== 'stripe';
  return (
    <ActionModal title="Returned to sender (RTO)" onClose={onClose} busy={busy} error={error} confirmLabel="Close package as returned" danger
      disabled={!reasonOk(reason) || (manual && !reference.trim())}
      onConfirm={() => void run(() => apiAdminReturnToSender(order.id, { sellerOrderId: pkgId, reason: reason.trim(), restock, ...(manual ? { manualMethod: method, manualReference: reference.trim() } : {}) }), 'Package closed as returned to sender.', 'Could not close the package.')}>
      <PackagePicker packages={packages} value={pkgId} onChange={setPkgId} />
      <p className="text-slate">
        The parcel came back undelivered. The package is cancelled{paid ? ' and everything still open on it is refunded to the buyer (seller balance debited the usual way)' : ' — nothing was paid, so no money moves'}. Gift card value goes back to the card.
      </p>
      {manual && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <Select label="Refund paid back by" value={method} onChange={e => setMethod(e.target.value as ManualRefundMethod)}>
            {MANUAL_METHODS.map(m => <option key={m.value} value={m.value}>{m.label}</option>)}
          </Select>
          <Input label="Reference *" value={reference} onChange={e => setReference(e.target.value)} maxLength={120} />
        </div>
      )}
      <label className="flex items-center gap-2"><Toggle checked={restock} onChange={setRestock} size="sm" label="Put the units back in stock" /> Put the units back in stock</label>
      <Textarea label="Reason *" value={reason} onChange={e => setReason(e.target.value)} maxLength={300} rows={2} placeholder="e.g. 3 failed attempts, courier returned parcel" />
    </ActionModal>
  );
}

export function TrackingModal({ order, onClose, onDone, sellerOrderId }: ActionProps & { sellerOrderId?: string }) {
  const packages = order.sellerOrders.filter(so => so.fulfillmentType !== 'digital' && ['shipped', 'delivered', 'processing'].includes(so.status));
  const draftFor = (so?: AdminSellerOrder) => ({ carrier: so?.tracking?.carrier ?? '', trackingNumber: so?.tracking?.trackingNumber ?? '', trackingUrl: so?.tracking?.trackingUrl ?? '', note: '' });
  const [pkgId, setPkgId] = useState(sellerOrderId && packages.some(p => p.id === sellerOrderId) ? sellerOrderId : packages[0]?.id ?? '');
  const [draft, setDraft] = useState(() => draftFor(packages.find(p => p.id === pkgId)));
  const changePkg = (id: string) => { setPkgId(id); setDraft(draftFor(packages.find(p => p.id === id))); };
  const { busy, error, run } = useAction(onDone);
  if (!packages.length) return <NoShipped title="Tracking" onClose={onClose} />;
  return (
    <ActionModal title="Add or fix tracking" onClose={onClose} busy={busy} error={error} confirmLabel="Save tracking" disabled={!draft.carrier.trim()}
      onConfirm={() => void run(() => apiAdminEditTracking(order.id, { sellerOrderId: pkgId, carrier: draft.carrier.trim(), trackingNumber: draft.trackingNumber.trim() || undefined, trackingUrl: draft.trackingUrl.trim() || undefined, note: draft.note.trim() || undefined }), 'Tracking saved.', 'Could not save tracking.')}>
      <PackagePicker packages={packages} value={pkgId} onChange={changePkg} />
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        <Input label="Carrier *" value={draft.carrier} onChange={e => setDraft(d => ({ ...d, carrier: e.target.value }))} maxLength={60} placeholder="TCS, Leopards, M&P…" />
        <Input label="Tracking number" value={draft.trackingNumber} onChange={e => setDraft(d => ({ ...d, trackingNumber: e.target.value }))} maxLength={60} />
      </div>
      <Input label="Tracking link" value={draft.trackingUrl} onChange={e => setDraft(d => ({ ...d, trackingUrl: e.target.value }))} maxLength={500} placeholder="https://…" />
      <Input label="Note" value={draft.note} onChange={e => setDraft(d => ({ ...d, note: e.target.value }))} maxLength={300} />
    </ActionModal>
  );
}

export function StartReturnModal({ order, onClose, onDone }: ActionProps) {
  const packages = order.sellerOrders.filter(so => ['delivered', 'completed', 'shipped'].includes(so.status));
  const [pkgId, setPkgId] = useState(packages[0]?.id ?? '');
  const pkg = packages.find(p => p.id === pkgId);
  const items = (pkg?.items ?? []).filter(it => it.status !== 'cancelled' && it.status !== 'refunded' && !it.returnStatus);
  const [picked, setPicked] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  const { busy, error, run } = useAction(onDone);
  if (!packages.length) return <NoShipped title="Start a return" onClose={onClose} />;
  return (
    <ActionModal title="Start a return for the buyer" onClose={onClose} busy={busy} error={error} confirmLabel="Open return request"
      disabled={picked.length === 0 || !reasonOk(reason, 3)}
      onConfirm={() => void run(() => apiAdminStartReturn(order.id, { sellerOrderId: pkgId, itemIds: picked, reason: reason.trim(), note: note.trim() || undefined }), 'Return request opened. The seller was notified.', 'Could not open the return.')}>
      <PackagePicker packages={packages} value={pkgId} onChange={id => { setPkgId(id); setPicked([]); }} />
      <p className="text-slate">Opens a normal return request (as if the buyer filed it). It then goes through the usual approve / refund steps.</p>
      <ul className="rounded-lg border border-bone divide-y divide-bone">
        {items.length === 0 && <li className="px-3 py-2 text-slate">No items left that can be returned.</li>}
        {items.map(it => (
          <li key={it._id} className="flex items-center gap-3 px-3 py-2">
            <input type="checkbox" aria-label={`Return ${it.name}`} checked={picked.includes(it._id)} onChange={e => setPicked(p => e.target.checked ? [...p, it._id] : p.filter(x => x !== it._id))} />
            <span className="flex-1 truncate">{it.name}</span>
            <span className="text-slate tabular-nums">{it.quantity} × {money(it.price, order.currency)}</span>
          </li>
        ))}
      </ul>
      <Input label="Reason *" value={reason} onChange={e => setReason(e.target.value)} maxLength={500} placeholder="e.g. Damaged on arrival" />
      <Textarea label="Note" value={note} onChange={e => setNote(e.target.value)} maxLength={1000} rows={2} />
    </ActionModal>
  );
}

export function ReopenModal({ order, onClose, onDone }: ActionProps) {
  const [reason, setReason] = useState('');
  const { busy, error, run } = useAction(onDone);
  return (
    <ActionModal title="Reopen cancelled order" onClose={onClose} busy={busy} error={error} confirmLabel="Reopen order" disabled={!reasonOk(reason)}
      onConfirm={() => void run(() => apiAdminReopenOrder(order.id, reason.trim()), 'Order reopened.', 'Could not reopen the order.')}>
      <p className="text-slate">Only for unpaid orders cancelled in the last 30 days, with no gift card, refund or returned parcel. Stock is taken again — it fails if anything has sold out.</p>
      <Textarea label="Reason *" value={reason} onChange={e => setReason(e.target.value)} maxLength={300} rows={2} />
    </ActionModal>
  );
}

// ── Timeline ──────────────────────────────────────────────────────────────────

export function OrderTimeline({ orderId, refreshKey }: { orderId: string; refreshKey: number }) {
  const key = `${orderId}:${refreshKey}`;
  const [result, setResult] = useState<{ key: string; entries?: TimelineEntry[]; error?: string } | null>(null);
  useEffect(() => {
    let live = true;
    apiAdminOrderTimeline(orderId)
      .then(r => { if (live) setResult({ key: `${orderId}:${refreshKey}`, entries: r.data ?? [] }); })
      .catch(e => { if (live) setResult({ key: `${orderId}:${refreshKey}`, error: errText(e, 'Could not load the timeline.') }); });
    return () => { live = false; };
  }, [orderId, refreshKey]);
  // Keep showing the previous list while a refresh loads.
  const entries = result?.entries ?? null;
  const error = result?.key === key ? result.error ?? '' : '';
  if (error) return <p role="alert" className="text-error text-[13px]">{error}</p>;
  if (!entries) return <div className="flex flex-col gap-2"><SkeletonBox height={40} rounded="8px" /><SkeletonBox height={40} rounded="8px" /><SkeletonBox height={40} rounded="8px" /></div>;
  if (!entries.length) return <p className="text-slate text-[13px]">Nothing recorded yet.</p>;
  return (
    <ol className="relative border-s border-bone ms-2 flex flex-col gap-3 text-[13px]">
      {entries.map((e, i) => (
        <li key={`${e.at}-${i}`} className="ms-4">
          <span className={`absolute -start-[5px] mt-1.5 size-2.5 rounded-full ${e.internal ? 'bg-slate' : 'bg-brand-orange'}`} />
          <p className="text-carbon font-medium">{e.title}{e.internal && <span className="ms-2 text-[10.5px] uppercase tracking-[0.06em] text-slate">internal</span>}</p>
          {e.detail && <p className="text-charcoal whitespace-pre-line">{e.detail}</p>}
          <p className="text-[11.5px] text-slate">{new Date(e.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}{e.actor ? ` · ${e.actor}` : ''}</p>
        </li>
      ))}
    </ol>
  );
}

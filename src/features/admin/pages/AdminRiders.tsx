import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { clsx } from 'clsx';
import { Bike, Check, HandCoins, Pencil, Phone, Plus, RefreshCw, Scale, Wallet, X } from 'lucide-react';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useAdminAccess } from '@/hooks/admin/useAdminAccess';
import { AdminPageHeader } from '@/components/comman/ui/AdminPageHeader';
import { Button } from '@/components/comman/ui/Button';
import { Modal } from '@/components/comman/ui/Modal';
import { Input, Select } from '@/components/comman/ui/Input';
import { SkeletonBox } from '@/components/comman/ui/SkeletonBox';
import { useToast } from '@/contexts/ToastContext';
import { subscribeLive } from '@/api/realtime';
import {
  apiApproveRiderEntry, apiCreateRider, apiRejectRiderEntry, apiRiderAdjustment, apiRiderDetail, apiRiderHandover, apiRiderWalletEntries, apiRiders,
  apiUpdateRider, type RiderDetail, type RiderInput, type RiderProfile, type VehicleType, type WalletEntry,
} from '@/api/services/dispatch';
import { RIDER_STATUS_LABEL, telLink } from '@/features/dispatch/dispatchUtils';

const errMsg = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);
const money = (v: number | null | undefined, cur = 'Rs') => `${cur} ${Number(v ?? 0).toLocaleString(undefined, { maximumFractionDigits: 2 })}`;
const VEHICLES: { value: VehicleType; label: string }[] = [
  { value: 'bike', label: 'Motorbike' }, { value: 'car', label: 'Car' }, { value: 'van', label: 'Van' }, { value: 'bicycle', label: 'Bicycle' }, { value: 'other', label: 'Other' },
];
const AVAIL_CLS: Record<string, string> = { available: 'bg-success-bg text-success', busy: 'bg-warning-bg text-warning-text', offline: 'bg-cream text-slate' };
const TYPE_LABEL: Record<string, string> = { cod_collected: 'COD collected', seller_payment: 'Paid to seller', handover: 'Handed in', adjustment: 'Adjustment' };

type Form = RiderInput & { cnic?: string };

/** Riders: profiles, today's work, cash each rider holds, and handovers waiting for approval. */
export function AdminRiders() {
  usePageTitle('Riders');
  const toast = useToast();
  const { can } = useAdminAccess();
  const canManage = can(['riders.manage', 'dispatch.manage']);
  const canApprove = can('accounting.approve');
  const [riders, setRiders] = useState<RiderProfile[] | null>(null);
  const [pending, setPending] = useState<WalletEntry[]>([]);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<{ adminId: string | null; form: Form } | null>(null);
  const [invite, setInvite] = useState<{ link: string; emailSent: boolean } | null>(null);
  const [detail, setDetail] = useState<RiderDetail | null>(null);
  const [cash, setCash] = useState<{ rider: RiderProfile; kind: 'handover' | 'adjustment' } | null>(null);
  const [cashForm, setCashForm] = useState({ amount: '', account: '1010', reference: '', note: '', direction: 'out' as 'in' | 'out' });
  const [rejecting, setRejecting] = useState<WalletEntry | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    apiRiders().then(r => { setRiders(r.data); setError(''); }).catch(e => setError(errMsg(e, 'Could not load riders.')));
    apiRiderWalletEntries({ status: 'pending' }).then(r => setPending(r.data)).catch(() => setPending([]));
  }, []);
  useEffect(() => {
    load();
    const off = subscribeLive(['dispatch'], load);
    return () => off();
  }, [load]);

  const totals = useMemo(() => (riders ?? []).reduce((t, r) => ({ cash: t.cash + (r.balance ?? 0), open: t.open + (r.openJobs ?? 0), online: t.online + (r.active && r.availability !== 'offline' ? 1 : 0) }), { cash: 0, open: 0, online: 0 }), [riders]);

  const openDetail = (r: RiderProfile) => apiRiderDetail(r.adminId).then(d => setDetail(d.data)).catch(e => toast.error(errMsg(e, 'Could not load the rider.')));

  const save = async () => {
    if (!editing) return;
    const f = editing.form;
    if (!f.name?.trim()) { toast.error('Enter the name.'); return; }
    setBusy(true);
    try {
      const body: RiderInput = {
        name: f.name.trim(), phone: f.phone?.trim(), vehicleType: f.vehicleType, vehicleNumber: f.vehicleNumber?.trim(), city: f.city?.trim(), zone: f.zone?.trim(),
        ...(f.cnic?.trim() ? { cnic: f.cnic.trim() } : {}),
      };
      if (editing.adminId) {
        await apiUpdateRider(editing.adminId, { ...body, active: f.active, availability: f.availability });
        toast.success('Rider saved.');
      } else {
        const r = await apiCreateRider({ ...body, email: f.email?.trim() });
        if (r.data.invite) setInvite({ link: `${window.location.origin}/admin/accept-invite/${r.data.invite.inviteToken}`, emailSent: r.data.invite.emailSent });
        toast.success('Rider added.');
      }
      setEditing(null); load();
    } catch (e) { toast.error(errMsg(e, 'Could not save.')); } finally { setBusy(false); }
  };

  const saveCash = async () => {
    if (!cash) return;
    const amount = Number(cashForm.amount);
    if (!(amount > 0)) { toast.error('Enter the amount.'); return; }
    setBusy(true);
    try {
      if (cash.kind === 'handover') await apiRiderHandover({ riderId: cash.rider.adminId, amount, account: cashForm.account, reference: cashForm.reference.trim() || undefined, note: cashForm.note.trim() || undefined });
      else {
        if (!cashForm.note.trim()) { toast.error('Explain the adjustment.'); return; }
        await apiRiderAdjustment({ riderId: cash.rider.adminId, amount, direction: cashForm.direction, note: cashForm.note.trim() });
      }
      toast.success('Recorded. Someone else approves it before it reaches the books.');
      setCash(null); load();
    } catch (e) { toast.error(errMsg(e, 'Could not record it.')); } finally { setBusy(false); }
  };

  const approve = async (e: WalletEntry) => {
    setBusy(true);
    try { await apiApproveRiderEntry(e.id); toast.success('Approved and posted.'); load(); }
    catch (err) { toast.error(errMsg(err, 'Could not approve.')); } finally { setBusy(false); }
  };
  const reject = async () => {
    if (!rejecting) return;
    if (!rejectReason.trim()) { toast.error('Give a reason.'); return; }
    setBusy(true);
    try { await apiRejectRiderEntry(rejecting.id, rejectReason.trim()); toast.success('Rejected.'); setRejecting(null); load(); }
    catch (err) { toast.error(errMsg(err, 'Could not reject.')); } finally { setBusy(false); }
  };

  const newForm = (): Form => ({ name: '', phone: '', email: '', cnic: '', vehicleType: 'bike', vehicleNumber: '', city: '', zone: '' });
  const set = (k: keyof Form, v: unknown) => setEditing(ed => (ed ? { ...ed, form: { ...ed.form, [k]: v } } : ed));

  return (
    <>
      <AdminPageHeader title="Riders" subtitle="Edudeen's own riders: who is out, their jobs and the cash they hold." icon={<Bike size={18} />}
        actions={<div className="flex flex-wrap gap-2">
          <Link to="/admin/dispatch" className="inline-flex items-center gap-1.5 rounded-lg border border-bone px-3 h-8 text-[12.5px] font-semibold text-carbon no-underline hover:bg-cream">Dispatch board</Link>
          <Button size="sm" variant="outline" icon={<RefreshCw size={13} />} onClick={load}>Refresh</Button>
          {canManage && <Button size="sm" icon={<Plus size={13} />} onClick={() => setEditing({ adminId: null, form: newForm() })}>Add rider</Button>}
        </div>} />
      <div className="px-4 sm:px-7 py-5 flex flex-col gap-5">
        {error && <p className="m-0 rounded-lg bg-error-bg text-error px-3 py-2 text-[13px]">{error}</p>}
        {!riders && !error && <SkeletonBox className="h-48 w-full" />}

        {riders && (
          <div className="grid grid-cols-3 gap-3 max-w-xl">
            {([['Riders out now', String(totals.online)], ['Open jobs', String(totals.open)], ['Cash with riders', money(totals.cash)]] as const).map(([k, v]) => (
              <div key={k} className="rounded-xl border border-bone bg-white px-3 py-2.5"><p className="m-0 text-[11.5px] text-slate">{k}</p><p className="m-0 text-[17px] font-bold text-carbon">{v}</p></div>
            ))}
          </div>
        )}

        {pending.length > 0 && (
          <section className="rounded-xl border border-warning-border bg-warning-bg/40">
            <header className="px-4 py-2.5 border-b border-warning-border"><p className="m-0 text-[13.5px] font-bold text-carbon">Waiting for approval ({pending.length})</p>
              <p className="m-0 text-[12px] text-slate">{canApprove ? 'Someone other than the person who recorded it approves. Approval posts the journal.' : 'An accounting approver confirms these.'}</p></header>
            <ul className="m-0 p-0 list-none">
              {pending.map(e => (
                <li key={e.id} className="px-4 py-2.5 border-b border-bone last:border-0 flex flex-wrap items-center gap-3">
                  <span className="flex-1 min-w-0 text-[13px] text-carbon"><b>{e.riderName ?? 'Rider'}</b> · {TYPE_LABEL[e.type]}{e.type === 'adjustment' ? (e.direction === 'in' ? ' (cash over)' : ' (cash short)') : ''} · {money(e.amount, e.currency)}
                    <span className="block text-[12px] text-slate">{e.account ? `Account ${e.account}` : ''}{e.reference ? ` · ${e.reference}` : ''}{e.note ? ` · ${e.note}` : ''} · {new Date(e.createdAt).toLocaleString()}</span></span>
                  {canApprove && <div className="flex gap-1.5"><Button size="xs" icon={<Check size={12} />} disabled={busy} onClick={() => void approve(e)}>Approve</Button><Button size="xs" variant="ghost" icon={<X size={12} />} onClick={() => { setRejecting(e); setRejectReason(''); }}>Reject</Button></div>}
                </li>
              ))}
            </ul>
          </section>
        )}

        {riders && riders.length === 0 && <p className="m-0 text-[13px] text-slate">No riders yet.{canManage ? ' Add one: they get an email to set a password and then sign in on the team sign-in page, which opens the Rider app on their phone.' : ''}</p>}
        {riders && riders.length > 0 && (
          <div className="overflow-x-auto rounded-xl border border-bone bg-white">
            <table className="w-full text-[13px]">
              <thead className="bg-cream/60 text-left text-[11.5px] uppercase tracking-wide text-slate">
                <tr><th className="px-3 py-2">Rider</th><th className="px-3 py-2">Vehicle</th><th className="px-3 py-2">Area</th><th className="px-3 py-2">Status</th><th className="px-3 py-2 text-right">Open</th><th className="px-3 py-2 text-right">Delivered 24h</th><th className="px-3 py-2 text-right">Cash held</th><th className="px-3 py-2" /></tr>
              </thead>
              <tbody>
                {riders.map(r => (
                  <tr key={r.adminId} className={clsx('border-t border-bone', !r.active && 'opacity-60')}>
                    <td className="px-3 py-2"><button type="button" onClick={() => void openDetail(r)} className="bg-transparent border-0 p-0 text-left cursor-pointer font-semibold text-carbon hover:underline">{r.name}</button>
                      <span className="block text-[12px] text-slate">{r.phone ?? ''}{r.accountStatus === 'invited' ? ' · invite not accepted' : ''}</span></td>
                    <td className="px-3 py-2">{VEHICLES.find(v => v.value === r.vehicleType)?.label}{r.vehicleNumber ? ` · ${r.vehicleNumber}` : ''}</td>
                    <td className="px-3 py-2">{[r.city, r.zone].filter(Boolean).join(' · ') || '—'}</td>
                    <td className="px-3 py-2">{r.active ? <span className={clsx('rounded-full px-2 py-0.5 text-[11.5px] font-semibold', AVAIL_CLS[r.availability])}>{r.availability}</span> : <span className="text-slate">Inactive</span>}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{r.openJobs ?? 0}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{r.delivered24h ?? 0}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{money(r.balance)}{(r.pendingHandover ?? 0) > 0 && <span className="block text-[11.5px] text-slate">{money(r.pendingHandover)} pending</span>}</td>
                    <td className="px-3 py-2">
                      <div className="flex justify-end gap-1">
                        {telLink(r.phone) && <a href={telLink(r.phone) ?? undefined} aria-label={`Call ${r.name}`} className="inline-flex size-7 items-center justify-center rounded-md border border-bone text-carbon"><Phone size={13} /></a>}
                        {canManage && <Button size="xs" variant="ghost" icon={<HandCoins size={12} />} onClick={() => { setCash({ rider: r, kind: 'handover' }); setCashForm({ amount: String(Math.max(0, (r.balance ?? 0) - (r.pendingHandover ?? 0)) || ''), account: '1010', reference: '', note: '', direction: 'out' }); }}>Cash in</Button>}
                        {canManage && <Button size="xs" variant="ghost" icon={<Scale size={12} />} onClick={() => { setCash({ rider: r, kind: 'adjustment' }); setCashForm({ amount: '', account: '', reference: '', note: '', direction: 'out' }); }}>Adjust</Button>}
                        {canManage && <Button size="xs" variant="ghost" icon={<Pencil size={12} />} onClick={() => setEditing({ adminId: r.adminId, form: { name: r.name, phone: r.phone ?? '', vehicleType: r.vehicleType, vehicleNumber: r.vehicleNumber ?? '', city: r.city ?? '', zone: r.zone ?? '', cnic: '', active: r.active, availability: r.availability } })}>Edit</Button>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editing && (
        <Modal title={editing.adminId ? 'Edit rider' : 'Add rider'} onClose={() => setEditing(null)} mobileSheet width={560}
          footer={<><Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button><Button onClick={() => void save()} loading={busy}>Save</Button></>}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <Input label="Full name" value={editing.form.name ?? ''} onChange={e => set('name', e.target.value)} maxLength={80} />
            <Input label="Phone" value={editing.form.phone ?? ''} onChange={e => set('phone', e.target.value)} maxLength={20} inputMode="tel" />
            {!editing.adminId && <Input label="Email (for sign-in)" type="email" value={editing.form.email ?? ''} onChange={e => set('email', e.target.value)} />}
            <Input label={editing.adminId ? 'CNIC (leave empty to keep)' : 'CNIC'} value={editing.form.cnic ?? ''} onChange={e => set('cnic', e.target.value)} maxLength={15} placeholder="12345-1234567-1" />
            <Select label="Vehicle" value={editing.form.vehicleType ?? 'bike'} onChange={e => set('vehicleType', e.target.value)}>
              {VEHICLES.map(v => <option key={v.value} value={v.value}>{v.label}</option>)}
            </Select>
            <Input label="Vehicle number" value={editing.form.vehicleNumber ?? ''} onChange={e => set('vehicleNumber', e.target.value)} maxLength={20} />
            <Input label="City" value={editing.form.city ?? ''} onChange={e => set('city', e.target.value)} maxLength={60} />
            <Input label="Zone / area" value={editing.form.zone ?? ''} onChange={e => set('zone', e.target.value)} maxLength={60} />
            {editing.adminId && (
              <>
                <Select label="Availability" value={editing.form.availability ?? 'offline'} onChange={e => set('availability', e.target.value)}>
                  <option value="available">Available</option><option value="busy">Busy</option><option value="offline">Offline</option>
                </Select>
                <label className="flex items-center gap-2 text-[13px] text-charcoal pt-6"><input type="checkbox" checked={editing.form.active !== false} onChange={e => set('active', e.target.checked)} />Active (can get jobs)</label>
              </>
            )}
            {!editing.adminId && <p className="sm:col-span-2 m-0 text-[12px] text-slate">Creates a team account with the Rider role only (the Rider app, nothing else). The CNIC is stored encrypted; only its last digits are shown.</p>}
          </div>
        </Modal>
      )}

      {invite && (
        <Modal title="Rider added" onClose={() => setInvite(null)} mobileSheet footer={<Button onClick={() => setInvite(null)}>Done</Button>}>
          <div className="flex flex-col gap-2 text-[13px]">
            <p className="m-0">{invite.emailSent ? 'An invitation email was sent.' : 'The invitation email could not be sent.'} You can also share this link with the rider (valid for a limited time):</p>
            <input readOnly value={invite.link} className="w-full rounded-lg border border-bone px-3 py-2 text-[12.5px]" onFocus={e => e.currentTarget.select()} />
            <p className="m-0 text-slate">After setting a password they sign in on the team sign-in page and the Rider app opens. They can add it to their home screen.</p>
          </div>
        </Modal>
      )}

      {cash && (
        <Modal title={cash.kind === 'handover' ? `Cash handed in by ${cash.rider.name}` : `Cash adjustment for ${cash.rider.name}`} onClose={() => setCash(null)} mobileSheet
          footer={<><Button variant="ghost" onClick={() => setCash(null)}>Cancel</Button><Button onClick={() => void saveCash()} loading={busy}>Record</Button></>}>
          <div className="flex flex-col gap-3">
            <p className="m-0 text-[12.5px] text-slate">Holds {money(cash.rider.balance)}{(cash.rider.pendingHandover ?? 0) > 0 ? `, ${money(cash.rider.pendingHandover)} already waiting for approval` : ''}.</p>
            {cash.kind === 'adjustment' && (
              <Select label="The rider has" value={cashForm.direction} onChange={e => setCashForm({ ...cashForm, direction: e.target.value as 'in' | 'out' })}>
                <option value="out">Less cash than expected (short)</option>
                <option value="in">More cash than expected (over)</option>
              </Select>
            )}
            <Input label="Amount (Rs)" type="number" min={0} step="1" value={cashForm.amount} onChange={e => setCashForm({ ...cashForm, amount: e.target.value })} />
            {cash.kind === 'handover' && (
              <>
                <Input label="Received into account (code)" value={cashForm.account} onChange={e => setCashForm({ ...cashForm, account: e.target.value })} placeholder="1010 Bank — main" maxLength={6} />
                <Input label="Receipt / deposit slip (optional)" value={cashForm.reference} onChange={e => setCashForm({ ...cashForm, reference: e.target.value })} maxLength={80} />
              </>
            )}
            <Input label={cash.kind === 'adjustment' ? 'Explanation' : 'Note (optional)'} value={cashForm.note} onChange={e => setCashForm({ ...cashForm, note: e.target.value })} maxLength={300} />
            {cash.kind === 'adjustment' && <p className="m-0 text-[12px] text-slate">Cash short posts to Advances to staff (1300) against the rider; cash over to Other income (4800).</p>}
          </div>
        </Modal>
      )}

      {rejecting && (
        <Modal title="Reject" onClose={() => setRejecting(null)} mobileSheet
          footer={<><Button variant="ghost" onClick={() => setRejecting(null)}>Cancel</Button><Button variant="danger" onClick={() => void reject()} loading={busy}>Reject</Button></>}>
          <Input label="Reason" value={rejectReason} onChange={e => setRejectReason(e.target.value)} maxLength={300} />
        </Modal>
      )}

      {detail && (
        <Modal title={detail.rider.name} onClose={() => setDetail(null)} drawer width={560} footer={<Button onClick={() => setDetail(null)}>Close</Button>}>
          <div className="flex flex-col gap-4 text-[13px]">
            <p className="m-0 text-slate">{detail.rider.phone ?? ''}{detail.rider.cnicMasked ? ` · CNIC ${detail.rider.cnicMasked}` : ''} · {VEHICLES.find(v => v.value === detail.rider.vehicleType)?.label}{detail.rider.vehicleNumber ? ` ${detail.rider.vehicleNumber}` : ''}</p>
            <div className="flex gap-3">
              <div className="rounded-lg border border-bone px-3 py-2"><p className="m-0 text-[11.5px] text-slate inline-flex items-center gap-1"><Wallet size={11} />Cash held</p><p className="m-0 font-bold">{money(detail.wallet.balance)}</p></div>
              <div className="rounded-lg border border-bone px-3 py-2"><p className="m-0 text-[11.5px] text-slate">Handover pending</p><p className="m-0 font-bold">{money(detail.wallet.pendingHandover)}</p></div>
            </div>
            <section>
              <p className="m-0 mb-1 font-bold text-carbon">Jobs</p>
              {detail.jobs.length === 0 ? <p className="m-0 text-slate">No jobs yet.</p> : (
                <ul className="m-0 p-0 list-none flex flex-col gap-1">
                  {detail.jobs.slice(0, 30).map(j => (
                    <li key={j.id} className="flex flex-wrap justify-between gap-2 border-b border-bone py-1">
                      <span>#{j.orderNumber} · {RIDER_STATUS_LABEL[j.riderStatus ?? ''] ?? j.riderStatus ?? 'Removed'}{j.codDue > 0 ? ` · COD ${money(j.codDue)}${j.codCollected != null ? ` (took ${money(j.codCollected)})` : ''}` : ''}</span>
                      <span className="text-slate">{j.riderSteps.length ? new Date(j.riderSteps[j.riderSteps.length - 1].at).toLocaleString() : ''}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section>
              <p className="m-0 mb-1 font-bold text-carbon">Daily cash</p>
              {detail.wallet.daily.length === 0 ? <p className="m-0 text-slate">No cash movements yet.</p> : (
                <table className="w-full text-[12.5px]"><thead className="text-slate text-left"><tr><th>Day</th><th className="text-right">Collected</th><th className="text-right">Paid sellers</th><th className="text-right">Handed in</th><th className="text-right">Net</th></tr></thead>
                  <tbody>{detail.wallet.daily.slice(0, 14).map(d => <tr key={d.day} className="border-t border-bone"><td>{d.day}</td><td className="text-right">{money(d.collected)}</td><td className="text-right">{money(d.paidToSellers)}</td><td className="text-right">{money(d.handedOver)}</td><td className="text-right">{money(d.net)}</td></tr>)}</tbody></table>
              )}
            </section>
            <section>
              <p className="m-0 mb-1 font-bold text-carbon">Wallet entries</p>
              <ul className="m-0 p-0 list-none flex flex-col gap-1">
                {detail.wallet.entries.slice(0, 50).map(e => (
                  <li key={e.id} className="flex flex-wrap justify-between gap-2 border-b border-bone py-1">
                    <span>{TYPE_LABEL[e.type]}{e.orderNumber ? ` · #${e.orderNumber}` : ''} · {money(e.amount, e.currency)} · <span className={e.status === 'rejected' ? 'text-error' : e.status === 'pending' ? 'text-warning-text' : 'text-slate'}>{e.status}</span>{e.postingError ? <span className="text-error"> · not posted: {e.postingError}</span> : null}</span>
                    <span className="text-slate">{new Date(e.createdAt).toLocaleString()}</span>
                  </li>
                ))}
              </ul>
            </section>
          </div>
        </Modal>
      )}
    </>
  );
}

import { clsx } from 'clsx';
import { Link } from 'react-router-dom';
import {
  AlertTriangle, BadgeCheck, Bike, Box, CheckCircle2, ClipboardCheck, Copy, Download, ExternalLink, MapPin, PackageCheck, Truck, XCircle,
  type LucideIcon,
} from 'lucide-react';
import { Modal, Button } from '@/components/comman/ui';
import { useToast } from '@/contexts/ToastContext';
import { copyText } from '@/utils/copyText';
import { safeHttpUrl } from '@/utils/safeRedirect';
import { localeDateTime } from '@/utils/localeTime';
import { OrderNextStep, type ProgressInput } from '@/features/buyer/pages/account/orderProgress';
import {
  buildTrackingSteps, hasShipped, trackingFacts,
  type TrackOrderInput, type TrackPackageInput, type TrackStep,
} from '@/features/buyer/pages/account/trackingSteps';

const ICONS: Record<TrackStep['icon'], LucideIcon> = {
  placed: ClipboardCheck, payment: BadgeCheck, packing: Box, shipped: Truck,
  event: MapPin, out: Bike, issue: AlertTriangle, delivered: PackageCheck,
};

const fmtAt = (iso: string | null) => {
  if (!iso) return null;
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? null : localeDateTime(d, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
};

function CopyNumber({ number }: { number: string }) {
  const toast = useToast();
  return (
    <button
      type="button"
      onClick={async () => { if (await copyText(number)) toast.success('Copied'); else toast.error('Could not copy'); }}
      aria-label={`Copy tracking number ${number}`}
      className="inline-flex items-center gap-1 min-h-[44px] px-3 rounded-lg border border-bone bg-white text-[12.5px] font-semibold text-carbon cursor-pointer hover:border-brand-orange"
    >
      <Copy size={13} /> Copy
    </button>
  );
}

/** Carrier, tracking number (+ Copy) and the outside "track on the courier's site" link. */
function TrackingFacts({ pkg }: { pkg: TrackPackageInput }) {
  const f = trackingFacts(pkg.tracking);
  const href = safeHttpUrl(f.href);
  if (!f.self && !f.carrier && !f.number) return null;
  return (
    <div className="rounded-[10px] bg-cream px-3 py-3 flex flex-col gap-2">
      {f.self ? (
        <>
          <p className="text-[13px] font-semibold text-carbon">Delivered by the seller</p>
          {f.note && <p className="text-[12.5px] text-slate break-words">{f.note}</p>}
        </>
      ) : f.carrier && <p className="text-[13px] font-semibold text-carbon">{f.carrier}</p>}
      {f.number && (
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <p className="text-[13px] text-carbon min-w-0">
            <span className="text-slate">Tracking number: </span>
            <span dir="ltr" translate="no" className="font-mono font-bold break-all">{f.number}</span>
          </p>
          <CopyNumber number={f.number} />
        </div>
      )}
      {href && (
        <a
          href={href} target="_blank" rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 min-h-[44px] text-[12.5px] font-bold text-brand-orange no-underline hover:underline"
        >
          Track on the courier's website <ExternalLink size={13} />
        </a>
      )}
    </div>
  );
}

function StepRow({ s, last }: { s: TrackStep; last: boolean }) {
  const Icon = s.state === 'done' && s.icon === 'delivered' ? CheckCircle2 : ICONS[s.icon];
  const when = fmtAt(s.at);
  return (
    <li className="relative flex gap-3 pb-4 last:pb-0" aria-current={s.state === 'active' ? 'step' : undefined}>
      {!last && <span className={clsx('absolute start-[13px] top-7 bottom-0 w-[2px] rounded-full', s.state === 'todo' ? 'bg-bone' : 'bg-success/40')} aria-hidden />}
      <span className={clsx(
        'relative z-10 w-7 h-7 shrink-0 rounded-full flex items-center justify-center',
        s.state === 'done' ? 'bg-success text-white'
          : s.state === 'active' ? 'bg-brand-orange text-white ring-4 ring-brand-pale-orange'
          : s.state === 'bad' ? 'bg-[#fff4dc] text-[#b36200] border border-[#f1d9a3]'
          : 'bg-bone text-slate',
      )}>
        <Icon size={13} />
      </span>
      <div className="min-w-0 flex-1 pt-[2px]">
        <p className={clsx('text-[13px] font-semibold break-words', s.state === 'todo' ? 'text-slate' : s.state === 'bad' ? 'text-[#b36200]' : 'text-carbon')}>{s.label}</p>
        {s.detail && <p className="text-[12.5px] text-slate break-words">{s.detail}</p>}
        {(when || s.source) && (
          <p className="text-[12px] text-slate mt-[1px]">
            {when}{when && s.source ? ' · ' : ''}{s.source}
          </p>
        )}
      </div>
    </li>
  );
}

export interface TrackingTimelineProps {
  order:  TrackOrderInput & { shippingEstimate?: string | null };
  pkg:    TrackPackageInput;
  /** Heading above the timeline ("Package 1 of 2 · Store name"); omit for a single package. */
  title?: string;
}

/** Vertical "Track package" timeline for one package, built from the order's real fields. */
export function TrackingTimeline({ order, pkg, title }: TrackingTimelineProps) {
  const res = buildTrackingSteps(order, pkg);

  if (res.kind === 'cancelled') {
    const when = fmtAt(res.cancelledAt ?? null);
    return (
      <div className="flex flex-col gap-2">
        {title && <p className="text-[13px] font-bold text-carbon">{title}</p>}
        <p className="flex items-start gap-2 text-[13px] text-error" role="status">
          <XCircle size={15} className="mt-[2px] shrink-0" />
          <span>This package was cancelled.{when ? ` ${when}` : ''}</span>
        </p>
      </div>
    );
  }
  if (res.kind === 'digital') {
    return (
      <div className="flex flex-col gap-2">
        {title && <p className="text-[13px] font-bold text-carbon">{title}</p>}
        <p className="flex items-start gap-2 text-[13px] text-carbon">
          <Download size={15} className="mt-[2px] shrink-0 text-brand-orange" />
          <span>Digital items are delivered instantly. Open My Library to download them.</span>
        </p>
        <Link to="/account/downloads" className="text-[12.5px] font-bold text-brand-orange no-underline hover:underline min-h-[44px] inline-flex items-center">Go to My Library</Link>
      </div>
    );
  }

  const nextInput: ProgressInput = {
    orderStatus: order.orderStatus, isPaid: order.isPaid || pkg.packageIsPaid === true, paymentType: order.paymentType,
    paymentStatus: order.paymentStatus, stores: [pkg], shippingEstimate: order.shippingEstimate ?? null,
    pickup: order.pickup === true || order.deliveryType === 'pickup',
  };

  return (
    <div className="flex flex-col gap-3">
      {title && <p className="text-[13px] font-bold text-carbon">{title}</p>}
      {res.shipped ? (
        <>
          <TrackingFacts pkg={pkg} />
          {res.expected && <p className="text-[12.5px] font-semibold text-carbon">{res.expected}</p>}
        </>
      ) : (
        <div>
          <p className="text-[13px] font-semibold text-carbon">Not shipped yet</p>
          <OrderNextStep input={nextInput} />
        </div>
      )}
      <ol className="list-none p-0 m-0" aria-label="Package progress">
        {res.steps.map((s, i) => <StepRow key={s.key} s={s} last={i === res.steps.length - 1} />)}
      </ol>
    </div>
  );
}

export interface TrackablePackage { pkg: TrackPackageInput; /** e.g. "Package 1 of 2 · Store name" (multi-store orders). */ title?: string }

/** Shared "Track package" modal: one timeline per package (multi-store orders show 'Package N of M'). */
export function TrackPackageModal({ order, packages, onClose }: {
  order: TrackOrderInput & { shippingEstimate?: string | null };
  packages: TrackablePackage[];
  onClose: () => void;
}) {
  return (
    <Modal title="Track package" onClose={onClose} mobileSheet fullHeightMobile width={520}
      footer={<Button variant="outline" onClick={onClose}>Close</Button>}>
      <div className="flex flex-col gap-6">
        {packages.map((p, i) => (
          <div key={i} className={clsx(i > 0 && 'pt-5 border-t border-bone')}>
            <TrackingTimeline
              order={order}
              pkg={p.pkg}
              title={p.title}
            />
          </div>
        ))}
      </div>
    </Modal>
  );
}

/** True when a package has shipped (or carries tracking): worth a "Track package" button. */
export const canTrackPackage = (pkg: TrackPackageInput) => hasShipped(pkg) || !!pkg.tracking?.trackingNumber;

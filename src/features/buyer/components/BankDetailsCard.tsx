import { useState, type ReactNode } from 'react';
import { Check, Copy, QrCode, UploadCloud } from 'lucide-react';
import { Input } from '@/components/comman/ui';

/** The platform's bank / wallet details (any of the three bank-transfer APIs return this shape). */
export interface BankDetailsLike {
  payeeName?: string | null;
  bankName: string | null;
  accountTitle: string | null;
  accountNumber: string | null;
  iban: string | null;
  jazzcashNumber: string | null;
  easypaisaNumber: string | null;
  instructions: string | null;
  /** Payment QR (bank app / Raast) uploaded by the Edudeen team in Platform Config. */
  qrImageUrl?: string | null;
}

/** Small copy-to-clipboard button for account numbers and amounts. */
export function CopyButton({ value, label }: { value: string; label: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      aria-label={`Copy ${label}`}
      title={`Copy ${label}`}
      className="inline-flex items-center justify-center w-6 h-6 rounded-[6px] text-slate hover:text-carbon hover:bg-bone/60 transition-colors flex-shrink-0"
      onClick={() => {
        void navigator.clipboard?.writeText(value.replace(/\s+/g, '')).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); }).catch(() => undefined);
      }}
    >
      {done ? <Check size={13} className="text-emerald-600" /> : <Copy size={13} />}
    </button>
  );
}

/** The Edudeen payment QR with a one-line "how". */
export function PaymentQr({ url, compact = false }: { url: string; compact?: boolean }) {
  return (
    <div className="flex items-center gap-3 rounded-[10px] bg-white border border-bone p-3">
      <img src={url} alt="Edudeen payment QR code" className={`${compact ? 'w-24 h-24' : 'w-32 h-32 sm:w-36 sm:h-36'} object-contain flex-shrink-0 rounded-[6px]`} />
      <div className="min-w-0">
        <p className="flex items-center gap-1.5 text-[13px] font-semibold text-carbon"><QrCode size={14} /> Scan to pay</p>
        <p className="text-[12px] text-slate mt-1 leading-snug">Open your bank app (or JazzCash / Easypaisa), choose <strong>Scan QR</strong>, enter the exact amount and pay. Then upload the receipt below.</p>
      </div>
    </div>
  );
}

/**
 * Amount to transfer + the Edudeen account to pay into. Shared by the checkout bank-transfer step and
 * the Edudeen Premium purchase so both always show the same details the same way.
 */
export function BankDetailsCard({ bankDetails, amountText, note }: { bankDetails: BankDetailsLike; amountText: string; note?: ReactNode }) {
  const rows: [string, string | null | undefined, boolean][] = [
    ['Pay to', bankDetails.payeeName, false],
    ['Bank', bankDetails.bankName, false],
    ['Account Title', bankDetails.accountTitle, false],
    ['Account Number', bankDetails.accountNumber, true],
    ['IBAN', bankDetails.iban, true],
    ['JazzCash', bankDetails.jazzcashNumber, true],
    ['Easypaisa', bankDetails.easypaisaNumber, true],
  ];
  const amountDigits = amountText.replace(/[^\d.]/g, '');
  return (
    <div className="rounded-[10px] border border-bone bg-cream px-4 py-3 flex flex-col gap-2">
      <div className="flex justify-between items-center gap-2">
        <span className="text-[12px] text-slate">Amount to transfer</span>
        <span className="flex items-center gap-1">
          <span className="text-[18px] font-bold text-brand-deep-orange">{amountText}</span>
          {amountDigits && <CopyButton value={amountDigits} label="amount" />}
        </span>
      </div>
      {note}
      {bankDetails.qrImageUrl && <PaymentQr url={bankDetails.qrImageUrl} />}
      <div className="h-px bg-bone my-1" />
      {bankDetails.qrImageUrl && <p className="text-[11px] text-slate -mb-0.5">Or transfer to this account:</p>}
      {rows.filter(([, v]) => v).map(([label, value, copy]) => (
        <div key={label} className="flex justify-between items-center gap-3 text-[12px]">
          <span className="text-slate flex-shrink-0">{label}</span>
          <span className="flex items-center gap-1 min-w-0">
            <span className="font-medium text-carbon text-end font-mono break-all">{value}</span>
            {copy && value && <CopyButton value={value} label={label} />}
          </span>
        </div>
      ))}
      {bankDetails.instructions && <p className="text-[11px] text-slate mt-1">{bankDetails.instructions}</p>}
    </div>
  );
}

/** Receipt image picker + optional reference / sender name, shared by checkout and Premium purchases. */
export function ProofFields({
  file, onFile, transactionReference, onTransactionReference, senderName, onSenderName,
}: {
  file: File | null; onFile: (f: File | null) => void;
  transactionReference: string; onTransactionReference: (v: string) => void;
  senderName: string; onSenderName: (v: string) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div>
        <label className="block text-[12px] font-medium text-charcoal mb-1.5">Payment proof (screenshot or receipt photo)</label>
        <label className="flex items-center gap-2 border border-dashed border-bone rounded-[8px] px-3 py-3 cursor-pointer hover:border-brand-orange/50 transition-colors">
          <UploadCloud size={16} className="text-slate flex-shrink-0" />
          <span className="text-[12px] text-slate truncate">{file ? file.name : 'Choose an image…'}</span>
          <input type="file" accept="image/*" className="hidden" onChange={(e) => onFile(e.target.files?.[0] ?? null)} />
        </label>
      </div>
      <Input label="Transaction reference (optional)" value={transactionReference} onChange={(e) => onTransactionReference(e.target.value)} placeholder="TXN123456789" />
      <Input label="Sender name (optional, if different from your account)" value={senderName} onChange={(e) => onSenderName(e.target.value)} />
    </div>
  );
}

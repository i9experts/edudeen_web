import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Printer, Send, Smartphone } from 'lucide-react';
import { Badge, Button, Textarea } from '@/components/comman/ui';
import { localeDate, localeDateTime } from '@/utils/localeTime';
import {
  AR_STATUS_COLOR, AR_STATUS_LABEL, money,
  type ArHistory, type ArMessage, type ArQuote, type ArStats, type ArStatus,
} from '@/api/services/ar';

export function ArStatusBadge({ status }: { status: ArStatus }) {
  return <Badge color={AR_STATUS_COLOR[status] ?? 'gray'}>{AR_STATUS_LABEL[status] ?? status}</Badge>;
}

export function Section({ title, children, actions }: { title: string; children: React.ReactNode; actions?: React.ReactNode }) {
  return (
    <section className="rounded-xl border border-bone bg-white p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3 mb-3">
        <h2 className="m-0 text-[15px] font-bold text-carbon">{title}</h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

/** The quote as the seller sees it: lines, total, how it is paid, validity. */
export function QuoteTable({ quote }: { quote: ArQuote }) {
  const adv = quote.advancePercent;
  return (
    <div className="flex flex-col gap-2">
      <table className="w-full text-[13px] border-collapse">
        <thead>
          <tr className="text-slate text-start">
            <th className="text-start font-medium py-1.5">Item</th>
            <th className="text-end font-medium py-1.5 w-16">Qty</th>
            <th className="text-end font-medium py-1.5 w-28">Price</th>
            <th className="text-end font-medium py-1.5 w-28">Amount</th>
          </tr>
        </thead>
        <tbody>
          {quote.lines.map((l, i) => (
            <tr key={i} className="border-t border-bone">
              <td className="py-2 pe-2 text-charcoal">{l.label}</td>
              <td className="py-2 text-end tabular-nums">{l.qty}</td>
              <td className="py-2 text-end tabular-nums">{money(l.unitPrice, quote.currency)}</td>
              <td className="py-2 text-end tabular-nums">{money(l.qty * l.unitPrice, quote.currency)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-carbon">
            <td colSpan={3} className="py-2 font-bold text-carbon">Total</td>
            <td className="py-2 text-end font-bold text-carbon tabular-nums">{money(quote.total, quote.currency)}</td>
          </tr>
        </tfoot>
      </table>
      <p className="m-0 text-[12.5px] text-slate">
        {quote.total <= 0 ? 'No charge.' : adv ? `${adv}% advance to start, the rest after you approve the finished AR.` : 'Paid in full before production starts.'}
        {' '}Valid until {localeDate(new Date(quote.validUntil), { dateStyle: 'medium' })}.
      </p>
      {quote.note && <p className="m-0 text-[13px] text-charcoal whitespace-pre-wrap rounded-lg bg-cream px-3 py-2">{quote.note}</p>}
    </div>
  );
}

export function ArTimeline({ history }: { history: ArHistory[] }) {
  if (!history.length) return null;
  return (
    <ol className="m-0 ps-0 list-none flex flex-col gap-2">
      {[...history].reverse().map((h, i) => (
        <li key={i} className="flex gap-3 text-[12.5px]">
          <span className="mt-1.5 size-2 rounded-full bg-brand-royal shrink-0" aria-hidden />
          <span className="min-w-0">
            <span className="font-semibold text-charcoal">{h.status === 'payment' ? 'Payment' : AR_STATUS_LABEL[h.status as ArStatus] ?? h.status}</span>
            {h.note && <span className="text-slate"> · {h.note}</span>}
            <span className="block text-slate">{localeDateTime(new Date(h.at))}</span>
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Conversation between the seller and Edudeen about one AR project. `me` decides which side is on the right. */
export function ArThread({ messages, me, onSend, placeholder }: {
  messages: ArMessage[]; me: 'seller' | 'admin'; onSend: (body: string) => Promise<void>; placeholder: string;
}) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const send = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    try { await onSend(text.trim()); setText(''); } finally { setBusy(false); }
  };
  return (
    <div className="flex flex-col gap-3">
      {messages.length === 0 && <p className="m-0 text-[13px] text-slate">No messages yet.</p>}
      <ul className="m-0 p-0 list-none flex flex-col gap-2 max-h-[420px] overflow-auto">
        {messages.map(m => {
          const mine = m.from === me;
          return (
            <li key={m.id} className={mine ? 'self-end max-w-[85%]' : 'self-start max-w-[85%]'}>
              <div className={mine ? 'rounded-xl rounded-ee-sm bg-brand-royal text-white px-3 py-2 text-[13px] whitespace-pre-wrap' : 'rounded-xl rounded-es-sm bg-cream text-charcoal px-3 py-2 text-[13px] whitespace-pre-wrap'}>
                {m.body}
              </div>
              <div className={`text-[11px] text-slate mt-0.5 ${mine ? 'text-end' : ''}`}>{m.authorName} · {localeDateTime(new Date(m.at))}</div>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-col gap-2">
        <Textarea aria-label="Message" rows={3} value={text} onChange={e => setText(e.target.value)} placeholder={placeholder} maxLength={4000} />
        <div className="flex justify-end">
          <Button size="sm" icon={<Send size={13} />} loading={busy} disabled={!text.trim()} onClick={() => { void send(); }}>Send</Button>
        </div>
      </div>
    </div>
  );
}

function download(name: string, href: string) {
  const a = document.createElement('a');
  a.href = href; a.download = name;
  document.body.append(a); a.click(); a.remove();
}

/**
 * Everything the publisher needs to print: the book's QR code as PNG (print quality) and SVG, and a one-page
 * placement guide (print or save as PDF from the browser).
 */
export function ArQrPack({ url, title, code, storeName }: { url: string; title: string; code: string; storeName?: string }) {
  const [png, setPng] = useState('');
  useEffect(() => {
    let live = true;
    QRCode.toDataURL(url, { margin: 2, width: 360, errorCorrectionLevel: 'M' }).then(d => { if (live) setPng(d); }).catch(() => undefined);
    return () => { live = false; };
  }, [url]);

  const pngHiRes = async () => download(`edudeen-ar-${code}.png`, await QRCode.toDataURL(url, { margin: 2, width: 1800, errorCorrectionLevel: 'M' }));
  const svg = async () => {
    const s = await QRCode.toString(url, { type: 'svg', margin: 2, errorCorrectionLevel: 'M' });
    download(`edudeen-ar-${code}.svg`, URL.createObjectURL(new Blob([s], { type: 'image/svg+xml' })));
  };
  const guide = async () => {
    const qr = await QRCode.toDataURL(url, { margin: 2, width: 900, errorCorrectionLevel: 'M' });
    const w = window.open('', '_blank', 'width=900,height=1100');
    if (!w) return;
    const esc = (v: string) => v.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] as string));
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>AR QR code: ${esc(title)}</title>
<style>body{font:14px/1.5 system-ui,Arial,sans-serif;color:#0B1F44;max-width:720px;margin:32px auto;padding:0 24px}
h1{font-size:22px;margin:0 0 4px}.muted{color:#475569}.box{display:flex;gap:28px;align-items:center;border:2px dashed #94A3B8;border-radius:14px;padding:20px;margin:22px 0}
.box img{width:180px;height:180px}.cta{font-size:18px;font-weight:700;margin:0 0 6px}ol li{margin:6px 0}@media print{button{display:none}}</style></head><body>
<h1>${esc(title)}: AR QR code</h1><p class="muted">${storeName ? esc(storeName) + ' · ' : ''}Code ${esc(code)} · ${esc(url)}</p>
<div class="box"><img src="${qr}" alt="QR code"><div><p class="cta">Scan to see this book come alive!</p><p class="muted" style="margin:0">Open your phone camera, scan the code, then point the camera at the pages.<br>کیمرہ کھولیں، کوڈ اسکین کریں اور کتاب کے صفحوں پر کیمرہ رکھیں۔</p></div></div>
<h2 style="font-size:16px">Where to print it</h2><ol>
<li>Print the box above (or the QR code alone) inside the front cover or on the first page, so readers find it before the AR pages.</li>
<li>Print the QR code at least <b>2.5 cm × 2.5 cm</b>, in black on white, with a white border around it. Do not stretch it.</li>
<li>Optional: add a small "AR" icon on each page that has AR, so readers know where to point the camera.</li>
<li>Do not change the AR pages' pictures after Edudeen built the AR: the phone recognises the page by its picture. If the artwork changes, ask Edudeen to update the AR.</li>
<li>Print a test copy, scan it with an Android phone and an iPhone, then send the book to print.</li></ol>
<button onclick="print()" style="padding:10px 18px;font:inherit;font-weight:700;border-radius:8px;border:0;background:#1E3A8A;color:#fff;cursor:pointer">Print or save as PDF</button>
</body></html>`);
    w.document.close();
  };

  return (
    <div className="flex flex-col sm:flex-row gap-4 items-start">
      {png ? <img src={png} alt={`QR code for ${title}`} className="size-[150px] rounded-lg border border-bone" /> : <div className="size-[150px] rounded-lg bg-cream" />}
      <div className="flex flex-col gap-2 min-w-0">
        <p className="m-0 text-[13px] text-charcoal">Readers scan this code, then point the camera at your pages. One code works for the whole book.</p>
        <a href={url} target="_blank" rel="noreferrer" className="text-[12.5px] text-brand-royal font-semibold break-all">{url}</a>
        <div className="flex flex-wrap gap-2 mt-1">
          <Button size="sm" variant="outline" icon={<Download size={13} />} onClick={() => { void pngHiRes(); }}>PNG (print)</Button>
          <Button size="sm" variant="outline" icon={<Download size={13} />} onClick={() => { void svg(); }}>SVG</Button>
          <Button size="sm" variant="outline" icon={<Printer size={13} />} onClick={() => { void guide(); }}>Placement guide (PDF)</Button>
        </div>
      </div>
    </div>
  );
}

/** A QR code that opens the phone preview (for review before going live). */
export function PreviewQr({ url, note }: { url: string; note: string }) {
  const [png, setPng] = useState('');
  useEffect(() => {
    let live = true;
    QRCode.toDataURL(url, { margin: 1, width: 280 }).then(d => { if (live) setPng(d); }).catch(() => undefined);
    return () => { live = false; };
  }, [url]);
  return (
    <div className="flex gap-4 items-center rounded-xl border border-info-bg bg-info-bg/40 p-3">
      {png ? <img src={png} alt="Preview QR code" className="size-[120px] rounded-md bg-white" /> : <div className="size-[120px] rounded-md bg-white" />}
      <div className="min-w-0 flex flex-col gap-1.5 text-[13px]">
        <span className="flex items-center gap-1.5 font-semibold text-carbon"><Smartphone size={14} />Check it on your phone</span>
        <span className="text-slate">{note}</span>
        <a href={url} target="_blank" rel="noreferrer" className="font-semibold text-brand-royal">Open the preview</a>
      </div>
    </div>
  );
}

const DEVICE_LABEL: Record<string, string> = { android: 'Android', iphone: 'iPhone', ipad: 'iPad', desktop: 'Computer', other: 'Other' };

function BarList({ rows, empty }: { rows: { label: string; count: number }[]; empty: string }) {
  const max = Math.max(1, ...rows.map(r => r.count));
  if (!rows.length) return <p className="m-0 text-[12.5px] text-slate">{empty}</p>;
  return (
    <ul className="m-0 p-0 list-none flex flex-col gap-1.5">
      {rows.map(r => (
        <li key={r.label} className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-3 text-[12.5px]">
          <span className="truncate text-charcoal">{r.label}</span>
          <span className="tabular-nums text-carbon font-semibold">{r.count.toLocaleString()}</span>
          <span className="col-span-2 h-1.5 rounded-full bg-cream overflow-hidden" aria-hidden>
            <span className="block h-full rounded-full bg-brand-royal" style={{ width: `${(r.count / max) * 100}%` }} />
          </span>
        </li>
      ))}
    </ul>
  );
}

export function ArStatsPanel({ load }: { load: (days: number) => Promise<ArStats> }) {
  const [days, setDays] = useState(30);
  const [stats, setStats] = useState<ArStats | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let live = true;
    load(days).then(s => { if (live) { setStats(s); setError(''); } }).catch(e => { if (live) setError(e instanceof Error ? e.message : 'Could not load scans'); });
    return () => { live = false; };
  }, [days, load]);
  if (error) return <p className="m-0 text-[13px] text-error">{error}</p>;
  if (!stats) return <div className="h-40 rounded-xl bg-cream animate-pulse" />;
  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2 flex-wrap">
        {[7, 30, 90].map(d => (
          <button key={d} type="button" onClick={() => setDays(d)} aria-pressed={days === d}
            className={`rounded-full border px-3 py-1 text-[12.5px] font-semibold cursor-pointer ${days === d ? 'bg-carbon text-white border-carbon' : 'bg-white text-charcoal border-bone'}`}>
            Last {d} days
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-xl border border-bone p-3"><div className="text-[22px] font-bold text-carbon tabular-nums">{stats.totals.opens.toLocaleString()}</div><div className="text-[12px] text-slate">Times the AR was opened</div></div>
        <div className="rounded-xl border border-bone p-3"><div className="text-[22px] font-bold text-carbon tabular-nums">{stats.totals.pages.toLocaleString()}</div><div className="text-[12px] text-slate">Pages brought to life</div></div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div><h3 className="m-0 mb-2 text-[13px] font-semibold text-carbon">Most scanned pages</h3><BarList rows={stats.byPage.map(p => ({ label: p.name, count: p.count }))} empty="No pages scanned yet." /></div>
        <div><h3 className="m-0 mb-2 text-[13px] font-semibold text-carbon">Cities</h3><BarList rows={stats.byCity.map(c => ({ label: c.city === 'Unknown' ? 'Unknown' : `${c.city}${c.country ? `, ${c.country}` : ''}`, count: c.count }))} empty="No scans yet." /></div>
        <div><h3 className="m-0 mb-2 text-[13px] font-semibold text-carbon">Phones</h3><BarList rows={stats.byDevice.map(d => ({ label: DEVICE_LABEL[d.device] ?? d.device, count: d.count }))} empty="No scans yet." /></div>
      </div>
    </div>
  );
}


import { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Download, Search, Send, Share2 } from 'lucide-react';
import { clsx } from 'clsx';
import { useStoreWorkspace } from '@/components/layouts/StoreLayout';
import { SkeletonBox } from '@/components/comman/ui';
import { useToast } from '@/contexts/ToastContext';
import { useInventorySearch } from '@/hooks/seller/useInventorySearch';
import { getMainAppUrl } from '@/utils/storefrontUrl';
import { INPUT_CLS } from './marketingShared';
import { facebookShareUrl, isShareableProduct, shareMessage, telegramShareUrl, whatsappShareUrl, withUtm, type ShareLang } from './shareLinks';

async function copyText(text: string): Promise<boolean> {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* fall through */ }
  try {
    const ta = document.createElement('textarea');
    ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch { return false; }
}

const BTN = 'inline-flex items-center justify-center gap-2 rounded-full border px-4 text-[13px] font-semibold cursor-pointer no-underline transition-colors';
const BTN_LIGHT = `${BTN} border-bone bg-white text-carbon hover:bg-[#f3f6f9]`;

/** Share & promote: link + utm-tagged channel buttons + ready message + QR for the seller's store or one live product. */
export function ShareTab() {
  const { store, storeId } = useStoreWorkspace();
  const toast = useToast();
  const [target, setTarget] = useState<'store' | 'product'>('store');
  const [picked, setPicked] = useState<{ name: string; slug: string } | null>(null);
  const [lang, setLang] = useState<ShareLang>('en');
  const [customRaw, setCustom] = useState<{ ctx: string; text: string } | null>(null);
  const [copied, setCopied] = useState<'link' | 'message' | 'instagram' | null>(null);
  const [qrState, setQrState] = useState<{ url: string; data: string } | null>(null);

  const search = useInventorySearch(storeId, { status: 'active', limit: 20, enabled: target === 'product' });
  const shareable = useMemo(() => search.products.filter(isShareableProduct), [search.products]);

  const storeSlug = store?.slug ?? '';
  const path = target === 'store' ? (storeSlug ? `/shop/${storeSlug}` : '') : picked ? `/product/${picked.slug}` : '';
  const baseUrl = path ? getMainAppUrl(path) : '';
  const itemName = target === 'product' ? picked?.name ?? '' : '';
  const storeName = store?.name ?? '';

  const waUrl = baseUrl ? withUtm(baseUrl, 'whatsapp') : '';
  const autoMessage = baseUrl ? shareMessage({ lang, storeName, item: itemName, url: waUrl }) : '';
  // Text typed by hand is kept until the target or language changes.
  const ctx = `|${lang}`;
  const custom = customRaw && customRaw.ctx === ctx ? customRaw.text : null;
  const message = custom ?? autoMessage;

  // QR (printed flyers / class boards). The library is only loaded once a link exists.
  const qrUrl = baseUrl ? withUtm(baseUrl, 'qr') : '';
  const qr = qrState && qrState.url === qrUrl ? qrState.data : null;
  useEffect(() => {
    let cancelled = false;
    if (!qrUrl) return;
    import('qrcode')
      .then(m => m.default.toDataURL(qrUrl, { margin: 2, width: 240, errorCorrectionLevel: 'M', color: { dark: '#141413', light: '#ffffff' } }))
      .then(u => { if (!cancelled) setQrState({ url: qrUrl, data: u }); })
      .catch(() => { /* the card keeps showing its placeholder */ });
    return () => { cancelled = true; };
  }, [qrUrl]);

  const flash = (k: 'link' | 'message' | 'instagram') => { setCopied(k); setTimeout(() => setCopied(c => (c === k ? null : c)), 1600); };
  const doCopy = async (text: string, k: 'link' | 'message' | 'instagram', okMsg: string) => {
    if (await copyText(text)) { flash(k); toast.success(okMsg); } else toast.error('Could not copy. Select the text and copy it by hand.');
  };
  const downloadQr = async () => {
    try {
      const m = await import('qrcode');
      const big = await m.default.toDataURL(qrUrl, { margin: 2, width: 1024, errorCorrectionLevel: 'M', color: { dark: '#141413', light: '#ffffff' } });
      const a = document.createElement('a');
      a.href = big; a.download = `${(target === 'store' ? storeSlug : picked?.slug) || 'edudeen'}-qr.png`;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
    } catch { toast.error('Could not create the QR image.'); }
  };
  const nativeShare = typeof navigator !== 'undefined' && typeof navigator.share === 'function';
  const doNativeShare = async () => {
    try { await navigator.share({ title: storeName || 'Edudeen', text: shareMessage({ lang, storeName, item: itemName, url: '' }), url: withUtm(baseUrl, 'whatsapp') }); } catch { /* cancelled */ }
  };

  const storeMissing = target === 'store' && !storeSlug;
  const textOnly = shareMessage({ lang, storeName, item: itemName, url: '' });

  return (
    <div className="flex flex-col gap-5 max-w-[900px]">
      <section className="rounded-2xl border border-bone bg-white p-4 sm:p-5">
        <h2 className="text-[16px] font-bold text-carbon m-0">What do you want to share?</h2>
        <p className="text-[13px] text-slate mt-1 mb-3">Your link, a ready message and a QR code. Visits that come from these links show up in Analytics as "Social" or "External".</p>
        <div className="inline-flex rounded-full border border-bone p-1 bg-[#f6f8fa]" role="group" aria-label="Share target">
          {([['store', 'My store'], ['product', 'One product']] as const).map(([v, label]) => (
            <button key={v} type="button" aria-pressed={target === v} onClick={() => setTarget(v)}
              style={{ minHeight: 44 }}
              className={clsx('rounded-full px-5 text-[13px] font-semibold border-0 cursor-pointer transition-colors', target === v ? 'bg-carbon text-white' : 'bg-transparent text-graphite')}>{label}</button>
          ))}
        </div>

        {target === 'product' && (
          <div className="mt-4">
            <label htmlFor="share-product-search" className="block text-[12px] font-semibold text-graphite mb-1.5">Pick a live product</label>
            <div className="relative">
              <Search size={15} className="absolute start-3 top-1/2 -translate-y-1/2 text-slate pointer-events-none" aria-hidden />
              <input id="share-product-search" type="search" value={search.query} onChange={e => search.setQuery(e.target.value)} placeholder="Search by name or SKU" className={clsx(INPUT_CLS, 'ps-9')} style={{ minHeight: 44 }} />
            </div>
            <div className="mt-2 max-h-[260px] overflow-y-auto rounded-xl border border-bone divide-y divide-bone" aria-live="polite">
              {search.loading && shareable.length === 0 ? (
                <div className="p-3 flex flex-col gap-2"><SkeletonBox height={36} /><SkeletonBox height={36} /></div>
              ) : search.error ? (
                <div className="p-3 text-[13px] text-error flex items-center justify-between gap-3">{search.error}<button type="button" onClick={search.retry} className="text-brand-royal font-semibold bg-transparent border-0 cursor-pointer underline">Try again</button></div>
              ) : shareable.length === 0 ? (
                <p className="p-3 m-0 text-[13px] text-slate">{search.searching ? 'No live product matches.' : 'You have no live products yet. A link works once a product is live.'}</p>
              ) : shareable.map(p => (
                <button key={p.productId} type="button" onClick={() => setPicked({ name: p.name, slug: String(p.slug) })} aria-pressed={picked?.slug === p.slug}
                  style={{ minHeight: 44 }}
                  className={clsx('w-full flex items-center gap-3 px-3 py-2 text-start border-0 cursor-pointer', picked?.slug === p.slug ? 'bg-[#eaf2f8]' : 'bg-white hover:bg-[#f6f8fa]')}>
                  <span className="size-9 shrink-0 rounded-md bg-[#eef1f4] overflow-hidden">{p.image && <img src={p.image} alt="" className="w-full h-full object-cover" />}</span>
                  <span className="min-w-0 flex-1 text-[13px] font-medium text-carbon line-clamp-2">{p.name}</span>
                  {picked?.slug === p.slug && <Check size={16} className="text-brand-royal shrink-0" aria-hidden />}
                </button>
              ))}
            </div>
          </div>
        )}
      </section>

      {!baseUrl ? (
        <p className="rounded-2xl border border-dashed border-bone bg-white p-5 text-[13px] text-slate m-0">
          {storeMissing ? 'Your store link is not ready yet. Finish your store setup first.' : 'Pick a product to get its link.'}
        </p>
      ) : (
        <>
          <section className="rounded-2xl border border-bone bg-white p-4 sm:p-5">
            <h3 className="text-[15px] font-bold text-carbon m-0 mb-2">Your link</h3>
            <div className="flex flex-col sm:flex-row gap-2">
              <input readOnly aria-label="Your link" value={baseUrl} onFocus={e => e.currentTarget.select()} className={clsx(INPUT_CLS, 'flex-1')} style={{ minHeight: 44 }} />
              <button type="button" onClick={() => doCopy(baseUrl, 'link', 'Link copied')} style={{ minHeight: 44 }} className={BTN_LIGHT}>
                {copied === 'link' ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}{copied === 'link' ? 'Copied' : 'Copy link'}
              </button>
            </div>

            <h3 className="text-[15px] font-bold text-carbon mt-5 mb-2">Share on</h3>
            <div className="flex flex-wrap gap-2">
              <a href={whatsappShareUrl(message)} target="_blank" rel="noopener noreferrer" style={{ minHeight: 44 }} className={`${BTN} border-[#1fa855] bg-[#25d366] text-white`}><Send size={15} aria-hidden />WhatsApp</a>
              <a href={facebookShareUrl(withUtm(baseUrl, 'facebook'))} target="_blank" rel="noopener noreferrer" style={{ minHeight: 44 }} className={`${BTN} border-[#1565c0] bg-[#1877f2] text-white`}>Facebook</a>
              <a href={telegramShareUrl(withUtm(baseUrl, 'telegram'), textOnly)} target="_blank" rel="noopener noreferrer" style={{ minHeight: 44 }} className={`${BTN} border-[#1d8bc4] bg-[#2aabee] text-white`}>Telegram</a>
              <button type="button" onClick={() => doCopy(withUtm(baseUrl, 'instagram'), 'instagram', 'Link copied. Paste it in your Instagram bio or story.')} style={{ minHeight: 44 }} className={BTN_LIGHT}>
                {copied === 'instagram' ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}Instagram (copy link)
              </button>
              {nativeShare && <button type="button" onClick={doNativeShare} style={{ minHeight: 44 }} className={BTN_LIGHT}><Share2 size={15} aria-hidden />More apps</button>}
            </div>
            <p className="text-[12px] text-slate mt-2 mb-0">Each button adds a small tag to the link, so Analytics can tell where visits came from.</p>
          </section>

          <section className="rounded-2xl border border-bone bg-white p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3 mb-2">
              <h3 className="text-[15px] font-bold text-carbon m-0">Message</h3>
              <div className="inline-flex rounded-full border border-bone p-0.5 bg-[#f6f8fa]" role="group" aria-label="Message language">
                {([['en', 'English'], ['ur', 'اردو']] as const).map(([v, label]) => (
                  <button key={v} type="button" aria-pressed={lang === v} onClick={() => setLang(v)} style={{ minHeight: 44 }}
                    className={clsx('rounded-full px-4 text-[13px] font-semibold border-0 cursor-pointer', lang === v ? 'bg-carbon text-white' : 'bg-transparent text-graphite')}>{label}</button>
                ))}
              </div>
            </div>
            <textarea aria-label="Message" rows={5} dir="auto" value={message} onChange={e => setCustom({ ctx, text: e.target.value })} className={clsx(INPUT_CLS, 'leading-relaxed')} />
            <div className="flex flex-wrap gap-2 mt-2">
              <button type="button" onClick={() => doCopy(message, 'message', 'Message copied')} style={{ minHeight: 44 }} className={BTN_LIGHT}>
                {copied === 'message' ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}{copied === 'message' ? 'Copied' : 'Copy message'}
              </button>
              {custom !== null && <button type="button" onClick={() => setCustom(null)} style={{ minHeight: 44 }} className={BTN_LIGHT}>Reset text</button>}
            </div>
          </section>

          <section className="rounded-2xl border border-bone bg-white p-4 sm:p-5">
            <h3 className="text-[15px] font-bold text-carbon m-0 mb-1">QR code</h3>
            <p className="text-[13px] text-slate mt-0 mb-3">Print it on a flyer, a class notice board or a school bag tag. Scanning it opens this link.</p>
            <div className="flex flex-wrap items-center gap-4">
              <div className="size-[160px] rounded-xl border border-bone bg-white flex items-center justify-center overflow-hidden">
                {qr ? <img src={qr} alt="QR code for your link" className="w-full h-full" /> : <SkeletonBox height={160} />}
              </div>
              <button type="button" onClick={downloadQr} disabled={!qr} style={{ minHeight: 44 }} className={clsx(BTN_LIGHT, !qr && 'opacity-50 cursor-not-allowed')}><Download size={15} aria-hidden />Download QR (PNG)</button>
            </div>
          </section>
        </>
      )}
    </div>
  );
}

import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Check } from 'lucide-react';
import { clsx } from 'clsx';
import { useStoreWorkspace } from '@/components/layouts/StoreLayout';

interface KitStep { id: string; title: string; why: string; tips: string[]; action: { label: string; to: (storeId: string) => string } }

const STEPS: KitStep[] = [
  {
    id: 'ready', title: 'Get your store ready to be shared',
    why: 'Parents and teachers open your link and decide in a few seconds. A clear store looks trustworthy.',
    tips: [
      'Add a logo, a banner and two lines about who you are and what grades or subjects you cover.',
      'Have at least 3 live products, so the store does not look empty.',
      'Use clear cover photos and put the class range in every title, for example "Class 5 Maths Worksheets".',
    ],
    action: { label: 'Open Customize Store', to: id => `/store/${id}/storebuilder` },
  },
  {
    id: 'share', title: 'Share your store link where your buyers already are',
    why: 'Most first sales come from people who already know you.',
    tips: [
      'Post the link in your school, tuition and parent WhatsApp groups, but only where sharing is allowed. One clear message is enough.',
      'Put the link in your WhatsApp status, Instagram bio and Facebook page.',
      'Share a single product link (not only the store) when you talk about a specific class or exam.',
    ],
    action: { label: 'Get my links and message', to: id => `/store/${id}/marketing?group=social&tab=share` },
  },
  {
    id: 'qr', title: 'Print your QR code',
    why: 'A QR code turns a printed page into a shop. It works for people who do not type links.',
    tips: [
      'Add it to flyers, worksheets you give out for free, class notice boards and your visiting card.',
      'Ask the school before you put anything on its walls or send it home.',
      'Test it with your own phone before you print many copies.',
    ],
    action: { label: 'Download my QR code', to: id => `/store/${id}/marketing?group=social&tab=share` },
  },
  {
    id: 'offer', title: 'Give people a reason to buy now',
    why: 'A small, clear offer helps a first-time buyer decide.',
    tips: [
      'Create a coupon for the first order, or a short sale on one product.',
      'Say when the offer ends. A real deadline works better than "limited time".',
      'Keep the discount below what you can afford, because it comes out of your price.',
    ],
    action: { label: 'Create a coupon', to: id => `/store/${id}/marketing?group=promotions&tab=coupons` },
  },
  {
    id: 'post', title: 'Post about new resources',
    why: 'A short post each time you publish keeps your followers coming back.',
    tips: [
      'Make a ready post image in a few taps with the Social Posts tool.',
      'Show one page of the resource, and say who it is for (class, subject, exam).',
      'Reply to questions quickly. Fast answers are a big reason people buy.',
    ],
    action: { label: 'Make a social post', to: id => `/store/${id}/marketing?group=social&tab=social` },
  },
  {
    id: 'learn', title: 'Check what is working',
    why: 'See which link or offer brought visitors and orders, and do more of that.',
    tips: [
      'Analytics shows visits by source (Social, Search, Direct, External).',
      'Marketing shows the result of each coupon and sale: orders and discount given.',
      'Try one change at a time, then look again after a week.',
    ],
    action: { label: 'Open Analytics', to: id => `/store/${id}/analytics` },
  },
];

const DONT = [
  'Do not post the same message again and again in the same group.',
  'Do not share other sellers\' or publishers\' content as your own.',
  'Do not promise results you cannot guarantee, such as exam marks.',
  'Do not put phone numbers or outside payment details in your listings. Buyers pay through Edudeen.',
];

function useDone(storeId: string) {
  const key = `edudeen.kit.done.${storeId}`;
  // Read once per store (the page is mounted with key={storeId}).
  const [done, setDone] = useState<string[]>(() => {
    try { const raw = JSON.parse(localStorage.getItem(key) ?? '[]'); return Array.isArray(raw) ? raw.filter((x: unknown) => typeof x === 'string') : []; } catch { return []; }
  });
  const toggle = (id: string) => setDone(prev => {
    const next = prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id];
    try { localStorage.setItem(key, JSON.stringify(next)); } catch { /* private mode: stays in memory */ }
    return next;
  });
  return { done, toggle };
}

/** Seller marketing kit: a short guide with a tick-off list (ticks are kept in this browser only). */
export function KitTab() {
  const { storeId } = useStoreWorkspace();
  const { done, toggle } = useDone(storeId);
  const count = STEPS.filter(s => done.includes(s.id)).length;

  return (
    <div className="flex flex-col gap-5 max-w-[900px]">
      <section className="rounded-2xl border border-bone bg-white p-4 sm:p-5">
        <h2 className="text-[16px] font-bold text-carbon m-0">Marketing kit</h2>
        <p className="text-[13px] text-slate mt-1 mb-3">Six simple steps to get your first buyers. Tick each one when you have done it.</p>
        <div className="flex items-center gap-3" role="group" aria-label="Progress">
          <div className="h-2 flex-1 rounded-full bg-[#e7ecf1] overflow-hidden" aria-hidden><div className="h-full bg-brand-royal transition-[width]" style={{ width: `${(count / STEPS.length) * 100}%` }} /></div>
          <span className="text-[13px] font-semibold text-carbon shrink-0" aria-live="polite">{count} of {STEPS.length} done</span>
        </div>
      </section>

      <ol className="list-none m-0 p-0 flex flex-col gap-3">
        {STEPS.map((s, i) => {
          const isDone = done.includes(s.id);
          return (
            <li key={s.id} className={clsx('rounded-2xl border bg-white p-4 sm:p-5', isDone ? 'border-[#b7e0c4]' : 'border-bone')}>
              <div className="flex items-start gap-3">
                <button type="button" onClick={() => toggle(s.id)} role="checkbox" aria-checked={isDone} aria-label={`${isDone ? 'Untick' : 'Tick'}: ${s.title}`}
                  style={{ minHeight: 44, minWidth: 44 }}
                  className="shrink-0 -m-1.5 flex items-center justify-center bg-transparent border-0 cursor-pointer">
                  <span className={clsx('size-7 rounded-full border-2 flex items-center justify-center text-[13px] font-bold', isDone ? 'bg-[#1f9d55] border-[#1f9d55] text-white' : 'border-slate/50 text-graphite bg-white')}>
                    {isDone ? <Check size={15} aria-hidden /> : i + 1}
                  </span>
                </button>
                <div className="min-w-0 flex-1">
                  <h3 className="text-[15px] font-bold text-carbon m-0">{s.title}</h3>
                  <p className="text-[13px] text-slate mt-1 mb-2">{s.why}</p>
                  <ul className="m-0 ps-5 text-[13px] text-graphite leading-relaxed flex flex-col gap-1">
                    {s.tips.map(t => <li key={t}>{t}</li>)}
                  </ul>
                  <Link to={s.action.to(storeId)} style={{ minHeight: 44 }}
                    className="mt-3 inline-flex items-center gap-2 rounded-full bg-carbon px-4 text-[13px] font-semibold text-white no-underline hover:bg-charcoal">
                    {s.action.label}<ArrowRight size={14} className="rtl:rotate-180" aria-hidden />
                  </Link>
                </div>
              </div>
            </li>
          );
        })}
      </ol>

      <section className="rounded-2xl border border-bone bg-white p-4 sm:p-5">
        <h3 className="text-[15px] font-bold text-carbon m-0 mb-2">Please avoid</h3>
        <ul className="m-0 ps-5 text-[13px] text-graphite leading-relaxed flex flex-col gap-1">
          {DONT.map(d => <li key={d}>{d}</li>)}
        </ul>
      </section>
    </div>
  );
}

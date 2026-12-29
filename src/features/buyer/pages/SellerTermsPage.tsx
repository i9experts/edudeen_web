import { usePageTitle } from '@/hooks/usePageTitle';
import { LegalPageLayout, type LegalSection } from '@/components/comman/ui';

const SECTIONS: LegalSection[] = [
  {
    id: 'agreement',
    title: 'Seller Agreement',
    body: [
      'These Seller Terms apply in addition to the Terms of Service when you open a store, list products or sell on Edudeen. By creating a store or publishing a listing you agree to them. If you do not agree, please do not open a store.',
    ],
  },
  {
    id: 'eligibility',
    title: 'Who Can Sell',
    body: [
      'Edudeen is for educational products and services: books, worksheets, courses, Islamic and Quran-study resources, digital downloads and related tools. Listings outside this scope may be removed.',
      'You must be an adult able to contract under the law of Pakistan, or act for a business or institute that is. Give accurate store, contact and payout details and keep them up to date. Where the platform allows more than one store, each store must follow these terms.',
    ],
  },
  {
    id: 'listings',
    title: 'Your Listings',
    body: [
      'You are responsible for the accuracy of titles, descriptions, pictures, prices, class and subject details, author and edition information, stock and delivery details. Products must match what you describe.',
      'You must own, or have the right to sell, everything you list, including covers, text, audio and video. Do not copy or resell someone else\'s work without permission.',
      'Listings on the free plan or a trial are reviewed by our team before they go live. Listings on a paid plan may go live directly but can still be reviewed, hidden or removed if they break the rules. Do not put phone numbers, e-mail or links to other shops in listing text; such listings are held for review.',
    ],
  },
  {
    id: 'orders',
    title: 'Orders and Delivery',
    body: [
      'Ship physical orders within the dispatch time set for your store (working days, Sundays excluded) and update the status and tracking in your dashboard. Late dispatch can reduce your store health score and may lead to action.',
      'Digital products and courses are delivered through Edudeen. Do not send paid files outside the platform.',
      'Answer buyer messages and questions within a reasonable time. For cash on delivery, the cash for each package is collected and confirmed as shown in your dashboard.',
    ],
  },
  {
    id: 'fees',
    title: 'Plans, Fees and Payouts',
    body: [
      'You choose a selling plan, and Edudeen charges a platform fee on each sale (a percentage or fixed amount per item, set by Edudeen and shown on the Pricing page and in your earnings). Fees apply to the item price, not shipping, and the fee shown when a sale is made applies to that sale. Card processing costs, where they apply, are shown in your statement.',
      'Sale earnings are credited to your seller wallet after the order conditions are met and a clearing period, and can then be withdrawn to your verified payout method. You must complete identity verification before your first withdrawal. We may hold or delay a payout while we check a risk, a dispute or a violation.',
      'Refunds, returns, chargebacks, platform-funded discounts that you must bear, cash-on-delivery fees and policy violations may be deducted from your balance or future earnings. If your balance is negative, you must settle it.',
    ],
    callout: { type: 'info', text: 'Plan names, fees and payout timing are shown on the Pricing page and in your dashboard, which always reflect the current rates.' },
  },
  {
    id: 'offers',
    title: 'Offers, Premium and Platform Sales',
    body: [
      'You may offer discounts and coupons. If you join Edudeen Premium member prices or a platform sale, the discount rules and who funds each part are shown when you choose them. A product cannot be in a platform sale and a Premium offer at the same time, and your own sale price must follow the minimum gap shown in the form.',
    ],
  },
  {
    id: 'returns',
    title: 'Returns and Refunds',
    body: [
      'Honour Edudeen\'s Returns policy and any stricter policy you publish on your store. Digital items are refundable only if they were never downloaded or opened, or if a buyer reports a broken file and it is not fixed within 3 days (Edudeen decides). Where a buyer is entitled to a refund, it is paid from your earnings.',
    ],
  },
  {
    id: 'prohibited',
    title: 'Prohibited Content and Conduct',
    body: [
      'You may not list counterfeit, illegal, harmful, or infringing items, mislead buyers, manipulate reviews, take buyers off Edudeen to avoid fees, or share buyer information for any other purpose. Content that is disrespectful to Islam or other faiths, or unsuitable for learners, is not allowed. See the Content Policy.',
    ],
    callout: { type: 'warning', text: 'Repeated or serious violations can lead to listings being removed, payouts being held, or the store being suspended.' },
  },
  {
    id: 'data',
    title: 'Buyer Information',
    body: [
      'You may use buyer information only to fulfil the order, give support and meet legal duties. Do not use it for marketing outside Edudeen or share it with anyone else.',
    ],
  },
  {
    id: 'ip',
    title: 'Your Content and Licence',
    body: [
      'You keep ownership of your content. You give Edudeen a worldwide, non-exclusive licence to display, promote, preview (including sample pages and video), watermark and deliver it so your products can be sold, and to keep delivering files to buyers who have already bought them.',
    ],
  },
  {
    id: 'suspension',
    title: 'Suspension and Closing Your Store',
    body: [
      'You can close your store at any time after fulfilling open orders and settling any negative balance. Edudeen may hide listings, hold payouts or suspend or close a store that breaks these terms or the law, or when a paid plan lapses, and will tell you why. Buyers who already bought digital items keep access for the period they paid for.',
    ],
  },
  {
    id: 'law',
    title: 'Liability, Law and Changes',
    body: [
      'You are responsible for your products and for any taxes due on your income. To the extent the law allows, Edudeen is not liable for indirect losses. These terms are governed by the laws of Pakistan. We may update them and will tell you of important changes; continuing to sell means you accept them.',
    ],
  },
  {
    id: 'contact',
    title: 'Questions',
    body: [
      'For help with these terms, use the Contact Us page, or see the Seller Guide.',
    ],
  },
];

export function SellerTermsPage() {
  usePageTitle('Seller Terms');
  return (
    <LegalPageLayout
      pageKey="seller-terms"
      title="Seller Terms"
      subtitle="The rules for selling on Edudeen as a teacher, scholar, publisher or creator."
      lastUpdated="December 21, 2026"
      sections={SECTIONS}
      relatedPages={[
        { title: 'Terms of Service', description: 'The rules and guidelines for using Edudeen as a buyer or seller.', path: '/terms-of-service' },
        { title: 'Seller Guide', description: 'Step-by-step help for opening and running your store.', path: '/sitemap?tab=seller' },
      ]}
    />
  );
}

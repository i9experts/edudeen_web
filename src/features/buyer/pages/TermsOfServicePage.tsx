import { usePageTitle } from '@/hooks/usePageTitle';
import { LegalPageLayout, type LegalSection } from '@/components/comman/ui';

const SECTIONS: LegalSection[] = [
  {
    id: 'agreement',
    title: 'Agreement',
    body: [
      'These Terms of Service form a binding agreement between you and Edudeen when you browse, register, buy or sell on edudeen.com or our apps. Sellers also accept the Seller Terms. Please read them with our Privacy Policy, Cookie Policy, Content Policy and Returns policy.',
      'You must be at least 18 years old, or use Edudeen under the supervision of a parent or guardian, and able to enter a contract under the law of Pakistan.',
    ],
  },
  {
    id: 'role',
    title: 'What Edudeen Is',
    body: [
      'Edudeen is a marketplace. Independent sellers list educational products and services; Edudeen provides the platform, checkout, digital delivery and support tools. Unless we say otherwise, the contract for a purchase is between you and the seller, and the seller is responsible for the product, its description and, for physical items, fulfilment.',
    ],
  },
  {
    id: 'account',
    title: 'Your Account',
    body: [
      'Give accurate information and keep your password and sign-in codes secret. You are responsible for activity on your account. Tell us at once if you think it has been used without your permission.',
      'We may suspend or close accounts that break these terms, put others at risk or are used for fraud or abuse.',
    ],
  },
  {
    id: 'buying',
    title: 'Buying on Edudeen',
    body: [
      'Prices are shown in the currency you choose for display; you are charged in PKR or USD as shown at checkout. Exchange rates used for display are approximate. Taxes and delivery charges, where they apply, are shown before you pay.',
      'Payment methods may include card, bank transfer, mobile wallet, Edudeen Wallet and cash on delivery, depending on your cart and the seller. Bank transfer orders are confirmed after our team approves your proof of payment. Cash on delivery is paid to the courier or seller on delivery, per package.',
      'An order is accepted when payment is confirmed (or, for cash on delivery, when it is placed) and we send a confirmation. We may cancel an order for pricing errors, suspected fraud or stock problems, and will refund anything you paid.',
    ],
  },
  {
    id: 'digital',
    title: 'Digital Products and Courses',
    body: [
      'Digital products are delivered online to your Library. A licence lets you use the product for the purpose stated on the listing; you may not copy, resell, share or publish it. Files may be marked with your name and order details. Online courses give access for the period shown on the listing.',
    ],
  },
  {
    id: 'returns',
    title: 'Returns and Refunds',
    body: [
      'Our Returns policy explains when you can ask for a refund. In summary: a digital product can be refunded if you have not downloaded or opened it, or if the file is broken, you report it within 14 days of purchase and it is still not fixed after 3 days (Edudeen decides); a physical product can be returned after delivery if it is damaged, wrong, incomplete or not as described. Sellers decide requests within the time shown, and Edudeen may step in. Refunds go back to the original payment method or to your Edudeen Wallet.',
    ],
  },
  {
    id: 'premium',
    title: 'Edudeen Premium',
    body: [
      'Premium is an optional paid membership with member prices and perks for the period you buy. Its benefits and price are shown on the Premium page and may change for future periods. A membership does not renew unless you buy it again.',
    ],
  },
  {
    id: 'conduct',
    title: 'Acceptable Use',
    body: [
      'Do not break the law, infringe others\' rights, upload harmful files, post false reviews, harass others, try to bypass our security or fees, scrape the site, or use Edudeen in a way that harms learners. Content must follow our Content Policy, including respect for Islam and other faiths.',
    ],
  },
  {
    id: 'content',
    title: 'Reviews, Messages and Your Content',
    body: [
      'You own what you post. You give Edudeen a non-exclusive licence to show and use it to run and promote the platform. We may remove content that breaks our rules.',
    ],
  },
  {
    id: 'ip',
    title: 'Our Property',
    body: [
      'The Edudeen name, logo, design and software belong to Edudeen or its licensors. You may not copy or use them without permission.',
    ],
  },
  {
    id: 'liability',
    title: 'Limits of Responsibility',
    body: [
      'We work to keep Edudeen available and accurate but provide it "as is". To the extent the law allows, Edudeen is not liable for indirect or consequential losses, or for what sellers sell, and our total liability for a claim is limited to the amount you paid for the order concerned. Nothing here limits rights you have under consumer law that cannot be excluded.',
    ],
  },
  {
    id: 'law',
    title: 'Governing Law and Disputes',
    body: [
      'These terms are governed by the laws of Pakistan. Please contact us first so we can try to resolve a problem; if we cannot, the courts of Pakistan have jurisdiction.',
    ],
  },
  {
    id: 'changes',
    title: 'Changes and Contact',
    body: [
      'We may update these terms. Continued use after a change means you accept it. For questions, use the Contact Us page or write to support@edudeen.com.',
    ],
  },
];

export function TermsOfServicePage() {
  usePageTitle('Terms of Service');
  return (
    <LegalPageLayout
      pageKey="terms-of-service"
      title="Terms of Service"
      subtitle="The rules and guidelines for using Edudeen as a buyer or seller."
      lastUpdated="December 21, 2026"
      sections={SECTIONS}
      relatedPages={[
        { title: 'Privacy Policy', description: 'How Edudeen collects, uses, and protects your information.', path: '/privacy-policy' },
      ]}
    />
  );
}

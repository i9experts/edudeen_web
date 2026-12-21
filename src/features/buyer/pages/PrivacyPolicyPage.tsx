import { usePageTitle } from '@/hooks/usePageTitle';
import { LegalPageLayout, type LegalSection } from '@/components/comman/ui';

const SECTIONS: LegalSection[] = [
  {
    id: 'who',
    title: 'Who We Are',
    body: [
      'Edudeen ("Edudeen", "we", "us") is an online marketplace in Pakistan where teachers, publishers and creators sell books, courses and digital learning resources, and where parents, students and schools buy them. This policy explains what personal information we collect, why, who we share it with and what choices you have.',
      'By using Edudeen you agree to this policy. If you do not agree, please do not use the service.',
    ],
  },
  {
    id: 'collect',
    title: 'Information We Collect',
    body: [
      'Account details: your name, e-mail address, phone number, password (stored only in scrambled form), profile photo, and your delivery addresses.',
      'Order details: what you buy or sell, prices, order status, delivery and payment method, messages with sellers or support, reviews you write, and files you download.',
      'Seller details: store name and description, payout method details (your account number is stored encrypted and only the last digits are shown back to you), and identity documents if you choose to complete identity verification to withdraw earnings.',
      'Child profiles: if you add a child in "My children" we store the name or nickname, class and interests you enter, only to suggest suitable resources.',
      'Technical details: device and browser type, IP address, approximate country, the pages you view, searches you make, and a random device identifier used to protect your account. If you search by photo, the photo is analysed to find matching products and is not stored.',
      'Payment details: card payments are handled by our payment provider; we do not see or store your full card number. For bank transfer we store the proof of payment you upload.',
    ],
  },
  {
    id: 'use',
    title: 'How We Use Your Information',
    body: [
      'To create and secure your account, process orders and payments, deliver digital files and physical parcels, and handle returns, refunds and support.',
      'To show you relevant products, prices in your currency, recently viewed items and recommendations; to run Edudeen Premium and loyalty features if you use them.',
      'To send you service messages such as order updates, security alerts and sign-in codes, and, if you allow it, offers, price-drop and back-in-stock alerts and our newsletter. You can switch these off at any time in Notifications or with the unsubscribe link.',
      'To detect fraud, abuse and copyright violations, to keep our platform safe, and to meet legal duties.',
      'To improve Edudeen using aggregated statistics. We do not sell your personal information.',
    ],
  },
  {
    id: 'share',
    title: 'Who We Share It With',
    body: [
      'Sellers receive the details they need to fulfil your order: your name, delivery address and phone number for physical items, and your name and e-mail for digital items and course access.',
      'Service providers who work for us under confidentiality: payment processing (for example Stripe), image and file hosting and storage (Cloudinary and cloud storage), e-mail delivery, delivery couriers, hosting and security tools, and AI features that help with search, translation and moderation. We share only what each provider needs to do its job.',
      'If you sign in with Google or Facebook, that provider tells us your name and e-mail address.',
      'Authorities and advisers when the law requires it, to protect our rights and users, or in a business transfer; we will tell you if control of your data changes.',
    ],
  },
  {
    id: 'cookies',
    title: 'Cookies and Similar Technologies',
    body: [
      'We use cookies and local storage to keep you signed in, remember your language, currency and cart, and measure how the site is used. See our Cookie Policy for details and choices.',
    ],
  },
  {
    id: 'retention',
    title: 'How Long We Keep Information',
    body: [
      'We keep your information while your account is open and for as long as needed afterwards to complete orders, resolve disputes, meet tax, accounting and legal duties and prevent fraud. Order and payment records are kept for the period the law requires.',
      'When you delete your account we remove or anonymise personal information that we no longer need. Some records, such as orders and financial entries, may be kept in a form that no longer identifies you where we have a legal reason to keep them.',
    ],
  },
  {
    id: 'rights',
    title: 'Your Choices and Rights',
    body: [
      'You can view and update your profile, addresses and notification choices in your account, see the devices signed in to your account and sign them out, and download files you have bought.',
      'You can delete your account from the Delete Account page. We cannot delete an account while you have open orders, active Premium, or (for sellers) open orders, pending payouts or a non-zero wallet balance; we will tell you what to resolve first.',
      'You can ask us to correct your information or tell us you object to certain uses by contacting us. We will respond within a reasonable time and in line with the laws of Pakistan.',
    ],
  },
  {
    id: 'security',
    title: 'Security',
    body: [
      'We protect your information with encrypted connections, hashed passwords, encrypted payout details, access controls, sign-in alerts and optional two-step sign-in for sellers. No system is perfectly secure, so please use a strong password and keep it private.',
    ],
    callout: { type: 'info', text: 'Never share your password or sign-in codes. Edudeen staff will never ask for them.' },
  },
  {
    id: 'children',
    title: 'Children',
    body: [
      'Edudeen accounts are for adults. Parents and guardians may add child profiles to get age-appropriate suggestions; we do not allow children to create accounts, and we do not knowingly collect personal information directly from children.',
    ],
  },
  {
    id: 'transfer',
    title: 'Storage and International Transfers',
    body: [
      'Our providers may store or process information on servers outside Pakistan. Where this happens we rely on providers that protect information to a reasonable standard.',
    ],
  },
  {
    id: 'changes',
    title: 'Changes and Contact',
    body: [
      'We may update this policy and will change the "Last updated" date and, for important changes, notify you. Questions about privacy can be sent through the Contact Us page or to support@edudeen.com.',
    ],
  },
];

export function PrivacyPolicyPage() {
  usePageTitle('Privacy Policy');
  return (
    <LegalPageLayout
      pageKey="privacy-policy"
      title="Privacy Policy"
      subtitle="How Edudeen collects, uses, and protects your information."
      lastUpdated="December 21, 2026"
      sections={SECTIONS}
      relatedPages={[
        { title: 'Terms of Service', description: 'The rules and guidelines for using Edudeen as a buyer or seller.', path: '/terms-of-service' },
      ]}
    />
  );
}

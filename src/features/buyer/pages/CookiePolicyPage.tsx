import { usePageTitle } from '@/hooks/usePageTitle';
import { LegalPageLayout, type LegalSection } from '@/components/comman/ui';

const SECTIONS: LegalSection[] = [
  {
    id: 'what',
    title: 'What Are Cookies',
    body: [
      'Cookies are small text files a website stores in your browser. We also use similar tools such as local storage. They help the site work, remember your choices and understand how it is used.',
    ],
  },
  {
    id: 'use',
    title: 'How We Use Them',
    body: [
      'Essential: keep you signed in and secure, protect forms, balance load, and remember your cart, language and currency. Without these the site cannot work properly.',
      'Preferences: remember settings such as language, currency, recently viewed items and dismissed notices.',
      'Measurement: count visits and see which pages and searches are useful, so we can improve Edudeen. We keep this information without your name.',
      'We do not use cookies to sell your personal information.',
    ],
  },
  {
    id: 'third',
    title: 'Third-Party Tools',
    body: [
      'Some features load from providers such as Google sign-in, payment processing, video and map services. They may set their own cookies under their own policies.',
    ],
  },
  {
    id: 'choices',
    title: 'Your Choices',
    body: [
      'You can block or delete cookies in your browser settings. If you block essential cookies, sign-in, cart and checkout may not work. You can also switch off marketing e-mails in Notifications.',
    ],
  },
  {
    id: 'contact',
    title: 'Questions',
    body: [
      'Read our Privacy Policy for how we handle personal information, or ask us through the Contact Us page.',
    ],
  },
];

export function CookiePolicyPage() {
  usePageTitle('Cookie Policy');
  return (
    <LegalPageLayout
      pageKey="cookie-policy"
      title="Cookie Policy"
      subtitle="How Edudeen uses cookies and similar technologies."
      lastUpdated="December 21, 2026"
      sections={SECTIONS}
      relatedPages={[
        { title: 'Privacy Policy', description: 'How Edudeen collects, uses, and protects your information.', path: '/privacy-policy' },
        { title: 'Terms of Service', description: 'The rules and guidelines for using Edudeen as a buyer or seller.', path: '/terms-of-service' },
      ]}
    />
  );
}

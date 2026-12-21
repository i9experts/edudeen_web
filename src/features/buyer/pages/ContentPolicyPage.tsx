import { usePageTitle } from '@/hooks/usePageTitle';
import { LegalPageLayout, type LegalSection } from '@/components/comman/ui';

const SECTIONS: LegalSection[] = [
  {
    id: 'overview',
    title: 'Purpose',
    body: [
      'Edudeen is a place for trusted learning. This policy says what may be listed and shared on Edudeen, so that families, teachers and students can use it with confidence. It applies to listings, files, courses, pictures, videos, reviews, questions and messages.',
    ],
  },
  {
    id: 'allowed',
    title: 'What Belongs on Edudeen',
    body: [
      'Educational products and services: books, worksheets, past papers, notes, courses, Qaida, Quran and Islamic studies material, stationery and learning toys and tools, and similar items that suit learners.',
    ],
  },
  {
    id: 'not-allowed',
    title: 'What Is Not Allowed',
    body: [
      'Illegal items, counterfeit or pirated copies, and anything that infringes copyright, trademark or another right. Only list work you own or have the right to sell.',
      'Content that mocks, attacks or is disrespectful to Islam, the Quran, the Prophet (peace be upon him) or other faiths, or that spreads hatred, violence or sectarian abuse.',
      'Adult, indecent or harmful content, or anything unsuitable for children and learners.',
      'False, misleading or incomplete information, fake reviews, misuse of another seller\'s name or pictures, and keyword stuffing.',
      'Phone numbers, e-mail addresses, WhatsApp or links used to take buyers away from Edudeen; personal data of other people; malware or unsafe files.',
    ],
  },
  {
    id: 'quality',
    title: 'Quality Standards',
    body: [
      'Use a clear title that matches the product, accurate class, subject, language, edition and format, honest pictures of the real item and a useful description. Listings that are very short, duplicated, or do not match the product may be hidden from recommendations or sent back for changes.',
    ],
  },
  {
    id: 'reviews',
    title: 'Reviews and Questions',
    body: [
      'Reviews must come from real buyers, be honest, and avoid abuse, personal details and advertising. Sellers may reply politely and may report a review that breaks these rules; our team decides.',
    ],
  },
  {
    id: 'enforce',
    title: 'How We Enforce This',
    body: [
      'We may review a listing before or after it goes live, ask for changes, hide it, remove it, hold payouts or suspend a store. Repeated or serious breaches can end an account. If you think we made a mistake, contact us and we will look again.',
    ],
    callout: { type: 'warning', text: 'To report a listing, use the Report a Violation page.' },
  },
];

export function ContentPolicyPage() {
  usePageTitle('Content Policy');
  return (
    <LegalPageLayout
      pageKey="content-policy"
      title="Content Policy"
      subtitle="What can and cannot be listed on Edudeen."
      lastUpdated="December 21, 2026"
      sections={SECTIONS}
      relatedPages={[
        { title: 'Report a violation', description: 'Report copyright infringement or content that breaks our rules.', path: '/report-violation' },
        { title: 'Seller Terms', description: 'The rules for selling on Edudeen.', path: '/seller-terms' },
      ]}
    />
  );
}

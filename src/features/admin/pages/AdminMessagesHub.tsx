import { Suspense, lazy } from 'react';
import { useSearchParams } from 'react-router-dom';
import { MessageSquare, MessageCircle } from 'lucide-react';
import { TabBar } from '@/components/comman/ui';
import type { Tab } from '@/components/comman/ui';
import { usePageTitle } from '@/hooks/usePageTitle';
import { AdminStudioHeader } from '@/features/admin/components/studio';

// Two message inboxes in one place: the Contact form and buyer-seller conversations.
const AdminMessaging = lazy(() => import('./AdminMessaging').then(m => ({ default: m.AdminMessaging })));
const AdminContactMessages = lazy(() => import('./AdminContactMessages').then(m => ({ default: m.AdminContactMessages })));

type HubTab = 'contact' | 'conversations';

export function AdminMessagesHub() {
  usePageTitle('Messages');
  const [params, setParams] = useSearchParams();
  const tab: HubTab = params.get('tab') === 'conversations' ? 'conversations' : 'contact';

  const tabs: Tab[] = [
    { id: 'contact', label: 'Contact form', icon: <MessageCircle size={14} /> },
    { id: 'conversations', label: 'Buyer–seller messages', icon: <MessageSquare size={14} /> },
  ];

  const go = (id: string) => {
    // Switching tabs drops the other tab's own filters (?filter=, ?id=, ...).
    setParams({ tab: id }, { replace: true });
  };

  return (
    <div>
      <AdminStudioHeader eyebrow="Edudeen team workspace · People" title="Messages" subtitle="Contact form messages and buyer–seller conversations in one place." />
      <div className="px-4 sm:px-7 pt-4"><TabBar tabs={tabs} active={tab} onChange={go} /></div>
      <Suspense fallback={<div className="px-4 sm:px-7 py-6 text-[13px] text-slate">Loading…</div>}>
        {tab === 'contact' ? <AdminContactMessages embedded /> : <AdminMessaging embedded />}
      </Suspense>
    </div>
  );
}

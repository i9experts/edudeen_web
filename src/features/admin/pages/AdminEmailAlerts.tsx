import { usePageTitle } from '@/hooks/usePageTitle';
import { useUrlParam } from '@/hooks/useUrlParam';
import { TabBar, type Tab } from '@/components/comman/ui';
import { AdminStudioHeader } from '@/features/admin/components/studio';
import { SubscribersTab } from './emailAlerts/SubscribersTab';
import { SettingsTab } from './emailAlerts/SettingsTab';

const TABS: Tab[] = [{ id: 'subscribers', label: 'Subscribers' }, { id: 'settings', label: 'Settings & queue' }];

/** Admin -> Growth -> Email alerts. One page, tabs in the URL (?tab=). */
export function AdminEmailAlerts() {
  usePageTitle('Email alerts');
  const [tab, setTab] = useUrlParam('tab', 'subscribers');
  const active = TABS.some((t) => t.id === tab) ? tab : 'subscribers';
  return (
    <>
      <AdminStudioHeader eyebrow="Edudeen team workspace · Growth" title="Email alerts" subtitle="Newsletter subscribers and the automatic emails sent to buyers and sellers." />
      <div className="px-4 sm:px-7 pt-4 pb-8 flex flex-col gap-5">
        <TabBar tabs={TABS} active={active} onChange={setTab} />
        {active === 'subscribers' && <SubscribersTab />}
        {active === 'settings' && <SettingsTab />}
      </div>
    </>
  );
}

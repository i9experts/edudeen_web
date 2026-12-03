import { useSearchParams } from 'react-router-dom';
import { usePageTitle } from '@/hooks/usePageTitle';
import { TabBar } from '@/components/comman/ui';
import { AdminStudioHeader, ADMIN_GUTTER } from '@/features/admin/components/studio';
import { useAdminAccess } from '@/hooks/admin/useAdminAccess';
import { CockpitTab } from './CockpitTab';
import { FunnelsTab } from './FunnelsTab';
import { RetentionTab } from './RetentionTab';
import { EconomicsTab } from './EconomicsTab';
import { DemandTab } from './DemandTab';
import { MarketingTab } from './MarketingTab';
import { AlertsTab, SettingsTab } from './OpsTabs';

const TABS = [
  { id: 'cockpit', label: 'Cockpit' },
  { id: 'funnels', label: 'Funnels' },
  { id: 'retention', label: 'Retention' },
  { id: 'economics', label: 'Economics' },
  { id: 'demand', label: 'Demand' },
  { id: 'marketing', label: 'Marketing' },
  { id: 'alerts', label: 'Alerts' },
  { id: 'settings', label: 'Settings' },
];

/** Growth Intelligence: what leadership decides on in strategy meetings. */
export function AdminGrowth() {
  usePageTitle('Growth');
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(t => t.id === params.get('tab')) ? (params.get('tab') as string) : 'cockpit';
  const { can } = useAdminAccess();
  const canManage = can('growth.manage');
  return (
    <div>
      <AdminStudioHeader
        eyebrow="Edudeen team workspace · Insights"
        title="Growth"
        subtitle="Targets, funnels, retention, unit economics, demand gaps and marketing return, for strategy decisions."
      />
      <div className={`${ADMIN_GUTTER} pt-5 pb-10 flex flex-col gap-4`}>
        <TabBar tabs={TABS} active={tab} onChange={id => setParams(id === 'cockpit' ? {} : { tab: id })} />
        {tab === 'cockpit' && <CockpitTab canManage={canManage} />}
        {tab === 'funnels' && <FunnelsTab />}
        {tab === 'retention' && <RetentionTab />}
        {tab === 'economics' && <EconomicsTab />}
        {tab === 'demand' && <DemandTab />}
        {tab === 'marketing' && <MarketingTab canManage={canManage} />}
        {tab === 'alerts' && <AlertsTab canManage={canManage} />}
        {tab === 'settings' && <SettingsTab canManage={canManage} />}
      </div>
    </div>
  );
}

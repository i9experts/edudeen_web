import { useSearchParams } from 'react-router-dom';
import { usePageTitle } from '@/hooks/usePageTitle';
import { TabBar } from '@/components/comman/ui';
import { AdminStudioHeader, ADMIN_GUTTER } from '@/features/admin/components/studio';
import { useAdminAccess } from '@/hooks/admin/useAdminAccess';
import { QueueTab } from './QueueTab';
import { OverviewTab } from './OverviewTab';
import { BuyersTab } from './BuyersTab';
import { BlocklistTab } from './BlocklistTab';
import { SettingsTab } from './SettingsTab';

const TABS = [
  { id: 'queue', label: 'Review queue' },
  { id: 'overview', label: 'Overview' },
  { id: 'buyers', label: 'Buyers' },
  { id: 'blocklist', label: 'Blocklist' },
  { id: 'settings', label: 'Settings' },
];

/** Trust & Safety: risky cash-on-delivery orders, refused parcels, blocked buyers, payout checks and the two-person rule. */
export function AdminTrust() {
  usePageTitle('Trust & Safety');
  const [params, setParams] = useSearchParams();
  const tab = TABS.some(t => t.id === params.get('tab')) ? (params.get('tab') as string) : 'queue';
  const openCase = params.get('case');
  const { can } = useAdminAccess();
  const canManage = can('trust.manage');
  return (
    <div>
      <AdminStudioHeader
        eyebrow="Edudeen team workspace · Commerce"
        title="Trust & Safety"
        subtitle="Fake and refused cash-on-delivery orders, blocked buyers, payout checks and two-person approval for money."
      />
      <div className={`${ADMIN_GUTTER} pt-5 pb-10 flex flex-col gap-4`}>
        <TabBar tabs={TABS} active={tab} onChange={id => setParams(id === 'queue' ? {} : { tab: id })} />
        {tab === 'queue' && (
          <QueueTab canManage={canManage} openId={openCase} initialSearch={params.get('q') ?? ''} onOpen={id => setParams(id ? { case: id } : {})} />
        )}
        {tab === 'overview' && <OverviewTab />}
        {tab === 'buyers' && <BuyersTab canManage={canManage} />}
        {tab === 'blocklist' && <BlocklistTab canManage={canManage} />}
        {tab === 'settings' && <SettingsTab canManage={canManage} />}
      </div>
    </div>
  );
}

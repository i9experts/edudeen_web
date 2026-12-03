import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { sendAttribution, track } from '@/utils/growthTracker';

/** Growth tracking: one page view per in-app navigation, and the account's first channel once signed in. Renders nothing. */
export function GrowthPageTracker() {
  const { pathname } = useLocation();
  useEffect(() => { track('page_view', { path: pathname }); }, [pathname]);
  useEffect(() => { sendAttribution(); }, []);
  return null;
}

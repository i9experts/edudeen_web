import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FeatureMaintenance } from '@/components/comman/ui/FeatureMaintenance';
import { usePageMeta } from '@/hooks/usePageMeta';
import { breadcrumbJsonLd } from '@/utils/seoSchema';
import { SITE_URL } from '@/utils/seo';
import { BrowseResults } from './BrowseResults';
import { LANDING_FILTER_KEYS } from './landingFilterKeys';

/** `/free`: the shop browse view with "free" pinned. */
export function FreeResourcesPage() {
  const [params] = useSearchParams();
  const [total, setTotal] = useState<number | null>(null);
  usePageMeta({
    title: 'Free educational resources',
    description: 'Browse free resources on Edudeen for school students: worksheets, notes, books and more from sellers on the marketplace.',
    canonical: '/free',
    noindex: total === 0 || LANDING_FILTER_KEYS.some(k => params.has(k)),
    jsonLd: breadcrumbJsonLd([{ name: 'Home', url: `${SITE_URL}/` }, { name: 'Free resources', url: `${SITE_URL}/free` }]),
  });
  return (
    <FeatureMaintenance feature="search" variant="page">
      <BrowseResults
        locked={{ free: true }}
        onTotal={setTotal}
        title="Free resources"
        intro="Resources you can get without paying."
        breadcrumb={[{ label: 'Home', path: '/' }, { label: 'Free resources' }]}
        showCategoryFilter
        emptyHint="No free resources are listed yet. Check back soon."
      />
    </FeatureMaintenance>
  );
}

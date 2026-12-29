import { useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { FeatureMaintenance } from '@/components/comman/ui/FeatureMaintenance';
import { RESOURCE_TYPES } from '@/constants/resourceTypes';
import { usePageMeta } from '@/hooks/usePageMeta';
import { breadcrumbJsonLd } from '@/utils/seoSchema';
import { SITE_URL } from '@/utils/seo';
import { BrowseResults } from './BrowseResults';
import { NotFoundPage } from './NotFoundPage';
import { LANDING_FILTER_KEYS } from './landingFilterKeys';

/** `/resources/:type`: the shop browse view with one resource type pinned. Unknown type = 404. */
export function ResourceTypePage() {
  const { type } = useParams();
  const found = RESOURCE_TYPES.find(r => r.value === type && r.value !== 'other');
  if (!found) return <NotFoundPage />;
  // key: a change of type starts fresh (count, drawer), so one page's result never marks the next noindex.
  return <ResourceTypeList key={found.value} value={found.value} label={found.label} />;
}

function ResourceTypeList({ value, label }: { value: string; label: string }) {
  const [params] = useSearchParams();
  const [total, setTotal] = useState<number | null>(null);
  const path = `/resources/${value}`;
  usePageMeta({
    title: `${label} resources`,
    description: `Browse ${label.toLowerCase()} resources on Edudeen for school students, from sellers on the marketplace.`,
    canonical: path,
    noindex: total === 0 || LANDING_FILTER_KEYS.some(k => params.has(k)),
    jsonLd: breadcrumbJsonLd([{ name: 'Home', url: `${SITE_URL}/` }, { name: label, url: `${SITE_URL}${path}` }]),
  });
  return (
    <FeatureMaintenance feature="search" variant="page">
      <BrowseResults
        locked={{ resourceType: value }}
        onTotal={setTotal}
        title={label}
        intro="Browse this type of resource."
        breadcrumb={[{ label: 'Home', path: '/' }, { label }]}
        showCategoryFilter
        emptyHint="Nothing of this type is listed yet. Check back soon."
      />
    </FeatureMaintenance>
  );
}

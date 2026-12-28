import { useSearchParams } from 'react-router-dom';
import { FeatureMaintenance } from '@/components/comman/ui/FeatureMaintenance';
import { usePageMeta } from '@/hooks/usePageMeta';
import { breadcrumbJsonLd } from '@/utils/seoSchema';
import { SITE_URL } from '@/utils/seo';
import { BrowseResults } from './BrowseResults';

/** Every URL key that narrows the list: such a page is a filtered view, not the one indexable /courses page. */
const FILTER_KEYS = ['search', 'q', 'sort', 'class', 'min', 'max', 'rating', 'free', 'board', 'age', 'grade', 'page', 'cat', 'language', 'resourceType', 'fileType', 'unit', 'practice', 'subjects'];

/**
 * `/courses`: the normal shop browse view with the format pinned to "online course" (same filters, sort, price
 * presets, Free-only toggle, chips and pagination; everything lives in the query string). `/?format=course`
 * links keep working and show the same list through the home view.
 */
export function CoursesPage() {
  const [params] = useSearchParams();
  const filtered = FILTER_KEYS.some(k => params.has(k));
  usePageMeta({
    title: 'Online courses for school students',
    description: 'Browse online video courses on Edudeen: learn at your own pace, with your progress saved as you go.',
    canonical: '/courses',
    noindex: filtered,
    jsonLd: breadcrumbJsonLd([{ name: 'Home', url: `${SITE_URL}/` }, { name: 'Online courses', url: `${SITE_URL}/courses` }]),
  });
  return (
    <FeatureMaintenance feature="search" variant="page">
      <BrowseResults
        lockedFormat="course"
        title="Online courses"
        eyebrow="Learn online"
        intro="Video lessons you can watch at your own pace, with your progress saved as you go."
        breadcrumb={[{ label: 'Home', path: '/' }, { label: 'Online courses' }]}
        showCategoryFilter
        emptyHint="No online courses are listed yet. Check back soon."
      />
    </FeatureMaintenance>
  );
}

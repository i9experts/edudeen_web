import { useEffect } from 'react';
import { getActAsSession } from '@/utils/authCookie';
import { storeTabTitle } from '@/utils/storeIdentity';

/**
 * Tab/search-result title: "<page> | Edudeen". In a store tab opened by staff or a store team member it is
 * "<page> · <store name>" instead, so several store tabs can be told apart.
 */
export function usePageTitle(title: string) {
  useEffect(() => {
    const prev = document.title;
    const session = getActAsSession();
    const next = session?.storeName
      ? storeTabTitle(title, session.storeName)
      : title.toLowerCase().includes('edudeen') ? title : `${title} | Edudeen`;
    document.title = next;
    return () => { if (document.title === next) document.title = prev; };
  }, [title]);
}

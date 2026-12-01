import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight } from 'lucide-react';
import { apiShopifyStatus, type ShopifyStatus } from '@/api/services/shopifyImport';
import { cachedRequest } from '@/api/services/requestCache';

/** Imported Shopify counts for a store (cached a minute, shared by the Customers and Orders pages). */
function useShopifyImported(storeId: string): ShopifyStatus['imported'] | null {
  const [imported, setImported] = useState<ShopifyStatus['imported'] | null>(null);
  useEffect(() => {
    let alive = true;
    cachedRequest(`shopify-status:${storeId}`, 60_000, () => apiShopifyStatus(storeId))
      .then(res => { if (alive) setImported(res.data.imported); })
      .catch(() => undefined);
    return () => { alive = false; };
  }, [storeId]);
  return imported;
}

/**
 * A slim link to the Shopify contacts / order history, shown only once something was imported from Shopify, so
 * stores that never used Shopify see nothing new.
 */
export function ShopifyEntryLink({ storeId, kind }: { storeId: string; kind: 'contacts' | 'orders' }) {
  const imported = useShopifyImported(storeId);
  const count = kind === 'contacts' ? imported?.contacts ?? 0 : imported?.orders ?? 0;
  if (!count) return null;
  const to = kind === 'contacts' ? `/store/${storeId}/customer/shopify` : `/store/${storeId}/orders/shopify`;
  const label = kind === 'contacts'
    ? `${count.toLocaleString()} customer${count === 1 ? '' : 's'} imported from Shopify`
    : `${count.toLocaleString()} past order${count === 1 ? '' : 's'} imported from Shopify`;
  return (
    <Link
      to={to}
      className="flex items-center gap-3 rounded-xl border border-bone bg-white px-4 py-3 no-underline hover:border-brand-orange/50 hover:bg-cream/40"
    >
      <span className="size-8 shrink-0 rounded-lg bg-[#e9f5df] text-[#3f7f1f] flex items-center justify-center text-[13px] font-bold" aria-hidden>S</span>
      <span className="flex-1 min-w-0">
        <span className="block text-[13.5px] font-semibold text-carbon">{label}</span>
        <span className="block text-[12px] text-slate">{kind === 'contacts' ? 'View Shopify contacts' : 'View read-only Shopify order history'}</span>
      </span>
      <ChevronRight size={16} className="text-slate shrink-0" />
    </Link>
  );
}

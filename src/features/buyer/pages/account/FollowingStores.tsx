import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AlertCircle, Store } from 'lucide-react';
import { Button, Card, ConfirmActionModal, EmptyState, SkeletonBox } from '@/components/comman/ui';
import { AccountPageHeader } from './AccountPageHeader';
import { apiFollowStore, apiGetFollowStatus, apiGetFollowingStores, type FollowingStore } from '@/api/services/store';
import { storeInitials } from '@/utils/storeIdentity';
import { useToast } from '@/contexts/ToastContext';
import { usePageTitle } from '@/hooks/usePageTitle';

const PAGE_SIZE = 12;

function StoreLogo({ name, logo }: { name: string; logo: string | null }) {
  const [broken, setBroken] = useState(false);
  if (logo && !broken) {
    return <img src={logo} alt="" loading="lazy" onError={() => setBroken(true)} className="size-14 rounded-full object-cover border border-bone bg-white shrink-0" />;
  }
  return (
    <span aria-hidden className="size-14 rounded-full bg-[#eaf2f8] text-brand-royal font-bold text-[16px] flex items-center justify-center shrink-0">
      {storeInitials(name)}
    </span>
  );
}

export function FollowingStores() {
  usePageTitle('Stores I follow');
  const toast = useToast();
  const navigate = useNavigate();
  const [items, setItems] = useState<FollowingStore[] | null>(null);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [moreBusy, setMoreBusy] = useState(false);
  const [moreError, setMoreError] = useState('');
  const [confirming, setConfirming] = useState<FollowingStore | null>(null);
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);

  const load = useCallback(async () => {
    setError('');
    setItems(null);
    try {
      const res = await apiGetFollowingStores(1, PAGE_SIZE);
      setItems(res.data.items);
      setTotal(res.data.pagination.total);
      setPage(1);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the stores you follow.');
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const loadMore = async () => {
    setMoreBusy(true);
    setMoreError('');
    try {
      const res = await apiGetFollowingStores(page + 1, PAGE_SIZE);
      setItems(prev => [...(prev ?? []), ...res.data.items.filter(n => !(prev ?? []).some(o => o.storeId === n.storeId))]);
      setTotal(res.data.pagination.total);
      setPage(p => p + 1);
    } catch (e) {
      setMoreError(e instanceof Error ? e.message : 'Could not load more.');
    } finally {
      setMoreBusy(false);
    }
  };

  const unfollow = async () => {
    const target = confirming;
    if (!target || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    const before = items ?? [];
    const index = before.findIndex(s => s.storeId === target.storeId);
    // Optimistic: remove at once, put it back if the server refuses.
    setItems(before.filter(s => s.storeId !== target.storeId));
    setTotal(n => Math.max(0, n - 1));
    setConfirming(null);
    try {
      // The follow API is a TOGGLE, so check first: a row already gone (other tab) must not be re-followed.
      const status = await apiGetFollowStatus(target.storeId);
      if (status.data?.following) {
        const res = await apiFollowStore(target.storeId);
        if (res.data?.following) throw new Error('Could not unfollow this store.');
      }
      toast.success('Unfollowed');
    } catch (e) {
      setItems(cur => {
        const list = cur ?? [];
        if (list.some(s => s.storeId === target.storeId)) return list;
        const copy = [...list];
        copy.splice(Math.min(Math.max(index, 0), copy.length), 0, target);
        return copy;
      });
      setTotal(n => n + 1);
      toast.error(e instanceof Error ? e.message : 'Could not unfollow this store.');
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  };

  const hasMore = items !== null && items.length < total;

  return (
    <div className="flex flex-col gap-4 max-w-[860px]">
      <AccountPageHeader
        title="Stores I follow"
        description="Stores you follow and their newest resources."
      />

      {error ? (
        <Card className="flex items-start gap-3">
          <AlertCircle size={16} className="text-error mt-0.5 shrink-0" />
          <div className="flex-1">
            <p className="text-[13px] text-error" role="alert">{error}</p>
            <Button variant="outline" size="sm" className="mt-2" onClick={() => void load()}>Try again</Button>
          </div>
        </Card>
      ) : items === null ? (
        <div className="flex flex-col gap-3" aria-busy="true">
          {[1, 2, 3].map(i => <SkeletonBox key={i} className="h-[96px] rounded-2xl" />)}
        </div>
      ) : items.length === 0 ? (
        <EmptyState
          icon={<Store size={28} />}
          title="You are not following any store yet"
          description="Follow a store from its page to see it here."
          action={{ label: 'Browse resources', onClick: () => navigate('/') }}
        />
      ) : (
        <>
          <ul className="list-none m-0 p-0 flex flex-col gap-3">
            {items.map(s => (
              <li key={s.storeId}>
                <Card className="rounded-2xl">
                  <div className="flex items-start gap-3">
                    <StoreLogo name={s.name} logo={s.logo} />
                    <div className="min-w-0 flex-1">
                      {s.slug ? (
                        <Link to={`/shop/${s.slug}`} className="text-[15px] font-bold text-carbon no-underline hover:underline break-words">{s.name}</Link>
                      ) : (
                        <span className="text-[15px] font-bold text-carbon break-words">{s.name}</span>
                      )}
                      <p className="text-[12.5px] text-slate m-0 mt-0.5">
                        {s.productCount === 1 ? '1 resource' : <><bdi>{s.productCount}</bdi> resources</>}
                      </p>
                      {s.latestProduct && (
                        <p className="text-[12.5px] text-slate m-0 mt-1 break-words">
                          <span>New:</span>{' '}
                          {s.latestProduct.slug ? (
                            <Link to={`/product/${s.latestProduct.slug}`} className="font-semibold text-brand-royal no-underline hover:underline">{s.latestProduct.name}</Link>
                          ) : (
                            <span className="font-semibold">{s.latestProduct.name}</span>
                          )}
                        </p>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 flex justify-end">
                    <Button variant="outline" size="sm" className="min-h-[44px]" disabled={busy} onClick={() => setConfirming(s)}>Unfollow</Button>
                  </div>
                </Card>
              </li>
            ))}
          </ul>
          {moreError && <p className="text-[12.5px] text-error m-0" role="alert">{moreError}</p>}
          {hasMore && (
            <div>
              <Button variant="outline" size="sm" className="min-h-[44px]" loading={moreBusy} onClick={loadMore}>Load more</Button>
            </div>
          )}
        </>
      )}

      {confirming && (
        <ConfirmActionModal
          title="Unfollow this store?"
          message={<span translate="no">{confirming.name}</span>}
          confirmLabel="Unfollow"
          danger
          busy={busy}
          onConfirm={() => void unfollow()}
          onClose={() => setConfirming(null)}
        />
      )}
    </div>
  );
}

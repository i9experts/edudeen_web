import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertCircle, ArrowDownLeft, ArrowUpRight, Wallet } from 'lucide-react';
import { Button, Card, SkeletonBox } from '@/components/comman/ui';
import { AccountPageHeader } from './AccountPageHeader';
import { apiGetWallet, apiGetWalletTransactions, type WalletBalance, type WalletTxn } from '@/api/services/wallet';
import { formatPrice } from '@/utils/formatPrice';
import { localeDateTime } from '@/utils/localeTime';
import { useLiveRefresh } from '@/hooks/useLiveRefresh';
import { usePageTitle } from '@/hooks/usePageTitle';

const TYPE_LABEL: Record<WalletTxn['type'], string> = {
  admin_credit: 'Credit from Edudeen',
  admin_debit: 'Adjustment',
  order_payment: 'Paid for an order',
  order_refund: 'Refund to wallet',
};

function TxnRow({ t }: { t: WalletTxn }) {
  const incoming = t.amount > 0;
  return (
    <li className="flex items-start gap-3 py-3 border-b border-bone last:border-b-0">
      <span className={`mt-0.5 size-8 rounded-full flex items-center justify-center shrink-0 ${incoming ? 'bg-[#E3F4EA] text-[#1A6B35]' : 'bg-[#FFF0F0] text-[#C0392B]'}`} aria-hidden>
        {incoming ? <ArrowDownLeft size={15} /> : <ArrowUpRight size={15} />}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] font-semibold text-carbon">{TYPE_LABEL[t.type] ?? 'Wallet movement'}</p>
        {/* Only admin-written reasons are shown; automatic notes for orders repeat the title. */}
        {t.note && (t.type === 'admin_credit' || t.type === 'admin_debit') && <p className="text-[12.5px] text-slate break-words">{t.note}</p>}
        <p className="text-[12px] text-slate">{localeDateTime(new Date(t.createdAt))}</p>
        {t.orderId && (
          <Link to={`/account/orders/${t.orderId}`} className="text-[12px] font-semibold text-brand-royal">View order</Link>
        )}
      </div>
      <div className="text-end shrink-0">
        <p className={`text-[14px] font-bold ${incoming ? 'text-[#1A6B35]' : 'text-carbon'}`}>
          {incoming ? '+' : '−'}{formatPrice(Math.abs(t.amount), t.currency)}
        </p>
        <p className="text-[12px] text-slate">Balance {formatPrice(t.balanceAfter, t.currency)}</p>
      </div>
    </li>
  );
}

export function WalletAccount() {
  usePageTitle('Wallet');
  const [balances, setBalances] = useState<WalletBalance[] | null>(null);
  const [rows, setRows] = useState<WalletTxn[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [moreBusy, setMoreBusy] = useState(false);
  const [moreError, setMoreError] = useState('');

  const load = useCallback(async (quiet = false) => {
    if (!quiet) { setError(''); }
    try {
      const res = await apiGetWallet();
      setBalances(res.data.balances);
      setRows(res.data.recent);
      setHasMore(res.data.hasMore);
      setPage(1);
      setError('');
    } catch (e) {
      if (!quiet) setError(e instanceof Error ? e.message : 'Could not load your wallet.');
    }
  }, []);

  useEffect(() => { void load(); }, [load]);
  useLiveRefresh(['wallet', 'orders'], () => { void load(true); });

  const loadMore = async () => {
    setMoreBusy(true);
    setMoreError('');
    try {
      const res = await apiGetWalletTransactions(page + 1);
      setRows(r => [...r, ...res.data.transactions.filter(n => !r.some(o => o.id === n.id))]);
      setHasMore(res.data.hasMore);
      setPage(p => p + 1);
    } catch (e) {
      setMoreError(e instanceof Error ? e.message : 'Could not load more.');
    } finally {
      setMoreBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 max-w-[860px]">
      <AccountPageHeader
        title="Wallet"
        description="Store credit from Edudeen and refunds to your wallet. Use it at checkout to pay for a whole order."
      />

      {error ? (
        <Card className="flex items-start gap-3">
          <AlertCircle size={16} className="text-error mt-0.5 shrink-0" />
          <div className="flex-1">
            <p className="text-[13px] text-error" role="alert">{error}</p>
            <Button variant="outline" size="sm" className="mt-2" onClick={() => void load()}>Try again</Button>
          </div>
        </Card>
      ) : balances === null ? (
        <div className="grid sm:grid-cols-2 gap-3" aria-busy="true">
          <SkeletonBox className="h-24 rounded-2xl" />
          <SkeletonBox className="h-24 rounded-2xl" />
        </div>
      ) : (
        <>
          <div className="grid sm:grid-cols-2 gap-3">
            {balances.map(b => (
              <Card key={b.currency} className="flex items-center gap-3">
                <span className="size-10 rounded-full bg-[#eaf2f8] text-brand-royal flex items-center justify-center shrink-0" aria-hidden><Wallet size={18} /></span>
                <div>
                  <p className="text-[12px] font-semibold text-slate uppercase tracking-wide">{b.currency === 'PKR' ? 'Rupee balance' : 'Dollar balance'}</p>
                  <p className="text-[22px] font-bold text-carbon leading-tight">{formatPrice(b.balance, b.currency)}</p>
                </div>
              </Card>
            ))}
          </div>
          <p className="text-[12.5px] text-slate m-0">
            Wallet money can only pay for an order whose total is in the same currency and is fully covered by your balance.
          </p>

          <Card padding="none" className="rounded-2xl">
            <div className="px-5 pt-4 pb-1"><h2 className="text-[15px] font-bold text-carbon m-0">History</h2></div>
            {rows.length === 0 ? (
              <p className="px-5 py-8 text-[13px] text-slate text-center m-0">No wallet activity yet. Credit and refunds will show up here.</p>
            ) : (
              <ul className="list-none m-0 px-5 pb-2">
                {rows.map(t => <TxnRow key={t.id} t={t} />)}
              </ul>
            )}
            {moreError && <p className="px-5 pb-2 text-[12.5px] text-error" role="alert">{moreError}</p>}
            {hasMore && (
              <div className="px-5 pb-4">
                <Button variant="outline" size="sm" loading={moreBusy} onClick={loadMore}>Load more</Button>
              </div>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

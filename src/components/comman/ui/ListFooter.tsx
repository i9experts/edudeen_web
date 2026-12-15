import { clsx } from 'clsx';
import { PageSizeSelect } from './PageSizeSelect';
import { Pagination } from './Pagination';

/**
 * List footer: "Showing 1–25 of 240 orders", the rows-per-page dropdown (25 / 50 / 100) and the page buttons.
 * The Table uses it, and card lists (account pages) put it under their cards.
 */
export function ListFooter({ page, total, perPage, onPageChange, onPerPageChange, label = 'items', className }: {
  page: number;
  total: number;
  perPage: number;
  onPageChange: (page: number) => void;
  onPerPageChange?: (perPage: number) => void;
  label?: string;
  className?: string;
}) {
  if (total <= 0) return null;
  const start = (page - 1) * perPage + 1;
  const end = Math.min(page * perPage, total);
  return (
    <div className={clsx('flex flex-col sm:flex-row items-center justify-between gap-2 sm:gap-4', className)}>
      <div className="flex flex-wrap items-center justify-center sm:justify-start gap-x-4 gap-y-2">
        <span className="text-[12px] text-slate whitespace-nowrap">
          {`Showing ${start}–${end} of ${total.toLocaleString()} ${label}`}
        </span>
        {onPerPageChange && <PageSizeSelect value={perPage} onChange={onPerPageChange} />}
      </div>
      <Pagination page={page} total={total} perPage={perPage} onChange={onPageChange} />
    </div>
  );
}

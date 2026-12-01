import { PAGE_SIZE_OPTIONS } from '@/hooks/usePageSize';

/** "Rows per page" dropdown (25 / 50 / 100) for list footers. */
export function PageSizeSelect({ value, onChange, id }: { value: number; onChange: (n: number) => void; id?: string }) {
  return (
    <label className="inline-flex items-center gap-2 text-[12px] text-slate whitespace-nowrap">
      Rows per page
      <select
        id={id}
        value={value}
        onChange={e => onChange(Number(e.target.value))}
        className="h-8 rounded-md border border-bone bg-white px-2 text-[13px] font-medium text-carbon cursor-pointer focus:outline-none focus:ring-2 focus:ring-brand-orange/30"
      >
        {PAGE_SIZE_OPTIONS.map(n => <option key={n} value={n}>{n}</option>)}
      </select>
    </label>
  );
}

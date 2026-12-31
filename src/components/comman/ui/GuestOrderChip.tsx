/** "Guest – call to confirm": the buyer ordered Cash on Delivery without an account, so the phone is not verified yet. */
export function GuestOrderChip({ guest, phone }: { guest?: boolean | null; phone?: string | null }) {
  if (!guest) return null;
  return (
    <span
      className="inline-flex w-fit items-center rounded-full bg-warning-bg px-2 py-[2px] text-[12px] font-semibold text-warning whitespace-nowrap"
      title="Ordered without an account. Call the buyer to confirm before dispatch."
    >
      Guest – call to confirm{phone ? ` · ${phone}` : ''}
    </span>
  );
}

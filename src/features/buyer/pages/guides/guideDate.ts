/** "10 December 2026" for guide "Updated on" lines. */
export const fmtGuideDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }) : '';

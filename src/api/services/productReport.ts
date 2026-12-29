import client from '../client';

export const PRODUCT_REPORT_REASONS = [
  { code: 'copyright', label: 'Copyright: it copies someone else\'s work' },
  { code: 'wrong_content', label: 'Wrong content: it is not what the listing says' },
  { code: 'offensive', label: 'Offensive or unsuitable content' },
  { code: 'spam', label: 'Spam or misleading' },
  { code: 'other', label: 'Something else' },
] as const;

export type ProductReportReason = (typeof PRODUCT_REPORT_REASONS)[number]['code'];

/** POST /api/products/:id/report - signed-in buyers only. Lands in Admin -> Moderation. */
export function apiReportProduct(productId: string, reason: ProductReportReason, note: string) {
  return client.post<never, { success: boolean; message?: string }>(`/api/products/${productId}/report`, { reason, note });
}

export const FILE_PROBLEM_REASONS = [
  { code: 'file_wont_open', label: 'The file does not open' },
  { code: 'file_wrong_content', label: 'The content is not what the listing says' },
  { code: 'file_missing_pages', label: 'Pages are missing' },
  { code: 'file_other', label: 'Something else' },
] as const;

export type FileProblemReason = (typeof FILE_PROBLEM_REASONS)[number]['code'];

/** POST /api/products/:id/file-problem - only the buyer of the download. Tells the seller and Admin -> Moderation. */
export function apiReportFileProblem(productId: string, reason: FileProblemReason, note: string) {
  return client.post<never, { success: boolean; message?: string }>(`/api/products/${productId}/file-problem`, { reason, note });
}

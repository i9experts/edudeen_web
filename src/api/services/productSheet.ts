import client from '../client';

// Seller Excel / CSV: "create many" template + parse, and the "edit my products" file (export -> preview -> apply in chunks).
interface ApiResponse<T> { success: boolean; message?: string; data: T }

export type SheetType = 'physical' | 'digital';
export type SheetFormat = 'xlsx' | 'csv';
export const SHEET_MAX_BYTES = 5_000_000;
export const SHEET_MAX_ROWS = 500;

export interface SheetVariant {
  price: string; compareAt: string; stock: string; unlimitedStock: boolean; sku: string;
  options: { name: string; value: string }[]; images: string[];
}
export interface ParsedSheetRow {
  sheetRow: number; title: string; errors: string[]; warnings: string[];
  /** Same fields as a bulk-upload row (merged over a blank row on the page). */
  row: Record<string, unknown> & { variants?: SheetVariant[] };
}
export interface ParsedSheet { type: SheetType; total: number; truncated: boolean; ok: number; rows: ParsedSheetRow[] }

const form = (storeId: string, file: File, extra: Record<string, string> = {}) => {
  const f = new FormData();
  f.append('storeId', storeId);
  Object.entries(extra).forEach(([k, v]) => f.append(k, v));
  f.append('file', file);
  return f;
};

/** Save a Blob / text as a file in the browser. */
export function saveFile(data: Blob | string, filename: string) {
  const blob = typeof data === 'string' ? new Blob([data], { type: 'text/csv;charset=utf-8' }) : data;
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const get = (path: string, params: Record<string, string>, format: SheetFormat) =>
  client.get<never, Blob | string>(path, { params: { ...params, format }, responseType: format === 'csv' ? 'text' : 'blob', timeout: 120_000 });

export function apiSheetTemplate(storeId: string, type: SheetType, format: SheetFormat) {
  return get('/api/products/import/sheet-template', { storeId, type }, format);
}
export function apiSheetParse(storeId: string, type: SheetType, file: File) {
  return client.post<never, ApiResponse<ParsedSheet>>('/api/products/import/sheet-parse', form(storeId, file, { type }), { timeout: 120_000 });
}

export interface EditChange { field: string; label: string; from: string; to: string }
export interface EditPreviewRow { sheetRow: number; id: string; name: string; errors: string[]; changes: EditChange[] }
export interface EditPreview { total: number; truncated: boolean; unchanged: number; ok: number; failed: number; rows: EditPreviewRow[] }
export interface EditCommitResult { total: number; processed: number; next: number | null; results: { sheetRow: number; name: string; ok: boolean; message: string }[] }

export function apiSheetEditExport(storeId: string, format: SheetFormat) {
  return get('/api/products/import/edit-export', { storeId }, format);
}
export function apiSheetEditPreview(storeId: string, file: File) {
  return client.post<never, ApiResponse<EditPreview>>('/api/products/import/edit-preview', form(storeId, file), { timeout: 120_000 });
}
export function apiSheetEditCommit(storeId: string, file: File, from: number) {
  return client.post<never, ApiResponse<EditCommitResult>>('/api/products/import/edit-commit', form(storeId, file, { from: String(from) }), { timeout: 180_000 });
}

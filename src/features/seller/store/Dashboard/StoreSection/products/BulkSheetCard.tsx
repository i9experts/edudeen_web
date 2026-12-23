import { useRef, useState } from 'react';
import { AlertTriangle, CheckCircle2, ChevronDown, Download, FileSpreadsheet, Loader2, UploadCloud } from 'lucide-react';
import { errorMessage } from '@/utils/bulkRun';
import {
  SHEET_MAX_BYTES, SHEET_MAX_ROWS, apiSheetEditCommit, apiSheetEditExport, apiSheetEditPreview, apiSheetParse, apiSheetTemplate, saveFile,
  type EditCommitResult, type EditPreview, type ParsedSheet, type ParsedSheetRow, type SheetFormat, type SheetVariant,
} from '@/api/services/productSheet';
import { blankRow, type BulkRow, type BulkType } from './bulkUtils';
import { EMPTY_VARIANTS, comboKey, type VariantsState } from './variantUtils';

const btn = 'inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-[13px] font-bold border cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';
const btnPrimary = `${btn} bg-brand-royal text-white border-brand-royal`;
const btnGhost = `${btn} bg-white text-brand-royal border-brand-royal`;

function variantsFromSheet(list: SheetVariant[] | undefined): VariantsState {
  if (!list || list.length < 2) return EMPTY_VARIANTS;
  const attrs = list[0].options.map(o => ({ name: o.name, values: [] as string[] }));
  for (const v of list) v.options.forEach(o => { const a = attrs.find(x => x.name.toLowerCase() === o.name.toLowerCase()); if (a && !a.values.includes(o.value)) a.values.push(o.value); });
  return {
    enabled: true, attrs, removed: [],
    rows: list.map(v => ({ key: comboKey(v.options), options: v.options, price: v.price, compareAt: v.compareAt, stock: v.stock, unlimited: v.unlimitedStock, sku: v.sku, images: v.images })),
  };
}

/** One parsed template row -> a normal bulk-upload row (everything after that is the existing bulk page). */
export function rowFromSheet(p: ParsedSheetRow, type: BulkType): BulkRow {
  const d = p.row as Record<string, any>;
  const fileName = type === 'digital' ? String(d.fileName ?? '') : '';
  const r = blankRow(fileName ? { name: fileName, size: 0 } : undefined, false);
  const free = type === 'digital' && !!d.free;
  const merged: BulkRow = {
    ...r,
    title: String(d.title ?? ''), description: String(d.description ?? ''), price: free ? '' : String(d.price ?? ''), free, compareAt: String(d.compareAt ?? ''),
    premiumPct: String(d.premiumPct ?? ''),
    categoryId: String(d.categoryId ?? ''), subCategoryId: String(d.subCategoryId ?? ''),
    classFrom: String(d.classFrom ?? ''), classTo: String(d.classTo ?? ''), ageMin: String(d.ageMin ?? ''), ageMax: String(d.ageMax ?? ''),
    language: (d.language ?? '') as BulkRow['language'], curricula: Array.isArray(d.curricula) ? d.curricula : [], tags: Array.isArray(d.tags) ? d.tags : [],
    images: Array.isArray(d.images) ? d.images : [], descriptionImages: Array.isArray(d.descriptionImages) ? d.descriptionImages : [], samplePages: Array.isArray(d.samplePages) ? d.samplePages : [],
    coverStyle: (d.coverStyle ?? '') as BulkRow['coverStyle'],
    author: String(d.author ?? ''), publisher: String(d.publisher ?? ''), edition: String(d.edition ?? ''), pages: String(d.pages ?? ''), isbn: String(d.isbn ?? ''), binding: (d.binding ?? '') as BulkRow['binding'], bookType: (d.bookType ?? '') as BulkRow['bookType'], originalTitle: String(d.originalTitle ?? ''), originalAuthor: String(d.originalAuthor ?? ''), translator: String(d.translator ?? ''), commentator: String(d.commentator ?? ''),
    resourceType: String(d.resourceType ?? ''), unit: String(d.unit ?? ''),
    series: String(d.series ?? ''), seriesOrder: String(d.series ? d.seriesOrder ?? '' : ''),
    scheduledAt: String(d.scheduledAt ?? ''), listed: d.listed !== false, sheetPublish: d.sheetPublish !== false, sheetRow: p.sheetRow,
  };
  if (type === 'physical') {
    Object.assign(merged, {
      stock: String(d.stock ?? ''), unlimitedStock: !!d.unlimitedStock, weight: String(d.weight ?? ''), weightUnit: d.weightUnit === 'g' ? 'g' : 'kg', sku: String(d.sku ?? ''),
      parcelType: d.parcelType ?? 'standard', pkgL: String(d.pkgL ?? ''), pkgW: String(d.pkgW ?? ''), pkgH: String(d.pkgH ?? ''), dispatchDays: String(d.dispatchDays ?? ''),
      options: Array.isArray(d.options) ? d.options : [], variants: variantsFromSheet(d.variants),
    });
  } else {
    Object.assign(merged, {
      fileName, downloadLimit: String(d.downloadLimit ?? 'unlimited'), linkExpiryDays: String(d.linkExpiryDays ?? ''), buyerMessage: String(d.buyerMessage ?? ''),
      pdfStamping: d.pdfStamping !== false, previewEnabled: d.previewEnabled !== false, licenseType: d.licenseType ?? 'personal',
    });
  }
  return merged;
}

export function BulkSheetCard({ storeId, type, currentRows, awaitingFiles, disabled, onImport }: {
  storeId: string; type: BulkType; currentRows: number; awaitingFiles: number; disabled?: boolean;
  onImport: (rows: BulkRow[]) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<'' | 'tpl' | 'parse'>('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ added: number; skipped: ParsedSheetRow[]; truncated: boolean; over: number } | null>(null);

  async function download(format: SheetFormat) {
    setBusy('tpl'); setError('');
    try { saveFile(await apiSheetTemplate(storeId, type, format), `edudeen-${type}-template.${format}`); }
    catch (e) { setError(errorMessage(e) || 'Could not download the template.'); }
    finally { setBusy(''); }
  }

  async function upload(f: File) {
    setError(''); setResult(null);
    if (!/\.(xlsx|csv)$/i.test(f.name)) { setError('Upload the filled template as .xlsx or .csv. (Old .xls files: open and Save As .xlsx.)'); return; }
    if (f.size > SHEET_MAX_BYTES) { setError('The file is larger than 5 MB.'); return; }
    setBusy('parse');
    try {
      const res = await apiSheetParse(storeId, type, f);
      const data: ParsedSheet = res.data;
      const good = data.rows.filter(r => !r.errors.length);
      const room = Math.max(0, SHEET_MAX_ROWS - currentRows);
      const take = good.slice(0, room);
      onImport(take.map(p => rowFromSheet(p, type)));
      setResult({ added: take.length, skipped: data.rows.filter(r => r.errors.length), truncated: data.truncated, over: good.length - take.length });
    } catch (e) { setError(errorMessage(e) || 'Could not read the file.'); }
    finally { setBusy(''); }
  }

  return (
    <div className="rounded-xl border border-bone bg-white p-4 flex flex-col gap-3" data-testid="bulk-sheet-card">
      <div className="flex flex-wrap items-start gap-3">
        <FileSpreadsheet size={22} className="text-brand-royal mt-0.5 shrink-0" />
        <div className="flex-1 min-w-[220px]">
          <h2 className="m-0 text-[14px] font-bold text-carbon">Add many products with an Excel file</h2>
          <p className="m-0 mt-0.5 text-[12.5px] text-slate">
            Download the template, fill one product per row (up to {SHEET_MAX_ROWS}), upload it here. Drop-downs and notes in the file stop mistakes before you upload. Google Sheets: upload the Excel file to Google Drive and open it there.
            {type === 'physical' ? ' Products with options (size, colour...) use one row per variant.' : ' Digital: write the file name of each PDF, then drop all PDFs here - they match by name.'}
          </p>
        </div>
      </div>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={btnPrimary} disabled={disabled || !!busy} onClick={() => download('xlsx')} data-testid="sheet-download-xlsx">
          {busy === 'tpl' ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} Download template (Excel)
        </button>
        <button type="button" className={btnGhost} disabled={disabled || !!busy} onClick={() => download('csv')} title="Plain text file: no colours or drop-downs. Use the Excel file for the full guided template.">Plain CSV (no colours)</button>
        <button type="button" className={btnGhost} disabled={disabled || !!busy} onClick={() => fileRef.current?.click()} data-testid="sheet-upload">
          {busy === 'parse' ? <Loader2 size={14} className="animate-spin" /> : <UploadCloud size={14} />} Upload filled template
        </button>
        <input ref={fileRef} type="file" accept=".xlsx,.csv" className="hidden" aria-label="Filled template file" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void upload(f); }} />
      </div>
      {error && <p role="alert" className="m-0 text-[13px] text-error bg-error-bg border border-error-border rounded-lg px-3 py-2">{error}</p>}
      {result && (
        <div role="status" className="rounded-lg border border-success/30 bg-success-bg px-3 py-2.5 text-[13px] text-carbon flex flex-col gap-1.5">
          <p className="m-0 flex items-start gap-1.5"><CheckCircle2 size={16} className="text-success mt-0.5 shrink-0" /><span><b>{result.added} product{result.added === 1 ? '' : 's'} loaded</b> from your file. Check the rows below, then Publish or Save as drafts.</span></p>
          {type === 'digital' && result.added > 0 && <p className="m-0 ms-6 text-[12.5px]">Now drop your PDF / document files into the box below (all together). Each file goes to the row with the same file name.</p>}
          {result.truncated && <p className="m-0 ms-6 text-[12.5px] text-[#8a5a00]">The file has more than {SHEET_MAX_ROWS} products - only the first {SHEET_MAX_ROWS} were read. Upload the rest in a second batch.</p>}
          {result.over > 0 && <p className="m-0 ms-6 text-[12.5px] text-[#8a5a00]">{result.over} more product{result.over === 1 ? '' : 's'} did not fit in this batch (max {SHEET_MAX_ROWS}).</p>}
          {result.skipped.length > 0 && (
            <div className="ms-6 mt-1 rounded-lg border border-error-border bg-white px-3 py-2">
              <p className="m-0 text-[13px] font-bold text-error flex items-center gap-1.5"><AlertTriangle size={14} /> {result.skipped.length} row{result.skipped.length === 1 ? '' : 's'} in your file {result.skipped.length === 1 ? 'needs' : 'need'} fixing (not added)</p>
              <ul className="m-0 mt-1 ps-4 text-[12.5px] text-carbon max-h-[220px] overflow-y-auto">
                {result.skipped.slice(0, 100).map(s => <li key={s.sheetRow}><b>Row {s.sheetRow}</b>{s.title ? ` (${s.title})` : ''}: {s.errors.join('; ')}</li>)}
              </ul>
              <p className="m-0 mt-1 text-[12px] text-slate">Fix these rows in your file and upload it again. To avoid duplicates, either remove the rows already loaded below first, or upload a file that has only the fixed rows.</p>
            </div>
          )}
        </div>
      )}
      {type === 'digital' && awaitingFiles > 0 && (
        <p role="status" className="m-0 text-[12.5px] text-[#8a5a00] bg-[#fff6e0] border border-[#e0b050]/50 rounded-lg px-3 py-2">{awaitingFiles} product{awaitingFiles === 1 ? ' is' : 's are'} still waiting for {awaitingFiles === 1 ? 'its file' : 'their files'}. Drop the files with the exact names written in your Excel.</p>
      )}
    </div>
  );
}

// ── Edit many existing products ───────────────────────────────────────────────────────────────────
export function BulkEditSheetCard({ storeId, disabled }: { storeId: string; disabled?: boolean }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState<'' | 'export' | 'preview' | 'apply'>('');
  const [error, setError] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<EditPreview | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [results, setResults] = useState<EditCommitResult['results'] | null>(null);

  async function exportFile(format: SheetFormat) {
    setBusy('export'); setError('');
    try { saveFile(await apiSheetEditExport(storeId, format), `edudeen-my-products.${format}`); }
    catch (e) { setError(errorMessage(e) || 'Could not download your products.'); }
    finally { setBusy(''); }
  }
  async function pick(f: File) {
    setError(''); setPreview(null); setResults(null); setFile(null);
    if (!/\.(xlsx|csv)$/i.test(f.name)) { setError('Upload the edited file as .xlsx or .csv.'); return; }
    if (f.size > SHEET_MAX_BYTES) { setError('The file is larger than 5 MB.'); return; }
    setBusy('preview');
    try { const res = await apiSheetEditPreview(storeId, f); setPreview(res.data); setFile(f); }
    catch (e) { setError(errorMessage(e) || 'Could not read the file.'); }
    finally { setBusy(''); }
  }
  async function apply() {
    if (!file || !preview) return;
    setBusy('apply'); setError(''); setResults([]);
    let from = 0; const all: EditCommitResult['results'] = [];
    try {
      for (let guard = 0; guard < 100; guard++) {
        const res = await apiSheetEditCommit(storeId, file, from);
        all.push(...res.data.results);
        setResults([...all]); setProgress({ done: res.data.processed, total: res.data.total });
        if (res.data.next == null) break;
        from = res.data.next;
      }
    } catch (e) { setError(`${errorMessage(e) || 'Something stopped the update.'} ${all.length} product${all.length === 1 ? ' was' : 's were'} already updated.`); }
    finally { setBusy(''); setProgress(null); }
  }

  const failed = results?.filter(r => !r.ok) ?? [];
  const updated = results?.filter(r => r.ok).length ?? 0;
  const runnable = !!preview && preview.ok > 0 && !busy && !results;

  return (
    <div className="rounded-xl border border-bone bg-white" data-testid="bulk-edit-sheet-card">
      <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open} className="w-full flex items-center gap-2 px-4 py-3 bg-transparent border-none cursor-pointer text-start">
        <FileSpreadsheet size={20} className="text-brand-royal shrink-0" />
        <span className="flex-1">
          <span className="block text-[14px] font-bold text-carbon">Edit your existing products in Excel</span>
          <span className="block text-[12.5px] text-slate">Download all your products, change prices, stock, titles, classes... then upload to update them.</span>
        </span>
        <ChevronDown size={18} className={`text-slate transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="px-4 pb-4 flex flex-col gap-3 border-t border-bone pt-3">
          <ol className="m-0 ps-5 text-[13px] text-graphite flex flex-col gap-0.5">
            <li>Download your products file. Do not change the grey columns (Product ID, Type).</li>
            <li>Change what you need. Only the cells you change are updated.</li>
            <li>Upload it here. You see exactly what will change (and any problem) <b>before</b> anything is saved.</li>
          </ol>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btnPrimary} disabled={disabled || !!busy} onClick={() => exportFile('xlsx')} data-testid="edit-download-xlsx">
              {busy === 'export' ? <Loader2 size={14} className="animate-spin" /> : <Download size={14} />} Download my products (Excel)
            </button>
            <button type="button" className={btnGhost} disabled={disabled || !!busy} onClick={() => exportFile('csv')}>CSV</button>
            <button type="button" className={btnGhost} disabled={disabled || !!busy} onClick={() => fileRef.current?.click()} data-testid="edit-upload">
              {busy === 'preview' ? <Loader2 size={14} className="animate-spin" /> : <UploadCloud size={14} />} Upload edited file
            </button>
            <input ref={fileRef} type="file" accept=".xlsx,.csv" className="hidden" aria-label="Edited products file" onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) void pick(f); }} />
          </div>
          {error && <p role="alert" className="m-0 text-[13px] text-error bg-error-bg border border-error-border rounded-lg px-3 py-2">{error}</p>}

          {preview && !results && (
            <div className="flex flex-col gap-2" data-testid="edit-preview">
              <p className="m-0 text-[13.5px] text-carbon"><b>{preview.ok}</b> product{preview.ok === 1 ? '' : 's'} will be updated · <b>{preview.failed}</b> with a problem · {preview.unchanged} unchanged{preview.truncated ? ' · only the first 2000 rows were read' : ''}</p>
              {preview.rows.length > 0 && (
                <div className="rounded-lg border border-bone overflow-hidden">
                  <div className="max-h-[360px] overflow-y-auto divide-y divide-bone">
                    {preview.rows.slice(0, 300).map(r => (
                      <div key={`${r.sheetRow}-${r.id}`} className="px-3 py-2 text-[13px]">
                        <p className="m-0 font-semibold text-carbon">Row {r.sheetRow}{r.name ? ` · ${r.name}` : ''}</p>
                        {r.errors.map((m, i) => <p key={i} role="alert" className="m-0 text-error text-[12.5px]">{m}</p>)}
                        {r.changes.length > 0 && (
                          <ul className="m-0 mt-0.5 ps-4 text-[12.5px] text-graphite">
                            {r.changes.map(c => <li key={c.field}><b>{c.label}:</b> <span className="line-through text-slate">{(c.from || '—').slice(0, 60)}</span> → {(c.to || '—').slice(0, 60)}</li>)}
                          </ul>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
              {preview.rows.length > 300 && <p className="m-0 text-[12px] text-slate">Showing the first 300 changed rows.</p>}
              <div className="flex flex-wrap gap-2">
                <button type="button" className={btnPrimary} disabled={!runnable} onClick={apply} data-testid="edit-apply">Apply {preview.ok} change{preview.ok === 1 ? '' : 's'}</button>
                <button type="button" className={btnGhost} onClick={() => { setPreview(null); setFile(null); }}>Cancel</button>
              </div>
              {preview.failed > 0 && preview.ok > 0 && <p className="m-0 text-[12px] text-slate">Rows with a problem are skipped. Fix them in the file and upload again.</p>}
            </div>
          )}

          {(busy === 'apply' || results) && (
            <div role="status" className="rounded-lg border border-bone bg-cream/50 px-3 py-2.5 text-[13px] text-carbon flex flex-col gap-1.5">
              {busy === 'apply' && progress && <p className="m-0 flex items-center gap-1.5"><Loader2 size={14} className="animate-spin" /> Updating… {progress.done} of {progress.total}</p>}
              {busy !== 'apply' && results && <p className="m-0 font-bold"><CheckCircle2 size={15} className="inline text-success me-1" />{updated} product{updated === 1 ? '' : 's'} updated{failed.length ? `, ${failed.length} could not be updated` : ''}.</p>}
              {failed.length > 0 && (
                <ul className="m-0 ps-4 text-[12.5px] text-error max-h-[200px] overflow-y-auto">
                  {failed.map(f => <li key={f.sheetRow}>Row {f.sheetRow} ({f.name}): {f.message}</li>)}
                </ul>
              )}
              {busy !== 'apply' && <button type="button" className={`${btnGhost} self-start`} onClick={() => { setResults(null); setPreview(null); setFile(null); }}>Done</button>}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/**
 * Small RFC-4180 style parser for pasted / uploaded CSV text. Handles quotes, "" escapes, line breaks inside quotes,
 * a BOM, and picks the delimiter (comma, semicolon or tab) from the header line.
 * Returns objects keyed by the lower-cased, trimmed header names.
 */
export function parseDelimited(text: string): { rows: Record<string, string>[]; headers: string[] } {
  const src = text.replace(/^﻿/, '');
  const firstLine = src.split(/\r?\n/, 1)[0] ?? '';
  const count = (c: string) => firstLine.split(c).length - 1;
  const delim = [',', ';', '\t'].reduce((best, c) => (count(c) > count(best) ? c : best), ',');

  const table: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch === '"') {
        if (src[i + 1] === '"') { cell += '"'; i++; } else quoted = false;
      } else cell += ch;
    } else if (ch === '"' && cell === '') {
      quoted = true;
    } else if (ch === delim) {
      row.push(cell); cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell); cell = '';
      if (row.some(c => c.trim() !== '')) table.push(row);
      row = [];
    } else cell += ch;
  }
  row.push(cell);
  if (row.some(c => c.trim() !== '')) table.push(row);

  if (table.length === 0) return { rows: [], headers: [] };
  const headers = table[0].map(h => h.trim().toLowerCase());
  const rows = table.slice(1).map(r => {
    const o: Record<string, string> = {};
    headers.forEach((h, i) => { if (h) o[h] = (r[i] ?? '').trim(); });
    return o;
  });
  return { rows, headers };
}

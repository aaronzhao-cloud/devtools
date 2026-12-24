// Excel (.xlsx/.xls/.csv) → JSON conversion using SheetJS, entirely in memory.
// Designed for the browser (ArrayBuffer input) and reused by tests.
import * as XLSX from 'xlsx';

export type ExcelToJsonOptions = {
  sheet?: string;
  headerRow?: boolean;
  emptyAsNull?: boolean;
  pretty?: boolean;
};

export type ExcelSheetPreview = {
  sheet: string;
  rowCount: number;
  columns: string[];
  rows: Record<string, unknown>[] | unknown[][];
};

export type ExcelToJsonResult = {
  ok: boolean;
  error?: string;
  sheets: string[];
  sheet: string;
  columns: string[];
  rowCount: number;
  json: string;
  warnings: string[];
};

export const MAX_EXCEL_BYTES = 20 * 1024 * 1024;

const SSF: any = (XLSX as any).SSF || (XLSX as any)['default']?.SSF;

function pad2(n: number): string { return String(n).padStart(2, '0'); }

/** Convert an Excel date serial to an ISO-like wall-clock string (no timezone shift). */
function serialToIso(serial: number, date1904: boolean): string {
  const dc: any = SSF.parse_date_code(serial, { date1904 });
  if (!dc || !dc.y) return '';
  // Round to the nearest second to remove floating-point noise like 23:59:59.999999.
  let ms = Date.UTC(dc.y, (dc.m || 1) - 1, dc.d || 1, dc.H || 0, dc.M || 0, 0) + Math.round((dc.S || 0) * 1000);
  const t = new Date(ms);
  const date = `${t.getUTCFullYear()}-${pad2(t.getUTCMonth() + 1)}-${pad2(t.getUTCDate())}`;
  if (dc.H || dc.M || dc.S) return `${date}T${pad2(t.getUTCHours())}:${pad2(t.getUTCMinutes())}:${pad2(t.getUTCSeconds())}`;
  return date;
}

function cellValueOf(cell: XLSX.CellObject | undefined, date1904: boolean): unknown {
  if (!cell) return null;
  if (cell.t === 'd' && cell.v instanceof Date) {
    const d = cell.v;
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }
  if (cell.t === 'n' && typeof cell.v === 'number') {
    if (!Number.isFinite(cell.v)) return null;
    if (cell.z && SSF.is_date(cell.z)) {
      const iso = serialToIso(cell.v, date1904);
      if (iso) return iso;
    }
    return cell.v;
  }
  if (cell.t === 'b') return Boolean(cell.v);
  if (cell.t === 'e') return null; // #REF!, #N/A and other error values
  if (cell.v === undefined || cell.v === null) return null;
  return cell.v;
}

function isEmpty(v: unknown): boolean {
  return v === null || v === undefined || (typeof v === 'string' && v.trim() === '');
}

function uniqueHeader(raw: string, used: Set<string>): string {
  let h = raw.trim();
  if (!h) h = 'column';
  let candidate = h;
  let n = 2;
  while (used.has(candidate)) { candidate = `${h}_${n++}`; }
  used.add(candidate);
  return candidate;
}

function sheetToRows(ws: XLSX.WorkSheet, date1904: boolean): unknown[][] {
  if (!ws['!ref']) return [];
  const range = XLSX.utils.decode_range(ws['!ref']);
  const matrix: unknown[][] = [];
  for (let r = range.s.r; r <= range.e.r; r++) {
    const row: unknown[] = [];
    for (let c = range.s.c; c <= range.e.c; c++) {
      const addr = XLSX.utils.encode_cell({ r, c });
      row.push(cellValueOf(ws[addr] as XLSX.CellObject | undefined, date1904));
    }
    matrix.push(row);
  }
  return matrix;
}

export function workbookSheetNames(data: ArrayBuffer | Uint8Array): string[] {
  const wb = XLSX.read(data, { type: 'array' });
  return wb.SheetNames.slice();
}

export function convertExcelToJson(data: ArrayBuffer | Uint8Array, opts: ExcelToJsonOptions = {}): ExcelToJsonResult {
  const fail = (error: string, sheets: string[] = []): ExcelToJsonResult => ({ ok: false, error, sheets, sheet: opts.sheet || '', columns: [], rowCount: 0, json: '', warnings: [] });
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (!bytes || !bytes.length) return fail('The file is empty. Choose an .xlsx, .xls or .csv file.');
  if (bytes.length > MAX_EXCEL_BYTES) return fail(`File is ${(bytes.length / 1048576).toFixed(1)} MB — over the ${MAX_EXCEL_BYTES / 1048576} MB in-browser limit. Split it into smaller files or use a desktop tool.`);
  let wb: XLSX.WorkBook;
  try {
    wb = XLSX.read(bytes, { type: 'array', cellNF: true });
  } catch {
    return fail('Could not read this file. Make sure it is a valid .xlsx, .xls or .csv workbook.');
  }
  if (!wb.SheetNames.length) return fail('The workbook has no sheets.');
  const sheets = wb.SheetNames.slice();
  const sheetName = opts.sheet && sheets.includes(opts.sheet) ? opts.sheet : sheets[0];
  const ws = wb.Sheets[sheetName];
  if (!ws) return fail(`Sheet "${sheetName}" is empty.`);
  const date1904 = Boolean((wb.Workbook as any)?.WBProps?.date1904);
  const matrix = sheetToRows(ws, date1904);
  if (!matrix.length) return fail(`Sheet "${sheetName}" has no data rows.`, sheets);
  const headerRow = opts.headerRow !== false;
  const emptyAsNull = opts.emptyAsNull === true;
  const pretty = opts.pretty !== false;

  let columns: string[];
  let dataRows: unknown[][];
  if (headerRow) {
    const headerCells = matrix[0] || [];
    const width = matrix.reduce((m, r) => Math.max(m, r.length), headerCells.length);
    const used = new Set<string>();
    columns = [];
    for (let i = 0; i < width; i++) {
      const raw = headerCells[i];
      const text = raw === null || raw === undefined ? '' : String(raw);
      columns.push(uniqueHeader(text, used));
    }
    columns = columns.map((c, i) => (c === 'column' && isEmpty(headerCells[i]) ? `column_${i + 1}` : c));
    // ensure still unique after renaming blanks
    const seen = new Set<string>();
    columns = columns.map((c) => { let cc = c; let n = 2; while (seen.has(cc)) cc = `${c}_${n++}`; seen.add(cc); return cc; });
    dataRows = matrix.slice(1);
  } else {
    const width = matrix.reduce((m, r) => Math.max(m, r.length), 0);
    columns = Array.from({ length: width }, (_, i) => `column_${i + 1}`);
    dataRows = matrix.slice();
  }

  const warnings: string[] = [];
  // Drop fully empty rows and trim trailing empty columns.
  dataRows = dataRows.filter((r) => r.some((v) => !isEmpty(v)));
  let maxUsed = 0;
  for (const r of dataRows) for (let i = r.length - 1; i >= 0; i--) if (!isEmpty(r[i])) { maxUsed = Math.max(maxUsed, i + 1); break; }
  const colCount = headerRow ? columns.length : Math.max(maxUsed, 0);
  let finalColumns = columns.slice(0, Math.max(colCount, headerRow ? columns.length : 0));
  if (headerRow) finalColumns = columns;
  if (!headerRow && !maxUsed) return fail(`Sheet "${sheetName}" has no non-empty cells.`, sheets);
  if (dataRows.length > 20000) warnings.push(`${dataRows.length} rows — the JSON output will be large and may be slow to render on mobile.`);

  let rows: Record<string, unknown>[] | unknown[][];
  if (headerRow) {
    const headerCols = columns;
    rows = dataRows.map((r) => {
      const obj: Record<string, unknown> = {};
      headerCols.forEach((c, i) => {
        const v = r[i];
        if (isEmpty(v)) {
          if (emptyAsNull) obj[c] = null;
          return;
        }
        obj[c] = v;
      });
      return obj;
    });
  } else {
    const cols = finalColumns.length;
    rows = dataRows.map((r) => Array.from({ length: cols }, (_, i) => {
      const v = r[i];
      if (isEmpty(v)) return null;
      return v;
    }));
  }
  const json = JSON.stringify(rows, null, pretty ? 2 : 0);
  return { ok: true, sheets, sheet: sheetName, columns: headerRow ? columns : finalColumns, rowCount: rows.length, json, warnings };
}

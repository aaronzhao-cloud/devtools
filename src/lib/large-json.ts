// Pure helpers for the Large JSON Formatter: worker-compatible formatting core,
// preview slicing, download naming and safe syntax highlighting for previews.
// No DOM access here, so everything can be unit tested in Node.

export type LargeJsonMode = 'pretty' | 'min';
export type LargeJsonIndent = '2' | '4' | 'tab';

export interface LargeJsonOptions {
  mode?: LargeJsonMode;
  indent?: LargeJsonIndent;
  sortKeys?: boolean;
  /** Characters kept in the plain preview returned with the result. */
  previewLimit?: number;
}

export interface LargeJsonStats {
  keys: number;
  objects: number;
  arrays: number;
  maxDepth: number;
  values: number;
}

export interface LargeJsonSuccess {
  ok: true;
  output: string;
  preview: string;
  previewTruncated: boolean;
  inputBytes: number;
  outputBytes: number;
  outputChars: number;
  lineCount: number;
  ms: number;
  stats: LargeJsonStats;
}

export interface LargeJsonFailure {
  ok: false;
  message: string;
  line?: number;
  column?: number;
  position?: number;
  snippet?: string;
  ms: number;
}

export type LargeJsonResult = LargeJsonSuccess | LargeJsonFailure;

/**
 * Self-contained formatting core (it can be serialized with Function#toString
 * and embedded verbatim inside a Web Worker). Keep every helper inside this
 * function and avoid imports or outer-scope references.
 */
export function largeJsonCore(raw: string, options: LargeJsonOptions = {}): LargeJsonResult {
  var t0 = Date.now();
  var input = typeof raw === 'string' ? raw : String(raw == null ? '' : raw);
  var mode: LargeJsonMode = options.mode === 'min' ? 'min' : 'pretty';
  var indentOpt = options.indent || '2';
  var indentStr = indentOpt === 'tab' ? '\t' : indentOpt === '4' ? '    ' : '  ';
  var sortKeys = !!options.sortKeys;
  var previewLimit = Math.max(1, options.previewLimit == null ? 120000 : Number(options.previewLimit) || 120000);

  function byteLen(s: string): number {
    if (typeof TextEncoder !== 'undefined') return new TextEncoder().encode(s).length;
    return unescape(encodeURIComponent(s)).length;
  }

  function lineColAt(s: string, index: number): { line: number; column: number } {
    var line = 1;
    var column = 1;
    var limit = Math.max(0, Math.min(index, s.length));
    for (var i = 0; i < limit; i++) {
      if (s.charCodeAt(i) === 10) {
        line++;
        column = 1;
      } else {
        column++;
      }
    }
    return { line: line, column: column };
  }

  // Scanner used only when the engine error has no usable position.
  function scanErrorIndex(s: string): number {
    var i = 0;
    function fail(): never { throw i; }
    function ws(): void {
      while (i < s.length && (s[i] === ' ' || s[i] === '\n' || s[i] === '\r' || s[i] === '\t')) i++;
    }
    function str(): void {
      if (s[i] !== '"') fail();
      i++;
      while (i < s.length) {
        var ch = s[i];
        if (ch === '\\') {
          i += 2;
          if (i > s.length) fail();
          continue;
        }
        if (ch === '"') { i++; return; }
        if (ch < ' ') fail();
        i++;
      }
      fail();
    }
    function num(): void {
      var m = /^-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?/.exec(s.slice(i));
      if (!m || !m[0]) fail();
      i += m![0].length;
    }
    function val(): void {
      ws();
      var c = s[i];
      if (c === undefined) fail();
      if (c === '{') {
        i++;
        ws();
        if (s[i] === '}') { i++; return; }
        for (;;) {
          ws();
          str();
          ws();
          if (s[i] !== ':') fail();
          i++;
          val();
          ws();
          if (s[i] === ',') { i++; continue; }
          if (s[i] === '}') { i++; return; }
          fail();
        }
      }
      if (c === '[') {
        i++;
        ws();
        if (s[i] === ']') { i++; return; }
        for (;;) {
          val();
          ws();
          if (s[i] === ',') { i++; continue; }
          if (s[i] === ']') { i++; return; }
          fail();
        }
      }
      if (c === '"') { str(); return; }
      if (c === '-' || (c! >= '0' && c! <= '9')) { num(); return; }
      var lits = ['true', 'false', 'null'];
      for (var k = 0; k < lits.length; k++) {
        if (s.startsWith(lits[k], i)) { i += lits[k].length; return; }
      }
      fail();
    }
    try {
      val();
      ws();
      if (i < s.length) return i;
      return -1;
    } catch (e) {
      return typeof e === 'number' ? e : i;
    }
  }

  function buildErrorSnippet(s: string, line: number, column: number): string {
    var all = s.split(/\r?\n/);
    var bad = Math.max(0, Math.min(all.length - 1, line - 1));
    var start = Math.max(0, bad - 2);
    var end = Math.min(all.length, bad + 3);
    var out: string[] = [];
    for (var i = start; i < end; i++) {
      var text = (all[i] || '').replace(/\t/g, '  ');
      if (text.length > 240) text = text.slice(0, 237) + '…';
      var no = String(i + 1).padStart(4, ' ');
      out.push((i === bad ? '> ' : '  ') + no + ' | ' + text);
      if (i === bad) {
        var before = (all[i] || '').slice(0, Math.max(0, column - 1)).replace(/\t/g, '  ');
        var caretCol = Math.min(before.length + 1, 240);
        out.push('       | ' + ' '.repeat(Math.max(0, caretCol - 1)) + '^');
      }
    }
    return out.join('\n');
  }

  function sortedDeep(v: unknown): unknown {
    if (Array.isArray(v)) return v.map(sortedDeep);
    if (v && typeof v === 'object') {
      var obj = v as Record<string, unknown>;
      var keys = Object.keys(obj).sort(function (a, b) { return a < b ? -1 : a > b ? 1 : 0; });
      var res: Record<string, unknown> = {};
      for (var i = 0; i < keys.length; i++) {
        res[keys[i]] = sortedDeep(obj[keys[i]]);
      }
      return res;
    }
    return v;
  }

  function collectStats(rootVal: unknown): LargeJsonStats {
    var stats: LargeJsonStats = { keys: 0, objects: 0, arrays: 0, maxDepth: 0, values: 0 };
    var stackVals: unknown[] = [rootVal];
    var stackDepths: number[] = [0];
    while (stackVals.length) {
      var cur = stackVals.pop();
      var depth = stackDepths.pop() as number;
      if (Array.isArray(cur)) {
        stats.arrays++;
        var ad = depth + 1;
        if (ad > stats.maxDepth) stats.maxDepth = ad;
        for (var i = 0; i < cur.length; i++) {
          stackVals.push(cur[i]);
          stackDepths.push(ad);
        }
      } else if (cur && typeof cur === 'object') {
        stats.objects++;
        var od = depth + 1;
        if (od > stats.maxDepth) stats.maxDepth = od;
        var obj = cur as Record<string, unknown>;
        var keys = Object.keys(obj);
        stats.keys += keys.length;
        for (var k = 0; k < keys.length; k++) {
          stackVals.push(obj[keys[k]]);
          stackDepths.push(od);
        }
      } else {
        stats.values++;
      }
    }
    return stats;
  }

  function countLines(s: string): number {
    if (!s.length) return 0;
    var total = 1;
    for (var i = 0; i < s.length; i++) {
      if (s.charCodeAt(i) === 10) total++;
    }
    return total;
  }

  if (!input.trim()) {
    return { ok: false, message: 'Empty input — paste JSON or load a .json file first.', ms: Date.now() - t0 };
  }

  var parsed: unknown;
  try {
    parsed = JSON.parse(input);
  } catch (err) {
    var rawMsg = err && (err as Error).message ? String((err as Error).message) : 'Invalid JSON';
    var message = rawMsg
      .replace(/^JSON\.parse:\s*/i, '')
      .replace(/,?\s*"[\s\S]*"\s+is not valid JSON$/i, '')
      .replace(/,?\s*\.\.\.[\s\S]*$/i, '')
      .replace(/\s+is not valid JSON$/i, '')
      .replace(/^Unexpected token '(.)'/i, 'Unexpected token $1')
      .replace(/\s+in JSON at position \d+.*$/i, '')
      .replace(/\s+at position \d+.*$/i, '')
      .replace(/\s+at line \d+ column \d+.*$/i, '')
      .trim() || rawMsg;
    var position = -1;
    var lc = /\(line (\d+) column (\d+)\)/i.exec(rawMsg);
    if (lc) {
      var lcLine = Number(lc[1]);
      var lcCol = Number(lc[2]);
      var lines = input.split(/\r?\n/);
      var idx = 0;
      for (var li = 0; li < Math.min(lcLine - 1, lines.length); li++) idx += lines[li].length + 1;
      position = Math.min(idx + Math.max(0, lcCol - 1), input.length);
    }
    if (position < 0) {
      var pm = /position (\d+)/i.exec(rawMsg);
      if (pm) position = Math.max(0, Math.min(Number(pm[1]), input.length));
    }
    if (position < 0) {
      var scanned = scanErrorIndex(input);
      position = scanned >= 0 ? scanned : Math.min(input.length, 1);
    }
    var loc = lineColAt(input, position);
    return {
      ok: false,
      message: message,
      line: loc.line,
      column: loc.column,
      position: position,
      snippet: buildErrorSnippet(input, loc.line, loc.column),
      ms: Date.now() - t0,
    };
  }

  var output: string;
  try {
    var value = sortKeys ? sortedDeep(parsed) : parsed;
    var stringified = mode === 'min' ? JSON.stringify(value) : JSON.stringify(value, null, indentStr);
    output = typeof stringified === 'string' ? stringified : 'null';
  } catch (err) {
    return {
      ok: false,
      message: 'Could not serialize this JSON: ' + (err && (err as Error).message ? String((err as Error).message) : 'unknown error'),
      ms: Date.now() - t0,
    };
  }

  var stats = collectStats(parsed);
  var previewTruncated = output.length > previewLimit;
  return {
    ok: true,
    output: output,
    preview: previewTruncated ? output.slice(0, previewLimit) : output,
    previewTruncated: previewTruncated,
    inputBytes: byteLen(input),
    outputBytes: byteLen(output),
    outputChars: output.length,
    lineCount: countLines(output),
    ms: Date.now() - t0,
    stats: stats,
  };
}

export interface PreviewSlice {
  preview: string;
  truncated: boolean;
  shownLines: number;
  shownChars: number;
}

/**
 * Self-contained preview slicer (also serialized into the Web Worker).
 * Returns whole lines up to maxLines and maxChars; the last line may be cut
 * at maxChars for single-line minified output.
 */
export function slicePreview(text: string, maxLines = 300, maxChars = 120000): PreviewSlice {
  if (!text) return { preview: '', truncated: false, shownLines: 0, shownChars: 0 };
  var n = text.length;
  var lines = 0;
  var end = 0;
  while (end < n && lines < maxLines) {
    if (end >= maxChars) break;
    var nl = text.indexOf('\n', end);
    var next = nl === -1 ? n : nl + 1;
    if (next > maxChars && lines > 0) break;
    if (next > maxChars) {
      end = maxChars;
      lines++;
      break;
    }
    end = next;
    lines++;
    if (nl === -1) break;
  }
  if (end > 0 && text.charCodeAt(end - 1) === 10) end--;
  return {
    preview: text.slice(0, end),
    truncated: end < n,
    shownLines: lines,
    shownChars: end,
  };
}

export function largeJsonDownloadName(sourceName: string | undefined, mode: LargeJsonMode): string {
  var base = (sourceName || 'data').trim().replace(/^.*[\\/]/, '');
  base = base.replace(/\.(json|txt|geojson)$/i, '');
  base = base.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  if (!base) base = 'data';
  return base + (mode === 'min' ? '.min.json' : '.formatted.json');
}

function escapeHtmlText(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** Highlight one line of JSON for preview; every token is HTML-escaped. */
export function highlightJsonLine(line: string): string {
  var re = /"(?:\\.|[^"\\])*"|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?|\b(?:true|false|null)\b/g;
  var out = '';
  var last = 0;
  var m: RegExpExecArray | null;
  while ((m = re.exec(line))) {
    if (m.index > last) out += escapeHtmlText(line.slice(last, m.index));
    var tok = m[0];
    var cls = 'lj-num';
    if (tok.charAt(0) === '"') {
      var j = re.lastIndex;
      while (j < line.length && /\s/.test(line.charAt(j))) j++;
      cls = line.charAt(j) === ':' ? 'lj-key' : 'lj-str';
    } else if (tok === 'true' || tok === 'false') {
      cls = 'lj-bool';
    } else if (tok === 'null') {
      cls = 'lj-null';
    }
    out += '<span class="' + cls + '">' + escapeHtmlText(tok) + '</span>';
    last = re.lastIndex;
  }
  if (last < line.length) out += escapeHtmlText(line.slice(last));
  return out;
}

/** Convenience helper for tests and callers that only need the indent string. */
export function indentFor(indent: LargeJsonIndent): string {
  if (indent === 'tab') return '\t';
  if (indent === '4') return '    ';
  return '  ';
}

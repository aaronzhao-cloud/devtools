// Pure helpers shared by the image tools (client-side only, no DOM in this file).

export function humanBytes(n: number): string {
  if (!Number.isFinite(n) || n < 0) return '';
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1).replace(/\.0$/, '') + ' KB';
  return (n / (1024 * 1024)).toFixed(2).replace(/\.?0+$/, '') + ' MB';
}

export function mimeToExt(mime: string): string {
  const m = mime.toLowerCase();
  if (m === 'image/jpeg' || m === 'image/jpg') return 'jpg';
  if (m === 'image/png') return 'png';
  if (m === 'image/webp') return 'webp';
  if (m === 'image/gif') return 'gif';
  if (m === 'image/svg+xml') return 'svg';
  if (m === 'image/bmp') return 'bmp';
  if (m === 'image/x-icon' || m === 'image/vnd.microsoft.icon') return 'ico';
  return 'png';
}

/** Rename a file for a target mime type: `photo.PNG` + image/jpeg → `photo.jpg`. */
export function outputFileName(name: string, mime: string): string {
  const base = (name || 'image').replace(/\.[^./\\]+$/, '') || 'image';
  return base + '.' + mimeToExt(mime);
}

/** Parse the "Max width" box: empty → null; otherwise an integer 1–10000. */
export function parseDimension(raw: string): { ok: true; value: number | null } | { ok: false; message: string } {
  const s = raw.trim();
  if (!s) return { ok: true, value: null };
  if (!/^\d+$/.test(s)) return { ok: false, message: 'Width must be a whole number of pixels.' };
  const n = Number(s);
  if (n < 1 || n > 10000) return { ok: false, message: 'Width must be between 1 and 10000 pixels.' };
  return { ok: true, value: n };
}

type ParsedDataUrl = { ok: true; mime: string; base64: string; bytes: number } | { ok: false; message: string };

function sniffImageMime(b64: string): string {
  if (b64.startsWith('iVBORw0KGgo')) return 'image/png';
  if (b64.startsWith('/9j/')) return 'image/jpeg';
  if (b64.startsWith('R0lGOD')) return 'image/gif';
  if (b64.startsWith('UklGR')) return 'image/webp';
  if (b64.startsWith('PHN2Zy') || b64.startsWith('PD94bW')) return 'image/svg+xml';
  if (b64.startsWith('Qk0')) return 'image/bmp';
  return '';
}

/** Accepts a full `data:image/...;base64,...` URI or raw base64 image bytes. */
export function parseImageDataUrl(raw: string): ParsedDataUrl {
  let input = raw.trim();
  if (!input) return { ok: false, message: 'Paste a Base64 image or a data:image/... URI first.' };
  let mime = '';
  const dataM = /^data:([^;,]+)?(;[^,]*)?,([\s\S]*)$/i.exec(input);
  if (dataM) {
    mime = (dataM[1] || '').trim().toLowerCase();
    const params = dataM[2] || '';
    if (!/;base64/i.test(params)) return { ok: false, message: 'Only Base64 data URIs are supported (data:image/png;base64,...).' };
    input = dataM[3];
  }
  const b64 = input.replace(/\s+/g, '');
  if (!b64) return { ok: false, message: 'Paste a Base64 image or a data:image/... URI first.' };
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64) || b64.length % 4 === 1) {
    return { ok: false, message: 'That does not look like valid Base64.' };
  }
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  let bytes = 0;
  try {
    bytes = atob(padded).length;
  } catch {
    return { ok: false, message: 'That does not look like valid Base64.' };
  }
  if (!mime) mime = sniffImageMime(padded);
  if (!mime.startsWith('image/')) {
    if (mime && mime !== '') return { ok: false, message: 'Not an image: found ' + mime + ' data.' };
    return { ok: false, message: 'Could not tell which image type this Base64 is. Use a data:image/...;base64,... URI.' };
  }
  return { ok: true, mime, base64: padded, bytes };
}
export function compressionStats(originalBytes: number, resultBytes: number): { savedBytes: number; percent: number } {
  if (!(originalBytes > 0)) return { savedBytes: 0, percent: 0 };
  const savedBytes = originalBytes - resultBytes;
  return { savedBytes, percent: Math.round((savedBytes / originalBytes) * 100) };
}

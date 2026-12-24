// Email deliverability helpers: SPF / DMARC / DKIM records + raw email header analysis.
// Pure functions only (no DOM) so they can be unit-tested with node --test.

export type SpfPreset = { id: string; label: string; include: string; hint?: string };

export const SPF_PRESETS: SpfPreset[] = [
  { id: 'google', label: 'Google Workspace', include: '_spf.google.com' },
  { id: 'm365', label: 'Microsoft 365 / Outlook', include: 'spf.protection.outlook.com' },
  { id: 'godaddy', label: 'GoDaddy', include: 'secureserver.net' },
  { id: 'mailchimp', label: 'Mailchimp', include: 'servers.mcsv.net' },
  { id: 'sendgrid', label: 'SendGrid', include: 'sendgrid.net' },
  { id: 'ses', label: 'Amazon SES', include: 'amazonses.com' },
  { id: 'zoho', label: 'Zoho Mail', include: 'zoho.com' },
  { id: 'mailgun', label: 'Mailgun', include: 'mailgun.org' },
  { id: 'brevo', label: 'Brevo (Sendinblue)', include: 'spf.brevo.com' },
  { id: 'postmark', label: 'Postmark', include: 'spf.mtasv.net' },
];

export const SPF_ALL_OPTIONS: { value: string; label: string; token: string }[] = [
  { value: 'hardfail', label: 'Hard fail (-all) — recommended', token: '-all' },
  { value: 'softfail', label: 'Soft fail (~all) — testing', token: '~all' },
  { value: 'neutral', label: 'Neutral (?all)', token: '?all' },
  { value: 'none', label: 'No "all" (not recommended)', token: '' },
];

const DOMAIN_RE = /^[a-z0-9_]([a-z0-9_-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/i;

function cleanDomain(v: string): string {
  return v.trim().toLowerCase().replace(/^include:/, '').replace(/^https?:\/\//, '').replace(/\/.*$/, '');
}

export function isValidIp4(v: string): boolean {
  const [ip, prefix] = v.split('/');
  if (prefix !== undefined && !/^\d{1,2}$/.test(prefix)) return false;
  if (prefix !== undefined && Number(prefix) > 32) return false;
  const parts = ip.split('.');
  if (parts.length !== 4) return false;
  return parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255);
}

export function isValidDomain(v: string): boolean {
  return DOMAIN_RE.test(v);
}

/** Count SPF DNS-lookup mechanisms (include, a, mx, ptr, exists, redirect). */
export function spfLookupCount(record: string): number {
  const rec = record.trim().replace(/^"|"$/g, '');
  if (!/^v=spf1(\s|$)/i.test(rec)) return 0;
  const tokens = rec.split(/\s+/).slice(1);
  let n = 0;
  for (const raw of tokens) {
    const tok = raw.replace(/^[+\-~?]/, '');
    if (/^include:/i.test(tok) || /^exists:/i.test(tok) || /^redirect=/i.test(tok)) n++;
    else if (/^a(:|$)/i.test(tok) || /^mx(:|$)/i.test(tok) || /^ptr(:|$)/i.test(tok)) n++;
  }
  return n;
}

export type SpfAnalysis = {
  ok: boolean;
  error?: string;
  lookups: number;
  includes: string[];
  all?: string;
  warnings: string[];
};

export function analyzeSpf(input: string): SpfAnalysis {
  const rec = input.trim().replace(/^"|"$/g, '').trim();
  const out: SpfAnalysis = { ok: false, lookups: 0, includes: [], warnings: [] };
  if (!rec) { out.error = 'Paste an SPF record first.'; return out; }
  if (!/^v=spf1(\s|$)/i.test(rec)) {
    out.error = 'An SPF record must start with v=spf1.';
    return out;
  }
  const tokens = rec.split(/\s+/).slice(1);
  if (!tokens.length) { out.error = 'Add at least one mechanism, for example include:_spf.google.com.'; return out; }
  let allCount = 0;
  for (const raw of tokens) {
    const tok = raw.replace(/^[+\-~?]/, '');
    if (raw.startsWith('"') || raw.endsWith('"')) out.warnings.push('Remove extra quotes — paste only the TXT value.');
    if (/^include:/i.test(tok)) {
      const d = tok.slice(8).toLowerCase();
      if (!isValidDomain(d)) out.error = `Invalid include domain: ${tok}`;
      else out.includes.push(d);
    } else if (/^ip4:/i.test(tok)) {
      const v = tok.slice(4);
      if (!isValidIp4(v)) out.error = `Invalid ip4 value: ${raw}`;
    } else if (/^ip6:/i.test(tok)) {
      if (!/^[0-9a-f:]+(\/\d{1,3})?$/i.test(tok.slice(4))) out.error = `Invalid ip6 value: ${raw}`;
    } else if (/^all$/i.test(tok)) {
      allCount++;
      out.all = raw[0] === '+' || /^all$/i.test(raw) ? '+all' : raw[0] + 'all';
    } else if (/^redirect=/i.test(tok)) {
      if (!isValidDomain(tok.slice(9))) out.error = `Invalid redirect domain: ${raw}`;
    } else if (/^[a-z0-9._-]+$/i.test(tok) || /^[+\-~?]?[a-z0-9][a-z0-9._-]*\.[a-z]{2,}$/i.test(tok)) {
      out.warnings.push(`Unknown mechanism or modifier: ${raw}`);
    }
  }
  if (allCount > 1) out.warnings.push('More than one "all" mechanism — only the first one is evaluated.');
  if (!out.all) out.warnings.push('No "all" mechanism at the end. Most senders should end with ~all or -all.');
  out.lookups = spfLookupCount(rec);
  if (out.lookups > 10) out.warnings.push(`This record uses ${out.lookups} DNS lookups. SPF allows at most 10 — receivers will return permerror.`);
  out.ok = !out.error;
  return out;
}

export type SpfOptions = {
  includes: string[];
  ip4?: string[];
  ip6?: string[];
  mx?: boolean;
  a?: boolean;
  ptr?: boolean;
  redirect?: string;
  all?: string; // hardfail | softfail | neutral | none
};

export function buildSpfRecord(o: SpfOptions): { ok: boolean; record?: string; lookups?: number; error?: string; warnings: string[] } {
  const warnings: string[] = [];
  const parts: string[] = ['v=spf1'];
  const includes: string[] = [];
  for (const raw of o.includes || []) {
    for (const piece of String(raw).split(/[\s,]+/)) {
      if (!piece.trim()) continue;
      const d = cleanDomain(piece);
      if (includes.includes(d)) continue;
      if (!isValidDomain(d)) return { ok: false, error: `Invalid include domain: ${piece}`, warnings };
      includes.push(d);
    }
  }
  const ip4s = (o.ip4 || []).map((s) => s.trim()).filter(Boolean);
  const ip6s = (o.ip6 || []).map((s) => s.trim()).filter(Boolean);
  for (const v of ip4s) if (!isValidIp4(v)) return { ok: false, error: `Invalid IPv4 address or CIDR: ${v}`, warnings };
  for (const v of ip6s) if (!/^[0-9a-f:]+(\/\d{1,3})?$/i.test(v)) return { ok: false, error: `Invalid IPv6 address or CIDR: ${v}`, warnings };
  for (const d of includes) parts.push(`include:${d}`);
  for (const v of ip4s) parts.push(`ip4:${v}`);
  for (const v of ip6s) parts.push(`ip6:${v}`);
  if (o.mx) parts.push('mx');
  if (o.a) parts.push('a');
  if (o.ptr) parts.push('ptr');
  if (o.redirect && o.redirect.trim()) {
    const d = cleanDomain(o.redirect);
    if (!isValidDomain(d)) return { ok: false, error: `Invalid redirect domain: ${o.redirect}`, warnings };
    parts.push(`redirect=${d}`);
  }
  const allToken = SPF_ALL_OPTIONS.find((x) => x.value === (o.all || 'hardfail'))?.token ?? '-all';
  if (allToken) parts.push(allToken);
  const record = parts.join(' ');
  const lookups = spfLookupCount(record);
  if (lookups > 10) warnings.push(`This record uses ${lookups} DNS lookups. SPF allows at most 10 — remove an include or use a flattening service.`);
  if (o.redirect && allToken) warnings.push('Use either redirect= or an "all" mechanism, not both.');
  return { ok: true, record, lookups, warnings };
}

// ---------------- DMARC ----------------

export const DMARC_POLICIES = [
  { value: 'none', label: 'none — monitor only' },
  { value: 'quarantine', label: 'quarantine — send to spam' },
  { value: 'reject', label: 'reject — block outright' },
] as const;

export type DmarcOptions = {
  policy: string;
  subdomainPolicy?: string;
  pct?: number | string;
  rua?: string;
  ruf?: string;
  fo?: string;
  adkim?: string;
  aspf?: string;
  ri?: number | string;
};

function normMailto(v: string): string {
  return v
    .split(/[,\s]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x) => (/^mailto:/i.test(x) ? x : `mailto:${x}`))
    .join(',');
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function buildDmarcRecord(o: DmarcOptions): { ok: boolean; record?: string; error?: string; warnings: string[] } {
  const warnings: string[] = [];
  const policy = (o.policy || 'none').toLowerCase();
  if (!['none', 'quarantine', 'reject'].includes(policy)) return { ok: false, error: 'Policy must be none, quarantine or reject.', warnings };
  const tags: string[] = ['v=DMARC1', `p=${policy}`];
  if (o.subdomainPolicy && o.subdomainPolicy !== policy) {
    if (!['none', 'quarantine', 'reject'].includes(o.subdomainPolicy)) return { ok: false, error: 'Invalid subdomain policy.', warnings };
    tags.push(`sp=${o.subdomainPolicy}`);
  }
  if (o.pct !== undefined && o.pct !== '' && o.pct !== null) {
    const n = Number(o.pct);
    if (!Number.isInteger(n) || n < 0 || n > 100) return { ok: false, error: 'pct must be a whole number between 0 and 100.', warnings };
    if (n < 100) {
      tags.push(`pct=${n}`);
      warnings.push(`pct=${n} means ${100 - n}% of failing mail is not covered by the policy. Use 100 unless you are ramping up.`);
    }
  }
  if (o.rua && o.rua.trim()) {
    const v = normMailto(o.rua);
    for (const part of v.split(',')) {
      const addr = part.replace(/^mailto:/i, '').split('!')[0];
      if (!EMAIL_RE.test(addr)) return { ok: false, error: `Invalid report address: ${part}`, warnings };
    }
    tags.push(`rua=${v}`);
  } else {
    warnings.push('No rua= address: you will not receive aggregate DMARC reports.');
  }
  if (o.ruf && o.ruf.trim()) {
    const v = normMailto(o.ruf);
    tags.push(`ruf=${v}`);
  }
  if (o.fo && o.fo.trim()) {
    const fo = o.fo.trim().toLowerCase();
    if (!/^[01dDs]+$/.test(fo)) return { ok: false, error: 'fo must be a combination of 0, 1, d and s.', warnings };
    tags.push(`fo=${fo}`);
  }
  if (o.adkim && ['r', 's'].includes(o.adkim)) tags.push(`adkim=${o.adkim}`);
  if (o.aspf && ['r', 's'].includes(o.aspf)) tags.push(`aspf=${o.aspf}`);
  if (o.ri !== undefined && o.ri !== '' && o.ri !== null) {
    const n = Number(o.ri);
    if (!Number.isInteger(n) || n < 60) return { ok: false, error: 'ri (report interval in seconds) must be 60 or more.', warnings };
    tags.push(`ri=${n}`);
  }
  if (policy === 'reject') warnings.push('p=reject blocks failing mail completely. Start with p=none for 1–2 weeks to confirm legitimate senders pass first.');
  return { ok: true, record: tags.join('; '), warnings };
}

export type DmarcAnalysis = { ok: boolean; error?: string; tags: Record<string, string>; warnings: string[] };

export function analyzeDmarc(input: string): DmarcAnalysis {
  const rec = input.trim().replace(/^"|"$/g, '').trim();
  const out: DmarcAnalysis = { ok: false, tags: {}, warnings: [] };
  if (!rec) { out.error = 'Paste a DMARC record first.'; return out; }
  if (!/^v=DMARC1\b/i.test(rec)) { out.error = 'A DMARC record must start with v=DMARC1.'; return out; }
  const parts = rec.split(';').map((s) => s.trim()).filter(Boolean);
  for (const part of parts) {
    const eq = part.indexOf('=');
    if (eq < 1) { out.warnings.push(`Could not parse tag: ${part}`); continue; }
    const k = part.slice(0, eq).trim().toLowerCase();
    const v = part.slice(eq + 1).trim();
    if (out.tags[k] !== undefined) out.warnings.push(`Duplicate tag: ${k}`);
    out.tags[k] = v;
  }
  if (!out.tags.p) out.error = 'Missing p= tag (none, quarantine or reject).';
  else if (!['none', 'quarantine', 'reject'].includes(out.tags.p.toLowerCase())) out.error = `Invalid p value: ${out.tags.p}`;
  if (out.tags.sp && !['none', 'quarantine', 'reject'].includes(out.tags.sp.toLowerCase())) out.error = `Invalid sp value: ${out.tags.sp}`;
  if (out.tags.pct !== undefined) {
    const n = Number(out.tags.pct);
    if (!Number.isInteger(n) || n < 0 || n > 100) out.error = 'pct must be a whole number 0–100.';
  }
  if (!out.tags.rua) out.warnings.push('No rua= tag: you will not get aggregate reports.');
  for (const k of Object.keys(out.tags)) {
    if (!['v', 'p', 'sp', 'pct', 'rua', 'ruf', 'fo', 'adkim', 'aspf', 'ri', 'rf'].includes(k)) out.warnings.push(`Unknown tag: ${k}`);
  }
  out.ok = !out.error;
  return out;
}

// ---------------- DKIM ----------------

export type DkimOptions = { selector: string; publicKeyBase64: string; keyType?: 'rsa' | 'ed25519'; flags?: string[]; hash?: string[]; notes?: string };

export function buildDkimRecord(o: DkimOptions): { ok: boolean; record?: string; error?: string; warnings: string[] } {
  const warnings: string[] = [];
  const selector = (o.selector || '').trim().toLowerCase();
  if (selector && !/^[a-z0-9]([a-z0-9._-]*[a-z0-9])?$/.test(selector)) {
    return { ok: false, error: 'Selector can contain letters, digits, dots, hyphens and underscores only (e.g. "google" or "s1").', warnings };
  }
  const p = (o.publicKeyBase64 || '').replace(/\s+/g, '');
  if (!p) return { ok: false, error: 'Public key is empty. Generate a key pair first.', warnings };
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(p) || p.length % 4 !== 0) return { ok: false, error: 'Public key must be base64 (no headers, no spaces).', warnings };
  const tags: string[] = ['v=DKIM1', `k=${o.keyType || 'rsa'}`];
  if (o.hash && o.hash.length) tags.push(`h=${o.hash.join(':')}`);
  if (o.flags && o.flags.length) tags.push(`s=${o.flags.join(':')}`);
  tags.push(`p=${p}`);
  if (o.notes && o.notes.trim()) tags.push(`n=${o.notes.trim().replace(/\s+/g, ' ')}`);
  if (p.length > 400) warnings.push('Long key: some DNS panels split TXT values over several strings. Paste the whole value and let your DNS host chunk it.');
  return { ok: true, record: tags.join('; '), warnings };
}

export type DkimAnalysis = { ok: boolean; error?: string; tags: Record<string, string>; warnings: string[] };

export function analyzeDkim(input: string): DkimAnalysis {
  const rec = input.trim().replace(/^"|"$/g, '').trim();
  const out: DkimAnalysis = { ok: false, tags: {}, warnings: [] };
  if (!rec) { out.error = 'Paste a DKIM TXT record first.'; return out; }
  if (/^v=DKIM1\b/i.test(rec) || /^k=/i.test(rec) || /^p=/i.test(rec)) {
    for (const part of rec.split(';')) {
      const t = part.trim();
      if (!t) continue;
      const eq = t.indexOf('=');
      if (eq < 1) { out.warnings.push(`Could not parse tag: ${t}`); continue; }
      const k = t.slice(0, eq).trim().toLowerCase();
      let v = t.slice(eq + 1).trim();
      if (k === 'p') v = v.replace(/\s+/g, '');
      out.tags[k.toLowerCase()] = v;
    }
  } else {
    // Bare public key pasted
    const bare = rec.replace(/\s+/g, '');
    if (/^[A-Za-z0-9+/]+={0,2}$/.test(bare) && bare.length % 4 === 0) {
      out.tags.p = bare;
      out.warnings.push('Pasted a bare public key: a full DKIM record should start with v=DKIM1; k=rsa; p=…');
    } else {
      out.error = 'Not a DKIM record. It should look like v=DKIM1; k=rsa; p=MIIBIjANBg…';
      return out;
    }
  }
  if (out.tags.v && out.tags.v.toUpperCase() !== 'DKIM1') out.error = `Unsupported version tag: ${out.tags.v}`;
  const k = (out.tags.k || 'rsa').toLowerCase();
  if (!['rsa', 'ed25519'].includes(k)) out.error = `Unsupported key type: ${out.tags.k}`;
  if (out.tags.p === undefined) out.error = 'Missing p= public key tag.';
  else if (!out.tags.p) out.warnings.push('p= is empty, which revokes the key (used to disable a selector).');
  else if (!/^[A-Za-z0-9+/]+={0,2}$/.test(out.tags.p) || out.tags.p.length % 4 !== 0) out.error = 'p= is not valid base64.';
  if (out.tags.p && k === 'rsa') {
    const bytes = Math.floor((out.tags.p.replace(/=+$/, '').length * 3) / 4);
    if (bytes < 200) out.warnings.push('This looks smaller than a 2048-bit RSA key. Most providers now require 2048 bits.');
  }
  out.ok = !out.error;
  return out;
}

function bufToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin);
}

function bufToPem(buf: ArrayBuffer, label: string): string {
  const b64 = bufToBase64(buf);
  const lines = b64.match(/.{1,64}/g) || [];
  return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----\n`;
}

/** Generate a DKIM RSA-2048 key pair in the browser (WebCrypto). Returns the SPKI base64 for p= and a PKCS#8 private key PEM. */
export async function generateDkimKeyPair(bits: 1024 | 2048 = 2048): Promise<{ publicKeyBase64: string; privateKeyPem: string }> {
  const subtle = globalThis.crypto?.subtle;
  if (!subtle) throw new Error('WebCrypto is not available in this browser.');
  const kp = await subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: bits, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  );
  const spki = await subtle.exportKey('spki', kp.publicKey);
  const pkcs8 = await subtle.exportKey('pkcs8', kp.privateKey);
  return { publicKeyBase64: bufToBase64(spki), privateKeyPem: bufToPem(pkcs8, 'PRIVATE KEY') };
}

// ---------------- Raw email header analysis ----------------

export type ReceivedHop = {
  raw: string;
  from?: string;
  by?: string;
  with?: string;
  id?: string;
  date?: string;
  timestamp: number | null;
  delaySeconds: number | null;
};

export type EmailHeaderReport = {
  headers: { name: string; value: string }[];
  received: ReceivedHop[];
  auth: { spf?: string; dkim?: string; dmarc?: string; details: string[] };
  summary: { subject?: string; from?: string; to?: string; date?: string; messageId?: string; returnPath?: string; replyTo?: string; senderIp?: string; dkimSigned: boolean };
  issues: string[];
};

function headerMap(headers: { name: string; value: string }[], name: string): string[] {
  const n = name.toLowerCase();
  return headers.filter((h) => h.name.toLowerCase() === n).map((h) => h.value);
}

function parseHop(raw: string): ReceivedHop {
  const hop: ReceivedHop = { raw: raw.replace(/\s+/g, ' ').trim(), timestamp: null, delaySeconds: null };
  const head = hop.raw.split(';')[0];
  const mFrom = /\bfrom\s+([^\s;()]+)/i.exec(head);
  const mBy = /\bby\s+([^\s;()]+)/i.exec(head);
  const mWith = /\bwith\s+([^\s;()]+)/i.exec(head);
  const mId = /\bid\s+([^\s;()]+)/i.exec(head);
  if (mFrom) hop.from = mFrom[1].replace(/[();]/g, '');
  if (mBy) hop.by = mBy[1].replace(/[();]/g, '');
  if (mWith) hop.with = mWith[1].replace(/[();]/g, '');
  if (mId) hop.id = mId[1].replace(/[();]/g, '');
  const semi = hop.raw.lastIndexOf(';');
  if (semi >= 0) {
    const dateStr = hop.raw.slice(semi + 1).trim();
    hop.date = dateStr;
    const ts = Date.parse(dateStr);
    if (!Number.isNaN(ts)) hop.timestamp = ts;
  }
  return hop;
}

export function analyzeEmailHeaders(raw: string): EmailHeaderReport {
  const text = raw.replace(/\r\n?/g, '\n').trim();
  const report: EmailHeaderReport = { headers: [], received: [], auth: { details: [] }, summary: { dkimSigned: false }, issues: [] };
  if (!text) { report.issues.push('Paste the full email headers first.'); return report; }

  const headerBlock = text.split(/\n\s*\n/, 1)[0];
  const lines = headerBlock.split('\n');
  const unfolded: string[] = [];
  for (const line of lines) {
    if (/^[ \t]/.test(line) && unfolded.length) unfolded[unfolded.length - 1] += ' ' + line.trim();
    else if (line.trim()) unfolded.push(line.replace(/\s+$/, ''));
  }
  for (const line of unfolded) {
    const idx = line.indexOf(':');
    if (idx < 1) continue;
    report.headers.push({ name: line.slice(0, idx).trim(), value: line.slice(idx + 1).trim() });
  }
  const headers = report.headers;
  if (!headers.length) { report.issues.push('No RFC 822 headers found — start the paste at the first header line (usually "Received:" or "Delivered-To:").'); return report; }

  // Received hops: newest first in the header block, so reverse for chronological order.
  const receivedRaw = headerMap(headers, 'received').map((v) => parseHop(v));
  const chain = receivedRaw.slice().reverse();
  let prev: number | null = null;
  for (const hop of chain) {
    if (hop.timestamp !== null) {
      if (prev !== null) hop.delaySeconds = Math.max(0, Math.round((hop.timestamp - prev) / 1000));
      prev = hop.timestamp;
    }
  }
  report.received = chain;

  // Authentication results
  const authHeaders = [...headerMap(headers, 'authentication-results'), ...headerMap(headers, 'arc-authentication-results')];
  for (const h of authHeaders) {
    report.auth.details.push(h);
    for (const key of ['spf', 'dkim', 'dmarc'] as const) {
      const m = new RegExp(`\\b${key}\\s*=\\s*([a-z]+)`, 'i').exec(h);
      if (m && !report.auth[key]) report.auth[key] = m[1].toLowerCase();
    }
  }
  const spfHeader = headerMap(headers, 'received-spf')[0];
  if (spfHeader) {
    report.auth.details.push(`Received-SPF: ${spfHeader}`);
    const m = /^\s*([a-z]+)/i.exec(spfHeader);
    if (m && !report.auth.spf) report.auth.spf = m[1].toLowerCase();
  }
  report.summary.dkimSigned = headerMap(headers, 'dkim-signature').length > 0;

  report.summary.subject = headerMap(headers, 'subject')[0];
  report.summary.from = headerMap(headers, 'from')[0];
  report.summary.to = headerMap(headers, 'to')[0];
  report.summary.date = headerMap(headers, 'date')[0];
  report.summary.messageId = headerMap(headers, 'message-id')[0];
  report.summary.returnPath = headerMap(headers, 'return-path')[0];
  report.summary.replyTo = headerMap(headers, 'reply-to')[0];

  const allText = headers.map((h) => h.value).join(' ');
  const ipMatches = allText.match(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g) || [];
  const publicIp = ipMatches.filter((ip) => !/^(10\.|127\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|0\.0\.0\.0)/.test(ip));
  report.summary.senderIp = publicIp[0] || ipMatches[0];

  // Plain-language issues
  if (!report.received.length) report.issues.push('No Received headers: you may have pasted only part of the message, or this is an outgoing draft.');
  else if (report.received.length <= 1) report.issues.push('Only one Received hop: headers look truncated. Copy from the very first header line.');
  if (!authHeaders.length && !spfHeader) report.issues.push('No Authentication-Results header: the receiving provider did not record SPF/DKIM/DMARC results (or headers are incomplete).');
  if (report.auth.spf && !['pass', 'none'].includes(report.auth.spf)) report.issues.push(`SPF result is "${report.auth.spf}" — the sending IP is not authorised by the domain's SPF record.`);
  if (report.auth.dkim && report.auth.dkim !== 'pass') report.issues.push(`DKIM result is "${report.auth.dkim}" — signature missing or the key/selector does not match.`);
  if (report.auth.dmarc && !['pass', 'none'].includes(report.auth.dmarc)) report.issues.push(`DMARC result is "${report.auth.dmarc}" — align SPF or DKIM with the From: domain.`);
  if (!report.auth.dkim && !report.summary.dkimSigned) report.issues.push('No DKIM-Signature header: the message was not signed.');
  const slow = report.received.filter((h) => h.delaySeconds !== null && h.delaySeconds >= 300);
  if (slow.length) report.issues.push(`${slow.length} hop(s) took 5 minutes or more — check the slow server before blaming spam filters.`);
  return report;
}

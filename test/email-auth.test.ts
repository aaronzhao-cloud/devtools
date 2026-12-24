import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeSpf, buildSpfRecord, spfLookupCount,
  buildDmarcRecord, analyzeDmarc,
  buildDkimRecord, analyzeDkim, generateDkimKeyPair,
  analyzeEmailHeaders,
} from '../src/lib/email-auth.ts';

test('spf: builds record with presets, ip4, all and counts lookups', () => {
  const r = buildSpfRecord({ includes: ['_spf.google.com', 'spf.protection.outlook.com', 'include:_spf.google.com'], ip4: ['203.0.113.10'], mx: true, all: 'hardfail' });
  assert.equal(r.ok, true);
  assert.equal(r.record, 'v=spf1 include:_spf.google.com include:spf.protection.outlook.com ip4:203.0.113.10 mx -all');
  assert.equal(r.lookups, 3); // 2 includes + mx
  assert.equal(spfLookupCount(r.record!), 3);
});

test('spf: warns above 10 DNS lookups and rejects bad input', () => {
  const many = Array.from({ length: 11 }, (_, i) => `include:s${i}.example.com`);
  const r = buildSpfRecord({ includes: many, all: 'hardfail' });
  assert.equal(r.ok, true);
  assert.equal(r.lookups, 11);
  assert.match(r.warnings.join(' '), /at most 10/);
  assert.equal(buildSpfRecord({ includes: ['not a domain'] }).ok, false);
  assert.equal(buildSpfRecord({ includes: ['_spf.google.com'], ip4: ['999.1.1.1'] }).ok, false);
});

test('spf: analyze detects missing all, invalid include, quoted record', () => {
  assert.equal(analyzeSpf('v=spf1 include:_spf.google.com ~all').ok, true);
  const a = analyzeSpf('v=spf1 include:_spf.google.com');
  assert.equal(a.ok, true);
  assert.match(a.warnings.join(' '), /No "all"/);
  assert.equal(analyzeSpf('spf2.0/pra include:x.com').ok, false);
  const bad = analyzeSpf('v=spf1 include:bad..com -all');
  assert.equal(bad.ok, false);
  const q = analyzeSpf('"v=spf1 include:_spf.google.com -all"');
  assert.equal(q.ok, true);
  assert.equal(q.lookups, 1);
});

test('dmarc: builds minimal and full records, validates pct/rua', () => {
  assert.equal(buildDmarcRecord({ policy: 'none' }).record, 'v=DMARC1; p=none');
  const full = buildDmarcRecord({ policy: 'quarantine', subdomainPolicy: 'reject', pct: 100, rua: 'dmarc@example.com,mailto:reports@example.com', fo: '1', adkim: 's', aspf: 'r', ri: 3600 });
  assert.equal(full.ok, true);
  assert.equal(full.record, 'v=DMARC1; p=quarantine; sp=reject; rua=mailto:dmarc@example.com,mailto:reports@example.com; fo=1; adkim=s; aspf=r; ri=3600');
  assert.equal(buildDmarcRecord({ policy: 'bogus' }).ok, false);
  assert.equal(buildDmarcRecord({ policy: 'none', pct: 120 }).ok, false);
  assert.equal(buildDmarcRecord({ policy: 'reject' }).warnings.length > 0, true);
});

test('dmarc: analyze validates tag set and flags missing rua', () => {
  const ok = analyzeDmarc('v=DMARC1; p=reject; rua=mailto:a@example.com; pct=100');
  assert.equal(ok.ok, true);
  assert.equal(ok.tags.p, 'reject');
  assert.equal(analyzeDmarc('p=reject').ok, false);
  assert.equal(analyzeDmarc('v=DMARC1; p=maybe').ok, false);
  assert.match(analyzeDmarc('v=DMARC1; p=none').warnings.join(' '), /rua/);
});

test('dkim: builds record from base64 key and validates', () => {
  const r = buildDkimRecord({ selector: 'google', publicKeyBase64: 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA' });
  assert.equal(r.ok, true);
  assert.match(r.record!, /^v=DKIM1; k=rsa; p=MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA$/);
  assert.equal(buildDkimRecord({ selector: 'google', publicKeyBase64: '' }).ok, false);
  assert.equal(buildDkimRecord({ selector: 'bad selector', publicKeyBase64: 'AAAA' }).ok, false);
  assert.equal(buildDkimRecord({ selector: 's1', publicKeyBase64: 'not base64!' }).ok, false);
});

test('dkim: analyze accepts full record, rejects wrong version/bad p', () => {
  const ok = analyzeDkim('v=DKIM1; k=rsa; p=MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA');
  assert.equal(ok.ok, true);
  assert.equal(ok.tags.k, 'rsa');
  assert.equal(analyzeDkim('v=DKIM2; p=AAAA').ok, false);
  assert.equal(analyzeDkim('v=DKIM1; k=rsa; p=***').ok, false);
  assert.match(analyzeDkim('v=DKIM1; k=rsa; p=AAAA').warnings.join(' '), /2048/);
});

test('dkim: generateDkimKeyPair returns SPKI base64 + PKCS8 PEM', async () => {
  const kp = await generateDkimKeyPair(2048);
  assert.match(kp.publicKeyBase64, /^MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8A/);
  assert.match(kp.privateKeyPem, /^-----BEGIN PRIVATE KEY-----/);
  assert.match(kp.privateKeyPem, /-----END PRIVATE KEY-----/);
  const r = buildDkimRecord({ selector: 's1', publicKeyBase64: kp.publicKeyBase64 });
  assert.equal(r.ok, true);
});

test('email headers: parses Received chain, delays, auth results and issues', () => {
  const raw = [
    'Delivered-To: alice@example.com',
    'Received: by mx2.example.com with SMTP id abc123 for <alice@example.com>; Mon, 22 Dec 2025 10:02:00 +0000',
    'Received: from mail-sender.example.org (mail-sender.example.org [203.0.113.25]) by mx1.example.com with ESMTPS id xyz; Mon, 22 Dec 2025 10:00:30 +0000',
    'Received: from app.local (app.local [10.0.0.5]) by mail-sender.example.org with ESMTP id 12345; Mon, 22 Dec 2025 12:00:00 +0800',
    'Authentication-Results: mx1.example.com; spf=pass smtp.mailfrom=example.org; dkim=fail header.d=example.org; dmarc=pass header.from=example.org',
    'DKIM-Signature: v=1; a=rsa-sha256; d=example.org; s=s1; b=fake',
    'From: Bob <bob@example.org>',
    'To: Alice <alice@example.com>',
    'Subject: Invoice 1024',
    'Date: Mon, 22 Dec 2025 04:00:00 +0000',
    'Message-ID: <abc123@example.org>',
    'Return-Path: <bounce@example.org>',
    '',
    'Body text here',
  ].join('\r\n');
  const r = analyzeEmailHeaders(raw);
  assert.equal(r.headers.length, 12);
  assert.equal(r.received.length, 3);
  // chronological order: oldest first
  assert.match(r.received[0].raw, /app\.local/);
  assert.match(r.received[2].raw, /mx2\.example\.com/);
  assert.equal(r.received[0].timestamp !== null, true);
  // hop 1 -> hop 2 is 30 seconds, hop 2 -> hop 3 is 90 seconds
  assert.equal(r.received[1].delaySeconds, 21630);
  assert.equal(r.received[2].delaySeconds, 90);
  assert.equal(r.auth.spf, 'pass');
  assert.equal(r.auth.dkim, 'fail');
  assert.equal(r.auth.dmarc, 'pass');
  assert.equal(r.summary.subject, 'Invoice 1024');
  assert.equal(r.summary.dkimSigned, true);
  assert.equal(r.summary.senderIp, '203.0.113.25');
  assert.match(r.issues.join(' '), /DKIM result is "fail"/);
});

test('email headers: empty and truncated input gives plain issues, no crash', () => {
  const empty = analyzeEmailHeaders('');
  assert.match(empty.issues[0], /Paste the full email headers/);
  const short = analyzeEmailHeaders('From: a@b.com\nSubject: hi');
  assert.match(short.issues.join(' '), /No Received headers/);
});

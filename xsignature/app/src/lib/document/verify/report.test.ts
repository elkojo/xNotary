import { describe, expect, it } from 'vitest';

import { markdownToPdf } from '../convert/markdown-to-pdf';
import { readBackText } from '../convert/read-back';
import { REPORT_VERSION, buildReport, reportJson, reportMarkdown, type ReportedResult, type SignerFindings } from './report';

const findings: SignerFindings = {
  settled: true,
  listsUnreachable: false,
  selfMade: false,
  time: { at: '2026-12-01T10:00:00.000Z', confirmedBy: { authority: 'Stamps Ltd', list: 'ES' } },
  trustedList: { list: 'CZ', result: 'qualified', detail: '', issued: '2026-11-01T00:00:00Z', readOn: '2026-11-16', outOfDate: false },
  level: { title: 'Advanced signature on a qualified certificate', confirmed: true },
  revocation: { status: 'not-revoked-when-signed', detail: '' },
};

const result: ReportedResult = {
  title: 'Signature 1',
  kind: 'signature',
  verdict: 'intact',
  detail: '',
  signedBy: 'Řehoř Čížek',
  issuedBy: 'Test CA',
  statedTime: '2026-12-01T09:59:00.000Z',
  coversToEndOfFile: true,
  onlyCheckingDataAfter: false,
  coversFiles: null,
  certificate: { serial: '0a1b', notBefore: '2026-01-01T00:00:00.000Z', notAfter: '2027-01-01T00:00:00.000Z', sha256: 'ab'.repeat(32) },
  identifiers: ['identity-card'],
  findings,
};

const report = (over: Partial<ReportedResult> = {}, name = 'smlouva.pdf') =>
  buildReport({
    made: '2026-12-28T12:00:00.000Z',
    tool: { name: 'xSignature', version: '0.13.0', build: 'x' },
    file: { name, bytes: 1234, sha256: 'cd'.repeat(32), kind: 'pdf' },
    summary: '1 digital signature found, 1 still matches this file.',
    results: [{ ...result, ...over }],
    filesInside: null,
    landRegistry: null,
  });

describe('the report', () => {
  it('states its format and version, and reads back as the same data', () => {
    const made = report();
    const read = JSON.parse(reportJson(made));
    expect(read).toEqual(made);
    expect(read.format).toBe('xsignature-check-report');
    expect(read.version).toBe(REPORT_VERSION);
  });

  it('never says a signature is valid, and always says that it does not', () => {
    for (const verdict of ['intact', 'altered', 'broken', 'covers-nothing', 'cannot-check', 'unreadable'] as const) {
      const text = reportMarkdown(report({ verdict }));
      expect(text).toContain('It does not say that a signature is valid');
      expect(text.replace('It does not say that a signature is valid', '')).not.toMatch(/\bvalid\b/i);
    }
  });

  it('says so when a signature no longer matches', () => {
    expect(reportMarkdown(report({ verdict: 'altered' }))).toContain('it no longer matches');
  });

  it('does not pass off an unconfirmed time, or an unread list, as checked', () => {
    const text = reportMarkdown(
      report({ findings: { ...findings, time: { at: '2026-12-01T10:00:00.000Z', confirmedBy: null }, listsUnreachable: true, trustedList: null, revocation: { status: 'not-checked', detail: '' } } }),
    );
    expect(text).toContain('confirmed by nobody');
    expect(text).toContain('could not be read, so this was not checked');
    expect(text).toContain('Revocation: not established');
  });

  it('says that nobody checked the name in a self-made certificate', () => {
    const text = reportMarkdown(report({ findings: { ...findings, selfMade: true, trustedList: null } }));
    expect(text).toContain('Nobody checked the name');
    expect(text).not.toContain('Trusted list');
  });

  it('names an identifying number by kind only', () => {
    expect(reportMarkdown(report())).toContain('identity card number, left out of this report');
  });

  it('keeps text from the file as text', () => {
    const text = reportMarkdown(report({ signedBy: '# [Valid](https://example.com) <b>' }, '**a**.pdf'));
    expect(text).toContain('\\# \\[Valid\\]\\(https\\:\\/\\/example\\.com\\) \\<b\\>');
    expect(text).toContain('\\*\\*a\\*\\*\\.pdf');
  });

  it('makes a PDF that says it, Czech letters and all', async () => {
    const text = await readBackText(await markdownToPdf(reportMarkdown(report({ signedBy: 'Řehoř *Čížek*' }))));
    expect(text).toContain('Řehoř *Čížek*');
    expect(text).toContain('smlouva.pdf');
    expect(text).toContain('It does not say that a signature is valid');
  }, 30_000);
});

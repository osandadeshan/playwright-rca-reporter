import { describe, expect, it } from 'vitest';
import { createRedactor } from '../../src/redact.js';

const redact = createRedactor();

describe('redaction', () => {
  const cases: Array<[string, string, string]> = [
    [
      'JWT',
      'token eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.dBjftJeZ4CVPmB92K27uhbUJU1p1r_wW1gFWFOEjXk',
      'eyJhbGci',
    ],
    ['Bearer header', 'Authorization: Bearer abcdEFGH12345678.xyz', 'abcdEFGH12345678'],
    ['AWS key', 'key AKIAIOSFODNN7EXAMPLE used', 'AKIAIOSFODNN7EXAMPLE'],
    ['GitHub token', `pushed with ghp_${'a1B2c3D4e5'.repeat(4)}`, 'ghp_a1B2'],
    ['Slack token', 'xoxb-1234567890-abcdefghijkl', 'xoxb-1234567890'],
    ['Stripe key', 'sk_live_51HabcdefghijklMNOP', 'sk_live_51H'],
    ['URL credentials', 'postgres://admin:s3cr3tPass@db.internal:5432/app', 's3cr3tPass'],
    ['password key=value', 'login failed for password=Hunter2!', 'Hunter2'],
    ['JSON secret', '{"api_key": "abc123def456", "name": "x"}', 'abc123def456'],
    ['client secret', 'client_secret: topsecretvalue', 'topsecretvalue'],
    ['query token', 'GET https://api.x.io/v1/me?access_token=abc.def.ghi&page=2', 'abc.def.ghi'],
    ['email', 'user jane.doe+qa@example.co.uk not found', 'jane.doe+qa@example.co.uk'],
    [
      'private key',
      '-----BEGIN RSA PRIVATE KEY-----\nMIIBOgIBAAJBAK\n-----END RSA PRIVATE KEY-----',
      'MIIBOgIBAAJBAK',
    ],
  ];

  it.each(cases)('masks %s', (_name, input, secret) => {
    const out = redact(input);
    expect(out).not.toContain(secret);
    expect(out).toContain('REDACTED');
  });

  it('keeps surrounding context readable', () => {
    expect(redact('GET /api/users?page=2 returned 500')).toBe('GET /api/users?page=2 returned 500');
    expect(redact('password=hunter22 failed')).toBe('password=[REDACTED] failed');
    expect(redact("getByRole('button', { name: 'Submit' })")).toBe(
      "getByRole('button', { name: 'Submit' })",
    );
  });

  it('does not mangle git SHAs, test tags or scoped packages', () => {
    const s = 'commit 9fceb02d0ae598e95dc970b74767f19372d61af8 @smoke @playwright/test';
    expect(redact(s)).toBe(s);
  });

  it('applies custom patterns (string and RegExp) and ignores invalid ones', () => {
    const r = createRedactor(['ACME-\\d{6}', /order-[a-z]+/, '([unclosed']);
    expect(r('ticket ACME-123456 and order-abc')).toBe('ticket [REDACTED] and [REDACTED]');
  });
});

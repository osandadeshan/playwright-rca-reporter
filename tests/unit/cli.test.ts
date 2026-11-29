import { existsSync, mkdtempSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { main } from '../../src/cli-main.js';
import { computeTotals } from '../../src/collector.js';
import { SCHEMA_VERSION, type RunData } from '../../src/types.js';
import { sample } from '../helpers/builders.js';

const tmp = (): string => mkdtempSync(path.join(os.tmpdir(), 'rca-cli-'));

function runFile(dir: string, id: string): string {
  const tests = [sample({ id, message: `Error: boom ${id}` })];
  const run: RunData = {
    schemaVersion: SCHEMA_VERSION,
    startedAt: '2025-01-01T00:00:00Z',
    durationMs: 1,
    status: 'failed',
    environment: { node: 'v20', os: 'linux', projects: [], workers: 1, ci: false },
    totals: computeTotals(tests),
    tests,
    globalErrors: [],
  };
  mkdirSync(dir, { recursive: true });
  writeFileSync(path.join(dir, 'rca-report.json'), JSON.stringify(run));
  return dir;
}

async function quiet<T>(fn: () => Promise<T>): Promise<T> {
  const a = vi.spyOn(process.stdout, 'write').mockImplementation(() => true);
  const b = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
  try {
    return await fn();
  } finally {
    a.mockRestore();
    b.mockRestore();
  }
}

describe('cli', () => {
  it('prints help and rejects unknown commands / options', async () => {
    expect(await quiet(() => main(['--help']))).toBe(0);
    expect(await quiet(() => main([]))).toBe(2);
    expect(await quiet(() => main(['nope']))).toBe(2);
    expect(await quiet(() => main(['--bogus']))).toBe(2);
  });
  it('init creates a config once and refuses to overwrite without --force', async () => {
    const cwd = tmp();
    expect(await quiet(() => main(['init'], cwd))).toBe(0);
    expect(existsSync(path.join(cwd, 'rca.config.mjs'))).toBe(true);
    expect(await quiet(() => main(['init'], cwd))).toBe(1);
    expect(await quiet(() => main(['init', '--force'], cwd))).toBe(0);
  });
  it('build regenerates outputs from a JSON report', async () => {
    const cwd = tmp();
    const dir = runFile(path.join(cwd, 'in'), 'a');
    const code = await quiet(() =>
      main(['build', '--input', path.join(dir, 'rca-report.json'), '--out', 'out'], cwd),
    );
    expect(code).toBe(0);
    expect(readFileSync(path.join(cwd, 'out', 'index.html'), 'utf8')).toContain('<!doctype html>');
    expect(await quiet(() => main(['build'], cwd))).toBe(2);
    expect(await quiet(() => main(['build', '--input', 'missing.json'], cwd))).toBe(1);
  });
  it('merge combines shard directories', async () => {
    const cwd = tmp();
    runFile(path.join(cwd, 's1'), 'a');
    runFile(path.join(cwd, 's2'), 'b');
    expect(await quiet(() => main(['merge', 's1', 's2', '--out', 'merged'], cwd))).toBe(0);
    const json = JSON.parse(readFileSync(path.join(cwd, 'merged', 'rca-report.json'), 'utf8')) as {
      tests: unknown[];
    };
    expect(json.tests).toHaveLength(2);
    expect(await quiet(() => main(['merge'], cwd))).toBe(2);
  });
});

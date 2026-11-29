import { mkdtempSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadConfigFile, sanitizeRules } from '../../src/config-loader.js';
import { DEFAULT_CONFIG, resolveConfig } from '../../src/config.js';
import { mergeRunData, parseRunData, readRunDataFile } from '../../src/merge.js';
import { SCHEMA_VERSION, type NormalizedTest, type RunData } from '../../src/types.js';
import { sample } from '../helpers/builders.js';

const tmp = (): string => mkdtempSync(path.join(os.tmpdir(), 'rca-cfg-'));

function shard(tests: NormalizedTest[], over: Partial<RunData> = {}): RunData {
  return {
    schemaVersion: SCHEMA_VERSION,
    startedAt: '2025-01-01T00:00:10Z',
    durationMs: 5000,
    status: 'passed',
    environment: { node: 'v20', os: 'linux', projects: ['chromium'], workers: 2, ci: true },
    totals: { total: 0, passed: 0, failed: 0, skipped: 0, flaky: 0 },
    tests,
    globalErrors: [],
    ...over,
  };
}

describe('resolveConfig', () => {
  it('merges nested objects per key; arrays and primitives replace; undefined ignored', () => {
    const c = resolveConfig(
      { history: { enabled: false } as never, outputDir: 'x', aiGuidelines: ['a'] },
      { outputDir: undefined, thresholds: { maxFailed: 2 } },
    );
    expect(c.history).toEqual({ enabled: false, file: 'history.json', keepRuns: 30 });
    expect(c.outputDir).toBe('x');
    expect(c.thresholds).toEqual({ maxFailed: 2 });
    expect(c.aiGuidelines).toEqual(['a']);
  });
  it('does not mutate the shared defaults', () => {
    const c = resolveConfig({ thresholds: { maxFailed: 1 } });
    c.rules.push({} as never);
    expect(DEFAULT_CONFIG.thresholds).toEqual({});
    expect(DEFAULT_CONFIG.rules).toEqual([]);
  });
});

describe('loadConfigFile', () => {
  it('returns an empty config when no file exists', async () => {
    expect(await loadConfigFile(tmp())).toEqual({ config: {}, warnings: [] });
  });
  it('loads JSON, CJS and ESM configs (and function exports)', async () => {
    const dir = tmp();
    writeFileSync(path.join(dir, 'rca.config.json'), JSON.stringify({ outputDir: 'from-json' }));
    expect((await loadConfigFile(dir)).config.outputDir).toBe('from-json');
    writeFileSync(path.join(dir, 'a.cjs'), "module.exports = { outputDir: 'from-cjs' };");
    expect((await loadConfigFile(dir, 'a.cjs')).config.outputDir).toBe('from-cjs');
    writeFileSync(
      path.join(dir, 'b.mjs'),
      "export default { outputDir: 'from-esm', aiGuidelines: ['x'] };",
    );
    const esm = await loadConfigFile(dir, 'b.mjs');
    expect(esm.config.outputDir).toBe('from-esm');
    expect(esm.warnings).toEqual([]);
    writeFileSync(path.join(dir, 'c.cjs'), "module.exports = () => ({ outputDir: 'from-fn' });");
    expect((await loadConfigFile(dir, 'c.cjs')).config.outputDir).toBe('from-fn');
  });
  it('turns every problem into a warning, never a throw', async () => {
    const dir = tmp();
    expect((await loadConfigFile(dir, 'missing.json')).warnings[0]).toContain('not found');
    writeFileSync(path.join(dir, 'bad.json'), '{ nope');
    expect((await loadConfigFile(dir, 'bad.json')).warnings[0]).toContain('failed to load');
    writeFileSync(path.join(dir, 'arr.json'), '[1]');
    expect((await loadConfigFile(dir, 'arr.json')).warnings[0]).toContain('must export an object');
    writeFileSync(path.join(dir, 'boom.cjs'), "throw new Error('kaboom');");
    expect((await loadConfigFile(dir, 'boom.cjs')).warnings[0]).toContain('kaboom');
  });
  it('drops malformed rules with a warning and keeps valid ones', () => {
    const warnings: string[] = [];
    const rules = sanitizeRules(
      [
        {
          id: 'ok',
          name: 'OK',
          category: 'failure',
          severity: 'low',
          match: { messageRegex: ['x'] },
        },
        { id: 'bad-cat', name: 'B', category: 'nope', severity: 'low', match: {} },
        { name: 'no id' },
        'junk',
      ],
      warnings,
    );
    expect(rules.map((r) => r.id)).toEqual(['ok']);
    expect(rules[0]).toMatchObject({ description: '', fixHint: '' });
    expect(warnings).toHaveLength(3);
    expect(sanitizeRules(undefined, warnings)).toEqual([]);
  });
});

describe('mergeRunData', () => {
  it('merges disjoint shards and recomputes totals', () => {
    const a = shard(
      [sample({ id: 'a', outcome: 'expected' }), sample({ id: 'b', message: 'Error: x' })],
      { durationMs: 4000, startedAt: '2025-01-01T00:00:05Z' },
    );
    const b = shard([sample({ id: 'c', outcome: 'skipped' })], {
      status: 'failed',
      durationMs: 9000,
      environment: { node: 'v20', os: 'linux', projects: ['firefox'], workers: 3, ci: true },
    });
    const m = mergeRunData([a, b]);
    expect(m.totals).toEqual({ total: 3, passed: 1, failed: 1, skipped: 1, flaky: 0 });
    expect(m.durationMs).toBe(9000);
    expect(m.startedAt).toBe('2025-01-01T00:00:05Z');
    expect(m.status).toBe('failed');
    expect(m.environment.projects).toEqual(['chromium', 'firefox']);
    expect(m.environment.workers).toBe(5);
  });
  it('keeps the worse outcome for duplicate ids (e.g. a re-run shard)', () => {
    const m = mergeRunData([
      shard([sample({ id: 'x', outcome: 'expected' })]),
      shard([sample({ id: 'x', message: 'Error: boom' })]),
    ]);
    expect(m.tests).toHaveLength(1);
    expect(m.tests[0]?.outcome).toBe('unexpected');
  });
  it('rejects empty input and invalid / newer-schema files', () => {
    expect(() => mergeRunData([])).toThrow('nothing to merge');
    expect(() => parseRunData({}, 'f.json')).toThrow('not an rca-report.json');
    expect(() => parseRunData({ schemaVersion: 99, tests: [] }, 'f.json')).toThrow(
      'newer than supported',
    );
    const file = path.join(tmp(), 'r.json');
    writeFileSync(file, JSON.stringify(shard([])));
    expect(readRunDataFile(file).tests).toEqual([]);
  });
});

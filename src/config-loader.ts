import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { RcaConfig } from './config.js';
import type { Rule } from './types.js';

const CANDIDATES = [
  'rca.config.ts',
  'rca.config.mjs',
  'rca.config.js',
  'rca.config.cjs',
  'rca.config.json',
];
const CATEGORIES = new Set(['failure', 'skipped', 'flaky']);
const SEVERITIES = new Set(['low', 'medium', 'high', 'critical']);

export interface LoadedConfig {
  config: Partial<RcaConfig>;
  /** Absolute path of the file that was loaded. */
  file?: string;
  /** Human-readable problems; never thrown. */
  warnings: string[];
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Drops malformed rules (with a warning) so one typo can't break the whole run. */
export function sanitizeRules(raw: unknown, warnings: string[]): Rule[] {
  if (!Array.isArray(raw)) return [];
  const out: Rule[] = [];
  raw.forEach((r: unknown, i) => {
    const ok =
      isObject(r) &&
      typeof r.id === 'string' &&
      r.id !== '' &&
      typeof r.name === 'string' &&
      typeof r.category === 'string' &&
      CATEGORIES.has(r.category) &&
      typeof r.severity === 'string' &&
      SEVERITIES.has(r.severity) &&
      isObject(r.match);
    if (ok) {
      const rule = r as unknown as Partial<Rule> as Rule;
      out.push({ ...rule, description: rule.description ?? '', fixHint: rule.fixHint ?? '' });
    } else
      warnings.push(
        `rules[${i}] ignored: needs id, name, category (failure|skipped|flaky), severity and match`,
      );
  });
  return out;
}

async function importModule(file: string): Promise<unknown> {
  // `require` first: inside Playwright it goes through the TypeScript transform, so
  // `rca.config.ts` works without any extra tooling. Fall back to native `import()` for ESM.
  const req = createRequire(path.join(path.dirname(file), 'noop.js'));
  try {
    return req(file);
  } catch (err) {
    const code = (err as { code?: string }).code;
    if (
      code !== 'ERR_REQUIRE_ESM' &&
      code !== 'ERR_REQUIRE_ASYNC_MODULE' &&
      !/Cannot use import statement|Unexpected token 'export'/.test(String(err))
    )
      throw err;
    return import(pathToFileURL(file).href);
  }
}

/**
 * Loads `rca.config.(ts|mjs|js|cjs|json)` from `dir` (or an explicit `configFile`).
 * Missing default file is fine; every other problem becomes a warning and an empty config.
 */
export async function loadConfigFile(dir: string, configFile?: string): Promise<LoadedConfig> {
  const warnings: string[] = [];
  let file: string | undefined;
  if (configFile) {
    const abs = path.resolve(dir, configFile);
    if (!existsSync(abs)) return { config: {}, warnings: [`config file not found: ${configFile}`] };
    file = abs;
  } else {
    file = CANDIDATES.map((c) => path.join(dir, c)).find((c) => existsSync(c));
    if (!file) return { config: {}, warnings };
  }
  try {
    let raw: unknown;
    if (file.endsWith('.json')) {
      raw = JSON.parse(readFileSync(file, 'utf8'));
    } else {
      const mod = await importModule(file);
      raw = isObject(mod) && 'default' in mod ? mod.default : mod;
    }
    if (typeof raw === 'function') raw = (raw as () => unknown)();
    if (!isObject(raw))
      return {
        config: {},
        file,
        warnings: [...warnings, `${path.basename(file)} must export an object`],
      };
    const config = { ...raw } as Partial<RcaConfig> & Record<string, unknown>;
    if ('rules' in config) config.rules = sanitizeRules(config.rules, warnings);
    return { config, file, warnings };
  } catch (err) {
    const hint = file.endsWith('.ts')
      ? ' (TypeScript configs load inside Playwright; outside it use Node >= 22.6 with --experimental-strip-types, or a .json / .mjs config)'
      : '';
    return {
      config: {},
      file,
      warnings: [
        ...warnings,
        `failed to load ${path.basename(file)}: ${err instanceof Error ? err.message : String(err)}${hint}`,
      ],
    };
  }
}

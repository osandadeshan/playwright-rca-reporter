import { existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { resolveConfig } from './config.js';
import { loadConfigFile } from './config-loader.js';
import { mergeRunData, readRunDataFile } from './merge.js';
import { generateOutputs } from './pipeline.js';

const USAGE = `playwright-rca <command> [options]

Commands:
  init                       Create rca.config.mjs and print the playwright.config snippet
  build  --input <json>      Regenerate HTML / AI context / summary from an rca-report.json
  merge  <dir|json>...       Merge shard reports into one report

Options:
  --out <dir>                Output directory (default: from config, "rca-report")
  --config <file>            Config file (default: rca.config.{mjs,js,cjs,json} in cwd)
  --input <file>             (build) Path to rca-report.json
  --force                    (init) Overwrite an existing config
  -h, --help                 Show this help
`;

const CONFIG_TEMPLATE = `// Configuration for @maxsoftlk/playwright-rca-reporter (all keys optional).
export default {
  outputDir: 'rca-report',
  // Custom rules run before the built-in ones. First match wins.
  rules: [
    // {
    //   id: 'payments-sandbox-down',
    //   category: 'failure',
    //   name: 'Payments sandbox unavailable',
    //   description: 'The payment provider sandbox rejected the request.',
    //   match: { messageRegex: ['sandbox\\\\.payments\\\\.example'] },
    //   severity: 'high',
    //   fixHint: 'Check the provider status page; retry later.',
    // },
  ],
  // thresholds: { maxUncategorized: 0 },
};
`;

const SNIPPET = `
Add the reporter to playwright.config:

  reporter: [
    ['html'],
    ['@maxsoftlk/playwright-rca-reporter', { outputDir: 'rca-report' }],
  ],
`;

/** Runs the CLI. Returns the process exit code. */
export async function main(argv: string[], cwd = process.cwd()): Promise<number> {
  const out = (s: string): void => void process.stdout.write(`${s}\n`);
  const err = (s: string): void => void process.stderr.write(`${s}\n`);
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      allowPositionals: true,
      options: {
        out: { type: 'string' },
        config: { type: 'string' },
        input: { type: 'string' },
        force: { type: 'boolean', default: false },
        help: { type: 'boolean', short: 'h', default: false },
      },
    });
  } catch (e) {
    err(`${e instanceof Error ? e.message : String(e)}\n\n${USAGE}`);
    return 2;
  }
  const { values, positionals } = parsed;
  const [command, ...rest] = positionals;
  if (values.help || !command) {
    out(USAGE);
    return command || values.help ? 0 : 2;
  }

  try {
    if (command === 'init') {
      const target = path.join(cwd, 'rca.config.mjs');
      if (existsSync(target) && !values.force) {
        err(`${target} already exists (use --force to overwrite)`);
        return 1;
      }
      writeFileSync(target, CONFIG_TEMPLATE);
      out(`Created ${path.relative(cwd, target)}${SNIPPET}`);
      return 0;
    }

    if (command !== 'build' && command !== 'merge') {
      err(`Unknown command "${command}"\n\n${USAGE}`);
      return 2;
    }

    let run;
    if (command === 'build') {
      if (!values.input) {
        err('build requires --input <rca-report.json>');
        return 2;
      }
      run = readRunDataFile(path.resolve(cwd, values.input));
    } else {
      if (rest.length === 0) {
        err('merge requires at least one directory or rca-report.json');
        return 2;
      }
      const files = rest.map((p) => {
        const abs = path.resolve(cwd, p);
        return existsSync(abs) && statSync(abs).isDirectory()
          ? path.join(abs, 'rca-report.json')
          : abs;
      });
      run = mergeRunData(files.map((f) => readRunDataFile(f)));
    }

    const loaded = await loadConfigFile(cwd, values.config);
    for (const w of loaded.warnings) err(`[rca] ${w}`);
    const config = resolveConfig(loaded.config, values.out ? { outputDir: values.out } : undefined);
    mkdirSync(path.resolve(cwd, config.outputDir), { recursive: true });
    const result = await generateOutputs(run, config, cwd);
    for (const w of result.warnings) err(`[rca] ${w}`);
    out(
      `Wrote ${path.relative(cwd, result.outDir) || '.'}/index.html — ${result.report.summary.rootCauses} root causes, ${result.report.summary.problemTests} problem tests`,
    );
    for (const b of result.breaches) err(`[rca] threshold exceeded: ${b}`);
    return result.breaches.length > 0 ? 1 : 0;
  } catch (e) {
    err(`playwright-rca: ${e instanceof Error ? e.message : String(e)}`);
    return 1;
  }
}

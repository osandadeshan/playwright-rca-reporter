import { execFileSync } from 'node:child_process';

export interface GitInfo {
  branch?: string;
  commit?: string;
}

/**
 * Reads branch / commit from common CI environment variables (no git subprocess).
 * Supports GitHub Actions, GitLab CI, CircleCI, Jenkins, Azure DevOps, Buildkite and Bitbucket.
 */
export function gitInfoFromEnv(env: NodeJS.ProcessEnv = process.env): GitInfo {
  const pick = (...keys: string[]): string | undefined => {
    for (const k of keys) {
      const v = env[k];
      if (v) return v;
    }
    return undefined;
  };
  const info: GitInfo = {};
  const branch = pick(
    'GITHUB_HEAD_REF',
    'GITHUB_REF_NAME',
    'CI_COMMIT_REF_NAME',
    'CIRCLE_BRANCH',
    'BRANCH_NAME',
    'GIT_BRANCH',
    'BUILD_SOURCEBRANCHNAME',
    'BUILDKITE_BRANCH',
    'BITBUCKET_BRANCH',
  );
  const commit = pick(
    'GITHUB_SHA',
    'CI_COMMIT_SHA',
    'CIRCLE_SHA1',
    'GIT_COMMIT',
    'BUILD_SOURCEVERSION',
    'BUILDKITE_COMMIT',
    'BITBUCKET_COMMIT',
  );
  if (branch) info.branch = branch;
  if (commit) info.commit = commit.slice(0, 12);
  return info;
}

/**
 * Returns the most recent commit touching `file` ("abc1234 2025-01-31 subject"), or undefined
 * when git is unavailable. Short timeout; never throws. Author names are intentionally omitted.
 */
export function recentGitChange(file: string, cwd: string): string | undefined {
  try {
    const out = execFileSync(
      'git',
      ['log', '-1', '--format=%h %ad %s', '--date=short', '--', file],
      { cwd, timeout: 2000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
    ).trim();
    return out === '' ? undefined : out.slice(0, 200);
  } catch {
    return undefined;
  }
}

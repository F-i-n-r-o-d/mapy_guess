import { execSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

type BuildEnv = 'production' | 'preview' | 'local';

interface AppVersionMeta {
  version: string;
  buildEnv: BuildEnv;
  commitSha: string;
  branch: string;
}

function runGit(command: string): string {
  try {
    return execSync(command, {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 8000,
    }).trim();
  } catch {
    return '';
  }
}

function parseSemver(raw: string): [number, number, number] {
  const match = raw.trim().replace(/^v/i, '').match(/^(\d+)\.(\d+)\.(\d+)/);
  if (!match) return [1, 0, 0];
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

/**
 * Automatický výpočet sémantické verze (MAJOR.MINOR.PATCH) podle Conventional Commits:
 * - `BREAKING CHANGE:` nebo `<typ>!:` -> +1 MAJOR (X.0.0)
 * - `feat:` / `feat(scope):`          -> +1 MINOR (X.Y.0)
 * - `fix:` / `perf:`                  -> +1 PATCH (X.Y.Z)
 *
 * Jako výchozí bod bere poslední Git tag `vX.Y.Z`, případně pole `version` z `package.json`.
 */
function resolveAppVersionMeta(): AppVersionMeta {
  // Vercel dělá výchozí shallow clone (--depth=10) – pokud jsme na Vercelu, zkusíme bezpečně dotáhnout historii
  if (process.env.VERCEL && runGit('git rev-parse --is-shallow-repository') === 'true') {
    runGit('git fetch --unshallow --tags');
  }

  let fallbackVersion = '1.0.0';
  try {
    const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
      version?: string;
    };
    if (pkg.version) fallbackVersion = pkg.version;
  } catch {
    // fallback zůstane 1.0.0
  }

  const latestTag = runGit('git describe --tags --abbrev=0 --match "v[0-9]*.[0-9]*.[0-9]*"');
  let [major, minor, patch] = parseSemver(latestTag || fallbackVersion);

  const rangeArg = latestTag ? `${latestTag}..HEAD` : 'HEAD';
  const rawLog = runGit(`git log ${rangeArg} --reverse --format=%s%n%b%x1e`);

  if (rawLog) {
    const commits = rawLog
      .split('\x1e')
      .map((entry) => entry.trim())
      .filter(Boolean);

    for (const commitText of commits) {
      const firstLine = commitText.split(/\r?\n/, 1)[0] ?? '';
      const conventionalMatch = firstLine.match(/^([a-z]+)(?:\([^)]+\))?(!)?:\s+/i);
      const isBreaking =
        Boolean(conventionalMatch?.[2]) || /BREAKING[ -]CHANGE:/i.test(commitText);

      if (isBreaking) {
        major += 1;
        minor = 0;
        patch = 0;
        continue;
      }

      if (!conventionalMatch) continue;

      const type = conventionalMatch[1].toLowerCase();
      if (type === 'feat') {
        minor += 1;
        patch = 0;
      } else if (type === 'fix' || type === 'perf') {
        patch += 1;
      }
    }
  }

  const rawVercelEnv = process.env.VERCEL_ENV;
  const buildEnv: BuildEnv =
    rawVercelEnv === 'production'
      ? 'production'
      : rawVercelEnv === 'preview'
        ? 'preview'
        : 'local';

  const commitSha = (process.env.VERCEL_GIT_COMMIT_SHA || runGit('git rev-parse --short HEAD') || 'dev').slice(
    0,
    7,
  );
  const branch =
    process.env.VERCEL_GIT_COMMIT_REF || runGit('git branch --show-current') || 'unknown';

  return {
    version: `${major}.${minor}.${patch}`,
    buildEnv,
    commitSha,
    branch,
  };
}

export default defineConfig(() => {
  const versionMeta = resolveAppVersionMeta();

  return {
    plugins: [react()],
    define: {
      __APP_VERSION__: JSON.stringify(versionMeta.version),
      __APP_BUILD_ENV__: JSON.stringify(versionMeta.buildEnv),
      __APP_GIT_SHA__: JSON.stringify(versionMeta.commitSha),
      __APP_GIT_BRANCH__: JSON.stringify(versionMeta.branch),
    },
  };
});

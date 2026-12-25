import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT_DIR = join(__dirname, '..');
const HELPER_PATH = join(__dirname, 'sync-linkedin-workflow-helper.mjs');
const WORKFLOW_PATH = join(ROOT_DIR, '.github', 'workflows', 'sync-linkedin.yml');

function createCleanEnv(overrides = {}) {
  const env = { ...process.env };
  delete env.PROFILE_PATH;
  delete env.SYNC_REPORT_PATH;
  delete env.PROFILE_MAX_AGE_DAYS;
  delete env.GH_TOKEN;
  delete env.GITHUB_STEP_SUMMARY;
  delete env.VERIFY_OUTCOME;
  delete env.PR_OUTCOME;
  delete env.PR_OPENED;
  delete env.PR_NUMBER;
  return { ...env, ...overrides };
}

function collectStaticImportSpecifiers(entryFile) {
  const visited = new Set();
  const specifiers = [];

  function walk(filePath) {
    if (visited.has(filePath)) return;
    visited.add(filePath);
    const source = readFileSync(filePath, 'utf8');
    const importRegex = /\bfrom\s+['"]([^'"]+)['"]/g;
    for (const match of source.matchAll(importRegex)) {
      const specifier = match[1];
      specifiers.push({ filePath, specifier });
      if (specifier.startsWith('./') || specifier.startsWith('../')) {
        walk(join(dirname(filePath), specifier));
      }
    }
  }

  walk(entryFile);
  return specifiers;
}

function runGit(args, cwd) {
  return execFileSync('git', args, {
    cwd,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

test('sync-linkedin-workflow-helper.mjs has zero third-party npm dependencies', () => {
  const imports = collectStaticImportSpecifiers(HELPER_PATH);
  assert.ok(imports.length > 0, 'Expected helper script to have imports');

  for (const { filePath, specifier } of imports) {
    const isAllowed =
      specifier.startsWith('node:') || specifier.startsWith('./') || specifier.startsWith('../');
    assert.ok(
      isAllowed,
      `Disallowed external import "${specifier}" in ${filePath}; workflow helper must stay dependency-free`
    );
  }
});

test('sync-linkedin-workflow-helper.mjs --report-missing-credentials writes missing-credentials report and exits 1', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'linkedin-helper-missing-creds-'));
  try {
    const reportPath = join(tempDir, 'nested', 'linkedin-sync-report.json');
    const result = spawnSync(process.execPath, [HELPER_PATH, '--report-missing-credentials'], {
      cwd: ROOT_DIR,
      env: createCleanEnv({ SYNC_REPORT_PATH: reportPath }),
      encoding: 'utf8',
    });

    assert.equal(result.status, 1, `Expected exit code 1, got ${result.status}: ${result.stderr}`);
    assert.ok(existsSync(reportPath), 'Expected missing-credentials report file to be created');

    const report = JSON.parse(readFileSync(reportPath, 'utf8'));
    assert.equal(report.ok, false);
    assert.equal(report.status, 'missing-credentials');
    assert.equal(report.hasChanges, false);
    assert.deepEqual(report.changedFields, []);
    assert.equal(report.pullRequestOpened, false);
    assert.equal(report.pullRequestNumber, null);
    assert.equal(report.alertAction, null);
    assert.ok(
      Array.isArray(report.errors) && report.errors.some((err) => err.includes('APIFY_TOKEN')),
      'Expected missing-credentials error to mention APIFY_TOKEN'
    );
    assert.ok(report.freshness && typeof report.freshness.maxAgeDays === 'number');
    assert.ok(report.telemetry && report.telemetry.totalTrackedFields > 0);
    assert.match(result.stderr, /Source status: missing-credentials/);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test('sync-linkedin-workflow-helper.mjs reads src/assets/data/profile.synced.json by default when PROFILE_PATH is unset', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'linkedin-helper-default-profile-'));
  try {
    const reportPath = join(tempDir, 'linkedin-sync-report.json');
    const result = spawnSync(process.execPath, [HELPER_PATH], {
      cwd: ROOT_DIR,
      env: createCleanEnv({ SYNC_REPORT_PATH: reportPath }),
      encoding: 'utf8',
    });

    assert.equal(result.status, 0, `Expected exit code 0, got ${result.status}: ${result.stderr}`);
    assert.match(result.stdout, /LinkedIn Profile Sync Summary/);
    assert.match(result.stdout, /Source status: workflow-failed/);
    assert.match(result.stdout, /Alert issue: skipped \(no GH_TOKEN\)/);

    const report = JSON.parse(readFileSync(reportPath, 'utf8'));
    assert.equal(report.status, 'workflow-failed');
    assert.ok(
      report.freshness.referenceTimestamp !== null,
      'Expected freshness timestamp to be loaded from src/assets/data/profile.synced.json'
    );
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test('shallow single-branch clone handles initial and repeat --force-with-lease pushes to chore/sync-linkedin-profile', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'linkedin-sync-git-push-'));
  const syncBranch = 'chore/sync-linkedin-profile';

  function fetchSyncBranchIfRemoteExists(cloneDir) {
    const lsRemote = spawnSync(
      'git',
      ['ls-remote', '--exit-code', '--heads', 'origin', syncBranch],
      {
        cwd: cloneDir,
        encoding: 'utf8',
      }
    );
    if (lsRemote.status === 0) {
      runGit(['remote', 'set-branches', '--add', 'origin', syncBranch], cloneDir);
      runGit(['fetch', '--no-tags', '--depth=1', 'origin', syncBranch], cloneDir);
    } else {
      assert.equal(
        lsRemote.status,
        2,
        `Expected exit code 2 when remote branch is absent, got ${lsRemote.status}: ${lsRemote.stderr}`
      );
    }
  }

  try {
    const bareRemote = join(tempDir, 'remote.git');
    const seedDir = join(tempDir, 'seed');
    const firstClone = join(tempDir, 'clone-1');
    const repeatClone = join(tempDir, 'clone-2');

    runGit(['init', '--bare', bareRemote], tempDir);
    runGit(['symbolic-ref', 'HEAD', 'refs/heads/main'], bareRemote);

    runGit(['init', '-b', 'main', seedDir], tempDir);
    runGit(['config', 'user.name', 'Test Bot'], seedDir);
    runGit(['config', 'user.email', 'test@example.com'], seedDir);
    writeFileSync(join(seedDir, 'profile.synced.json'), '{"version":1}\n', 'utf8');
    runGit(['add', 'profile.synced.json'], seedDir);
    runGit(['commit', '-m', 'initial commit'], seedDir);
    runGit(['remote', 'add', 'origin', bareRemote], seedDir);
    runGit(['push', '-u', 'origin', 'main'], seedDir);

    const remoteUrl = `file://${bareRemote}`;

    // 1) Initial sync run in a shallow single-branch clone when remote sync branch does not exist yet
    runGit(
      ['clone', '--depth=1', '--single-branch', '--branch', 'main', remoteUrl, firstClone],
      tempDir
    );
    runGit(['config', 'user.name', 'github-actions[bot]'], firstClone);
    runGit(
      ['config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com'],
      firstClone
    );
    runGit(['checkout', '-B', syncBranch], firstClone);
    writeFileSync(join(firstClone, 'profile.synced.json'), '{"version":2}\n', 'utf8');
    runGit(['add', 'profile.synced.json'], firstClone);
    runGit(['commit', '-m', 'chore(profile): sync LinkedIn profile (run 1)'], firstClone);

    fetchSyncBranchIfRemoteExists(firstClone);
    runGit(['push', '--force-with-lease', 'origin', syncBranch], firstClone);

    const firstPushedSha = runGit(['rev-parse', 'HEAD'], firstClone);
    assert.equal(runGit(['rev-parse', `refs/heads/${syncBranch}`], bareRemote), firstPushedSha);

    // 2) Repeat sync run in a fresh shallow single-branch clone while remote sync branch already exists
    runGit(
      ['clone', '--depth=1', '--single-branch', '--branch', 'main', remoteUrl, repeatClone],
      tempDir
    );
    runGit(['config', 'user.name', 'github-actions[bot]'], repeatClone);
    runGit(
      ['config', 'user.email', '41898282+github-actions[bot]@users.noreply.github.com'],
      repeatClone
    );
    runGit(['checkout', '-B', syncBranch], repeatClone);
    writeFileSync(join(repeatClone, 'profile.synced.json'), '{"version":3}\n', 'utf8');
    runGit(['add', 'profile.synced.json'], repeatClone);
    runGit(['commit', '-m', 'chore(profile): sync LinkedIn profile (run 2)'], repeatClone);

    // Confirm unfetched shallow clone reproduces the stale-info rejection
    const unfetchedPush = spawnSync('git', ['push', '--force-with-lease', 'origin', syncBranch], {
      cwd: repeatClone,
      encoding: 'utf8',
    });
    assert.notEqual(
      unfetchedPush.status,
      0,
      'Expected unfetched --force-with-lease push to fail with stale info'
    );

    // Fetching the remote sync branch into refs/remotes/origin/<branch> allows --force-with-lease to succeed
    fetchSyncBranchIfRemoteExists(repeatClone);
    runGit(['push', '--force-with-lease', 'origin', syncBranch], repeatClone);

    const secondPushedSha = runGit(['rev-parse', 'HEAD'], repeatClone);
    assert.notEqual(secondPushedSha, firstPushedSha);
    assert.equal(runGit(['rev-parse', `refs/heads/${syncBranch}`], bareRemote), secondPushedSha);
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test('sync-linkedin.yml uses helper for missing-token reporting and fetches sync branch before pushing', () => {
  const workflow = readFileSync(WORKFLOW_PATH, 'utf8');

  const helperInvokeIndex = workflow.indexOf(
    'node scripts/sync-linkedin-workflow-helper.mjs --report-missing-credentials'
  );
  const pnpmInstallIndex = workflow.indexOf('pnpm install --frozen-lockfile');
  assert.ok(
    helperInvokeIndex !== -1,
    'Expected sync-linkedin.yml to invoke sync-linkedin-workflow-helper.mjs --report-missing-credentials'
  );
  assert.ok(
    pnpmInstallIndex !== -1 && helperInvokeIndex < pnpmInstallIndex,
    'Expected missing-credentials reporting to run before pnpm install'
  );

  const setBranchesIndex = workflow.indexOf(
    'git remote set-branches --add origin chore/sync-linkedin-profile'
  );
  const fetchIndex = workflow.indexOf(
    'git fetch --no-tags --depth=1 origin chore/sync-linkedin-profile'
  );
  const pushIndex = workflow.indexOf(
    'git push --force-with-lease origin chore/sync-linkedin-profile'
  );
  assert.ok(
    setBranchesIndex !== -1,
    'Expected sync-linkedin.yml to register chore/sync-linkedin-profile tracking refspec'
  );
  assert.ok(fetchIndex !== -1, 'Expected sync-linkedin.yml to fetch chore/sync-linkedin-profile');
  assert.ok(
    pushIndex !== -1 && setBranchesIndex < fetchIndex && fetchIndex < pushIndex,
    'Expected sync-linkedin.yml to register and fetch chore/sync-linkedin-profile before git push --force-with-lease'
  );
});

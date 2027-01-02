import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { ALERT_ISSUE_MARKER, ALERT_ISSUE_TITLE } from './linkedin-sync-core.mjs';
import {
  findExistingAlertIssue,
  isTrustedAlertIssueAuthor,
  TRUSTED_ALERT_ISSUE_AUTHOR,
} from './sync-linkedin-workflow-helper.mjs';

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

test('sync-linkedin.yml regenerates, uploads, copies, and stages public/llms.txt', () => {
  const workflow = readFileSync(WORKFLOW_PATH, 'utf8');

  const cvIndex = workflow.indexOf('pnpm run cv');
  const generateLlmsIndex = workflow.indexOf('pnpm run generate:llms');
  const pnpmTestIndex = workflow.indexOf('pnpm test');

  assert.ok(cvIndex !== -1, 'Expected sync-linkedin.yml to run pnpm run cv');
  assert.ok(generateLlmsIndex !== -1, 'Expected sync-linkedin.yml to run pnpm run generate:llms');
  assert.ok(pnpmTestIndex !== -1, 'Expected sync-linkedin.yml to run pnpm test');
  assert.ok(
    cvIndex < generateLlmsIndex && generateLlmsIndex < pnpmTestIndex,
    'Expected pnpm run generate:llms to run after pnpm run cv and before pnpm test'
  );
  assert.ok(
    workflow.includes('if [ ! -s public/llms.txt ]; then'),
    'Expected sync-linkedin.yml to verify public/llms.txt exists and is non-empty'
  );

  const uploadBlockStart = workflow.indexOf('name: linkedin-sync-outputs');
  const uploadBlockEnd = workflow.indexOf('if-no-files-found: error', uploadBlockStart);
  assert.ok(
    uploadBlockStart !== -1 && uploadBlockEnd !== -1,
    'Expected linkedin-sync-outputs upload block in sync-linkedin.yml'
  );
  assert.ok(
    workflow.slice(uploadBlockStart, uploadBlockEnd).includes('public/llms.txt'),
    'Expected linkedin-sync-outputs artifact upload to include public/llms.txt'
  );

  assert.ok(
    workflow.includes('cp /tmp/linkedin-sync-outputs/public/llms.txt public/llms.txt'),
    'Expected publish-pr to copy public/llms.txt from linkedin-sync-outputs'
  );

  const publishPrScript = extractPublishPrStepScript(workflow);
  const gitAddStart = publishPrScript.indexOf('git add \\');
  const gitAddEnd = publishPrScript.indexOf('\n\n', gitAddStart);
  assert.ok(
    gitAddStart !== -1 && gitAddEnd !== -1,
    'Expected git add block in publish-pr step script'
  );
  assert.ok(
    publishPrScript.slice(gitAddStart, gitAddEnd).includes('public/llms.txt'),
    'Expected publish-pr git add to stage public/llms.txt'
  );
});

function extractPublishPrStepScript(workflowText) {
  const stepHeader = '      - name: Push branch and open or update Pull Request\n';
  const stepStart = workflowText.indexOf(stepHeader);
  assert.ok(stepStart !== -1, 'Expected Push branch and open or update Pull Request step');

  const runMarker = '        run: |\n';
  const runStart = workflowText.indexOf(runMarker, stepStart);
  assert.ok(runStart !== -1, 'Expected run block in publish-pr step');

  const scriptLines = [];
  for (const line of workflowText.slice(runStart + runMarker.length).split('\n')) {
    if (line.length > 0 && !line.startsWith('          ')) {
      break;
    }
    scriptLines.push(line.startsWith('          ') ? line.slice(10) : '');
  }
  return scriptLines.join('\n');
}

function runExtractedPublishPrStep({ prFixture, repositoryOwner = 'Gaspar1992' }) {
  const workflow = readFileSync(WORKFLOW_PATH, 'utf8');
  const stepScript = extractPublishPrStepScript(workflow);
  const tempDir = mkdtempSync(join(tmpdir(), 'linkedin-sync-publish-pr-'));

  try {
    const bareRemote = join(tempDir, 'remote.git');
    const workDir = join(tempDir, 'repo');
    const binDir = join(tempDir, 'bin');
    const fixturePath = join(tempDir, 'pr-fixture.json');
    const ghLogPath = join(tempDir, 'gh.log');
    const githubOutputPath = join(tempDir, 'github-output.txt');

    mkdirSync(binDir, { recursive: true });
    writeFileSync(fixturePath, JSON.stringify(prFixture), 'utf8');
    writeFileSync(ghLogPath, '', 'utf8');
    writeFileSync(githubOutputPath, '', 'utf8');

    const trackedFiles = [
      'src/assets/data/profile.synced.json',
      'public/cv-gaspar-rodriguez.pdf',
      'public/cv-gaspar-rodriguez-es.pdf',
      'public/cv-manifest.json',
      'public/llms.txt',
      'public/og-card.png',
      'public/og-card-manifest.json',
      'src/index.html',
      'public/manifest.json',
      'public/sitemap.xml',
    ];

    runGit(['init', '--bare', bareRemote], tempDir);
    runGit(['symbolic-ref', 'HEAD', 'refs/heads/main'], bareRemote);

    runGit(['init', '-b', 'main', workDir], tempDir);
    runGit(['config', 'user.name', 'Test Bot'], workDir);
    runGit(['config', 'user.email', 'test@example.com'], workDir);
    for (const relPath of trackedFiles) {
      const fullPath = join(workDir, relPath);
      mkdirSync(dirname(fullPath), { recursive: true });
      writeFileSync(fullPath, 'v1\n', 'utf8');
    }
    runGit(['add', ...trackedFiles], workDir);
    runGit(['commit', '-m', 'initial commit'], workDir);
    runGit(['remote', 'add', 'origin', bareRemote], workDir);
    runGit(['push', '-u', 'origin', 'main'], workDir);

    // Modify one tracked file so the publish-pr step commits and pushes
    writeFileSync(join(workDir, trackedFiles[0]), 'v2\n', 'utf8');

    const ghStubPath = join(binDir, 'gh');
    writeFileSync(
      ghStubPath,
      `#!/usr/bin/env bash
set -euo pipefail
printf 'gh' >> "$GH_LOG"
for arg in "$@"; do
  printf ' %s' "$arg" >> "$GH_LOG"
done
printf '\\n' >> "$GH_LOG"

if [ "\${1:-}" = "pr" ] && [ "\${2:-}" = "list" ]; then
  jq_expr=""
  shift 2
  while [ "$#" -gt 0 ]; do
    case "$1" in
      --jq)
        jq_expr="$2"
        shift 2
        ;;
      *)
        shift
        ;;
    esac
  done
  if [ -n "$jq_expr" ]; then
    jq -r "$jq_expr" "$PR_FIXTURE_PATH"
  else
    cat "$PR_FIXTURE_PATH"
  fi
  exit 0
fi

if [ "\${1:-}" = "pr" ] && [ "\${2:-}" = "create" ]; then
  echo "https://github.com/Gaspar1992/portfolio/pull/1000"
  exit 0
fi

if [ "\${1:-}" = "pr" ] && [ "\${2:-}" = "edit" ]; then
  exit 0
fi

echo "Unexpected gh invocation: $*" >&2
exit 1
`,
      'utf8'
    );
    chmodSync(ghStubPath, 0o755);

    const result = spawnSync('bash', ['-euo', 'pipefail', '-c', stepScript], {
      cwd: workDir,
      env: {
        ...process.env,
        PATH: `${binDir}:${process.env.PATH ?? ''}`,
        GH_TOKEN: 'test-token',
        GITHUB_REPOSITORY_OWNER: repositoryOwner,
        GITHUB_OUTPUT: githubOutputPath,
        GH_LOG: ghLogPath,
        PR_FIXTURE_PATH: fixturePath,
      },
      encoding: 'utf8',
    });

    return {
      status: result.status,
      stdout: result.stdout,
      stderr: result.stderr,
      ghLog: readFileSync(ghLogPath, 'utf8'),
      githubOutput: readFileSync(githubOutputPath, 'utf8'),
    };
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
}

test('publish-pr step ignores external cross-repository fork PRs and creates a new same-repo PR', () => {
  const workflow = readFileSync(WORKFLOW_PATH, 'utf8');
  assert.match(
    workflow,
    /GITHUB_REPOSITORY_OWNER:\s*\$\{\{\s*github\.repository_owner\s*\}\}/,
    'Expected publish-pr step env to expose GITHUB_REPOSITORY_OWNER'
  );

  const run = runExtractedPublishPrStep({
    prFixture: [
      {
        number: 999,
        isCrossRepository: true,
        headRepositoryOwner: { login: 'external-attacker' },
      },
      {
        number: 998,
        isCrossRepository: true,
        headRepositoryOwner: { login: 'Gaspar1992' },
      },
      {
        number: 997,
        isCrossRepository: false,
        headRepositoryOwner: null,
      },
    ],
  });

  assert.equal(run.status, 0, `Expected publish-pr step to succeed, stderr: ${run.stderr}`);
  assert.doesNotMatch(run.ghLog, /^gh pr edit 999 /m, 'Must not edit external fork PR #999');
  assert.doesNotMatch(run.ghLog, /^gh pr edit /m, 'Must not edit any non-matching PR');
  assert.doesNotMatch(run.githubOutput, /^number=999$/m, 'Must not export external fork PR #999');
  assert.match(
    run.ghLog,
    /^gh pr create .*--head Gaspar1992:chore\/sync-linkedin-profile /m,
    'Expected gh pr create to target same-repository head ref'
  );
  assert.match(run.githubOutput, /^opened=true$/m);
  assert.match(run.githubOutput, /^number=1000$/m);
});

test('publish-pr step updates an existing same-repository PR with case-insensitive owner matching', () => {
  const run = runExtractedPublishPrStep({
    repositoryOwner: 'Gaspar1992',
    prFixture: [
      {
        number: 999,
        isCrossRepository: true,
        headRepositoryOwner: { login: 'external-attacker' },
      },
      {
        number: 42,
        isCrossRepository: false,
        headRepositoryOwner: { login: 'gaspar1992' },
      },
    ],
  });

  assert.equal(run.status, 0, `Expected publish-pr step to succeed, stderr: ${run.stderr}`);
  assert.doesNotMatch(run.ghLog, /^gh pr edit 999 /m, 'Must not edit external fork PR #999');
  assert.doesNotMatch(run.ghLog, /^gh pr create /m, 'Must not create a duplicate PR');
  assert.match(run.ghLog, /^gh pr edit 42 /m, 'Expected same-repository PR #42 to be updated');
  assert.match(run.githubOutput, /^opened=true$/m);
  assert.match(run.githubOutput, /^number=42$/m);
});

test('isTrustedAlertIssueAuthor accepts only GitHub Actions bot logins', () => {
  assert.equal(isTrustedAlertIssueAuthor({ author: { login: 'app/github-actions' } }), true);
  assert.equal(isTrustedAlertIssueAuthor({ author: { login: 'github-actions[bot]' } }), true);
  assert.equal(isTrustedAlertIssueAuthor({ author: { login: 'APP/GITHUB-ACTIONS' } }), true);

  assert.equal(isTrustedAlertIssueAuthor({ author: { login: 'external-user' } }), false);
  assert.equal(isTrustedAlertIssueAuthor({ author: { login: 'Gaspar1992' } }), false);
  assert.equal(isTrustedAlertIssueAuthor({ author: { login: '' } }), false);
  assert.equal(isTrustedAlertIssueAuthor({ author: {} }), false);
  assert.equal(isTrustedAlertIssueAuthor({ author: null }), false);
  assert.equal(isTrustedAlertIssueAuthor({}), false);
  assert.equal(isTrustedAlertIssueAuthor(null), false);
});

test('findExistingAlertIssue filters by trusted bot author in gh CLI args and parsed JSON', () => {
  const capturedCalls = [];
  const untrustedIssue = {
    number: 999,
    title: ALERT_ISSUE_TITLE,
    body: `Hijacked issue ${ALERT_ISSUE_MARKER}`,
    author: { login: 'external-user' },
  };
  const trustedIssue = {
    number: 42,
    title: 'Different title',
    body: `Bot alert ${ALERT_ISSUE_MARKER}`,
    author: { login: 'github-actions[bot]' },
  };

  const ignored = findExistingAlertIssue((args) => {
    capturedCalls.push(args);
    return JSON.stringify([untrustedIssue]);
  });

  assert.equal(ignored, null);
  assert.equal(capturedCalls.length, 1);
  const listArgs = capturedCalls[0];
  const authorFlagIndex = listArgs.indexOf('--author');
  assert.notEqual(authorFlagIndex, -1, 'Expected --author flag in gh issue list');
  assert.equal(listArgs[authorFlagIndex + 1], TRUSTED_ALERT_ISSUE_AUTHOR);
  const jsonFlagIndex = listArgs.indexOf('--json');
  assert.notEqual(jsonFlagIndex, -1, 'Expected --json flag in gh issue list');
  assert.equal(listArgs[jsonFlagIndex + 1], 'number,title,body,author');

  const matched = findExistingAlertIssue(() => JSON.stringify([untrustedIssue, trustedIssue]));
  assert.deepEqual(matched, trustedIssue);
});

function createMockGhEnv(tempDir, issuesFixture, { respectAuthorFilter = false } = {}) {
  const binDir = join(tempDir, 'bin');
  const logPath = join(tempDir, 'gh-calls.log');
  const fixturePath = join(tempDir, 'issues.json');
  const mockGhPath = join(binDir, 'gh');

  mkdirSync(binDir, { recursive: true });
  writeFileSync(fixturePath, JSON.stringify(issuesFixture), 'utf8');

  const script = `#!/usr/bin/env node
import { appendFileSync, readFileSync } from 'node:fs';

const args = process.argv.slice(2);
appendFileSync(process.env.MOCK_GH_LOG, args.join(' ') + '\\n', 'utf8');

if (args[0] === 'issue' && args[1] === 'list') {
  let issues = JSON.parse(readFileSync(process.env.MOCK_GH_FIXTURE, 'utf8'));
  if (process.env.MOCK_GH_RESPECT_AUTHOR === '1') {
    const authorIndex = args.indexOf('--author');
    if (authorIndex !== -1) {
      const expectedAuthor = args[authorIndex + 1];
      issues = issues.filter((issue) => issue.author?.login === expectedAuthor);
    }
  }
  process.stdout.write(JSON.stringify(issues));
  process.exit(0);
}

if (args[0] === 'issue' && args[1] === 'create') {
  process.stdout.write('https://github.com/Gaspar1992/portfolio/issues/1001\\n');
  process.exit(0);
}

if (args[0] === 'issue' && (args[1] === 'edit' || args[1] === 'close')) {
  process.exit(0);
}

process.stderr.write('Unexpected gh invocation: ' + args.join(' ') + '\\n');
process.exit(1);
`;

  writeFileSync(mockGhPath, script, 'utf8');
  chmodSync(mockGhPath, 0o755);

  return {
    logPath,
    env: createCleanEnv({
      PATH: `${binDir}${delimiter}${process.env.PATH ?? ''}`,
      GH_TOKEN: 'mock-local-token',
      MOCK_GH_LOG: logPath,
      MOCK_GH_FIXTURE: fixturePath,
      MOCK_GH_RESPECT_AUTHOR: respectAuthorFilter ? '1' : '0',
    }),
  };
}

function buildSyncReport({ ok }) {
  return {
    ok,
    status: ok ? 'unchanged' : 'validation-failed',
    hasChanges: false,
    changedFields: [],
    matchedHandle: 'gasparrodriguez',
    telemetry: {
      liveFields: [],
      fallbackFields: [],
      liveCount: 0,
      fallbackCount: 0,
      totalTrackedFields: 14,
    },
    freshness: {
      referenceTimestamp: '2026-12-20T00:00:00.000Z',
      profileSyncedAt: '2026-12-20T00:00:00.000Z',
      ageDays: 7,
      maxAgeDays: 45,
      isStale: false,
      reason: null,
    },
    verifiedAt: ok ? '2026-12-20T00:00:00.000Z' : null,
    errors: ok ? [] : ['Simulated Apify sync failure'],
    pullRequestOpened: false,
    pullRequestNumber: null,
    alertAction: null,
  };
}

test('CLI ignores external-user alert issue and creates a bot-owned issue on failure', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'linkedin-helper-untrusted-author-'));
  try {
    const reportPath = join(tempDir, 'sync-report.json');
    writeFileSync(reportPath, JSON.stringify(buildSyncReport({ ok: false }), null, 2), 'utf8');

    const { logPath, env } = createMockGhEnv(
      tempDir,
      [
        {
          number: 999,
          title: ALERT_ISSUE_TITLE,
          body: `External user spoofed alert\n${ALERT_ISSUE_MARKER}`,
          author: { login: 'external-user' },
        },
      ],
      { respectAuthorFilter: false }
    );

    const result = spawnSync(process.execPath, [HELPER_PATH], {
      cwd: ROOT_DIR,
      env: { ...env, SYNC_REPORT_PATH: reportPath },
      encoding: 'utf8',
    });

    assert.equal(result.status, 0, `Expected exit code 0, got ${result.status}: ${result.stderr}`);

    const calls = readFileSync(logPath, 'utf8').trim().split('\n');
    assert.ok(
      calls.some(
        (line) => line.startsWith('issue list ') && line.includes('--author app/github-actions')
      ),
      `Expected gh issue list with --author app/github-actions, got:\n${calls.join('\n')}`
    );
    assert.ok(
      calls.some((line) => line.startsWith('issue create ')),
      `Expected gh issue create to be called, got:\n${calls.join('\n')}`
    );
    assert.ok(
      !calls.some((line) => line.startsWith('issue edit 999')),
      `Expected gh issue edit 999 NOT to be called, got:\n${calls.join('\n')}`
    );

    const updatedReport = JSON.parse(readFileSync(reportPath, 'utf8'));
    assert.equal(updatedReport.alertAction, 'created (#1001)');
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test('CLI updates bot-authored alert issue on failure and closes it on recovery', () => {
  for (const botLogin of ['app/github-actions', 'github-actions[bot]']) {
    const tempDir = mkdtempSync(join(tmpdir(), 'linkedin-helper-trusted-author-'));
    try {
      const reportPath = join(tempDir, 'sync-report.json');
      const botIssue = {
        number: 42,
        title: ALERT_ISSUE_TITLE,
        body: `Existing bot alert\n${ALERT_ISSUE_MARKER}`,
        author: { login: botLogin },
      };

      // Failure -> edit existing bot issue
      writeFileSync(reportPath, JSON.stringify(buildSyncReport({ ok: false }), null, 2), 'utf8');
      const failMock = createMockGhEnv(tempDir, [botIssue], { respectAuthorFilter: false });
      const failResult = spawnSync(process.execPath, [HELPER_PATH], {
        cwd: ROOT_DIR,
        env: { ...failMock.env, SYNC_REPORT_PATH: reportPath },
        encoding: 'utf8',
      });
      assert.equal(failResult.status, 0, failResult.stderr);
      const failCalls = readFileSync(failMock.logPath, 'utf8').trim().split('\n');
      assert.ok(
        failCalls.some((line) => line.startsWith('issue edit 42 ')),
        `Expected gh issue edit 42 for ${botLogin}, got:\n${failCalls.join('\n')}`
      );
      assert.equal(JSON.parse(readFileSync(reportPath, 'utf8')).alertAction, 'updated (#42)');

      // Recovery -> close existing bot issue
      writeFileSync(reportPath, JSON.stringify(buildSyncReport({ ok: true }), null, 2), 'utf8');
      const okMock = createMockGhEnv(tempDir, [botIssue], { respectAuthorFilter: false });
      const okResult = spawnSync(process.execPath, [HELPER_PATH], {
        cwd: ROOT_DIR,
        env: { ...okMock.env, SYNC_REPORT_PATH: reportPath },
        encoding: 'utf8',
      });
      assert.equal(okResult.status, 0, okResult.stderr);
      const okCalls = readFileSync(okMock.logPath, 'utf8').trim().split('\n');
      assert.ok(
        okCalls.some((line) => line.startsWith('issue close 42 ')),
        `Expected gh issue close 42 for ${botLogin}, got:\n${okCalls.join('\n')}`
      );
      assert.equal(JSON.parse(readFileSync(reportPath, 'utf8')).alertAction, 'closed (#42)');
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  }
});

test('CLI does not close an external-user issue on recovery', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'linkedin-helper-untrusted-close-'));
  try {
    const reportPath = join(tempDir, 'sync-report.json');
    writeFileSync(reportPath, JSON.stringify(buildSyncReport({ ok: true }), null, 2), 'utf8');

    const { logPath, env } = createMockGhEnv(
      tempDir,
      [
        {
          number: 999,
          title: ALERT_ISSUE_TITLE,
          body: `External user spoofed alert\n${ALERT_ISSUE_MARKER}`,
          author: { login: 'external-user' },
        },
      ],
      { respectAuthorFilter: false }
    );

    const result = spawnSync(process.execPath, [HELPER_PATH], {
      cwd: ROOT_DIR,
      env: { ...env, SYNC_REPORT_PATH: reportPath },
      encoding: 'utf8',
    });

    assert.equal(result.status, 0, result.stderr);
    const calls = readFileSync(logPath, 'utf8').trim().split('\n');
    assert.ok(
      !calls.some((line) => line.startsWith('issue close ')),
      `Expected gh issue close NOT to be called, got:\n${calls.join('\n')}`
    );
    assert.equal(JSON.parse(readFileSync(reportPath, 'utf8')).alertAction, 'none');
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test('CLI alert issue displays provider-plan-blocked and provider-aware remediation steps', () => {
  const tempDir = mkdtempSync(join(tmpdir(), 'linkedin-helper-plan-blocked-'));
  try {
    const reportPath = join(tempDir, 'sync-report.json');
    const capturedBodyPath = join(tempDir, 'captured-issue-body.md');
    const planBlockedReport = {
      ...buildSyncReport({ ok: false }),
      status: 'provider-plan-blocked',
      provider: 'apify',
      errors: [
        'Apify returned an error payload: Users on the free Apify plan can run the actor through the UI and not via other methods.',
      ],
    };
    writeFileSync(reportPath, JSON.stringify(planBlockedReport, null, 2), 'utf8');

    const binDir = join(tempDir, 'bin');
    const mockGhPath = join(binDir, 'gh');
    mkdirSync(binDir, { recursive: true });
    writeFileSync(
      mockGhPath,
      `#!/usr/bin/env node
import { writeFileSync } from 'node:fs';
const args = process.argv.slice(2);
if (args[0] === 'issue' && args[1] === 'list') {
  process.stdout.write('[]');
  process.exit(0);
}
if (args[0] === 'issue' && args[1] === 'create') {
  const bodyIndex = args.indexOf('--body');
  if (bodyIndex !== -1) {
    writeFileSync(process.env.CAPTURED_BODY_PATH, args[bodyIndex + 1], 'utf8');
  }
  process.stdout.write('https://github.com/Gaspar1992/portfolio/issues/2027\\n');
  process.exit(0);
}
process.exit(1);
`,
      'utf8'
    );
    chmodSync(mockGhPath, 0o755);

    const result = spawnSync(process.execPath, [HELPER_PATH], {
      cwd: ROOT_DIR,
      env: createCleanEnv({
        PATH: `${binDir}${delimiter}${process.env.PATH ?? ''}`,
        GH_TOKEN: 'mock-token',
        SYNC_REPORT_PATH: reportPath,
        CAPTURED_BODY_PATH: capturedBodyPath,
      }),
      encoding: 'utf8',
    });

    assert.equal(result.status, 0, result.stderr);
    const issueBody = readFileSync(capturedBodyPath, 'utf8');
    assert.match(issueBody, /Source status: provider-plan-blocked/);
    assert.match(issueBody, /Sync provider: apify/);
    assert.match(issueBody, /LINKEDIN_SYNC_PROVIDER/);
    assert.match(issueBody, /provider=linkedin-export/);
    assert.doesNotMatch(
      issueBody,
      /Confirm the configured Apify actor .* returns public profile fields/
    );
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

test('sync-linkedin.yml defines workflow_dispatch inputs and skips APIFY_TOKEN gate for non-Apify providers', () => {
  const workflow = readFileSync(WORKFLOW_PATH, 'utf8');
  assert.match(workflow, /workflow_dispatch:\s*\n\s+inputs:/);
  assert.match(workflow, /\bprovider:\s*\n/);
  assert.match(workflow, /\bpayload_json:\s*\n/);
  assert.match(workflow, /- linkedin-export/);
  assert.match(workflow, /- json-payload/);
  assert.match(workflow, /- http-json/);

  const stepHeader = '      - name: Resolve sync provider and verify credentials\n';
  const stepStart = workflow.indexOf(stepHeader);
  assert.notEqual(stepStart, -1, 'Expected Resolve sync provider and verify credentials step');
  const runMarker = '        run: |\n';
  const runStart = workflow.indexOf(runMarker, stepStart);
  assert.notEqual(runStart, -1, 'Expected run block in credential resolution step');

  const scriptLines = [];
  for (const line of workflow.slice(runStart + runMarker.length).split('\n')) {
    if (line.length > 0 && !line.startsWith('          ')) {
      break;
    }
    scriptLines.push(line.startsWith('          ') ? line.slice(10) : '');
  }
  const checkScript = scriptLines.join('\n');

  const tempDir = mkdtempSync(join(tmpdir(), 'linkedin-workflow-gate-'));
  try {
    const githubOutputPath = join(tempDir, 'github-output.txt');

    // http-json succeeds without APIFY_TOKEN
    writeFileSync(githubOutputPath, '', 'utf8');
    const httpJsonRun = spawnSync('bash', ['-euo', 'pipefail', '-c', checkScript], {
      cwd: ROOT_DIR,
      env: createCleanEnv({
        GITHUB_OUTPUT: githubOutputPath,
        INPUT_PROVIDER: 'auto',
        VAR_PROVIDER: 'http-json',
        APIFY_TOKEN: '',
        LINKEDIN_PROVIDER_URL: 'https://provider.example.com/profile',
        LINKEDIN_FALLBACK_PAYLOAD_JSON: '',
      }),
      encoding: 'utf8',
    });
    assert.equal(httpJsonRun.status, 0, httpJsonRun.stderr);
    assert.match(readFileSync(githubOutputPath, 'utf8'), /^provider=http-json$/m);

    // linkedin-export fallback succeeds without APIFY_TOKEN
    writeFileSync(githubOutputPath, '', 'utf8');
    const exportFallbackRun = spawnSync('bash', ['-euo', 'pipefail', '-c', checkScript], {
      cwd: ROOT_DIR,
      env: createCleanEnv({
        GITHUB_OUTPUT: githubOutputPath,
        INPUT_PROVIDER: 'linkedin-export',
        VAR_PROVIDER: 'apify',
        APIFY_TOKEN: '',
        LINKEDIN_PROVIDER_URL: '',
        LINKEDIN_FALLBACK_PAYLOAD_JSON: '{"Profile":{}}',
      }),
      encoding: 'utf8',
    });
    assert.equal(exportFallbackRun.status, 0, exportFallbackRun.stderr);
    assert.match(readFileSync(githubOutputPath, 'utf8'), /^provider=linkedin-export$/m);

    // apify fails without APIFY_TOKEN and writes missing-credentials report
    const reportPath = join(tempDir, 'missing-apify-report.json');
    writeFileSync(githubOutputPath, '', 'utf8');
    const apifyMissingRun = spawnSync('bash', ['-euo', 'pipefail', '-c', checkScript], {
      cwd: ROOT_DIR,
      env: createCleanEnv({
        GITHUB_OUTPUT: githubOutputPath,
        SYNC_REPORT_PATH: reportPath,
        INPUT_PROVIDER: 'auto',
        VAR_PROVIDER: '',
        APIFY_TOKEN: '',
        LINKEDIN_PROVIDER_URL: '',
        LINKEDIN_FALLBACK_PAYLOAD_JSON: '',
      }),
      encoding: 'utf8',
    });
    assert.equal(apifyMissingRun.status, 1);
    const missingReport = JSON.parse(readFileSync(reportPath, 'utf8'));
    assert.equal(missingReport.status, 'missing-credentials');
    assert.equal(missingReport.provider, 'apify');
  } finally {
    rmSync(tempDir, { recursive: true, force: true });
  }
});

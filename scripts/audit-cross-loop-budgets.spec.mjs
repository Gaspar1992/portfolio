import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
  auditCrossLoopBudgetStats,
  auditCrossLoopBudgets,
  COMPONENT_STYLE_BASE_BUDGET_BYTES,
  COMPONENT_STYLE_RATCHET_EXCEPTIONS,
  formatBudgetReport,
  formatBudgetStepSummary,
  hasUrgentFixCommitTrailer,
  INITIAL_BUNDLE_BUDGET_BYTES,
  INITIAL_BUNDLE_MAX_CEILING_BYTES,
  INITIAL_BUNDLE_MAX_DELTA_BYTES,
  isUrgentFixBypassEnabled,
  normalizeComponentStylePath,
  parsePrNumbersFromCommitMessages,
  resolveBaseShaFromEvent,
  resolveCiAuditContext,
  resolveUrgentFixBypass,
  ZERO_GIT_SHA,
} from './audit-cross-loop-budgets.mjs';

const TEST_RATCHET_EXCEPTIONS = Object.freeze({
  'src/app/sections/about/about.component.ts': 7_000,
  'src/app/layout/reel-index/reel-index.component.scss': 4_300,
});

function createBaselineStats() {
  return {
    outputs: {
      'main-ABC123.js': {
        entryPoint: 'src/main.ts',
        bytes: 310_080,
        imports: [],
        inputs: {
          'src/main.ts': { bytesInOutput: 120 },
        },
      },
      'styles-XYZ789.css': {
        entryPoint: 'angular:styles/global:styles',
        bytes: 32_587,
        imports: [{ path: 'media/film-grain.png', kind: 'url-token' }],
        inputs: {
          'src/styles.scss': { bytesInOutput: 32_587 },
        },
      },
      'cinema-stage.css': {
        entryPoint: 'angular:styles/global:cinema-stage',
        bytes: 41_469,
        imports: [],
        inputs: {
          'src/styles/cinema-stage.scss': { bytesInOutput: 41_469 },
        },
      },
      'chunk-LAZY1.js': {
        entryPoint: 'src/app/sections/projects/projects.component.ts',
        bytes: 75_541,
        imports: [{ path: 'main-ABC123.js', kind: 'import-statement' }],
        inputs: {},
      },
      'about.component-HASH1.css': {
        bytes: 3_926,
        'ng-component': true,
        inputs: {
          'angular:styles/component:scss;2f46da1bc6394d25;/app/portfolio/src/app/sections/about/about.component.ts':
            { bytesInOutput: 3_926 },
        },
      },
      'reel-index.component-HASH2.css': {
        bytes: 3_765,
        'ng-component': true,
        inputs: {
          'src/app/layout/reel-index/reel-index.component.scss': { bytesInOutput: 3_765 },
        },
      },
      'hero.component-HASH3.css': {
        bytes: 2_858,
        'ng-component': true,
        inputs: {
          'angular:styles/component:scss;e92fe2f48bb68918;/home/runner/work/portfolio/portfolio/src/app/sections/hero/hero.component.ts':
            { bytesInOutput: 2_858 },
        },
      },
      'navigation.component-HASH4.css': {
        bytes: 2_833,
        'ng-component': true,
        inputs: {
          'src/app/layout/navigation/navigation.component.scss': { bytesInOutput: 2_833 },
        },
      },
    },
  };
}

describe('audit-cross-loop-budgets', () => {
  it('passes with baseline stats respecting absolute ceiling and 4 kB component style budget', () => {
    expect(COMPONENT_STYLE_RATCHET_EXCEPTIONS).toEqual({});
    expect(INITIAL_BUNDLE_MAX_DELTA_BYTES).toBe(8_000);
    expect(INITIAL_BUNDLE_MAX_CEILING_BYTES).toBe(375_000);
    expect(INITIAL_BUNDLE_BUDGET_BYTES).toBe(INITIAL_BUNDLE_MAX_CEILING_BYTES);

    const result = auditCrossLoopBudgetStats(createBaselineStats());

    expect(result.ok).toBe(true);
    expect(result.initialBundle.totalBytes).toBe(342_667);
    expect(result.initialBundle.limitBytes).toBe(INITIAL_BUNDLE_MAX_CEILING_BYTES);
    expect(result.initialBundle.mode).toBe('ceiling-only');
    expect(result.initialBundle.degradedReason).toBe('no-base-stats-provided');
    expect(result.violations).toEqual([]);
    expect(result.staleExceptions).toEqual([]);
    expect(result.componentStyles).toHaveLength(4);
  });

  it('normalizes inline angular component style paths across CI, local, and relative formats', () => {
    expect(
      normalizeComponentStylePath(
        'angular:styles/component:scss;2f46da1bc6394d25;/home/runner/work/portfolio/portfolio/src/app/sections/about/about.component.ts'
      )
    ).toBe('src/app/sections/about/about.component.ts');

    expect(
      normalizeComponentStylePath('./src/app/layout/reel-index/reel-index.component.scss')
    ).toBe('src/app/layout/reel-index/reel-index.component.scss');
  });

  it('approves a PR when initial bundle growth is within the +8 kB delta and below the 375 kB ceiling', () => {
    const baseStats = createBaselineStats();
    const prStats = createBaselineStats();
    // Simulate a realistic feature PR adding +4.5 kB (pushing total to 347.17 kB > old 345 kB cap)
    delete prStats.outputs['main-ABC123.js'];
    prStats.outputs['main-DEF456.js'] = {
      entryPoint: 'src/main.ts',
      bytes: 314_580,
      imports: [],
      inputs: { 'src/main.ts': { bytesInOutput: 120 } },
    };

    const result = auditCrossLoopBudgetStats(prStats, { baseStats });

    expect(result.ok).toBe(true);
    expect(result.initialBundle.mode).toBe('delta');
    expect(result.initialBundle.baseBytes).toBe(342_667);
    expect(result.initialBundle.totalBytes).toBe(347_167);
    expect(result.initialBundle.deltaBytes).toBe(4_500);
    expect(result.initialBundle.chunkDeltas).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          chunk: 'main.js',
          baseBytes: 310_080,
          currentBytes: 314_580,
          deltaBytes: 4_500,
        }),
      ])
    );
    expect(result.violations).toEqual([]);
  });

  it('rejects a PR when initial bundle delta exceeds +8 kB even if total stays under 375 kB', () => {
    const baseStats = createBaselineStats();
    const prStats = createBaselineStats();
    prStats.outputs['main-ABC123.js'].bytes = 320_080; // +10,000 B delta -> 352,667 B total

    const result = auditCrossLoopBudgetStats(prStats, { baseStats });

    expect(result.ok).toBe(false);
    expect(result.initialBundle.mode).toBe('delta');
    expect(result.initialBundle.deltaBytes).toBe(10_000);
    expect(result.violations).toEqual([
      expect.objectContaining({
        type: 'initial-bundle-delta',
        baseBytes: 342_667,
        measuredBytes: 352_667,
        deltaBytes: 10_000,
        limitBytes: INITIAL_BUNDLE_MAX_DELTA_BYTES,
        overByBytes: 2_000,
      }),
    ]);

    const report = formatBudgetReport(result);
    expect(report).toContain('[initial-bundle-delta]');
    expect(report).toContain('342667 B (342.67 kB)');
    expect(report).toContain('352667 B (352.67 kB)');
    expect(report).toContain('+10000 B (+10.00 kB)');
    expect(report).toContain('main.js: +10000 B (+10.00 kB)');
    expect(report).toContain('Do NOT edit unrelated global styles in src/styles.scss');
    expect(report).toContain('Bypass-Bundle-Budget: urgent-fix');
  });

  it('rejects a PR when initial bundle exceeds the 375 kB absolute ceiling even if delta is within +8 kB', () => {
    const baseStats = createBaselineStats();
    baseStats.outputs['main-ABC123.js'].bytes = 340_000; // base total = 372,587 B
    const prStats = createBaselineStats();
    prStats.outputs['main-ABC123.js'].bytes = 344_000; // PR total = 376,587 B (+4,000 B delta)

    const result = auditCrossLoopBudgetStats(prStats, { baseStats });

    expect(result.ok).toBe(false);
    expect(result.initialBundle.deltaBytes).toBe(4_000);
    expect(result.violations).toEqual([
      expect.objectContaining({
        type: 'initial-bundle-ceiling',
        measuredBytes: 376_587,
        limitBytes: INITIAL_BUNDLE_MAX_CEILING_BYTES,
        overByBytes: 1_587,
      }),
    ]);

    const report = formatBudgetReport(result);
    expect(report).toContain('[initial-bundle-ceiling]');
    expect(report).toContain('376587 B (376.59 kB)');
    expect(report).toContain('375000 B (375.00 kB)');
  });

  it('degrades safely to ceiling-only validation when base stats file is missing or malformed', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'audit-cross-loop-degrade-'));
    try {
      const prStats = createBaselineStats();
      prStats.outputs['main-ABC123.js'].bytes = 320_000; // 352,587 B (under 375 kB ceiling)
      const statsPath = join(tempDir, 'browser-stats.json');
      const summaryPath = join(tempDir, 'step-summary.md');
      writeFileSync(statsPath, JSON.stringify(prStats), 'utf8');

      // Missing base stats file -> degrades cleanly and passes under 375 kB ceiling
      const missingBaseResult = auditCrossLoopBudgets(statsPath, {
        baseStatsPath: join(tempDir, 'does-not-exist.json'),
        stepSummaryPath: summaryPath,
      });
      expect(missingBaseResult.ok).toBe(true);
      expect(missingBaseResult.initialBundle.mode).toBe('ceiling-only');
      expect(missingBaseResult.initialBundle.degradedReason).toContain('base-stats-not-found');

      const summary = readFileSync(summaryPath, 'utf8');
      expect(summary).toContain('N/A (ceiling-only)');
      expect(summary).toContain('375000 B (375.00 kB)');

      // Malformed base stats file -> degrades cleanly without crashing
      const badBasePath = join(tempDir, 'bad-base.json');
      writeFileSync(badBasePath, '{bad-json', 'utf8');
      const badBaseResult = auditCrossLoopBudgets(statsPath, {
        baseStatsPath: badBasePath,
      });
      expect(badBaseResult.ok).toBe(true);
      expect(badBaseResult.initialBundle.mode).toBe('ceiling-only');
      expect(badBaseResult.initialBundle.degradedReason).toContain('base-stats-invalid');

      // Exceeding 375 kB ceiling still fails in degraded ceiling-only mode
      prStats.outputs['main-ABC123.js'].bytes = 350_000; // 382,587 B > 375,000 B
      writeFileSync(statsPath, JSON.stringify(prStats), 'utf8');
      expect(() =>
        auditCrossLoopBudgets(statsPath, {
          baseStatsPath: join(tempDir, 'does-not-exist.json'),
        })
      ).toThrow(/\[initial-bundle-ceiling\]/);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('includes statically imported initial JS chunks while excluding lazy chunks and cinema-stage.css', () => {
    const baseStats = createBaselineStats();
    const stats = createBaselineStats();
    stats.outputs['chunk-INITSHARED.js'] = {
      bytes: 9_000,
      imports: [],
      inputs: {},
    };
    stats.outputs['main-ABC123.js'].imports.push({
      path: 'chunk-INITSHARED.js',
      kind: 'import-statement',
    });

    const result = auditCrossLoopBudgetStats(stats, { baseStats });

    expect(result.ok).toBe(false);
    expect(result.initialBundle.totalBytes).toBe(351_667);
    expect(result.initialBundle.deltaBytes).toBe(9_000);
    expect(result.initialBundle.chunks.map((c) => c.chunk)).toEqual([
      'main-ABC123.js',
      'chunk-INITSHARED.js',
      'styles-XYZ789.css',
    ]);
  });

  it('fails when any non-excepted component style exceeds 4 kB and reports file, bytes, and limit', () => {
    const stats = createBaselineStats();
    stats.outputs['hero.component-HASH3.css'].bytes = 4_150;
    stats.outputs['navigation.component-HASH4.css'].bytes = 4_001;

    const result = auditCrossLoopBudgetStats(stats);

    expect(result.ok).toBe(false);
    expect(result.violations).toHaveLength(2);
    expect(result.violations).toEqual([
      expect.objectContaining({
        type: 'component-style',
        filePath: 'src/app/layout/navigation/navigation.component.scss',
        measuredBytes: 4_001,
        limitBytes: COMPONENT_STYLE_BASE_BUDGET_BYTES,
        overByBytes: 1,
      }),
      expect.objectContaining({
        type: 'component-style',
        filePath: 'src/app/sections/hero/hero.component.ts',
        measuredBytes: 4_150,
        limitBytes: COMPONENT_STYLE_BASE_BUDGET_BYTES,
        overByBytes: 150,
      }),
    ]);

    const report = formatBudgetReport(result);
    expect(report).toContain('src/app/sections/hero/hero.component.ts');
    expect(report).toContain('4150 B (4.15 kB)');
    expect(report).toContain('4000 B (4.00 kB)');
  });

  it('fails when an excepted component exceeds its individual ratchet ceiling', () => {
    const stats = createBaselineStats();
    stats.outputs['about.component-HASH1.css'].bytes = 7_120;
    stats.outputs['reel-index.component-HASH2.css'].bytes = 4_350;

    const result = auditCrossLoopBudgetStats(stats, {
      ratchetExceptions: TEST_RATCHET_EXCEPTIONS,
    });

    expect(result.ok).toBe(false);
    expect(result.violations).toEqual([
      expect.objectContaining({
        type: 'component-style-ratchet',
        filePath: 'src/app/layout/reel-index/reel-index.component.scss',
        measuredBytes: 4_350,
        limitBytes: TEST_RATCHET_EXCEPTIONS['src/app/layout/reel-index/reel-index.component.scss'],
        overByBytes: 50,
      }),
      expect.objectContaining({
        type: 'component-style-ratchet',
        filePath: 'src/app/sections/about/about.component.ts',
        measuredBytes: 7_120,
        limitBytes: TEST_RATCHET_EXCEPTIONS['src/app/sections/about/about.component.ts'],
        overByBytes: 120,
      }),
    ]);
  });

  it('flags ratchet hygiene failure when an excepted component drops to <= 4 kB', () => {
    const stats = createBaselineStats();
    stats.outputs['about.component-HASH1.css'].bytes = 6_955;
    stats.outputs['reel-index.component-HASH2.css'].bytes = 3_920;

    const result = auditCrossLoopBudgetStats(stats, {
      ratchetExceptions: TEST_RATCHET_EXCEPTIONS,
    });

    expect(result.ok).toBe(false);
    expect(result.violations).toEqual([]);
    expect(result.staleExceptions).toEqual([
      {
        filePath: 'src/app/layout/reel-index/reel-index.component.scss',
        measuredBytes: 3_920,
        ceilingBytes: 4_300,
        baseLimitBytes: COMPONENT_STYLE_BASE_BUDGET_BYTES,
        reason: 'meets-base-budget',
      },
    ]);

    const report = formatBudgetReport(result);
    expect(report).toContain('[ratchet-hygiene]');
    expect(report).toContain('src/app/layout/reel-index/reel-index.component.scss');
    expect(report).toContain('3920 B (3.92 kB)');
  });

  it('flags ratchet hygiene failure when an excepted component is removed from the build', () => {
    const stats = createBaselineStats();
    stats.outputs['reel-index.component-HASH2.css'].bytes = 4_232;
    delete stats.outputs['about.component-HASH1.css'];

    const result = auditCrossLoopBudgetStats(stats, {
      ratchetExceptions: TEST_RATCHET_EXCEPTIONS,
    });

    expect(result.ok).toBe(false);
    expect(result.staleExceptions).toEqual([
      {
        filePath: 'src/app/sections/about/about.component.ts',
        measuredBytes: null,
        ceilingBytes: 7_000,
        baseLimitBytes: COMPONENT_STYLE_BASE_BUDGET_BYTES,
        reason: 'missing-from-build',
      },
    ]);
  });

  it('converts budget failures to non-blocking warnings and writes comparative step summary with bypass reason', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'audit-cross-loop-budgets-'));
    try {
      const baseStats = createBaselineStats();
      const badStats = createBaselineStats();
      badStats.outputs['main-ABC123.js'].bytes = 325_000; // +14,920 B delta -> 357,587 B total
      badStats.outputs['hero.component-HASH3.css'].bytes = 4_500;

      const baseStatsPath = join(tempDir, 'base-stats.json');
      const statsPath = join(tempDir, 'browser-stats.json');
      const summaryPath = join(tempDir, 'step-summary.md');
      writeFileSync(baseStatsPath, JSON.stringify(baseStats), 'utf8');
      writeFileSync(statsPath, JSON.stringify(badStats), 'utf8');

      expect(() =>
        auditCrossLoopBudgets(statsPath, { baseStatsPath, urgentFixBypass: false })
      ).toThrow(/\[initial-bundle-delta\]/);

      const bypassedResult = auditCrossLoopBudgets(statsPath, {
        baseStatsPath,
        urgentFixBypass: true,
        bypassReason: 'Associated PR #215 has label "urgent-fix" (push)',
        stepSummaryPath: summaryPath,
      });

      expect(bypassedResult.ok).toBe(false);
      expect(bypassedResult.bypassed).toBe(true);
      expect(bypassedResult.report).toContain('src/app/sections/hero/hero.component.ts');
      expect(bypassedResult.report).toContain('357587 B (357.59 kB)');

      const summary = readFileSync(summaryPath, 'utf8');
      expect(summary).toContain('urgent-fix');
      expect(summary).toContain('Associated PR #215 has label "urgent-fix" (push)');
      expect(summary).toContain('342667 B (342.67 kB)');
      expect(summary).toContain('357587 B (357.59 kB)');
      expect(summary).toContain('+14920 B (+14.92 kB)');
      expect(summary).toContain('375000 B (375.00 kB)');
      expect(summary).toContain('src/app/sections/hero/hero.component.ts');
      expect(summary).toContain('initial bundle');
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('writes comparative step summary table on passing delta runs', () => {
    const baseStats = createBaselineStats();
    const prStats = createBaselineStats();
    prStats.outputs['main-ABC123.js'].bytes = 312_080;

    const result = auditCrossLoopBudgetStats(prStats, { baseStats });
    const summary = formatBudgetStepSummary(result);

    expect(summary).toContain('Cross-loop bundle budget audit passed');
    expect(summary).toContain(
      '| Base (`main`) | Current | Delta | Max PR Delta | Absolute Ceiling | Status |'
    );
    expect(summary).toContain('342667 B (342.67 kB)');
    expect(summary).toContain('344667 B (344.67 kB)');
    expect(summary).toContain('+2000 B (+2.00 kB)');
    expect(summary).toContain('+8000 B (+8.00 kB)');
    expect(summary).toContain('375000 B (375.00 kB)');
  });

  it('parses urgent-fix bypass from environment variables, commit trailer, and CLI flags', () => {
    expect(isUrgentFixBypassEnabled({}, [])).toBe(false);
    expect(isUrgentFixBypassEnabled({ URGENT_FIX_BYPASS: 'false' }, [])).toBe(false);
    expect(isUrgentFixBypassEnabled({ URGENT_FIX_BYPASS: 'true' }, [])).toBe(true);
    expect(isUrgentFixBypassEnabled({ URGENT_FIX_BYPASS: 'TRUE' }, [])).toBe(true);
    expect(isUrgentFixBypassEnabled({ URGENT_FIX_BYPASS: '1' }, [])).toBe(true);
    expect(isUrgentFixBypassEnabled({}, ['--urgent-fix-bypass'])).toBe(true);
    expect(isUrgentFixBypassEnabled({}, ['--allow-budget-overrun'])).toBe(true);
    expect(
      isUrgentFixBypassEnabled(
        { COMMIT_MESSAGE: 'fix: emergency patch\n\nBypass-Bundle-Budget: urgent-fix' },
        []
      )
    ).toBe(true);

    expect(hasUrgentFixCommitTrailer('fix: hotfix\n\nBypass-Bundle-Budget: urgent-fix')).toBe(true);
    expect(hasUrgentFixCommitTrailer('bypass-bundle-budget: URGENT-FIX')).toBe(true);
    expect(hasUrgentFixCommitTrailer('fix: normal commit')).toBe(false);
  });

  it('extracts PR numbers from merge and squash commit messages', () => {
    expect(
      parsePrNumbersFromCommitMessages([
        'Merge pull request #215 from Gaspar1992/hotfix',
        'fix: critical deploy patch (#216)',
        'Merge pull request #215 from Gaspar1992/hotfix',
      ])
    ).toEqual([215, 216]);
  });

  it('resolves urgent-fix bypass across pull_request, push, and merge_group events', async () => {
    // 1. pull_request with urgent-fix label
    const prBypass = await resolveUrgentFixBypass({
      env: {},
      eventName: 'pull_request',
      eventPayload: {
        pull_request: {
          number: 220,
          labels: [{ name: 'urgent-fix' }],
        },
      },
      checkGitTrailer: false,
    });
    expect(prBypass).toEqual({
      enabled: true,
      source: 'pull-request-label',
      reason: 'PR #220 has label "urgent-fix"',
    });

    // 2. push event resolving associated PR via GitHub API
    const pushSha = 'a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2';
    const expectedPushUrl = `https://api.github.com/repos/Gaspar1992/portfolio/commits/${pushSha}/pulls`;
    const pushFetch = vi.fn(async (url) => {
      if (url === expectedPushUrl) {
        return {
          ok: true,
          json: async () => [{ number: 221, labels: [{ name: 'urgent-fix' }] }],
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });

    const pushBypass = await resolveUrgentFixBypass({
      env: {},
      eventName: 'push',
      repository: 'Gaspar1992/portfolio',
      sha: pushSha,
      token: 'test-token',
      eventPayload: {
        before: '1111111111111111111111111111111111111111',
        head_commit: { message: 'fix: hotfix (#221)' },
      },
      fetchImpl: pushFetch,
      checkGitTrailer: false,
    });
    expect(pushBypass).toEqual({
      enabled: true,
      source: 'github-commit-pr-label',
      reason: 'Associated PR #221 has label "urgent-fix" (push)',
    });
    expect(pushFetch).toHaveBeenCalledTimes(1);

    // 3. merge_group event resolving PR referenced in merge commit when commits/{sha}/pulls is empty
    const mgSha = 'b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3';
    const expectedMgCommitsUrl = `https://api.github.com/repos/Gaspar1992/portfolio/commits/${mgSha}/pulls`;
    const expectedMgPrUrl = 'https://api.github.com/repos/Gaspar1992/portfolio/pulls/222';
    const mgFetch = vi.fn(async (url) => {
      if (url === expectedMgCommitsUrl) {
        return { ok: true, json: async () => [] };
      }
      if (url === expectedMgPrUrl) {
        return {
          ok: true,
          json: async () => ({ number: 222, labels: [{ name: 'urgent-fix' }] }),
        };
      }
      return { ok: false, status: 404, json: async () => ({}) };
    });

    const mgBypass = await resolveUrgentFixBypass({
      env: {},
      eventName: 'merge_group',
      repository: 'Gaspar1992/portfolio',
      sha: mgSha,
      token: 'test-token',
      eventPayload: {
        merge_group: {
          base_sha: '2222222222222222222222222222222222222222',
          head_sha: mgSha,
          head_commit: { message: 'Merge pull request #222 from Gaspar1992/p0-fix' },
        },
      },
      fetchImpl: mgFetch,
      checkGitTrailer: false,
    });
    expect(mgBypass).toEqual({
      enabled: true,
      source: 'github-pr-label',
      reason: 'Referenced PR #222 has label "urgent-fix" (merge_group)',
    });

    // 4. Deterministic commit trailer fallback when API fails on push
    const warnings = [];
    const failingFetch = vi.fn(async () => ({ ok: false, status: 500, json: async () => ({}) }));
    const trailerBypass = await resolveUrgentFixBypass({
      env: {},
      eventName: 'push',
      repository: 'Gaspar1992/portfolio',
      sha: pushSha,
      token: 'test-token',
      eventPayload: {
        head_commit: {
          message: 'fix: urgent production patch\n\nBypass-Bundle-Budget: urgent-fix',
        },
      },
      fetchImpl: failingFetch,
      onWarning: (msg) => warnings.push(msg),
      checkGitTrailer: false,
    });
    expect(trailerBypass).toEqual({
      enabled: true,
      source: 'commit-trailer',
      reason: 'Commit trailer "Bypass-Bundle-Budget: urgent-fix"',
    });
    expect(warnings.length).toBeGreaterThan(0);

    // 5. Normal push without label or trailer -> bypass disabled
    const noPrFetch = vi.fn(async () => ({ ok: true, json: async () => [] }));
    const normalPush = await resolveUrgentFixBypass({
      env: {},
      eventName: 'push',
      repository: 'Gaspar1992/portfolio',
      sha: pushSha,
      token: 'test-token',
      eventPayload: {
        head_commit: { message: 'feat: regular change' },
      },
      fetchImpl: noPrFetch,
      checkGitTrailer: false,
    });
    expect(normalPush.enabled).toBe(false);
  });

  it('bounds concurrent referenced PR lookups and returns the first match in input order', async () => {
    const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const cap = 3;
    const pushSha = 'c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4';
    const commitsUrl = `https://api.github.com/repos/Gaspar1992/portfolio/commits/${pushSha}/pulls`;
    const warnings = [];

    let activeInFlight = 0;
    let maxInFlight = 0;

    // Input order: #501 (fails), #502 (urgent-fix, slow 40ms), #503 (no label),
    // #504 (urgent-fix, fast 5ms), #505 (no label). Must return #502 deterministically.
    const prConfig = new Map([
      [501, { delayMs: 15, fail: true }],
      [502, { delayMs: 40, labels: [{ name: 'urgent-fix' }] }],
      [503, { delayMs: 20, labels: [{ name: 'chore' }] }],
      [504, { delayMs: 5, labels: [{ name: 'urgent-fix' }] }],
      [505, { delayMs: 15, labels: [{ name: 'chore' }] }],
    ]);

    const fetchImpl = vi.fn(async (url) => {
      if (url === commitsUrl) {
        return { ok: true, json: async () => [] };
      }

      const match = url.match(/\/pulls\/(\d+)$/);
      const prNumber = match ? Number(match[1]) : null;
      const entry = prConfig.get(prNumber);

      activeInFlight += 1;
      maxInFlight = Math.max(maxInFlight, activeInFlight);
      try {
        await delay(entry?.delayMs ?? 15);
        if (entry?.fail) {
          return { ok: false, status: 500, json: async () => ({}) };
        }
        return {
          ok: true,
          json: async () => ({ number: prNumber, labels: entry?.labels ?? [] }),
        };
      } finally {
        activeInFlight -= 1;
      }
    });

    const result = await resolveUrgentFixBypass({
      env: {},
      eventName: 'push',
      repository: 'Gaspar1992/portfolio',
      sha: pushSha,
      token: 'test-token',
      eventPayload: {
        head_commit: {
          message: 'Merge pull request #501 (#502) (#503) (#504) (#505)',
        },
      },
      fetchImpl,
      concurrency: cap,
      onWarning: (msg) => warnings.push(msg),
      checkGitTrailer: false,
    });

    expect(maxInFlight).toBeGreaterThan(1);
    expect(maxInFlight).toBeLessThanOrEqual(cap);
    expect(result).toEqual({
      enabled: true,
      source: 'github-pr-label',
      reason: 'Referenced PR #502 has label "urgent-fix" (push)',
    });
    expect(warnings).toEqual([expect.stringContaining('Failed to query PR #501')]);
  });

  it('forwards concurrency cap to merge_group event urgent-fix bypass resolution', async () => {
    const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const cap = 2;
    const mgSha = 'd4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5';
    const warnings = [];

    let activeInFlight = 0;
    let maxInFlight = 0;

    const prConfig = new Map([
      [601, { delayMs: 15, fail: true }],
      [602, { delayMs: 35, labels: [{ name: 'urgent-fix' }] }],
      [603, { delayMs: 15, labels: [{ name: 'chore' }] }],
      [604, { delayMs: 5, labels: [{ name: 'urgent-fix' }] }],
    ]);

    const fetchImpl = vi.fn(async (url) => {
      if (url.includes('/compare/')) {
        return { ok: true, json: async () => ({ commits: [] }) };
      }

      const match = url.match(/\/pulls\/(\d+)$/);
      const prNumber = match ? Number(match[1]) : null;
      const entry = prConfig.get(prNumber);

      activeInFlight += 1;
      maxInFlight = Math.max(maxInFlight, activeInFlight);
      try {
        await delay(entry?.delayMs ?? 15);
        if (entry?.fail) {
          return { ok: false, status: 500, json: async () => ({}) };
        }
        return {
          ok: true,
          json: async () => ({ number: prNumber, labels: entry?.labels ?? [] }),
        };
      } finally {
        activeInFlight -= 1;
      }
    });

    const result = await resolveUrgentFixBypass({
      env: {},
      eventName: 'merge_group',
      repository: 'Gaspar1992/portfolio',
      sha: mgSha,
      token: 'test-token',
      eventPayload: {
        merge_group: {
          base_sha: '2222222222222222222222222222222222222222',
          head_sha: mgSha,
          head_commit: {
            message: 'Merge pull request #601 (#602) (#603) (#604)',
          },
        },
      },
      fetchImpl,
      concurrency: cap,
      onWarning: (msg) => warnings.push(msg),
      checkGitTrailer: false,
    });

    expect(maxInFlight).toBeGreaterThan(1);
    expect(maxInFlight).toBeLessThanOrEqual(cap);
    expect(result).toEqual({
      enabled: true,
      source: 'github-pr-label',
      reason: 'Referenced PRs #602, #604 have label "urgent-fix" (merge_group)',
    });
    expect(warnings).toEqual([expect.stringContaining('Could not fetch PR #601')]);
  });

  it('resolves base_sha and writes GITHUB_OUTPUT for pull_request, merge_group, and push', async () => {
    const staleBaseSha = '1111111111111111111111111111111111111111';
    const mergeFirstParentSha = '7a3357e111111111111111111111111111111111';
    const mergeSecondParentSha = '7a2a176222222222222222222222222222222222';

    // Non-merge checkout -> falls back to pull_request.base.sha
    expect(
      resolveBaseShaFromEvent(
        'pull_request',
        { pull_request: { base: { sha: staleBaseSha } } },
        { resolveGitRef: () => '' }
      )
    ).toBe(staleBaseSha);

    // Synthetic merge commit (HEAD^2 exists) -> resolves HEAD^1 instead of stale pull_request.base.sha
    const mergeResolver = (ref) => {
      if (ref === 'HEAD^1') return mergeFirstParentSha;
      if (ref === 'HEAD^2') return mergeSecondParentSha;
      return '';
    };
    expect(
      resolveBaseShaFromEvent(
        'pull_request',
        { pull_request: { base: { sha: staleBaseSha } } },
        { resolveGitRef: mergeResolver }
      )
    ).toBe(mergeFirstParentSha);

    expect(
      resolveBaseShaFromEvent('merge_group', {
        merge_group: { base_sha: '2222222222222222222222222222222222222222' },
      })
    ).toBe('2222222222222222222222222222222222222222');
    expect(
      resolveBaseShaFromEvent('push', {
        before: '3333333333333333333333333333333333333333',
      })
    ).toBe('3333333333333333333333333333333333333333');
    expect(resolveBaseShaFromEvent('push', { before: ZERO_GIT_SHA })).toBe('');

    const tempDir = mkdtempSync(join(tmpdir(), 'audit-ci-context-'));
    try {
      const outputPath = join(tempDir, 'github-output.txt');
      const context = await resolveCiAuditContext({
        env: {},
        eventName: 'push',
        eventPayload: {
          before: '3333333333333333333333333333333333333333',
          head_commit: {
            message: 'fix: hotfix\n\nBypass-Bundle-Budget: urgent-fix',
          },
        },
        githubOutputPath: outputPath,
        checkGitTrailer: false,
      });

      expect(context.baseSha).toBe('3333333333333333333333333333333333333333');
      expect(context.urgentFixBypass).toBe(true);

      const written = readFileSync(outputPath, 'utf8');
      expect(written).toContain('base_sha=3333333333333333333333333333333333333333');
      expect(written).toContain('urgent_fix_bypass=true');
      expect(written).toContain(
        'urgent_fix_bypass_reason=Commit trailer "Bypass-Bundle-Budget: urgent-fix"'
      );

      // pull_request with synthetic merge commit writes HEAD^1 to GITHUB_OUTPUT
      const prOutputPath = join(tempDir, 'pr-github-output.txt');
      const prContext = await resolveCiAuditContext({
        env: {},
        eventName: 'pull_request',
        eventPayload: {
          pull_request: {
            number: 196,
            base: { sha: staleBaseSha },
            labels: [],
          },
        },
        resolveGitRef: mergeResolver,
        githubOutputPath: prOutputPath,
        checkGitTrailer: false,
      });

      expect(prContext.baseSha).toBe(mergeFirstParentSha);
      expect(prContext.urgentFixBypass).toBe(false);
      const prWritten = readFileSync(prOutputPath, 'utf8');
      expect(prWritten).toContain(`base_sha=${mergeFirstParentSha}`);
      expect(prWritten).toContain('urgent_fix_bypass=false');
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('resolves merge_group urgent-fix bypass via Compare API and preserves commit trailer fallback', async () => {
    const baseSha = '2222222222222222222222222222222222222222';
    const headSha = 'c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4';
    const compareUrl = `https://api.github.com/repos/Gaspar1992/portfolio/compare/${baseSha}...${headSha}`;
    const pr240Url = 'https://api.github.com/repos/Gaspar1992/portfolio/pulls/240';

    const compareFetch = vi.fn(async (url) => {
      if (url === compareUrl) {
        return {
          ok: true,
          text: async () =>
            JSON.stringify({
              commits: [{ sha: 'abc1234', commit: { message: 'fix: p0 hotfix (#240)' } }],
            }),
        };
      }
      if (url === pr240Url) {
        return {
          ok: true,
          text: async () => JSON.stringify({ number: 240, labels: [{ name: 'urgent-fix' }] }),
        };
      }
      return { ok: false, status: 404, text: async () => '{}' };
    });

    const bypass = await resolveUrgentFixBypass({
      env: {},
      eventName: 'merge_group',
      repository: 'Gaspar1992/portfolio',
      sha: headSha,
      token: 'test-token',
      eventPayload: {
        merge_group: {
          base_sha: baseSha,
          head_sha: headSha,
          head_ref: 'refs/heads/gh-readonly-queue/main/batch-c3d4e5f',
          head_commit: { message: 'Merge group for batch' },
        },
      },
      fetchImpl: compareFetch,
      checkGitTrailer: false,
    });

    expect(bypass).toEqual({
      enabled: true,
      source: 'github-pr-label',
      reason: 'Referenced PR #240 has label "urgent-fix" (merge_group)',
    });

    // Commit trailer fallback still works on merge_group when API fails
    const trailerBypass = await resolveUrgentFixBypass({
      env: {},
      eventName: 'merge_group',
      repository: 'Gaspar1992/portfolio',
      sha: headSha,
      token: 'test-token',
      eventPayload: {
        merge_group: {
          base_sha: baseSha,
          head_sha: headSha,
          head_commit: { message: 'fix: emergency\n\nBypass-Bundle-Budget: urgent-fix' },
        },
      },
      fetchImpl: vi.fn(async () => ({ ok: false, status: 500, text: async () => '{}' })),
      checkGitTrailer: false,
    });

    expect(trailerBypass).toEqual({
      enabled: true,
      source: 'commit-trailer',
      reason: 'Commit trailer "Bypass-Bundle-Budget: urgent-fix"',
    });
  });

  it('fails closed when base_sha is set and base-browser-stats.json is missing unless urgentFixBypass is active', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'audit-fail-closed-'));
    try {
      const prStats = createBaselineStats();
      prStats.outputs['main-ABC123.js'].bytes = 320_000; // under 375 kB ceiling
      const statsPath = join(tempDir, 'browser-stats.json');
      const missingBasePath = join(tempDir, 'base-browser-stats.json');
      const summaryPath = join(tempDir, 'step-summary.md');
      writeFileSync(statsPath, JSON.stringify(prStats), 'utf8');

      // Without urgentFixBypass -> must fail closed when baseSha is present
      expect(() =>
        auditCrossLoopBudgets(statsPath, {
          baseSha: '7a3357e111111111111111111111111111111111',
          baseStatsPath: missingBasePath,
          stepSummaryPath: summaryPath,
          urgentFixBypass: false,
        })
      ).toThrow(/\[base-stats-missing\].*7a3357e111111111111111111111111111111111/);

      const failureSummary = readFileSync(summaryPath, 'utf8');
      expect(failureSummary).toContain('Cross-loop bundle budget audit failed');
      expect(failureSummary).toContain('[base-stats-missing]');

      // With urgentFixBypass -> allowed to degrade to ceiling-only with explicit warning
      const warnings = [];
      const degradedResult = auditCrossLoopBudgets(statsPath, {
        baseSha: '7a3357e111111111111111111111111111111111',
        baseStatsPath: missingBasePath,
        urgentFixBypass: true,
        bypassReason: 'PR #196 has label "urgent-fix"',
        onWarning: (msg) => warnings.push(msg),
      });

      expect(degradedResult.ok).toBe(true);
      expect(degradedResult.initialBundle.mode).toBe('ceiling-only');
      expect(degradedResult.initialBundle.degradedReason).toContain('base-stats-not-found');
      expect(warnings).toHaveLength(1);
      expect(warnings[0]).toContain('7a3357e111111111111111111111111111111111');
      expect(warnings[0]).toContain('urgent-fix');

      // Initial push with ZERO_GIT_SHA (no base) -> keeps ceiling-only validation without failing
      const initialPushResult = auditCrossLoopBudgets(statsPath, {
        baseSha: ZERO_GIT_SHA,
        baseStatsPath: missingBasePath,
        urgentFixBypass: false,
      });
      expect(initialPushResult.ok).toBe(true);
      expect(initialPushResult.initialBundle.mode).toBe('ceiling-only');
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('throws descriptive errors when stats file is missing or malformed', () => {
    expect(() => auditCrossLoopBudgets('/tmp/nonexistent-budget-stats-12345.json')).toThrow(
      /Bundle stats file not found/
    );

    const tempDir = mkdtempSync(join(tmpdir(), 'audit-cross-loop-budgets-bad-'));
    try {
      const badJsonPath = join(tempDir, 'bad.json');
      writeFileSync(badJsonPath, '{not-json', 'utf8');
      expect(() => auditCrossLoopBudgets(badJsonPath)).toThrow(/Failed to parse/);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});

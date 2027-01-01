import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  auditCrossLoopBudgetStats,
  auditCrossLoopBudgets,
  COMPONENT_STYLE_BASE_BUDGET_BYTES,
  COMPONENT_STYLE_RATCHET_EXCEPTIONS,
  formatBudgetReport,
  INITIAL_BUNDLE_BUDGET_BYTES,
  isUrgentFixBypassEnabled,
  normalizeComponentStylePath,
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
  it('passes with baseline stats respecting initial ceiling and 4 kB component style budget', () => {
    expect(COMPONENT_STYLE_RATCHET_EXCEPTIONS).toEqual({});
    const result = auditCrossLoopBudgetStats(createBaselineStats());

    expect(result.ok).toBe(true);
    expect(result.initialBundle.totalBytes).toBe(342_667);
    expect(result.initialBundle.limitBytes).toBe(INITIAL_BUNDLE_BUDGET_BYTES);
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

  it('fails when the initial bundle exceeds the 358 kB ratchet ceiling', () => {
    const stats = createBaselineStats();
    stats.outputs['main-ABC123.js'].bytes = 330_000;

    const result = auditCrossLoopBudgetStats(stats);

    expect(result.ok).toBe(false);
    expect(result.initialBundle.totalBytes).toBe(362_587);
    expect(result.violations).toEqual([
      expect.objectContaining({
        type: 'initial-bundle',
        measuredBytes: 362_587,
        limitBytes: INITIAL_BUNDLE_BUDGET_BYTES,
        overByBytes: 4_587,
      }),
    ]);

    const report = formatBudgetReport(result);
    expect(report).toContain('362587 B (362.59 kB)');
    expect(report).toContain('358000 B (358.00 kB)');
  });

  it('includes statically imported initial JS chunks while excluding lazy chunks and cinema-stage.css', () => {
    const stats = createBaselineStats();
    stats.outputs['chunk-INITSHARED.js'] = {
      bytes: 20_000,
      imports: [],
      inputs: {},
    };
    stats.outputs['main-ABC123.js'].imports.push({
      path: 'chunk-INITSHARED.js',
      kind: 'import-statement',
    });

    const result = auditCrossLoopBudgetStats(stats);

    expect(result.ok).toBe(false);
    expect(result.initialBundle.totalBytes).toBe(362_667);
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

  it('converts budget failures to non-blocking warnings and writes step summary in urgent-fix bypass mode', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'audit-cross-loop-budgets-'));
    try {
      const badStats = createBaselineStats();
      badStats.outputs['main-ABC123.js'].bytes = 330_000;
      badStats.outputs['hero.component-HASH3.css'].bytes = 4_500;

      const statsPath = join(tempDir, 'browser-stats.json');
      const summaryPath = join(tempDir, 'step-summary.md');
      writeFileSync(statsPath, JSON.stringify(badStats), 'utf8');

      expect(() => auditCrossLoopBudgets(statsPath, { urgentFixBypass: false })).toThrow(
        /\[initial-bundle\]/
      );

      const bypassedResult = auditCrossLoopBudgets(statsPath, {
        urgentFixBypass: true,
        stepSummaryPath: summaryPath,
      });

      expect(bypassedResult.ok).toBe(false);
      expect(bypassedResult.bypassed).toBe(true);
      expect(bypassedResult.report).toContain('src/app/sections/hero/hero.component.ts');
      expect(bypassedResult.report).toContain('362587 B (362.59 kB)');

      const summary = readFileSync(summaryPath, 'utf8');
      expect(summary).toContain('urgent-fix');
      expect(summary).toContain('src/app/sections/hero/hero.component.ts');
      expect(summary).toContain('initial bundle');
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('parses urgent-fix bypass from environment variables and CLI flags', () => {
    expect(isUrgentFixBypassEnabled({}, [])).toBe(false);
    expect(isUrgentFixBypassEnabled({ URGENT_FIX_BYPASS: 'false' }, [])).toBe(false);
    expect(isUrgentFixBypassEnabled({ URGENT_FIX_BYPASS: 'true' }, [])).toBe(true);
    expect(isUrgentFixBypassEnabled({ URGENT_FIX_BYPASS: 'TRUE' }, [])).toBe(true);
    expect(isUrgentFixBypassEnabled({ URGENT_FIX_BYPASS: '1' }, [])).toBe(true);
    expect(isUrgentFixBypassEnabled({}, ['--urgent-fix-bypass'])).toBe(true);
    expect(isUrgentFixBypassEnabled({}, ['--allow-budget-overrun'])).toBe(true);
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

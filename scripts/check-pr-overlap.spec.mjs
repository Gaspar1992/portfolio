import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import {
  analyzeOpenPullRequests,
  analyzePullRequest,
  COMMENT_MARKER,
  calculateFileOverlap,
  classifyFiles,
  computeEffectiveWave,
  computeLabelDiff,
  coordinatePullRequests,
  createGitHubClient,
  DEFAULT_SURFACE_CONFIG_PATH,
  detectPriorityLane,
  evaluateInvariants,
  formatCoordinationComment,
  loadSurfaceConfig,
  parseCliArgs,
  SNAPSHOT_SCHEMA_VERSION,
  upsertCoordinationComment,
  validateSurfaceConfig,
  writeCoordinationSnapshot,
} from './check-pr-overlap.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(__dirname, '..');

describe('unified loop-surfaces.json schema and classification', () => {
  it('loads and validates .github/loop-surfaces.json by default with all functional, collision, and auxiliary surfaces', () => {
    expect(DEFAULT_SURFACE_CONFIG_PATH).toMatch(/\.github[/\\]loop-surfaces\.json$/);
    expect(existsSync(join(REPO_ROOT, '.github', 'pr-surfaces.json'))).toBe(false);

    const config = loadSurfaceConfig(DEFAULT_SURFACE_CONFIG_PATH);

    expect(config.version).toBe(1);
    expect(config.baseBranch).toBe('main');
    expect(config.labels).toEqual({
      surfacePrefix: 'surface:',
      overlap: 'overlap:detected',
      batchCandidate: 'batch:candidate',
      fastTrack: 'lane:fast-track',
    });
    expect(config.fastTrack.labels).toEqual(
      expect.arrayContaining(['priority:p0', 'priority:p1', 'hotfix'])
    );
    expect(config.fastTrack.branchPrefixes).toContain('hotfix/');
    expect(config.fastTrack.bypassWaveLock).toBe(true);
    expect(config.fastTrack.requireManualApproval).toBe(false);
    expect(config.waves.map((wave) => wave.wave)).toEqual([0, 1, 2]);

    const surfaceIds = config.surfaces.map((surface) => surface.id);
    expect(surfaceIds).toEqual(
      expect.arrayContaining([
        'profile-data-schema',
        'playbill-cv-modal-dialog',
        'print-stylesheet',
        'projects-blueprints-recruiter-brief',
        'app-shell-navigation-theme',
        'i18n-localization',
        'reel-index',
        'cinema-mode',
        'hero-about-experience',
        'skills-contact-interactive',
        'e2e',
        'scripts',
        'workflows',
      ])
    );
  });

  it('rejects invalid surface configs with descriptive errors', () => {
    expect(() => validateSurfaceConfig(null)).toThrow(/JSON object/);
    expect(() => validateSurfaceConfig({ version: 2 })).toThrow(/version/);
    expect(() =>
      validateSurfaceConfig({
        version: 1,
        baseBranch: 'main',
        labels: {
          surfacePrefix: 'surface:',
          overlap: 'overlap:detected',
          batchCandidate: 'batch:candidate',
          fastTrack: 'lane:fast-track',
        },
        fastTrack: { labels: ['priority:p0'], branchPrefixes: ['hotfix/'] },
        surfaces: [
          { id: 'hero', name: 'Hero', filePatterns: ['src/app/sections/hero/**'] },
          { id: 'hero', name: 'Duplicate', filePatterns: ['src/app/sections/hero/**'] },
        ],
      })
    ).toThrow(/duplicate surface id/);
  });

  it('classifies high-churn and collision files into unified surface IDs', () => {
    const config = loadSurfaceConfig(DEFAULT_SURFACE_CONFIG_PATH);

    expect(
      classifyFiles(
        [
          'src/assets/data/profile.synced.json',
          'src/app/shared/ui/playbill-dossier/playbill-dossier.component.ts',
          'src/styles/_print.scss',
          'src/styles/cinema-stage.scss',
          'src/app/layout/reel-index/reel-index.component.ts',
          'src/app/app.html',
          'src/app/core/i18n/ui-copy.es.ts',
          'src/app/layout/navigation/navigation.component.ts',
          'src/app/sections/hero/hero.component.ts',
          'src/app/sections/projects/projects.component.ts',
          'src/app/sections/contact/contact.component.ts',
          'e2e/tests/navigation.spec.ts',
          'scripts/check-pr-overlap.mjs',
          '.github/loop-surfaces.json',
        ],
        config
      )
    ).toEqual([
      'app-shell-navigation-theme',
      'cinema-mode',
      'e2e',
      'hero-about-experience',
      'i18n-localization',
      'playbill-cv-modal-dialog',
      'print-stylesheet',
      'profile-data-schema',
      'projects-blueprints-recruiter-brief',
      'reel-index',
      'scripts',
      'skills-contact-interactive',
      'workflows',
    ]);
  });

  it('returns an empty surface list for unmapped files', () => {
    const config = loadSurfaceConfig(DEFAULT_SURFACE_CONFIG_PATH);
    expect(classifyFiles(['README.md', 'docs/notes.md'], config)).toEqual([]);
  });
});

describe('file overlap calculation and PR #172 vs PR #173 simulation', () => {
  it('computes exact overlap percentages and marks both colliding PRs as overlap:detected', () => {
    const config = loadSurfaceConfig(DEFAULT_SURFACE_CONFIG_PATH);

    const sharedFiles = [
      'src/app/app.html',
      'src/app/app.ts',
      'src/app/app.spec.ts',
      'src/app/core/i18n/ui-copy.es.ts',
      'src/app/core/i18n/ui-copy.en.ts',
      'src/app/core/i18n/ui-copy.ts',
      'src/app/layout/navigation/navigation.component.ts',
      'src/app/layout/navigation/navigation.component.html',
      'src/app/layout/navigation/navigation.component.scss',
      'src/app/sections/hero/hero.component.ts',
      'src/app/sections/hero/hero.component.html',
      'src/app/sections/hero/hero.component.spec.ts',
      'src/app/sections/contact/contact.component.ts',
      'src/app/sections/contact/contact.component.html',
      'src/app/sections/contact/contact.component.spec.ts',
    ];

    const pr172 = {
      number: 172,
      title: 'feat: product excellence polish across hero and navigation',
      headRef: 'stitch/product-excellence-172',
      baseRef: 'main',
      createdAt: '2026-12-30T04:30:00Z',
      labels: ['loop:product-excellence'],
      files: [
        ...sharedFiles,
        'src/app/sections/projects/projects.component.ts',
        'src/app/sections/projects/projects.component.html',
        'e2e/tests/hero.spec.ts',
        'e2e/tests/contact.spec.ts',
      ],
    };

    const pr173 = {
      number: 173,
      title: 'fix(a11y): accessibility landmarks and keyboard focus flow',
      headRef: 'stitch/a11y-173',
      baseRef: 'main',
      createdAt: '2026-12-30T04:29:00Z',
      labels: ['loop:accessibility'],
      files: [
        ...sharedFiles,
        'src/app/layout/footer/footer.component.html',
        'src/app/layout/footer/footer.component.ts',
        'src/app/layout/keyboard-shortcuts/keyboard-shortcuts.component.ts',
        'src/app/sections/about/about.component.html',
        'src/app/sections/experience/experience.component.html',
        'src/app/sections/skills/skills.component.html',
        'src/app/sections/education/education.component.html',
        'src/app/sections/certifications/certifications.component.html',
        'e2e/tests/accessibility.spec.ts',
      ],
    };

    expect(pr172.files).toHaveLength(19);
    expect(pr173.files).toHaveLength(24);

    const overlap = calculateFileOverlap(pr172.files, pr173.files);
    expect(overlap.sharedCount).toBe(15);
    expect(overlap.overlapPercentage).toBe(78.9);
    expect(overlap.otherOverlapPercentage).toBe(62.5);

    const [analysis172, analysis173] = analyzeOpenPullRequests([pr172, pr173], config);

    expect(analysis172.hasFileOverlap).toBe(true);
    expect(analysis172.overlaps[0].number).toBe(173);
    expect(analysis172.overlaps[0].sharedCount).toBe(15);
    expect(analysis172.overlaps[0].overlapPercentage).toBe(78.9);
    expect(analysis172.overlaps[0].sharedSurfaces).toEqual(
      expect.arrayContaining([
        'app-shell-navigation-theme',
        'e2e',
        'hero-about-experience',
        'i18n-localization',
        'skills-contact-interactive',
      ])
    );
    expect(analysis172.managedLabels).toEqual(
      expect.arrayContaining([
        'overlap:detected',
        'batch:candidate',
        'surface:app-shell-navigation-theme',
      ])
    );

    expect(analysis173.hasFileOverlap).toBe(true);
    expect(analysis173.overlaps[0].number).toBe(172);
    expect(analysis173.overlaps[0].sharedCount).toBe(15);
    expect(analysis173.overlaps[0].overlapPercentage).toBe(62.5);
    expect(analysis173.managedLabels).toEqual(
      expect.arrayContaining([
        'overlap:detected',
        'batch:candidate',
        'surface:app-shell-navigation-theme',
      ])
    );
  });

  it('marks surface-only overlap as batch:candidate without false overlap:detected', () => {
    const config = loadSurfaceConfig(DEFAULT_SURFACE_CONFIG_PATH);

    const prA = {
      number: 201,
      title: 'feat(hero): update hero template',
      headRef: 'feat/hero-a',
      baseRef: 'main',
      createdAt: '2026-12-30T10:00:00Z',
      labels: [],
      files: ['src/app/sections/hero/hero.component.html'],
    };

    const prB = {
      number: 202,
      title: 'style(hero): adjust hero spacing',
      headRef: 'feat/hero-b',
      baseRef: 'main',
      createdAt: '2026-12-30T10:05:00Z',
      labels: [],
      files: ['src/app/sections/hero/hero.component.scss'],
    };

    const analysisA = analyzePullRequest(prA, [prA, prB], config);
    expect(analysisA.hasFileOverlap).toBe(false);
    expect(analysisA.hasSurfaceOverlap).toBe(true);
    expect(analysisA.isBatchCandidate).toBe(true);
    expect(analysisA.managedLabels).toContain('surface:hero-about-experience');
    expect(analysisA.managedLabels).toContain('batch:candidate');
    expect(analysisA.managedLabels).not.toContain('overlap:detected');
  });
});

describe('wave ordering, surface dependencies, and invariant alerts (PRs #181, #185, #187, #197, #205)', () => {
  it('assigns collision surfaces, prioritizes Wave 0 #197 ahead of Wave 1/2, and flags print-stylesheet-external-bundle on #187', () => {
    const config = loadSurfaceConfig(DEFAULT_SURFACE_CONFIG_PATH);

    const pr181 = {
      number: 181,
      title: 'feat(playbill): unify cv edition featured projects',
      headRef: 'feat/playbill-181',
      baseRef: 'main',
      createdAt: '2026-12-30T05:00:00Z',
      labels: [],
      files: ['src/app/shared/ui/playbill-dossier/playbill-dossier.component.ts'],
    };

    const pr185 = {
      number: 185,
      title: 'fix(playbill): polish playbill modal spacing',
      headRef: 'fix/playbill-185',
      baseRef: 'main',
      createdAt: '2026-12-30T05:10:00Z',
      labels: [],
      files: [
        'src/app/shared/ui/playbill-dossier/playbill-dossier.component.ts',
        'src/app/shared/ui/playbill-dossier/playbill-dossier.component.scss',
      ],
    };

    const pr187 = {
      number: 187,
      title: 'feat(print): add print dossier chrome and edit _print.scss in place',
      headRef: 'feat/print-187',
      baseRef: 'main',
      createdAt: '2026-12-30T05:20:00Z',
      labels: [],
      files: [
        'src/styles/_print.scss',
        'src/app/app.html',
        'src/app/sections/hero/hero.component.ts',
        'e2e/tests/navigation.spec.ts',
      ],
    };

    const pr197 = {
      number: 197,
      title: 'refactor(schema): migrate proj-00N to stable slugs across profile JSON',
      headRef: 'refactor/stable-slugs-197',
      baseRef: 'main',
      createdAt: '2026-12-30T06:30:00Z',
      labels: [],
      files: [
        'src/assets/data/profile.synced.json',
        'src/assets/data/profile.editorial.json',
        'src/assets/data/profile.editorial.es.json',
        'src/app/sections/projects/projects.component.ts',
        'e2e/tests/navigation.spec.ts',
        'scripts/validate-profile.mjs',
      ],
    };

    const pr205 = {
      number: 205,
      title: 'perf(print): extract print stylesheet to external media=print bundle',
      headRef: 'perf/print-bundle-205',
      baseRef: 'main',
      createdAt: '2026-12-30T07:00:00Z',
      labels: [],
      files: ['src/styles/_print.scss', 'src/styles.scss', 'angular.json', 'src/index.html'],
    };

    const pr211 = {
      number: 211,
      title: 'feat(reel): refine reel index highlight animation',
      headRef: 'feat/reel-211',
      baseRef: 'main',
      createdAt: '2026-12-30T04:00:00Z',
      labels: [],
      files: ['src/app/layout/reel-index/reel-index.component.ts', 'e2e/tests/navigation.spec.ts'],
    };

    const allPrs = [pr181, pr185, pr187, pr197, pr205, pr211];

    // Playbill PRs #181 and #185 receive surface:playbill-cv-modal-dialog and detect shared surface
    const analysis181 = analyzePullRequest(pr181, allPrs, config);
    const analysis185 = analyzePullRequest(pr185, allPrs, config);
    expect(analysis181.managedLabels).toContain('surface:playbill-cv-modal-dialog');
    expect(analysis185.managedLabels).toContain('surface:playbill-cv-modal-dialog');
    expect(analysis181.collisionSurfaces).toContain('playbill-cv-modal-dialog');
    expect(analysis181.overlaps.find((p) => p.number === 185)?.sharedSurfaces).toContain(
      'playbill-cv-modal-dialog'
    );
    expect(analysis181.pendingDependencies.map((d) => d.number)).toContain(197);
    expect(analysis181.suggestedMergeOrder[0].number).toBe(197);

    // Wave 0 PR #197 gets surface:profile-data-schema, effectiveWave 0, and is FIRST ahead of Wave 1 and Wave 2
    const analysis197 = analyzePullRequest(pr197, allPrs, config);
    expect(analysis197.managedLabels).toContain('surface:profile-data-schema');
    expect(analysis197.effectiveWave).toBe(0);
    expect(analysis197.suggestedMergeOrder[0].number).toBe(197);
    const indexOf197 = analysis197.suggestedMergeOrder.findIndex((item) => item.number === 197);
    const indexOf181In197 = analysis197.suggestedMergeOrder.findIndex(
      (item) => item.number === 181
    );
    const indexOf187In197 = analysis197.suggestedMergeOrder.findIndex(
      (item) => item.number === 187
    );
    const indexOf211In197 = analysis197.suggestedMergeOrder.findIndex(
      (item) => item.number === 211
    );
    expect(indexOf197).toBe(0);
    expect(indexOf181In197).toBeGreaterThan(indexOf197);
    expect(indexOf187In197).toBeGreaterThan(indexOf197);
    expect(indexOf211In197).toBeGreaterThan(indexOf187In197);

    // PR #187 gets surface:print-stylesheet, flags print-stylesheet-external-bundle, and orders #197 -> #205 -> #187 -> #211
    const analysis187 = analyzePullRequest(pr187, allPrs, config);
    expect(analysis187.managedLabels).toContain('surface:print-stylesheet');
    expect(analysis187.collisionSurfaces).toContain('print-stylesheet');
    expect(analysis187.invariantAlerts.length).toBeGreaterThanOrEqual(1);
    expect(
      analysis187.invariantAlerts.some((a) => a.invariantId === 'print-stylesheet-external-bundle')
    ).toBe(true);
    const order187 = analysis187.suggestedMergeOrder.map((item) => item.number);
    expect(order187.indexOf(197)).toBe(0);
    expect(order187.indexOf(205)).toBeGreaterThan(order187.indexOf(197));
    expect(order187.indexOf(205)).toBeLessThan(order187.indexOf(187));
    expect(order187.indexOf(187)).toBeLessThan(order187.indexOf(211));
    expect(analysis187.recommendation).toContain('print-stylesheet-external-bundle');
    expect(analysis187.recommendation).toContain('#205');

    const comment187 = formatCoordinationComment(analysis187);
    expect(comment187).toContain('Ola detectada:');
    expect(comment187).toContain('Superficies de alta colisión:');
    expect(comment187).toContain('Dependencias pendientes:');
    expect(comment187).toContain('#### Alertas de invariantes');
    expect(comment187).toContain('print-stylesheet-external-bundle');
    expect(comment187).toContain('alta colisión');

    // PR #205 is aligned with print-stylesheet-external-bundle (0 invariant alerts)
    const analysis205 = analyzePullRequest(pr205, allPrs, config);
    expect(analysis205.managedLabels).toContain('surface:print-stylesheet');
    expect(analysis205.invariantAlerts).toEqual([]);
  });

  it('orders same-wave PRs according to dependsOnSurfaces (app-shell-navigation-theme before print-stylesheet)', () => {
    const config = loadSurfaceConfig(DEFAULT_SURFACE_CONFIG_PATH);

    const printPr = {
      number: 401,
      title: 'perf(print): extract print lifecycle',
      headRef: 'perf/print-lifecycle',
      baseRef: 'main',
      createdAt: '2026-12-30T08:00:00Z',
      labels: [],
      files: ['src/app/core/services/print-lifecycle.service.ts'],
    };

    const shellPr = {
      number: 402,
      title: 'feat(shell): update root app layout',
      headRef: 'feat/app-shell',
      baseRef: 'main',
      createdAt: '2026-12-30T09:00:00Z',
      labels: [],
      files: ['src/app/app.ts'],
    };

    const printAnalysis = analyzePullRequest(printPr, [printPr, shellPr], config);
    expect(printAnalysis.effectiveWave).toBe(1);
    expect(printAnalysis.pendingDependencies.map((d) => d.number)).toEqual([402]);
    expect(printAnalysis.suggestedMergeOrder.map((item) => item.number)).toEqual([402, 401]);
  });

  it('detects cinema-stage-external-bundle contradiction when cinema-mode PR edits src/styles.scss', () => {
    const config = loadSurfaceConfig(DEFAULT_SURFACE_CONFIG_PATH);
    const alerts = evaluateInvariants(
      ['src/styles/cinema-stage.scss', 'src/styles.scss'],
      ['cinema-mode', 'app-shell-navigation-theme'],
      config
    );
    expect(alerts.some((a) => a.invariantId === 'cinema-stage-external-bundle')).toBe(true);
    expect(computeEffectiveWave(['profile-data-schema', 'e2e', 'scripts'], config)).toBe(0);
    expect(computeEffectiveWave(['e2e', 'scripts'], config)).toBe(2);
    expect(computeEffectiveWave([], config)).toBe(null);
  });
});

describe('P0/P1 and hotfix fast-track lane', () => {
  it('detects fast-track lane from priority:p0, priority:p1, hotfix label, or hotfix/ branch', () => {
    const config = loadSurfaceConfig(DEFAULT_SURFACE_CONFIG_PATH);

    expect(
      detectPriorityLane({ labels: ['priority:p0'], headRef: 'fix/auth' }, config)
    ).toMatchObject({
      tier: 'p0',
      isFastTrack: true,
    });
    expect(
      detectPriorityLane({ labels: ['priority:p1'], headRef: 'fix/csp' }, config)
    ).toMatchObject({
      tier: 'p1',
      isFastTrack: true,
    });
    expect(detectPriorityLane({ labels: ['hotfix'], headRef: 'fix/crash' }, config)).toMatchObject({
      tier: 'hotfix',
      isFastTrack: true,
    });
    expect(
      detectPriorityLane({ labels: [], headRef: 'hotfix/security-headers' }, config)
    ).toMatchObject({
      tier: 'hotfix',
      isFastTrack: true,
      reason: 'branch:hotfix/',
    });
    expect(
      detectPriorityLane({ labels: ['enhancement'], headRef: 'feat/ui' }, config)
    ).toMatchObject({
      tier: 'normal',
      isFastTrack: false,
    });
  });

  it('assigns lane:fast-track, bypasses Wave 0 lock, places P0/P1 first, and warns colliding P2/P3 PRs', () => {
    const config = loadSurfaceConfig(DEFAULT_SURFACE_CONFIG_PATH);

    const wave0P2Pr = {
      number: 300,
      title: 'refactor(schema): wave 0 schema update',
      headRef: 'refactor/schema-300',
      baseRef: 'main',
      createdAt: '2026-12-30T07:00:00Z',
      labels: ['priority:p2'],
      files: ['src/assets/data/profile.synced.json', 'src/app/app.html'],
    };

    const normalP3Pr = {
      number: 301,
      title: 'feat(app): refactor root shell',
      headRef: 'feat/shell-refactor',
      baseRef: 'main',
      createdAt: '2026-12-30T08:00:00Z',
      labels: ['priority:p3'],
      files: ['src/app/app.ts', 'src/app/app.html'],
    };

    const urgentPr = {
      number: 302,
      title: 'fix(security): sanitize root template binding',
      headRef: 'hotfix/sanitize-template',
      baseRef: 'main',
      createdAt: '2026-12-30T09:00:00Z',
      labels: ['priority:p0'],
      files: ['src/app/app.html'],
    };

    const urgentAnalysis = analyzePullRequest(urgentPr, [wave0P2Pr, normalP3Pr, urgentPr], config);
    expect(urgentAnalysis.managedLabels).toContain('lane:fast-track');
    expect(urgentAnalysis.managedLabels).toContain('overlap:detected');
    expect(urgentAnalysis.managedLabels).not.toContain('batch:candidate');
    expect(urgentAnalysis.suggestedMergeOrder.map((item) => item.number)).toEqual([302, 300, 301]);
    expect(urgentAnalysis.recommendation).toMatch(/Fast-track \(P0\)/);
    expect(urgentAnalysis.recommendation).toMatch(/#300/);
    expect(urgentAnalysis.recommendation).toMatch(/#301/);

    const normalAnalysis = analyzePullRequest(
      normalP3Pr,
      [wave0P2Pr, normalP3Pr, urgentPr],
      config
    );
    expect(normalAnalysis.managedLabels).not.toContain('lane:fast-track');
    expect(normalAnalysis.managedLabels).toContain('overlap:detected');
    expect(normalAnalysis.suggestedMergeOrder.map((item) => item.number)).toEqual([302, 300, 301]);
    expect(normalAnalysis.recommendation).toMatch(/#302/);

    const normalComment = formatCoordinationComment(normalAnalysis);
    expect(normalComment).toContain('Aviso de carril rápido');
    expect(normalComment).toContain('#302');
  });
});

describe('idempotent comment upsert and managed label diffing', () => {
  it('preserves unrelated labels while cleaning up legacy surface:* labels and adding unified ones', () => {
    const config = loadSurfaceConfig(DEFAULT_SURFACE_CONFIG_PATH);
    const diff = computeLabelDiff(
      [
        'priority:p0',
        'area:security',
        'surface:app-shell',
        'surface:i18n',
        'surface:projects',
        'surface:hero',
        'surface:contact',
        'surface:navigation',
        'batch:candidate',
      ],
      ['surface:app-shell-navigation-theme', 'lane:fast-track', 'overlap:detected'],
      config
    );

    expect(diff.toAdd).toEqual([
      'surface:app-shell-navigation-theme',
      'lane:fast-track',
      'overlap:detected',
    ]);
    expect(diff.toRemove).toEqual([
      'surface:app-shell',
      'surface:i18n',
      'surface:projects',
      'surface:hero',
      'surface:contact',
      'surface:navigation',
      'batch:candidate',
    ]);
  });

  it('creates a single marker comment on first run and updates it in-place on subsequent runs', async () => {
    const storedComments = [];
    const client = {
      listIssueComments: vi.fn(async () => [...storedComments]),
      createIssueComment: vi.fn(async (_prNumber, body) => {
        const created = { id: 9001, body };
        storedComments.push(created);
        return created;
      }),
      updateIssueComment: vi.fn(async (commentId, body) => {
        const target = storedComments.find((comment) => comment.id === commentId);
        if (target) target.body = body;
        return target;
      }),
    };

    const firstBody = `${COMMENT_MARKER}\nFirst report\n`;
    const first = await upsertCoordinationComment(client, 42, firstBody);
    expect(first).toEqual({ action: 'created', commentId: 9001 });
    expect(storedComments).toHaveLength(1);

    const same = await upsertCoordinationComment(client, 42, firstBody);
    expect(same).toEqual({ action: 'unchanged', commentId: 9001 });
    expect(client.createIssueComment).toHaveBeenCalledTimes(1);
    expect(client.updateIssueComment).toHaveBeenCalledTimes(0);

    const updatedBody = `${COMMENT_MARKER}\nUpdated report\n`;
    const second = await upsertCoordinationComment(client, 42, updatedBody);
    expect(second).toEqual({ action: 'updated', commentId: 9001 });
    expect(storedComments).toHaveLength(1);
    expect(storedComments[0].body).toBe(updatedBody);
    expect(client.createIssueComment).toHaveBeenCalledTimes(1);
    expect(client.updateIssueComment).toHaveBeenCalledTimes(1);
  });

  it('coordinates both the active PR and overlapping peer PRs via GitHub client', async () => {
    const config = loadSurfaceConfig(DEFAULT_SURFACE_CONFIG_PATH);
    const prComments = new Map([
      [10, []],
      [11, []],
    ]);
    const prLabels = new Map([
      [10, ['priority:p1']],
      [11, ['loop:a11y']],
    ]);

    const openPrs = [
      {
        number: 10,
        title: 'hotfix: urgent i18n fallback',
        html_url: 'https://github.com/Gaspar1992/portfolio/pull/10',
        head: { ref: 'hotfix/i18n-fallback' },
        base: { ref: 'main' },
        created_at: '2026-12-30T12:00:00Z',
        labels: [{ name: 'priority:p1' }],
      },
      {
        number: 11,
        title: 'feat(i18n): refine spanish labels',
        html_url: 'https://github.com/Gaspar1992/portfolio/pull/11',
        head: { ref: 'feat/i18n-es' },
        base: { ref: 'main' },
        created_at: '2026-12-30T11:00:00Z',
        labels: [{ name: 'loop:a11y' }],
      },
    ];

    const filesByPr = new Map([
      [10, ['src/app/core/i18n/ui-copy.es.ts']],
      [11, ['src/app/core/i18n/ui-copy.es.ts', 'src/app/core/i18n/ui-copy.en.ts']],
    ]);

    const client = {
      listOpenPullRequests: vi.fn(async () => openPrs),
      getPullRequest: vi.fn(async (num) => openPrs.find((pr) => pr.number === num)),
      listPullRequestFiles: vi.fn(async (num) => filesByPr.get(num) ?? []),
      listIssueComments: vi.fn(async (num) => [...(prComments.get(num) ?? [])]),
      createIssueComment: vi.fn(async (num, body) => {
        const list = prComments.get(num);
        const created = { id: num * 100 + list.length + 1, body };
        list.push(created);
        return created;
      }),
      updateIssueComment: vi.fn(async (id, body) => {
        for (const list of prComments.values()) {
          const item = list.find((comment) => comment.id === id);
          if (item) item.body = body;
        }
      }),
      addLabels: vi.fn(async (num, labels) => {
        prLabels.set(num, [...new Set([...(prLabels.get(num) ?? []), ...labels])]);
      }),
      removeLabel: vi.fn(async (num, label) => {
        prLabels.set(
          num,
          (prLabels.get(num) ?? []).filter((item) => item !== label)
        );
      }),
    };

    const result = await coordinatePullRequests({
      client,
      prNumber: 10,
      baseBranch: 'main',
      config,
      syncPeers: true,
    });

    expect(result.commentResult.action).toBe('created');
    expect(prLabels.get(10)).toEqual(
      expect.arrayContaining([
        'priority:p1',
        'surface:i18n-localization',
        'overlap:detected',
        'lane:fast-track',
      ])
    );
    expect(prLabels.get(10)).not.toContain('batch:candidate');

    expect(prLabels.get(11)).toEqual(
      expect.arrayContaining(['loop:a11y', 'surface:i18n-localization', 'overlap:detected'])
    );
    expect(prComments.get(11)).toHaveLength(1);
    expect(prComments.get(11)[0].body).toContain('Aviso de carril rápido');
    expect(prComments.get(11)[0].body).toContain('#10');
  });
});

describe('GitHub workflow guardrails', () => {
  it('configures PR-level concurrency cancellation and check:surfaces step in .github/workflows/tests.yml', () => {
    const testsWorkflow = readFileSync(join(REPO_ROOT, '.github/workflows/tests.yml'), 'utf8');
    expect(testsWorkflow).toContain('concurrency:');
    expect(testsWorkflow).toContain("cancel-in-progress: ${{ github.ref != 'refs/heads/main' }}");
    expect(testsWorkflow).toContain('pnpm run check:surfaces');
  });

  it('configures minimal permissions and SHA-pinned actions in .github/workflows/pr-coordination.yml', () => {
    const coordWorkflow = readFileSync(
      join(REPO_ROOT, '.github/workflows/pr-coordination.yml'),
      'utf8'
    );
    expect(coordWorkflow).toContain('types: [opened, synchronize, reopened, labeled, unlabeled]');
    expect(coordWorkflow).toContain('contents: read');
    expect(coordWorkflow).toContain('pull-requests: write');
    expect(coordWorkflow).toContain('node scripts/check-pr-overlap.mjs');
    expect(coordWorkflow).toContain(
      'PR_COORDINATION_SNAPSHOT_PATH: ${{ runner.temp }}/pr-coordination-snapshot.json'
    );

    const usesLines = coordWorkflow
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.startsWith('uses:'));
    expect(usesLines.length).toBeGreaterThanOrEqual(2);
    for (const line of usesLines) {
      expect(line).toMatch(/@[0-9a-f]{40}\b/);
    }
  });
});

describe('PR hydration snapshot serialization and resilience', () => {
  it('fetches full file metadata in createGitHubClient and maps filenames for overlap analysis', async () => {
    const fetchImpl = vi.fn(async () => ({
      ok: true,
      status: 200,
      headers: new Headers(),
      text: async () =>
        JSON.stringify([
          {
            filename: 'src/app/core/i18n/ui-copy.es.ts',
            previous_filename: 'src/app/core/i18n/copy.es.ts',
            status: 'renamed',
            patch: '@@ -1,2 +1,2 @@\n-old\n+new',
          },
        ]),
    }));

    const client = createGitHubClient({
      token: 'test-token',
      repository: 'Gaspar1992/portfolio',
      fetchImpl,
    });

    const details = await client.listPullRequestFileDetails(42);
    expect(details).toEqual([
      {
        filename: 'src/app/core/i18n/ui-copy.es.ts',
        previous_filename: 'src/app/core/i18n/copy.es.ts',
        status: 'renamed',
        patch: '@@ -1,2 +1,2 @@\n-old\n+new',
      },
    ]);

    const filenames = await client.listPullRequestFiles(42);
    expect(filenames).toEqual(['src/app/core/i18n/ui-copy.es.ts']);
  });

  it('writes a versioned snapshot with full file details, post-Step-1 labels, and cached issue comments', async () => {
    const config = loadSurfaceConfig(DEFAULT_SURFACE_CONFIG_PATH);
    const tempDir = mkdtempSync(join(tmpdir(), 'pr-overlap-snapshot-'));
    const snapshotPath = join(tempDir, 'snapshot.json');

    try {
      const prComments = new Map([
        [10, [{ id: 500, body: 'Existing reviewer note' }]],
        [11, []],
      ]);
      const openPrs = [
        {
          number: 10,
          title: 'hotfix: urgent i18n fallback',
          html_url: 'https://github.com/Gaspar1992/portfolio/pull/10',
          head: { ref: 'hotfix/i18n-fallback' },
          base: { ref: 'main' },
          created_at: '2026-12-30T12:00:00Z',
          labels: [{ name: 'priority:p1' }],
        },
        {
          number: 11,
          title: 'feat(i18n): refine spanish labels',
          html_url: 'https://github.com/Gaspar1992/portfolio/pull/11',
          head: { ref: 'feat/i18n-es' },
          base: { ref: 'main' },
          created_at: '2026-12-30T11:00:00Z',
          labels: [{ name: 'loop:a11y' }],
        },
      ];
      const filesByPr = new Map([
        [
          10,
          [
            {
              filename: 'src/app/core/i18n/ui-copy.es.ts',
              previous_filename: null,
              status: 'modified',
              patch: '+fallback',
            },
          ],
        ],
        [
          11,
          [
            {
              filename: 'src/app/core/i18n/ui-copy.es.ts',
              previous_filename: null,
              status: 'modified',
              patch: '+spanish',
            },
          ],
        ],
      ]);

      const client = {
        listOpenPullRequests: vi.fn(async () => openPrs),
        getPullRequest: vi.fn(async (num) => openPrs.find((pr) => pr.number === num)),
        listPullRequestFileDetails: vi.fn(async (num) => filesByPr.get(num) ?? []),
        listIssueComments: vi.fn(async (num) => [...(prComments.get(num) ?? [])]),
        createIssueComment: vi.fn(async (num, body) => {
          const list = prComments.get(num);
          const created = { id: num * 100 + list.length + 1, body };
          list.push(created);
          return created;
        }),
        updateIssueComment: vi.fn(async (id, body) => ({ id, body })),
        addLabels: vi.fn(async () => []),
        removeLabel: vi.fn(async () => {}),
      };

      const result = await coordinatePullRequests({
        client,
        prNumber: 10,
        baseBranch: 'main',
        config,
        syncPeers: true,
        repository: 'Gaspar1992/portfolio',
        snapshotPath,
      });

      const persisted = JSON.parse(readFileSync(snapshotPath, 'utf8'));
      expect(persisted).toEqual(result.snapshot);
      expect(persisted.schemaVersion).toBe(SNAPSHOT_SCHEMA_VERSION);
      expect(persisted.repository).toBe('Gaspar1992/portfolio');
      expect(persisted.baseBranch).toBe('main');
      expect(persisted.prNumber).toBe(10);
      expect(typeof persisted.createdAt).toBe('string');

      const pr10 = persisted.openPrs.find((pr) => pr.number === 10);
      expect(pr10.files).toEqual(filesByPr.get(10));
      expect(pr10.labels).toEqual(
        expect.arrayContaining([
          'priority:p1',
          'surface:i18n-localization',
          'overlap:detected',
          'lane:fast-track',
        ])
      );

      const pr11 = persisted.openPrs.find((pr) => pr.number === 11);
      expect(pr11.labels).toEqual(
        expect.arrayContaining(['loop:a11y', 'surface:i18n-localization', 'overlap:detected'])
      );

      expect(persisted.issueComments['10']).toHaveLength(2);
      expect(persisted.issueComments['10'][0]).toEqual({
        id: 500,
        body: 'Existing reviewer note',
      });
      expect(persisted.issueComments['10'][1].body).toContain(COMMENT_MARKER);
      expect(persisted.issueComments['11']).toHaveLength(1);
      expect(persisted.issueComments['11'][0].body).toContain(COMMENT_MARKER);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('still writes a valid snapshot when write mutations fail with HTTP 403', async () => {
    const config = loadSurfaceConfig(DEFAULT_SURFACE_CONFIG_PATH);
    const tempDir = mkdtempSync(join(tmpdir(), 'pr-overlap-403-'));
    const snapshotPath = join(tempDir, 'snapshot.json');
    const forkError = Object.assign(new Error('Resource not accessible by integration'), {
      status: 403,
    });

    try {
      const client = {
        listOpenPullRequests: vi.fn(async () => [
          {
            number: 601,
            title: 'docs: fork contribution',
            html_url: 'https://github.com/Gaspar1992/portfolio/pull/601',
            head: { ref: 'fork-branch' },
            base: { ref: 'main' },
            created_at: '2026-12-31T10:00:00Z',
            labels: [],
          },
        ]),
        getPullRequest: vi.fn(),
        listPullRequestFileDetails: vi.fn(async () => [
          {
            filename: 'src/app/sections/hero/hero.component.html',
            previous_filename: null,
            status: 'modified',
            patch: '+<!-- fork -->',
          },
        ]),
        listIssueComments: vi.fn(async () => []),
        createIssueComment: vi.fn(async () => {
          throw forkError;
        }),
        updateIssueComment: vi.fn(),
        addLabels: vi.fn(async () => {
          throw forkError;
        }),
        removeLabel: vi.fn(),
      };

      await expect(
        coordinatePullRequests({
          client,
          prNumber: 601,
          baseBranch: 'main',
          config,
          syncPeers: true,
          repository: 'Gaspar1992/portfolio',
          snapshotPath,
        })
      ).rejects.toMatchObject({ status: 403 });

      expect(existsSync(snapshotPath)).toBe(true);
      const persisted = JSON.parse(readFileSync(snapshotPath, 'utf8'));
      expect(persisted.schemaVersion).toBe(SNAPSHOT_SCHEMA_VERSION);
      expect(persisted.prNumber).toBe(601);
      expect(persisted.openPrs).toHaveLength(1);
      expect(persisted.openPrs[0].files[0].patch).toBe('+<!-- fork -->');
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('parses --snapshot-out CLI flag and ignores unwritable snapshot paths without throwing', () => {
    const parsed = parseCliArgs(['--pr', '42', '--snapshot-out', 'tmp/snap.json']);
    expect(parsed.prNumber).toBe(42);
    expect(parsed.snapshotOutPath).toBe(resolve('tmp/snap.json'));

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const ok = writeCoordinationSnapshot('/dev/null/cannot-create-dir/snapshot.json', {
        schemaVersion: SNAPSHOT_SCHEMA_VERSION,
      });
      expect(ok).toBe(false);
      expect(warnSpy).toHaveBeenCalledTimes(1);
    } finally {
      warnSpy.mockRestore();
    }
  });
});

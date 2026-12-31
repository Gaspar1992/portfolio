import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import {
  analyzeOpenPullRequests,
  analyzePullRequest,
  COMMENT_MARKER,
  calculateFileOverlap,
  classifyFiles,
  computeLabelDiff,
  coordinatePullRequests,
  DEFAULT_SURFACE_CONFIG_PATH,
  detectPriorityLane,
  formatCoordinationComment,
  loadSurfaceConfig,
  upsertCoordinationComment,
  validateSurfaceConfig,
} from './check-pr-overlap.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(__dirname, '..');

describe('pr-surfaces.json schema and classification', () => {
  it('loads and validates .github/pr-surfaces.json with all required high-churn surfaces', () => {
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

    const surfaceIds = config.surfaces.map((surface) => surface.id);
    expect(surfaceIds).toEqual(
      expect.arrayContaining([
        'app-shell',
        'i18n',
        'navigation',
        'hero',
        'projects',
        'contact',
        'e2e',
        'scripts',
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
          { id: 'hero', description: 'Hero', patterns: ['src/app/sections/hero/**'] },
          { id: 'hero', description: 'Duplicate', patterns: ['src/app/sections/hero/**'] },
        ],
      })
    ).toThrow(/duplicate surface id/);
  });

  it('classifies high-churn files from the 48-hour audit into expected surfaces', () => {
    const config = loadSurfaceConfig(DEFAULT_SURFACE_CONFIG_PATH);

    expect(
      classifyFiles(
        [
          'src/app/app.html',
          'src/app/app.ts',
          'src/app/app.spec.ts',
          'src/app/core/i18n/ui-copy.es.ts',
          'src/app/core/i18n/ui-copy.en.ts',
          'src/app/layout/navigation/navigation.component.ts',
          'src/app/sections/hero/hero.component.ts',
          'src/app/sections/projects/projects.component.ts',
          'src/app/sections/contact/contact.component.ts',
          'e2e/tests/navigation.spec.ts',
          'scripts/check-pr-overlap.mjs',
        ],
        config
      )
    ).toEqual(['app-shell', 'contact', 'e2e', 'hero', 'i18n', 'navigation', 'projects', 'scripts']);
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
      expect.arrayContaining(['app-shell', 'contact', 'e2e', 'hero', 'i18n', 'navigation'])
    );
    expect(analysis172.managedLabels).toEqual(
      expect.arrayContaining(['overlap:detected', 'batch:candidate', 'surface:app-shell'])
    );

    expect(analysis173.hasFileOverlap).toBe(true);
    expect(analysis173.overlaps[0].number).toBe(172);
    expect(analysis173.overlaps[0].sharedCount).toBe(15);
    expect(analysis173.overlaps[0].overlapPercentage).toBe(62.5);
    expect(analysis173.managedLabels).toEqual(
      expect.arrayContaining(['overlap:detected', 'batch:candidate', 'surface:app-shell'])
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
    expect(analysisA.managedLabels).toContain('surface:hero');
    expect(analysisA.managedLabels).toContain('batch:candidate');
    expect(analysisA.managedLabels).not.toContain('overlap:detected');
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

  it('assigns lane:fast-track, exempts from batching, places urgent PR first, and warns colliding PRs', () => {
    const config = loadSurfaceConfig(DEFAULT_SURFACE_CONFIG_PATH);

    const normalPr = {
      number: 301,
      title: 'feat(app): refactor root shell',
      headRef: 'feat/shell-refactor',
      baseRef: 'main',
      createdAt: '2026-12-30T08:00:00Z',
      labels: [],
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

    const urgentAnalysis = analyzePullRequest(urgentPr, [normalPr, urgentPr], config);
    expect(urgentAnalysis.managedLabels).toContain('lane:fast-track');
    expect(urgentAnalysis.managedLabels).toContain('overlap:detected');
    expect(urgentAnalysis.managedLabels).not.toContain('batch:candidate');
    expect(urgentAnalysis.suggestedMergeOrder.map((item) => item.number)).toEqual([302, 301]);
    expect(urgentAnalysis.recommendation).toMatch(/Fast-track \(P0\)/);
    expect(urgentAnalysis.recommendation).toMatch(/#301/);

    const normalAnalysis = analyzePullRequest(normalPr, [normalPr, urgentPr], config);
    expect(normalAnalysis.managedLabels).not.toContain('lane:fast-track');
    expect(normalAnalysis.managedLabels).toContain('overlap:detected');
    expect(normalAnalysis.suggestedMergeOrder.map((item) => item.number)).toEqual([302, 301]);
    expect(normalAnalysis.recommendation).toMatch(/#302/);

    const normalComment = formatCoordinationComment(normalAnalysis);
    expect(normalComment).toContain('Aviso de carril rápido');
    expect(normalComment).toContain('#302');
  });
});

describe('idempotent comment upsert and managed label diffing', () => {
  it('preserves unrelated labels while adding and removing only managed labels', () => {
    const config = loadSurfaceConfig(DEFAULT_SURFACE_CONFIG_PATH);
    const diff = computeLabelDiff(
      ['priority:p0', 'area:security', 'surface:hero', 'batch:candidate'],
      ['surface:app-shell', 'lane:fast-track', 'overlap:detected'],
      config
    );

    expect(diff.toAdd).toEqual(['surface:app-shell', 'lane:fast-track', 'overlap:detected']);
    expect(diff.toRemove).toEqual(['surface:hero', 'batch:candidate']);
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
      expect.arrayContaining(['priority:p1', 'surface:i18n', 'overlap:detected', 'lane:fast-track'])
    );
    expect(prLabels.get(10)).not.toContain('batch:candidate');

    expect(prLabels.get(11)).toEqual(
      expect.arrayContaining(['loop:a11y', 'surface:i18n', 'overlap:detected'])
    );
    expect(prComments.get(11)).toHaveLength(1);
    expect(prComments.get(11)[0].body).toContain('Aviso de carril rápido');
    expect(prComments.get(11)[0].body).toContain('#10');
  });
});

describe('GitHub workflow guardrails', () => {
  it('configures PR-level concurrency cancellation in .github/workflows/tests.yml', () => {
    const testsWorkflow = readFileSync(join(REPO_ROOT, '.github/workflows/tests.yml'), 'utf8');
    expect(testsWorkflow).toContain('concurrency:');
    expect(testsWorkflow).toContain(
      "cancel-in-progress: ${{ github.event_name == 'pull_request' }}"
    );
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

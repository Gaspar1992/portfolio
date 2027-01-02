import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import {
  analyzePullRequest,
  comparePrMergePriority,
  loadSurfaceConfig,
} from './check-pr-overlap.mjs';
import {
  BATCH_COMMENT_MARKER,
  BATCH_LABELS,
  buildCollisionGraph,
  computeBatchLabelDiff,
  DEFAULT_LOOP_SURFACES_PATH,
  detectRecentMergeDuplicates,
  evaluateContradictionGate,
  executeBatchPlanInGitHub,
  formatBatchPlanComment,
  loadUnifiedSurfaceRegistry,
  normalizePullRequestForPlanning,
  planPrBatches,
  upsertBatchPlanComment,
} from './plan-pr-batches.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(__dirname, '..');

const PR_208_MERGED_FILES = [
  'src/app/layout/footer/footer.component.ts',
  'src/app/layout/footer/footer.component.spec.ts',
  'src/app/sections/contact/contact.component.ts',
  'src/app/sections/contact/contact.component.spec.ts',
  'src/app/shared/ui/playbill-trigger-button/playbill-trigger-button.component.ts',
  'e2e/tests/accessibility.spec.ts',
  'e2e/tests/playbill-dossier.spec.ts',
];

function buildActive14PrWaveFixture() {
  const recentMergedPrs = [
    {
      number: 208,
      title: 'feat(playbill): unify trigger button and contact footer links',
      url: 'https://github.com/Gaspar1992/portfolio/pull/208',
      baseRef: 'main',
      headRef: 'feat/playbill-trigger-208',
      mergedAt: '2026-12-31T18:39:00Z',
      labels: ['surface:playbill-cv-modal-dialog'],
      files: [...PR_208_MERGED_FILES],
    },
  ];

  const openPrs = [
    // Block 1: Print Stylesheet (#205 and #187)
    {
      number: 205,
      title: 'perf(print): extract print stylesheet to media="print" external bundle',
      url: 'https://github.com/Gaspar1992/portfolio/pull/205',
      baseRef: 'main',
      headRef: 'perf/extract-print-stylesheet',
      createdAt: '2026-12-31T10:00:00Z',
      labels: ['loop:performance'],
      files: [
        {
          filename: 'src/styles/print.scss',
          previous_filename: 'src/styles/_print.scss',
          status: 'renamed',
          patch: '@@ -1,3 +1,3 @@\n @media print {\n   .hero { display: block; }\n }',
        },
        {
          filename: 'src/styles.scss',
          status: 'modified',
          patch:
            '@@ -4,4 +4,3 @@\n @use "styles/primitives";\n-@use "styles/print";\n @use "styles/animations";',
        },
        {
          filename: 'angular.json',
          status: 'modified',
          patch:
            '@@ -35,2 +35,6 @@\n+{"input": "src/styles/print.scss", "bundleName": "print", "inject": false}',
        },
        {
          filename: 'src/index.html',
          status: 'modified',
          patch: '@@ -10,1 +10,2 @@\n+<link rel="stylesheet" href="print.css" media="print" />',
        },
        {
          filename: 'scripts/hash-cinema-stylesheet.mjs',
          status: 'modified',
          patch: '@@ -1,1 +1,2 @@\n+// hash print bundle too',
        },
        {
          filename: 'scripts/hash-cinema-stylesheet.spec.mjs',
          status: 'modified',
          patch: '@@ -1,1 +1,2 @@\n+// spec for print bundle hash',
        },
      ],
    },
    {
      number: 187,
      title: 'feat(print): add printable contact URLs and .print-only helpers',
      url: 'https://github.com/Gaspar1992/portfolio/pull/187',
      baseRef: 'main',
      headRef: 'feat/printable-contact-urls',
      createdAt: '2026-12-31T08:00:00Z',
      labels: ['loop:product-excellence'],
      files: [
        {
          filename: 'src/styles/print.scss',
          status: 'modified',
          patch:
            '@@ -10,2 +10,6 @@\n+@media not print {\n+  .print-only { display: none !important; }\n+}\n+.print-hidden { display: none; }',
        },
        'src/app/sections/contact/contact.component.html',
        'src/app/sections/contact/contact.component.ts',
        'src/app/sections/contact/contact.component.scss',
        'src/app/sections/contact/contact.component.spec.ts',
        'src/app/sections/hero/hero.component.html',
        'src/app/sections/hero/hero.component.ts',
        'src/app/sections/hero/hero.component.spec.ts',
        'src/app/sections/about/about.component.html',
        'src/app/sections/about/about.component.ts',
        'src/app/sections/experience/experience.component.html',
        'src/app/sections/experience/experience.component.ts',
        'src/app/sections/education/education.component.html',
        'src/app/sections/certifications/certifications.component.html',
        'e2e/tests/print-layout.spec.ts',
      ],
    },

    // Block 2: Playbill CV (#181, #185, #189, #190) + recent-merge duplicate (#196)
    {
      number: 181,
      title: 'feat(playbill): refine CV folio typography and spacing',
      url: 'https://github.com/Gaspar1992/portfolio/pull/181',
      baseRef: 'main',
      headRef: 'feat/playbill-folio-181',
      createdAt: '2026-12-31T07:10:00Z',
      labels: ['loop:product-excellence'],
      files: [
        'src/app/shared/ui/playbill-dossier/playbill-cv-folio.component.ts',
        'src/app/shared/ui/playbill-dossier/playbill-dossier.component.ts',
        'src/app/shared/ui/playbill-dossier/playbill-dossier.component.spec.ts',
      ],
    },
    {
      number: 185,
      title: 'fix(playbill): align bilingual edition selector in CV folio',
      url: 'https://github.com/Gaspar1992/portfolio/pull/185',
      baseRef: 'main',
      headRef: 'fix/playbill-edition-185',
      createdAt: '2026-12-31T07:20:00Z',
      labels: ['loop:linkedin-sync'],
      files: [
        'src/app/shared/ui/playbill-dossier/playbill-cv-folio.component.ts',
        'src/app/shared/ui/playbill-dossier/playbill-dossier.component.spec.ts',
      ],
    },
    {
      number: 189,
      title: 'fix(a11y): improve modal focus restoration in Playbill dossier',
      url: 'https://github.com/Gaspar1992/portfolio/pull/189',
      baseRef: 'main',
      headRef: 'fix/playbill-a11y-189',
      createdAt: '2026-12-31T07:30:00Z',
      labels: ['loop:accessibility'],
      files: [
        'src/app/shared/ui/playbill-dossier/playbill-cv-folio.component.ts',
        'src/app/shared/ui/playbill-dossier/playbill-dossier.component.ts',
        'src/app/shared/ui/playbill-dossier/playbill-dossier.component.spec.ts',
      ],
    },
    {
      number: 190,
      title: 'feat(playbill): add download action telemetry in Playbill dossier',
      url: 'https://github.com/Gaspar1992/portfolio/pull/190',
      baseRef: 'main',
      headRef: 'feat/playbill-download-190',
      createdAt: '2026-12-31T07:40:00Z',
      labels: ['loop:product-excellence'],
      files: [
        'src/app/shared/ui/playbill-dossier/playbill-cv-folio.component.ts',
        'src/app/shared/ui/playbill-dossier/playbill-dossier.component.ts',
        'src/app/shared/ui/playbill-dossier/playbill-dossier.component.spec.ts',
      ],
    },
    {
      number: 196,
      title: 'feat(playbill): duplicate trigger button and footer updates',
      url: 'https://github.com/Gaspar1992/portfolio/pull/196',
      baseRef: 'main',
      headRef: 'feat/playbill-trigger-196',
      createdAt: '2026-12-31T08:30:00Z',
      labels: ['loop:product-excellence'],
      files: [
        ...PR_208_MERGED_FILES,
        'src/app/shared/ui/playbill-dossier/playbill-dossier.component.ts',
      ],
    },

    // Block 3: App Shell & Cinema Mode (#207, #210, #200, #193)
    {
      number: 207,
      title: 'feat(shell): coordinate cinema-stage transition from app shell',
      url: 'https://github.com/Gaspar1992/portfolio/pull/207',
      baseRef: 'main',
      headRef: 'feat/shell-cinema-207',
      createdAt: '2026-12-31T09:10:00Z',
      labels: ['loop:product-excellence'],
      files: [
        'src/app/app.html',
        'src/app/app.scss',
        'src/app/app.ts',
        'src/app/app.spec.ts',
        'src/styles/cinema-stage.scss',
      ],
    },
    {
      number: 210,
      title: 'fix(shell): refine root app shell landmarks and skip link',
      url: 'https://github.com/Gaspar1992/portfolio/pull/210',
      baseRef: 'main',
      headRef: 'fix/app-shell-210',
      createdAt: '2026-12-31T09:20:00Z',
      labels: ['loop:accessibility'],
      files: ['src/app/app.html', 'src/app/app.scss', 'src/app/app.ts', 'src/app/app.spec.ts'],
    },
    {
      number: 200,
      title: 'perf(cinema): optimize cinema-stage stylesheet hashing and preload',
      url: 'https://github.com/Gaspar1992/portfolio/pull/200',
      baseRef: 'main',
      headRef: 'perf/cinema-hash-200',
      createdAt: '2026-12-31T09:05:00Z',
      labels: ['loop:performance'],
      files: [
        'src/styles/cinema-stage.scss',
        'src/index.html',
        'scripts/hash-cinema-stylesheet.mjs',
        'scripts/hash-cinema-stylesheet.spec.mjs',
      ],
    },
    {
      number: 193,
      title: 'style(cinema): refine noir film grain and contrast tokens',
      url: 'https://github.com/Gaspar1992/portfolio/pull/193',
      baseRef: 'main',
      headRef: 'style/cinema-stage-193',
      createdAt: '2026-12-31T08:50:00Z',
      labels: ['loop:accessibility'],
      files: ['src/styles/cinema-stage.scss', 'src/styles/_noir-theme.scss'],
    },

    // Small single-surface PR (#188) colliding only with #199
    {
      number: 188,
      title: 'fix(skills): clarify skill badge contrast',
      url: 'https://github.com/Gaspar1992/portfolio/pull/188',
      baseRef: 'main',
      headRef: 'fix/skills-188',
      createdAt: '2026-12-31T07:50:00Z',
      labels: ['loop:accessibility'],
      files: ['src/app/sections/skills/skills.component.ts'],
    },

    // Block 4: Final Exclusive Cross-Cutting Wave (#194 with 24 files, #199 with 43 files)
    {
      number: 194,
      title: 'chore(a11y): cross-cutting ARIA landmark sweep across 24 files',
      url: 'https://github.com/Gaspar1992/portfolio/pull/194',
      baseRef: 'main',
      headRef: 'chore/a11y-sweep-194',
      createdAt: '2026-12-31T08:15:00Z',
      labels: ['loop:accessibility'],
      files: Array.from({ length: 24 }, (_, idx) =>
        idx === 0
          ? 'src/app/sections/hero/hero.component.html'
          : idx === 1
            ? 'src/app/sections/about/about.component.html'
            : idx === 2
              ? 'src/app/sections/projects/projects.component.html'
              : idx === 3
                ? 'src/app/sections/contact/contact.component.html'
                : `src/app/sections/experience/experience-item-${idx}.component.html`
      ),
    },
    {
      number: 199,
      title: 'refactor(perf): adopt ChangeDetectionStrategy.OnPush across 43 files',
      url: 'https://github.com/Gaspar1992/portfolio/pull/199',
      baseRef: 'main',
      headRef: 'refactor/onpush-43-files',
      createdAt: '2026-12-31T08:45:00Z',
      labels: ['loop:performance'],
      files: [
        'src/app/app.ts',
        'src/app/sections/skills/skills.component.ts',
        'src/app/sections/contact/contact.component.ts',
        'src/app/sections/hero/hero.component.ts',
        'src/app/sections/about/about.component.ts',
        'src/app/sections/experience/experience.component.ts',
        'src/app/shared/ui/playbill-dossier/playbill-cv-folio.component.ts',
        'src/app/shared/ui/playbill-dossier/playbill-dossier.component.ts',
        'src/app/layout/footer/footer.component.ts',
        'src/styles/cinema-stage.scss',
        ...Array.from(
          { length: 33 },
          (_, idx) => `src/app/sections/projects/onpush-target-${idx}.ts`
        ),
      ],
    },
  ];

  return { openPrs, recentMergedPrs };
}

describe('unified surface registry and CI governance activation', () => {
  it('loads the unified .github/loop-surfaces.json registry and activates CI enforcement', () => {
    const registry = loadUnifiedSurfaceRegistry(DEFAULT_LOOP_SURFACES_PATH);

    const surfaceIds = registry.surfaces.map((s) => s.id);
    expect(surfaceIds).toEqual(
      expect.arrayContaining([
        'print-stylesheet',
        'playbill-cv-modal-dialog',
        'cinema-mode',
        'e2e',
        'scripts',
        'workflows',
      ])
    );

    expect(registry.governance.ciEnforcementDeferred).toBe(false);
    expect(registry.governance.requireManualApprovalForCompliantTasks).toBe(false);
    expect(registry.fastTrack.requireManualApproval).toBe(false);
    expect(registry.fastTrack.bypassWaveLock).toBe(true);

    const printSurface = registry.surfaceById.get('print-stylesheet');
    expect(printSurface).toBeDefined();
    expect(printSurface.collisionSurface).toBe(true);
    expect(printSurface.defaultWave).toBe(1);
    expect(
      printSurface.invariants.some((inv) => inv.id === 'print-stylesheet-external-bundle')
    ).toBe(true);
  });
});

describe('14-PR wave batch planner (#181 to #210)', () => {
  it('generates exactly 4 ordered blocks separating Print Stylesheet, Playbill CV, App Shell & Cinema Mode, and serializing #199 last', () => {
    const registry = loadUnifiedSurfaceRegistry();
    const { openPrs, recentMergedPrs } = buildActive14PrWaveFixture();

    expect(openPrs).toHaveLength(14);

    const plan = planPrBatches({ openPrs, recentMergedPrs, registry });

    expect(plan.blocks).toHaveLength(4);

    // Block 1: Print Stylesheet (#205 and #187)
    expect(plan.blocks[0].blockNumber).toBe(1);
    expect(plan.blocks[0].primarySurfaceId).toBe('print-stylesheet');
    expect(plan.blocks[0].prNumbers).toEqual([205, 187]);

    // Block 2: Playbill CV (#181, #185, #189, #190) + notes #196 overlap with merged #208
    expect(plan.blocks[1].blockNumber).toBe(2);
    expect(plan.blocks[1].primarySurfaceId).toBe('playbill-cv-modal-dialog');
    expect(plan.blocks[1].prNumbers).toEqual([181, 185, 189, 190]);
    expect(plan.blocks[1].relatedDuplicates.map((d) => d.prNumber)).toContain(196);

    // Block 3: App Shell & Cinema Mode (#193, #200, #207, #210)
    expect(plan.blocks[2].blockNumber).toBe(3);
    expect(plan.blocks[2].title).toBe('App Shell & Cinema Mode');
    expect([...plan.blocks[2].prNumbers].sort((a, b) => a - b)).toEqual([193, 200, 207, 210]);
    expect(plan.blocks[2].dependsOnBlocks).toEqual([1, 2]);

    // Block 4: Final Exclusive Cross-Cutting Wave (#194 and #199, with #199 serialized last)
    expect(plan.blocks[3].blockNumber).toBe(4);
    expect(plan.blocks[3].isFinalCrossCutting).toBe(true);
    expect(plan.blocks[3].requiresCleanMain).toBe(true);
    expect(plan.blocks[3].prNumbers).toEqual([194, 199]);
    expect(plan.blocks[3].prNumbers.at(-1)).toBe(199);
    expect(plan.blocks[3].dependsOnBlocks).toEqual([1, 2, 3]);

    expect(plan.prVerdicts[199].managedLabels).toContain(BATCH_LABELS.finalCrossCutting);
    expect(plan.prVerdicts[199].managedLabels).toContain('batch:block-4');

    const comment = formatBatchPlanComment(plan, 205);
    expect(comment).toContain(BATCH_COMMENT_MARKER);
    expect(comment).toContain('Bloque 1');
    expect(comment).toContain('Bloque 2');
    expect(comment).toContain('Bloque 3');
    expect(comment).toContain('Bloque 4');
    expect(comment).toContain('#199');
    expect(comment).toContain('#196');
    expect(comment).toContain('#208');
  });
});

describe('contradiction gate for architectural invariants', () => {
  it('fails the coordination check for #187 when it adds @media not print with .print-only in src/styles/print.scss while clean #205 passes', () => {
    const registry = loadUnifiedSurfaceRegistry();
    const { openPrs, recentMergedPrs } = buildActive14PrWaveFixture();
    const plan = planPrBatches({ openPrs, recentMergedPrs, registry });

    expect(plan.contradictions).toHaveLength(1);
    const finding = plan.contradictions[0];
    expect(finding.invariantId).toBe('print-stylesheet-external-bundle');
    expect(finding.involvedPrs).toEqual([187]);
    expect(finding.remediation).toContain('.print-only');
    expect(finding.remediation).toContain('src/styles.scss');
    expect(finding.remediation).toContain('src/styles/print.scss');

    expect(plan.prVerdicts[205].checkStatus).toBe('pass');
    expect(plan.prVerdicts[187].checkStatus).toBe('fail');
    expect(plan.prVerdicts[205].managedLabels).not.toContain(BATCH_LABELS.contradictionBlocked);
    expect(plan.prVerdicts[187].managedLabels).toContain(BATCH_LABELS.contradictionBlocked);

    // Non-contradictory blocks pass
    expect(plan.prVerdicts[181].checkStatus).toBe('pass');
    expect(plan.prVerdicts[207].checkStatus).toBe('pass');

    const comment187 = formatBatchPlanComment(plan, 187);
    expect(comment187).toContain('BLOQUEADO');
    expect(comment187).toContain('.print-only');
    expect(comment187).toContain('src/styles.scss');
  });

  it('approves valid standalone print.scss and compatible multi-surface PRs with zero false positives', () => {
    const registry = loadUnifiedSurfaceRegistry();
    const config = loadSurfaceConfig(DEFAULT_LOOP_SURFACES_PATH);

    const validPrs = [
      {
        number: 701,
        title: 'style(print): adjust page break spacing',
        baseRef: 'main',
        createdAt: '2026-12-31T10:00:00Z',
        files: [
          {
            filename: 'src/styles/print.scss',
            status: 'modified',
            patch: '@@ -1,2 +1,4 @@\n+@media print {\n+  .section { break-inside: avoid; }\n+}',
          },
        ],
      },
      {
        number: 702,
        title: 'feat: touch app.html and print.scss without forbidden symbols',
        baseRef: 'main',
        createdAt: '2026-12-31T10:05:00Z',
        files: [
          {
            filename: 'src/styles/print.scss',
            status: 'modified',
            patch: '@@ -1,2 +1,3 @@\n+.print-meta { font-size: 11pt; }',
          },
          {
            filename: 'src/app/app.html',
            status: 'modified',
            patch: '@@ -5,1 +5,2 @@\n+<main id="content"></main>',
          },
        ],
      },
      {
        number: 703,
        title: 'style: touch cinema-stage.scss and styles.scss without inlining',
        baseRef: 'main',
        createdAt: '2026-12-31T10:10:00Z',
        files: [
          {
            filename: 'src/styles/cinema-stage.scss',
            status: 'modified',
            patch: '@@ -1,2 +1,3 @@\n+.cinema-frame { border-width: 2px; }',
          },
          {
            filename: 'src/styles.scss',
            status: 'modified',
            patch: '@@ -10,2 +10,3 @@\n+html { scroll-behavior: smooth; }',
          },
        ],
      },
    ];

    const plan = planPrBatches({ openPrs: validPrs, registry });
    expect(plan.contradictions).toEqual([]);
    for (const pr of validPrs) {
      expect(plan.prVerdicts[pr.number].checkStatus).toBe('pass');
      const overlapAnalysis = analyzePullRequest(pr, validPrs, config);
      expect(overlapAnalysis.invariantAlerts).toEqual([]);
    }
  });

  it('blocks standalone PRs reintroducing @use "styles/print" or @media not print with .print-only with identical verdicts across scripts', () => {
    const registry = loadUnifiedSurfaceRegistry();
    const config = loadSurfaceConfig(DEFAULT_LOOP_SURFACES_PATH);

    const regressionPrs = [
      {
        number: 710,
        title: 'style: re-inline print bundle into styles.scss',
        baseRef: 'main',
        createdAt: '2026-12-31T11:00:00Z',
        files: [
          {
            filename: 'src/styles.scss',
            status: 'modified',
            patch: '@@ -1,3 +1,4 @@\n+@use "styles/print";',
          },
        ],
      },
      {
        number: 711,
        title: 'style: add @media not print with .print-only in print.scss',
        baseRef: 'main',
        createdAt: '2026-12-31T11:05:00Z',
        files: [
          {
            filename: 'src/styles/print.scss',
            status: 'modified',
            patch: '@@ -1,2 +1,5 @@\n+@media not print {\n+  .print-only { display: none; }\n+}',
          },
        ],
      },
    ];

    const plan = planPrBatches({ openPrs: regressionPrs, registry });
    for (const pr of regressionPrs) {
      expect(plan.prVerdicts[pr.number].checkStatus).toBe('fail');
      expect(plan.prVerdicts[pr.number].contradictions.map((c) => c.invariantId)).toEqual([
        'print-stylesheet-external-bundle',
      ]);

      const overlapAnalysis = analyzePullRequest(pr, regressionPrs, config);
      expect(overlapAnalysis.invariantAlerts.map((a) => a.invariantId)).toEqual([
        'print-stylesheet-external-bundle',
      ]);
    }
  });

  it('hydrates structured edits from GitHub patches in executeBatchPlanInGitHub so hoist-to-initial-bundle blocks in CI', async () => {
    const registry = loadUnifiedSurfaceRegistry();
    const config = loadSurfaceConfig(DEFAULT_LOOP_SURFACES_PATH);

    const openPrs = [
      {
        number: 720,
        title: 'feat(core): accidentally re-export RecruiterBriefService from @core barrel',
        html_url: 'https://github.com/Gaspar1992/portfolio/pull/720',
        head: { ref: 'feat/hoist-recruiter-brief' },
        base: { ref: 'main' },
        created_at: '2026-12-31T12:00:00Z',
        labels: [],
      },
    ];
    const fileDetails = [
      {
        filename: 'src/app/core/index.ts',
        previous_filename: null,
        status: 'modified',
        patch: "@@ -10,1 +10,2 @@\n+export * from './services/recruiter-brief.service';",
      },
    ];

    const client = {
      listOpenPullRequests: vi.fn(async () => openPrs),
      listRecentMergedPullRequests: vi.fn(async () => []),
      getPullRequest: vi.fn(async () => openPrs[0]),
      listPullRequestFileDetails: vi.fn(async () => fileDetails),
      listIssueComments: vi.fn(async () => []),
      createIssueComment: vi.fn(async (_num, body) => ({ id: 8001, body })),
      updateIssueComment: vi.fn(),
      addLabels: vi.fn(),
      removeLabel: vi.fn(),
    };

    const result = await executeBatchPlanInGitHub({
      client,
      prNumber: 720,
      baseBranch: 'main',
      registry,
      syncPeers: false,
    });

    expect(result.verdict.checkStatus).toBe('fail');
    expect(result.verdict.contradictions.map((c) => c.invariantId)).toEqual([
      'projects-wait-for-stable-ids',
    ]);
    expect(result.verdict.managedLabels).toContain(BATCH_LABELS.contradictionBlocked);

    const overlapAnalysis = analyzePullRequest(
      { ...openPrs[0], files: fileDetails },
      [{ ...openPrs[0], files: fileDetails }],
      config
    );
    expect(overlapAnalysis.invariantAlerts.map((a) => a.invariantId)).toEqual([
      'projects-wait-for-stable-ids',
    ]);
  });

  it('populates effectiveWave, dependsOnSurfaces, and invariantAlerts in normalizePullRequestForPlanning and orders Wave 0 before older Wave 1', () => {
    const registry = loadUnifiedSurfaceRegistry();

    const olderWave1Pr = normalizePullRequestForPlanning(
      {
        number: 801,
        title: 'feat(projects): update project card copy',
        baseRef: 'main',
        createdAt: '2026-12-30T08:00:00Z',
        labels: [],
        files: ['src/app/sections/projects/projects.component.ts'],
      },
      registry
    );

    const newerWave0Pr = normalizePullRequestForPlanning(
      {
        number: 802,
        title: 'refactor(schema): update profile schema contract',
        baseRef: 'main',
        createdAt: '2026-12-31T12:00:00Z',
        labels: [],
        files: ['src/assets/data/profile.synced.json'],
      },
      registry
    );

    expect(newerWave0Pr.effectiveWave).toBe(0);
    expect(newerWave0Pr.dependsOnSurfaces).toEqual([]);
    expect(newerWave0Pr.invariantAlerts).toEqual([]);

    expect(olderWave1Pr.effectiveWave).toBe(1);
    expect(olderWave1Pr.dependsOnSurfaces).toEqual(['profile-data-schema']);
    expect(olderWave1Pr.invariantAlerts).toEqual([]);

    const sorted = [olderWave1Pr, newerWave0Pr].sort(comparePrMergePriority);
    expect(sorted.map((pr) => pr.number)).toEqual([802, 801]);
  });

  it('passes once .print-only is reconciled in src/styles.scss and @media not print is removed from _print.scss', () => {
    const registry = loadUnifiedSurfaceRegistry();
    const reconciledPrs = [
      {
        number: 205,
        title:
          'perf(print): extract print stylesheet to media="print" with .print-only in styles.scss',
        baseRef: 'main',
        files: [
          {
            filename: 'src/styles/print.scss',
            previous_filename: 'src/styles/_print.scss',
            status: 'renamed',
            patch: '@@ -1,2 +1,3 @@\n @media print {\n   .print-only { display: inline; }\n }',
          },
          {
            filename: 'src/styles.scss',
            status: 'modified',
            patch:
              '@@ -4,4 +4,5 @@\n-@use "styles/print";\n+.print-only { display: none !important; }\n @use "styles/animations";',
          },
          {
            filename: 'angular.json',
            status: 'modified',
            patch: '+{"input": "src/styles/print.scss", "inject": false}',
          },
          {
            filename: 'src/index.html',
            status: 'modified',
            patch: '+<link rel="stylesheet" href="print.css" media="print" />',
          },
        ],
      },
      {
        number: 187,
        title: 'feat(print): add printable contact URLs using reconciled .print-only',
        baseRef: 'main',
        files: [
          {
            filename: 'src/styles/_print.scss',
            status: 'modified',
            patch: '@@ -10,1 +10,3 @@\n+@media print {\n+  .contact-url { display: inline; }\n+}',
          },
          {
            filename: 'src/styles.scss',
            status: 'modified',
            patch: '@@ -10,1 +10,2 @@\n+.print-only { display: none !important; }',
          },
        ],
      },
    ];

    const plan = planPrBatches({ openPrs: reconciledPrs, registry });
    expect(plan.contradictions).toEqual([]);
    expect(plan.prVerdicts[205].checkStatus).toBe('pass');
    expect(plan.prVerdicts[187].checkStatus).toBe('pass');
  });

  it('blocks forbidden PrintDossierChromeComponent in app.html, cinema-stage in styles.scss, and positional proj-00N IDs', () => {
    const registry = loadUnifiedSurfaceRegistry();
    const graph = buildCollisionGraph(
      [
        {
          number: 501,
          title: 'feat: eager print chrome',
          baseRef: 'main',
          files: [
            {
              filename: 'src/app/app.html',
              status: 'modified',
              patch: '+<app-print-dossier-chrome />',
            },
          ],
        },
        {
          number: 502,
          title: 'style: inline cinema stage',
          baseRef: 'main',
          files: [
            {
              filename: 'src/styles.scss',
              status: 'modified',
              patch: '+@use "styles/cinema-stage";',
            },
          ],
        },
        {
          number: 503,
          title: 'data: positional proj id',
          baseRef: 'main',
          files: [
            {
              filename: 'src/assets/data/profile.synced.json',
              status: 'modified',
              patch: '+"relatedProjectIds": ["proj-001"]',
            },
          ],
        },
      ],
      registry
    );

    const contradictions = evaluateContradictionGate(graph.nodes, registry);
    expect(contradictions.map((c) => c.invariantId)).toEqual(
      expect.arrayContaining([
        'print-stylesheet-external-bundle',
        'cinema-stage-external-bundle',
        'stable-project-ids-wave-0',
      ])
    );
  });
});

describe('recent-merge duplication detector (#196 vs #208)', () => {
  it('identifies all 7 shared files between #196 and merged #208 and labels #196 for trim/close', () => {
    const registry = loadUnifiedSurfaceRegistry();
    const { openPrs, recentMergedPrs } = buildActive14PrWaveFixture();
    const graph = buildCollisionGraph(openPrs, registry);

    const duplicates = detectRecentMergeDuplicates(graph.nodes, recentMergedPrs, registry);
    expect(duplicates).toHaveLength(1);
    expect(duplicates[0].prNumber).toBe(196);
    expect(duplicates[0].topMergedPrNumber).toBe(208);
    expect(duplicates[0].sharedCount).toBe(7);
    expect(duplicates[0].sharedFiles).toEqual([...PR_208_MERGED_FILES].sort());
    expect(duplicates[0].label).toBe(BATCH_LABELS.duplicateRecentMerge);
    expect(['close-duplicate', 'trim-or-close']).toContain(duplicates[0].recommendedAction);

    const plan = planPrBatches({ openPrs, recentMergedPrs, registry });
    expect(plan.prVerdicts[196].managedLabels).toContain(BATCH_LABELS.duplicateRecentMerge);
    expect(plan.prVerdicts[196].duplication?.sharedCount).toBe(7);
  });
});

describe('fast-track lane exemption and rebase notices', () => {
  it('exempts priority:p0 and priority:p1 PRs from batching without manual approval and publishes rebase notices', async () => {
    const registry = loadUnifiedSurfaceRegistry();
    const prComments = new Map([
      [401, []],
      [402, []],
    ]);
    const prLabels = new Map([
      [401, ['priority:p0']],
      [402, ['loop:product-excellence']],
    ]);

    const openPrs = [
      {
        number: 401,
        title: 'fix(security): patch critical modal dialog XSS',
        html_url: 'https://github.com/Gaspar1992/portfolio/pull/401',
        head: { ref: 'hotfix/modal-xss' },
        base: { ref: 'main' },
        created_at: '2026-12-31T12:00:00Z',
        labels: [{ name: 'priority:p0' }],
      },
      {
        number: 402,
        title: 'feat(playbill): refine modal animation timing',
        html_url: 'https://github.com/Gaspar1992/portfolio/pull/402',
        head: { ref: 'feat/modal-timing' },
        base: { ref: 'main' },
        created_at: '2026-12-31T11:00:00Z',
        labels: [{ name: 'loop:product-excellence' }],
      },
    ];

    const filesByPr = new Map([
      [
        401,
        [
          {
            filename: 'src/app/shared/ui/modal-dialog/modal-dialog.component.ts',
            status: 'modified',
            patch: '+// sanitize dialog title',
          },
        ],
      ],
      [
        402,
        [
          {
            filename: 'src/app/shared/ui/modal-dialog/modal-dialog.component.ts',
            status: 'modified',
            patch: '+// adjust transition duration',
          },
        ],
      ],
    ]);

    const client = {
      listOpenPullRequests: vi.fn(async () => openPrs),
      listRecentMergedPullRequests: vi.fn(async () => []),
      getPullRequest: vi.fn(async (num) => openPrs.find((pr) => pr.number === num)),
      listPullRequestFileDetails: vi.fn(async (num) => filesByPr.get(num) ?? []),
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

    const result = await executeBatchPlanInGitHub({
      client,
      prNumber: 401,
      baseBranch: 'main',
      registry,
      syncPeers: true,
    });

    expect(result.verdict.isFastTrack).toBe(true);
    expect(result.verdict.exemptFromBatching).toBe(true);
    expect(result.verdict.requiresManualApproval).toBe(false);
    expect(result.verdict.checkStatus).toBe('pass');
    expect(result.verdict.blockNumber).toBeNull();
    expect(prLabels.get(401)).toContain(BATCH_LABELS.fastTrack);

    // Peer #402 receives a rebase notice comment
    expect(result.plan.rebaseNotices).toHaveLength(1);
    expect(result.plan.rebaseNotices[0].affectedPrNumbers).toEqual([402]);
    expect(prComments.get(402)).toHaveLength(1);
    expect(prComments.get(402)[0].body).toContain('Aviso de rebase (Fast-Track)');
    expect(prComments.get(402)[0].body).toContain('#401');
  });

  it('handles HTTP 403 write errors on fork PRs without breaking the coordination flow', async () => {
    const registry = loadUnifiedSurfaceRegistry();
    const forkError = new Error('Resource not accessible by integration');
    forkError.status = 403;

    const client = {
      listOpenPullRequests: vi.fn(async () => [
        {
          number: 601,
          title: 'docs: fork contribution',
          head: { ref: 'fork-branch' },
          base: { ref: 'main' },
          created_at: '2026-12-31T10:00:00Z',
          labels: [],
        },
      ]),
      listRecentMergedPullRequests: vi.fn(async () => []),
      getPullRequest: vi.fn(),
      listPullRequestFileDetails: vi.fn(async () => [
        { filename: 'src/app/sections/hero/hero.component.html', status: 'modified', patch: '' },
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

    const result = await executeBatchPlanInGitHub({
      client,
      prNumber: 601,
      baseBranch: 'main',
      registry,
      syncPeers: true,
    });

    expect(result.writeRestricted).toBe(true);
    expect(result.verdict.checkStatus).toBe('pass');
  });
});

describe('idempotent comment upsert, managed labels, and workflow integration', () => {
  it('updates batch planner comment in-place and only diffs batch planner managed labels', async () => {
    const stored = [];
    const client = {
      listIssueComments: vi.fn(async () => [...stored]),
      createIssueComment: vi.fn(async (_pr, body) => {
        const created = { id: 7001, body };
        stored.push(created);
        return created;
      }),
      updateIssueComment: vi.fn(async (id, body) => {
        const target = stored.find((c) => c.id === id);
        if (target) target.body = body;
      }),
    };

    const first = await upsertBatchPlanComment(client, 99, `${BATCH_COMMENT_MARKER}\nv1\n`);
    expect(first.action).toBe('created');
    const unchanged = await upsertBatchPlanComment(client, 99, `${BATCH_COMMENT_MARKER}\nv1\n`);
    expect(unchanged.action).toBe('unchanged');
    const updated = await upsertBatchPlanComment(client, 99, `${BATCH_COMMENT_MARKER}\nv2\n`);
    expect(updated.action).toBe('updated');
    expect(stored).toHaveLength(1);

    const diff = computeBatchLabelDiff(
      ['surface:print-stylesheet', 'overlap:detected', 'batch:block-2', 'contradiction:blocked'],
      ['batch:block-1']
    );
    expect(diff.toAdd).toEqual(['batch:block-1']);
    expect(diff.toRemove).toEqual(['batch:block-2', 'contradiction:blocked']);
  });

  it('connects scripts/plan-pr-batches.mjs to .github/workflows/pr-coordination.yml with minimal permissions', () => {
    const workflow = readFileSync(
      join(REPO_ROOT, '.github', 'workflows', 'pr-coordination.yml'),
      'utf8'
    );
    expect(workflow).toContain('contents: read');
    expect(workflow).toContain('pull-requests: write');
    expect(workflow).toContain('node scripts/check-pr-overlap.mjs');
    expect(workflow).toContain('node scripts/plan-pr-batches.mjs');
  });
});

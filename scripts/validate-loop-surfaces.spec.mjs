import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildStaticWavePlan,
  DEFAULT_REGISTRY_PATH,
  DEFAULT_REPO_ROOT,
  reconcileTasks,
  validateLoopSurfacesFile,
  validateRegistry,
} from './validate-loop-surfaces.mjs';

function cloneRegistry(registry) {
  return JSON.parse(JSON.stringify(registry));
}

describe('validate-loop-surfaces', () => {
  it('validates the unified .github/loop-surfaces.json with 13 surfaces (10 functional + 3 auxiliary), 5 collision surfaces, CI enforcement active, and 0 src/ orphans', () => {
    const result = validateLoopSurfacesFile(DEFAULT_REGISTRY_PATH, DEFAULT_REPO_ROOT);

    expect(result.ok).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.registry.baseBranch).toBe('main');
    expect(result.registry.labels).toEqual({
      surfacePrefix: 'surface:',
      overlap: 'overlap:detected',
      batchCandidate: 'batch:candidate',
      fastTrack: 'lane:fast-track',
    });
    expect(result.registry.fastTrack.labels).toEqual(
      expect.arrayContaining(['priority:p0', 'priority:p1', 'hotfix'])
    );
    expect(result.registry.fastTrack.branchPrefixes).toContain('hotfix/');
    expect(result.registry.governance.ciEnforcementDeferred).toBe(false);
    expect(result.registry.orphanScan.roots).toEqual(['src']);
    expect(result.stats.surfaceCount).toBe(13);
    expect(result.stats.collisionSurfaceCount).toBe(5);
    expect(result.stats.waveCount).toBe(3);
    expect(result.stats.orphanFiles).toEqual([]);
    expect(result.stats.overlappingSurfaceFiles).toEqual([]);

    const auxiliaryIds = result.registry.surfaces
      .filter((surface) => surface.auxiliary)
      .map((surface) => surface.id)
      .sort();
    expect(auxiliaryIds).toEqual(['e2e', 'scripts', 'workflows']);

    const collisionNames = result.registry.surfaces
      .filter((surface) => surface.collisionSurface)
      .map((surface) => surface.name)
      .sort();

    expect(collisionNames).toEqual([
      'Cinema Mode',
      'Playbill CV / Modal Dialog',
      'Print Stylesheet',
      'Projects / Blueprints / Recruiter Brief',
      'Reel Index',
    ]);

    const staticPlan = buildStaticWavePlan(result.registry);
    expect(staticPlan.map((wave) => wave.wave)).toEqual([0, 1, 2]);
    expect(staticPlan[0].blocks.map((block) => block.surfaceId)).toEqual(['profile-data-schema']);
    expect(staticPlan.every((wave) => wave.blocks.every((b) => !b.requiresManualApproval))).toBe(
      true
    );
  });

  it('absorbs new files in src/app/core/utils/ and src/app/shared/ui/playbill-dossier/ without modifying .github/loop-surfaces.json', () => {
    const { registry } = validateLoopSurfacesFile(DEFAULT_REGISTRY_PATH, DEFAULT_REPO_ROOT);
    const tempRepo = mkdtempSync(join(tmpdir(), 'loop-surfaces-globs-'));
    try {
      cpSync(join(DEFAULT_REPO_ROOT, 'src'), join(tempRepo, 'src'), { recursive: true });
      cpSync(join(DEFAULT_REPO_ROOT, 'e2e'), join(tempRepo, 'e2e'), { recursive: true });
      cpSync(join(DEFAULT_REPO_ROOT, 'scripts'), join(tempRepo, 'scripts'), { recursive: true });
      cpSync(join(DEFAULT_REPO_ROOT, '.github'), join(tempRepo, '.github'), { recursive: true });
      cpSync(join(DEFAULT_REPO_ROOT, 'angular.json'), join(tempRepo, 'angular.json'));

      writeFileSync(
        join(tempRepo, 'src', 'app', 'core', 'utils', 'new-parallel-helper.ts'),
        'export const helper = true;\n'
      );
      writeFileSync(
        join(
          tempRepo,
          'src',
          'app',
          'shared',
          'ui',
          'playbill-dossier',
          'playbill-new-panel.component.ts'
        ),
        'export class PlaybillNewPanelComponent {}\n'
      );
      writeFileSync(
        join(tempRepo, 'src', 'styles', 'print.scss'),
        '/* extracted print bundle */\n'
      );

      const result = validateRegistry(registry, tempRepo);
      expect(result.ok).toBe(true);
      expect(result.errors).toEqual([]);
      expect(result.stats.orphanFiles).toEqual([]);
      expect(result.stats.overlappingSurfaceFiles).toEqual([]);
    } finally {
      rmSync(tempRepo, { recursive: true, force: true });
    }
  });

  it('fails when a filePattern points to a nonexistent path or matches zero files', () => {
    const { registry } = validateLoopSurfacesFile();
    const brokenExact = cloneRegistry(registry);
    brokenExact.surfaces[0].filePatterns.push('src/app/does-not-exist.ts');

    const exactResult = validateRegistry(brokenExact, DEFAULT_REPO_ROOT);
    expect(exactResult.ok).toBe(false);
    expect(exactResult.errors.some((e) => e.includes('src/app/does-not-exist.ts'))).toBe(true);

    const brokenGlob = cloneRegistry(registry);
    brokenGlob.surfaces[0].filePatterns.push('src/app/nonexistent-dir/**');

    const globResult = validateRegistry(brokenGlob, DEFAULT_REPO_ROOT);
    expect(globResult.ok).toBe(false);
    expect(globResult.errors.some((e) => e.includes('src/app/nonexistent-dir/**'))).toBe(true);
  });

  it('fails when an invariant targetFile or operation file points to a nonexistent path', () => {
    const { registry } = validateLoopSurfacesFile();
    const brokenInvariant = cloneRegistry(registry);
    brokenInvariant.surfaces
      .find((surface) => surface.id === 'print-stylesheet')
      .invariants[0].targetFiles.push('src/styles/_missing-print.scss');

    const result = validateRegistry(brokenInvariant, DEFAULT_REPO_ROOT);
    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('src/styles/_missing-print.scss'))).toBe(true);
  });

  it('detects orphan files in src/ that are not mapped to any surface', () => {
    const tempRepo = mkdtempSync(join(tmpdir(), 'loop-surfaces-orphan-'));
    try {
      mkdirSync(join(tempRepo, 'src', 'app'), { recursive: true });
      writeFileSync(join(tempRepo, 'src', 'app', 'mapped.ts'), 'export const ok = true;\n');
      writeFileSync(join(tempRepo, 'src', 'app', 'orphan.ts'), 'export const orphan = true;\n');

      const minimalRegistry = {
        $schema: 'loop-surfaces-v1',
        version: 1,
        repository: 'Gaspar1992/portfolio',
        baseBranch: 'main',
        description: 'Minimal test registry',
        labels: {
          surfacePrefix: 'surface:',
          overlap: 'overlap:detected',
          batchCandidate: 'batch:candidate',
          fastTrack: 'lane:fast-track',
        },
        orphanScan: { roots: ['src'], ignorePatterns: [] },
        fastTrack: {
          priorities: ['P0', 'P1'],
          labels: ['priority:p0', 'priority:p1', 'hotfix'],
          branchPrefixes: ['hotfix/'],
          bypassWaveLock: true,
          requireManualApproval: false,
          publishRebaseNoticeTo: ['P2', 'P3'],
          preserveLoopInternalPriority: true,
        },
        governance: {
          requireManualApprovalForCompliantTasks: false,
          preserveLoopInternalOrdering: true,
          ciEnforcementDeferred: false,
        },
        waves: [
          {
            wave: 0,
            id: 'wave-0',
            name: 'Wave 0',
            description: 'Base wave',
            dependsOn: [],
            surfaces: ['core-surface'],
          },
        ],
        surfaces: [
          {
            id: 'core-surface',
            name: 'Core Surface',
            collisionSurface: false,
            defaultWave: 0,
            dependsOnSurfaces: [],
            filePatterns: ['src/app/mapped.ts'],
            invariants: [],
            reconciliation: {
              deduplicateBy: ['targetFile', 'symbol'],
              mergeCompatibleTasks: true,
              maxConcurrentBlocks: 1,
            },
          },
        ],
      };

      const result = validateRegistry(minimalRegistry, tempRepo);
      expect(result.ok).toBe(false);
      expect(result.stats.orphanFiles).toEqual(['src/app/orphan.ts']);
      expect(result.errors.some((e) => e.includes('src/app/orphan.ts'))).toBe(true);
    } finally {
      rmSync(tempRepo, { recursive: true, force: true });
    }
  });

  it('reconciles the three documented multi-loop cases: bfc905ba in Wave 0, a9995589+e55b632f deduplication, and 10b2b3b9 vs 8f1ff7c9', () => {
    const { registry } = validateLoopSurfacesFile();

    const activeTasks = [
      // Case 1: Foundational ID migration bfc905ba -> Wave 0
      {
        id: 'bfc905ba',
        loop: 'LinkedIn Sync',
        priority: 'P2',
        loopOrder: 1,
        targetFiles: [
          'src/assets/data/profile.synced.json',
          'src/assets/data/profile.editorial.json',
          'src/assets/data/profile.editorial.es.json',
        ],
        edits: [
          {
            file: 'src/assets/data/profile.synced.json',
            symbol: 'relatedProjectIds',
            action: 'migrate-proj-slugs',
            changeKey: 'proj-00N-to-stable-slugs',
          },
        ],
      },
      // Dependent Classic Portfolio & Product Excellence tasks -> Wave 1
      {
        id: 'b9b5ccc3',
        loop: 'Classic Portfolio',
        priority: 'P2',
        loopOrder: 1,
        targetFiles: ['src/app/sections/projects/projects.component.ts'],
      },
      {
        id: '4df0b874',
        loop: 'Classic Portfolio',
        priority: 'P2',
        loopOrder: 2,
        targetFiles: ['src/app/sections/projects/project-blueprint.component.ts'],
      },
      {
        id: '4ca14e80',
        loop: 'Classic Portfolio',
        priority: 'P3',
        loopOrder: 3,
        targetFiles: ['src/app/core/utils/recruiter-brief.ts'],
      },
      {
        id: '97a59f69',
        loop: 'Product Excellence',
        priority: 'P2',
        loopOrder: 2,
        targetFiles: ['src/app/sections/projects/project-archive-grid.component.ts'],
      },
      // Case 2: Exact duplicate edit at playbill-dossier.component.ts:L517 across 2 loops
      {
        id: 'a9995589',
        loop: 'LinkedIn Sync',
        priority: 'P2',
        loopOrder: 2,
        targetFiles: ['src/app/shared/ui/playbill-dossier/playbill-dossier.component.ts'],
        edits: [
          {
            file: 'src/app/shared/ui/playbill-dossier/playbill-dossier.component.ts',
            line: 517,
            symbol: 'cvEditionFeaturedProjects',
            action: 'replace',
            changeKey: 'shell-to-getShellForLocale-cvEdition',
          },
        ],
      },
      {
        id: 'e55b632f',
        loop: 'Product Excellence',
        priority: 'P2',
        loopOrder: 1,
        targetFiles: ['src/app/shared/ui/playbill-dossier/playbill-dossier.component.ts'],
        edits: [
          {
            file: 'src/app/shared/ui/playbill-dossier/playbill-dossier.component.ts',
            line: 517,
            symbol: 'cvEditionFeaturedProjects',
            action: 'replace',
            changeKey: 'shell-to-getShellForLocale-cvEdition',
          },
        ],
      },
      // Case 3: Print Stylesheet architectural contradiction (10b2b3b9 vs 8f1ff7c9)
      {
        id: '10b2b3b9',
        loop: 'Performance',
        priority: 'P2',
        loopOrder: 1,
        targetFiles: ['src/styles/print.scss', 'src/styles.scss', 'angular.json'],
        edits: [
          {
            file: 'src/styles.scss',
            line: 6,
            symbol: '@use "styles/print"',
            action: 'remove',
            changeKey: 'extract-print-stylesheet',
          },
          {
            file: 'angular.json',
            symbol: 'src/styles/print.scss',
            action: 'extract-bundle',
            changeKey: 'extract-print-stylesheet',
          },
        ],
      },
      {
        id: '8f1ff7c9',
        loop: 'Product Excellence',
        priority: 'P2',
        loopOrder: 3,
        targetFiles: ['src/styles/print.scss', 'src/app/app.html'],
        edits: [
          {
            file: 'src/styles/print.scss',
            action: 'edit-in-place-without-extraction',
          },
          {
            file: 'src/app/app.html',
            symbol: 'PrintDossierChromeComponent',
            action: 'add',
            increasesInitialBundle: true,
          },
        ],
      },
      // Wave 2: Compatible enhancements on Reel Index and Cinema Mode
      {
        id: 'reel-a11y-01',
        loop: 'Accessibility',
        priority: 'P2',
        loopOrder: 1,
        targetFiles: ['src/app/layout/reel-index/reel-index.component.ts'],
      },
      {
        id: 'cinema-perf-01',
        loop: 'Performance',
        priority: 'P3',
        loopOrder: 2,
        targetFiles: ['src/styles/cinema-stage.scss'],
      },
    ];

    const plan = reconcileTasks(registry, activeTasks);

    expect(plan.ok).toBe(true);

    // 1. bfc905ba is prioritized in Wave 0 ahead of Wave 1 dependent tasks
    const wave0 = plan.waves.find((wave) => wave.wave === 0);
    const wave1 = plan.waves.find((wave) => wave.wave === 1);
    const wave2 = plan.waves.find((wave) => wave.wave === 2);

    expect(wave0.blocks).toHaveLength(1);
    expect(wave0.blocks[0].surfaceId).toBe('profile-data-schema');
    expect(wave0.blocks[0].tasks.map((task) => task.id)).toEqual(['bfc905ba']);

    expect(wave1.dependsOn).toContain(0);
    const projectsBlock = wave1.blocks.find(
      (block) => block.surfaceId === 'projects-blueprints-recruiter-brief'
    );
    expect(projectsBlock.tasks.map((task) => task.id)).toEqual([
      'b9b5ccc3',
      '4df0b874',
      '97a59f69',
      '4ca14e80',
    ]);
    // Classic Portfolio internal order preserved: b9b5ccc3 (1) -> 4df0b874 (2) -> 4ca14e80 (3)
    const classicPortfolioOrder = projectsBlock.tasks
      .filter((task) => task.loop === 'Classic Portfolio')
      .map((task) => task.id);
    expect(classicPortfolioOrder).toEqual(['b9b5ccc3', '4df0b874', '4ca14e80']);

    // 2. a9995589 and e55b632f are merged into a single deduplicated block
    expect(plan.deduplicatedGroups).toHaveLength(1);
    expect(plan.deduplicatedGroups[0]).toMatchObject({
      surfaceId: 'playbill-cv-modal-dialog',
      file: 'src/app/shared/ui/playbill-dossier/playbill-dossier.component.ts',
      line: 517,
      symbol: 'cvEditionFeaturedProjects',
      mergedTaskIds: ['a9995589', 'e55b632f'],
      loops: ['LinkedIn Sync', 'Product Excellence'],
    });
    const playbillBlock = wave1.blocks.find(
      (block) => block.surfaceId === 'playbill-cv-modal-dialog'
    );
    expect(playbillBlock.tasks).toHaveLength(1);
    expect(playbillBlock.tasks[0].mergedTaskIds).toEqual(['a9995589', 'e55b632f']);

    // 3. 10b2b3b9 is scheduled in Wave 1 and contradictory 8f1ff7c9 is rejected before codegen
    const printBlock = wave1.blocks.find((block) => block.surfaceId === 'print-stylesheet');
    expect(printBlock.tasks.map((task) => task.id)).toEqual(['10b2b3b9']);

    expect(plan.rejectedProposals).toHaveLength(1);
    expect(plan.rejectedProposals[0].taskId).toBe('8f1ff7c9');
    expect(
      plan.rejectedProposals[0].violations.every(
        (v) =>
          v.invariantId === 'print-stylesheet-external-bundle' ||
          v.invariantId === 'app-shell-initial-bundle-budget'
      )
    ).toBe(true);

    // 4. Wave 2 groups compatible Reel Index and Cinema Mode enhancements without manual approval
    expect(wave2.dependsOn).toContain(1);
    expect(wave2.blocks.map((block) => block.surfaceId).sort()).toEqual([
      'cinema-mode',
      'reel-index',
    ]);
    expect(
      plan.waves.every((wave) => wave.blocks.every((block) => !block.requiresManualApproval))
    ).toBe(true);
  });

  it('fast-tracks P0 and P1 tasks on an occupied surface immediately without manual approval and emits rebase notices', () => {
    const { registry } = validateLoopSurfacesFile();

    const tasks = [
      {
        id: 'urgent-p0-modal-trap',
        loop: 'Accessibility',
        priority: 'P0',
        targetFiles: ['src/app/shared/ui/modal-dialog/modal-dialog.component.ts'],
      },
      {
        id: 'urgent-p1-print-crash',
        loop: 'Performance',
        priority: 'P1',
        targetFiles: ['src/styles/print.scss'],
      },
      {
        id: 'regular-p2-modal-polish',
        loop: 'Product Excellence',
        priority: 'P2',
        targetFiles: ['src/app/shared/ui/playbill-dossier/playbill-dossier.component.ts'],
      },
    ];

    const plan = reconcileTasks(registry, tasks, {
      occupiedSurfaces: {
        'playbill-cv-modal-dialog': [{ id: 'active-wave1-playbill', priority: 'P2' }],
        'print-stylesheet': [{ id: 'active-wave1-print', priority: 'P3' }],
      },
    });

    expect(plan.fastTrackBlocks).toHaveLength(2);
    expect(plan.fastTrackBlocks.map((block) => block.taskId)).toEqual([
      'urgent-p0-modal-trap',
      'urgent-p1-print-crash',
    ]);
    expect(
      plan.fastTrackBlocks.every(
        (block) => block.bypassedWaveLock === true && block.requiresManualApproval === false
      )
    ).toBe(true);

    // P0/P1 tasks are NOT queued inside Wave 0/1/2
    const allWaveTaskIds = plan.waves.flatMap((wave) =>
      wave.blocks.flatMap((block) => block.tasks.map((task) => task.id))
    );
    expect(allWaveTaskIds).not.toContain('urgent-p0-modal-trap');
    expect(allWaveTaskIds).not.toContain('urgent-p1-print-crash');
    expect(allWaveTaskIds).toContain('regular-p2-modal-polish');

    // Rebase notices are emitted to lower-priority tasks on both occupied surfaces
    const modalNotice = plan.rebaseNotices.find(
      (notice) => notice.fastTrackTaskId === 'urgent-p0-modal-trap'
    );
    expect(modalNotice).toBeDefined();
    expect(modalNotice.surfaceId).toBe('playbill-cv-modal-dialog');
    expect(modalNotice.affectedTaskIds).toEqual([
      'regular-p2-modal-polish',
      'active-wave1-playbill',
    ]);

    const printNotice = plan.rebaseNotices.find(
      (notice) => notice.fastTrackTaskId === 'urgent-p1-print-crash'
    );
    expect(printNotice).toBeDefined();
    expect(printNotice.surfaceId).toBe('print-stylesheet');
    expect(printNotice.affectedTaskIds).toEqual(['active-wave1-print']);
  });

  it('prunes merged migration rules from print-stylesheet-external-bundle and keeps active invariants on main', () => {
    const { registry } = validateLoopSurfacesFile();

    const printSurface = registry.surfaces.find((surface) => surface.id === 'print-stylesheet');
    const printInvariant = printSurface.invariants.find(
      (inv) => inv.id === 'print-stylesheet-external-bundle'
    );
    expect(printInvariant.requiredOperations).toEqual([]);
    expect(
      printInvariant.forbiddenOperations.some(
        (op) => op.action === 'edit-in-place-without-extraction'
      )
    ).toBe(false);
    expect(printInvariant.forbiddenOperations).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          file: 'src/styles.scss',
          symbol: 'styles/print',
          action: 'inline-into-initial-styles',
        }),
        expect.objectContaining({
          file: 'src/styles/print.scss',
          symbol: '@media not print',
          action: 'add-not-print-rule',
        }),
      ])
    );

    const schemaSurface = registry.surfaces.find((surface) => surface.id === 'profile-data-schema');
    const stableIdsInvariant = schemaSurface.invariants.find(
      (inv) => inv.id === 'stable-project-ids-wave-0'
    );
    expect(stableIdsInvariant.description).toContain('PR #197');

    const playbillSurface = registry.surfaces.find(
      (surface) => surface.id === 'playbill-cv-modal-dialog'
    );
    const playbillInvariant = playbillSurface.invariants.find(
      (inv) => inv.id === 'playbill-cv-edition-shell-deduplication'
    );
    expect(playbillInvariant.description).not.toContain('line 517');
    expect(playbillInvariant.description).toContain('PR #181');
    expect(playbillInvariant.description).toContain('PR #189');

    // A task modifying only src/styles/print.scss is accepted without rejection
    const plan = reconcileTasks(registry, [
      {
        id: 'print-style-polish',
        loop: 'Product Excellence',
        priority: 'P2',
        targetFiles: ['src/styles/print.scss'],
      },
    ]);
    expect(plan.rejectedProposals).toEqual([]);
    const wave1 = plan.waves.find((wave) => wave.wave === 1);
    expect(
      wave1.blocks
        .find((block) => block.surfaceId === 'print-stylesheet')
        ?.tasks.map((task) => task.id)
    ).toEqual(['print-style-polish']);
  });
});

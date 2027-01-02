#!/usr/bin/env node

/**
 * Automated PR collision graph, wave-based batch planner, architectural invariant
 * contradiction gate, recent-merge duplication detector, and fast-track lane coordinator.
 *
 * Designed to run directly in GitHub Actions with zero third-party runtime dependencies
 * (Node.js built-ins + exports from `./check-pr-overlap.mjs`).
 */

import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  calculateFileOverlap,
  comparePrMergePriority,
  detectPriorityLane,
  extractLabelNames,
  loadSurfaceConfig,
  matchesSurfacePatterns,
  normalizeFilePath,
} from './check-pr-overlap.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export const DEFAULT_LOOP_SURFACES_PATH = join(__dirname, '..', '.github', 'loop-surfaces.json');
export const DEFAULT_LOOP_WAVE_PLAN_PATH = join(__dirname, '..', '.github', 'loop-wave-plan.json');
export const BATCH_COMMENT_MARKER = '<!-- pr-batch-wave-planner -->';

export const DEFAULT_CROSS_CUTTING_MAX_FILES = 15;
export const DEFAULT_CROSS_CUTTING_MAX_SURFACES = 3;
export const DEFAULT_DUPLICATE_MIN_SHARED_FILES = 3;
export const DEFAULT_DUPLICATE_MIN_OVERLAP_RATIO = 0.4;
export const DEFAULT_RECENT_MERGED_LIMIT = 25;

export const BATCH_LABELS = Object.freeze({
  fastTrack: 'lane:fast-track',
  duplicateRecentMerge: 'duplicate:recent-merge',
  finalCrossCutting: 'wave:final-cross-cutting',
  contradictionBlocked: 'contradiction:blocked',
  blockPrefix: 'batch:block-',
});

function buildDedicatedCollisionSurfaceSet(surfaces) {
  return new Set(
    (surfaces ?? [])
      .filter((surface) => surface.collisionSurface && surface.defaultWave === 1)
      .map((surface) => surface.id)
  );
}

function buildSurfaceOrderLookup(waves) {
  const orderById = new Map();
  for (const wave of waves ?? []) {
    for (let idx = 0; idx < (wave.surfaces ?? []).length; idx += 1) {
      const surfaceId = wave.surfaces[idx];
      if (!orderById.has(surfaceId)) {
        orderById.set(surfaceId, idx);
      }
    }
  }
  return orderById;
}

function resolveDedicatedCollisionSurfaces(registry) {
  if (registry?.dedicatedCollisionSurfaces instanceof Set) {
    return registry.dedicatedCollisionSurfaces;
  }
  return buildDedicatedCollisionSurfaceSet(registry?.surfaces ?? []);
}

function resolveSurfaceOrderById(registry) {
  if (registry?.surfaceOrderById instanceof Map) {
    return registry.surfaceOrderById;
  }
  return buildSurfaceOrderLookup(registry?.waves ?? []);
}

function resolveFinalCrossCuttingWave(registry) {
  if (Number.isInteger(registry?.maxWave)) {
    return registry.maxWave;
  }
  const waveNumbers = (registry?.waves ?? [])
    .map((wave) => wave.wave)
    .filter((num) => Number.isInteger(num));
  return waveNumbers.length > 0 ? Math.max(...waveNumbers) : 4;
}

/**
 * Loads the unified `.github/loop-surfaces.json` registry so PR classification,
 * waves, collision flags, fast-track rules, and architectural invariants share
 * a single consistent contract.
 */
export function loadUnifiedSurfaceRegistry(loopSurfacesPath = DEFAULT_LOOP_SURFACES_PATH) {
  const loopConfig = loadSurfaceConfig(loopSurfacesPath);

  if (!loopConfig || !Array.isArray(loopConfig.surfaces) || !Array.isArray(loopConfig.waves)) {
    throw new Error(`Invalid loop surfaces registry at ${loopSurfacesPath}.`);
  }

  const unifiedSurfaces = new Map();

  for (const loopSurface of loopConfig.surfaces) {
    const auxiliary = Boolean(loopSurface.auxiliary);
    unifiedSurfaces.set(loopSurface.id, {
      id: loopSurface.id,
      name: loopSurface.name,
      auxiliary,
      collisionSurface: Boolean(loopSurface.collisionSurface),
      defaultWave: Number(loopSurface.defaultWave ?? 2),
      dependsOnSurfaces: [...(loopSurface.dependsOnSurfaces ?? [])],
      patterns: [...(loopSurface.filePatterns ?? loopSurface.patterns ?? [])],
      invariants: [...(loopSurface.invariants ?? [])],
      source: auxiliary ? 'auxiliary' : 'loop-surfaces',
    });
  }

  const invariants = [];
  for (const surface of unifiedSurfaces.values()) {
    for (const invariant of surface.invariants) {
      invariants.push({
        ...invariant,
        surfaceId: surface.id,
        surfaceName: surface.name,
      });
    }
  }

  const sortedWaves = [...loopConfig.waves].sort((a, b) => a.wave - b.wave);
  const surfacesList = [...unifiedSurfaces.values()];
  const dedicatedCollisionSurfaces = buildDedicatedCollisionSurfaceSet(surfacesList);
  const surfaceOrderById = buildSurfaceOrderLookup(sortedWaves);
  const maxWave = sortedWaves.length > 0 ? Math.max(...sortedWaves.map((wave) => wave.wave)) : 0;

  return {
    baseBranch: loopConfig.baseBranch,
    labels: loopConfig.labels,
    fastTrack: {
      labels: [...loopConfig.fastTrack.labels],
      branchPrefixes: [...loopConfig.fastTrack.branchPrefixes],
      priorities: [...(loopConfig.fastTrack?.priorities ?? ['P0', 'P1'])],
      bypassWaveLock: Boolean(loopConfig.fastTrack?.bypassWaveLock ?? true),
      requireManualApproval: Boolean(loopConfig.fastTrack?.requireManualApproval ?? false),
      publishRebaseNoticeTo: [...(loopConfig.fastTrack?.publishRebaseNoticeTo ?? ['P2', 'P3'])],
    },
    governance: {
      requireManualApprovalForCompliantTasks: Boolean(
        loopConfig.governance?.requireManualApprovalForCompliantTasks ?? false
      ),
      preserveLoopInternalOrdering: Boolean(
        loopConfig.governance?.preserveLoopInternalOrdering ?? true
      ),
      ciEnforcementDeferred: Boolean(loopConfig.governance?.ciEnforcementDeferred ?? false),
    },
    waves: sortedWaves,
    maxWave,
    surfaces: surfacesList,
    surfaceById: unifiedSurfaces,
    dedicatedCollisionSurfaces,
    surfaceOrderById,
    invariants,
  };
}

/**
 * Validates `.github/loop-wave-plan.json` against the 5-wave contract and surface registry.
 */
export function validateWavePlan(rawWavePlan, registry = null) {
  const errors = [];
  const batchById = new Map();
  const insightById = new Map();

  if (!rawWavePlan || typeof rawWavePlan !== 'object' || Array.isArray(rawWavePlan)) {
    return {
      ok: false,
      errors: ['Invalid wave plan: root value must be a JSON object.'],
      wavePlan: null,
      batchById,
      insightById,
    };
  }

  if (rawWavePlan.version !== 1) {
    errors.push('Invalid wave plan: "version" must be 1.');
  }

  if (rawWavePlan.$schema !== 'loop-wave-plan-v1') {
    errors.push('Invalid wave plan: "$schema" must be "loop-wave-plan-v1".');
  }

  if (!Array.isArray(rawWavePlan.waves) || rawWavePlan.waves.length === 0) {
    errors.push('Invalid wave plan: "waves" must be a non-empty array.');
    return { ok: false, errors, wavePlan: rawWavePlan, batchById, insightById };
  }

  const seenWaves = new Set();
  const orderedWaveNumbers = [];

  for (let waveIdx = 0; waveIdx < rawWavePlan.waves.length; waveIdx += 1) {
    const wave = rawWavePlan.waves[waveIdx];
    if (!wave || typeof wave !== 'object' || Array.isArray(wave)) {
      errors.push(`Invalid wave plan: "waves[${waveIdx}]" must be an object.`);
      continue;
    }

    if (!Number.isInteger(wave.wave) || wave.wave < 0) {
      errors.push(`Invalid wave plan: "waves[${waveIdx}].wave" must be a non-negative integer.`);
      continue;
    }

    if (seenWaves.has(wave.wave)) {
      errors.push(`Invalid wave plan: duplicate wave number ${wave.wave}.`);
    }
    seenWaves.add(wave.wave);
    orderedWaveNumbers.push(wave.wave);

    for (const depWave of wave.dependsOn ?? []) {
      if (!Number.isInteger(depWave) || depWave < 0 || depWave >= wave.wave) {
        errors.push(
          `Invalid wave plan: wave ${wave.wave} has invalid dependency wave ${String(depWave)}.`
        );
      } else if (!seenWaves.has(depWave)) {
        errors.push(`Invalid wave plan: wave ${wave.wave} depends on undeclared wave ${depWave}.`);
      }
    }

    if (!Array.isArray(wave.batches) || wave.batches.length === 0) {
      errors.push(`Invalid wave plan: wave ${wave.wave} must declare at least one batch.`);
      continue;
    }

    for (let batchIdx = 0; batchIdx < wave.batches.length; batchIdx += 1) {
      const batch = wave.batches[batchIdx];
      if (!batch || typeof batch !== 'object' || Array.isArray(batch)) {
        errors.push(`Invalid wave plan: wave ${wave.wave} batch[${batchIdx}] must be an object.`);
        continue;
      }

      const batchId = String(batch.id ?? '').trim();
      if (!batchId) {
        errors.push(`Invalid wave plan: wave ${wave.wave} batch[${batchIdx}].id is required.`);
        continue;
      }
      if (batchById.has(batchId)) {
        errors.push(`Invalid wave plan: duplicate batch id "${batchId}".`);
      }

      if (registry?.surfaceById) {
        for (const surfaceId of batch.surfaces ?? []) {
          if (!registry.surfaceById.has(surfaceId)) {
            errors.push(
              `Invalid wave plan: batch "${batchId}" references unknown surface "${surfaceId}".`
            );
          }
        }
      }

      if (!Array.isArray(batch.insights) || batch.insights.length === 0) {
        errors.push(`Invalid wave plan: batch "${batchId}" must include at least one insight.`);
        continue;
      }

      const batchRecord = {
        ...batch,
        id: batchId,
        wave: wave.wave,
        batchIndex: batchIdx,
        insightIds: [],
      };
      batchById.set(batchId, batchRecord);

      for (let insIdx = 0; insIdx < batch.insights.length; insIdx += 1) {
        const insight = batch.insights[insIdx];
        const insightId = String(insight?.id ?? '').trim();
        if (!insightId) {
          errors.push(
            `Invalid wave plan: batch "${batchId}" insight[${insIdx}].id must be a non-empty string.`
          );
          continue;
        }
        if (insightById.has(insightId)) {
          errors.push(`Invalid wave plan: duplicate insight id "${insightId}".`);
        }
        batchRecord.insightIds.push(insightId);
        insightById.set(insightId, {
          ...insight,
          id: insightId,
          wave: wave.wave,
          batchId,
          batchIndex: batchIdx,
          insightIndex: insIdx,
        });
      }
    }
  }

  for (let i = 0; i < orderedWaveNumbers.length; i += 1) {
    if (orderedWaveNumbers[i] !== i) {
      errors.push(
        `Invalid wave plan: waves must be ordered sequentially from 0 (expected ${i}, got ${orderedWaveNumbers[i]}).`
      );
      break;
    }
  }

  if (registry?.waves) {
    const registryWaveNumbers = registry.waves.map((wave) => wave.wave);
    if (
      registryWaveNumbers.length !== orderedWaveNumbers.length ||
      registryWaveNumbers.some((waveNum, idx) => waveNum !== orderedWaveNumbers[idx])
    ) {
      errors.push(
        `Invalid wave plan: wave numbers [${orderedWaveNumbers.join(', ')}] do not match registry waves [${registryWaveNumbers.join(', ')}].`
      );
    }
  }

  // Validate batch dependencies, insight dependencies, and deduplication targets
  for (const batch of batchById.values()) {
    for (const depBatchId of batch.dependsOnBatches ?? []) {
      const depBatch = batchById.get(depBatchId);
      if (!depBatch) {
        errors.push(
          `Invalid wave plan: batch "${batch.id}" depends on unknown batch "${depBatchId}".`
        );
      } else if (
        depBatch.wave > batch.wave ||
        (depBatch.wave === batch.wave && depBatch.batchIndex >= batch.batchIndex)
      ) {
        errors.push(
          `Invalid wave plan: batch "${batch.id}" (wave ${batch.wave}) cannot depend on later or self batch "${depBatchId}" (wave ${depBatch.wave}).`
        );
      }
    }
  }

  for (const insight of insightById.values()) {
    if (insight.deduplicatedInto) {
      const lead = insightById.get(insight.deduplicatedInto);
      if (!lead) {
        errors.push(
          `Invalid wave plan: insight "${insight.id}" references unknown deduplicatedInto target "${insight.deduplicatedInto}".`
        );
      } else if (lead.batchId !== insight.batchId) {
        errors.push(
          `Invalid wave plan: deduplicated insight "${insight.id}" must belong to the same batch as "${lead.id}".`
        );
      }
    }

    for (const depInsightId of insight.dependsOn ?? []) {
      const depInsight = insightById.get(depInsightId);
      if (!depInsight) {
        errors.push(
          `Invalid wave plan: insight "${insight.id}" depends on unknown insight "${depInsightId}".`
        );
      } else if (
        depInsight.wave > insight.wave ||
        (depInsight.wave === insight.wave && depInsight.batchIndex > insight.batchIndex) ||
        (depInsight.batchId === insight.batchId && depInsight.insightIndex >= insight.insightIndex)
      ) {
        errors.push(
          `Invalid wave plan: insight "${insight.id}" cannot depend on later or self insight "${depInsightId}".`
        );
      }
    }
  }

  if (
    Number.isInteger(rawWavePlan.totalInsights) &&
    insightById.size !== rawWavePlan.totalInsights
  ) {
    errors.push(
      `Invalid wave plan: expected totalInsights=${rawWavePlan.totalInsights}, found ${insightById.size}.`
    );
  }

  return {
    ok: errors.length === 0,
    errors,
    wavePlan: rawWavePlan,
    batchById,
    insightById,
  };
}

/**
 * Loads and validates `.github/loop-wave-plan.json` from disk.
 */
export function loadWavePlan(wavePlanPath = DEFAULT_LOOP_WAVE_PLAN_PATH, registry = null) {
  const raw = JSON.parse(readFileSync(wavePlanPath, 'utf8'));
  const result = validateWavePlan(raw, registry);
  if (!result.ok) {
    throw new Error(`Invalid wave plan at ${wavePlanPath}: ${result.errors.join(' ')}`);
  }
  return result;
}

/**
 * Normalizes file metadata from either string lists, GitHub API file objects, or fixture objects.
 */
function extractFileEntries(pr) {
  const byFilename = new Map();

  const registerEntry = (entry) => {
    if (typeof entry === 'string') {
      const filename = normalizeFilePath(entry);
      if (!filename) return;
      if (!byFilename.has(filename)) {
        byFilename.set(filename, {
          filename,
          previousFilename: null,
          status: 'modified',
          patch: '',
        });
      }
      return;
    }

    if (!entry || typeof entry !== 'object') return;
    const filename = normalizeFilePath(entry.filename ?? entry.path ?? '');
    if (!filename) return;
    const previousFilename = entry.previous_filename
      ? normalizeFilePath(entry.previous_filename)
      : entry.previousFilename
        ? normalizeFilePath(entry.previousFilename)
        : null;
    const status = String(entry.status ?? (previousFilename ? 'renamed' : 'modified')).trim();
    const patch = typeof entry.patch === 'string' ? entry.patch : '';

    const existing = byFilename.get(filename);
    byFilename.set(filename, {
      filename,
      previousFilename: previousFilename ?? existing?.previousFilename ?? null,
      status: status || existing?.status || 'modified',
      patch: patch || existing?.patch || '',
    });
  };

  for (const item of pr?.files ?? []) {
    registerEntry(item);
  }
  for (const item of pr?.fileDetails ?? []) {
    registerEntry(item);
  }

  if (pr?.patches && typeof pr.patches === 'object' && !Array.isArray(pr.patches)) {
    for (const [rawPath, patch] of Object.entries(pr.patches)) {
      const filename = normalizeFilePath(rawPath);
      if (!filename) continue;
      const existing = byFilename.get(filename) ?? {
        filename,
        previousFilename: null,
        status: 'modified',
        patch: '',
      };
      byFilename.set(filename, {
        ...existing,
        patch: typeof patch === 'string' ? patch : existing.patch,
      });
    }
  }

  const fileEntries = [...byFilename.values()].sort((a, b) => a.filename.localeCompare(b.filename));
  const allFilePaths = new Set();
  for (const entry of fileEntries) {
    allFilePaths.add(entry.filename);
    if (entry.previousFilename) {
      allFilePaths.add(entry.previousFilename);
    }
  }

  return {
    fileEntries,
    files: [...allFilePaths].sort(),
    effectiveFileCount: fileEntries.length,
  };
}

/**
 * Classifies a list of file paths against the unified surface registry,
 * returning matched surfaces along with the count of matched files per surface.
 */
export function classifyUnifiedSurfaces(files, registry) {
  const normalizedFiles = [...new Set((files ?? []).map(normalizeFilePath).filter(Boolean))];
  const matches = [];

  for (const surface of registry.surfaces) {
    const matchedFiles = normalizedFiles.filter((filePath) =>
      matchesSurfacePatterns(filePath, surface.patterns)
    );
    if (matchedFiles.length > 0) {
      matches.push({
        id: surface.id,
        name: surface.name,
        auxiliary: Boolean(surface.auxiliary),
        collisionSurface: surface.collisionSurface,
        defaultWave: surface.defaultWave,
        source: surface.source,
        matchedFiles,
        matchCount: matchedFiles.length,
      });
    }
  }

  return matches.sort((a, b) => a.id.localeCompare(b.id));
}

function selectPrimarySurface(surfaceMatches) {
  if (!surfaceMatches || surfaceMatches.length === 0) {
    return null;
  }

  const sorted = [...surfaceMatches].sort((a, b) => {
    if (a.collisionSurface !== b.collisionSurface) {
      return a.collisionSurface ? -1 : 1;
    }
    if (a.defaultWave !== b.defaultWave) {
      return a.defaultWave - b.defaultWave;
    }
    if (b.matchCount !== a.matchCount) {
      return b.matchCount - a.matchCount;
    }
    return a.id.localeCompare(b.id);
  });

  return sorted[0];
}

export function normalizePullRequestForPlanning(pr, registry) {
  const { fileEntries, files, effectiveFileCount } = extractFileEntries(pr);
  const labels = extractLabelNames(pr?.labels);
  const headRef = String(pr?.headRef ?? pr?.head?.ref ?? '').trim();
  const baseRef = String(pr?.baseRef ?? pr?.base?.ref ?? registry.baseBranch).trim();
  const surfaceMatches = classifyUnifiedSurfaces(files, registry);
  const surfaces = surfaceMatches.map((item) => item.id);
  const primarySurface = selectPrimarySurface(surfaceMatches);
  const priority = detectPriorityLane({ labels, headRef }, registry);

  const explicitInsightIds = [
    ...(Array.isArray(pr?.insightIds) ? pr.insightIds : []),
    ...(typeof pr?.insightId === 'string' && pr.insightId.trim() ? [pr.insightId.trim()] : []),
    ...labels
      .filter((label) => label.toLowerCase().startsWith('insight:'))
      .map((label) => label.slice('insight:'.length).trim())
      .filter(Boolean),
  ];
  const batchId =
    typeof pr?.batchId === 'string' && pr.batchId.trim()
      ? pr.batchId.trim()
      : (labels
          .find((label) => label.toLowerCase().startsWith('batch:wave-'))
          ?.slice('batch:'.length)
          .trim() ?? null);

  return {
    number: Number(pr.number),
    title: String(pr.title ?? '').trim(),
    url: String(pr.url ?? pr.html_url ?? '').trim(),
    headRef,
    baseRef,
    createdAt: String(pr.createdAt ?? pr.created_at ?? '').trim(),
    mergedAt: String(pr.mergedAt ?? pr.merged_at ?? '').trim(),
    labels,
    files,
    fileEntries,
    fileCount: effectiveFileCount,
    edits: Array.isArray(pr?.edits) ? pr.edits : [],
    insightIds: [...new Set(explicitInsightIds)],
    batchId,
    surfaceMatches,
    surfaces,
    primarySurface,
    priority,
  };
}

/**
 * Builds the undirected collision graph between all open PRs targeting `baseBranch`.
 */
export function buildCollisionGraph(openPrInputs, registry) {
  const nodes = (openPrInputs ?? [])
    .map((pr) => normalizePullRequestForPlanning(pr, registry))
    .filter((pr) => pr.baseRef === registry.baseBranch)
    .sort((a, b) => a.number - b.number);

  const edges = [];
  const adjacency = new Map(nodes.map((node) => [node.number, []]));

  for (let i = 0; i < nodes.length; i += 1) {
    for (let j = i + 1; j < nodes.length; j += 1) {
      const prA = nodes[i];
      const prB = nodes[j];
      const overlap = calculateFileOverlap(prA.files, prB.files);
      const surfaceSetA = new Set(prA.surfaces);
      const sharedSurfaces = prB.surfaces.filter((id) => surfaceSetA.has(id));

      if (overlap.sharedCount > 0 || sharedSurfaces.length > 0) {
        const edge = {
          source: prA.number,
          target: prB.number,
          sharedFiles: overlap.sharedFiles,
          sharedFileCount: overlap.sharedCount,
          sharedSurfaces,
          directFileCollision: overlap.sharedCount > 0,
        };
        edges.push(edge);
        adjacency.get(prA.number).push(edge);
        adjacency.get(prB.number).push(edge);
      }
    }
  }

  const directCollisionPrNumbers = new Set();
  for (const edge of edges) {
    if (edge.directFileCollision) {
      directCollisionPrNumbers.add(edge.source);
      directCollisionPrNumbers.add(edge.target);
    }
  }

  return {
    nodes,
    nodeByNumber: new Map(nodes.map((node) => [node.number, node])),
    edges,
    adjacency,
    stats: {
      openPrCount: nodes.length,
      totalPairs: (nodes.length * (nodes.length - 1)) / 2,
      collidingPairs: edges.filter((edge) => edge.directFileCollision).length,
      collidingPrCount: directCollisionPrNumbers.size,
    },
  };
}

/**
 * Detects overlaps between open PRs and recently merged PRs on `main`,
 * marking heavily overlapping open PRs as candidates for trimming or closing.
 */
export function detectRecentMergeDuplicates(
  openPrNodes,
  recentMergedInputs,
  registry,
  options = {}
) {
  const minSharedFiles = options.minSharedFiles ?? DEFAULT_DUPLICATE_MIN_SHARED_FILES;
  const minOverlapRatio = options.minOverlapRatio ?? DEFAULT_DUPLICATE_MIN_OVERLAP_RATIO;

  const mergedPrs = (recentMergedInputs ?? [])
    .map((pr) => normalizePullRequestForPlanning(pr, registry))
    .filter((pr) => pr.baseRef === registry.baseBranch && pr.files.length > 0);

  const candidates = [];

  for (const openPr of openPrNodes) {
    const matches = [];

    for (const mergedPr of mergedPrs) {
      if (mergedPr.number === openPr.number) continue;
      const overlap = calculateFileOverlap(openPr.files, mergedPr.files);
      const ratio = openPr.fileCount > 0 ? overlap.sharedCount / openPr.fileCount : 0;

      if (
        overlap.sharedCount >= minSharedFiles ||
        (overlap.sharedCount >= 2 && ratio >= minOverlapRatio)
      ) {
        matches.push({
          mergedPrNumber: mergedPr.number,
          mergedPrTitle: mergedPr.title,
          mergedPrUrl: mergedPr.url,
          mergedAt: mergedPr.mergedAt,
          sharedFiles: overlap.sharedFiles,
          sharedCount: overlap.sharedCount,
          overlapPercentage: overlap.overlapPercentage,
        });
      }
    }

    if (matches.length > 0) {
      matches.sort(
        (a, b) => b.sharedCount - a.sharedCount || b.overlapPercentage - a.overlapPercentage
      );
      const topMatch = matches[0];
      const recommendedAction =
        topMatch.overlapPercentage >= 80 ? 'close-duplicate' : 'trim-or-close';

      candidates.push({
        prNumber: openPr.number,
        prTitle: openPr.title,
        prUrl: openPr.url,
        surfaces: openPr.surfaces,
        primarySurfaceId: openPr.primarySurface?.id ?? null,
        recommendedAction,
        label: BATCH_LABELS.duplicateRecentMerge,
        mergedMatches: matches,
        topMergedPrNumber: topMatch.mergedPrNumber,
        sharedFiles: topMatch.sharedFiles,
        sharedCount: topMatch.sharedCount,
        overlapPercentage: topMatch.overlapPercentage,
        reason: `PR #${openPr.number} comparte ${topMatch.sharedCount} archivo(s) (${topMatch.overlapPercentage.toFixed(1)}%) con el PR #${topMatch.mergedPrNumber} recientemente fusionado en ${registry.baseBranch}. Candidato a ${recommendedAction === 'close-duplicate' ? 'cierre por duplicación' : 'recorte o cierre por duplicación'}.`,
      });
    }
  }

  return candidates.sort((a, b) => b.sharedCount - a.sharedCount || a.prNumber - b.prNumber);
}

function getPatchAddedLines(patch) {
  if (!patch) return [];
  return String(patch)
    .split('\n')
    .filter((line) => line.startsWith('+') && !line.startsWith('+++'))
    .map((line) => line.slice(1));
}

function getPatchRemovedLines(patch) {
  if (!patch) return [];
  return String(patch)
    .split('\n')
    .filter((line) => line.startsWith('-') && !line.startsWith('---'))
    .map((line) => line.slice(1));
}

function findFileEntry(pr, targetPath) {
  const normalized = normalizeFilePath(targetPath);
  return (
    pr.fileEntries.find(
      (entry) => entry.filename === normalized || entry.previousFilename === normalized
    ) ?? null
  );
}

function prExtractsPrintStylesheet(pr) {
  const hasStructuredExtraction = pr.edits.some(
    (edit) =>
      (normalizeFilePath(edit.file) === 'angular.json' && edit.action === 'extract-bundle') ||
      (normalizeFilePath(edit.file) === 'src/styles.scss' &&
        edit.action === 'remove' &&
        String(edit.symbol ?? '').includes('styles/print'))
  );
  if (hasStructuredExtraction) return true;

  const printScssEntry = findFileEntry(pr, 'src/styles/print.scss');
  const underscorePrintEntry = findFileEntry(pr, 'src/styles/_print.scss');
  const stylesScssEntry = findFileEntry(pr, 'src/styles.scss');
  const angularJsonEntry = findFileEntry(pr, 'angular.json');
  const indexHtmlEntry = findFileEntry(pr, 'src/index.html');

  const renamedPrintFile =
    (printScssEntry?.previousFilename === 'src/styles/_print.scss' &&
      printScssEntry?.status === 'renamed') ||
    (underscorePrintEntry?.status === 'removed' && Boolean(printScssEntry));

  const removedPrintUse =
    stylesScssEntry &&
    getPatchRemovedLines(stylesScssEntry.patch).some((line) =>
      /@use\s+['"]styles\/print['"]/.test(line)
    );

  const addedMediaPrint =
    indexHtmlEntry &&
    getPatchAddedLines(indexHtmlEntry.patch).some((line) => /media\s*=\s*['"]print['"]/.test(line));

  const addedInjectFalsePrint =
    angularJsonEntry &&
    getPatchAddedLines(angularJsonEntry.patch).some(
      (line) => /print\.scss/.test(line) || /"inject"\s*:\s*false/.test(line)
    );

  if (renamedPrintFile && (removedPrintUse || addedMediaPrint || addedInjectFalsePrint)) {
    return true;
  }

  if (removedPrintUse && (addedMediaPrint || addedInjectFalsePrint)) {
    return true;
  }

  return false;
}

function prAddsNotPrintRuleInPrintStylesheet(pr) {
  const hasStructuredInPlaceEdit = pr.edits.some(
    (edit) =>
      normalizeFilePath(edit.file) === 'src/styles/_print.scss' &&
      edit.action === 'edit-in-place-without-extraction'
  );

  const underscorePrintEntry = findFileEntry(pr, 'src/styles/_print.scss');
  const printScssEntry = findFileEntry(pr, 'src/styles/print.scss');

  const printPatchLines = [
    ...getPatchAddedLines(underscorePrintEntry?.patch),
    ...getPatchAddedLines(printScssEntry?.patch),
  ];

  const addsNotPrintMedia = printPatchLines.some((line) => /@media\s+not\s+print\b/i.test(line));
  const addsPrintOnlyInPrintFile = printPatchLines.some((line) => /\.print-only\b/.test(line));

  const editsUnderscorePrintInPlace =
    Boolean(underscorePrintEntry) &&
    underscorePrintEntry.status !== 'removed' &&
    underscorePrintEntry.status !== 'renamed' &&
    !prExtractsPrintStylesheet(pr);

  return (
    hasStructuredInPlaceEdit ||
    (editsUnderscorePrintInPlace && (addsNotPrintMedia || addsPrintOnlyInPrintFile)) ||
    (addsNotPrintMedia && addsPrintOnlyInPrintFile)
  );
}

function prReconcilesPrintOnlyInGlobalStyles(pr) {
  const hasStructuredReconcile = pr.edits.some(
    (edit) =>
      normalizeFilePath(edit.file) === 'src/styles.scss' &&
      String(edit.symbol ?? '').includes('.print-only') &&
      edit.action === 'add'
  );
  if (hasStructuredReconcile) return true;

  const stylesScssEntry = findFileEntry(pr, 'src/styles.scss');
  if (!stylesScssEntry) return false;

  const addedLines = getPatchAddedLines(stylesScssEntry.patch);
  return addedLines.some((line) => /\.print-only\b/.test(line));
}

function prViolatesReelIndexDesktopCinemaGate(pr) {
  const hasStructuredViolation = (pr.edits ?? []).some(
    (edit) =>
      normalizeFilePath(edit.file) === 'src/app/app.html' &&
      edit.action === 'wrap-in-desktop-cinema-defer'
  );
  if (hasStructuredViolation) {
    return true;
  }

  const appHtmlEntry = findFileEntry(pr, 'src/app/app.html');
  if (!appHtmlEntry?.patch) {
    return false;
  }

  const patch = String(appHtmlEntry.patch);
  const addedLines = getPatchAddedLines(patch).join('\n');
  if (!addedLines) {
    return false;
  }

  const touchesReelIndex =
    /<app-reel-index\b|#reelIndexDeferModal\b|\breelIndexDeferModal\b|\bisReelIndexOpen\s*\(\s*\)/.test(
      patch
    );
  const addsDesktopCinemaDefer = /@defer\s*\([^)]*\bisDesktopCinema\s*\(\s*\)[^)]*\)/.test(
    addedLines
  );
  if (addsDesktopCinemaDefer && touchesReelIndex) {
    return true;
  }

  const addsDesktopCinemaIf = /@if\s*\(\s*isDesktopCinema\s*\(\s*\)\s*\)/.test(addedLines);
  const addsReelIndexInSameDiff =
    /<app-reel-index\b|#reelIndexDeferModal\b|\breelIndexDeferModal\b|@defer\s*\(\s*when\s+isReelIndexOpen\s*\(\s*\)\s*\)/.test(
      addedLines
    );
  return addsDesktopCinemaIf && addsReelIndexInSameDiff;
}

/**
 * Evaluates architectural invariants and forbidden operations from `.github/loop-surfaces.json`
 * (and optional declarative wave/batch ordering from `.github/loop-wave-plan.json`)
 * across all open PRs, returning blocking contradictions with actionable remediation steps.
 */
export function evaluateContradictionGate(openPrNodes, registry, wavePlan = null) {
  const contradictions = [];

  // 1. Cross-PR Print Stylesheet contradiction: media="print" extraction vs @media not print .print-only in _print.scss
  const printExtractors = openPrNodes.filter(prExtractsPrintStylesheet);
  const printInPlaceNotPrintEditors = openPrNodes.filter(prAddsNotPrintRuleInPrintStylesheet);

  if (printExtractors.length > 0 && printInPlaceNotPrintEditors.length > 0) {
    const hasGlobalPrintOnlyReconciliation =
      printExtractors.some(prReconcilesPrintOnlyInGlobalStyles) ||
      printInPlaceNotPrintEditors.some(prReconcilesPrintOnlyInGlobalStyles);

    for (const extractor of printExtractors) {
      for (const inPlaceEditor of printInPlaceNotPrintEditors) {
        if (extractor.number === inPlaceEditor.number) continue;
        if (
          hasGlobalPrintOnlyReconciliation &&
          !prAddsNotPrintRuleInPrintStylesheet({
            ...inPlaceEditor,
            edits: [],
            fileEntries: inPlaceEditor.fileEntries.map((entry) =>
              entry.filename === 'src/styles/_print.scss'
                ? { ...entry, patch: entry.patch.replace(/@media\s+not\s+print/gi, '') }
                : entry
            ),
          })
        ) {
          continue;
        }

        // Only pass if .print-only is reconciled in src/styles.scss AND no @media not print remains in _print.scss
        const inPlaceAddsNotPrint = getPatchAddedLines(
          findFileEntry(inPlaceEditor, 'src/styles/_print.scss')?.patch
        ).some((line) => /@media\s+not\s+print/i.test(line));
        const isReconciled = hasGlobalPrintOnlyReconciliation && !inPlaceAddsNotPrint;
        if (isReconciled) continue;

        contradictions.push({
          id: `print-stylesheet-contradiction-${extractor.number}-${inPlaceEditor.number}`,
          invariantId: 'print-stylesheet-external-bundle',
          surfaceId: 'print-stylesheet',
          severity: 'blocking',
          involvedPrs: [extractor.number, inPlaceEditor.number].sort((a, b) => a - b),
          extractorPr: extractor.number,
          conflictingPr: inPlaceEditor.number,
          summary: `Contradicción de invariante en Print Stylesheet entre #${extractor.number} y #${inPlaceEditor.number}: #${extractor.number} extrae \`src/styles/_print.scss\` a una hoja externa \`media="print"\`, mientras #${inPlaceEditor.number} añade reglas \`@media not print\` para \`.print-only\` dentro de \`src/styles/_print.scss\`.`,
          remediation:
            'Reconciliar ambos PRs antes de fusionar: mantener `.print-only` (oculta en pantalla) en `src/styles.scss` y dejar únicamente las reglas `@media print` en la hoja externa `media="print"` (`src/styles/print.scss`).',
        });
      }
    }
  }

  // 2. Per-PR forbiddenOperations from .github/loop-surfaces.json
  for (const pr of openPrNodes) {
    // 2a. PrintDossierChromeComponent added eagerly in src/app/app.html
    const appHtmlEntry = findFileEntry(pr, 'src/app/app.html');
    const appHtmlAdded = getPatchAddedLines(appHtmlEntry?.patch).join('\n');
    const addsPrintChromeViaPatch =
      /PrintDossierChromeComponent|<app-print-dossier-chrome\b/.test(appHtmlAdded) &&
      !/@defer\b/.test(appHtmlAdded);
    const addsPrintChromeViaEdit = pr.edits.some(
      (edit) =>
        normalizeFilePath(edit.file) === 'src/app/app.html' &&
        edit.symbol === 'PrintDossierChromeComponent' &&
        edit.action === 'add' &&
        edit.increasesInitialBundle !== false
    );

    if (addsPrintChromeViaPatch || addsPrintChromeViaEdit) {
      contradictions.push({
        id: `print-dossier-chrome-app-html-${pr.number}`,
        invariantId: 'print-stylesheet-external-bundle',
        surfaceId: 'print-stylesheet',
        severity: 'blocking',
        involvedPrs: [pr.number],
        summary: `PR #${pr.number} viola el invariante \`print-stylesheet-external-bundle\` al añadir \`PrintDossierChromeComponent\` en \`src/app/app.html\` aumentando el bundle inicial.`,
        remediation:
          'Mantener `PrintDossierChromeComponent` fuera del bundle inicial en `src/app/app.html` (o cargarlo únicamente en un bloque `@defer`).',
      });
    }

    // 2b. cinema-stage inlined into src/styles.scss
    const stylesScssEntry = findFileEntry(pr, 'src/styles.scss');
    const stylesScssAdded = getPatchAddedLines(stylesScssEntry?.patch).join('\n');
    const inlinesCinemaStage =
      /@use\s+['"]styles\/cinema-stage['"]/.test(stylesScssAdded) ||
      pr.edits.some(
        (edit) =>
          normalizeFilePath(edit.file) === 'src/styles.scss' &&
          edit.symbol === 'styles/cinema-stage' &&
          edit.action === 'inline-into-initial-styles'
      );

    if (inlinesCinemaStage) {
      contradictions.push({
        id: `cinema-stage-inline-${pr.number}`,
        invariantId: 'cinema-stage-external-bundle',
        surfaceId: 'cinema-mode',
        severity: 'blocking',
        involvedPrs: [pr.number],
        summary: `PR #${pr.number} viola el invariante \`cinema-stage-external-bundle\` al importar \`styles/cinema-stage\` dentro de \`src/styles.scss\`.`,
        remediation:
          'Mantener `src/styles/cinema-stage.scss` como hoja externa bajo demanda (`inject: false` en `angular.json`) fuera de `src/styles.scss`.',
      });
    }

    // 2c. Positional proj-00N introduced in src/assets/data/profile.synced.json
    const syncedProfileEntry = findFileEntry(pr, 'src/assets/data/profile.synced.json');
    const syncedProfileAdded = getPatchAddedLines(syncedProfileEntry?.patch).join('\n');
    const addsPositionalProjId =
      /"proj-\d{3}"/.test(syncedProfileAdded) ||
      pr.edits.some(
        (edit) =>
          normalizeFilePath(edit.file) === 'src/assets/data/profile.synced.json' &&
          edit.symbol === 'relatedProjectIds' &&
          edit.action === 'introduce-positional-proj-id'
      );

    if (addsPositionalProjId) {
      contradictions.push({
        id: `positional-proj-id-${pr.number}`,
        invariantId: 'stable-project-ids-wave-0',
        surfaceId: 'profile-data-schema',
        severity: 'blocking',
        involvedPrs: [pr.number],
        summary: `PR #${pr.number} viola el invariante \`stable-project-ids-wave-0\` al introducir identificadores posicionales \`proj-00N\` en \`src/assets/data/profile.synced.json\`.`,
        remediation:
          'Usar slugs estables de proyecto en `relatedProjectIds` conforme a la migración de Ola 0.',
      });
    }

    // 2d. Generic hoist-to-initial-bundle forbidden operations declared in structured edits
    for (const invariant of registry.invariants) {
      for (const forbidden of invariant.forbiddenOperations ?? []) {
        if (forbidden.action !== 'hoist-to-initial-bundle') continue;
        const matchedEdit = pr.edits.find(
          (edit) =>
            normalizeFilePath(edit.file) === normalizeFilePath(forbidden.file) &&
            edit.action === 'hoist-to-initial-bundle' &&
            (!forbidden.symbol || edit.symbol === forbidden.symbol) &&
            (forbidden.condition !== 'increasesInitialBundle' ||
              Boolean(edit.increasesInitialBundle))
        );
        if (matchedEdit) {
          contradictions.push({
            id: `hoist-${invariant.id}-${pr.number}`,
            invariantId: invariant.id,
            surfaceId: invariant.surfaceId,
            severity: 'blocking',
            involvedPrs: [pr.number],
            summary: `PR #${pr.number} viola el invariante \`${invariant.id}\`: ${forbidden.reason ?? invariant.description}`,
            remediation: invariant.enforcedDirection,
          });
        }
      }
    }

    // 2e. Reel Index gating invariant in src/app/app.html
    if (prViolatesReelIndexDesktopCinemaGate(pr)) {
      contradictions.push({
        id: `reel-index-desktop-cinema-defer-${pr.number}`,
        invariantId: 'reel-index-defer-outside-desktop-cinema',
        surfaceId: 'reel-index',
        severity: 'blocking',
        involvedPrs: [pr.number],
        summary: `PR #${pr.number} viola el invariante \`reel-index-defer-outside-desktop-cinema\` al envolver Reel Index (\`app-reel-index\` o \`#reelIndexDeferModal\`) dentro de \`@defer (when isDesktopCinema())\` o \`@if (isDesktopCinema())\` en \`src/app/app.html\`.`,
        remediation:
          'Mantener `<app-reel-index>` y `#reelIndexDeferModal` bajo `@defer (when isReelIndexOpen())` fuera de `@if (isDesktopCinema())` para garantizar acceso desde Classic Mode y móvil.',
      });
    }
  }

  // 3. Validate declarative wave/batch plan integrity and PR serial/deduplication order
  if (wavePlan) {
    const rawPlan = wavePlan.wavePlan ?? wavePlan;
    const validated = validateWavePlan(rawPlan, registry);

    if (!validated.ok) {
      contradictions.push({
        id: 'wave-plan-schema-order-invalid',
        invariantId: 'wave-plan-order-contract',
        surfaceId: 'workflows',
        severity: 'blocking',
        involvedPrs: openPrNodes.map((pr) => pr.number),
        summary: `El manifiesto de olas y lotes contiene errores de orden o contrato: ${validated.errors.join(' ')}`,
        remediation:
          'Corregir el orden secuencial de olas (0 a 4), dependencias de lotes y dependencias seriales en `.github/loop-wave-plan.json`.',
      });
    } else {
      const openByInsightId = new Map();
      const openByBatchId = new Map();

      for (const pr of openPrNodes) {
        for (const insightId of pr.insightIds ?? []) {
          openByInsightId.set(insightId, pr);
          const meta = validated.insightById.get(insightId);
          if (meta) {
            openByBatchId.set(meta.batchId, pr);
          }
        }
        if (pr.batchId && validated.batchById.has(pr.batchId)) {
          openByBatchId.set(pr.batchId, pr);
        }
      }

      for (const pr of openPrNodes) {
        for (const insightId of pr.insightIds ?? []) {
          const meta = validated.insightById.get(insightId);
          if (!meta) continue;

          // Flag standalone PR for a deduplicated insight when its lead insight is not in the same PR
          if (meta.deduplicatedInto && !(pr.insightIds ?? []).includes(meta.deduplicatedInto)) {
            contradictions.push({
              id: `wave-plan-deduplicated-${insightId}-${pr.number}`,
              invariantId: 'wave-plan-order-contract',
              surfaceId: pr.primarySurface?.id ?? 'workflows',
              severity: 'blocking',
              involvedPrs: [pr.number],
              summary: `PR #${pr.number} abre el insight deduplicado \`${insightId}\` por separado; el plan de olas lo consolida dentro de \`${meta.deduplicatedInto}\` en el lote \`${meta.batchId}\`.`,
              remediation: `Consolidar \`${insightId}\` dentro del lote \`${meta.batchId}\` junto con \`${meta.deduplicatedInto}\` antes de abrir rama independiente.`,
            });
          }

          // Flag serial insight dependency when prerequisite insight is still open in another PR
          for (const depInsightId of meta.dependsOn ?? []) {
            const depPr = openByInsightId.get(depInsightId);
            if (depPr && depPr.number !== pr.number) {
              contradictions.push({
                id: `wave-plan-serial-insight-${insightId}-after-${depInsightId}-${pr.number}`,
                invariantId: 'wave-plan-order-contract',
                surfaceId: pr.primarySurface?.id ?? 'workflows',
                severity: 'blocking',
                involvedPrs: [pr.number],
                summary: `PR #${pr.number} (\`${insightId}\`, Ola ${meta.wave}) viola el orden serial declarado porque su prerrequisito \`${depInsightId}\` sigue abierto en #${depPr.number}.`,
                remediation: `Fusionar primero #${depPr.number} (\`${depInsightId}\`) y rebasear #${pr.number} (\`${insightId}\`) sobre \`${registry.baseBranch}\`.`,
              });
            }
          }
        }

        const prBatchIds = new Set(
          [
            pr.batchId,
            ...(pr.insightIds ?? []).map((id) => validated.insightById.get(id)?.batchId),
          ].filter(Boolean)
        );
        for (const batchId of prBatchIds) {
          const batchMeta = validated.batchById.get(batchId);
          if (!batchMeta) continue;
          for (const depBatchId of batchMeta.dependsOnBatches ?? []) {
            const depPr = openByBatchId.get(depBatchId);
            if (depPr && depPr.number !== pr.number) {
              contradictions.push({
                id: `wave-plan-batch-order-${batchId}-after-${depBatchId}-${pr.number}`,
                invariantId: 'wave-plan-order-contract',
                surfaceId: pr.primarySurface?.id ?? 'workflows',
                severity: 'blocking',
                involvedPrs: [pr.number],
                summary: `PR #${pr.number} (lote \`${batchId}\`, Ola ${batchMeta.wave}) viola el orden de lotes declarado porque el lote prerrequisito \`${depBatchId}\` sigue abierto en #${depPr.number}.`,
                remediation: `Fusionar primero el lote \`${depBatchId}\` (#${depPr.number}) antes de avanzar el lote \`${batchId}\`.`,
              });
            }
          }
        }
      }
    }
  }

  return contradictions;
}

function buildBlockTitle(surfaceIds, isCrossCutting = false, registry = null) {
  if (isCrossCutting) {
    return 'Cross-Cutting / High Blast Radius (Final Exclusive Wave)';
  }
  const hasAppShell =
    surfaceIds.includes('app-shell') || surfaceIds.includes('app-shell-navigation-theme');
  const hasCinema = surfaceIds.includes('cinema-mode');
  if (hasAppShell && hasCinema) {
    return 'App Shell & Cinema Mode';
  }

  const labels = surfaceIds
    .map((id) => registry?.surfaceById?.get(id)?.name ?? null)
    .filter(Boolean);
  if (labels.length > 0) {
    return [...new Set(labels)].join(' & ');
  }
  return surfaceIds.join(' & ') || 'Functional Collision Block';
}

function computeBlockSortKey(block, registry = null) {
  if (block.isFinalCrossCutting) {
    return [99, 99, block.id];
  }
  const wave = block.wave ?? 2;
  const surfaceOrderById = resolveSurfaceOrderById(registry);
  const primaryOrder =
    block.primarySurfaceId && surfaceOrderById.has(block.primarySurfaceId)
      ? surfaceOrderById.get(block.primarySurfaceId)
      : 50;
  return [wave, primaryOrder, block.id];
}

function compareBlockSortKeys(a, b, registry = null) {
  const keyA = computeBlockSortKey(a, registry);
  const keyB = computeBlockSortKey(b, registry);
  if (keyA[0] !== keyB[0]) return keyA[0] - keyB[0];
  if (keyA[1] !== keyB[1]) return keyA[1] - keyB[1];
  return String(keyA[2]).localeCompare(String(keyB[2]));
}

/**
 * Groups open PRs into deterministic wave-ordered drain blocks, evaluates architectural
 * contradictions, detects recent-merge duplications, isolates cross-cutting PRs into
 * the final exclusive wave, and exempts fast-track PRs without manual approval.
 */
export function planPrBatches({
  openPrs = [],
  recentMergedPrs = [],
  registry,
  wavePlan = null,
  options = {},
}) {
  const maxCrossCuttingFiles = options.maxCrossCuttingFiles ?? DEFAULT_CROSS_CUTTING_MAX_FILES;
  const maxCrossCuttingSurfaces =
    options.maxCrossCuttingSurfaces ?? DEFAULT_CROSS_CUTTING_MAX_SURFACES;

  const graph = buildCollisionGraph(openPrs, registry);
  const allNodes = graph.nodes;

  // 1. Separate fast-track PRs (exempt from batching locks, no manual approval required)
  const fastTrackPrs = [];
  const standardPrs = [];

  for (const pr of allNodes) {
    if (pr.priority.isFastTrack && registry.fastTrack.bypassWaveLock) {
      fastTrackPrs.push(pr);
    } else {
      standardPrs.push(pr);
    }
  }

  // Generate rebase notices for lower-priority PRs colliding with fast-track PRs
  const rebaseNotices = [];
  for (const urgentPr of fastTrackPrs) {
    const edges = graph.adjacency.get(urgentPr.number) ?? [];
    const affectedPrs = [];

    for (const edge of edges) {
      const peerNumber = edge.source === urgentPr.number ? edge.target : edge.source;
      const peer = graph.nodeByNumber.get(peerNumber);
      if (!peer) continue;
      if (peer.priority.rank > urgentPr.priority.rank) {
        affectedPrs.push({
          prNumber: peer.number,
          prTitle: peer.title,
          sharedFiles: edge.sharedFiles,
          sharedSurfaces: edge.sharedSurfaces,
        });
      }
    }

    if (affectedPrs.length > 0) {
      affectedPrs.sort((a, b) => a.prNumber - b.prNumber);
      rebaseNotices.push({
        fastTrackPrNumber: urgentPr.number,
        tier: urgentPr.priority.tier.toUpperCase(),
        reason: urgentPr.priority.reason,
        affectedPrNumbers: affectedPrs.map((item) => item.prNumber),
        affectedPrs,
        message: `Carril rápido (${urgentPr.priority.tier.toUpperCase()}) en #${urgentPr.number} exento de bloqueo de lote: actualizar/rebasear contra \`${registry.baseBranch}\` tras su fusión en ${affectedPrs.map((item) => `#${item.prNumber}`).join(', ')}.`,
      });
    }
  }

  // 2. Detect recent-merge duplicates on standard PRs
  const duplicationCandidates = detectRecentMergeDuplicates(
    standardPrs,
    recentMergedPrs,
    registry,
    options
  );
  const duplicatePrSet = new Set(duplicationCandidates.map((item) => item.prNumber));

  // 3. Evaluate contradiction gate across all active open PRs
  const contradictions = evaluateContradictionGate(allNodes, registry, wavePlan);
  const contradictionsByPr = new Map();
  for (const finding of contradictions) {
    for (const prNum of finding.involvedPrs) {
      if (!contradictionsByPr.has(prNum)) {
        contradictionsByPr.set(prNum, []);
      }
      contradictionsByPr.get(prNum).push(finding);
    }
  }

  // 4. Classify cross-cutting high-blast-radius PRs into final exclusive wave
  const crossCuttingPrs = [];
  const functionalPrs = [];

  for (const pr of standardPrs) {
    if (duplicatePrSet.has(pr.number)) {
      continue;
    }

    const functionalSurfaceCount = pr.surfaceMatches.filter((surface) => !surface.auxiliary).length;
    const isCrossCutting =
      pr.fileCount > maxCrossCuttingFiles || functionalSurfaceCount > maxCrossCuttingSurfaces;

    if (isCrossCutting) {
      crossCuttingPrs.push(pr);
    } else {
      functionalPrs.push(pr);
    }
  }

  // 5. Group functional PRs into coherent wave blocks
  //    a) Dedicated Wave 1 collision surfaces derived from `.github/loop-surfaces.json`
  //       remain isolated so incidental shared files (like src/index.html or
  //       scripts/hash-cinema-stylesheet.mjs) do not fuse Print Stylesheet with Cinema Mode.
  const dedicatedCollisionSurfaces = resolveDedicatedCollisionSurfaces(registry);
  const dedicatedGroups = new Map();
  const remainingFunctionalPrs = [];

  for (const pr of functionalPrs) {
    const primaryId = pr.primarySurface?.id;
    if (primaryId && dedicatedCollisionSurfaces.has(primaryId)) {
      if (!dedicatedGroups.has(primaryId)) {
        dedicatedGroups.set(primaryId, []);
      }
      dedicatedGroups.get(primaryId).push(pr);
    } else {
      remainingFunctionalPrs.push(pr);
    }
  }

  const rawBlocks = [];
  const independentPrs = [];

  for (const [surfaceId, prs] of dedicatedGroups.entries()) {
    const sortedPrs = [...prs].sort((a, b) => {
      // Put print stylesheet extractor first in print-stylesheet block for clear reconciliation order
      if (surfaceId === 'print-stylesheet') {
        const aExtracts = prExtractsPrintStylesheet(a) ? 0 : 1;
        const bExtracts = prExtractsPrintStylesheet(b) ? 0 : 1;
        if (aExtracts !== bExtracts) return aExtracts - bExtracts;
      }
      return comparePrMergePriority(a, b);
    });

    const surfaceMeta = registry.surfaceById.get(surfaceId);
    const prSet = new Set(sortedPrs.map((pr) => pr.number));
    const blockContradictions = contradictions.filter((item) =>
      item.involvedPrs.some((num) => prSet.has(num))
    );
    const relatedDuplicates = duplicationCandidates.filter((dup) =>
      dup.surfaces.includes(surfaceId)
    );

    if (sortedPrs.length >= 2 || blockContradictions.length > 0 || relatedDuplicates.length > 0) {
      rawBlocks.push({
        id: `wave-${surfaceMeta?.defaultWave ?? 1}-${surfaceId}`,
        wave: surfaceMeta?.defaultWave ?? 1,
        primarySurfaceId: surfaceId,
        surfaces: [...new Set(sortedPrs.flatMap((pr) => pr.surfaces))].sort(),
        title: buildBlockTitle([surfaceId], false, registry),
        prs: sortedPrs,
        contradictions: blockContradictions,
        relatedDuplicates,
        isFinalCrossCutting: false,
        requiresCleanMain: false,
      });
    } else {
      independentPrs.push(...sortedPrs);
    }
  }

  //    b) Group remaining functional PRs by direct file collision connected components
  const remainingByNumber = new Map(remainingFunctionalPrs.map((pr) => [pr.number, pr]));
  const visited = new Set();

  for (const pr of remainingFunctionalPrs) {
    if (visited.has(pr.number)) continue;

    const component = [];
    const queue = [pr.number];
    visited.add(pr.number);

    while (queue.length > 0) {
      const currentNum = queue.shift();
      const currentPr = remainingByNumber.get(currentNum);
      if (!currentPr) continue;
      component.push(currentPr);

      const edges = graph.adjacency.get(currentNum) ?? [];
      for (const edge of edges) {
        if (!edge.directFileCollision) continue;
        const neighborNum = edge.source === currentNum ? edge.target : edge.source;
        if (remainingByNumber.has(neighborNum) && !visited.has(neighborNum)) {
          visited.add(neighborNum);
          queue.push(neighborNum);
        }
      }
    }

    const componentNumbers = new Set(component.map((item) => item.number));
    const componentContradictions = contradictions.filter((item) =>
      item.involvedPrs.some((num) => componentNumbers.has(num))
    );

    if (component.length >= 2 || componentContradictions.length > 0) {
      const componentSurfaces = [...new Set(component.flatMap((item) => item.surfaces))].sort();
      const maxWave = Math.max(
        1,
        ...component.map((item) => item.primarySurface?.defaultWave ?? 2)
      );
      const primarySurfaceId = componentSurfaces.includes('cinema-mode')
        ? 'cinema-mode'
        : (component[0].primarySurface?.id ?? componentSurfaces[0] ?? 'functional');

      const sortedPrs = [...component].sort((a, b) => comparePrMergePriority(a, b));
      rawBlocks.push({
        id: `wave-${maxWave}-${componentSurfaces.includes('cinema-mode') && (componentSurfaces.includes('app-shell-navigation-theme') || componentSurfaces.includes('app-shell')) ? 'app-shell-cinema-mode' : primarySurfaceId}`,
        wave: maxWave,
        primarySurfaceId,
        surfaces: componentSurfaces,
        title: buildBlockTitle(componentSurfaces, false, registry),
        prs: sortedPrs,
        contradictions: componentContradictions,
        relatedDuplicates: [],
        isFinalCrossCutting: false,
        requiresCleanMain: false,
      });
    } else {
      independentPrs.push(...component);
    }
  }

  // Sort functional blocks by wave and deterministic surface order from `.github/loop-surfaces.json`
  rawBlocks.sort((a, b) => compareBlockSortKeys(a, b, registry));

  // 6. Append Final Exclusive Cross-Cutting Wave block (e.g. #194 and #199 serialized last)
  if (crossCuttingPrs.length > 0) {
    const sortedCrossCutting = [...crossCuttingPrs].sort(
      (a, b) => a.fileCount - b.fileCount || a.number - b.number
    );
    const crossCuttingNumbers = new Set(sortedCrossCutting.map((pr) => pr.number));

    rawBlocks.push({
      id: 'wave-final-cross-cutting',
      wave: resolveFinalCrossCuttingWave(registry),
      primarySurfaceId: 'cross-cutting',
      surfaces: [...new Set(sortedCrossCutting.flatMap((pr) => pr.surfaces))].sort(),
      title: buildBlockTitle([], true, registry),
      prs: sortedCrossCutting,
      contradictions: contradictions.filter((item) =>
        item.involvedPrs.some((num) => crossCuttingNumbers.has(num))
      ),
      relatedDuplicates: [],
      isFinalCrossCutting: true,
      requiresCleanMain: true,
    });
  }

  // Assign sequential 1-based block numbers and dependency metadata
  const blocks = rawBlocks.map((block, index) => {
    const blockNumber = index + 1;
    const dependsOnBlocks = block.isFinalCrossCutting
      ? rawBlocks.slice(0, index).map((_, idx) => idx + 1)
      : rawBlocks
          .slice(0, index)
          .map((prev, idx) => ({ prev, num: idx + 1 }))
          .filter(({ prev }) => prev.wave < block.wave)
          .map(({ num }) => num);

    return {
      blockNumber,
      id: block.id,
      wave: block.wave,
      title: block.title,
      primarySurfaceId: block.primarySurfaceId,
      surfaces: block.surfaces,
      prNumbers: block.prs.map((pr) => pr.number),
      prs: block.prs,
      contradictions: block.contradictions,
      relatedDuplicates: block.relatedDuplicates,
      isFinalCrossCutting: block.isFinalCrossCutting,
      requiresCleanMain: block.requiresCleanMain,
      dependsOnBlocks,
      requiresManualApproval: registry.governance.requireManualApprovalForCompliantTasks,
    };
  });

  // 7. Build per-PR verdicts & managed labels
  const blockByPrNumber = new Map();
  for (const block of blocks) {
    for (const pr of block.prs) {
      blockByPrNumber.set(pr.number, block);
    }
  }
  const duplicateByPrNumber = new Map(duplicationCandidates.map((item) => [item.prNumber, item]));
  const rebaseNoticeByAffectedPr = new Map();
  for (const notice of rebaseNotices) {
    for (const affectedNum of notice.affectedPrNumbers) {
      if (!rebaseNoticeByAffectedPr.has(affectedNum)) {
        rebaseNoticeByAffectedPr.set(affectedNum, []);
      }
      rebaseNoticeByAffectedPr.get(affectedNum).push(notice);
    }
  }

  const prVerdicts = {};
  for (const pr of allNodes) {
    const prContradictions = contradictionsByPr.get(pr.number) ?? [];
    const block = blockByPrNumber.get(pr.number) ?? null;
    const duplication = duplicateByPrNumber.get(pr.number) ?? null;
    const incomingRebaseNotices = rebaseNoticeByAffectedPr.get(pr.number) ?? [];
    const isFastTrack = pr.priority.isFastTrack && registry.fastTrack.bypassWaveLock;

    const managedLabels = [];
    if (isFastTrack) {
      managedLabels.push(BATCH_LABELS.fastTrack);
    }
    if (duplication) {
      managedLabels.push(BATCH_LABELS.duplicateRecentMerge);
    }
    if (block) {
      managedLabels.push(`${BATCH_LABELS.blockPrefix}${block.blockNumber}`);
      if (block.isFinalCrossCutting) {
        managedLabels.push(BATCH_LABELS.finalCrossCutting);
      }
    }
    if (prContradictions.length > 0 && !isFastTrack) {
      managedLabels.push(BATCH_LABELS.contradictionBlocked);
    }

    const ciEnforced = !registry.governance.ciEnforcementDeferred;
    const hasBlockingContradiction = prContradictions.length > 0 && !isFastTrack;
    const checkStatus = ciEnforced && hasBlockingContradiction ? 'fail' : 'pass';

    prVerdicts[pr.number] = {
      prNumber: pr.number,
      isFastTrack,
      exemptFromBatching: isFastTrack,
      requiresManualApproval: false,
      blockNumber: block?.blockNumber ?? null,
      blockId: block?.id ?? null,
      wave: block?.wave ?? null,
      isFinalCrossCutting: Boolean(block?.isFinalCrossCutting),
      duplication,
      contradictions: prContradictions,
      incomingRebaseNotices,
      managedLabels: [...new Set(managedLabels)],
      checkStatus,
      ciEnforced,
    };
  }

  return {
    baseBranch: registry.baseBranch,
    ciEnforced: !registry.governance.ciEnforcementDeferred,
    graph,
    fastTrackPrs,
    blocks,
    independentPrs: independentPrs.sort((a, b) => a.number - b.number),
    duplicationCandidates,
    contradictions,
    rebaseNotices,
    prVerdicts,
  };
}

export function isBatchPlannerManagedLabel(labelName) {
  const normalized = String(labelName ?? '')
    .trim()
    .toLowerCase();
  if (!normalized) return false;
  if (
    normalized === BATCH_LABELS.duplicateRecentMerge ||
    normalized === BATCH_LABELS.finalCrossCutting ||
    normalized === BATCH_LABELS.contradictionBlocked
  ) {
    return true;
  }
  return normalized.startsWith(BATCH_LABELS.blockPrefix);
}

export function computeBatchLabelDiff(existingLabels, desiredManagedLabels) {
  const existingNames = extractLabelNames(existingLabels);
  const existingLower = new Set(existingNames.map((label) => label.toLowerCase()));
  const desiredLower = new Set(desiredManagedLabels.map((label) => label.toLowerCase()));

  const toAdd = desiredManagedLabels.filter((label) => !existingLower.has(label.toLowerCase()));
  const toRemove = existingNames.filter(
    (label) => isBatchPlannerManagedLabel(label) && !desiredLower.has(label.toLowerCase())
  );

  return { toAdd, toRemove };
}

function formatPrRef(pr) {
  return pr.url ? `[#${pr.number}](${pr.url})` : `#${pr.number}`;
}

export function formatBatchPlanComment(plan, targetPrNumber) {
  const verdict = plan.prVerdicts[targetPrNumber];
  const lines = [
    BATCH_COMMENT_MARKER,
    '### Planificador automático de lotes y drenaje por olas',
    '',
  ];

  if (verdict) {
    const statusText =
      verdict.checkStatus === 'fail'
        ? '**BLOQUEADO (contradicción de invariante)**'
        : verdict.isFastTrack
          ? '**APROBADO — Carril rápido (`lane:fast-track`) sin bloqueo de lote**'
          : verdict.duplication
            ? '**ATENCIÓN — Candidato a recorte o cierre por duplicación reciente**'
            : '**APROBADO — En cola determinista de drenaje por ola**';

    lines.push(`- **Estado del check para #${targetPrNumber}:** ${statusText}`);
    if (verdict.blockNumber !== null) {
      lines.push(
        `- **Bloque asignado:** Bloque ${verdict.blockNumber} (\`${verdict.blockId}\`, Ola ${verdict.wave}${verdict.isFinalCrossCutting ? ' — ola final exclusiva sobre `main` limpio' : ''})`
      );
    }
    if (verdict.managedLabels.length > 0) {
      lines.push(
        `- **Etiquetas del planificador:** ${verdict.managedLabels.map((l) => `\`${l}\``).join(', ')}`
      );
    }
    lines.push('');

    if (verdict.incomingRebaseNotices.length > 0) {
      for (const notice of verdict.incomingRebaseNotices) {
        lines.push(`> **Aviso de rebase (Fast-Track):** ${notice.message}`);
      }
      lines.push('');
    }

    if (verdict.duplication) {
      lines.push(
        `> **Duplicación reciente detectada:** ${verdict.duplication.reason} Archivos compartidos: ${verdict.duplication.sharedFiles.map((f) => `\`${f}\``).join(', ')}.`
      );
      lines.push('');
    }
  }

  if (plan.contradictions.length > 0) {
    lines.push('#### Compuerta de contradicciones de invariantes');
    lines.push('');
    for (const finding of plan.contradictions) {
      lines.push(`- **${finding.invariantId}:** ${finding.summary}`);
      lines.push(`  - **Ajuste requerido:** ${finding.remediation}`);
    }
    lines.push('');
  }

  if (plan.fastTrackPrs.length > 0) {
    lines.push('#### Carril rápido (`lane:fast-track`, sin aprobación manual)');
    lines.push('');
    for (const pr of plan.fastTrackPrs) {
      lines.push(
        `- ${formatPrRef(pr)} — \`${pr.priority.tier.toUpperCase()}\` (\`${pr.priority.reason}\`, exento de bloqueo de lote)`
      );
    }
    lines.push('');
  }

  lines.push('#### Orden determinista de drenaje por bloques');
  lines.push('');
  if (plan.blocks.length === 0) {
    lines.push('_No se detectaron bloques de colisión activos._');
  } else {
    lines.push('| Bloque | Ola | Superficie / Dominio | PRs | Dependencias | Notas |');
    lines.push('| --- | --- | --- | --- | --- | --- |');
    for (const block of plan.blocks) {
      const prsText = block.prs.map((pr) => formatPrRef(pr)).join(', ');
      const depsText =
        block.dependsOnBlocks.length > 0
          ? block.dependsOnBlocks.map((num) => `Bloque ${num}`).join(', ')
          : '—';
      const notes = [];
      if (block.contradictions.length > 0) {
        notes.push('Requiere reconciliación de invariante');
      }
      if (block.relatedDuplicates.length > 0) {
        notes.push(
          ...block.relatedDuplicates.map(
            (dup) =>
              `#${dup.prNumber} solapa ${dup.sharedCount} archivos con #${dup.topMergedPrNumber} fusionado`
          )
        );
      }
      if (block.requiresCleanMain) {
        notes.push('Serializar al final sobre `main` limpio');
      }
      lines.push(
        `| Bloque ${block.blockNumber} | ${block.isFinalCrossCutting ? 'Final' : `Ola ${block.wave}`} | ${block.title} | ${prsText} | ${depsText} | ${notes.join('; ') || 'Listo para consolidación'} |`
      );
    }
  }
  lines.push('');

  if (plan.duplicationCandidates.length > 0) {
    lines.push('#### Candidatos a recorte o cierre por duplicación con PRs fusionados');
    lines.push('');
    for (const dup of plan.duplicationCandidates) {
      lines.push(
        `- **#${dup.prNumber}** vs **#${dup.topMergedPrNumber}** (${dup.sharedCount} archivos · ${dup.overlapPercentage.toFixed(1)}%) — \`${dup.label}\`: ${dup.sharedFiles.map((f) => `\`${f}\``).join(', ')}`
      );
    }
    lines.push('');
  }

  lines.push(
    `_Plan determinista generado por \`scripts/plan-pr-batches.mjs\` (${plan.graph.stats.openPrCount} PRs abiertos, ${plan.graph.stats.collidingPairs}/${plan.graph.stats.totalPairs} pares con colisión directa)._`
  );

  return `${lines.join('\n')}\n`;
}

export async function upsertBatchPlanComment(client, prNumber, body) {
  const comments = await client.listIssueComments(prNumber);
  const existing = comments.find(
    (comment) => typeof comment?.body === 'string' && comment.body.includes(BATCH_COMMENT_MARKER)
  );

  if (existing) {
    if (existing.body.trim() === body.trim()) {
      return { action: 'unchanged', commentId: existing.id };
    }
    await client.updateIssueComment(existing.id, body);
    return { action: 'updated', commentId: existing.id };
  }

  const created = await client.createIssueComment(prNumber, body);
  return { action: 'created', commentId: created?.id ?? null };
}

export async function syncBatchPlannerLabels(client, prNumber, existingLabels, desiredLabels) {
  const diff = computeBatchLabelDiff(existingLabels, desiredLabels);

  if (diff.toAdd.length > 0) {
    await client.addLabels(prNumber, diff.toAdd);
  }
  for (const label of diff.toRemove) {
    await client.removeLabel(prNumber, label);
  }

  return diff;
}

function parseNextLink(linkHeader) {
  if (!linkHeader) return null;
  for (const part of linkHeader.split(',')) {
    const match = part.match(/<([^>]+)>;\s*rel="next"/);
    if (match) return match[1];
  }
  return null;
}

export function createBatchGitHubClient({
  token,
  repository,
  apiBaseUrl = 'https://api.github.com',
  fetchImpl = globalThis.fetch,
}) {
  if (!token) {
    throw new Error('Missing GITHUB_TOKEN for GitHub API requests.');
  }
  if (!repository || !repository.includes('/')) {
    throw new Error('Missing or invalid GITHUB_REPOSITORY (expected "owner/repo").');
  }

  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'portfolio-pr-batch-planner',
  };

  async function request(urlOrPath, { method = 'GET', body } = {}) {
    const url = urlOrPath.startsWith('http')
      ? urlOrPath
      : `${apiBaseUrl}/repos/${repository}${urlOrPath}`;

    const response = await fetchImpl(url, {
      method,
      headers: body ? { ...headers, 'Content-Type': 'application/json' } : headers,
      body: body ? JSON.stringify(body) : undefined,
    });

    if (response.status === 204) {
      return { data: null, nextUrl: null };
    }

    const text = await response.text();
    const data = text ? JSON.parse(text) : null;

    if (!response.ok) {
      const err = new Error(
        `GitHub API ${method} ${url} failed (${response.status}): ${data?.message ?? text}`
      );
      err.status = response.status;
      throw err;
    }

    return {
      data,
      nextUrl: parseNextLink(response.headers.get('link')),
    };
  }

  async function paginate(path) {
    const items = [];
    let nextUrl = path;

    while (nextUrl) {
      const { data, nextUrl: linkNext } = await request(nextUrl);
      if (Array.isArray(data)) {
        items.push(...data);
      }
      nextUrl = linkNext;
    }

    return items;
  }

  return {
    listOpenPullRequests(baseBranch) {
      const query = new URLSearchParams({
        state: 'open',
        base: baseBranch,
        per_page: '100',
      });
      return paginate(`/pulls?${query.toString()}`);
    },
    async listRecentMergedPullRequests(baseBranch, limit = DEFAULT_RECENT_MERGED_LIMIT) {
      const query = new URLSearchParams({
        state: 'closed',
        base: baseBranch,
        sort: 'updated',
        direction: 'desc',
        per_page: String(Math.min(100, Math.max(10, limit * 2))),
      });
      const { data } = await request(`/pulls?${query.toString()}`);
      return (Array.isArray(data) ? data : [])
        .filter((pr) => Boolean(pr.merged_at))
        .slice(0, limit);
    },
    async getPullRequest(prNumber) {
      const { data } = await request(`/pulls/${prNumber}`);
      return data;
    },
    async listPullRequestFileDetails(prNumber) {
      const files = await paginate(`/pulls/${prNumber}/files?per_page=100`);
      return files.map((file) => ({
        filename: file.filename,
        previous_filename: file.previous_filename ?? null,
        status: file.status ?? 'modified',
        patch: file.patch ?? '',
      }));
    },
    listIssueComments(prNumber) {
      return paginate(`/issues/${prNumber}/comments?per_page=100`);
    },
    async createIssueComment(prNumber, body) {
      const { data } = await request(`/issues/${prNumber}/comments`, {
        method: 'POST',
        body: { body },
      });
      return data;
    },
    async updateIssueComment(commentId, body) {
      const { data } = await request(`/issues/comments/${commentId}`, {
        method: 'PATCH',
        body: { body },
      });
      return data;
    },
    async addLabels(prNumber, labels) {
      const { data } = await request(`/issues/${prNumber}/labels`, {
        method: 'POST',
        body: { labels },
      });
      return data;
    },
    async removeLabel(prNumber, labelName) {
      try {
        await request(`/issues/${prNumber}/labels/${encodeURIComponent(labelName)}`, {
          method: 'DELETE',
        });
      } catch (err) {
        if (err?.status === 404) return;
        throw err;
      }
    },
  };
}

export async function executeBatchPlanInGitHub({
  client,
  prNumber,
  baseBranch,
  registry,
  wavePlan = null,
  syncPeers = true,
  recentMergedLimit = DEFAULT_RECENT_MERGED_LIMIT,
}) {
  const effectiveRegistry = baseBranch ? { ...registry, baseBranch } : registry;
  const rawOpenPrs = await client.listOpenPullRequests(effectiveRegistry.baseBranch);
  const openPrList = [...rawOpenPrs];

  if (!openPrList.some((pr) => Number(pr.number) === Number(prNumber))) {
    const currentPr = await client.getPullRequest(prNumber);
    if (currentPr) {
      openPrList.push(currentPr);
    }
  }

  const rawMergedPrs = client.listRecentMergedPullRequests
    ? await client.listRecentMergedPullRequests(effectiveRegistry.baseBranch, recentMergedLimit)
    : [];

  const hydrate = async (pr) => {
    const fileDetails = await client.listPullRequestFileDetails(pr.number);
    return {
      number: pr.number,
      title: pr.title,
      url: pr.html_url ?? pr.url ?? '',
      headRef: pr.head?.ref ?? pr.headRef ?? '',
      baseRef: pr.base?.ref ?? pr.baseRef ?? effectiveRegistry.baseBranch,
      createdAt: pr.created_at ?? pr.createdAt ?? '',
      mergedAt: pr.merged_at ?? pr.mergedAt ?? '',
      labels: extractLabelNames(pr.labels),
      files: fileDetails,
    };
  };

  const hydratedOpenPrs = await Promise.all(openPrList.map(hydrate));
  const hydratedMergedPrs = await Promise.all(rawMergedPrs.map(hydrate));

  const plan = planPrBatches({
    openPrs: hydratedOpenPrs,
    recentMergedPrs: hydratedMergedPrs,
    registry: effectiveRegistry,
    wavePlan,
  });

  const targetVerdict = plan.prVerdicts[prNumber];
  if (!targetVerdict) {
    throw new Error(`Pull Request #${prNumber} not found in open pull requests.`);
  }

  const targetPr = hydratedOpenPrs.find((pr) => Number(pr.number) === Number(prNumber));
  const commentBody = formatBatchPlanComment(plan, prNumber);

  let writeRestricted = false;
  let labelDiff = { toAdd: [], toRemove: [] };
  let commentResult = { action: 'skipped', commentId: null };
  const peerUpdates = [];

  try {
    labelDiff = await syncBatchPlannerLabels(
      client,
      targetPr.number,
      targetPr.labels,
      targetVerdict.managedLabels
    );
    commentResult = await upsertBatchPlanComment(client, targetPr.number, commentBody);

    if (syncPeers) {
      const peerNumbersToNotify = new Set();
      // Notify lower-priority peers colliding with this fast-track PR
      for (const notice of plan.rebaseNotices) {
        if (notice.fastTrackPrNumber === targetPr.number) {
          for (const affectedNum of notice.affectedPrNumbers) {
            peerNumbersToNotify.add(affectedNum);
          }
        }
      }
      // Also update peers in the same contradiction finding
      for (const finding of targetVerdict.contradictions) {
        for (const num of finding.involvedPrs) {
          if (num !== targetPr.number) peerNumbersToNotify.add(num);
        }
      }

      for (const peerNumber of peerNumbersToNotify) {
        const peerPr = hydratedOpenPrs.find((pr) => pr.number === peerNumber);
        const peerVerdict = plan.prVerdicts[peerNumber];
        if (!peerPr || !peerVerdict) continue;

        const peerCommentBody = formatBatchPlanComment(plan, peerNumber);
        const peerLabelDiff = await syncBatchPlannerLabels(
          client,
          peerNumber,
          peerPr.labels,
          peerVerdict.managedLabels
        );
        const peerCommentResult = await upsertBatchPlanComment(client, peerNumber, peerCommentBody);
        peerUpdates.push({
          number: peerNumber,
          labelDiff: peerLabelDiff,
          commentResult: peerCommentResult,
        });
      }
    }
  } catch (err) {
    if (err?.status === 403) {
      writeRestricted = true;
    } else {
      throw err;
    }
  }

  return {
    plan,
    verdict: targetVerdict,
    commentBody,
    labelDiff,
    commentResult,
    peerUpdates,
    writeRestricted,
  };
}

function parseCliArgs(argv) {
  const options = {
    loopSurfacesPath: DEFAULT_LOOP_SURFACES_PATH,
    wavePlanPath: DEFAULT_LOOP_WAVE_PLAN_PATH,
    fixturePath: null,
    prNumber: null,
    dryRun: false,
    json: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--loop-surfaces' && argv[i + 1]) {
      options.loopSurfacesPath = resolve(argv[i + 1]);
      i += 1;
    } else if (arg === '--wave-plan' && argv[i + 1]) {
      options.wavePlanPath = resolve(argv[i + 1]);
      i += 1;
    } else if (arg === '--fixture' && argv[i + 1]) {
      options.fixturePath = resolve(argv[i + 1]);
      i += 1;
    } else if (arg === '--pr' && argv[i + 1]) {
      options.prNumber = Number.parseInt(argv[i + 1], 10);
      i += 1;
    } else if (arg === '--dry-run') {
      options.dryRun = true;
    } else if (arg === '--json') {
      options.json = true;
    }
  }

  return options;
}

function writeStepSummary(markdown) {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY?.trim();
  if (!summaryPath) return;
  appendFileSync(summaryPath, `${markdown}\n`, 'utf8');
}

async function main() {
  const cli = parseCliArgs(process.argv.slice(2));
  const registry = loadUnifiedSurfaceRegistry(cli.loopSurfacesPath);
  const wavePlan =
    cli.wavePlanPath && existsSync(cli.wavePlanPath)
      ? loadWavePlan(cli.wavePlanPath, registry)
      : null;

  if (cli.fixturePath) {
    const fixture = JSON.parse(readFileSync(cli.fixturePath, 'utf8'));
    const openPrs = Array.isArray(fixture)
      ? fixture
      : (fixture.openPrs ?? fixture.pullRequests ?? []);
    const recentMergedPrs = Array.isArray(fixture) ? [] : (fixture.recentMergedPrs ?? []);
    const targetNumber = cli.prNumber ?? openPrs[0]?.number;

    const plan = planPrBatches({ openPrs, recentMergedPrs, registry, wavePlan });
    const comment = formatBatchPlanComment(plan, targetNumber);

    if (cli.json) {
      console.log(
        JSON.stringify(
          {
            ciEnforced: plan.ciEnforced,
            blocks: plan.blocks.map((b) => ({
              blockNumber: b.blockNumber,
              id: b.id,
              wave: b.wave,
              title: b.title,
              prNumbers: b.prNumbers,
              dependsOnBlocks: b.dependsOnBlocks,
              requiresCleanMain: b.requiresCleanMain,
            })),
            fastTrackPrs: plan.fastTrackPrs.map((pr) => pr.number),
            duplicationCandidates: plan.duplicationCandidates,
            contradictions: plan.contradictions,
            verdict: targetNumber ? (plan.prVerdicts[targetNumber] ?? null) : null,
          },
          null,
          2
        )
      );
    } else {
      console.log(comment);
    }

    if (targetNumber && plan.prVerdicts[targetNumber]?.checkStatus === 'fail') {
      process.exitCode = 1;
    }
    return;
  }

  const prNumber = cli.prNumber ?? Number.parseInt(process.env.PR_NUMBER ?? '', 10);
  const repository = process.env.GITHUB_REPOSITORY?.trim();
  const token = process.env.GITHUB_TOKEN?.trim() || process.env.GH_TOKEN?.trim();
  const baseBranch = process.env.BASE_BRANCH?.trim() || registry.baseBranch;

  if (!Number.isFinite(prNumber) || prNumber <= 0) {
    throw new Error('PR_NUMBER environment variable (or --pr) must be a positive integer.');
  }

  if (!token || !repository) {
    console.warn(
      'Skipping GitHub API updates because GITHUB_TOKEN or GITHUB_REPOSITORY is not configured.'
    );
    return;
  }

  const client = createBatchGitHubClient({ token, repository });

  try {
    const result = await executeBatchPlanInGitHub({
      client,
      prNumber,
      baseBranch,
      registry,
      wavePlan,
      syncPeers: !cli.dryRun,
    });

    console.log(result.commentBody);
    writeStepSummary(result.commentBody);

    if (result.writeRestricted) {
      console.warn(
        'PR batch planner lacked write permissions (likely a fork PR). Summary generated without mutating PR labels/comments.'
      );
    }

    if (result.verdict.checkStatus === 'fail') {
      console.error(
        `Coordination check failed for PR #${prNumber} due to architectural invariant contradiction(s).`
      );
      process.exitCode = 1;
    }
  } catch (err) {
    if (err?.status === 403) {
      console.warn(
        `PR batch planner lacked permissions (likely a fork PR): ${err.message}. Continuing without breaking workflow.`
      );
      return;
    }
    throw err;
  }
}

function isExecutedDirectly() {
  if (!process.argv[1]) return false;
  return import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
}

if (isExecutedDirectly()) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}

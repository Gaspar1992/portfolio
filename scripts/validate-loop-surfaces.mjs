#!/usr/bin/env node

/**
 * Validates .github/loop-surfaces.json against the repository filesystem,
 * detects orphan or overlapping files in src/, and reconciles active multi-loop
 * tasks into dependency-ordered execution waves with invariant enforcement,
 * edit deduplication, and automatic P0/P1 fast-tracking.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { z } from 'zod';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export const DEFAULT_REPO_ROOT = resolve(__dirname, '..');
export const DEFAULT_REGISTRY_PATH = join(DEFAULT_REPO_ROOT, '.github', 'loop-surfaces.json');

const PrioritySchema = z.enum(['P0', 'P1', 'P2', 'P3']);

const OperationRuleSchema = z.object({
  file: z.string().min(1),
  symbol: z.string().min(1).optional(),
  action: z.string().min(1),
  condition: z.string().min(1).optional(),
  reason: z.string().min(1).optional(),
});

const InvariantSchema = z.object({
  id: z.string().min(1),
  description: z.string().min(1),
  targetFiles: z.array(z.string().min(1)).min(1),
  enforcedDirection: z.string().min(1),
  requiredOperations: z.array(OperationRuleSchema).optional().default([]),
  forbiddenOperations: z.array(OperationRuleSchema).default([]),
});

const SurfaceSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  auxiliary: z.boolean().optional().default(false),
  collisionSurface: z.boolean(),
  defaultWave: z.number().int().min(0),
  dependsOnSurfaces: z.array(z.string().min(1)).default([]),
  filePatterns: z
    .array(z.string().min(1))
    .min(1)
    .refine(
      (patterns) => patterns.some((pattern) => !pattern.startsWith('!')),
      'filePatterns must include at least one positive pattern'
    ),
  invariants: z.array(InvariantSchema).default([]),
  reconciliation: z.object({
    deduplicateBy: z.array(z.enum(['targetFile', 'line', 'symbol', 'changeKey'])).min(1),
    mergeCompatibleTasks: z.boolean(),
    maxConcurrentBlocks: z.number().int().min(1),
  }),
});

const WaveSchema = z.object({
  wave: z.number().int().min(0),
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string().min(1),
  dependsOn: z.array(z.number().int().min(0)).default([]),
  surfaces: z.array(z.string().min(1)).min(1),
});

export const LoopSurfacesRegistrySchema = z.object({
  $schema: z.literal('loop-surfaces-v1'),
  version: z.number().int().positive(),
  repository: z.string().min(1),
  baseBranch: z.string().min(1),
  description: z.string().min(1),
  labels: z.object({
    surfacePrefix: z.string().min(1),
    overlap: z.string().min(1),
    batchCandidate: z.string().min(1),
    fastTrack: z.string().min(1),
  }),
  orphanScan: z.object({
    roots: z.array(z.string().min(1)).min(1),
    ignorePatterns: z.array(z.string().min(1)).default([]),
  }),
  fastTrack: z.object({
    priorities: z.array(PrioritySchema).min(1),
    labels: z.array(z.string().min(1)).min(1),
    branchPrefixes: z.array(z.string().min(1)).min(1),
    bypassWaveLock: z.boolean(),
    requireManualApproval: z.boolean(),
    publishRebaseNoticeTo: z.array(PrioritySchema).default([]),
    preserveLoopInternalPriority: z.boolean(),
  }),
  governance: z.object({
    requireManualApprovalForCompliantTasks: z.boolean(),
    preserveLoopInternalOrdering: z.boolean(),
    ciEnforcementDeferred: z.boolean(),
  }),
  waves: z.array(WaveSchema).min(1),
  surfaces: z.array(SurfaceSchema).min(1),
});

/**
 * Normalizes a repository-relative path to forward slashes without leading "./".
 */
export function normalizeRepoPath(inputPath) {
  return String(inputPath ?? '')
    .replaceAll('\\', '/')
    .replace(/^\.\//, '')
    .replace(/^\/+/, '');
}

/**
 * Converts a glob pattern supporting "*", "**", and "?" into a RegExp.
 */
function globToRegExp(pattern) {
  const normalized = normalizeRepoPath(pattern);
  let regexStr = '^';

  for (let index = 0; index < normalized.length; index += 1) {
    const char = normalized[index];
    if (char === '*') {
      if (normalized[index + 1] === '*') {
        if (normalized[index + 2] === '/') {
          regexStr += '(?:.*/)?';
          index += 2;
        } else {
          regexStr += '.*';
          index += 1;
        }
      } else {
        regexStr += '[^/]*';
      }
    } else if (char === '?') {
      regexStr += '[^/]';
    } else if ('.+^$()|[]\\{}'.includes(char)) {
      regexStr += `\\${char}`;
    } else {
      regexStr += char;
    }
  }

  regexStr += '$';
  return new RegExp(regexStr);
}

/**
 * Checks whether a repo-relative path matches a glob or exact pattern.
 */
export function matchesGlobPattern(filePath, pattern) {
  return globToRegExp(pattern).test(normalizeRepoPath(filePath));
}

/**
 * Checks whether a repo-relative path matches a surface's filePatterns list,
 * supporting negated ("!") exclusion patterns.
 */
export function matchesSurfacePatterns(filePath, filePatterns) {
  const normalizedPath = normalizeRepoPath(filePath);
  if (!normalizedPath) {
    return false;
  }

  let matchedPositive = false;
  for (const rawPattern of filePatterns ?? []) {
    if (rawPattern.startsWith('!')) {
      const exclusion = rawPattern.slice(1);
      if (exclusion && matchesGlobPattern(normalizedPath, exclusion)) {
        return false;
      }
    } else if (matchesGlobPattern(normalizedPath, rawPattern)) {
      matchedPositive = true;
    }
  }

  return matchedPositive;
}

/**
 * Extracts the static directory prefix before the first glob metacharacter.
 */
function extractGlobStaticRoot(pattern) {
  const normalized = normalizeRepoPath(pattern);
  const segments = normalized.split('/');
  const staticSegments = [];
  for (const segment of segments) {
    if (/[*?]/.test(segment)) {
      break;
    }
    staticSegments.push(segment);
  }
  return staticSegments.join('/') || '.';
}

/**
 * Recursively walks a directory and returns sorted repo-relative file paths.
 */
export function listFilesRecursively(repoRoot, rootRelativeDir) {
  const absRoot = join(repoRoot, rootRelativeDir);
  if (!existsSync(absRoot)) {
    return [];
  }

  const results = [];
  const stack = [absRoot];

  while (stack.length > 0) {
    const current = stack.pop();
    const stat = statSync(current);
    if (stat.isFile()) {
      results.push(normalizeRepoPath(relative(repoRoot, current)));
      continue;
    }
    if (!stat.isDirectory()) {
      continue;
    }
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const nextPath = join(current, entry.name);
      if (entry.isDirectory()) {
        stack.push(nextPath);
      } else if (entry.isFile()) {
        results.push(normalizeRepoPath(relative(repoRoot, nextPath)));
      }
    }
  }

  return results.sort();
}

/**
 * Collects all candidate files for pattern matching across the repository.
 */
function collectRepoFilesForPatterns(repoRoot, roots) {
  const fileSet = new Set();
  for (const rootDir of roots) {
    for (const filePath of listFilesRecursively(repoRoot, rootDir)) {
      fileSet.add(filePath);
    }
  }
  return [...fileSet].sort();
}

/**
 * Validates the parsed registry object against schema rules, wave integrity,
 * filesystem existence of file patterns and invariant paths, and orphan detection in src/.
 */
export function validateRegistry(rawRegistry, repoRoot = DEFAULT_REPO_ROOT) {
  const parsed = LoopSurfacesRegistrySchema.safeParse(rawRegistry);
  if (!parsed.success) {
    const schemaErrors = parsed.error.issues.map(
      (issue) => `Schema error at ${issue.path.join('.') || '<root>'}: ${issue.message}`
    );
    return {
      ok: false,
      errors: schemaErrors,
      stats: null,
    };
  }

  const registry = parsed.data;
  const errors = [];

  // 1. Unique surface IDs and invariant IDs
  const surfaceById = new Map();
  const invariantIds = new Set();
  for (const surface of registry.surfaces) {
    if (surfaceById.has(surface.id)) {
      errors.push(`Duplicate surface id "${surface.id}"`);
    }
    surfaceById.set(surface.id, surface);

    for (const invariant of surface.invariants) {
      if (invariantIds.has(invariant.id)) {
        errors.push(`Duplicate invariant id "${invariant.id}"`);
      }
      invariantIds.add(invariant.id);
    }
  }

  // 2. Wave integrity and surface wave assignment
  const waveNumbers = new Set();
  const assignedSurfaceWaves = new Map();
  for (const wave of registry.waves) {
    if (waveNumbers.has(wave.wave)) {
      errors.push(`Duplicate wave number ${wave.wave}`);
    }
    waveNumbers.add(wave.wave);

    for (const depWave of wave.dependsOn) {
      if (depWave >= wave.wave) {
        errors.push(`Wave ${wave.wave} cannot depend on wave ${depWave} (must be strictly lower)`);
      }
    }

    for (const surfaceId of wave.surfaces) {
      const surface = surfaceById.get(surfaceId);
      if (!surface) {
        errors.push(`Wave ${wave.wave} references unknown surface "${surfaceId}"`);
        continue;
      }
      if (assignedSurfaceWaves.has(surfaceId)) {
        errors.push(`Surface "${surfaceId}" is assigned to multiple waves`);
      }
      assignedSurfaceWaves.set(surfaceId, wave.wave);
      if (surface.defaultWave !== wave.wave) {
        errors.push(
          `Surface "${surfaceId}" has defaultWave=${surface.defaultWave} but is listed under wave ${wave.wave}`
        );
      }
    }
  }

  for (const wave of registry.waves) {
    for (const depWave of wave.dependsOn) {
      if (!waveNumbers.has(depWave)) {
        errors.push(`Wave ${wave.wave} depends on undefined wave ${depWave}`);
      }
    }
  }

  for (const surface of registry.surfaces) {
    if (!assignedSurfaceWaves.has(surface.id)) {
      errors.push(`Surface "${surface.id}" is not assigned to any wave`);
    }
    for (const depSurfaceId of surface.dependsOnSurfaces) {
      const depSurface = surfaceById.get(depSurfaceId);
      if (!depSurface) {
        errors.push(`Surface "${surface.id}" depends on unknown surface "${depSurfaceId}"`);
        continue;
      }
      if (depSurface.id === surface.id) {
        errors.push(`Surface "${surface.id}" cannot depend on itself`);
      } else if (depSurface.defaultWave > surface.defaultWave) {
        errors.push(
          `Surface "${surface.id}" (wave ${surface.defaultWave}) cannot depend on "${depSurface.id}" (wave ${depSurface.defaultWave})`
        );
      }
    }
  }

  // 3. Scan files under orphanScan.roots and verify patterns + invariant paths exist
  const scannedFilesRaw = collectRepoFilesForPatterns(repoRoot, registry.orphanScan.roots);
  const scannedFiles = scannedFilesRaw.filter(
    (filePath) =>
      !registry.orphanScan.ignorePatterns.some((ignorePattern) =>
        matchesGlobPattern(filePath, ignorePattern)
      )
  );
  const normalizedScanRoots = registry.orphanScan.roots.map((root) =>
    normalizeRepoPath(root).replace(/\/+$/, '')
  );
  const externalFilesCache = new Map();

  function getCandidateFilesForPattern(normalizedPattern) {
    const isInsideScanRoot = normalizedScanRoots.some(
      (root) => normalizedPattern === root || normalizedPattern.startsWith(`${root}/`)
    );
    if (isInsideScanRoot) {
      return scannedFiles;
    }
    const staticRoot = extractGlobStaticRoot(normalizedPattern);
    if (!externalFilesCache.has(staticRoot)) {
      externalFilesCache.set(staticRoot, listFilesRecursively(repoRoot, staticRoot));
    }
    return externalFilesCache.get(staticRoot);
  }

  for (const surface of registry.surfaces) {
    for (const pattern of surface.filePatterns) {
      const rawPattern = pattern.startsWith('!') ? pattern.slice(1) : pattern;
      const normalized = normalizeRepoPath(rawPattern);
      const isGlob = /[*?]/.test(normalized);
      if (isGlob) {
        const candidates = getCandidateFilesForPattern(normalized);
        const hasMatch = candidates.some((filePath) => matchesGlobPattern(filePath, normalized));
        if (!hasMatch) {
          errors.push(
            `Surface "${surface.id}" filePattern "${pattern}" does not match any existing file`
          );
        }
      } else {
        const absPath = join(repoRoot, normalized);
        if (!existsSync(absPath)) {
          errors.push(
            `Surface "${surface.id}" filePattern "${pattern}" points to a nonexistent path`
          );
        }
      }
    }

    for (const invariant of surface.invariants) {
      for (const targetFile of invariant.targetFiles) {
        const absPath = join(repoRoot, normalizeRepoPath(targetFile));
        if (!existsSync(absPath)) {
          errors.push(
            `Invariant "${invariant.id}" in surface "${surface.id}" targetFile "${targetFile}" does not exist`
          );
        }
      }
      for (const op of [...invariant.forbiddenOperations, ...invariant.requiredOperations]) {
        const absPath = join(repoRoot, normalizeRepoPath(op.file));
        if (!existsSync(absPath)) {
          errors.push(
            `Invariant "${invariant.id}" in surface "${surface.id}" references nonexistent operation file "${op.file}"`
          );
        }
      }
    }
  }

  // 4. Detect orphan files and overlapping surface ownership in scanned roots
  const orphanFiles = [];
  const overlappingSurfaceFiles = [];

  for (const filePath of scannedFiles) {
    const matchingSurfaces = registry.surfaces
      .filter((surface) => matchesSurfacePatterns(filePath, surface.filePatterns))
      .map((surface) => surface.id);

    if (matchingSurfaces.length === 0) {
      orphanFiles.push(filePath);
    } else if (matchingSurfaces.length > 1) {
      overlappingSurfaceFiles.push({ file: filePath, surfaces: matchingSurfaces });
    }
  }

  for (const orphan of orphanFiles) {
    errors.push(`Orphan file in src/ not mapped to any surface: "${orphan}"`);
  }
  for (const overlap of overlappingSurfaceFiles) {
    errors.push(`File "${overlap.file}" matches multiple surfaces: ${overlap.surfaces.join(', ')}`);
  }

  const collisionSurfaceCount = registry.surfaces.filter((s) => s.collisionSurface).length;

  return {
    ok: errors.length === 0,
    errors,
    registry,
    stats: {
      surfaceCount: registry.surfaces.length,
      collisionSurfaceCount,
      waveCount: registry.waves.length,
      scannedFileCount: scannedFiles.length,
      orphanFiles,
      overlappingSurfaceFiles,
    },
  };
}

/**
 * Resolves all surface objects touched by a task's targetFiles and edits.
 */
export function resolveTaskSurfaces(registry, task) {
  const files = new Set();
  for (const filePath of task.targetFiles ?? []) {
    files.add(normalizeRepoPath(filePath));
  }
  for (const edit of task.edits ?? []) {
    if (edit.file) {
      files.add(normalizeRepoPath(edit.file));
    }
  }

  const matched = [];
  for (const surface of registry.surfaces) {
    const hits = [...files].filter((filePath) =>
      matchesSurfacePatterns(filePath, surface.filePatterns)
    );
    if (hits.length > 0) {
      matched.push({ surface, matchedFiles: hits });
    }
  }

  return matched;
}

/**
 * Evaluates whether a task's proposed edits violate any invariant on its touched surfaces.
 */
function findInvariantViolations(touchedSurfaces, task) {
  const violations = [];
  const edits = task.edits ?? [];

  for (const { surface } of touchedSurfaces) {
    for (const invariant of surface.invariants) {
      for (const forbidden of invariant.forbiddenOperations) {
        const forbiddenFile = normalizeRepoPath(forbidden.file);
        for (const edit of edits) {
          const editFile = normalizeRepoPath(edit.file);
          if (editFile !== forbiddenFile) {
            continue;
          }
          if (forbidden.action !== edit.action) {
            continue;
          }
          if (forbidden.symbol && forbidden.symbol !== edit.symbol) {
            continue;
          }
          if (forbidden.condition === 'increasesInitialBundle' && !edit.increasesInitialBundle) {
            continue;
          }
          violations.push({
            taskId: task.id,
            loop: task.loop,
            surfaceId: surface.id,
            invariantId: invariant.id,
            file: editFile,
            symbol: edit.symbol ?? null,
            action: edit.action,
            reason: forbidden.reason ?? invariant.description,
          });
        }
      }
    }
  }

  return violations;
}

/**
 * Builds a canonical deduplication key for an edit within a surface.
 */
function buildEditDeduplicationKey(surface, edit) {
  const fields = surface.reconciliation.deduplicateBy;
  const parts = [surface.id];
  for (const field of fields) {
    if (field === 'targetFile') {
      parts.push(normalizeRepoPath(edit.file));
    } else if (field === 'line') {
      parts.push(String(edit.line ?? ''));
    } else if (field === 'symbol') {
      parts.push(String(edit.symbol ?? ''));
    } else if (field === 'changeKey') {
      parts.push(String(edit.changeKey ?? ''));
    }
  }
  return parts.join('::');
}

/**
 * Determines the primary surface for grouping a task in its wave.
 * Prefers collision surfaces, then highest wave surface.
 */
function selectPrimarySurface(touchedSurfaces) {
  if (touchedSurfaces.length === 0) {
    return null;
  }
  return [...touchedSurfaces].sort((a, b) => {
    if (a.surface.collisionSurface !== b.surface.collisionSurface) {
      return a.surface.collisionSurface ? -1 : 1;
    }
    if (a.surface.defaultWave !== b.surface.defaultWave) {
      return b.surface.defaultWave - a.surface.defaultWave;
    }
    return a.surface.id.localeCompare(b.surface.id);
  })[0].surface;
}

/**
 * Reconciles active multi-loop tasks against the registry contract:
 * 1. Rejects proposals violating architectural invariants before code generation.
 * 2. Fast-tracks P0/P1 tasks immediately (bypassing wave locks & manual approval)
 *    and emits rebase notices to lower-priority tasks on the same surfaces.
 * 3. Deduplicates identical edits across loops into unified execution units.
 * 4. Orders remaining compliant tasks into dependency waves (Wave 0 -> 1 -> 2),
 *    preserving each loop's internal priority ordering with no manual approval gates.
 */
export function reconcileTasks(registry, tasks, options = {}) {
  const fastTrackPriorities = new Set(registry.fastTrack.priorities);
  const rebaseTargetPriorities = new Set(registry.fastTrack.publishRebaseNoticeTo);
  const occupiedSurfaces = options.occupiedSurfaces ?? {};

  const rejectedProposals = [];
  const fastTrackTasks = [];
  const standardTasks = [];

  for (let inputIndex = 0; inputIndex < tasks.length; inputIndex += 1) {
    const task = tasks[inputIndex];
    const touchedSurfaces = resolveTaskSurfaces(registry, task);
    const violations = findInvariantViolations(touchedSurfaces, task);

    if (violations.length > 0) {
      rejectedProposals.push({
        taskId: task.id,
        loop: task.loop,
        priority: task.priority ?? 'P2',
        violations,
      });
      continue;
    }

    const enriched = {
      task,
      inputIndex,
      loopOrder: task.loopOrder ?? inputIndex,
      priority: task.priority ?? 'P2',
      touchedSurfaces,
      primarySurface: selectPrimarySurface(touchedSurfaces),
    };

    if (fastTrackPriorities.has(enriched.priority) && registry.fastTrack.bypassWaveLock) {
      fastTrackTasks.push(enriched);
    } else {
      standardTasks.push(enriched);
    }
  }

  // Build fast-track blocks and rebase notices for lower-priority tasks on the same surface
  const fastTrackBlocks = [];
  const rebaseNotices = [];

  for (const item of fastTrackTasks) {
    const surfaceIds = item.touchedSurfaces.map((entry) => entry.surface.id);
    fastTrackBlocks.push({
      taskId: item.task.id,
      loop: item.task.loop,
      priority: item.priority,
      surfaceIds,
      bypassedWaveLock: true,
      requiresManualApproval: registry.fastTrack.requireManualApproval,
      targetFiles: (item.task.targetFiles ?? []).map(normalizeRepoPath),
    });

    for (const surfaceId of surfaceIds) {
      const affectedFromBatch = standardTasks
        .filter(
          (candidate) =>
            rebaseTargetPriorities.has(candidate.priority) &&
            candidate.touchedSurfaces.some((entry) => entry.surface.id === surfaceId)
        )
        .map((candidate) => candidate.task.id);

      const affectedFromOccupied = (occupiedSurfaces[surfaceId] ?? [])
        .filter((entry) => rebaseTargetPriorities.has(entry.priority ?? 'P2'))
        .map((entry) => entry.id);

      const affectedTaskIds = [...new Set([...affectedFromBatch, ...affectedFromOccupied])];
      if (affectedTaskIds.length > 0) {
        rebaseNotices.push({
          fastTrackTaskId: item.task.id,
          priority: item.priority,
          surfaceId,
          affectedTaskIds,
          message: `Fast-track ${item.priority} task ${item.task.id} bypassed wave lock on "${surfaceId}"; rebase required for: ${affectedTaskIds.join(', ')}`,
        });
      }
    }
  }

  // Deduplicate identical edits across standard tasks
  const dedupeKeyToItems = new Map();
  for (const item of standardTasks) {
    if (!item.primarySurface) {
      continue;
    }
    const edits = item.task.edits ?? [];
    for (const edit of edits) {
      if (!edit.symbol || !edit.changeKey) {
        continue;
      }
      const key = buildEditDeduplicationKey(item.primarySurface, edit);
      if (!dedupeKeyToItems.has(key)) {
        dedupeKeyToItems.set(key, []);
      }
      dedupeKeyToItems.get(key).push({ item, edit });
    }
  }

  const deduplicatedGroups = [];
  const mergedAwayTaskIds = new Set();
  const mergedIntoByLeadId = new Map();

  for (const [dedupeKey, entries] of dedupeKeyToItems.entries()) {
    const uniqueTaskIds = [...new Set(entries.map((entry) => entry.item.task.id))];
    if (uniqueTaskIds.length < 2) {
      continue;
    }
    const leadItem = entries[0].item;
    const secondaryIds = uniqueTaskIds.filter((id) => id !== leadItem.task.id);
    for (const secondaryId of secondaryIds) {
      mergedAwayTaskIds.add(secondaryId);
    }

    const existingMerged = mergedIntoByLeadId.get(leadItem.task.id) ?? new Set([leadItem.task.id]);
    for (const id of uniqueTaskIds) {
      existingMerged.add(id);
    }
    mergedIntoByLeadId.set(leadItem.task.id, existingMerged);

    deduplicatedGroups.push({
      dedupeKey,
      surfaceId: leadItem.primarySurface.id,
      file: normalizeRepoPath(entries[0].edit.file),
      line: entries[0].edit.line ?? null,
      symbol: entries[0].edit.symbol,
      changeKey: entries[0].edit.changeKey,
      leadTaskId: leadItem.task.id,
      mergedTaskIds: uniqueTaskIds,
      loops: [...new Set(entries.map((entry) => entry.item.task.loop))],
    });
  }

  // Assign remaining standard tasks to waves and group by surface into execution blocks
  const waveBuckets = new Map();
  for (const waveDef of registry.waves) {
    waveBuckets.set(waveDef.wave, {
      wave: waveDef.wave,
      id: waveDef.id,
      name: waveDef.name,
      dependsOn: waveDef.dependsOn,
      blocksBySurface: new Map(),
    });
  }

  for (const item of standardTasks) {
    if (mergedAwayTaskIds.has(item.task.id)) {
      continue;
    }
    if (!item.primarySurface) {
      continue;
    }

    const assignedWave = Math.max(
      ...item.touchedSurfaces.map((entry) => entry.surface.defaultWave)
    );
    const bucket = waveBuckets.get(assignedWave);
    if (!bucket) {
      continue;
    }

    const surfaceId = item.primarySurface.id;
    if (!bucket.blocksBySurface.has(surfaceId)) {
      bucket.blocksBySurface.set(surfaceId, {
        surfaceId,
        surfaceName: item.primarySurface.name,
        collisionSurface: item.primarySurface.collisionSurface,
        requiresManualApproval: registry.governance.requireManualApprovalForCompliantTasks,
        tasks: [],
      });
    }

    const mergedIds = mergedIntoByLeadId.has(item.task.id)
      ? [...mergedIntoByLeadId.get(item.task.id)]
      : [item.task.id];

    const mergedLoops =
      mergedIds.length > 1
        ? [
            ...new Set(
              standardTasks
                .filter((candidate) => mergedIds.includes(candidate.task.id))
                .map((candidate) => candidate.task.loop)
            ),
          ]
        : [item.task.loop];

    bucket.blocksBySurface.get(surfaceId).tasks.push({
      id: item.task.id,
      loop: item.task.loop,
      loops: mergedLoops,
      priority: item.priority,
      loopOrder: item.loopOrder,
      mergedTaskIds: mergedIds,
      targetFiles: (item.task.targetFiles ?? []).map(normalizeRepoPath),
    });
  }

  const waves = [...waveBuckets.values()]
    .sort((a, b) => a.wave - b.wave)
    .map((bucket) => ({
      wave: bucket.wave,
      id: bucket.id,
      name: bucket.name,
      dependsOn: bucket.dependsOn,
      blocks: [...bucket.blocksBySurface.values()].map((block) => ({
        ...block,
        tasks: block.tasks.sort((a, b) => {
          if (a.loop === b.loop) {
            return a.loopOrder - b.loopOrder;
          }
          return a.loopOrder - b.loopOrder;
        }),
      })),
    }));

  const scheduledBlockCount = waves.reduce((sum, wave) => sum + wave.blocks.length, 0);

  return {
    ok: true,
    fastTrackBlocks,
    waves,
    rejectedProposals,
    deduplicatedGroups,
    rebaseNotices,
    summary: {
      inputTaskCount: tasks.length,
      fastTrackCount: fastTrackBlocks.length,
      scheduledBlockCount,
      deduplicatedCount: mergedAwayTaskIds.size,
      rejectedCount: rejectedProposals.length,
      rebaseNoticeCount: rebaseNotices.length,
    },
  };
}

/**
 * Loads, parses, and validates .github/loop-surfaces.json from disk.
 */
export function validateLoopSurfacesFile(
  registryPath = DEFAULT_REGISTRY_PATH,
  repoRoot = DEFAULT_REPO_ROOT
) {
  if (!existsSync(registryPath)) {
    throw new Error(`Loop surfaces registry not found at ${registryPath}`);
  }

  const raw = readFileSync(registryPath, 'utf8');
  let parsedJson;
  try {
    parsedJson = JSON.parse(raw);
  } catch (error) {
    throw new Error(`Failed to parse ${registryPath} as JSON: ${error.message}`);
  }

  const result = validateRegistry(parsedJson, repoRoot);
  if (!result.ok) {
    throw new Error(
      `Loop surfaces registry validation failed:\n${result.errors.map((e) => `  - ${e}`).join('\n')}`
    );
  }

  return result;
}

/**
 * Generates the static wave plan directly from the registry definition.
 */
export function buildStaticWavePlan(registry) {
  const surfaceById = new Map(registry.surfaces.map((surface) => [surface.id, surface]));
  return registry.waves
    .slice()
    .sort((a, b) => a.wave - b.wave)
    .map((wave) => ({
      wave: wave.wave,
      id: wave.id,
      name: wave.name,
      dependsOn: wave.dependsOn,
      blocks: wave.surfaces.map((surfaceId) => {
        const surface = surfaceById.get(surfaceId);
        return {
          surfaceId: surface.id,
          surfaceName: surface.name,
          collisionSurface: surface.collisionSurface,
          dependsOnSurfaces: surface.dependsOnSurfaces,
          invariantIds: surface.invariants.map((inv) => inv.id),
          requiresManualApproval: registry.governance.requireManualApprovalForCompliantTasks,
        };
      }),
    }));
}

const isDirectExecution =
  process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;

if (isDirectExecution) {
  try {
    const showPlan = process.argv.includes('--plan');
    const result = validateLoopSurfacesFile();
    if (showPlan) {
      const plan = buildStaticWavePlan(result.registry);
      console.log(JSON.stringify({ stats: result.stats, waves: plan }, null, 2));
    } else {
      console.log(
        `Loop surfaces registry valid (${result.stats.surfaceCount} surfaces, ${result.stats.collisionSurfaceCount} collision surfaces, ${result.stats.waveCount} waves, ${result.stats.scannedFileCount} src files mapped, 0 orphans).`
      );
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

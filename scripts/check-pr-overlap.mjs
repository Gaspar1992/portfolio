#!/usr/bin/env node

/**
 * PR surface classifier, wave/dependency merge coordinator, invariant checker,
 * file-overlap detector, and P0/P1 fast-track lane coordinator.
 *
 * - Classifies changed files against `.github/loop-surfaces.json`
 * - Compares the current PR against all open PRs targeting `main`
 * - Computes exact file overlap percentages, shared functional surfaces, and pending dependencies
 * - Evaluates architectural invariants (`requiredOperations` / `forbiddenOperations`)
 * - Orders merge queues by fast-track lane, wave (0 -> 1 -> 2), `dependsOnSurfaces`, and priority
 * - Routes P0/P1/hotfix PRs into `lane:fast-track` without batching delays or manual approvals
 * - Syncs structured labels (`surface:*`, `overlap:detected`, `batch:candidate`, `lane:fast-track`)
 * - Publishes or updates a single idempotent coordination comment per PR
 */

import { appendFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export const DEFAULT_SURFACE_CONFIG_PATH = join(__dirname, '..', '.github', 'loop-surfaces.json');
export const COMMENT_MARKER = '<!-- pr-surface-overlap-coordinator -->';
export const MAX_INLINE_SHARED_FILES = 12;
export const SNAPSHOT_SCHEMA_VERSION = 1;

const SURFACE_ID_REGEX = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export const PRIORITY_RANKS = Object.freeze({
  p0: 0,
  p1: 1,
  hotfix: 2,
  p2: 3,
  p3: 4,
  normal: 5,
});

export function normalizeFilePath(filePath) {
  return String(filePath ?? '')
    .trim()
    .replaceAll('\\', '/')
    .replace(/^\.\//, '')
    .replace(/^\/+/, '');
}

function escapeRegExp(value) {
  return value.replace(/[.+^${}()|[\]\\]/g, '\\$&');
}

export function globToRegExp(pattern) {
  const normalized = normalizeFilePath(pattern);
  let regexSource = '^';

  for (let i = 0; i < normalized.length; i += 1) {
    const char = normalized[i];
    const next = normalized[i + 1];
    const afterNext = normalized[i + 2];

    if (char === '*' && next === '*') {
      if (afterNext === '/') {
        regexSource += '(?:.*/)?';
        i += 2;
      } else {
        regexSource += '.*';
        i += 1;
      }
      continue;
    }

    if (char === '*') {
      regexSource += '[^/]*';
      continue;
    }

    if (char === '?') {
      regexSource += '[^/]';
      continue;
    }

    regexSource += escapeRegExp(char);
  }

  regexSource += '$';
  return new RegExp(regexSource);
}

export function matchesPattern(filePath, pattern) {
  const normalizedPath = normalizeFilePath(filePath);
  if (!normalizedPath) return false;
  return globToRegExp(pattern).test(normalizedPath);
}

export function matchesSurfacePatterns(filePath, patterns) {
  const normalizedPath = normalizeFilePath(filePath);
  if (!normalizedPath) return false;

  let matchedPositive = false;
  for (const rawPattern of patterns ?? []) {
    if (rawPattern.startsWith('!')) {
      const exclusion = rawPattern.slice(1);
      if (exclusion && matchesPattern(normalizedPath, exclusion)) {
        return false;
      }
    } else if (matchesPattern(normalizedPath, rawPattern)) {
      matchedPositive = true;
    }
  }

  return matchedPositive;
}

function assertNonEmptyString(value, fieldName) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new Error(`Invalid surface config: "${fieldName}" must be a non-empty string.`);
  }
  return value.trim();
}

function assertNonEmptyStringArray(value, fieldName) {
  if (!Array.isArray(value) || value.length === 0) {
    throw new Error(`Invalid surface config: "${fieldName}" must be a non-empty string array.`);
  }
  return value.map((item, idx) => assertNonEmptyString(item, `${fieldName}[${idx}]`));
}

function assertOptionalStringArray(value, fieldName) {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    throw new Error(`Invalid surface config: "${fieldName}" must be a string array.`);
  }
  return value.map((item, idx) => assertNonEmptyString(item, `${fieldName}[${idx}]`));
}

function validateOperationRule(rule, fieldName) {
  if (!rule || typeof rule !== 'object' || Array.isArray(rule)) {
    throw new Error(`Invalid surface config: "${fieldName}" must be an object.`);
  }
  const file = assertNonEmptyString(rule.file, `${fieldName}.file`);
  const action = assertNonEmptyString(rule.action, `${fieldName}.action`);
  const validated = { file, action };
  if (rule.symbol !== undefined) {
    validated.symbol = assertNonEmptyString(rule.symbol, `${fieldName}.symbol`);
  }
  if (rule.condition !== undefined) {
    validated.condition = assertNonEmptyString(rule.condition, `${fieldName}.condition`);
  }
  if (rule.reason !== undefined) {
    validated.reason = assertNonEmptyString(rule.reason, `${fieldName}.reason`);
  }
  return validated;
}

function validateInvariant(entry, fieldName) {
  if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
    throw new Error(`Invalid surface config: "${fieldName}" must be an object.`);
  }
  const id = assertNonEmptyString(entry.id, `${fieldName}.id`);
  const description = assertNonEmptyString(entry.description, `${fieldName}.description`);
  const targetFiles = assertNonEmptyStringArray(entry.targetFiles, `${fieldName}.targetFiles`);
  const enforcedDirection = assertNonEmptyString(
    entry.enforcedDirection,
    `${fieldName}.enforcedDirection`
  );

  const requiredOperations = Array.isArray(entry.requiredOperations)
    ? entry.requiredOperations.map((op, idx) =>
        validateOperationRule(op, `${fieldName}.requiredOperations[${idx}]`)
      )
    : [];
  const forbiddenOperations = Array.isArray(entry.forbiddenOperations)
    ? entry.forbiddenOperations.map((op, idx) =>
        validateOperationRule(op, `${fieldName}.forbiddenOperations[${idx}]`)
      )
    : [];

  return {
    id,
    description,
    targetFiles,
    enforcedDirection,
    requiredOperations,
    forbiddenOperations,
  };
}

export function validateSurfaceConfig(rawConfig) {
  if (!rawConfig || typeof rawConfig !== 'object' || Array.isArray(rawConfig)) {
    throw new Error('Invalid surface config: root value must be a JSON object.');
  }

  if (rawConfig.version !== 1) {
    throw new Error('Invalid surface config: "version" must be 1.');
  }

  const baseBranch = assertNonEmptyString(rawConfig.baseBranch ?? 'main', 'baseBranch');

  if (
    !rawConfig.labels ||
    typeof rawConfig.labels !== 'object' ||
    Array.isArray(rawConfig.labels)
  ) {
    throw new Error('Invalid surface config: "labels" must be an object.');
  }

  const labels = {
    surfacePrefix: assertNonEmptyString(rawConfig.labels.surfacePrefix, 'labels.surfacePrefix'),
    overlap: assertNonEmptyString(rawConfig.labels.overlap, 'labels.overlap'),
    batchCandidate: assertNonEmptyString(rawConfig.labels.batchCandidate, 'labels.batchCandidate'),
    fastTrack: assertNonEmptyString(rawConfig.labels.fastTrack, 'labels.fastTrack'),
  };

  if (
    !rawConfig.fastTrack ||
    typeof rawConfig.fastTrack !== 'object' ||
    Array.isArray(rawConfig.fastTrack)
  ) {
    throw new Error('Invalid surface config: "fastTrack" must be an object.');
  }

  const fastTrack = {
    priorities:
      rawConfig.fastTrack.priorities !== undefined
        ? assertNonEmptyStringArray(rawConfig.fastTrack.priorities, 'fastTrack.priorities')
        : ['P0', 'P1'],
    labels: assertNonEmptyStringArray(rawConfig.fastTrack.labels, 'fastTrack.labels').map((item) =>
      item.toLowerCase()
    ),
    branchPrefixes: assertNonEmptyStringArray(
      rawConfig.fastTrack.branchPrefixes,
      'fastTrack.branchPrefixes'
    ).map((item) => item.toLowerCase()),
    bypassWaveLock: rawConfig.fastTrack.bypassWaveLock ?? true,
    requireManualApproval: rawConfig.fastTrack.requireManualApproval ?? false,
    publishRebaseNoticeTo: assertOptionalStringArray(
      rawConfig.fastTrack.publishRebaseNoticeTo ?? ['P2', 'P3'],
      'fastTrack.publishRebaseNoticeTo'
    ),
  };

  if (!Array.isArray(rawConfig.surfaces) || rawConfig.surfaces.length === 0) {
    throw new Error('Invalid surface config: "surfaces" must be a non-empty array.');
  }

  const seenIds = new Set();
  const surfaces = rawConfig.surfaces.map((entry, idx) => {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
      throw new Error(`Invalid surface config: "surfaces[${idx}]" must be an object.`);
    }

    const id = assertNonEmptyString(entry.id, `surfaces[${idx}].id`);
    if (!SURFACE_ID_REGEX.test(id)) {
      throw new Error(
        `Invalid surface config: "surfaces[${idx}].id" ("${id}") must be lowercase kebab-case.`
      );
    }
    if (seenIds.has(id)) {
      throw new Error(`Invalid surface config: duplicate surface id "${id}".`);
    }
    seenIds.add(id);

    const name = assertNonEmptyString(entry.name ?? entry.description, `surfaces[${idx}].name`);
    const description =
      typeof entry.description === 'string' && entry.description.trim()
        ? entry.description.trim()
        : name;

    const rawPatterns = entry.filePatterns ?? entry.patterns;
    const filePatterns = assertNonEmptyStringArray(rawPatterns, `surfaces[${idx}].filePatterns`);
    if (!filePatterns.some((pattern) => !pattern.startsWith('!'))) {
      throw new Error(
        `Invalid surface config: "surfaces[${idx}].filePatterns" must include at least one positive pattern.`
      );
    }

    let defaultWave = null;
    if (entry.defaultWave !== undefined && entry.defaultWave !== null) {
      if (!Number.isInteger(entry.defaultWave) || entry.defaultWave < 0) {
        throw new Error(
          `Invalid surface config: "surfaces[${idx}].defaultWave" must be a non-negative integer.`
        );
      }
      defaultWave = entry.defaultWave;
    }

    const collisionSurface = Boolean(entry.collisionSurface);
    const auxiliary = Boolean(entry.auxiliary);
    const dependsOnSurfaces = assertOptionalStringArray(
      entry.dependsOnSurfaces,
      `surfaces[${idx}].dependsOnSurfaces`
    );

    if (entry.invariants !== undefined && !Array.isArray(entry.invariants)) {
      throw new Error(`Invalid surface config: "surfaces[${idx}].invariants" must be an array.`);
    }
    const invariants = (entry.invariants ?? []).map((inv, invIdx) =>
      validateInvariant(inv, `surfaces[${idx}].invariants[${invIdx}]`)
    );

    return {
      id,
      name,
      description,
      auxiliary,
      collisionSurface,
      defaultWave,
      dependsOnSurfaces,
      filePatterns,
      patterns: filePatterns,
      invariants,
    };
  });

  for (const surface of surfaces) {
    for (const depId of surface.dependsOnSurfaces) {
      if (!seenIds.has(depId)) {
        throw new Error(
          `Invalid surface config: surface "${surface.id}" depends on unknown surface "${depId}".`
        );
      }
    }
  }

  const waves = [];
  if (rawConfig.waves !== undefined) {
    if (!Array.isArray(rawConfig.waves) || rawConfig.waves.length === 0) {
      throw new Error('Invalid surface config: "waves" must be a non-empty array.');
    }
    const seenWaves = new Set();
    for (let idx = 0; idx < rawConfig.waves.length; idx += 1) {
      const entry = rawConfig.waves[idx];
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) {
        throw new Error(`Invalid surface config: "waves[${idx}]" must be an object.`);
      }
      if (!Number.isInteger(entry.wave) || entry.wave < 0) {
        throw new Error(
          `Invalid surface config: "waves[${idx}].wave" must be a non-negative integer.`
        );
      }
      if (seenWaves.has(entry.wave)) {
        throw new Error(`Invalid surface config: duplicate wave number ${entry.wave}.`);
      }
      seenWaves.add(entry.wave);

      const id = assertNonEmptyString(entry.id, `waves[${idx}].id`);
      const name = assertNonEmptyString(entry.name, `waves[${idx}].name`);
      const description = typeof entry.description === 'string' ? entry.description.trim() : '';
      const dependsOn = Array.isArray(entry.dependsOn) ? entry.dependsOn : [];
      for (const depWave of dependsOn) {
        if (!Number.isInteger(depWave) || depWave < 0 || depWave >= entry.wave) {
          throw new Error(
            `Invalid surface config: "waves[${idx}].dependsOn" contains invalid wave ${depWave}.`
          );
        }
      }
      const waveSurfaces = assertNonEmptyStringArray(entry.surfaces, `waves[${idx}].surfaces`);
      for (const surfaceId of waveSurfaces) {
        if (!seenIds.has(surfaceId)) {
          throw new Error(
            `Invalid surface config: wave ${entry.wave} references unknown surface "${surfaceId}".`
          );
        }
      }
      waves.push({
        wave: entry.wave,
        id,
        name,
        description,
        dependsOn,
        surfaces: waveSurfaces,
      });
    }
  }

  return {
    version: 1,
    baseBranch,
    labels,
    fastTrack,
    governance: rawConfig.governance ?? null,
    waves,
    surfaces,
  };
}

export function loadSurfaceConfig(configPath = DEFAULT_SURFACE_CONFIG_PATH) {
  const raw = readFileSync(configPath, 'utf8');
  return validateSurfaceConfig(JSON.parse(raw));
}

export function extractLabelNames(labels) {
  if (!Array.isArray(labels)) return [];
  const names = [];
  for (const item of labels) {
    if (typeof item === 'string' && item.trim()) {
      names.push(item.trim());
    } else if (
      item &&
      typeof item === 'object' &&
      typeof item.name === 'string' &&
      item.name.trim()
    ) {
      names.push(item.name.trim());
    }
  }
  return [...new Set(names)];
}

export function classifyFiles(files, config) {
  const normalizedFiles = [...new Set((files ?? []).map(normalizeFilePath).filter(Boolean))];
  const matched = [];

  for (const surface of config.surfaces) {
    const patterns = surface.filePatterns ?? surface.patterns ?? [];
    const isMatched = normalizedFiles.some((filePath) =>
      matchesSurfacePatterns(filePath, patterns)
    );
    if (isMatched) {
      matched.push(surface.id);
    }
  }

  return matched.sort();
}

export function detectPriorityLane(pr, config) {
  const labelNames = extractLabelNames(pr?.labels);
  const lowerLabels = new Set(labelNames.map((label) => label.toLowerCase()));
  const headRef = String(pr?.headRef ?? pr?.head?.ref ?? '').trim();
  const lowerHeadRef = headRef.toLowerCase();

  if (lowerLabels.has('priority:p0')) {
    return {
      tier: 'p0',
      rank: PRIORITY_RANKS.p0,
      isFastTrack: true,
      reason: 'label:priority:p0',
    };
  }

  if (lowerLabels.has('priority:p1')) {
    return {
      tier: 'p1',
      rank: PRIORITY_RANKS.p1,
      isFastTrack: true,
      reason: 'label:priority:p1',
    };
  }

  for (const fastTrackLabel of config.fastTrack.labels) {
    if (lowerLabels.has(fastTrackLabel)) {
      return {
        tier: 'hotfix',
        rank: PRIORITY_RANKS.hotfix,
        isFastTrack: true,
        reason: `label:${fastTrackLabel}`,
      };
    }
  }

  for (const prefix of config.fastTrack.branchPrefixes) {
    if (lowerHeadRef.startsWith(prefix)) {
      return {
        tier: 'hotfix',
        rank: PRIORITY_RANKS.hotfix,
        isFastTrack: true,
        reason: `branch:${prefix}`,
      };
    }
  }

  if (lowerLabels.has('priority:p2')) {
    return {
      tier: 'p2',
      rank: PRIORITY_RANKS.p2,
      isFastTrack: false,
      reason: 'label:priority:p2',
    };
  }

  if (lowerLabels.has('priority:p3')) {
    return {
      tier: 'p3',
      rank: PRIORITY_RANKS.p3,
      isFastTrack: false,
      reason: 'label:priority:p3',
    };
  }

  return {
    tier: 'normal',
    rank: PRIORITY_RANKS.normal,
    isFastTrack: false,
    reason: 'default',
  };
}

export function calculateFileOverlap(currentFiles, otherFiles) {
  const currentSet = new Set((currentFiles ?? []).map(normalizeFilePath).filter(Boolean));
  const otherSet = new Set((otherFiles ?? []).map(normalizeFilePath).filter(Boolean));

  const sharedFiles = [...currentSet].filter((filePath) => otherSet.has(filePath)).sort();
  const sharedCount = sharedFiles.length;
  const currentFileCount = currentSet.size;
  const otherFileCount = otherSet.size;

  const overlapPercentage =
    currentFileCount > 0 ? Number(((sharedCount / currentFileCount) * 100).toFixed(1)) : 0;
  const otherOverlapPercentage =
    otherFileCount > 0 ? Number(((sharedCount / otherFileCount) * 100).toFixed(1)) : 0;

  return {
    sharedFiles,
    sharedCount,
    currentFileCount,
    otherFileCount,
    overlapPercentage,
    otherOverlapPercentage,
  };
}

function getSurfaceLookup(config) {
  return new Map((config.surfaces ?? []).map((surface) => [surface.id, surface]));
}

export function computeEffectiveWave(surfaceIds, config) {
  const surfaceById = getSurfaceLookup(config);
  const matched = (surfaceIds ?? []).map((id) => surfaceById.get(id)).filter(Boolean);
  const functionalWaves = matched
    .filter((surface) => !surface.auxiliary && Number.isInteger(surface.defaultWave))
    .map((surface) => surface.defaultWave);

  if (functionalWaves.length > 0) {
    return Math.min(...functionalWaves);
  }

  const auxiliaryWaves = matched
    .filter((surface) => surface.auxiliary && Number.isInteger(surface.defaultWave))
    .map((surface) => surface.defaultWave);

  if (auxiliaryWaves.length > 0) {
    return Math.min(...auxiliaryWaves);
  }

  return null;
}

export function evaluateInvariants(files, surfaceIds, config, edits = []) {
  const normalizedFiles = [...new Set((files ?? []).map(normalizeFilePath).filter(Boolean))];
  const fileSet = new Set(normalizedFiles);
  const surfaceById = getSurfaceLookup(config);
  const alerts = [];
  const seenKeys = new Set();

  function addAlert(alert) {
    const key = `${alert.invariantId}::${alert.surfaceId}::${alert.reason}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    alerts.push(alert);
  }

  for (const surfaceId of surfaceIds ?? []) {
    const surface = surfaceById.get(surfaceId);
    if (!surface || !Array.isArray(surface.invariants) || surface.invariants.length === 0) {
      continue;
    }

    const patterns = surface.filePatterns ?? surface.patterns ?? [];

    for (const invariant of surface.invariants) {
      const targetFiles = (invariant.targetFiles ?? []).map(normalizeFilePath);
      const touchedTargetFiles = targetFiles.filter((filePath) => fileSet.has(filePath));
      const touchedSurfaceTargetFiles = touchedTargetFiles.filter((filePath) =>
        matchesSurfacePatterns(filePath, patterns)
      );

      const requiredOps = invariant.requiredOperations ?? [];
      const forbiddenOps = invariant.forbiddenOperations ?? [];

      // 1. Check requiredOperations when PR touches target files belonging to this surface
      if (requiredOps.length > 0 && touchedSurfaceTargetFiles.length > 0) {
        const missingRequiredFiles = [
          ...new Set(
            requiredOps
              .map((op) => normalizeFilePath(op.file))
              .filter((reqFile) => !fileSet.has(reqFile))
          ),
        ];

        if (missingRequiredFiles.length > 0) {
          const matchingForbidden = forbiddenOps.find(
            (op) =>
              op.action === 'edit-in-place-without-extraction' &&
              fileSet.has(normalizeFilePath(op.file))
          );
          addAlert({
            invariantId: invariant.id,
            surfaceId: surface.id,
            files: touchedSurfaceTargetFiles,
            missingRequiredFiles,
            enforcedDirection: invariant.enforcedDirection,
            reason:
              matchingForbidden?.reason ??
              `El PR modifica ${touchedSurfaceTargetFiles.join(', ')} sin incluir los archivos requeridos por la invariante (${missingRequiredFiles.join(', ')}).`,
          });
        }
      }

      // 2. Check forbiddenOperations against explicit edits and file-level contradictions
      for (const forbidden of forbiddenOps) {
        const forbiddenFile = normalizeFilePath(forbidden.file);

        for (const edit of edits ?? []) {
          const editFile = normalizeFilePath(edit.file);
          if (editFile !== forbiddenFile) continue;
          if (forbidden.action !== edit.action) continue;
          if (forbidden.symbol && forbidden.symbol !== edit.symbol) continue;
          if (forbidden.condition === 'increasesInitialBundle' && !edit.increasesInitialBundle) {
            continue;
          }
          addAlert({
            invariantId: invariant.id,
            surfaceId: surface.id,
            files: [editFile],
            missingRequiredFiles: [],
            enforcedDirection: invariant.enforcedDirection,
            reason: forbidden.reason ?? invariant.description,
          });
        }

        if (!fileSet.has(forbiddenFile)) continue;

        if (forbidden.action === 'inline-into-initial-styles') {
          addAlert({
            invariantId: invariant.id,
            surfaceId: surface.id,
            files: [forbiddenFile],
            missingRequiredFiles: [],
            enforcedDirection: invariant.enforcedDirection,
            reason: forbidden.reason ?? invariant.description,
          });
        } else if (
          forbidden.action === 'add' &&
          forbiddenFile === 'src/app/app.html' &&
          surface.id === 'print-stylesheet'
        ) {
          addAlert({
            invariantId: invariant.id,
            surfaceId: surface.id,
            files: [forbiddenFile],
            missingRequiredFiles: [],
            enforcedDirection: invariant.enforcedDirection,
            reason: forbidden.reason ?? invariant.description,
          });
        }
      }
    }
  }

  return alerts;
}

function normalizePullRequest(pr, config) {
  const files = [...new Set((pr?.files ?? []).map(normalizeFilePath).filter(Boolean))].sort();
  const labels = extractLabelNames(pr?.labels);
  const headRef = String(pr?.headRef ?? pr?.head?.ref ?? '').trim();
  const baseRef = String(pr?.baseRef ?? pr?.base?.ref ?? config.baseBranch).trim();
  const surfaces = classifyFiles(files, config);
  const surfaceById = getSurfaceLookup(config);
  const surfaceSet = new Set(surfaces);

  const collisionSurfaces = surfaces.filter((id) => surfaceById.get(id)?.collisionSurface);
  const dependsOnSurfaces = [
    ...new Set(
      surfaces.flatMap((id) =>
        (surfaceById.get(id)?.dependsOnSurfaces ?? []).filter((depId) => !surfaceSet.has(depId))
      )
    ),
  ].sort();

  const effectiveWave = computeEffectiveWave(surfaces, config);
  const waveInfo =
    effectiveWave !== null
      ? ((config.waves ?? []).find((w) => w.wave === effectiveWave) ?? null)
      : null;
  const invariantAlerts = evaluateInvariants(files, surfaces, config, pr?.edits);

  return {
    number: Number(pr.number),
    title: String(pr.title ?? '').trim(),
    url: String(pr.url ?? pr.html_url ?? '').trim(),
    headRef,
    baseRef,
    createdAt: String(pr.createdAt ?? pr.created_at ?? '').trim(),
    labels,
    files,
    fileCount: files.length,
    surfaces,
    collisionSurfaces,
    dependsOnSurfaces,
    effectiveWave,
    waveInfo,
    invariantAlerts,
    priority: detectPriorityLane({ labels, headRef }, config),
  };
}

function parseTimestamp(isoString) {
  if (!isoString) return Number.MAX_SAFE_INTEGER;
  const parsed = Date.parse(isoString);
  return Number.isFinite(parsed) ? parsed : Number.MAX_SAFE_INTEGER;
}

function getWaveSortKey(pr) {
  return Number.isInteger(pr?.effectiveWave) ? pr.effectiveWave : Number.MAX_SAFE_INTEGER;
}

function prDependsOnPeer(dependentPr, providerPr) {
  const deps = dependentPr?.dependsOnSurfaces ?? [];
  const providerSurfaces = new Set(providerPr?.surfaces ?? []);
  return deps.some((depId) => providerSurfaces.has(depId));
}

export function comparePrMergePriority(a, b) {
  const aFastTrack = Boolean(a.priority?.isFastTrack);
  const bFastTrack = Boolean(b.priority?.isFastTrack);

  if (aFastTrack !== bFastTrack) {
    return aFastTrack ? -1 : 1;
  }

  if (aFastTrack && bFastTrack && a.priority.rank !== b.priority.rank) {
    return a.priority.rank - b.priority.rank;
  }

  const waveA = getWaveSortKey(a);
  const waveB = getWaveSortKey(b);
  if (waveA !== waveB) {
    return waveA - waveB;
  }

  const aDependsOnB = prDependsOnPeer(a, b);
  const bDependsOnA = prDependsOnPeer(b, a);
  if (aDependsOnB !== bDependsOnA) {
    return aDependsOnB ? 1 : -1;
  }

  if (a.priority.rank !== b.priority.rank) {
    return a.priority.rank - b.priority.rank;
  }

  const aHasInvariantAlerts = (a.invariantAlerts?.length ?? 0) > 0;
  const bHasInvariantAlerts = (b.invariantAlerts?.length ?? 0) > 0;
  if (aHasInvariantAlerts !== bHasInvariantAlerts) {
    return aHasInvariantAlerts ? 1 : -1;
  }

  const timeA = parseTimestamp(a.createdAt);
  const timeB = parseTimestamp(b.createdAt);
  if (timeA !== timeB) {
    return timeA - timeB;
  }

  if (a.fileCount !== b.fileCount) {
    return a.fileCount - b.fileCount;
  }

  return a.number - b.number;
}

export function analyzePullRequest(currentPrInput, openPrInputs, config) {
  const current = normalizePullRequest(currentPrInput, config);
  const currentSurfaceSet = new Set(current.surfaces);

  const peers = (openPrInputs ?? [])
    .map((pr) => normalizePullRequest(pr, config))
    .filter((pr) => pr.number !== current.number && pr.baseRef === config.baseBranch);

  const overlaps = [];
  const pendingDependencies = [];
  const dependentPeers = [];

  for (const peer of peers) {
    const fileOverlap = calculateFileOverlap(current.files, peer.files);
    const sharedSurfaces = peer.surfaces.filter((surfaceId) => currentSurfaceSet.has(surfaceId));

    const blockingSurfaces = peer.surfaces.filter((surfaceId) =>
      current.dependsOnSurfaces.includes(surfaceId)
    );
    if (blockingSurfaces.length > 0) {
      pendingDependencies.push({
        number: peer.number,
        title: peer.title,
        url: peer.url,
        createdAt: peer.createdAt,
        fileCount: peer.fileCount,
        surfaces: peer.surfaces,
        dependsOnSurfaces: peer.dependsOnSurfaces,
        effectiveWave: peer.effectiveWave,
        invariantAlerts: peer.invariantAlerts,
        priority: peer.priority,
        blockingSurfaces,
      });
    }

    const blockedByCurrentSurfaces = peer.dependsOnSurfaces.filter((surfaceId) =>
      currentSurfaceSet.has(surfaceId)
    );
    if (blockedByCurrentSurfaces.length > 0) {
      dependentPeers.push({
        number: peer.number,
        title: peer.title,
        url: peer.url,
        createdAt: peer.createdAt,
        fileCount: peer.fileCount,
        surfaces: peer.surfaces,
        dependsOnSurfaces: peer.dependsOnSurfaces,
        effectiveWave: peer.effectiveWave,
        invariantAlerts: peer.invariantAlerts,
        priority: peer.priority,
        blockedByCurrentSurfaces,
      });
    }

    if (fileOverlap.sharedCount > 0 || sharedSurfaces.length > 0) {
      overlaps.push({
        number: peer.number,
        title: peer.title,
        url: peer.url,
        headRef: peer.headRef,
        createdAt: peer.createdAt,
        fileCount: peer.fileCount,
        surfaces: peer.surfaces,
        collisionSurfaces: peer.collisionSurfaces,
        dependsOnSurfaces: peer.dependsOnSurfaces,
        effectiveWave: peer.effectiveWave,
        invariantAlerts: peer.invariantAlerts,
        priority: peer.priority,
        sharedFiles: fileOverlap.sharedFiles,
        sharedCount: fileOverlap.sharedCount,
        overlapPercentage: fileOverlap.overlapPercentage,
        otherOverlapPercentage: fileOverlap.otherOverlapPercentage,
        sharedSurfaces,
      });
    }
  }

  overlaps.sort((a, b) => {
    if (b.sharedCount !== a.sharedCount) return b.sharedCount - a.sharedCount;
    if (b.overlapPercentage !== a.overlapPercentage) {
      return b.overlapPercentage - a.overlapPercentage;
    }
    return comparePrMergePriority(a, b);
  });

  pendingDependencies.sort(comparePrMergePriority);

  const hasFileOverlap = overlaps.some((peer) => peer.sharedCount > 0);
  const hasSurfaceOverlap = overlaps.some((peer) => peer.sharedSurfaces.length > 0);
  const fastTrackPeers = overlaps.filter((peer) => peer.priority.isFastTrack);
  const lowerPriorityPeers = current.priority.isFastTrack
    ? overlaps.filter((peer) => peer.priority.rank > current.priority.rank)
    : [];
  const isBatchCandidate =
    !current.priority.isFastTrack && overlaps.some((peer) => !peer.priority.isFastTrack);

  const managedLabels = current.surfaces.map(
    (surfaceId) => `${config.labels.surfacePrefix}${surfaceId}`
  );
  if (hasFileOverlap) {
    managedLabels.push(config.labels.overlap);
  }
  if (isBatchCandidate) {
    managedLabels.push(config.labels.batchCandidate);
  }
  if (current.priority.isFastTrack) {
    managedLabels.push(config.labels.fastTrack);
  }

  const participantsByNumber = new Map();
  participantsByNumber.set(current.number, {
    number: current.number,
    title: current.title,
    url: current.url,
    createdAt: current.createdAt,
    fileCount: current.fileCount,
    surfaces: current.surfaces,
    dependsOnSurfaces: current.dependsOnSurfaces,
    effectiveWave: current.effectiveWave,
    invariantAlerts: current.invariantAlerts,
    priority: current.priority,
    isCurrent: true,
  });

  for (const peer of [...overlaps, ...pendingDependencies, ...dependentPeers]) {
    if (participantsByNumber.has(peer.number)) continue;
    participantsByNumber.set(peer.number, {
      number: peer.number,
      title: peer.title,
      url: peer.url,
      createdAt: peer.createdAt,
      fileCount: peer.fileCount,
      surfaces: peer.surfaces,
      dependsOnSurfaces: peer.dependsOnSurfaces,
      effectiveWave: peer.effectiveWave,
      invariantAlerts: peer.invariantAlerts,
      priority: peer.priority,
      isCurrent: false,
    });
  }

  const mergeParticipants = [...participantsByNumber.values()].sort(comparePrMergePriority);

  const alignedPeersOnAlertedSurfaces =
    current.invariantAlerts.length > 0
      ? overlaps.filter((peer) => {
          const alertedSurfaces = new Set(current.invariantAlerts.map((a) => a.surfaceId));
          return (
            peer.sharedSurfaces.some((id) => alertedSurfaces.has(id)) &&
            (peer.invariantAlerts?.length ?? 0) === 0
          );
        })
      : [];

  let recommendation;
  if (current.priority.isFastTrack) {
    recommendation =
      lowerPriorityPeers.length > 0
        ? `Fast-track (${current.priority.tier.toUpperCase()}): fusionar primero sin esperar agrupación ni aprobación manual. Los PRs de menor prioridad en colisión (${lowerPriorityPeers.map((p) => `#${p.number}`).join(', ')}) deberán actualizar su base tras esta fusión.`
        : `Fast-track (${current.priority.tier.toUpperCase()}): prioridad inmediata de fusión sin retrasos de agrupación ni bloqueo de ola.`;
  } else if (fastTrackPeers.length > 0) {
    const urgentRefs = fastTrackPeers.map((peer) => `#${peer.number}`).join(', ');
    recommendation = `Carril rápido activo en ${urgentRefs}: permite que la corrección urgente se fusione primero y actualiza/rebasea esta rama contra \`${config.baseBranch}\` después de su fusión.`;
  } else if (current.invariantAlerts.length > 0) {
    const invariantIds = current.invariantAlerts.map((a) => `\`${a.invariantId}\``).join(', ');
    recommendation =
      alignedPeersOnAlertedSurfaces.length > 0
        ? `Contradicción detectada con invariante(s) ${invariantIds}: fusionar primero el PR alineado con la invariante (${alignedPeersOnAlertedSurfaces.map((p) => `#${p.number}`).join(', ')}) y rebasar este PR conforme a la dirección exigida.`
        : `Contradicción detectada con invariante(s) ${invariantIds}: alinea los cambios con la dirección exigida antes de fusionar.`;
  } else if (pendingDependencies.length > 0) {
    const depRefs = pendingDependencies.map((p) => `#${p.number}`).join(', ');
    recommendation = `Dependencias de ola/superficie pendientes en ${depRefs}: fusionar primero los PRs fundacionales y rebasar esta rama antes de integrar.`;
  } else if (hasFileOverlap) {
    recommendation =
      'Solapamiento directo de archivos detectado: sigue el orden de fusión sugerido o consolida los cambios de la misma superficie en un bloque coherente para evitar descartes.';
  } else if (hasSurfaceOverlap) {
    recommendation =
      'Misma superficie funcional sin colisión directa de archivos: candidato a agrupación (`batch:candidate`) o fusión secuencial limpia.';
  } else {
    recommendation =
      'Sin solapamientos detectados con otros PRs abiertos contra la rama base. Puede avanzar con normalidad.';
  }

  return {
    pr: current,
    baseBranch: config.baseBranch,
    effectiveWave: current.effectiveWave,
    collisionSurfaces: current.collisionSurfaces,
    pendingDependencies,
    dependentPeers,
    invariantAlerts: current.invariantAlerts,
    hasFileOverlap,
    hasSurfaceOverlap,
    isBatchCandidate,
    overlaps,
    fastTrackPeers,
    lowerPriorityPeers,
    suggestedMergeOrder: mergeParticipants,
    managedLabels: [...new Set(managedLabels)],
    recommendation,
  };
}

export function analyzeOpenPullRequests(openPrInputs, config) {
  const targetedPrs = (openPrInputs ?? []).filter(
    (pr) => String(pr?.baseRef ?? pr?.base?.ref ?? config.baseBranch).trim() === config.baseBranch
  );
  return targetedPrs.map((pr) => analyzePullRequest(pr, targetedPrs, config));
}

export function isManagedLabel(labelName, config) {
  const normalized = String(labelName ?? '')
    .trim()
    .toLowerCase();
  if (!normalized) return false;

  const managedExact = new Set([
    config.labels.overlap.toLowerCase(),
    config.labels.batchCandidate.toLowerCase(),
    config.labels.fastTrack.toLowerCase(),
  ]);

  if (managedExact.has(normalized)) {
    return true;
  }

  return normalized.startsWith(config.labels.surfacePrefix.toLowerCase());
}

export function computeLabelDiff(existingLabels, desiredManagedLabels, config) {
  const existingNames = extractLabelNames(existingLabels);
  const existingLower = new Set(existingNames.map((label) => label.toLowerCase()));
  const desiredLower = new Set(desiredManagedLabels.map((label) => label.toLowerCase()));

  const toAdd = desiredManagedLabels.filter((label) => !existingLower.has(label.toLowerCase()));
  const toRemove = existingNames.filter(
    (label) => isManagedLabel(label, config) && !desiredLower.has(label.toLowerCase())
  );

  return { toAdd, toRemove };
}

function formatPriorityBadge(priority) {
  if (priority.isFastTrack) {
    return `\`${priority.tier.toUpperCase()}\` (fast-track)`;
  }
  return `\`${priority.tier}\``;
}

function formatPrLink(pr) {
  return pr.url ? `[#${pr.number}](${pr.url})` : `#${pr.number}`;
}

function formatWaveBadge(effectiveWave, waveInfo = null) {
  if (!Number.isInteger(effectiveWave)) {
    return '_Sin ola asignada_';
  }
  return waveInfo?.name
    ? `\`Wave ${effectiveWave}\` (${waveInfo.name})`
    : `\`Wave ${effectiveWave}\``;
}

export function formatCoordinationComment(analysis) {
  const {
    pr,
    overlaps,
    pendingDependencies = [],
    invariantAlerts = [],
    collisionSurfaces = [],
    hasFileOverlap,
    fastTrackPeers,
    suggestedMergeOrder,
    managedLabels,
    recommendation,
  } = analysis;

  const lines = [COMMENT_MARKER, '### Coordinación de superficie y solapamiento de PR', ''];
  const collisionSet = new Set(collisionSurfaces);

  const surfacesText =
    pr.surfaces.length > 0
      ? pr.surfaces
          .map((surfaceId) =>
            collisionSet.has(surfaceId)
              ? `\`surface:${surfaceId}\` _(alta colisión)_`
              : `\`surface:${surfaceId}\``
          )
          .join(', ')
      : '_Sin superficie crítica mapeada_';

  const waveText = formatWaveBadge(pr.effectiveWave, pr.waveInfo);
  const collisionText =
    collisionSurfaces.length > 0
      ? collisionSurfaces.map((surfaceId) => `\`${surfaceId}\``).join(', ')
      : '_Ninguna_';

  const pendingDepsText =
    pendingDependencies.length > 0
      ? pendingDependencies
          .map(
            (dep) =>
              `${formatPrLink(dep)} (${formatWaveBadge(dep.effectiveWave)} · ${dep.blockingSurfaces.map((s) => `\`${s}\``).join(', ')})`
          )
          .join(', ')
      : pr.dependsOnSurfaces?.length > 0
        ? `_Sin PRs abiertos bloqueando_ (depende de: ${pr.dependsOnSurfaces.map((s) => `\`${s}\``).join(', ')})`
        : '_Ninguna_';

  const laneText = pr.priority.isFastTrack
    ? `**Carril rápido (\`lane:fast-track\`)** — prioridad ${formatPriorityBadge(pr.priority)} (\`${pr.priority.reason}\`)`
    : `Estándar — prioridad ${formatPriorityBadge(pr.priority)}`;

  lines.push(`- **Superficies detectadas:** ${surfacesText}`);
  lines.push(`- **Ola detectada:** ${waveText}`);
  lines.push(`- **Superficies de alta colisión:** ${collisionText}`);
  lines.push(`- **Dependencias pendientes:** ${pendingDepsText}`);
  lines.push(`- **Carril y prioridad:** ${laneText}`);
  lines.push(`- **Archivos analizados:** ${pr.fileCount}`);
  lines.push(
    `- **Etiquetas gestionadas:** ${managedLabels.length > 0 ? managedLabels.map((l) => `\`${l}\``).join(', ') : '_Ninguna_'}`
  );
  lines.push('');

  if (fastTrackPeers.length > 0 && !pr.priority.isFastTrack) {
    lines.push(
      `> **Aviso de carril rápido:** ${fastTrackPeers.map((p) => formatPrLink(p)).join(', ')} tiene prioridad urgente sobre archivos o superficies compartidas. Actualiza la base de este PR tras su fusión.`
    );
    lines.push('');
  }

  if (invariantAlerts.length > 0) {
    lines.push('#### Alertas de invariantes');
    lines.push('');
    for (const alert of invariantAlerts) {
      const filesText = alert.files.map((filePath) => `\`${filePath}\``).join(', ');
      const missingText =
        alert.missingRequiredFiles.length > 0
          ? ` — faltan archivos requeridos: ${alert.missingRequiredFiles.map((f) => `\`${f}\``).join(', ')}`
          : '';
      lines.push(
        `- **\`${alert.invariantId}\`** (\`${alert.surfaceId}\` · ${filesText}${missingText}): ${alert.reason}`
      );
      lines.push(`  - _Dirección exigida:_ ${alert.enforcedDirection}`);
    }
    lines.push('');
  }

  if (overlaps.length === 0 && suggestedMergeOrder.length <= 1) {
    lines.push(`**Estado:** ${recommendation}`);
    lines.push('');
    lines.push('_Reporte automático no bloqueante generado por `scripts/check-pr-overlap.mjs`._');
    return `${lines.join('\n')}\n`;
  }

  if (overlaps.length > 0) {
    lines.push('#### PRs abiertos en solapamiento');
    lines.push('');
    lines.push(
      '| PR | Ola | Prioridad | Archivos compartidos | Solapamiento | Superficies en común |'
    );
    lines.push('| --- | --- | --- | --- | --- | --- |');

    for (const peer of overlaps) {
      const sharedSurfacesText =
        peer.sharedSurfaces.length > 0
          ? peer.sharedSurfaces.map((surfaceId) => `\`${surfaceId}\``).join(', ')
          : '—';
      const peerWaveText = Number.isInteger(peer.effectiveWave)
        ? `Wave ${peer.effectiveWave}`
        : '—';
      lines.push(
        `| ${formatPrLink(peer)} | ${peerWaveText} | ${formatPriorityBadge(peer.priority)} | ${peer.sharedCount}/${pr.fileCount} | ${peer.overlapPercentage.toFixed(1)}% | ${sharedSurfacesText} |`
      );
    }
    lines.push('');
  }

  if (hasFileOverlap) {
    lines.push('#### Archivos compartidos');
    lines.push('');
    for (const peer of overlaps) {
      if (peer.sharedCount === 0) continue;
      const visibleFiles = peer.sharedFiles.slice(0, MAX_INLINE_SHARED_FILES);
      const remaining = peer.sharedCount - visibleFiles.length;
      const fileList = visibleFiles.map((filePath) => `\`${filePath}\``).join(', ');
      const suffix = remaining > 0 ? ` _(+${remaining} más)_` : '';
      lines.push(
        `- **Con ${formatPrLink(peer)} (${peer.sharedCount}/${pr.fileCount} · ${peer.overlapPercentage.toFixed(1)}%):** ${fileList}${suffix}`
      );
    }
    lines.push('');
  }

  if (suggestedMergeOrder.length > 1) {
    lines.push('#### Orden sugerido de fusión');
    lines.push('');
    suggestedMergeOrder.forEach((item, index) => {
      const currentSuffix = item.isCurrent ? ' _(este PR)_' : '';
      const waveBadge = Number.isInteger(item.effectiveWave)
        ? `\`Wave ${item.effectiveWave}\` · `
        : '';
      const alertSuffix =
        (item.invariantAlerts?.length ?? 0) > 0 ? ' — ⚠️ alerta de invariante' : '';
      lines.push(
        `${index + 1}. ${formatPrLink(item)}${currentSuffix} — ${waveBadge}${formatPriorityBadge(item.priority)} (${item.fileCount} archivos)${alertSuffix}`
      );
    });
    lines.push('');
  }

  lines.push(`**Recomendación:** ${recommendation}`);
  lines.push('');
  lines.push('_Reporte automático no bloqueante generado por `scripts/check-pr-overlap.mjs`._');

  return `${lines.join('\n')}\n`;
}

function normalizeCachedComment(comment) {
  return {
    id: comment?.id ?? null,
    body: typeof comment?.body === 'string' ? comment.body : '',
  };
}

function normalizeFileDetail(file) {
  if (typeof file === 'string') {
    return {
      filename: file,
      previous_filename: null,
      status: 'modified',
      patch: '',
    };
  }
  return {
    filename: file?.filename ?? '',
    previous_filename: file?.previous_filename ?? null,
    status: file?.status ?? 'modified',
    patch: file?.patch ?? '',
  };
}

export function applyLabelDiff(existingLabels, diff) {
  const removeSet = new Set(diff?.toRemove ?? []);
  const nextLabels = (existingLabels ?? []).filter((label) => !removeSet.has(label));
  for (const label of diff?.toAdd ?? []) {
    if (!nextLabels.includes(label)) {
      nextLabels.push(label);
    }
  }
  return nextLabels;
}

export function writeCoordinationSnapshot(snapshotPath, snapshot) {
  if (!snapshotPath) return false;
  try {
    mkdirSync(dirname(snapshotPath), { recursive: true });
    writeFileSync(snapshotPath, `${JSON.stringify(snapshot, null, 2)}\n`, 'utf8');
    return true;
  } catch (err) {
    console.warn(
      `Failed to write PR coordination snapshot to ${snapshotPath}: ${err instanceof Error ? err.message : String(err)}`
    );
    return false;
  }
}

export async function upsertCoordinationComment(client, prNumber, body, { commentCache } = {}) {
  const comments = await client.listIssueComments(prNumber);
  const cacheKey = String(prNumber);
  const cachedEntries = comments.map(normalizeCachedComment);
  if (commentCache) {
    commentCache[cacheKey] = cachedEntries;
  }

  const existing = comments.find(
    (comment) => typeof comment?.body === 'string' && comment.body.includes(COMMENT_MARKER)
  );

  if (existing) {
    if (existing.body.trim() === body.trim()) {
      return { action: 'unchanged', commentId: existing.id };
    }
    const updated = await client.updateIssueComment(existing.id, body);
    if (commentCache) {
      commentCache[cacheKey] = cachedEntries.map((entry) =>
        entry.id === existing.id
          ? { id: updated?.id ?? existing.id, body: updated?.body ?? body }
          : entry
      );
    }
    return { action: 'updated', commentId: existing.id };
  }

  const created = await client.createIssueComment(prNumber, body);
  if (commentCache) {
    commentCache[cacheKey] = [
      ...cachedEntries,
      { id: created?.id ?? null, body: created?.body ?? body },
    ];
  }
  return { action: 'created', commentId: created?.id ?? null };
}

export async function syncPullRequestLabels(
  client,
  prNumber,
  existingLabels,
  desiredManagedLabels,
  config
) {
  const diff = computeLabelDiff(existingLabels, desiredManagedLabels, config);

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
  const parts = linkHeader.split(',');
  for (const part of parts) {
    const match = part.match(/<([^>]+)>;\s*rel="next"/);
    if (match) return match[1];
  }
  return null;
}

export function createGitHubClient({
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
    'User-Agent': 'portfolio-pr-coordination',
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
    async getPullRequest(prNumber) {
      const { data } = await request(`/pulls/${prNumber}`);
      return data;
    },
    async listPullRequestFileDetails(prNumber) {
      const files = await paginate(`/pulls/${prNumber}/files?per_page=100`);
      return files.filter((file) => Boolean(file?.filename)).map(normalizeFileDetail);
    },
    async listPullRequestFiles(prNumber) {
      const files = await this.listPullRequestFileDetails(prNumber);
      return files.map((file) => file.filename);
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

export async function coordinatePullRequests({
  client,
  prNumber,
  baseBranch,
  config,
  syncPeers = true,
  repository = '',
  snapshotPath = null,
}) {
  const effectiveConfig = baseBranch ? { ...config, baseBranch } : config;
  const rawOpenPrs = await client.listOpenPullRequests(effectiveConfig.baseBranch);

  const openPrList = [...rawOpenPrs];
  if (!openPrList.some((pr) => Number(pr.number) === Number(prNumber))) {
    const currentPr = await client.getPullRequest(prNumber);
    if (currentPr) {
      openPrList.push(currentPr);
    }
  }

  const hydratedEntries = await Promise.all(
    openPrList.map(async (pr) => {
      const rawFiles = client.listPullRequestFileDetails
        ? await client.listPullRequestFileDetails(pr.number)
        : await client.listPullRequestFiles(pr.number);
      const fileDetails = (Array.isArray(rawFiles) ? rawFiles : [])
        .map(normalizeFileDetail)
        .filter((file) => Boolean(file.filename));
      const filenames = fileDetails.map((file) => file.filename);
      const baseRecord = {
        number: pr.number,
        title: pr.title,
        url: pr.html_url ?? pr.url ?? '',
        headRef: pr.head?.ref ?? pr.headRef ?? '',
        baseRef: pr.base?.ref ?? pr.baseRef ?? effectiveConfig.baseBranch,
        createdAt: pr.created_at ?? pr.createdAt ?? '',
        labels: extractLabelNames(pr.labels),
      };

      return {
        analysisPr: {
          ...baseRecord,
          files: filenames,
        },
        snapshotPr: {
          ...baseRecord,
          mergedAt: pr.merged_at ?? pr.mergedAt ?? '',
          labels: [...baseRecord.labels],
          files: fileDetails,
        },
      };
    })
  );

  const hydratedPrs = hydratedEntries.map((entry) => entry.analysisPr);
  const snapshotOpenPrs = hydratedEntries.map((entry) => entry.snapshotPr);
  const snapshotPrByNumber = new Map(snapshotOpenPrs.map((pr) => [Number(pr.number), pr]));
  const issueComments = {};
  const snapshot = {
    schemaVersion: SNAPSHOT_SCHEMA_VERSION,
    repository: repository ?? '',
    baseBranch: effectiveConfig.baseBranch,
    prNumber: Number(prNumber),
    createdAt: new Date().toISOString(),
    openPrs: snapshotOpenPrs,
    issueComments,
  };

  const targetPr = hydratedPrs.find((pr) => Number(pr.number) === Number(prNumber));
  if (!targetPr) {
    throw new Error(`Pull Request #${prNumber} not found.`);
  }

  const analysis = analyzePullRequest(targetPr, hydratedPrs, effectiveConfig);
  const commentBody = formatCoordinationComment(analysis);

  let labelDiff;
  let commentResult;
  const peerUpdates = [];

  try {
    labelDiff = await syncPullRequestLabels(
      client,
      targetPr.number,
      targetPr.labels,
      analysis.managedLabels,
      effectiveConfig
    );
    const targetSnapshotPr = snapshotPrByNumber.get(Number(targetPr.number));
    if (targetSnapshotPr) {
      targetSnapshotPr.labels = applyLabelDiff(targetSnapshotPr.labels, labelDiff);
    }

    commentResult = await upsertCoordinationComment(client, targetPr.number, commentBody, {
      commentCache: issueComments,
    });

    if (syncPeers && analysis.overlaps.length > 0) {
      for (const overlap of analysis.overlaps) {
        const peerPr = hydratedPrs.find((pr) => pr.number === overlap.number);
        if (!peerPr) continue;

        const peerAnalysis = analyzePullRequest(peerPr, hydratedPrs, effectiveConfig);
        const peerCommentBody = formatCoordinationComment(peerAnalysis);
        const peerLabelDiff = await syncPullRequestLabels(
          client,
          peerPr.number,
          peerPr.labels,
          peerAnalysis.managedLabels,
          effectiveConfig
        );
        const peerSnapshotPr = snapshotPrByNumber.get(Number(peerPr.number));
        if (peerSnapshotPr) {
          peerSnapshotPr.labels = applyLabelDiff(peerSnapshotPr.labels, peerLabelDiff);
        }

        const peerCommentResult = await upsertCoordinationComment(
          client,
          peerPr.number,
          peerCommentBody,
          { commentCache: issueComments }
        );

        peerUpdates.push({
          number: peerPr.number,
          labelDiff: peerLabelDiff,
          commentResult: peerCommentResult,
        });
      }
    }
  } finally {
    if (snapshotPath) {
      writeCoordinationSnapshot(snapshotPath, snapshot);
    }
  }

  return {
    analysis,
    commentBody,
    labelDiff,
    commentResult,
    peerUpdates,
    snapshot,
  };
}

export function parseCliArgs(argv) {
  const options = {
    configPath: DEFAULT_SURFACE_CONFIG_PATH,
    fixturePath: null,
    prNumber: null,
    dryRun: false,
    snapshotOutPath: null,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--config' && argv[i + 1]) {
      options.configPath = resolve(argv[i + 1]);
      i += 1;
    } else if (arg === '--fixture' && argv[i + 1]) {
      options.fixturePath = resolve(argv[i + 1]);
      i += 1;
    } else if (arg === '--pr' && argv[i + 1]) {
      options.prNumber = Number.parseInt(argv[i + 1], 10);
      i += 1;
    } else if (arg === '--snapshot-out' && argv[i + 1]) {
      options.snapshotOutPath = resolve(argv[i + 1]);
      i += 1;
    } else if (arg === '--dry-run') {
      options.dryRun = true;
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
  const config = loadSurfaceConfig(cli.configPath);

  if (cli.fixturePath) {
    const fixture = JSON.parse(readFileSync(cli.fixturePath, 'utf8'));
    const openPrs = Array.isArray(fixture) ? fixture : (fixture.pullRequests ?? []);
    const targetNumber = cli.prNumber ?? openPrs[0]?.number;
    const targetPr = openPrs.find((pr) => Number(pr.number) === Number(targetNumber));

    if (!targetPr) {
      throw new Error(`Fixture does not contain PR #${targetNumber}.`);
    }

    const analysis = analyzePullRequest(targetPr, openPrs, config);
    const comment = formatCoordinationComment(analysis);
    console.log(comment);
    return;
  }

  const prNumber = cli.prNumber ?? Number.parseInt(process.env.PR_NUMBER ?? '', 10);
  const repository = process.env.GITHUB_REPOSITORY?.trim();
  const token = process.env.GITHUB_TOKEN?.trim() || process.env.GH_TOKEN?.trim();
  const baseBranch = process.env.BASE_BRANCH?.trim() || config.baseBranch;

  if (!Number.isFinite(prNumber) || prNumber <= 0) {
    throw new Error('PR_NUMBER environment variable (or --pr) must be a positive integer.');
  }

  if (!token || !repository) {
    console.warn(
      'Skipping GitHub API updates because GITHUB_TOKEN or GITHUB_REPOSITORY is not configured.'
    );
    return;
  }

  const client = createGitHubClient({ token, repository });
  const envSnapshotPath = process.env.PR_COORDINATION_SNAPSHOT_PATH?.trim();
  const snapshotPath = cli.snapshotOutPath ?? (envSnapshotPath ? resolve(envSnapshotPath) : null);

  try {
    const result = await coordinatePullRequests({
      client,
      prNumber,
      baseBranch,
      config,
      syncPeers: !cli.dryRun,
      repository,
      snapshotPath,
    });

    console.log(result.commentBody);
    writeStepSummary(result.commentBody);
  } catch (err) {
    if (err?.status === 403) {
      console.warn(
        `PR coordination lacked write permissions (likely a fork PR): ${err.message}. Continuing without blocking merge.`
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

/**
 * Shared patch-aware architectural invariant evaluator for PR coordination.
 *
 * Used by both `scripts/check-pr-overlap.mjs` and `scripts/plan-pr-batches.mjs`
 * to guarantee identical invariant verdicts in `.github/workflows/pr-coordination.yml`
 * with zero third-party runtime dependencies.
 */

const BARREL_FILE_BY_ALIAS = Object.freeze({
  '@core': 'src/app/core/index.ts',
  '@layout': 'src/app/layout/index.ts',
  '@sections': 'src/app/sections/index.ts',
  '@shared': 'src/app/shared/index.ts',
  '@shared/ui': 'src/app/shared/ui/index.ts',
});

const INITIAL_BUNDLE_ENTRY_PATTERNS = [
  /^src\/main\.ts$/,
  /^src\/app\/app(?:\.config)?\.ts$/,
  /^src\/app\/layout\/navigation\/.*\.ts$/,
  /^src\/app\/sections\/hero\/.*\.ts$/,
];

export function normalizeFilePath(filePath) {
  return String(filePath ?? '')
    .trim()
    .replaceAll('\\', '/')
    .replace(/^\.\//, '')
    .replace(/^\/+/, '');
}

function escapeRegExp(value) {
  return String(value ?? '').replace(/[.+^${}()|[\]\\]/g, '\\$&');
}

/**
 * Normalizes file metadata from string lists, GitHub API file objects,
 * `fileDetails`, or `patches` maps.
 */
export function extractFileEntries(prOrInput) {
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

  if (Array.isArray(prOrInput)) {
    for (const item of prOrInput) {
      registerEntry(item);
    }
  } else {
    for (const item of prOrInput?.files ?? []) {
      registerEntry(item);
    }
    for (const item of prOrInput?.fileDetails ?? []) {
      registerEntry(item);
    }

    if (
      prOrInput?.patches &&
      typeof prOrInput.patches === 'object' &&
      !Array.isArray(prOrInput.patches)
    ) {
      for (const [rawPath, patch] of Object.entries(prOrInput.patches)) {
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
 * Extracts added lines from a unified git diff patch, safely returning `[]`
 * when GitHub omits the `patch` field (e.g. large or binary files).
 */
export function getPatchAddedLines(patch) {
  if (typeof patch !== 'string' || patch.length === 0) return [];
  return patch
    .split('\n')
    .filter((line) => line.startsWith('+') && !line.startsWith('+++'))
    .map((line) => line.slice(1));
}

export function getPatchRemovedLines(patch) {
  if (typeof patch !== 'string' || patch.length === 0) return [];
  return patch
    .split('\n')
    .filter((line) => line.startsWith('-') && !line.startsWith('---'))
    .map((line) => line.slice(1));
}

function stripCommentOnlyLines(lines) {
  return lines.filter((line) => {
    const trimmed = line.trim();
    return (
      trimmed.length > 0 &&
      !trimmed.startsWith('//') &&
      !trimmed.startsWith('/*') &&
      !trimmed.startsWith('*')
    );
  });
}

function isTestOrNonAppSourceFile(filePath) {
  return (
    filePath.endsWith('.spec.ts') ||
    filePath.endsWith('.test.ts') ||
    filePath.endsWith('.spec.mjs') ||
    filePath.endsWith('.test.mjs') ||
    !filePath.startsWith('src/')
  );
}

function isInitialBundleEntryFile(filePath) {
  return INITIAL_BUNDLE_ENTRY_PATTERNS.some((pattern) => pattern.test(filePath));
}

function deriveClassNameFromFile(filePath) {
  const baseName = normalizeFilePath(filePath)
    .split('/')
    .pop()
    ?.replace(/\.(?:[cm]?[jt]s)$/, '');
  if (!baseName) return '';
  return baseName
    .split(/[.-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join('');
}

function deriveModuleStemFromFile(filePath) {
  const baseName = normalizeFilePath(filePath)
    .split('/')
    .pop()
    ?.replace(/\.(?:[cm]?[jt]s)$/, '');
  return baseName ?? '';
}

function collectHoistForbiddenRules(configOrRegistry) {
  const rules = [];
  for (const surface of configOrRegistry?.surfaces ?? []) {
    for (const invariant of surface?.invariants ?? []) {
      for (const forbidden of invariant?.forbiddenOperations ?? []) {
        if (forbidden?.action !== 'hoist-to-initial-bundle') continue;
        rules.push({
          file: normalizeFilePath(forbidden.file),
          symbol: forbidden.symbol ?? null,
          condition: forbidden.condition ?? null,
        });
      }
    }
  }
  return rules;
}

function detectHoistInAddedCode(entryFilename, addedCode, rule) {
  if (!addedCode || isTestOrNonAppSourceFile(entryFilename)) {
    return false;
  }
  if (!/\.(?:[cm]?[jt]s)$/.test(entryFilename)) {
    return false;
  }

  const moduleStem = deriveModuleStemFromFile(rule.file);
  const className = deriveClassNameFromFile(rule.file);
  const alias = rule.symbol;
  const barrelFile = alias ? (BARREL_FILE_BY_ALIAS[alias] ?? null) : null;

  // 1. Re-exporting the deferred module from its barrel index (ignoring `export type`)
  if (barrelFile && entryFilename === barrelFile && moduleStem) {
    const stemRegex = escapeRegExp(moduleStem);
    const reExportFromModule = new RegExp(
      `\\bexport\\s+(?!type\\b)(?:\\*|\\{[^}]*\\})\\s+from\\s+['"][^'"]*${stemRegex}(?:\\.[cm]?[jt]s)?['"]`,
      's'
    );
    if (reExportFromModule.test(addedCode)) {
      return true;
    }
  }

  // 2. Value import of the deferred class/symbol via the forbidden barrel alias (ignoring `import type`)
  if (alias && className) {
    const aliasRegex = escapeRegExp(alias);
    const classRegex = escapeRegExp(className);
    const barrelImportRegex = new RegExp(
      `\\bimport\\s+(?!type\\b)\\{[^}]*\\b${classRegex}\\b[^}]*\\}\\s+from\\s+['"]${aliasRegex}['"]`,
      's'
    );
    if (barrelImportRegex.test(addedCode)) {
      return true;
    }
  }

  // 3. Eager static value import of the deferred module inside an initial-bundle entry/shell file
  if (isInitialBundleEntryFile(entryFilename) && moduleStem) {
    const stemRegex = escapeRegExp(moduleStem);
    const eagerDirectImportRegex = new RegExp(
      `\\bimport\\s+(?!type\\b)(?:[\\s\\S]*?\\s+from\\s+)?['"][^'"]*${stemRegex}(?:\\.[cm]?[jt]s)?['"]`,
      's'
    );
    if (eagerDirectImportRegex.test(addedCode)) {
      return true;
    }
  }

  return false;
}

/**
 * Derives structured invariant `edits` from unified git diff patches so
 * both `scripts/check-pr-overlap.mjs` and `scripts/plan-pr-batches.mjs`
 * evaluate real added lines (including `hoist-to-initial-bundle` in GitHub Actions)
 * and degrade safely when `patch` is omitted.
 */
export function deriveStructuredEditsFromFileEntries(fileEntries, configOrRegistry = null) {
  const derived = [];
  const hoistRules = collectHoistForbiddenRules(configOrRegistry);

  for (const entry of fileEntries ?? []) {
    const filename = normalizeFilePath(entry?.filename ?? '');
    if (!filename || typeof entry?.patch !== 'string' || entry.patch.length === 0) {
      continue;
    }

    const addedLines = stripCommentOnlyLines(getPatchAddedLines(entry.patch));
    if (addedLines.length === 0) {
      continue;
    }
    const addedCode = addedLines.join('\n');

    // 1. PrintDossierChromeComponent eagerly added in src/app/app.html
    if (
      filename === 'src/app/app.html' &&
      /PrintDossierChromeComponent|<app-print-dossier-chrome\b/.test(addedCode) &&
      !/@defer\b/.test(addedCode)
    ) {
      derived.push({
        file: 'src/app/app.html',
        sourceFile: filename,
        symbol: 'PrintDossierChromeComponent',
        action: 'add',
        increasesInitialBundle: true,
      });
    }

    // 2. Re-inlining styles/print or styles/cinema-stage in src/styles.scss
    if (filename === 'src/styles.scss') {
      if (/@(?:use|import|forward)\s+['"](?:\.\/)?styles\/_?print(?:\.scss)?['"]/.test(addedCode)) {
        derived.push({
          file: 'src/styles.scss',
          sourceFile: filename,
          symbol: 'styles/print',
          action: 'inline-into-initial-styles',
        });
      }
      if (
        /@(?:use|import|forward)\s+['"](?:\.\/)?styles\/_?cinema-stage(?:\.scss)?['"]/.test(
          addedCode
        )
      ) {
        derived.push({
          file: 'src/styles.scss',
          sourceFile: filename,
          symbol: 'styles/cinema-stage',
          action: 'inline-into-initial-styles',
        });
      }
    }

    // 3. Adding screen-only `@media not print` with `.print-only` in src/styles/print.scss
    if (
      filename === 'src/styles/print.scss' &&
      /@media\s+not\s+print\b/i.test(addedCode) &&
      /\.print-only\b/.test(addedCode)
    ) {
      derived.push({
        file: 'src/styles/print.scss',
        sourceFile: filename,
        symbol: '@media not print',
        action: 'add-not-print-rule',
      });
    }

    // 4. Reintroducing positional proj-00N IDs in src/assets/data/profile.synced.json
    if (filename === 'src/assets/data/profile.synced.json' && /"proj-\d{3}"/.test(addedCode)) {
      derived.push({
        file: 'src/assets/data/profile.synced.json',
        sourceFile: filename,
        symbol: 'relatedProjectIds',
        action: 'introduce-positional-proj-id',
      });
    }

    // 5. Hoisting deferred-only modules into the initial bundle
    for (const rule of hoistRules) {
      if (detectHoistInAddedCode(filename, addedCode, rule)) {
        derived.push({
          file: rule.file,
          sourceFile: filename,
          symbol: rule.symbol,
          action: 'hoist-to-initial-bundle',
          increasesInitialBundle: true,
        });
      }
    }
  }

  return mergeStructuredEdits([], derived);
}

/**
 * Merges explicit structured edits with patch-derived edits, deduplicating identical records.
 */
export function mergeStructuredEdits(explicitEdits = [], derivedEdits = []) {
  const merged = [];
  const seen = new Set();

  for (const edit of [...(explicitEdits ?? []), ...(derivedEdits ?? [])]) {
    if (!edit || typeof edit !== 'object') continue;
    const normalizedFile = normalizeFilePath(edit.file);
    if (!normalizedFile || !edit.action) continue;
    const normalizedSource = edit.sourceFile ? normalizeFilePath(edit.sourceFile) : null;
    const key = [
      normalizedFile,
      normalizedSource ?? '',
      String(edit.symbol ?? ''),
      String(edit.action),
      String(Boolean(edit.increasesInitialBundle)),
    ].join('::');

    if (seen.has(key)) continue;
    seen.add(key);
    merged.push({
      ...edit,
      file: normalizedFile,
      ...(normalizedSource ? { sourceFile: normalizedSource } : {}),
    });
  }

  return merged;
}

/**
 * Evaluates all architectural invariants declared in `.github/loop-surfaces.json`
 * against a PR's files, patches, and structured edits.
 *
 * Never triggers false positives on filename presence alone, and degrades safely
 * when `patch` metadata is absent.
 */
export function evaluatePullRequestInvariants(prInput, configOrRegistry, options = {}) {
  const { fileEntries, files } =
    Array.isArray(prInput?.fileEntries) && prInput.fileEntries.length > 0
      ? {
          fileEntries: prInput.fileEntries,
          files:
            Array.isArray(prInput?.files) && prInput.files.length > 0
              ? [...new Set(prInput.files.map(normalizeFilePath).filter(Boolean))].sort()
              : [
                  ...new Set(
                    prInput.fileEntries
                      .flatMap((entry) => [entry.filename, entry.previousFilename])
                      .map(normalizeFilePath)
                      .filter(Boolean)
                  ),
                ].sort(),
        }
      : extractFileEntries(prInput);

  const fileSet = new Set(files);
  const surfaceIdSet = new Set(prInput?.surfaces ?? options.surfaceIds ?? []);
  const derivedEdits = deriveStructuredEditsFromFileEntries(fileEntries, configOrRegistry);
  const allEdits = mergeStructuredEdits(prInput?.edits ?? [], derivedEdits);

  const alerts = [];
  const seenKeys = new Set();

  function addAlert(alert) {
    const key = `${alert.invariantId}::${alert.surfaceId}::${alert.reason}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    alerts.push(alert);
  }

  for (const surface of configOrRegistry?.surfaces ?? []) {
    if (!Array.isArray(surface?.invariants) || surface.invariants.length === 0) {
      continue;
    }

    const patterns = surface.filePatterns ?? surface.patterns ?? [];
    const matchesSurfacePattern = options.matchesSurfacePatterns;

    for (const invariant of surface.invariants) {
      const targetFiles = (invariant.targetFiles ?? []).map(normalizeFilePath);
      const touchedTargetFiles = targetFiles.filter((filePath) => fileSet.has(filePath));
      const touchedSurfaceTargetFiles =
        typeof matchesSurfacePattern === 'function'
          ? touchedTargetFiles.filter((filePath) => matchesSurfacePattern(filePath, patterns))
          : touchedTargetFiles;

      const requiredOps = invariant.requiredOperations ?? [];
      const forbiddenOps = invariant.forbiddenOperations ?? [];

      // 1. Check requiredOperations (only when declared and surface is touched)
      if (
        requiredOps.length > 0 &&
        surfaceIdSet.has(surface.id) &&
        touchedSurfaceTargetFiles.length > 0
      ) {
        const missingRequiredFiles = [
          ...new Set(
            requiredOps
              .map((op) => normalizeFilePath(op.file))
              .filter((reqFile) => !fileSet.has(reqFile))
          ),
        ];

        if (missingRequiredFiles.length > 0) {
          addAlert({
            invariantId: invariant.id,
            surfaceId: surface.id,
            action: 'missing-required-operation',
            symbol: null,
            files: touchedSurfaceTargetFiles,
            missingRequiredFiles,
            enforcedDirection: invariant.enforcedDirection,
            reason: `El PR modifica ${touchedSurfaceTargetFiles.join(', ')} sin incluir los archivos requeridos por la invariante (${missingRequiredFiles.join(', ')}).`,
          });
        }
      }

      // 2. Check forbiddenOperations against structured edits (explicit + patch-derived)
      for (const forbidden of forbiddenOps) {
        const forbiddenFile = normalizeFilePath(forbidden.file);

        for (const edit of allEdits) {
          const editFile = normalizeFilePath(edit.file);
          if (editFile !== forbiddenFile) continue;
          if (forbidden.action !== edit.action) continue;
          if (forbidden.symbol && forbidden.symbol !== edit.symbol) continue;
          if (forbidden.condition === 'increasesInitialBundle' && !edit.increasesInitialBundle) {
            continue;
          }

          const involvedFiles = [
            ...new Set([editFile, ...(edit.sourceFile ? [edit.sourceFile] : [])]),
          ];
          addAlert({
            invariantId: invariant.id,
            surfaceId: surface.id,
            action: forbidden.action,
            symbol: forbidden.symbol ?? edit.symbol ?? null,
            files: involvedFiles,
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

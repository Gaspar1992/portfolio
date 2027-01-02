#!/usr/bin/env node

/**
 * Post-build CI budget guardrail for cross-loop performance protection.
 *
 * Validates:
 * 1. Initial bundle size using two complementary thresholds:
 *    - Per-PR delta budget (+8.00 kB over the base branch `main`).
 *    - Absolute safety ceiling (375.00 kB, safely below `angular.json`'s 400 kB `maximumError`).
 *    When base reference stats are unavailable, degrades cleanly to ceiling-only validation.
 * 2. Every Angular component stylesheet against the 4 kB base budget, allowing
 *    only an explicit, finite map of temporary per-file ratchet exceptions.
 * 3. Ratchet hygiene: fails when a listed exception already meets the 4 kB base
 *    budget (or is no longer emitted), forcing the exception list toward zero.
 * 4. Unified `urgent-fix` bypass across `pull_request`, `merge_group`, and `push`:
 *    - Recognizes the `urgent-fix` PR label (directly on `pull_request` and via
 *      associated PR lookup on `push` / `merge_group`).
 *    - Accepts the deterministic commit trailer `Bypass-Bundle-Budget: urgent-fix`
 *      as a fallback when API metadata is unavailable.
 *    - Downgrades budget failures to non-blocking warnings with CI log annotations
 *      and GitHub Actions step summary traceability for P0/P1 hotfixes.
 *
 * Resolving an initial-bundle delta overrun:
 * - Reduce code introduced by this PR (for example, move non-critical UI behind `@defer`
 *   or dynamic `import()`).
 * - Do NOT trim unrelated global styles in `src/styles.scss` or raise thresholds in
 *   `scripts/audit-cross-loop-budgets.mjs` to work around a PR-specific regression.
 */

import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { DEFAULT_GITHUB_API_CONCURRENCY, mapWithConcurrency } from './github-api-concurrency.mjs';
import {
  createGitHubMergeGroupClient,
  resolveUrgentFixBypass as resolveEventUrgentFixBypass,
} from './resolve-urgent-fix-bypass.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DEFAULT_REPO_ROOT = resolve(__dirname, '..');

export const DEFAULT_STATS_PATH = join(
  DEFAULT_REPO_ROOT,
  'dist',
  'portfolio',
  'browser-stats.json'
);

/**
 * Angular CLI budgets use SI kilobytes (1 kB = 1000 bytes).
 */
export const BYTES_PER_KB = 1_000;

export const INITIAL_BUNDLE_MAX_DELTA_BYTES = 8_000; // +8.00 kB max per-PR growth over main
export const INITIAL_BUNDLE_MAX_CEILING_BYTES = 375_000; // 375.00 kB safety ceiling (< 400 kB Angular error)
export const INITIAL_BUNDLE_BUDGET_BYTES = INITIAL_BUNDLE_MAX_CEILING_BYTES;
export const COMPONENT_STYLE_BASE_BUDGET_BYTES = 4_000; // 4.00 kB

/**
 * Temporary, finite ratchet exception ceilings for pre-existing component style debt.
 * Remove an entry as soon as the component drops to <= 4.00 kB (4000 B).
 */
export const COMPONENT_STYLE_RATCHET_EXCEPTIONS = Object.freeze({});

export const URGENT_FIX_LABEL = 'urgent-fix';
export const BYPASS_COMMIT_TRAILER_KEY = 'Bypass-Bundle-Budget';
export const ZERO_GIT_SHA = '0000000000000000000000000000000000000000';

const MAIN_CHUNK_FILENAME_PATTERN = /^(?:.*\/)?main(?:-[^/]+)?\.js$/;
const POLYFILLS_CHUNK_FILENAME_PATTERN = /^(?:.*\/)?polyfills(?:-[^/]+)?\.js$/;
const INITIAL_STYLES_FILENAME_PATTERN = /^(?:.*\/)?styles(?:-[^/]+)?\.css$/;
const ANGULAR_COMPONENT_STYLE_PREFIX = /^angular:styles\/component:[^;]+;[^;]+;/;
const BYPASS_COMMIT_TRAILER_REGEX = /^\s*Bypass-Bundle-Budget\s*:\s*urgent-fix\s*$/im;
const VALID_REPO_REGEX = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const VALID_SHA_REGEX = /^[0-9a-f]{7,40}$/i;

/**
 * Formats byte count as both exact bytes and SI kilobytes (matching Angular CLI).
 */
export function formatBytes(bytes) {
  const numericBytes = Number(bytes ?? 0);
  return `${numericBytes} B (${(numericBytes / BYTES_PER_KB).toFixed(2)} kB)`;
}

/**
 * Formats a signed byte delta with explicit +/- sign for non-zero values.
 */
export function formatSignedBytes(bytes) {
  const numericBytes = Number(bytes ?? 0);
  const sign = numericBytes > 0 ? '+' : '';
  return `${sign}${numericBytes} B (${sign}${(numericBytes / BYTES_PER_KB).toFixed(2)} kB)`;
}

/**
 * Normalizes a POSIX-style path.
 */
function toPosixPath(inputPath) {
  return String(inputPath ?? '').replaceAll('\\', '/');
}

/**
 * Normalizes a hashed chunk filename so chunks can be compared across builds.
 */
export function normalizeInitialChunkName(chunkName) {
  const normalized = toPosixPath(chunkName).replace(/^\.\//, '');
  if (MAIN_CHUNK_FILENAME_PATTERN.test(normalized)) {
    return 'main.js';
  }
  if (POLYFILLS_CHUNK_FILENAME_PATTERN.test(normalized)) {
    return 'polyfills.js';
  }
  if (INITIAL_STYLES_FILENAME_PATTERN.test(normalized)) {
    return 'styles.css';
  }
  return normalized.replace(/-[A-Za-z0-9]{8,}(\.(?:js|css))$/, '$1');
}

/**
 * Normalizes an esbuild component style input path (either a relative `.scss`
 * path or an `angular:styles/component:<lang>;<hash>;<absOrRelPath>` virtual key)
 * into a repository-relative POSIX path such as `src/app/...`.
 */
export function normalizeComponentStylePath(inputPath, repoRoot = DEFAULT_REPO_ROOT) {
  let cleaned = toPosixPath(inputPath).replace(ANGULAR_COMPONENT_STYLE_PREFIX, '');
  cleaned = cleaned.replace(/^\.\//, '');

  const normalizedRoot = toPosixPath(repoRoot).replace(/\/+$/, '');
  if (cleaned.startsWith(`${normalizedRoot}/`)) {
    return cleaned.slice(normalizedRoot.length + 1);
  }

  if (isAbsolute(cleaned) || /^[A-Za-z]:\//.test(cleaned)) {
    const srcMatch = cleaned.match(/(?:^|\/)(src\/.+)$/);
    if (srcMatch) {
      return srcMatch[1];
    }
    if (isAbsolute(cleaned)) {
      const rel = toPosixPath(relative(repoRoot, cleaned));
      if (!rel.startsWith('..')) {
        return rel;
      }
    }
  }

  return cleaned;
}

/**
 * Calculates the initial bundle size from esbuild browser-stats.json, matching
 * Angular CLI's `initial` budget (main entry JS + polyfills + static JS imports
 * + injected global styles CSS, excluding lazy chunks and non-injected styles).
 */
export function calculateInitialBundle(stats) {
  if (!stats || typeof stats !== 'object' || !stats.outputs || typeof stats.outputs !== 'object') {
    throw new Error('Invalid browser-stats.json: missing "outputs" object');
  }

  const outputs = stats.outputs;
  const entries = Object.entries(outputs);
  const jsEntries = entries.filter(([outputKey]) => outputKey.endsWith('.js'));

  const mainEntry =
    jsEntries.find(
      ([, meta]) => toPosixPath(meta?.entryPoint).replace(/^\.\//, '') === 'src/main.ts'
    ) ??
    jsEntries.find(([outputKey]) =>
      MAIN_CHUNK_FILENAME_PATTERN.test(toPosixPath(outputKey).replace(/^\.\//, ''))
    );

  if (!mainEntry) {
    throw new Error('Could not locate main entry chunk in browser-stats.json');
  }

  const visited = new Set();
  const queue = [mainEntry[0]];

  for (const [outputKey] of jsEntries) {
    if (POLYFILLS_CHUNK_FILENAME_PATTERN.test(toPosixPath(outputKey).replace(/^\.\//, ''))) {
      queue.push(outputKey);
    }
  }

  const initialChunks = [];

  while (queue.length > 0) {
    const chunkKey = queue.shift();
    if (visited.has(chunkKey) || !outputs[chunkKey]) {
      continue;
    }
    visited.add(chunkKey);
    const meta = outputs[chunkKey];
    initialChunks.push({
      chunk: chunkKey,
      bytes: Number(meta?.bytes ?? 0),
    });

    for (const imp of meta?.imports ?? []) {
      if (
        imp?.kind === 'import-statement' &&
        typeof imp.path === 'string' &&
        imp.path.endsWith('.js')
      ) {
        if (!visited.has(imp.path) && outputs[imp.path]) {
          queue.push(imp.path);
        }
      }
    }
  }

  for (const [outputKey, meta] of entries) {
    if (!outputKey.endsWith('.css') || meta?.['ng-component']) {
      continue;
    }
    const entryPoint = String(meta?.entryPoint ?? '');
    const normalizedKey = toPosixPath(outputKey).replace(/^\.\//, '');
    const isInitialStylesheet =
      entryPoint === 'angular:styles/global:styles' ||
      (!entryPoint && INITIAL_STYLES_FILENAME_PATTERN.test(normalizedKey));

    if (isInitialStylesheet && !visited.has(outputKey)) {
      visited.add(outputKey);
      initialChunks.push({
        chunk: outputKey,
        bytes: Number(meta?.bytes ?? 0),
      });
    }
  }

  const totalBytes = initialChunks.reduce((sum, item) => sum + item.bytes, 0);

  return {
    totalBytes,
    chunks: initialChunks,
  };
}

/**
 * Extracts base initial bundle metrics from either a full browser-stats.json
 * object or a compact baseline object (`{ totalBytes, chunks? }`).
 */
export function extractBaseInitialBundle(baseStats) {
  if (!baseStats || typeof baseStats !== 'object') {
    throw new Error('Invalid base bundle stats: expected an object');
  }

  if (baseStats.outputs && typeof baseStats.outputs === 'object') {
    return calculateInitialBundle(baseStats);
  }

  const rawTotal = baseStats.totalBytes ?? baseStats.initialBundleBytes;
  if (typeof rawTotal === 'number' && Number.isFinite(rawTotal) && rawTotal >= 0) {
    const chunks = Array.isArray(baseStats.chunks)
      ? baseStats.chunks.map((item) => ({
          chunk: String(item.chunk ?? 'unknown'),
          bytes: Number(item.bytes ?? 0),
        }))
      : [];
    return {
      totalBytes: rawTotal,
      chunks,
    };
  }

  throw new Error('Invalid base bundle stats: expected esbuild "outputs" or numeric "totalBytes"');
}

/**
 * Computes per-chunk byte deltas between the base initial bundle and the current
 * initial bundle using normalized chunk names.
 */
export function calculateChunkDeltas(currentChunks, baseChunks) {
  const aggregate = (chunks) => {
    const map = new Map();
    for (const item of chunks ?? []) {
      const key = normalizeInitialChunkName(item.chunk);
      map.set(key, (map.get(key) ?? 0) + Number(item.bytes ?? 0));
    }
    return map;
  };

  const currentMap = aggregate(currentChunks);
  const baseMap = aggregate(baseChunks);
  const allKeys = new Set([...baseMap.keys(), ...currentMap.keys()]);

  const deltas = [];
  for (const chunk of allKeys) {
    const baseBytes = baseMap.get(chunk) ?? 0;
    const currentBytes = currentMap.get(chunk) ?? 0;
    deltas.push({
      chunk,
      baseBytes,
      currentBytes,
      deltaBytes: currentBytes - baseBytes,
    });
  }

  deltas.sort(
    (a, b) => Math.abs(b.deltaBytes) - Math.abs(a.deltaBytes) || a.chunk.localeCompare(b.chunk)
  );
  return deltas;
}

/**
 * Extracts compiled Angular component stylesheets (`ng-component: true`) from
 * esbuild browser-stats.json.
 */
export function extractComponentStyles(stats, repoRoot = DEFAULT_REPO_ROOT) {
  if (!stats || typeof stats !== 'object' || !stats.outputs || typeof stats.outputs !== 'object') {
    throw new Error('Invalid browser-stats.json: missing "outputs" object');
  }

  const styles = [];
  for (const [outputKey, meta] of Object.entries(stats.outputs)) {
    if (!meta?.['ng-component']) {
      continue;
    }
    const inputKeys = Object.keys(meta?.inputs ?? {});
    const filePath =
      inputKeys.length > 0
        ? normalizeComponentStylePath(inputKeys[0], repoRoot)
        : toPosixPath(outputKey);

    styles.push({
      filePath,
      outputKey,
      bytes: Number(meta?.bytes ?? 0),
    });
  }

  styles.sort(
    (a, b) => a.filePath.localeCompare(b.filePath) || a.outputKey.localeCompare(b.outputKey)
  );
  return styles;
}

/**
 * Audits parsed browser-stats.json against initial bundle (delta + absolute ceiling)
 * and component style ratchet budgets.
 */
export function auditCrossLoopBudgetStats(stats, options = {}) {
  const maxCeilingBytes =
    options.maxCeilingBytes ?? options.initialBudgetBytes ?? INITIAL_BUNDLE_MAX_CEILING_BYTES;
  const maxDeltaBytes = options.maxDeltaBytes ?? INITIAL_BUNDLE_MAX_DELTA_BYTES;
  const componentStyleBaseBudgetBytes =
    options.componentStyleBaseBudgetBytes ?? COMPONENT_STYLE_BASE_BUDGET_BYTES;
  const ratchetExceptions = options.ratchetExceptions ?? COMPONENT_STYLE_RATCHET_EXCEPTIONS;
  const repoRoot = options.repoRoot ?? DEFAULT_REPO_ROOT;

  const initialBundle = calculateInitialBundle(stats);
  const componentStyles = extractComponentStyles(stats, repoRoot);

  let baseInitialBundle = null;
  let degradedReason = options.degradedReason ?? null;

  if (options.baseStats) {
    baseInitialBundle = extractBaseInitialBundle(options.baseStats);
  } else if (
    typeof options.baseInitialBytes === 'number' &&
    Number.isFinite(options.baseInitialBytes) &&
    options.baseInitialBytes >= 0
  ) {
    baseInitialBundle = {
      totalBytes: options.baseInitialBytes,
      chunks: [],
    };
  } else if (!degradedReason) {
    degradedReason = 'no-base-stats-provided';
  }

  const mode = baseInitialBundle ? 'delta' : 'ceiling-only';
  const baseBytes = baseInitialBundle ? baseInitialBundle.totalBytes : null;
  const deltaBytes = baseInitialBundle
    ? initialBundle.totalBytes - baseInitialBundle.totalBytes
    : null;
  const chunkDeltas =
    baseInitialBundle && baseInitialBundle.chunks.length > 0
      ? calculateChunkDeltas(initialBundle.chunks, baseInitialBundle.chunks)
      : [];

  const violations = [];

  if (baseInitialBundle && deltaBytes > maxDeltaBytes) {
    violations.push({
      type: 'initial-bundle-delta',
      filePath: 'initial bundle',
      measuredBytes: initialBundle.totalBytes,
      baseBytes,
      deltaBytes,
      limitBytes: maxDeltaBytes,
      ceilingBytes: maxCeilingBytes,
      overByBytes: deltaBytes - maxDeltaBytes,
      chunks: initialBundle.chunks,
      chunkDeltas,
    });
  }

  if (initialBundle.totalBytes > maxCeilingBytes) {
    violations.push({
      type: 'initial-bundle-ceiling',
      filePath: 'initial bundle',
      measuredBytes: initialBundle.totalBytes,
      baseBytes,
      deltaBytes,
      limitBytes: maxCeilingBytes,
      overByBytes: initialBundle.totalBytes - maxCeilingBytes,
      chunks: initialBundle.chunks,
      chunkDeltas,
    });
  }

  const maxBytesByFile = new Map();
  for (const style of componentStyles) {
    const previousMax = maxBytesByFile.get(style.filePath) ?? -1;
    if (style.bytes > previousMax) {
      maxBytesByFile.set(style.filePath, style.bytes);
    }

    const hasException = Object.hasOwn(ratchetExceptions, style.filePath);
    const limitBytes = hasException
      ? Number(ratchetExceptions[style.filePath])
      : componentStyleBaseBudgetBytes;

    if (style.bytes > limitBytes) {
      violations.push({
        type: hasException ? 'component-style-ratchet' : 'component-style',
        filePath: style.filePath,
        outputKey: style.outputKey,
        measuredBytes: style.bytes,
        limitBytes,
        overByBytes: style.bytes - limitBytes,
      });
    }
  }

  const staleExceptions = [];
  for (const [filePath, ceilingBytes] of Object.entries(ratchetExceptions)) {
    const measuredBytes = maxBytesByFile.get(filePath);
    if (measuredBytes === undefined) {
      staleExceptions.push({
        filePath,
        measuredBytes: null,
        ceilingBytes: Number(ceilingBytes),
        baseLimitBytes: componentStyleBaseBudgetBytes,
        reason: 'missing-from-build',
      });
    } else if (measuredBytes <= componentStyleBaseBudgetBytes) {
      staleExceptions.push({
        filePath,
        measuredBytes,
        ceilingBytes: Number(ceilingBytes),
        baseLimitBytes: componentStyleBaseBudgetBytes,
        reason: 'meets-base-budget',
      });
    }
  }

  const ok = violations.length === 0 && staleExceptions.length === 0;

  return {
    ok,
    initialBundle: {
      ...initialBundle,
      mode,
      degradedReason,
      baseBytes,
      deltaBytes,
      maxDeltaBytes,
      maxCeilingBytes,
      limitBytes: maxCeilingBytes,
      chunkDeltas,
    },
    componentStyles,
    violations,
    staleExceptions,
    baseStyleLimitBytes: componentStyleBaseBudgetBytes,
  };
}

/**
 * Formats violations and stale ratchet exceptions into actionable messages
 * listing the exact file, measured bytes, base/delta when applicable, and
 * remediation guidance.
 */
export function formatBudgetReport(result) {
  const lines = [];
  let hasInitialBundleViolation = false;

  for (const violation of result.violations) {
    if (violation.type === 'initial-bundle-delta') {
      hasInitialBundleViolation = true;
      const affectedChunks = (violation.chunkDeltas ?? [])
        .filter((item) => item.deltaBytes !== 0)
        .map((item) => `${item.chunk}: ${formatSignedBytes(item.deltaBytes)}`)
        .join(', ');
      const chunkDetail = affectedChunks ? ` Affected chunks: ${affectedChunks}.` : '';
      lines.push(
        `[initial-bundle-delta] Initial bundle grew by ${formatSignedBytes(violation.deltaBytes)} (base main: ${formatBytes(violation.baseBytes)} -> PR: ${formatBytes(violation.measuredBytes)}), exceeding the per-PR delta budget of ${formatSignedBytes(violation.limitBytes)} by ${formatBytes(violation.overByBytes)} (absolute ceiling: ${formatBytes(violation.ceilingBytes)}).${chunkDetail}`
      );
    } else if (violation.type === 'initial-bundle-ceiling') {
      hasInitialBundleViolation = true;
      const chunkBreakdown = violation.chunks
        .map(({ chunk, bytes }) => `${chunk}: ${formatBytes(bytes)}`)
        .join(', ');
      const deltaContext =
        violation.baseBytes !== null && violation.baseBytes !== undefined
          ? ` (base main: ${formatBytes(violation.baseBytes)}, delta: ${formatSignedBytes(violation.deltaBytes)})`
          : '';
      lines.push(
        `[initial-bundle-ceiling] Initial bundle (${chunkBreakdown}) is ${formatBytes(violation.measuredBytes)}${deltaContext}, exceeding the absolute safety ceiling of ${formatBytes(violation.limitBytes)} by ${formatBytes(violation.overByBytes)}.`
      );
    } else if (violation.type === 'component-style-ratchet') {
      lines.push(
        `[component-style-ratchet] ${violation.filePath} is ${formatBytes(violation.measuredBytes)}, exceeding its temporary ratchet ceiling of ${formatBytes(violation.limitBytes)} by ${formatBytes(violation.overByBytes)}.`
      );
    } else {
      lines.push(
        `[component-style] ${violation.filePath} is ${formatBytes(violation.measuredBytes)}, exceeding the component style budget of ${formatBytes(violation.limitBytes)} by ${formatBytes(violation.overByBytes)}.`
      );
    }
  }

  if (hasInitialBundleViolation) {
    lines.push(
      'How to fix: Reduce initial-bundle growth introduced by this PR (for example, move non-critical UI behind @defer blocks or dynamic import(), or trim code added in this PR). Do NOT edit unrelated global styles in src/styles.scss or raise thresholds in scripts/audit-cross-loop-budgets.mjs. For P0/P1 production hotfixes only, apply the "urgent-fix" PR label or add the commit trailer "Bypass-Bundle-Budget: urgent-fix".'
    );
  }

  for (const stale of result.staleExceptions) {
    if (stale.reason === 'missing-from-build') {
      lines.push(
        `[ratchet-hygiene] ${stale.filePath} is listed in COMPONENT_STYLE_RATCHET_EXCEPTIONS (ceiling ${formatBytes(stale.ceilingBytes)}) but was not found in production build outputs. Remove this stale exception from scripts/audit-cross-loop-budgets.mjs.`
      );
    } else {
      lines.push(
        `[ratchet-hygiene] ${stale.filePath} is now ${formatBytes(stale.measuredBytes)}, meeting the base budget of ${formatBytes(stale.baseLimitBytes)} (ratchet ceiling was ${formatBytes(stale.ceilingBytes)}). Remove this exception from COMPONENT_STYLE_RATCHET_EXCEPTIONS in scripts/audit-cross-loop-budgets.mjs.`
      );
    }
  }

  return lines.join('\n');
}

/**
 * Formats the comparative GitHub Actions Markdown step summary for every run
 * (pass, urgent-fix bypass, or failure), including base, current, delta,
 * absolute ceiling, chunk breakdown, and bypass reason when applicable.
 */
export function formatBudgetStepSummary(result, options = {}) {
  const urgentFixBypass = Boolean(options.urgentFixBypass);
  const bypassReason = String(options.bypassReason ?? '').trim();
  const bypassed = !result.ok && urgentFixBypass;
  const ib = result.initialBundle;

  let heading = '## ✅ Cross-loop bundle budget audit passed';
  if (bypassed) {
    heading = '## ⚠️ Cross-loop budget guardrail bypassed (`urgent-fix`)';
  } else if (!result.ok) {
    heading = '## ❌ Cross-loop bundle budget audit failed';
  }

  const lines = [heading, ''];

  if (bypassed) {
    const reasonText = bypassReason || 'urgent-fix bypass enabled';
    lines.push(
      `The \`urgent-fix\` bypass (**${reasonText}**) converted the following budget guardrail violations into non-blocking warnings for this P0/P1 hotfix. Please follow up to restore budgets after deployment:`,
      ''
    );
  } else if (urgentFixBypass) {
    const reasonText = bypassReason || 'urgent-fix bypass enabled';
    lines.push(
      `\`urgent-fix\` bypass active (**${reasonText}**), no budget overruns detected.`,
      ''
    );
  }

  if (ib.mode === 'ceiling-only') {
    lines.push(
      `> **Note:** Base reference stats were unavailable (${ib.degradedReason ?? 'missing'}); degraded safely to absolute ceiling validation (${formatBytes(ib.maxCeilingBytes)}).`,
      ''
    );
  }

  const baseLabel = ib.baseBytes !== null ? formatBytes(ib.baseBytes) : 'N/A (ceiling-only)';
  const deltaLabel = ib.deltaBytes !== null ? formatSignedBytes(ib.deltaBytes) : 'N/A';
  const statusLabel = result.ok ? '✅ Pass' : bypassed ? '⚠️ Bypassed (`urgent-fix`)' : '❌ Fail';

  lines.push(
    '### Initial Bundle Comparison',
    '',
    '| Base (`main`) | Current | Delta | Max PR Delta | Absolute Ceiling | Status |',
    '| --- | --- | --- | --- | --- | --- |',
    `| ${baseLabel} | ${formatBytes(ib.totalBytes)} | ${deltaLabel} | ${formatSignedBytes(ib.maxDeltaBytes)} | ${formatBytes(ib.maxCeilingBytes)} | ${statusLabel} |`,
    ''
  );

  if (ib.chunkDeltas && ib.chunkDeltas.length > 0) {
    lines.push(
      '### Initial Chunk Breakdown',
      '',
      '| Chunk | Base (`main`) | Current | Delta |',
      '| --- | --- | --- | --- |',
      ...ib.chunkDeltas.map(
        (item) =>
          `| \`${item.chunk}\` | ${formatBytes(item.baseBytes)} | ${formatBytes(item.currentBytes)} | ${formatSignedBytes(item.deltaBytes)} |`
      ),
      ''
    );
  }

  if (result.violations.length > 0 || result.staleExceptions.length > 0) {
    const rows = [];
    for (const violation of result.violations) {
      const measuredCell =
        violation.type === 'initial-bundle-delta'
          ? `${formatBytes(violation.measuredBytes)} (${formatSignedBytes(violation.deltaBytes)})`
          : formatBytes(violation.measuredBytes);
      const limitCell =
        violation.type === 'initial-bundle-delta'
          ? formatSignedBytes(violation.limitBytes)
          : formatBytes(violation.limitBytes);
      rows.push(
        `| \`${violation.filePath}\` | ${violation.type} | ${measuredCell} | ${limitCell} | +${formatBytes(violation.overByBytes)} |`
      );
    }

    for (const stale of result.staleExceptions) {
      const measuredLabel =
        stale.measuredBytes === null ? 'not emitted' : formatBytes(stale.measuredBytes);
      rows.push(
        `| \`${stale.filePath}\` | ratchet-hygiene | ${measuredLabel} | <= ${formatBytes(stale.baseLimitBytes)} | remove exception |`
      );
    }

    lines.push(
      '### Violations & Hygiene Findings',
      '',
      '| Target | Check | Measured | Limit | Overrun |',
      '| --- | --- | --- | --- | --- |',
      ...rows,
      ''
    );
  }

  return lines.join('\n');
}

/**
 * Formats a Markdown step summary for GitHub Actions when `urgent-fix` bypasses
 * budget failures. Preserved for backwards compatibility.
 */
export function formatUrgentFixStepSummary(result, bypassReason = '') {
  return formatBudgetStepSummary(result, {
    urgentFixBypass: true,
    bypassReason,
  });
}

/**
 * Checks whether a commit message contains the deterministic bypass trailer
 * `Bypass-Bundle-Budget: urgent-fix`.
 */
export function hasUrgentFixCommitTrailer(commitMessage) {
  return BYPASS_COMMIT_TRAILER_REGEX.test(String(commitMessage ?? ''));
}

/**
 * Extracts unique pull request numbers referenced in merge/squash commit messages
 * (e.g. `Merge pull request #123 ...` or `fix: hotfix (#123)`).
 */
export function parsePrNumbersFromCommitMessages(messages) {
  const list = Array.isArray(messages) ? messages : [messages];
  const numbers = new Set();

  for (const raw of list) {
    const text = String(raw ?? '');
    for (const match of text.matchAll(/Merge pull request #(\d+)\b/gi)) {
      numbers.add(Number(match[1]));
    }
    for (const match of text.matchAll(/\(#(\d+)\)/g)) {
      numbers.add(Number(match[1]));
    }
  }

  return [...numbers].filter((n) => Number.isInteger(n) && n > 0);
}

/**
 * Parses whether urgent-fix bypass mode is enabled from synchronous options,
 * environment variables, commit message env, or CLI flags.
 */
export function isUrgentFixBypassEnabled(env = process.env, argv = []) {
  if (argv.includes('--urgent-fix-bypass') || argv.includes('--allow-budget-overrun')) {
    return true;
  }
  const raw = String(env?.URGENT_FIX_BYPASS ?? '')
    .trim()
    .toLowerCase();
  if (raw === 'true' || raw === '1') {
    return true;
  }
  if (env?.COMMIT_MESSAGE && hasUrgentFixCommitTrailer(env.COMMIT_MESSAGE)) {
    return true;
  }
  return false;
}

function readGitCommitMessages(repoRoot = DEFAULT_REPO_ROOT, commitRange = 'HEAD', maxCount = 20) {
  try {
    const output = execFileSync(
      'git',
      ['log', `-n`, String(maxCount), '--pretty=%B%x1e', commitRange],
      {
        cwd: repoRoot,
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      }
    );
    return output
      .split('\x1e')
      .map((entry) => entry.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

function hasUrgentFixLabel(labels) {
  if (!Array.isArray(labels)) {
    return false;
  }
  return labels.some((label) => {
    const name = typeof label === 'string' ? label : label?.name;
    return (
      String(name ?? '')
        .trim()
        .toLowerCase() === URGENT_FIX_LABEL
    );
  });
}

async function fetchGitHubJson(url, token, fetchImpl) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'portfolio-bundle-audit',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetchImpl(url, { headers });
  if (!response.ok) {
    throw new Error(`GitHub API ${response.status} for ${url}`);
  }
  return response.json();
}

/**
 * Unified `urgent-fix` bypass resolver for `pull_request`, `merge_group`, `push`,
 * and local CLI executions.
 *
 * Resolution order:
 * 1. CLI flags (`--urgent-fix-bypass`, `--allow-budget-overrun`)
 * 2. Explicit env (`URGENT_FIX_BYPASS=true|1`)
 * 3. `pull_request` event payload label (`urgent-fix`)
 * 4. `push` / `merge_group` associated PR lookup via GitHub REST API
 * 5. Deterministic commit trailer fallback (`Bypass-Bundle-Budget: urgent-fix`)
 */
export async function resolveUrgentFixBypass(options = {}) {
  const env = options.env ?? process.env;
  const argv = options.argv ?? [];
  const eventName = options.eventName ?? env.GITHUB_EVENT_NAME ?? '';
  const eventPayload = options.eventPayload ?? null;
  const repository = options.repository ?? env.GITHUB_REPOSITORY ?? '';
  const sha = options.sha ?? env.GITHUB_SHA ?? '';
  const token = options.token ?? env.GITHUB_TOKEN ?? '';
  const fetchImpl = options.fetchImpl ?? globalThis.fetch;
  const concurrency = options.concurrency ?? DEFAULT_GITHUB_API_CONCURRENCY;
  const repoRoot = options.repoRoot ?? DEFAULT_REPO_ROOT;
  const readCommitMessages =
    options.readCommitMessages ?? ((range, count) => readGitCommitMessages(repoRoot, range, count));

  if (argv.includes('--urgent-fix-bypass') || argv.includes('--allow-budget-overrun')) {
    return {
      enabled: true,
      source: 'cli-flag',
      reason: 'CLI flag --urgent-fix-bypass',
    };
  }

  const rawEnvBypass = String(env?.URGENT_FIX_BYPASS ?? '')
    .trim()
    .toLowerCase();
  if (rawEnvBypass === 'true' || rawEnvBypass === '1') {
    const customReason = String(env?.URGENT_FIX_BYPASS_REASON ?? '').trim();
    return {
      enabled: true,
      source: 'env',
      reason: customReason || 'Environment variable URGENT_FIX_BYPASS=true',
    };
  }

  if (eventName === 'pull_request' || eventName === 'merge_group') {
    let mergeGroupClient = options.mergeGroupClient ?? null;
    if (
      eventName === 'merge_group' &&
      !mergeGroupClient &&
      token &&
      fetchImpl &&
      VALID_REPO_REGEX.test(repository)
    ) {
      mergeGroupClient = createGitHubMergeGroupClient({
        token,
        repository,
        fetchImpl,
      });
    }

    const resolved = await resolveEventUrgentFixBypass({
      eventName,
      eventPayload,
      client: mergeGroupClient,
      concurrency,
      onWarning: options.onWarning ?? (() => {}),
    });

    if (resolved.bypass) {
      if (eventName === 'pull_request') {
        const prNumber = resolved.matchedPrNumbers[0] ?? eventPayload?.pull_request?.number;
        const prSuffix = prNumber ? ` #${prNumber}` : '';
        return {
          enabled: true,
          source: 'pull-request-label',
          reason: `PR${prSuffix} has label "${URGENT_FIX_LABEL}"`,
        };
      }

      const matched = resolved.matchedPrNumbers;
      const reason =
        matched.length === 1
          ? `Referenced PR #${matched[0]} has label "${URGENT_FIX_LABEL}" (merge_group)`
          : matched.length > 1
            ? `Referenced PRs ${matched.map((n) => `#${n}`).join(', ')} have label "${URGENT_FIX_LABEL}" (merge_group)`
            : `Merge group PR has label "${URGENT_FIX_LABEL}" (merge_group)`;
      return {
        enabled: true,
        source: 'github-pr-label',
        reason,
      };
    }
  }

  const commitMessages = [];
  if (typeof options.commitMessage === 'string' && options.commitMessage.trim()) {
    commitMessages.push(options.commitMessage);
  }
  if (typeof env?.COMMIT_MESSAGE === 'string' && env.COMMIT_MESSAGE.trim()) {
    commitMessages.push(env.COMMIT_MESSAGE);
  }
  if (eventName === 'push') {
    if (Array.isArray(eventPayload?.commits)) {
      for (const commit of eventPayload.commits) {
        if (commit?.message) {
          commitMessages.push(commit.message);
        }
      }
    }
    if (eventPayload?.head_commit?.message) {
      commitMessages.push(eventPayload.head_commit.message);
    }
  }
  if (eventName === 'merge_group' && eventPayload?.merge_group?.head_commit?.message) {
    commitMessages.push(eventPayload.merge_group.head_commit.message);
  }

  if (commitMessages.length === 0 && options.checkGitTrailer !== false) {
    const baseSha =
      eventName === 'merge_group'
        ? eventPayload?.merge_group?.base_sha
        : eventName === 'push'
          ? eventPayload?.before
          : null;
    const range =
      baseSha && baseSha !== ZERO_GIT_SHA && VALID_SHA_REGEX.test(baseSha)
        ? `${baseSha}..HEAD`
        : 'HEAD';
    const gitMessages = readCommitMessages(range, range === 'HEAD' ? 1 : 20);
    if (gitMessages.length > 0) {
      commitMessages.push(...gitMessages);
    } else if (range !== 'HEAD') {
      commitMessages.push(...readCommitMessages('HEAD', 1));
    }
  }

  // On push and merge_group, query associated PRs via GitHub API for the `urgent-fix` label.
  if (
    (eventName === 'push' || eventName === 'merge_group') &&
    fetchImpl &&
    VALID_REPO_REGEX.test(repository)
  ) {
    const targetSha =
      (eventName === 'merge_group' ? eventPayload?.merge_group?.head_sha : null) || sha;

    if (VALID_SHA_REGEX.test(targetSha)) {
      try {
        const pullsUrl = `https://api.github.com/repos/${repository}/commits/${targetSha}/pulls`;
        const pulls = await fetchGitHubJson(pullsUrl, token, fetchImpl);
        if (Array.isArray(pulls)) {
          const matchingPr = pulls.find((pr) => hasUrgentFixLabel(pr?.labels));
          if (matchingPr) {
            return {
              enabled: true,
              source: 'github-commit-pr-label',
              reason: `Associated PR #${matchingPr.number} has label "${URGENT_FIX_LABEL}" (${eventName})`,
            };
          }
        }
      } catch (error) {
        if (options.onWarning) {
          options.onWarning(`Failed to query associated PRs for ${targetSha}: ${error.message}`);
        }
      }
    }

    // For merge_group or squash/merge commits where commits/{sha}/pulls may be empty,
    // inspect PR numbers referenced in commit messages and check their labels directly.
    const referencedPrNumbers = parsePrNumbersFromCommitMessages(commitMessages);
    if (referencedPrNumbers.length > 0) {
      const prResults = await mapWithConcurrency(
        referencedPrNumbers,
        async (prNumber) => {
          try {
            const prUrl = `https://api.github.com/repos/${repository}/pulls/${prNumber}`;
            const pr = await fetchGitHubJson(prUrl, token, fetchImpl);
            return hasUrgentFixLabel(pr?.labels) ? prNumber : null;
          } catch (error) {
            if (options.onWarning) {
              options.onWarning(`Failed to query PR #${prNumber}: ${error.message}`);
            }
            return null;
          }
        },
        { concurrency }
      );

      const matchedPrNumber = prResults.find((prNumber) => prNumber !== null);
      if (matchedPrNumber !== undefined) {
        return {
          enabled: true,
          source: 'github-pr-label',
          reason: `Referenced PR #${matchedPrNumber} has label "${URGENT_FIX_LABEL}" (${eventName})`,
        };
      }
    }
  }

  // Deterministic fallback: commit trailer `Bypass-Bundle-Budget: urgent-fix`.
  if (commitMessages.some((msg) => hasUrgentFixCommitTrailer(msg))) {
    return {
      enabled: true,
      source: 'commit-trailer',
      reason: `Commit trailer "${BYPASS_COMMIT_TRAILER_KEY}: ${URGENT_FIX_LABEL}"`,
    };
  }

  return {
    enabled: false,
    source: 'none',
    reason: '',
  };
}

function resolveGitRevParse(repoRoot = DEFAULT_REPO_ROOT, ref = 'HEAD') {
  try {
    const output = execFileSync('git', ['rev-parse', '--verify', ref], {
      cwd: repoRoot,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return VALID_SHA_REGEX.test(output) ? output : '';
  } catch {
    return '';
  }
}

/**
 * Resolves the base commit SHA for delta comparison from a GitHub Actions event payload.
 * On `pull_request` events, prefers `HEAD^1` when the checked-out commit is a synthetic
 * merge commit (`HEAD^2` exists), falling back to `eventPayload.pull_request.base.sha`
 * otherwise.
 */
export function resolveBaseShaFromEvent(eventName, eventPayload, options = {}) {
  const repoRoot = options.repoRoot ?? DEFAULT_REPO_ROOT;
  const resolveGitRef = options.resolveGitRef ?? ((ref) => resolveGitRevParse(repoRoot, ref));

  let candidate = '';
  if (eventName === 'pull_request') {
    const secondParent = resolveGitRef('HEAD^2');
    if (secondParent && secondParent !== ZERO_GIT_SHA && VALID_SHA_REGEX.test(secondParent)) {
      const firstParent = resolveGitRef('HEAD^1');
      if (firstParent && firstParent !== ZERO_GIT_SHA && VALID_SHA_REGEX.test(firstParent)) {
        candidate = firstParent;
      }
    }
    if (!candidate) {
      candidate = String(eventPayload?.pull_request?.base?.sha ?? '');
    }
  } else if (eventName === 'merge_group') {
    candidate = String(eventPayload?.merge_group?.base_sha ?? '');
  } else if (eventName === 'push') {
    candidate = String(eventPayload?.before ?? '');
  }

  if (!candidate || candidate === ZERO_GIT_SHA || !VALID_SHA_REGEX.test(candidate)) {
    return '';
  }
  return candidate;
}

/**
 * Reads an optional base stats file safely, returning `{ baseStats, degradedReason }`.
 * Missing or malformed base stats degrade safely to ceiling-only validation.
 */
export function loadBaseStatsSafely(baseStatsPath) {
  if (!baseStatsPath) {
    return { baseStats: null, degradedReason: 'no-base-stats-provided' };
  }

  if (!existsSync(baseStatsPath)) {
    return {
      baseStats: null,
      degradedReason: `base-stats-not-found (${baseStatsPath})`,
    };
  }

  try {
    const raw = readFileSync(baseStatsPath, 'utf8');
    const parsed = JSON.parse(raw);
    extractBaseInitialBundle(parsed);
    return { baseStats: parsed, degradedReason: null };
  } catch (error) {
    return {
      baseStats: null,
      degradedReason: `base-stats-invalid (${error.message})`,
    };
  }
}

/**
 * Reads browser-stats.json from disk and runs the cross-loop budget audit.
 * Throws on violations unless `urgentFixBypass` is enabled.
 */
export function auditCrossLoopBudgets(statsPath = DEFAULT_STATS_PATH, options = {}) {
  if (!existsSync(statsPath)) {
    throw new Error(
      `Bundle stats file not found at ${statsPath}. Run "pnpm run build:prod" first.`
    );
  }

  const raw = readFileSync(statsPath, 'utf8');
  let stats;
  try {
    stats = JSON.parse(raw);
  } catch (error) {
    throw new Error(`Failed to parse ${statsPath}: ${error.message}`);
  }

  let baseStats = options.baseStats ?? null;
  let degradedReason = options.degradedReason ?? null;

  if (!baseStats && options.baseInitialBytes === undefined && options.baseStatsPath) {
    const loaded = loadBaseStatsSafely(options.baseStatsPath);
    baseStats = loaded.baseStats;
    degradedReason = loaded.degradedReason;
  }

  const urgentFixBypass = Boolean(options.urgentFixBypass);
  const bypassReason = String(options.bypassReason ?? '').trim();
  const rawBaseSha = String(options.baseSha ?? '').trim();
  const baseSha = rawBaseSha && rawBaseSha !== ZERO_GIT_SHA ? rawBaseSha : '';
  const stepSummaryPath = options.stepSummaryPath ?? process.env.GITHUB_STEP_SUMMARY;

  if (baseSha && !baseStats && options.baseInitialBytes === undefined) {
    const reasonDetail = degradedReason ?? 'no-base-stats-provided';
    if (!urgentFixBypass) {
      const failClosedMessage = `[base-stats-missing] Base reference stats are required for base_sha ${baseSha}, but failed to load (${reasonDetail}). Refusing to silently degrade to ceiling-only validation (${formatBytes(options.maxCeilingBytes ?? INITIAL_BUNDLE_MAX_CEILING_BYTES)}) without the "${URGENT_FIX_LABEL}" bypass.`;
      if (stepSummaryPath) {
        const failureSummary = [
          '## ❌ Cross-loop bundle budget audit failed',
          '',
          `> **Error:** ${failClosedMessage}`,
          '',
        ].join('\n');
        appendFileSync(stepSummaryPath, `${failureSummary}\n`, 'utf8');
      }
      throw new Error(failClosedMessage);
    }

    const warningMessage = `Base reference stats unavailable for base_sha ${baseSha} (${reasonDetail}); degrading to ceiling-only validation because "${URGENT_FIX_LABEL}" bypass is active${bypassReason ? ` (${bypassReason})` : ''}.`;
    if (options.onWarning) {
      options.onWarning(warningMessage);
    }
  }

  const result = auditCrossLoopBudgetStats(stats, {
    ...options,
    baseStats,
    degradedReason,
  });
  const report = formatBudgetReport(result);
  const summaryMarkdown = formatBudgetStepSummary(result, {
    urgentFixBypass,
    bypassReason,
  });

  if (stepSummaryPath) {
    appendFileSync(stepSummaryPath, `${summaryMarkdown}\n`, 'utf8');
  }

  if (!result.ok) {
    if (urgentFixBypass) {
      return {
        ...result,
        bypassed: true,
        bypassReason,
        report,
        summaryMarkdown,
      };
    }

    throw new Error(report);
  }

  return {
    ...result,
    bypassed: false,
    bypassReason,
    report: '',
    summaryMarkdown,
  };
}

function parseFlagValue(argv, flag) {
  const flagIndex = argv.indexOf(flag);
  if (flagIndex !== -1 && argv[flagIndex + 1]) {
    return argv[flagIndex + 1];
  }
  return null;
}

function parseStatsPathArg(argv) {
  const value = parseFlagValue(argv, '--stats');
  return value ? resolve(value) : DEFAULT_STATS_PATH;
}

function parseBaseStatsPathArg(argv, env = process.env) {
  const cliValue = parseFlagValue(argv, '--base-stats');
  if (cliValue) {
    return resolve(cliValue);
  }
  const envValue = String(env?.BUNDLE_BASE_STATS_PATH ?? '').trim();
  return envValue ? resolve(envValue) : null;
}

function parseNumericArg(argv, flag, envValue) {
  const raw = parseFlagValue(argv, flag) ?? envValue;
  if (raw === null || raw === undefined || String(raw).trim() === '') {
    return undefined;
  }
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`Invalid numeric value for ${flag}: "${raw}"`);
  }
  return parsed;
}

function loadEventPayload(eventPath) {
  if (!eventPath || !existsSync(eventPath)) {
    return null;
  }
  try {
    return JSON.parse(readFileSync(eventPath, 'utf8'));
  } catch {
    return null;
  }
}

function sanitizeOutputValue(value) {
  return String(value ?? '')
    .replace(/[\r\n]+/g, ' ')
    .trim();
}

/**
 * Resolves CI context (`base_sha`, `urgent_fix_bypass`, `urgent_fix_bypass_reason`)
 * and writes outputs to `$GITHUB_OUTPUT` when provided.
 */
export async function resolveCiAuditContext(options = {}) {
  const env = options.env ?? process.env;
  const eventName = options.eventName ?? env.GITHUB_EVENT_NAME ?? '';
  const eventPayload = options.eventPayload ?? loadEventPayload(env.GITHUB_EVENT_PATH);
  const baseSha = resolveBaseShaFromEvent(eventName, eventPayload, {
    repoRoot: options.repoRoot,
    resolveGitRef: options.resolveGitRef,
  });

  const bypass = await resolveUrgentFixBypass({
    ...options,
    env,
    eventName,
    eventPayload,
  });

  const outputPath = options.githubOutputPath ?? env.GITHUB_OUTPUT;
  if (outputPath) {
    const lines = [
      `base_sha=${sanitizeOutputValue(baseSha)}`,
      `urgent_fix_bypass=${bypass.enabled ? 'true' : 'false'}`,
      `urgent_fix_bypass_reason=${sanitizeOutputValue(bypass.reason)}`,
    ];
    appendFileSync(outputPath, `${lines.join('\n')}\n`, 'utf8');
  }

  return {
    baseSha,
    urgentFixBypass: bypass.enabled,
    urgentFixBypassSource: bypass.source,
    urgentFixBypassReason: bypass.reason,
  };
}

function isExecutedDirectly() {
  if (!process.argv[1]) {
    return false;
  }
  return import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
}

async function runCli() {
  const argv = process.argv.slice(2);

  if (argv.includes('--resolve-ci-context')) {
    const context = await resolveCiAuditContext({
      onWarning: (msg) => console.warn(`⚠️ ${msg}`),
    });
    console.log(
      `Bundle audit CI context: base_sha=${context.baseSha || '(none)'}, urgent_fix_bypass=${context.urgentFixBypass}${context.urgentFixBypassReason ? ` (${context.urgentFixBypassReason})` : ''}`
    );
    return;
  }

  const statsPath = parseStatsPathArg(argv);
  const baseStatsPath = parseBaseStatsPathArg(argv, process.env);
  const baseInitialBytes = parseNumericArg(argv, '--base-bytes', process.env.BUNDLE_BASE_BYTES);
  const maxDeltaBytes = parseNumericArg(argv, '--max-delta', process.env.BUNDLE_MAX_DELTA_BYTES);
  const maxCeilingBytes = parseNumericArg(
    argv,
    '--max-ceiling',
    process.env.BUNDLE_MAX_CEILING_BYTES
  );

  const eventPayload = loadEventPayload(process.env.GITHUB_EVENT_PATH);
  const baseSha =
    parseFlagValue(argv, '--base-sha') ??
    (process.env.BUNDLE_BASE_SHA !== undefined
      ? process.env.BUNDLE_BASE_SHA
      : resolveBaseShaFromEvent(process.env.GITHUB_EVENT_NAME ?? '', eventPayload));
  const bypass = await resolveUrgentFixBypass({
    env: process.env,
    argv,
    eventPayload,
    onWarning: (msg) => console.warn(`⚠️ ${msg}`),
  });

  try {
    const result = auditCrossLoopBudgets(statsPath, {
      baseStatsPath,
      baseSha,
      baseInitialBytes,
      maxDeltaBytes,
      maxCeilingBytes,
      urgentFixBypass: bypass.enabled,
      bypassReason: bypass.reason,
      onWarning: (msg) => {
        console.warn(`⚠️ ${msg}`);
        if (process.env.GITHUB_ACTIONS === 'true') {
          console.log(`::warning title=Cross-loop bundle audit degraded::${msg}`);
        }
      },
    });

    if (result.bypassed) {
      const reasonSuffix = bypass.reason ? ` (${bypass.reason})` : '';
      console.warn(
        `⚠️ Cross-loop budget audit bypassed due to "urgent-fix"${reasonSuffix} (${result.violations.length} budget violation(s), ${result.staleExceptions.length} stale ratchet exception(s)):\n${result.report}`
      );
      if (process.env.GITHUB_ACTIONS === 'true') {
        for (const line of result.report.split('\n').filter(Boolean)) {
          console.log(`::warning title=Cross-loop budget bypass (urgent-fix)::${line}`);
        }
      }
    } else {
      const exceptionCount = Object.keys(COMPONENT_STYLE_RATCHET_EXCEPTIONS).length;
      const ib = result.initialBundle;
      const modeDetail =
        ib.mode === 'delta'
          ? `delta ${formatSignedBytes(ib.deltaBytes)} <= ${formatSignedBytes(ib.maxDeltaBytes)} (base ${formatBytes(ib.baseBytes)}), total ${formatBytes(ib.totalBytes)} <= ${formatBytes(ib.maxCeilingBytes)}`
          : `total ${formatBytes(ib.totalBytes)} <= ${formatBytes(ib.maxCeilingBytes)} (ceiling-only fallback: ${ib.degradedReason})`;
      const bypassNote = bypass.enabled
        ? ` (urgent-fix bypass enabled: ${bypass.reason}, no overruns detected)`
        : '';
      console.log(
        `✅ Cross-loop budget audit passed: initial bundle ${modeDetail}; ${result.componentStyles.length} component styles checked (base ${formatBytes(result.baseStyleLimitBytes)}, ${exceptionCount} temporary ratchet exception(s))${bypassNote}.`
      );
    }
  } catch (error) {
    console.error(`❌ Cross-loop budget audit failed:\n${error.message}`);
    process.exit(1);
  }
}

if (isExecutedDirectly()) {
  runCli().catch((error) => {
    console.error(`❌ Cross-loop budget audit failed:\n${error.message}`);
    process.exit(1);
  });
}

#!/usr/bin/env node

/**
 * Post-build CI budget ratchet guardrail for cross-loop performance protection.
 *
 * Validates:
 * 1. Initial bundle total size against a ratcheting ceiling (358 kB).
 * 2. Every Angular component stylesheet against the 4 kB base budget, allowing
 *    only an explicit, finite map of temporary per-file ratchet exceptions.
 * 3. Ratchet hygiene: fails when a listed exception already meets the 4 kB base
 *    budget (or is no longer emitted), forcing the exception list toward zero.
 * 4. Supports the `urgent-fix` PR label bypass (`URGENT_FIX_BYPASS=true` or
 *    `--urgent-fix-bypass`) to downgrade budget failures to non-blocking
 *    warnings with CI log and step summary traceability for P0/P1 hotfixes.
 */

import { appendFileSync, existsSync, readFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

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

export const INITIAL_BUNDLE_BUDGET_BYTES = 358_000; // 358.00 kB (ratchet above 356.46 kB with shared deferred fallback)
export const COMPONENT_STYLE_BASE_BUDGET_BYTES = 4_000; // 4.00 kB

/**
 * Temporary, finite ratchet exception ceilings for pre-existing component style debt.
 * Remove an entry as soon as the component drops to <= 4.00 kB (4000 B).
 */
export const COMPONENT_STYLE_RATCHET_EXCEPTIONS = Object.freeze({
  'src/app/sections/about/about.component.ts': 7_000, // 7.00 kB (currently ~6.96 kB)
  'src/app/layout/reel-index/reel-index.component.scss': 4_300, // 4.30 kB (currently ~4.23 kB)
});

const MAIN_CHUNK_FILENAME_PATTERN = /^(?:.*\/)?main(?:-[^/]+)?\.js$/;
const POLYFILLS_CHUNK_FILENAME_PATTERN = /^(?:.*\/)?polyfills(?:-[^/]+)?\.js$/;
const INITIAL_STYLES_FILENAME_PATTERN = /^(?:.*\/)?styles(?:-[^/]+)?\.css$/;
const ANGULAR_COMPONENT_STYLE_PREFIX = /^angular:styles\/component:[^;]+;[^;]+;/;

/**
 * Formats byte count as both exact bytes and SI kilobytes (matching Angular CLI).
 */
export function formatBytes(bytes) {
  const numericBytes = Number(bytes ?? 0);
  return `${numericBytes} B (${(numericBytes / BYTES_PER_KB).toFixed(2)} kB)`;
}

/**
 * Normalizes a POSIX-style path.
 */
function toPosixPath(inputPath) {
  return String(inputPath ?? '').replaceAll('\\', '/');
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
 * Audits parsed browser-stats.json against initial bundle and component style
 * ratchet budgets.
 */
export function auditCrossLoopBudgetStats(stats, options = {}) {
  const initialBudgetBytes = options.initialBudgetBytes ?? INITIAL_BUNDLE_BUDGET_BYTES;
  const componentStyleBaseBudgetBytes =
    options.componentStyleBaseBudgetBytes ?? COMPONENT_STYLE_BASE_BUDGET_BYTES;
  const ratchetExceptions = options.ratchetExceptions ?? COMPONENT_STYLE_RATCHET_EXCEPTIONS;
  const repoRoot = options.repoRoot ?? DEFAULT_REPO_ROOT;

  const initialBundle = calculateInitialBundle(stats);
  const componentStyles = extractComponentStyles(stats, repoRoot);

  const violations = [];

  if (initialBundle.totalBytes > initialBudgetBytes) {
    violations.push({
      type: 'initial-bundle',
      filePath: 'initial bundle',
      measuredBytes: initialBundle.totalBytes,
      limitBytes: initialBudgetBytes,
      overByBytes: initialBundle.totalBytes - initialBudgetBytes,
      chunks: initialBundle.chunks,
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
      limitBytes: initialBudgetBytes,
    },
    componentStyles,
    violations,
    staleExceptions,
    baseStyleLimitBytes: componentStyleBaseBudgetBytes,
  };
}

/**
 * Formats violations and stale ratchet exceptions into actionable messages
 * listing the exact file, measured bytes, and violated limit.
 */
export function formatBudgetReport(result) {
  const lines = [];

  for (const violation of result.violations) {
    if (violation.type === 'initial-bundle') {
      const chunkBreakdown = violation.chunks
        .map(({ chunk, bytes }) => `${chunk}: ${formatBytes(bytes)}`)
        .join(', ');
      lines.push(
        `[initial-bundle] Initial bundle (${chunkBreakdown}) is ${formatBytes(violation.measuredBytes)}, exceeding ratchet limit of ${formatBytes(violation.limitBytes)} by ${formatBytes(violation.overByBytes)}.`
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
 * Formats a Markdown step summary for GitHub Actions when `urgent-fix` bypasses
 * budget failures.
 */
export function formatUrgentFixStepSummary(result) {
  const rows = [];

  for (const violation of result.violations) {
    rows.push(
      `| \`${violation.filePath}\` | ${violation.type} | ${formatBytes(violation.measuredBytes)} | ${formatBytes(violation.limitBytes)} | +${formatBytes(violation.overByBytes)} |`
    );
  }

  for (const stale of result.staleExceptions) {
    const measuredLabel =
      stale.measuredBytes === null ? 'not emitted' : formatBytes(stale.measuredBytes);
    rows.push(
      `| \`${stale.filePath}\` | ratchet-hygiene | ${measuredLabel} | <= ${formatBytes(stale.baseLimitBytes)} | remove exception |`
    );
  }

  return [
    '## ⚠️ Cross-loop budget guardrail bypassed (`urgent-fix`)',
    '',
    'The `urgent-fix` label converted the following budget guardrail violations into non-blocking warnings for this P0/P1 hotfix. Please follow up to restore budgets after deployment:',
    '',
    '| Target | Check | Measured | Limit | Delta |',
    '| --- | --- | --- | --- | --- |',
    ...rows,
    '',
  ].join('\n');
}

/**
 * Parses whether urgent-fix bypass mode is enabled from options or environment.
 */
export function isUrgentFixBypassEnabled(env = process.env, argv = []) {
  if (argv.includes('--urgent-fix-bypass') || argv.includes('--allow-budget-overrun')) {
    return true;
  }
  const raw = String(env?.URGENT_FIX_BYPASS ?? '')
    .trim()
    .toLowerCase();
  return raw === 'true' || raw === '1';
}

/**
 * Reads browser-stats.json from disk and runs the cross-loop budget ratchet audit.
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

  const result = auditCrossLoopBudgetStats(stats, options);
  const urgentFixBypass = Boolean(options.urgentFixBypass);
  const report = formatBudgetReport(result);

  if (!result.ok) {
    if (urgentFixBypass) {
      const summaryMarkdown = formatUrgentFixStepSummary(result);
      const stepSummaryPath = options.stepSummaryPath ?? process.env.GITHUB_STEP_SUMMARY;
      if (stepSummaryPath) {
        appendFileSync(stepSummaryPath, `${summaryMarkdown}\n`, 'utf8');
      }
      return {
        ...result,
        bypassed: true,
        report,
        summaryMarkdown,
      };
    }

    throw new Error(report);
  }

  return {
    ...result,
    bypassed: false,
    report: '',
    summaryMarkdown: '',
  };
}

function parseStatsPathArg(argv) {
  const flagIndex = argv.indexOf('--stats');
  if (flagIndex !== -1 && argv[flagIndex + 1]) {
    return resolve(argv[flagIndex + 1]);
  }
  return DEFAULT_STATS_PATH;
}

function isExecutedDirectly() {
  if (!process.argv[1]) {
    return false;
  }
  return import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
}

if (isExecutedDirectly()) {
  const argv = process.argv.slice(2);
  const statsPath = parseStatsPathArg(argv);
  const urgentFixBypass = isUrgentFixBypassEnabled(process.env, argv);

  try {
    const result = auditCrossLoopBudgets(statsPath, { urgentFixBypass });

    if (result.bypassed) {
      console.warn(
        `⚠️ Cross-loop budget audit bypassed due to "urgent-fix" label (${result.violations.length} budget violation(s), ${result.staleExceptions.length} stale ratchet exception(s)):\n${result.report}`
      );
      if (process.env.GITHUB_ACTIONS === 'true') {
        for (const line of result.report.split('\n').filter(Boolean)) {
          console.log(`::warning title=Cross-loop budget bypass (urgent-fix)::${line}`);
        }
      }
    } else {
      const exceptionCount = Object.keys(COMPONENT_STYLE_RATCHET_EXCEPTIONS).length;
      const bypassNote = urgentFixBypass
        ? ' (urgent-fix bypass enabled, no overruns detected)'
        : '';
      console.log(
        `✅ Cross-loop budget audit passed: initial bundle ${formatBytes(result.initialBundle.totalBytes)} <= ${formatBytes(result.initialBundle.limitBytes)}; ${result.componentStyles.length} component styles checked (base ${formatBytes(result.baseStyleLimitBytes)}, ${exceptionCount} temporary ratchet exception(s))${bypassNote}.`
      );
    }
  } catch (error) {
    console.error(`❌ Cross-loop budget audit failed:\n${error.message}`);
    process.exit(1);
  }
}

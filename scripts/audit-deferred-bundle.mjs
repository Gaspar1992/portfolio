#!/usr/bin/env node

/**
 * Post-build audit script that verifies deferred-only modules are not hoisted
 * into the main entry chunk and that KeyboardShortcutsComponent has a lazy chunk.
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export const DEFAULT_STATS_PATH = join(__dirname, '..', 'dist', 'portfolio', 'browser-stats.json');

export const KEYBOARD_SHORTCUTS_MODULE =
  'src/app/layout/keyboard-shortcuts/keyboard-shortcuts.component.ts';

export const DEFERRED_ONLY_MODULES = Object.freeze([
  KEYBOARD_SHORTCUTS_MODULE,
  'src/app/layout/deferred-modals-host/deferred-modals-host.component.ts',
  'src/app/layout/cinema-stage-environment/cinema-stage-environment.component.ts',
  'src/app/layout/cinema-screen-chrome/cinema-screen-chrome.component.ts',
  'src/app/layout/cinema-the-end/cinema-the-end.component.ts',
  'src/app/layout/reel-index/reel-index.component.ts',
  'src/app/layout/footer/footer.component.ts',
  'src/app/layout/section-copy-link/section-copy-link.component.ts',
  'src/app/shared/ui/deferred-view-fallback/deferred-view-fallback.component.ts',
  'src/app/shared/ui/deferred-view-fallback/deferred-chunk-retry.ts',
  'src/app/shared/ui/modal-dialog/modal-dialog.component.ts',
  'src/app/shared/ui/web-mcp-inspector/web-mcp-inspector-modal.component.ts',
  'src/app/shared/ui/disclosure-panel/disclosure-panel.component.ts',
  'src/app/shared/ui/production-credits/production-credits.component.ts',
  'src/app/shared/ui/modal-scroll-lock.service.ts',
  'src/app/core/services/section-highlight.service.ts',
  'src/app/core/services/contact-context.service.ts',
  'src/app/core/services/recruiter-brief.service.ts',
  'src/app/core/services/web-mcp.service.ts',
  'src/app/core/pipes/date-range.pipe.ts',
  'src/app/core/utils/architecture-brief.ts',
  'src/app/core/utils/contact-correspondence.ts',
  'src/app/core/utils/cv-paths.ts',
  'src/app/core/utils/profile-curation.mjs',
  'src/app/core/utils/recruiter-brief.ts',
  'src/app/core/utils/skill-display-labels.mjs',
  'src/app/core/utils/url-validation.mjs',
  'public/cv-manifest.json',
]);

const MAIN_CHUNK_FILENAME_PATTERN = /^(?:.*\/)?main(?:-[^/]+)?\.js$/;

/**
 * Normalizes esbuild metadata paths to forward-slash repository-relative paths.
 */
export function normalizeModulePath(inputPath) {
  return String(inputPath ?? '')
    .replaceAll('\\', '/')
    .replace(/^\.\//, '');
}

/**
 * Audits parsed esbuild browser-stats.json data for hoisted deferred-only modules.
 */
export function auditDeferredBundleStats(stats) {
  if (!stats || typeof stats !== 'object' || !stats.outputs || typeof stats.outputs !== 'object') {
    throw new Error('Invalid browser-stats.json: missing "outputs" object');
  }

  const jsOutputs = Object.entries(stats.outputs).filter(([outputKey]) =>
    outputKey.endsWith('.js')
  );

  const mainEntry =
    jsOutputs.find(([, meta]) => normalizeModulePath(meta?.entryPoint) === 'src/main.ts') ??
    jsOutputs.find(([outputKey]) =>
      MAIN_CHUNK_FILENAME_PATTERN.test(normalizeModulePath(outputKey))
    );

  if (!mainEntry) {
    throw new Error('Could not locate main entry chunk in browser-stats.json');
  }

  const [mainChunk, mainMeta] = mainEntry;
  const mainInputs = new Map();
  for (const [inputPath, inputMeta] of Object.entries(mainMeta?.inputs ?? {})) {
    mainInputs.set(normalizeModulePath(inputPath), Number(inputMeta?.bytesInOutput ?? 0));
  }

  const hoistedModules = DEFERRED_ONLY_MODULES.filter((modulePath) =>
    mainInputs.has(modulePath)
  ).map((modulePath) => ({
    modulePath,
    bytesInOutput: mainInputs.get(modulePath) ?? 0,
  }));

  const keyboardShortcutsChunks = jsOutputs
    .filter(([outputKey, meta]) => {
      if (outputKey === mainChunk) {
        return false;
      }
      return normalizeModulePath(meta?.entryPoint) === KEYBOARD_SHORTCUTS_MODULE;
    })
    .map(([outputKey, meta]) => ({
      chunk: outputKey,
      bytes: Number(meta?.bytes ?? 0),
    }));

  return {
    ok: hoistedModules.length === 0 && keyboardShortcutsChunks.length > 0,
    mainChunk,
    mainBytes: Number(mainMeta?.bytes ?? 0),
    hoistedModules,
    keyboardShortcutsChunks,
  };
}

/**
 * Reads browser-stats.json from disk and throws if deferred bundle invariants fail.
 */
export function auditDeferredBundle(statsPath = DEFAULT_STATS_PATH) {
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

  const result = auditDeferredBundleStats(stats);

  if (!result.ok) {
    const problems = [];
    if (result.hoistedModules.length > 0) {
      const list = result.hoistedModules
        .map(({ modulePath, bytesInOutput }) => `  - ${modulePath} (${bytesInOutput} B)`)
        .join('\n');
      problems.push(
        `Deferred-only modules hoisted into ${result.mainChunk}:\n${list}\nImport these modules directly via @layout/*, @core/*, or @shared/ui/* instead of eager barrels.`
      );
    }
    if (result.keyboardShortcutsChunks.length === 0) {
      problems.push(
        `Missing dedicated lazy chunk for ${KEYBOARD_SHORTCUTS_MODULE}. Ensure KeyboardShortcutsComponent is imported directly and deferred under @defer.`
      );
    }
    throw new Error(problems.join('\n\n'));
  }

  return result;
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
  try {
    const statsPath = parseStatsPathArg(process.argv.slice(2));
    const result = auditDeferredBundle(statsPath);
    const shortcutChunkList = result.keyboardShortcutsChunks
      .map(({ chunk, bytes }) => `${chunk} (${(bytes / 1000).toFixed(2)} kB)`)
      .join(', ');
    console.log(
      `✅ Deferred bundle audit passed: 0/${DEFERRED_ONLY_MODULES.length} deferred-only modules in ${result.mainChunk} (${(result.mainBytes / 1000).toFixed(2)} kB); KeyboardShortcutsComponent lazy chunk: ${shortcutChunkList}`
    );
  } catch (error) {
    console.error(`❌ Deferred bundle audit failed:\n${error.message}`);
    process.exit(1);
  }
}

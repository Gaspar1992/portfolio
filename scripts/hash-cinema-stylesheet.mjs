#!/usr/bin/env node

/**
 * Post-build script that content-hashes dist/portfolio/browser/cinema-stage.css
 * and updates the meta[data-cinema-stage] content attribute in index.html
 * without modifying any inline script bodies (preserving autoCsp SHA-256 hashes).
 */

import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export const DEFAULT_DIST_DIR = join(__dirname, '..', 'dist', 'portfolio', 'browser');
const SOURCE_CSS_FILENAME = 'cinema-stage.css';
const HASHED_CSS_PATTERN = /^cinema-stage-[a-f0-9]+\.css$/i;
const CINEMA_META_TAG_REGEX =
  /<meta\b[^>]*\bdata-cinema-stage(?:=(?:"[^"]*"|'[^']*'|[^\s>]+))?[^>]*>/gi;
const CONTENT_ATTR_REGEX = /(\bcontent\s*=\s*)(?:"([^"]*)"|'([^']*)')/i;

/**
 * Computes a short deterministic SHA-256 content hash for the given buffer or string.
 */
export function computeShortHash(content, length = 8) {
  return createHash('sha256').update(content).digest('hex').slice(0, length);
}

/**
 * Rewrites the content attribute on every <meta ... data-cinema-stage> tag in HTML
 * without touching any inline <script> bodies.
 */
export function rewriteCinemaMetaContent(html, hashedFilename) {
  let matchCount = 0;

  const updatedHtml = html.replace(CINEMA_META_TAG_REGEX, (originalTag) => {
    matchCount += 1;
    if (!CONTENT_ATTR_REGEX.test(originalTag)) {
      throw new Error('Found <meta ... data-cinema-stage> tag without a content attribute');
    }
    return originalTag.replace(CONTENT_ATTR_REGEX, (_match, prefix) => {
      return `${prefix}"${hashedFilename}"`;
    });
  });

  if (matchCount === 0) {
    throw new Error('Could not find <meta ... data-cinema-stage> tag in index.html');
  }

  return updatedHtml;
}

/**
 * Hashes cinema-stage.css in distDir, renames it to cinema-stage-<hash>.css,
 * and updates index.html to reference the hashed filename.
 */
export function hashCinemaStylesheet(distDir = DEFAULT_DIST_DIR) {
  const cssPath = join(distDir, SOURCE_CSS_FILENAME);
  const indexHtmlPath = join(distDir, 'index.html');

  if (!existsSync(cssPath)) {
    throw new Error(`Cinema stylesheet not found at ${cssPath}`);
  }
  if (!existsSync(indexHtmlPath)) {
    throw new Error(`index.html not found at ${indexHtmlPath}`);
  }

  const cssContent = readFileSync(cssPath);
  const hash = computeShortHash(cssContent);
  const hashedFilename = `cinema-stage-${hash}.css`;
  const hashedCssPath = join(distDir, hashedFilename);

  for (const entry of readdirSync(distDir)) {
    if (HASHED_CSS_PATTERN.test(entry) && entry !== hashedFilename) {
      rmSync(join(distDir, entry), { force: true });
    }
  }

  renameSync(cssPath, hashedCssPath);

  const indexHtml = readFileSync(indexHtmlPath, 'utf8');
  const updatedHtml = rewriteCinemaMetaContent(indexHtml, hashedFilename);
  writeFileSync(indexHtmlPath, updatedHtml, 'utf8');

  return { hash, hashedFilename, hashedCssPath, indexHtmlPath };
}

function isExecutedDirectly() {
  if (!process.argv[1]) {
    return false;
  }
  return import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
}

if (isExecutedDirectly()) {
  try {
    const result = hashCinemaStylesheet();
    console.log(`✅ Hashed cinema stylesheet: ${SOURCE_CSS_FILENAME} → ${result.hashedFilename}`);
  } catch (error) {
    console.error(`❌ Failed to hash cinema stylesheet: ${error.message}`);
    process.exit(1);
  }
}

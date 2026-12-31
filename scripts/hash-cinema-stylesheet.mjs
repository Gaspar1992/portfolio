#!/usr/bin/env node

/**
 * Post-build script that content-hashes non-injected stylesheets
 * (cinema-stage.css and print.css) in dist/portfolio/browser, updating
 * meta[data-cinema-stage] content (preserving autoCsp SHA-256 hashes on
 * inline scripts) and declarative link[data-print-dossier] href in index.html.
 */

import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export const DEFAULT_DIST_DIR = join(__dirname, '..', 'dist', 'portfolio', 'browser');

const CINEMA_META_TAG_REGEX =
  /<meta\b[^>]*\bdata-cinema-stage(?:=(?:"[^"]*"|'[^']*'|[^\s>]+))?[^>]*>/gi;
const CONTENT_ATTR_REGEX = /(\bcontent\s*=\s*)(?:"([^"]*)"|'([^']*)')/i;

const HREF_ATTR_REGEX = /(\bhref\s*=\s*)(?:"([^"]*)"|'([^']*)')/i;
const BEASTIES_PRINT_BLOCK_REGEX =
  /(?:<style\b[^>]*>\s*@media\s+print\b[\s\S]*?<\/style>)?\s*(<link\b[^>]*\bdata-print-dossier(?:=(?:"[^"]*"|'[^']*'|[^\s>]+))?[^>]*>)(?:\s*<noscript>\s*<link\b[^>]*\bdata-print-dossier(?:=(?:"[^"]*"|'[^']*'|[^\s>]+))?[^>]*>\s*<\/noscript>)?/gi;
const BEASTIES_MEDIA_ATTR_REGEX = /\s+data-beasties-media=(?:"[^"]*"|'[^']*'|[^\s>]+)/gi;

const CINEMA_STYLESHEET_CONFIG = Object.freeze({
  label: 'Cinema stylesheet',
  sourceFilename: 'cinema-stage.css',
  bundlePrefix: 'cinema-stage',
  hashedPattern: /^cinema-stage-[a-f0-9]+\.css$/i,
  rewriteHtml: rewriteCinemaMetaContent,
});

const PRINT_STYLESHEET_CONFIG = Object.freeze({
  label: 'Print stylesheet',
  sourceFilename: 'print.css',
  bundlePrefix: 'print',
  hashedPattern: /^print-[a-f0-9]+\.css$/i,
  dataAttr: 'data-print-dossier',
  rewriteHtml: rewritePrintLinkHref,
});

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
 * Rewrites the href attribute on every <link ... data-print-dossier> tag in HTML,
 * stripping any Beasties-inlined @media print <style> block and redundant
 * data-beasties-media/<noscript> wrapper so zero @media print rules remain inline.
 */
export function rewritePrintLinkHref(html, hashedFilename) {
  let matchCount = 0;

  const updatedHtml = html.replace(BEASTIES_PRINT_BLOCK_REGEX, (_fullMatch, originalTag) => {
    matchCount += 1;
    if (!HREF_ATTR_REGEX.test(originalTag)) {
      throw new Error(
        `Found <link ... ${PRINT_STYLESHEET_CONFIG.dataAttr}> tag without an href attribute`
      );
    }
    return originalTag
      .replace(BEASTIES_MEDIA_ATTR_REGEX, '')
      .replace(HREF_ATTR_REGEX, (_match, prefix) => `${prefix}"${hashedFilename}"`);
  });

  if (matchCount === 0) {
    throw new Error(
      `Could not find <link ... ${PRINT_STYLESHEET_CONFIG.dataAttr}> tag in index.html`
    );
  }

  return updatedHtml;
}

function hashStylesheetAsset(distDir, config) {
  const cssPath = join(distDir, config.sourceFilename);
  const indexHtmlPath = join(distDir, 'index.html');

  if (!existsSync(cssPath)) {
    throw new Error(`${config.label} not found at ${cssPath}`);
  }
  if (!existsSync(indexHtmlPath)) {
    throw new Error(`index.html not found at ${indexHtmlPath}`);
  }

  const cssContent = readFileSync(cssPath);
  const hash = computeShortHash(cssContent);
  const hashedFilename = `${config.bundlePrefix}-${hash}.css`;
  const hashedCssPath = join(distDir, hashedFilename);

  for (const entry of readdirSync(distDir)) {
    if (config.hashedPattern.test(entry) && entry !== hashedFilename) {
      rmSync(join(distDir, entry), { force: true });
    }
  }

  renameSync(cssPath, hashedCssPath);

  const indexHtml = readFileSync(indexHtmlPath, 'utf8');
  const updatedHtml = config.rewriteHtml(indexHtml, hashedFilename);
  writeFileSync(indexHtmlPath, updatedHtml, 'utf8');

  return { hash, hashedFilename, hashedCssPath, indexHtmlPath };
}

/**
 * Hashes cinema-stage.css in distDir, renames it to cinema-stage-<hash>.css,
 * and updates index.html to reference the hashed filename.
 */
export function hashCinemaStylesheet(distDir = DEFAULT_DIST_DIR) {
  return hashStylesheetAsset(distDir, CINEMA_STYLESHEET_CONFIG);
}

/**
 * Hashes print.css in distDir, renames it to print-<hash>.css,
 * and updates index.html to reference the hashed filename.
 */
export function hashPrintStylesheet(distDir = DEFAULT_DIST_DIR) {
  return hashStylesheetAsset(distDir, PRINT_STYLESHEET_CONFIG);
}

/**
 * Hashes all non-injected stylesheets (cinema-stage.css and print.css).
 */
export function hashMediaStylesheets(distDir = DEFAULT_DIST_DIR) {
  const cinema = hashCinemaStylesheet(distDir);
  const print = hashPrintStylesheet(distDir);
  return { cinema, print };
}

function isExecutedDirectly() {
  if (!process.argv[1]) {
    return false;
  }
  return import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
}

if (isExecutedDirectly()) {
  try {
    const { cinema, print } = hashMediaStylesheets();
    console.log(
      `✅ Hashed cinema stylesheet: ${CINEMA_STYLESHEET_CONFIG.sourceFilename} → ${cinema.hashedFilename}`
    );
    console.log(
      `✅ Hashed print stylesheet: ${PRINT_STYLESHEET_CONFIG.sourceFilename} → ${print.hashedFilename}`
    );
  } catch (error) {
    console.error(`❌ Failed to hash media-gated stylesheets: ${error.message}`);
    process.exit(1);
  }
}

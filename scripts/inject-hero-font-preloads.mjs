#!/usr/bin/env node

/**
 * Post-build script that parses the Angular-inlined @font-face <style> block
 * in dist/portfolio/browser/index.html, extracts the exact Latin (U+0000-00FF)
 * .woff2 URLs for the above-the-fold Hero fonts (Cinzel normal 400..900 and
 * Playfair Display italic 400), and injects matching
 * <link rel="preload" as="font" type="font/woff2" href="<url>" crossorigin>
 * tags immediately after <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
 * without modifying any CSP meta tag or inline <script> body.
 */

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

export const DEFAULT_DIST_DIR = join(__dirname, '..', 'dist', 'portfolio', 'browser');

export const HERO_FONT_TARGETS = Object.freeze([
  Object.freeze({
    family: 'Cinzel',
    style: 'normal',
    weight: '400 900',
    unicodeRangeToken: 'U+0000-00FF',
  }),
  Object.freeze({
    family: 'Playfair Display',
    style: 'italic',
    weight: '400',
    unicodeRangeToken: 'U+0000-00FF',
  }),
]);

const STYLE_BLOCK_REGEX = /<style\b[^>]*>([\s\S]*?)<\/style>/gi;
const FONT_FACE_RULE_REGEX = /@font-face\s*\{([^}]*)\}/gi;
const CSS_COMMENT_REGEX = /\/\*[\s\S]*?\*\//g;
const WOFF2_SRC_URL_REGEX =
  /url\(\s*(?:"([^"]+\.woff2(?:[?#][^"]*)?)"|'([^']+\.woff2(?:[?#][^']*)?)'|([^)'"\s]+\.woff2(?:[?#][^)'"\s]*)?))\s*\)(?:\s*format\(\s*['"]?woff2['"]?\s*\))?/i;

const LINK_TAG_REGEX = /<link\b[^>]*>/gi;
const REL_PRECONNECT_REGEX = /\brel\s*=\s*(?:"preconnect"|'preconnect'|preconnect(?=[\s>]))/i;
const HREF_FONTS_GSTATIC_REGEX =
  /\bhref\s*=\s*(?:"https:\/\/fonts\.gstatic\.com\/?"|'https:\/\/fonts\.gstatic\.com\/?')/i;
const CROSSORIGIN_ATTR_REGEX = /\bcrossorigin(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?(?=[\s>])/i;
const REL_PRELOAD_REGEX = /\brel\s*=\s*(?:"preload"|'preload'|preload(?=[\s>]))/i;
const AS_FONT_REGEX = /\bas\s*=\s*(?:"font"|'font'|font(?=[\s>]))/i;
const HREF_VALUE_REGEX = /\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/i;

function stripQuotes(value) {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith("'") && trimmed.endsWith("'")) ||
    (trimmed.startsWith('"') && trimmed.endsWith('"'))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

function normalizeWhitespace(value) {
  return value.trim().replace(/\s+/g, ' ');
}

function parseFontFaceDeclarations(blockBody) {
  const declarations = new Map();
  const cleaned = blockBody.replace(CSS_COMMENT_REGEX, '');

  for (const rawDecl of cleaned.split(';')) {
    const colonIndex = rawDecl.indexOf(':');
    if (colonIndex === -1) {
      continue;
    }
    const property = rawDecl.slice(0, colonIndex).trim().toLowerCase();
    const value = rawDecl.slice(colonIndex + 1).trim();
    if (property && value) {
      declarations.set(property, value);
    }
  }

  return declarations;
}

function hasUnicodeRangeToken(unicodeRangeValue, expectedToken) {
  if (!unicodeRangeValue) {
    return false;
  }
  const normalizedExpected = expectedToken.trim().toUpperCase();
  return unicodeRangeValue
    .split(',')
    .some((token) => token.trim().toUpperCase() === normalizedExpected);
}

function extractWoff2Url(srcValue) {
  if (!srcValue) {
    return null;
  }
  const match = srcValue.match(WOFF2_SRC_URL_REGEX);
  if (!match) {
    return null;
  }
  return match[1] ?? match[2] ?? match[3] ?? null;
}

/**
 * Parses inlined @font-face rules inside <style> blocks in HTML and returns
 * the matched Latin .woff2 URLs for each target Hero font.
 */
export function extractHeroFontUrls(html, targets = HERO_FONT_TARGETS) {
  const parsedFaces = [];

  for (const styleMatch of html.matchAll(STYLE_BLOCK_REGEX)) {
    const styleContent = styleMatch[1] ?? '';
    for (const faceMatch of styleContent.matchAll(FONT_FACE_RULE_REGEX)) {
      const decls = parseFontFaceDeclarations(faceMatch[1] ?? '');
      const family = decls.has('font-family') ? stripQuotes(decls.get('font-family')) : '';
      const style = decls.has('font-style') ? decls.get('font-style').trim().toLowerCase() : '';
      const weight = decls.has('font-weight') ? normalizeWhitespace(decls.get('font-weight')) : '';
      const unicodeRange = decls.get('unicode-range') ?? '';
      const url = extractWoff2Url(decls.get('src') ?? '');

      if (family && url) {
        parsedFaces.push({ family, style, weight, unicodeRange, url });
      }
    }
  }

  const matched = [];
  const missing = [];

  for (const target of targets) {
    const face = parsedFaces.find(
      (candidate) =>
        candidate.family.toLowerCase() === target.family.toLowerCase() &&
        candidate.style === target.style.toLowerCase() &&
        candidate.weight === normalizeWhitespace(target.weight) &&
        hasUnicodeRangeToken(candidate.unicodeRange, target.unicodeRangeToken)
    );

    if (!face) {
      missing.push(
        `${target.family} (style: ${target.style}, weight: ${target.weight}, unicode-range: ${target.unicodeRangeToken})`
      );
      continue;
    }

    matched.push({
      family: target.family,
      style: target.style,
      weight: target.weight,
      url: face.url,
    });
  }

  if (missing.length > 0) {
    throw new Error(
      `Could not find required Latin @font-face rule(s) in compiled HTML: ${missing.join('; ')}`
    );
  }

  return matched;
}

/**
 * Formats a <link rel="preload"> tag for a .woff2 font URL.
 */
export function buildFontPreloadTag(url) {
  return `<link rel="preload" as="font" type="font/woff2" href="${url}" crossorigin>`;
}

function isFontsGstaticPreconnectLink(tag) {
  return (
    REL_PRECONNECT_REGEX.test(tag) &&
    HREF_FONTS_GSTATIC_REGEX.test(tag) &&
    CROSSORIGIN_ATTR_REGEX.test(tag)
  );
}

function removeExistingPreloadsForUrls(html, urls) {
  const urlSet = new Set(urls);
  return html.replace(/(\r?\n[ \t]*)?(<link\b[^>]*>)/gi, (fullMatch, _leadingBreak = '', tag) => {
    if (!REL_PRELOAD_REGEX.test(tag) || !AS_FONT_REGEX.test(tag)) {
      return fullMatch;
    }
    const hrefMatch = tag.match(HREF_VALUE_REGEX);
    const href = hrefMatch ? (hrefMatch[1] ?? hrefMatch[2] ?? hrefMatch[3] ?? '') : '';
    if (!urlSet.has(href)) {
      return fullMatch;
    }
    return '';
  });
}

/**
 * Injects <link rel="preload" as="font" type="font/woff2" href="<url>" crossorigin>
 * tags for the matched Hero fonts immediately after
 * <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin> in HTML.
 * Idempotent and preserves CSP meta tags and inline scripts untouched.
 */
export function injectHeroFontPreloadsHtml(html, targets = HERO_FONT_TARGETS) {
  const preloads = extractHeroFontUrls(html, targets);
  const cleanedHtml = removeExistingPreloadsForUrls(
    html,
    preloads.map((item) => item.url)
  );

  let preconnectMatch = null;
  for (const match of cleanedHtml.matchAll(LINK_TAG_REGEX)) {
    if (isFontsGstaticPreconnectLink(match[0])) {
      preconnectMatch = match;
      break;
    }
  }

  if (!preconnectMatch || preconnectMatch.index === undefined) {
    throw new Error(
      'Could not find <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin> in index.html'
    );
  }

  const insertIndex = preconnectMatch.index + preconnectMatch[0].length;
  const beforePreconnect = cleanedHtml.slice(0, preconnectMatch.index);
  const lineMatch = beforePreconnect.match(/(\r?\n)([ \t]*)$/);
  const separator = lineMatch ? `${lineMatch[1]}${lineMatch[2]}` : '';

  const preloadMarkup = preloads
    .map((item) => `${separator}${buildFontPreloadTag(item.url)}`)
    .join('');

  return `${cleanedHtml.slice(0, insertIndex)}${preloadMarkup}${cleanedHtml.slice(insertIndex)}`;
}

/**
 * Reads distDir/index.html, injects Hero font preload tags, and writes it back.
 */
export function injectHeroFontPreloads(distDir = DEFAULT_DIST_DIR, targets = HERO_FONT_TARGETS) {
  const indexHtmlPath = join(distDir, 'index.html');

  if (!existsSync(indexHtmlPath)) {
    throw new Error(`index.html not found at ${indexHtmlPath}`);
  }

  const indexHtml = readFileSync(indexHtmlPath, 'utf8');
  const preloads = extractHeroFontUrls(indexHtml, targets);
  const updatedHtml = injectHeroFontPreloadsHtml(indexHtml, targets);

  writeFileSync(indexHtmlPath, updatedHtml, 'utf8');

  return { preloads, indexHtmlPath };
}

function isExecutedDirectly() {
  if (!process.argv[1]) {
    return false;
  }
  return import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
}

if (isExecutedDirectly()) {
  try {
    const { preloads } = injectHeroFontPreloads();
    for (const preload of preloads) {
      console.log(`✅ Preloaded Hero font: ${preload.family} (${preload.style}) → ${preload.url}`);
    }
  } catch (error) {
    console.error(`❌ Failed to inject Hero font preloads: ${error.message}`);
    process.exit(1);
  }
}

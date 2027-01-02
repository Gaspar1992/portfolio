import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  buildFontPreloadTag,
  extractHeroFontUrls,
  injectHeroFontPreloads,
  injectHeroFontPreloadsHtml,
} from './inject-hero-font-preloads.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = join(__dirname, '..');

const CINZEL_LATIN_EXT_URL = 'https://fonts.gstatic.com/s/cinzel/v26/8vIJ7ww63mVu7gt7-GT7LEc.woff2';
const CINZEL_LATIN_URL = 'https://fonts.gstatic.com/s/cinzel/v26/8vIJ7ww63mVu7gt79mT7.woff2';
const LIBRE_LATIN_URL =
  'https://fonts.gstatic.com/s/librebaskerville/v24/kmKUZrc3Hgbbcjq75U4uslyuy4kn0olVQ-LglH6T17uj8Q4iDgNP.woff2';
const PLAYFAIR_ITALIC_CYRILLIC_URL =
  'https://fonts.gstatic.com/s/playfairdisplay/v40/nuFRD-vYSZviVYUb_rj3ij__anPXDTnCjmHKM4nYO7KN_qiTXtXA-W2r.woff2';
const PLAYFAIR_ITALIC_LATIN_URL =
  'https://fonts.gstatic.com/s/playfairdisplay/v40/nuFRD-vYSZviVYUb_rj3ij__anPXDTnCjmHKM4nYO7KN_qiTXtHA-Q.woff2';
const PLAYFAIR_NORMAL_LATIN_URL =
  'https://fonts.gstatic.com/s/playfairdisplay/v40/nuFvD-vYSZviVYUb_rj3ij__anPXJzDwcbmjWBN2PKeiunDXbtM.woff2';

const SAMPLE_FONT_FACE_STYLE = `<style>@font-face{font-family:'Cinzel';font-style:normal;font-weight:400 900;font-display:swap;src:url(${CINZEL_LATIN_EXT_URL}) format('woff2');unicode-range:U+0100-02BA, U+02BD-02C5;}@font-face{font-family:'Cinzel';font-style:normal;font-weight:400 900;font-display:swap;src:url(${CINZEL_LATIN_URL}) format('woff2');unicode-range:U+0000-00FF, U+0131, U+0152-0153, U+FEFF, U+FFFD;}@font-face{font-family:'Libre Baskerville';font-style:normal;font-weight:400;font-display:swap;src:url(${LIBRE_LATIN_URL}) format('woff2');unicode-range:U+0000-00FF, U+0131;}@font-face{font-family:'Playfair Display';font-style:italic;font-weight:400;font-display:swap;src:url(${PLAYFAIR_ITALIC_CYRILLIC_URL}) format('woff2');unicode-range:U+0301, U+0400-045F;}@font-face{font-family:'Playfair Display';font-style:italic;font-weight:400;font-display:swap;src:url(${PLAYFAIR_ITALIC_LATIN_URL}) format('woff2');unicode-range:U+0000-00FF, U+0131, U+FEFF, U+FFFD;}@font-face{font-family:'Playfair Display';font-style:normal;font-weight:700;font-display:swap;src:url(${PLAYFAIR_NORMAL_LATIN_URL}) format('woff2');unicode-range:U+0000-00FF, U+0131;}</style>`;

const SAMPLE_CSP_META = `<meta http-equiv="Content-Security-Policy" content="script-src 'strict-dynamic' 'sha256-3XKYLrLzpi8QCMMbEstTn6XWSaJzX+neKLma12Kbzb8=' https: 'unsafe-inline';object-src 'none';base-uri 'self';">`;
const SAMPLE_INLINE_SCRIPT = `<script>(() => { const scripts = [['main-TEST1234.js', "module"]]; })();</script>`;

function buildSampleHtml(
  preconnectTag = '<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="">'
) {
  return `<!doctype html>
<html lang="en">
  <head>${SAMPLE_CSP_META}
    <meta charset="utf-8">
    ${preconnectTag}
    ${SAMPLE_FONT_FACE_STYLE}
  </head>
  <body>
    <app-root></app-root>
    ${SAMPLE_INLINE_SCRIPT}
  </body>
</html>
`;
}

describe('inject-hero-font-preloads', () => {
  it('extracts exact Latin (U+0000-00FF) .woff2 URLs for Cinzel and Playfair Display italic', () => {
    const preloads = extractHeroFontUrls(buildSampleHtml());

    expect(preloads).toEqual([
      {
        family: 'Cinzel',
        style: 'normal',
        weight: '400 900',
        url: CINZEL_LATIN_URL,
      },
      {
        family: 'Playfair Display',
        style: 'italic',
        weight: '400',
        url: PLAYFAIR_ITALIC_LATIN_URL,
      },
    ]);
  });

  it('handles double quotes, unquoted family names, comments, and whitespace in @font-face rules', () => {
    const html = `<html><head><style>
      /* latin */
      @font-face {
        font-family: Cinzel;
        font-style: NORMAL;
        font-weight: 400   900;
        src: url("${CINZEL_LATIN_URL}") format("woff2");
        unicode-range: u+0000-00ff, U+0131;
      }
      @font-face {
        font-family: "Playfair Display";
        font-style: italic;
        font-weight: 400;
        src: local('Playfair Display Italic'), url('${PLAYFAIR_ITALIC_LATIN_URL}') format('woff2');
        unicode-range: U+0131, U+0000-00FF;
      }
    </style></head></html>`;

    const preloads = extractHeroFontUrls(html);
    expect(preloads.map((p) => p.url)).toEqual([CINZEL_LATIN_URL, PLAYFAIR_ITALIC_LATIN_URL]);
  });

  it('throws a clear error when either expected Latin @font-face rule is missing', () => {
    const missingCinzelLatin = `<style>
      @font-face{font-family:'Cinzel';font-style:normal;font-weight:400 900;src:url(${CINZEL_LATIN_EXT_URL}) format('woff2');unicode-range:U+0100-02BA;}
      @font-face{font-family:'Playfair Display';font-style:italic;font-weight:400;src:url(${PLAYFAIR_ITALIC_LATIN_URL}) format('woff2');unicode-range:U+0000-00FF;}
    </style>`;
    expect(() => extractHeroFontUrls(missingCinzelLatin)).toThrow(/Cinzel.*U\+0000-00FF/);

    const missingPlayfairItalicLatin = `<style>
      @font-face{font-family:'Cinzel';font-style:normal;font-weight:400 900;src:url(${CINZEL_LATIN_URL}) format('woff2');unicode-range:U+0000-00FF;}
      @font-face{font-family:'Playfair Display';font-style:normal;font-weight:700;src:url(${PLAYFAIR_NORMAL_LATIN_URL}) format('woff2');unicode-range:U+0000-00FF;}
    </style>`;
    expect(() => extractHeroFontUrls(missingPlayfairItalicLatin)).toThrow(
      /Playfair Display.*italic.*U\+0000-00FF/
    );
  });

  it('injects exactly two font preload tags immediately after preconnect without touching CSP or inline scripts', () => {
    const input = buildSampleHtml();
    const output = injectHeroFontPreloadsHtml(input);

    const cinzelTag = buildFontPreloadTag(CINZEL_LATIN_URL);
    const playfairTag = buildFontPreloadTag(PLAYFAIR_ITALIC_LATIN_URL);

    expect(output).toContain(
      `    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin="">\n    ${cinzelTag}\n    ${playfairTag}\n    ${SAMPLE_FONT_FACE_STYLE}`
    );
    expect(output.match(/<link\b[^>]*rel="preload"[^>]*>/gi)).toHaveLength(2);
    expect(output).toContain(SAMPLE_CSP_META);
    expect(output).toContain(SAMPLE_INLINE_SCRIPT);
  });

  it('matches preconnect regardless of crossorigin syntax or attribute ordering', () => {
    const bareCrossorigin = buildSampleHtml(
      '<link crossorigin href="https://fonts.gstatic.com" rel="preconnect">'
    );
    const updated = injectHeroFontPreloadsHtml(bareCrossorigin);

    expect(updated).toContain(
      `<link crossorigin href="https://fonts.gstatic.com" rel="preconnect">\n    ${buildFontPreloadTag(CINZEL_LATIN_URL)}\n    ${buildFontPreloadTag(PLAYFAIR_ITALIC_LATIN_URL)}`
    );
  });

  it('throws a clear error when the fonts.gstatic.com preconnect link is missing', () => {
    const htmlWithoutPreconnect = `<html><head>${SAMPLE_FONT_FACE_STYLE}</head></html>`;
    expect(() => injectHeroFontPreloadsHtml(htmlWithoutPreconnect)).toThrow(
      /preconnect.*fonts\.gstatic\.com/
    );
  });

  it('is strictly idempotent across repeated invocations on formatted and single-line HTML', () => {
    const formattedOnce = injectHeroFontPreloadsHtml(buildSampleHtml());
    const formattedTwice = injectHeroFontPreloadsHtml(formattedOnce);
    expect(formattedTwice).toBe(formattedOnce);
    expect(formattedTwice.match(/rel="preload"/gi)).toHaveLength(2);

    const singleLine = `<head><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>${SAMPLE_FONT_FACE_STYLE}</head>`;
    const singleOnce = injectHeroFontPreloadsHtml(singleLine);
    const singleTwice = injectHeroFontPreloadsHtml(singleOnce);
    expect(singleTwice).toBe(singleOnce);
    expect(singleTwice.match(/rel="preload"/gi)).toHaveLength(2);
  });

  it('rewrites distDir/index.html in place, is idempotent on disk, and fails clearly when missing', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'inject-hero-font-preloads-'));
    try {
      expect(() => injectHeroFontPreloads(tempDir)).toThrow(/index\.html not found/);

      const indexPath = join(tempDir, 'index.html');
      writeFileSync(indexPath, buildSampleHtml(), 'utf8');

      const firstRun = injectHeroFontPreloads(tempDir);
      expect(firstRun.preloads).toHaveLength(2);
      const htmlAfterFirst = readFileSync(indexPath, 'utf8');
      expect(htmlAfterFirst).toContain(buildFontPreloadTag(CINZEL_LATIN_URL));
      expect(htmlAfterFirst).toContain(buildFontPreloadTag(PLAYFAIR_ITALIC_LATIN_URL));
      expect(htmlAfterFirst).toContain(SAMPLE_CSP_META);
      expect(htmlAfterFirst).toContain(SAMPLE_INLINE_SCRIPT);

      injectHeroFontPreloads(tempDir);
      const htmlAfterSecond = readFileSync(indexPath, 'utf8');
      expect(htmlAfterSecond).toBe(htmlAfterFirst);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('is wired into both build and build:prod scripts in package.json', () => {
    const pkg = JSON.parse(readFileSync(join(REPO_ROOT, 'package.json'), 'utf8'));
    expect(pkg.scripts?.build).toContain('node scripts/inject-hero-font-preloads.mjs');
    expect(pkg.scripts?.['build:prod']).toContain('node scripts/inject-hero-font-preloads.mjs');
  });
});

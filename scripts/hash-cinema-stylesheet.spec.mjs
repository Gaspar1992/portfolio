import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  computeShortHash,
  hashCinemaStylesheet,
  rewriteCinemaLinkHref,
} from './hash-cinema-stylesheet.mjs';

describe('hash-cinema-stylesheet', () => {
  it('computes a deterministic 8-character lowercase hex content hash', () => {
    const first = computeShortHash('.cinema-stage { color: gold; }');
    const second = computeShortHash('.cinema-stage { color: gold; }');
    const different = computeShortHash('.cinema-stage { color: silver; }');

    expect(first).toMatch(/^[a-f0-9]{8}$/);
    expect(first).toBe(second);
    expect(first).not.toBe(different);
  });

  it('rewrites href on link[data-cinema-stage] regardless of attribute order or quotes', () => {
    const standardHtml = `
      <head>
        <link rel="stylesheet" href="cinema-stage.css" media="(min-width: 1024px)" data-cinema-stage>
      </head>
    `;
    const updatedStandard = rewriteCinemaLinkHref(standardHtml, 'cinema-stage-1a2b3c4d.css');
    expect(updatedStandard).toContain(
      '<link rel="stylesheet" href="cinema-stage-1a2b3c4d.css" media="(min-width: 1024px)" data-cinema-stage>'
    );

    const reorderedHtml = `<link data-cinema-stage="" media="print" data-beasties-media="(min-width: 1024px)" href='cinema-stage.css' rel="stylesheet"><noscript><link rel="stylesheet" href="cinema-stage.css" media="(min-width: 1024px)" data-cinema-stage></noscript>`;
    const updatedReordered = rewriteCinemaLinkHref(reorderedHtml, 'cinema-stage-deadbeef.css');
    expect(updatedReordered).toBe(
      `<link data-cinema-stage="" media="print" data-beasties-media="(min-width: 1024px)" href="cinema-stage-deadbeef.css" rel="stylesheet"><noscript><link rel="stylesheet" href="cinema-stage-deadbeef.css" media="(min-width: 1024px)" data-cinema-stage></noscript>`
    );
  });

  it('throws when link[data-cinema-stage] is missing from index.html', () => {
    expect(() =>
      rewriteCinemaLinkHref(
        '<html><head><link rel="stylesheet" href="styles.css"></head></html>',
        'cinema-stage-12345678.css'
      )
    ).toThrow(/data-cinema-stage/);
  });

  it('renames cinema-stage.css to cinema-stage-<hash>.css, removes stale hashes, and updates index.html', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'hash-cinema-stylesheet-'));
    try {
      const cssBody = '@media (min-width: 1024px) { [data-view-mode="cinema"] { display: grid; } }';
      const expectedHash = computeShortHash(cssBody);
      const expectedFile = `cinema-stage-${expectedHash}.css`;

      writeFileSync(join(tempDir, 'cinema-stage.css'), cssBody, 'utf8');
      writeFileSync(join(tempDir, 'cinema-stage-00000000.css'), '/* stale */', 'utf8');
      writeFileSync(
        join(tempDir, 'index.html'),
        `<!doctype html><html><head><link rel="stylesheet" href="cinema-stage.css" media="(min-width: 1024px)" data-cinema-stage></head></html>`,
        'utf8'
      );

      const result = hashCinemaStylesheet(tempDir);

      expect(result.hash).toBe(expectedHash);
      expect(result.hashedFilename).toBe(expectedFile);
      expect(existsSync(join(tempDir, 'cinema-stage.css'))).toBe(false);
      expect(existsSync(join(tempDir, 'cinema-stage-00000000.css'))).toBe(false);
      expect(existsSync(join(tempDir, expectedFile))).toBe(true);
      expect(readFileSync(join(tempDir, expectedFile), 'utf8')).toBe(cssBody);

      const updatedHtml = readFileSync(join(tempDir, 'index.html'), 'utf8');
      expect(updatedHtml).toContain(`href="${expectedFile}"`);
      expect(updatedHtml).toContain('media="(min-width: 1024px)"');
      expect(updatedHtml).toContain('data-cinema-stage');
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('throws a clear error when cinema-stage.css is missing', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'hash-cinema-missing-'));
    try {
      writeFileSync(join(tempDir, 'index.html'), '<html></html>', 'utf8');
      expect(() => hashCinemaStylesheet(tempDir)).toThrow(/Cinema stylesheet not found/);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});

import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  computeShortHash,
  hashCinemaStylesheet,
  hashMediaStylesheets,
  hashPrintStylesheet,
  rewriteCinemaMetaContent,
  rewritePrintLinkHref,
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

  it('rewrites content on meta[data-cinema-stage] regardless of attribute order or quotes without touching inline scripts', () => {
    const inlineScript = `<script>
    try {
      if (
        window.matchMedia('(min-width: 1024px)').matches &&
        localStorage.getItem('portfolio_view_mode') !== 'standard'
      ) {
        const meta = document.querySelector('meta[name="cinema-stylesheet"][data-cinema-stage]');
        const href = meta?.getAttribute('content')?.trim();
        if (href) {
          const link = document.createElement('link');
          link.rel = 'stylesheet';
          link.href = href;
          link.media = 'screen and (min-width: 1024px)';
          link.setAttribute('data-cinema-stage', '');
          document.head.appendChild(link);
        }
      }
    } catch {}
    </script>`;

    const standardHtml = `
      <head>
        <meta name="cinema-stylesheet" content="cinema-stage.css" data-cinema-stage>
        ${inlineScript}
      </head>
    `;
    const updatedStandard = rewriteCinemaMetaContent(standardHtml, 'cinema-stage-1a2b3c4d.css');
    expect(updatedStandard).toContain(
      '<meta name="cinema-stylesheet" content="cinema-stage-1a2b3c4d.css" data-cinema-stage>'
    );
    expect(updatedStandard).toContain(inlineScript);

    const reorderedHtml = `<meta data-cinema-stage="" content='cinema-stage.css' name="cinema-stylesheet">`;
    const updatedReordered = rewriteCinemaMetaContent(reorderedHtml, 'cinema-stage-deadbeef.css');
    expect(updatedReordered).toBe(
      `<meta data-cinema-stage="" content="cinema-stage-deadbeef.css" name="cinema-stylesheet">`
    );
  });

  it('throws when meta[data-cinema-stage] is missing or lacks a content attribute', () => {
    expect(() =>
      rewriteCinemaMetaContent(
        '<html><head><link rel="stylesheet" href="styles.css"></head></html>',
        'cinema-stage-12345678.css'
      )
    ).toThrow(/data-cinema-stage/);

    expect(() =>
      rewriteCinemaMetaContent(
        '<html><head><meta name="cinema-stylesheet" data-cinema-stage></head></html>',
        'cinema-stage-12345678.css'
      )
    ).toThrow(/without a content attribute/);
  });

  it('renames cinema-stage.css to cinema-stage-<hash>.css, removes stale hashes, and updates index.html', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'hash-cinema-stylesheet-'));
    try {
      const cssBody = '@media (min-width: 1024px) { [data-view-mode="cinema"] { display: grid; } }';
      const expectedHash = computeShortHash(cssBody);
      const expectedFile = `cinema-stage-${expectedHash}.css`;
      const inlineScript = `<script>const m=document.querySelector('meta[name="cinema-stylesheet"][data-cinema-stage]');</script>`;

      writeFileSync(join(tempDir, 'cinema-stage.css'), cssBody, 'utf8');
      writeFileSync(join(tempDir, 'cinema-stage-00000000.css'), '/* stale */', 'utf8');
      writeFileSync(
        join(tempDir, 'index.html'),
        `<!doctype html><html><head><meta name="cinema-stylesheet" content="cinema-stage.css" data-cinema-stage>${inlineScript}</head></html>`,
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
      expect(updatedHtml).toContain(`content="${expectedFile}"`);
      expect(updatedHtml).toContain('name="cinema-stylesheet"');
      expect(updatedHtml).toContain('data-cinema-stage');
      expect(updatedHtml).toContain(inlineScript);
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

  it('rewrites href on link[data-print-dossier] regardless of attribute order or quotes', () => {
    const standardHtml = `
      <head>
        <link rel="stylesheet" href="print.css" media="print" data-print-dossier>
      </head>
    `;
    const updatedStandard = rewritePrintLinkHref(standardHtml, 'print-1a2b3c4d.css');
    expect(updatedStandard).toContain(
      '<link rel="stylesheet" href="print-1a2b3c4d.css" media="print" data-print-dossier>'
    );

    const reorderedHtml = `<link data-print-dossier="" media="print" href='print.css' rel="stylesheet">`;
    const updatedReordered = rewritePrintLinkHref(reorderedHtml, 'print-deadbeef.css');
    expect(updatedReordered).toBe(
      `<link data-print-dossier="" media="print" href="print-deadbeef.css" rel="stylesheet">`
    );

    const beastiesHtml = `<head><style>@media print{body{background:#fff!important}}</style><link rel="stylesheet" href="print.css" media="print" data-print-dossier="" data-beasties-media="print"><noscript><link rel="stylesheet" href="print.css" media="print" data-print-dossier></noscript></head>`;
    const updatedBeasties = rewritePrintLinkHref(beastiesHtml, 'print-cafebabe.css');
    expect(updatedBeasties).toBe(
      `<head><link rel="stylesheet" href="print-cafebabe.css" media="print" data-print-dossier=""></head>`
    );
    expect(updatedBeasties).not.toContain('@media print');
    expect(updatedBeasties).not.toContain('<noscript>');
    expect(updatedBeasties).not.toContain('data-beasties-media');
  });

  it('throws when link[data-print-dossier] is missing from index.html', () => {
    expect(() =>
      rewritePrintLinkHref(
        '<html><head><link rel="stylesheet" href="styles.css"></head></html>',
        'print-12345678.css'
      )
    ).toThrow(/data-print-dossier/);
  });

  it('renames print.css to print-<hash>.css, removes stale hashes, and updates index.html', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'hash-print-stylesheet-'));
    try {
      const cssBody = '@media print { body { background: #fff; color: #111; } }';
      const expectedHash = computeShortHash(cssBody);
      const expectedFile = `print-${expectedHash}.css`;

      writeFileSync(join(tempDir, 'print.css'), cssBody, 'utf8');
      writeFileSync(join(tempDir, 'print-00000000.css'), '/* stale */', 'utf8');
      writeFileSync(
        join(tempDir, 'index.html'),
        `<!doctype html><html><head><link rel="stylesheet" href="print.css" media="print" data-print-dossier></head></html>`,
        'utf8'
      );

      const result = hashPrintStylesheet(tempDir);

      expect(result.hash).toBe(expectedHash);
      expect(result.hashedFilename).toBe(expectedFile);
      expect(existsSync(join(tempDir, 'print.css'))).toBe(false);
      expect(existsSync(join(tempDir, 'print-00000000.css'))).toBe(false);
      expect(existsSync(join(tempDir, expectedFile))).toBe(true);
      expect(readFileSync(join(tempDir, expectedFile), 'utf8')).toBe(cssBody);

      const updatedHtml = readFileSync(join(tempDir, 'index.html'), 'utf8');
      expect(updatedHtml).toContain(`href="${expectedFile}"`);
      expect(updatedHtml).toContain('media="print"');
      expect(updatedHtml).toContain('data-print-dossier');
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('throws a clear error when print.css is missing', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'hash-print-missing-'));
    try {
      writeFileSync(join(tempDir, 'index.html'), '<html></html>', 'utf8');
      expect(() => hashPrintStylesheet(tempDir)).toThrow(/Print stylesheet not found/);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });

  it('hashes both cinema-stage.css and print.css together via hashMediaStylesheets', () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'hash-media-stylesheets-'));
    try {
      const cinemaCss = '@media screen and (min-width: 1024px) { .cinema { display: grid; } }';
      const printCss = '@media print { body { color: #111; } }';
      const expectedCinemaFile = `cinema-stage-${computeShortHash(cinemaCss)}.css`;
      const expectedPrintFile = `print-${computeShortHash(printCss)}.css`;

      writeFileSync(join(tempDir, 'cinema-stage.css'), cinemaCss, 'utf8');
      writeFileSync(join(tempDir, 'print.css'), printCss, 'utf8');
      writeFileSync(
        join(tempDir, 'index.html'),
        `<!doctype html><html><head><meta name="cinema-stylesheet" content="cinema-stage.css" data-cinema-stage><link rel="stylesheet" href="print.css" media="print" data-print-dossier></head></html>`,
        'utf8'
      );

      const result = hashMediaStylesheets(tempDir);

      expect(result.cinema.hashedFilename).toBe(expectedCinemaFile);
      expect(result.print.hashedFilename).toBe(expectedPrintFile);
      expect(existsSync(join(tempDir, expectedCinemaFile))).toBe(true);
      expect(existsSync(join(tempDir, expectedPrintFile))).toBe(true);

      const updatedHtml = readFileSync(join(tempDir, 'index.html'), 'utf8');
      expect(updatedHtml).toContain(`content="${expectedCinemaFile}"`);
      expect(updatedHtml).toContain(`href="${expectedPrintFile}"`);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});

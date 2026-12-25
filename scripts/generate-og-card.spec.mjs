import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import {
  buildOgCardData,
  buildOgCardSvg,
  DEFAULT_OG_PATHS,
  OG_CARD_HEIGHT,
  OG_CARD_WIDTH,
  runGenerateOgCard,
} from './generate-og-card.mjs';

describe('generate-og-card', () => {
  const syncedProfile = JSON.parse(readFileSync(DEFAULT_OG_PATHS.syncedProfile, 'utf8'));
  const editorialProfile = JSON.parse(readFileSync(DEFAULT_OG_PATHS.editorialProfile, 'utf8'));

  it('verifies committed public/og-card.png is 1200x630 PNG and in sync with profile data', async () => {
    const check = await runGenerateOgCard({ checkOnly: true });
    expect(check.errors).toEqual([]);
    expect(check.ok).toBe(true);

    const metadata = await sharp(DEFAULT_OG_PATHS.outputPng).metadata();
    expect(metadata.format).toBe('png');
    expect(metadata.width).toBe(OG_CARD_WIDTH);
    expect(metadata.height).toBe(OG_CARD_HEIGHT);
  });

  it('builds OG card data strictly from merged profile without inventing metrics', () => {
    const ogData = buildOgCardData(syncedProfile, editorialProfile);
    expect(ogData.fullName).toBe('Gaspar Rodríguez Valero');
    expect(ogData.headline).toBe('Front End Architect · Angular & AI Systems');
    expect(ogData.footerLine).toContain('Angular');
    expect(ogData.footerLine).toContain('Alicante, Spain');
  });

  it('escapes XML special characters in SVG markup', () => {
    const svg = buildOgCardSvg({
      firstName: 'Gaspar <Admin>',
      lastName: 'Rodríguez & "Valero"',
      fullName: 'Gaspar <Admin> Rodríguez & "Valero"',
      headline: "Architect & 'Lead'",
      footerLine: 'Angular & AI · Spain',
    });

    expect(svg).toContain(
      '&lt;Admin&gt;'.toUpperCase().replace('&LT;', '&lt;').replace('&GT;', '&gt;')
    );
    expect(svg).toContain('&amp;');
    expect(svg).toContain('&quot;');
    expect(svg).toContain('&apos;');
    expect(svg).not.toContain('<Admin>');
  });

  it('detects profile drift and corrupted PNG output in checkOnly mode', async () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'generate-og-card-'));
    try {
      const paths = {
        syncedProfile: join(tempDir, 'profile.synced.json'),
        editorialProfile: join(tempDir, 'profile.editorial.json'),
        portraitPhoto: DEFAULT_OG_PATHS.portraitPhoto,
        outputPng: join(tempDir, 'og-card.png'),
        outputManifest: join(tempDir, 'og-card-manifest.json'),
      };

      writeFileSync(paths.syncedProfile, JSON.stringify(syncedProfile, null, 2), 'utf8');
      writeFileSync(paths.editorialProfile, JSON.stringify(editorialProfile, null, 2), 'utf8');

      const generated = await runGenerateOgCard({ checkOnly: false, paths });
      expect(generated.ok).toBe(true);

      const validCheck = await runGenerateOgCard({ checkOnly: true, paths });
      expect(validCheck.ok).toBe(true);

      // Mutate profile headline -> check must fail
      const mutatedEditorial = {
        ...structuredClone(editorialProfile),
        headline: 'Principal Frontend Architect',
      };
      writeFileSync(paths.editorialProfile, JSON.stringify(mutatedEditorial, null, 2), 'utf8');

      const driftedCheck = await runGenerateOgCard({ checkOnly: true, paths });
      expect(driftedCheck.ok).toBe(false);
      expect(driftedCheck.errors.some((e) => e.includes('inputHash mismatch'))).toBe(true);

      // Restore profile and tamper with output PNG -> check must fail
      writeFileSync(paths.editorialProfile, JSON.stringify(editorialProfile, null, 2), 'utf8');
      const wrongSizePng = await sharp({
        create: {
          width: 800,
          height: 800,
          channels: 4,
          background: { r: 20, g: 15, b: 5, alpha: 1 },
        },
      })
        .png()
        .toBuffer();
      writeFileSync(paths.outputPng, wrongSizePng);

      const sizeMismatchCheck = await runGenerateOgCard({ checkOnly: true, paths });
      expect(sizeMismatchCheck.ok).toBe(false);
      expect(sizeMismatchCheck.errors.some((e) => e.includes('dimensions mismatch'))).toBe(true);
      expect(sizeMismatchCheck.errors.some((e) => e.includes('outputHash mismatch'))).toBe(true);
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});

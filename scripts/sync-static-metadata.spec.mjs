import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  buildExpectedMetadata,
  DEFAULT_PATHS,
  syncIndexHtml,
  syncManifestJson,
  verifyStaticMetadata,
} from './sync-static-metadata.mjs';

describe('sync-static-metadata', () => {
  const syncedProfile = JSON.parse(readFileSync(DEFAULT_PATHS.syncedProfile, 'utf8'));
  const editorialProfile = JSON.parse(readFileSync(DEFAULT_PATHS.editorialProfile, 'utf8'));
  const photoManifest = JSON.parse(readFileSync(DEFAULT_PATHS.photoManifest, 'utf8'));
  const indexHtml = readFileSync(DEFAULT_PATHS.indexHtml, 'utf8');
  const manifestRaw = readFileSync(DEFAULT_PATHS.manifestJson, 'utf8');

  it('confirms committed src/index.html and public/manifest.json match profile.editorial.json and photo manifest', () => {
    const result = verifyStaticMetadata({
      indexHtml,
      manifestRaw,
      syncedProfile,
      editorialProfile,
      photoManifest,
    });

    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.expected.headline).toBe('Front End Architect · Angular & AI Systems');
    expect(result.expected.description).toBe(editorialProfile.valueProposition);
    expect(result.expected.ogImageWidth).toBe('800');
    expect(result.expected.ogImageHeight).toBe('800');
  });

  it('fails verification when src/index.html drifts from profile.editorial.json or image dimensions', () => {
    const driftedHtml = indexHtml
      .replace('Front End Architect · Angular &amp; AI Systems', 'Frontend Engineer')
      .replace('content="800"', 'content="1200"');

    const result = verifyStaticMetadata({
      indexHtml: driftedHtml,
      manifestRaw,
      syncedProfile,
      editorialProfile,
      photoManifest,
    });

    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('<title>'))).toBe(true);
    expect(result.errors.some((e) => e.includes('og:image:width'))).toBe(true);
  });

  it('fails verification when public/manifest.json drifts from profile.editorial.json', () => {
    const driftedManifest = JSON.stringify(
      {
        ...JSON.parse(manifestRaw),
        description: 'Outdated description without AI Systems',
      },
      null,
      2
    );

    const result = verifyStaticMetadata({
      indexHtml,
      manifestRaw: driftedManifest,
      syncedProfile,
      editorialProfile,
      photoManifest,
    });

    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('public/manifest.json'))).toBe(true);
  });

  it('synchronizes drifted HTML and manifest back into a valid state', () => {
    const expected = buildExpectedMetadata(syncedProfile, editorialProfile, photoManifest);
    const driftedHtml = indexHtml.replace('content="800"', 'content="1200"');
    const driftedManifest = JSON.stringify({ ...JSON.parse(manifestRaw), description: 'Old' });

    const syncedHtml = syncIndexHtml(driftedHtml, expected);
    const syncedManifest = syncManifestJson(driftedManifest, expected);

    const check = verifyStaticMetadata({
      indexHtml: syncedHtml,
      manifestRaw: syncedManifest,
      syncedProfile,
      editorialProfile,
      photoManifest,
    });

    expect(check.ok).toBe(true);
    expect(check.errors).toEqual([]);
  });

  it('omits non-HTTP(S) URLs from Person.sameAs in buildExpectedMetadata', () => {
    const poisonedSynced = {
      ...structuredClone(syncedProfile),
      linkedInUrl: 'javascript:alert(1)',
    };
    const poisonedEditorial = {
      ...structuredClone(editorialProfile),
      contactInfo: {
        ...editorialProfile.contactInfo,
        github: 'data:text/plain,inert-marker',
      },
    };

    const expected = buildExpectedMetadata(poisonedSynced, poisonedEditorial, photoManifest);
    expect(expected.sameAs).toEqual([]);

    const mixedSynced = {
      ...structuredClone(syncedProfile),
      linkedInUrl: 'https://linkedin.com/in/grodriguez1992',
    };
    const mixedEditorial = {
      ...structuredClone(editorialProfile),
      contactInfo: {
        ...editorialProfile.contactInfo,
        github: 'file:///etc/passwd',
      },
    };

    const mixedExpected = buildExpectedMetadata(mixedSynced, mixedEditorial, photoManifest);
    expect(mixedExpected.sameAs).toEqual(['https://linkedin.com/in/grodriguez1992']);
  });
});

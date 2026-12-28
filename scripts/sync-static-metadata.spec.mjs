import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildExpectedMetadata,
  DEFAULT_PATHS,
  runSyncMetadata,
  syncIndexHtml,
  syncManifestJson,
  syncSitemapXml,
  verifyStaticMetadata,
} from './sync-static-metadata.mjs';

describe('sync-static-metadata', () => {
  const syncedProfile = JSON.parse(readFileSync(DEFAULT_PATHS.syncedProfile, 'utf8'));
  const editorialProfile = JSON.parse(readFileSync(DEFAULT_PATHS.editorialProfile, 'utf8'));
  const photoManifest = JSON.parse(readFileSync(DEFAULT_PATHS.photoManifest, 'utf8'));
  const indexHtml = readFileSync(DEFAULT_PATHS.indexHtml, 'utf8');
  const manifestRaw = readFileSync(DEFAULT_PATHS.manifestJson, 'utf8');
  const sitemapRaw = readFileSync(DEFAULT_PATHS.sitemapXml, 'utf8');

  it('confirms committed src/index.html, public/manifest.json, and public/sitemap.xml match profile.editorial.json and photo manifest', () => {
    const result = verifyStaticMetadata({
      indexHtml,
      manifestRaw,
      sitemapRaw,
      syncedProfile,
      editorialProfile,
      photoManifest,
    });

    expect(result.errors).toEqual([]);
    expect(result.ok).toBe(true);
    expect(result.expected.author).toBe('Gaspar Rodríguez Valero');
    expect(result.expected.siteName).toBe('Gaspar Rodríguez · Portfolio');
    expect(result.expected.profileUsername).toBe('grodriguez1992');
    expect(result.expected.address).toEqual({
      '@type': 'PostalAddress',
      addressLocality: 'Alicante',
      addressCountry: 'ES',
    });
    expect(result.expected.manifestName).toBe('Gaspar Rodríguez Valero — Portfolio');
    expect(result.expected.manifestShortName).toBe('GR Portfolio');
    expect(result.expected.sitemapImageTitle).toBe(
      'Gaspar Rodríguez Valero - Front End Architect · Angular & AI Systems'
    );
    expect(result.expected.headline).toBe('Front End Architect · Angular & AI Systems');
    expect(result.expected.description).toBe(editorialProfile.valueProposition);
    expect(result.expected.ogImage).toBe('https://gaspar1992.github.io/portfolio/og-card.png');
    expect(result.expected.ogImageType).toBe('image/png');
    expect(result.expected.ogImageWidth).toBe('1200');
    expect(result.expected.ogImageHeight).toBe('630');
    expect(result.expected.twitterImage).toBe('https://gaspar1992.github.io/portfolio/og-card.png');
  });

  it('fails verification when src/index.html drifts from profile.editorial.json or image dimensions', () => {
    const driftedHtml = indexHtml
      .replace('Front End Architect · Angular &amp; AI Systems', 'Frontend Engineer')
      .replace('content="1200"', 'content="800"');

    const result = verifyStaticMetadata({
      indexHtml: driftedHtml,
      manifestRaw,
      sitemapRaw,
      syncedProfile,
      editorialProfile,
      photoManifest,
    });

    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('<title>'))).toBe(true);
    expect(result.errors.some((e) => e.includes('og:image:width'))).toBe(true);
  });

  it('fails verification when public/manifest.json drifts from profile data', () => {
    const driftedManifest = JSON.stringify(
      {
        ...JSON.parse(manifestRaw),
        name: 'Stale Name — Portfolio',
        short_name: 'XX Portfolio',
        description: 'Outdated description without AI Systems',
      },
      null,
      2
    );

    const result = verifyStaticMetadata({
      indexHtml,
      manifestRaw: driftedManifest,
      sitemapRaw,
      syncedProfile,
      editorialProfile,
      photoManifest,
    });

    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('public/manifest.json name mismatch'))).toBe(true);
    expect(result.errors.some((e) => e.includes('public/manifest.json short_name mismatch'))).toBe(
      true
    );
    expect(result.errors.some((e) => e.includes('public/manifest.json description mismatch'))).toBe(
      true
    );
  });

  it('fails verification when public/sitemap.xml drifts from merged profile headline', () => {
    const driftedSitemap = sitemapRaw.replace(
      /<image:title>[\s\S]*?<\/image:title>/i,
      '<image:title>Gaspar Rodríguez Valero - Frontend Engineer</image:title>'
    );

    const result = verifyStaticMetadata({
      indexHtml,
      manifestRaw,
      sitemapRaw: driftedSitemap,
      syncedProfile,
      editorialProfile,
      photoManifest,
    });

    expect(result.ok).toBe(false);
    expect(result.errors.some((e) => e.includes('public/sitemap.xml <image:title>'))).toBe(true);
  });

  it('synchronizes drifted HTML, manifest, and sitemap back into a valid state', () => {
    const expected = buildExpectedMetadata(syncedProfile, editorialProfile, photoManifest);
    const driftedHtml = indexHtml
      .replace('content="1200"', 'content="800"')
      .replace('content="image/png"', 'content="image/jpeg"')
      .replace('content="Gaspar Rodríguez · Portfolio"', 'content="Stale Site"')
      .replace('content="grodriguez1992"', 'content="staleuser"');
    const driftedManifest = JSON.stringify({
      ...JSON.parse(manifestRaw),
      name: 'Old Name',
      short_name: 'OLD',
      description: 'Old',
    });
    const driftedSitemap = sitemapRaw.replace(
      /<image:title>[\s\S]*?<\/image:title>/i,
      '<image:title>Old Title</image:title>'
    );

    const syncedHtml = syncIndexHtml(driftedHtml, expected);
    const syncedManifest = syncManifestJson(driftedManifest, expected);
    const syncedSitemap = syncSitemapXml(driftedSitemap, expected);

    const check = verifyStaticMetadata({
      indexHtml: syncedHtml,
      manifestRaw: syncedManifest,
      sitemapRaw: syncedSitemap,
      syncedProfile,
      editorialProfile,
      photoManifest,
    });

    expect(check.ok).toBe(true);
    expect(check.errors).toEqual([]);
  });

  it('syncs and verifies identity, username fallback, and address changes including addressRegion lifecycle', () => {
    const renamedSynced = structuredClone(syncedProfile);
    renamedSynced.firstName = 'Elena';
    renamedSynced.lastName = 'Vega Morales';
    renamedSynced.fullName = 'Elena Vega Morales';
    renamedSynced.vanityName = '';
    renamedSynced._meta = { ...renamedSynced._meta, profileId: 'elena-vega-id' };
    renamedSynced.location = { city: 'Madrid', country: 'Spain', countryCode: 'ES' };

    const driftCheck = verifyStaticMetadata({
      indexHtml,
      manifestRaw,
      sitemapRaw,
      syncedProfile: renamedSynced,
      editorialProfile,
      photoManifest,
    });
    expect(driftCheck.ok).toBe(false);
    expect(driftCheck.errors.some((e) => e.includes('name="author"'))).toBe(true);
    expect(driftCheck.errors.some((e) => e.includes('property="og:site_name"'))).toBe(true);
    expect(driftCheck.errors.some((e) => e.includes('property="profile:first_name"'))).toBe(true);
    expect(driftCheck.errors.some((e) => e.includes('property="profile:last_name"'))).toBe(true);
    expect(driftCheck.errors.some((e) => e.includes('property="profile:username"'))).toBe(true);
    expect(driftCheck.errors.some((e) => e.includes('Person.name'))).toBe(true);
    expect(driftCheck.errors.some((e) => e.includes('Person.givenName'))).toBe(true);
    expect(driftCheck.errors.some((e) => e.includes('Person.familyName'))).toBe(true);
    expect(driftCheck.errors.some((e) => e.includes('Person.address.addressLocality'))).toBe(true);
    expect(driftCheck.errors.some((e) => e.includes('WebSite.name'))).toBe(true);

    const expected = buildExpectedMetadata(renamedSynced, editorialProfile, photoManifest);
    expect(expected.profileUsername).toBe('elena-vega-id');
    expect(expected.siteName).toBe('Elena Vega · Portfolio');
    expect(expected.manifestName).toBe('Elena Vega Morales — Portfolio');
    expect(expected.manifestShortName).toBe('EV Portfolio');

    const syncedHtml = syncIndexHtml(indexHtml, expected);
    const syncedManifest = syncManifestJson(manifestRaw, expected);
    const syncedSitemap = syncSitemapXml(sitemapRaw, expected);

    const jsonLdMatch = syncedHtml.match(
      /<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/i
    );
    const parsed = JSON.parse(jsonLdMatch[1]);
    const person = parsed['@graph'].find((node) => node['@type'] === 'Person');
    const website = parsed['@graph'].find((node) => node['@type'] === 'WebSite');
    expect(person.address).toEqual({
      '@type': 'PostalAddress',
      addressLocality: 'Madrid',
      addressCountry: 'ES',
    });
    expect(person.address.addressRegion).toBeUndefined();
    expect(website.name).toBe('Elena Vega · Portfolio');

    const passCheck = verifyStaticMetadata({
      indexHtml: syncedHtml,
      manifestRaw: syncedManifest,
      sitemapRaw: syncedSitemap,
      syncedProfile: renamedSynced,
      editorialProfile,
      photoManifest,
    });
    expect(passCheck.ok).toBe(true);
    expect(passCheck.errors).toEqual([]);

    // When addressLocality is unchanged, preserve existing addressRegion
    const sameCityExpected = buildExpectedMetadata(syncedProfile, editorialProfile, photoManifest);
    const preservedHtml = syncIndexHtml(indexHtml, sameCityExpected);
    const preservedJsonLd = JSON.parse(
      preservedHtml.match(/<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/i)[1]
    );
    const preservedPerson = preservedJsonLd['@graph'].find((node) => node['@type'] === 'Person');
    expect(preservedPerson.address.addressRegion).toBe('Valencian Community');
  });

  it('escapes XML entities and preserves $ sequences in sitemap.xml title and optional caption', () => {
    const mutatedSynced = structuredClone(syncedProfile);
    mutatedSynced.fullName = "Gaspar & <Team> $3 $'";
    const mutatedEditorial = structuredClone(editorialProfile);
    mutatedEditorial.valueProposition = "Scalable <Angular> & AI $' $1 workflows";

    const sitemapWithCaption = sitemapRaw.replace(
      '</image:title>',
      '</image:title>\n      <image:caption>Old caption</image:caption>'
    );

    const expected = buildExpectedMetadata(mutatedSynced, mutatedEditorial, photoManifest);
    const syncedSitemap = syncSitemapXml(sitemapWithCaption, expected);

    expect(syncedSitemap).toContain(
      "<image:title>Gaspar &amp; &lt;Team&gt; $3 $' - Front End Architect · Angular &amp; AI Systems</image:title>"
    );
    expect(syncedSitemap).toContain(
      "<image:caption>Scalable &lt;Angular&gt; &amp; AI $' $1 workflows</image:caption>"
    );

    const syncedHtml = syncIndexHtml(indexHtml, expected);
    const syncedManifest = syncManifestJson(manifestRaw, expected);
    const check = verifyStaticMetadata({
      indexHtml: syncedHtml,
      manifestRaw: syncedManifest,
      sitemapRaw: syncedSitemap,
      syncedProfile: mutatedSynced,
      editorialProfile: mutatedEditorial,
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

  it('Unicode-escapes unsafe HTML and line-separator characters inside JSON-LD while passing verification', () => {
    const mutatedSynced = structuredClone(syncedProfile);
    mutatedSynced.fullName = 'Gaspar </script><!-- INERT_JSONLD_BREAKOUT --> &\u2028line\u2029end';

    const expected = buildExpectedMetadata(mutatedSynced, editorialProfile, photoManifest);
    const syncedHtml = syncIndexHtml(indexHtml, expected);
    const syncedManifest = syncManifestJson(manifestRaw, expected);
    const syncedSitemap = syncSitemapXml(sitemapRaw, expected);

    const scriptMatches = syncedHtml.match(
      /<script type="application\/ld\+json">[\s\S]*?<\/script>/gi
    );
    expect(scriptMatches).toHaveLength(1);
    const [jsonLdBlock] = scriptMatches;

    expect(jsonLdBlock).toContain(
      '\\u003c/script\\u003e\\u003c!-- INERT_JSONLD_BREAKOUT --\\u003e'
    );
    expect(jsonLdBlock).toContain('\\u0026\\u2028line\\u2029end');
    expect(jsonLdBlock).not.toContain('</script><!-- INERT_JSONLD_BREAKOUT -->');
    expect(syncedHtml.replace(jsonLdBlock, '')).not.toContain('<!-- INERT_JSONLD_BREAKOUT -->');

    const jsonBody = jsonLdBlock
      .replace(/^<script type="application\/ld\+json">\s*/i, '')
      .replace(/\s*<\/script>$/i, '');
    const parsed = JSON.parse(jsonBody);
    const person = parsed['@graph'].find((node) => node['@type'] === 'Person');
    expect(person.name).toBe(mutatedSynced.fullName);

    const check = verifyStaticMetadata({
      indexHtml: syncedHtml,
      manifestRaw: syncedManifest,
      sitemapRaw: syncedSitemap,
      syncedProfile: mutatedSynced,
      editorialProfile,
      photoManifest,
    });
    expect(check.ok).toBe(true);
    expect(check.errors).toEqual([]);
  });

  it("keeps $3 and $' literal in title, meta keywords, and JSON-LD without breaking out of tags", () => {
    const mutatedSynced = structuredClone(syncedProfile);
    mutatedSynced.fullName = "Gaspar $3 $' <!-- INERT_TITLE_BREAKOUT -->";
    mutatedSynced.firstName = "Gaspar $3 $' <!-- INERT_JSONLD_DOLLAR_BREAKOUT -->";
    mutatedSynced.location = {
      ...mutatedSynced.location,
      city: "Alicante $3 $' <!-- INERT_META_BREAKOUT -->",
    };

    const expected = buildExpectedMetadata(mutatedSynced, editorialProfile, photoManifest);
    const syncedHtml = syncIndexHtml(indexHtml, expected);
    const syncedManifest = syncManifestJson(manifestRaw, expected);
    const syncedSitemap = syncSitemapXml(sitemapRaw, expected);

    const titleMatch = syncedHtml.match(/<title>([\s\S]*?)<\/title>/i);
    expect(titleMatch).not.toBeNull();
    expect(titleMatch[1]).toContain("Gaspar $3 $' &lt;!-- INERT_TITLE_BREAKOUT --&gt;");

    const keywordsMatch = syncedHtml.match(
      /<meta\s+[^>]*name="keywords"[^>]*content="([^"]*)"[^>]*>/i
    );
    expect(keywordsMatch).not.toBeNull();
    expect(keywordsMatch[1]).toContain("Alicante $3 $' &lt;!-- INERT_META_BREAKOUT --&gt;");

    const jsonLdMatch = syncedHtml.match(
      /<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/i
    );
    expect(jsonLdMatch).not.toBeNull();
    const parsed = JSON.parse(jsonLdMatch[1]);
    const person = parsed['@graph'].find((node) => node['@type'] === 'Person');
    expect(person.name).toBe(mutatedSynced.fullName);
    expect(person.givenName).toBe(mutatedSynced.firstName);

    expect(syncedHtml).not.toContain('<!-- INERT_TITLE_BREAKOUT -->');
    expect(syncedHtml).not.toContain('<!-- INERT_META_BREAKOUT -->');
    expect(syncedHtml).not.toContain('<!-- INERT_JSONLD_DOLLAR_BREAKOUT -->');

    const check = verifyStaticMetadata({
      indexHtml: syncedHtml,
      manifestRaw: syncedManifest,
      sitemapRaw: syncedSitemap,
      syncedProfile: mutatedSynced,
      editorialProfile,
      photoManifest,
    });
    expect(check.ok).toBe(true);
    expect(check.errors).toEqual([]);
  });

  it('prevents tag breakout across all vectors when running runSyncMetadata on isolated files', async () => {
    const tempDir = mkdtempSync(join(tmpdir(), 'sync-static-metadata-'));
    try {
      const mutatedSynced = structuredClone(syncedProfile);
      mutatedSynced.fullName = 'Gaspar </script><!-- INERT_JSONLD_BREAKOUT -->';
      mutatedSynced.location = {
        ...mutatedSynced.location,
        city: 'Alicante $3 <!-- INERT_META_BREAKOUT -->',
      };
      mutatedSynced.firstName = 'Gaspar $3 <!-- INERT_JSONLD_DOLLAR_BREAKOUT -->';

      const paths = {
        syncedProfile: join(tempDir, 'profile.synced.json'),
        editorialProfile: join(tempDir, 'profile.editorial.json'),
        photoManifest: join(tempDir, 'profile-photo-manifest.json'),
        portraitPhoto: DEFAULT_PATHS.portraitPhoto,
        ogCardPng: join(tempDir, 'og-card.png'),
        ogCardManifest: join(tempDir, 'og-card-manifest.json'),
        indexHtml: join(tempDir, 'index.html'),
        manifestJson: join(tempDir, 'manifest.json'),
        sitemapXml: join(tempDir, 'sitemap.xml'),
      };

      writeFileSync(paths.syncedProfile, JSON.stringify(mutatedSynced, null, 2), 'utf8');
      writeFileSync(paths.editorialProfile, JSON.stringify(editorialProfile, null, 2), 'utf8');
      writeFileSync(paths.photoManifest, JSON.stringify(photoManifest, null, 2), 'utf8');
      writeFileSync(paths.indexHtml, indexHtml, 'utf8');
      writeFileSync(paths.manifestJson, manifestRaw, 'utf8');
      writeFileSync(paths.sitemapXml, sitemapRaw, 'utf8');

      const syncResult = await runSyncMetadata({ checkOnly: false, paths });
      expect(syncResult.ok).toBe(true);

      const checkResult = await runSyncMetadata({ checkOnly: true, paths });
      expect(checkResult.ok).toBe(true);
      expect(checkResult.errors).toEqual([]);

      const writtenHtml = readFileSync(paths.indexHtml, 'utf8');
      expect(writtenHtml).not.toContain('<!-- INERT_JSONLD_BREAKOUT -->');
      expect(writtenHtml).not.toContain('<!-- INERT_META_BREAKOUT -->');
      expect(writtenHtml).not.toContain('<!-- INERT_JSONLD_DOLLAR_BREAKOUT -->');

      const writtenSitemap = readFileSync(paths.sitemapXml, 'utf8');
      expect(writtenSitemap).not.toContain('<!-- INERT_JSONLD_BREAKOUT -->');
      expect(writtenSitemap).toContain('&lt;/script&gt;&lt;!-- INERT_JSONLD_BREAKOUT --&gt;');
    } finally {
      rmSync(tempDir, { recursive: true, force: true });
    }
  });
});

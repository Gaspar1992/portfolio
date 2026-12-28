#!/usr/bin/env node
/**
 * Synchronizes or verifies static SEO metadata (src/index.html), PWA manifest
 * (public/manifest.json), and image sitemap (public/sitemap.xml) from
 * profile.synced.json + profile.editorial.json merged via mergeProfileData
 * and public/profile-photo-manifest.json.
 *
 * Usage:
 *   pnpm run sync:metadata
 *   pnpm run check:metadata
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { mergeProfileData } from '../src/app/core/utils/profile-merge.mjs';
import { isSafeHttpUrl } from '../src/app/core/utils/url-validation.mjs';
import {
  OG_CARD_FILENAME,
  OG_CARD_HEIGHT,
  OG_CARD_WIDTH,
  runGenerateOgCard,
} from './generate-og-card.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
export const ROOT_DIR = resolve(__dirname, '..');
export const SITE_BASE_URL = 'https://gaspar1992.github.io/portfolio';

export const DEFAULT_PATHS = {
  syncedProfile: join(ROOT_DIR, 'src/assets/data/profile.synced.json'),
  editorialProfile: join(ROOT_DIR, 'src/assets/data/profile.editorial.json'),
  photoManifest: join(ROOT_DIR, 'public/profile-photo-manifest.json'),
  portraitPhoto: join(ROOT_DIR, 'public/profile-photo-large.jpg'),
  ogCardPng: join(ROOT_DIR, `public/${OG_CARD_FILENAME}`),
  ogCardManifest: join(ROOT_DIR, 'public/og-card-manifest.json'),
  indexHtml: join(ROOT_DIR, 'src/index.html'),
  manifestJson: join(ROOT_DIR, 'public/manifest.json'),
  sitemapXml: join(ROOT_DIR, 'public/sitemap.xml'),
};

function uniqueStrings(values) {
  const result = [];
  const seen = new Set();
  for (const raw of values) {
    if (typeof raw !== 'string') continue;
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(trimmed);
  }
  return result;
}

export function parseImageDimensions(sizeText) {
  const match = typeof sizeText === 'string' ? sizeText.trim().match(/^(\d+)x(\d+)$/i) : null;
  if (!match) {
    throw new Error(`Invalid photo dimensions in profile-photo-manifest.json: "${sizeText}"`);
  }
  return {
    width: match[1],
    height: match[2],
  };
}

export function buildExpectedMetadata(syncedProfile, editorialProfile, photoManifest) {
  const profile = mergeProfileData(syncedProfile, editorialProfile);
  const fullName = profile.fullName?.trim() || 'Gaspar Rodríguez Valero';
  const firstName = profile.firstName?.trim() || '';
  const lastName = profile.lastName?.trim() || '';
  const primaryLastName = lastName.split(/\s+/).filter(Boolean)[0] || '';
  const siteOwner = firstName && primaryLastName ? `${firstName} ${primaryLastName}` : fullName;
  const siteName = `${siteOwner} · Portfolio`;
  const profileUsername = profile.vanityName?.trim() || profile._meta?.profileId?.trim() || '';
  const headline = profile.headline?.trim() || 'Front End Architect';
  const description =
    profile.valueProposition?.trim() || profile.summary?.trim() || `${fullName} — ${headline}`;
  const title = `${fullName} | ${headline}`;
  const addressLocality = profile.location?.city?.trim() || '';
  const addressCountry =
    profile.location?.countryCode?.trim() || profile.location?.country?.trim() || '';
  const address = {
    '@type': 'PostalAddress',
    ...(addressLocality ? { addressLocality } : {}),
    ...(addressCountry ? { addressCountry } : {}),
  };

  const nameTokens = fullName.split(/\s+/).filter(Boolean);
  const firstInitial = firstName
    ? Array.from(firstName)[0].toUpperCase()
    : nameTokens[0]
      ? Array.from(nameTokens[0])[0].toUpperCase()
      : '';
  const lastInitial = lastName
    ? Array.from(lastName)[0].toUpperCase()
    : nameTokens[1]
      ? Array.from(nameTokens[1])[0].toUpperCase()
      : '';
  const initials = `${firstInitial}${lastInitial}`;
  const manifestName = `${fullName} — Portfolio`;
  const manifestShortName = initials ? `${initials} Portfolio` : 'Portfolio';
  const sitemapImageTitle = `${fullName} - ${headline}`;

  // Validate photo manifest dimensions remain well-formed for Person portrait metadata
  if (photoManifest?.versions?.large?.size) {
    parseImageDimensions(photoManifest.versions.large.size);
  }
  const ogImageUrl = `${SITE_BASE_URL}/${OG_CARD_FILENAME}`;
  const ogImageType = 'image/png';
  const ogImageWidth = String(OG_CARD_WIDTH);
  const ogImageHeight = String(OG_CARD_HEIGHT);

  const keywords = uniqueStrings([
    fullName,
    headline,
    ...(profile.featuredSkills ?? []),
    'AI Systems',
    'Software Architecture',
    'Portfolio',
    profile.location?.city,
    profile.location?.country,
  ]).join(', ');

  const knowsAbout = uniqueStrings([
    ...(profile.featuredSkills ?? []),
    'AI Systems',
    'Software Architecture',
    'Frontend Engineering',
    'Clean Architecture',
    'Hexagonal Architecture',
  ]);

  const sameAs = uniqueStrings([profile.linkedInUrl, profile.contactInfo?.github]).filter(
    isSafeHttpUrl
  );
  const imageAlt = `Art Deco portfolio card for ${fullName}, ${headline}`;
  const websiteDescription = `${headline} — ${description}`;

  return {
    fullName,
    firstName,
    lastName,
    author: fullName,
    siteName,
    profileUsername,
    address,
    headline,
    description,
    title,
    keywords,
    ogTitle: title,
    ogDescription: description,
    ogImage: ogImageUrl,
    ogImageSecureUrl: ogImageUrl,
    ogImageType,
    ogImageWidth,
    ogImageHeight,
    ogImageAlt: imageAlt,
    twitterTitle: title,
    twitterDescription: description,
    twitterImage: ogImageUrl,
    twitterImageAlt: imageAlt,
    sameAs,
    knowsAbout,
    websiteDescription,
    manifestName,
    manifestShortName,
    manifestDescription: websiteDescription,
    sitemapImageTitle,
  };
}

function escapeHtmlAttr(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function escapeHtmlText(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

function escapeXmlText(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
}

const JSON_HTML_ESCAPE_MAP = {
  '<': '\\u003c',
  '>': '\\u003e',
  '&': '\\u0026',
  '\u2028': '\\u2028',
  '\u2029': '\\u2029',
};

function escapeJsonForHtml(json) {
  return json.replace(/[<>&\u2028\u2029]/g, (ch) => JSON_HTML_ESCAPE_MAP[ch]);
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function normalizeMetaAttr(attrName) {
  if (attrName === 'name') return 'name';
  if (attrName === 'property') return 'property';
  throw new Error(`Unsupported <meta> attribute name: "${attrName}"`);
}

function replaceMetaContent(html, attrName, attrValue, newContent) {
  const safeAttr = normalizeMetaAttr(attrName);
  const escapedKey = escapeRegExp(attrValue);
  const pattern = new RegExp(
    `(<meta\\s+[^>]*${safeAttr}="${escapedKey}"[^>]*content=")([^"]*)("[^>]*>)`,
    'i'
  );
  if (!pattern.test(html)) {
    throw new Error(`Could not find <meta ${safeAttr}="${attrValue}"> in index.html`);
  }
  return html.replace(
    pattern,
    (_match, open, _old, close) => `${open}${escapeHtmlAttr(newContent)}${close}`
  );
}

function extractMetaContent(html, attrName, attrValue) {
  const safeAttr = normalizeMetaAttr(attrName);
  const escapedKey = escapeRegExp(attrValue);
  const pattern = new RegExp(
    `<meta\\s+[^>]*${safeAttr}="${escapedKey}"[^>]*content="([^"]*)"[^>]*>`,
    'i'
  );
  const match = html.match(pattern);
  return match ? match[1] : null;
}

function updateJsonLdBlock(html, expected) {
  const jsonLdPattern = /(<script type="application\/ld\+json">\s*)([\s\S]*?)(\s*<\/script>)/i;
  const match = html.match(jsonLdPattern);
  if (!match) {
    throw new Error('Could not find JSON-LD script block in index.html');
  }

  const parsed = JSON.parse(match[2]);
  const graph = Array.isArray(parsed['@graph']) ? parsed['@graph'] : [];
  const person = graph.find((node) => node['@type'] === 'Person');
  const website = graph.find((node) => node['@type'] === 'WebSite');

  if (!person || !website) {
    throw new Error('Expected Person and WebSite nodes in JSON-LD @graph');
  }

  person.name = expected.fullName;
  person.givenName = expected.firstName;
  person.familyName = expected.lastName;
  person.jobTitle = expected.headline;
  person.description = expected.description;
  person.sameAs = expected.sameAs;

  const existingAddress =
    person.address && typeof person.address === 'object' ? person.address : {};
  const localityUnchanged =
    Boolean(expected.address.addressLocality) &&
    existingAddress.addressLocality === expected.address.addressLocality;
  person.address = {
    '@type': 'PostalAddress',
    ...(expected.address.addressLocality
      ? { addressLocality: expected.address.addressLocality }
      : {}),
    ...(localityUnchanged && existingAddress.addressRegion
      ? { addressRegion: existingAddress.addressRegion }
      : {}),
    ...(expected.address.addressCountry ? { addressCountry: expected.address.addressCountry } : {}),
  };

  person.knowsAbout = expected.knowsAbout;

  website.name = expected.siteName;
  website.description = expected.websiteDescription;

  const formattedJson = escapeJsonForHtml(JSON.stringify(parsed, null, 2))
    .split('\n')
    .map((line) => `      ${line}`)
    .join('\n');

  return html.replace(
    jsonLdPattern,
    () => `<script type="application/ld+json">\n${formattedJson}\n    </script>`
  );
}

export function syncIndexHtml(html, expected) {
  let updated = html;

  const titlePattern = /(<title>)([\s\S]*?)(<\/title>)/i;
  if (!titlePattern.test(updated)) {
    throw new Error('Could not find <title> in index.html');
  }
  updated = updated.replace(
    titlePattern,
    (_match, open, _old, close) => `${open}${escapeHtmlText(expected.title)}${close}`
  );

  updated = replaceMetaContent(updated, 'name', 'description', expected.description);
  updated = replaceMetaContent(updated, 'name', 'author', expected.author);
  updated = replaceMetaContent(updated, 'name', 'keywords', expected.keywords);
  updated = replaceMetaContent(updated, 'property', 'og:site_name', expected.siteName);
  updated = replaceMetaContent(updated, 'property', 'og:title', expected.ogTitle);
  updated = replaceMetaContent(updated, 'property', 'og:description', expected.ogDescription);
  updated = replaceMetaContent(updated, 'property', 'og:image', expected.ogImage);
  updated = replaceMetaContent(
    updated,
    'property',
    'og:image:secure_url',
    expected.ogImageSecureUrl
  );
  updated = replaceMetaContent(updated, 'property', 'og:image:type', expected.ogImageType);
  updated = replaceMetaContent(updated, 'property', 'og:image:width', expected.ogImageWidth);
  updated = replaceMetaContent(updated, 'property', 'og:image:height', expected.ogImageHeight);
  updated = replaceMetaContent(updated, 'property', 'og:image:alt', expected.ogImageAlt);
  updated = replaceMetaContent(updated, 'property', 'profile:first_name', expected.firstName);
  updated = replaceMetaContent(updated, 'property', 'profile:last_name', expected.lastName);
  updated = replaceMetaContent(updated, 'property', 'profile:username', expected.profileUsername);
  updated = replaceMetaContent(updated, 'name', 'twitter:title', expected.twitterTitle);
  updated = replaceMetaContent(updated, 'name', 'twitter:description', expected.twitterDescription);
  updated = replaceMetaContent(updated, 'name', 'twitter:image', expected.twitterImage);
  updated = replaceMetaContent(updated, 'name', 'twitter:image:alt', expected.twitterImageAlt);
  updated = updateJsonLdBlock(updated, expected);

  return updated;
}

export function syncManifestJson(manifestRaw, expected) {
  const manifest = JSON.parse(manifestRaw);
  manifest.name = expected.manifestName;
  manifest.short_name = expected.manifestShortName;
  manifest.description = expected.manifestDescription;
  return `${JSON.stringify(manifest, null, 2)}\n`;
}

export function syncSitemapXml(sitemapRaw, expected) {
  let updated = sitemapRaw;

  const imageTitlePattern = /(<image:title>)([\s\S]*?)(<\/image:title>)/i;
  if (!imageTitlePattern.test(updated)) {
    throw new Error('Could not find <image:title> in sitemap.xml');
  }
  updated = updated.replace(
    imageTitlePattern,
    (_match, open, _old, close) => `${open}${escapeXmlText(expected.sitemapImageTitle)}${close}`
  );

  const imageCaptionPattern = /(<image:caption>)([\s\S]*?)(<\/image:caption>)/i;
  if (imageCaptionPattern.test(updated)) {
    updated = updated.replace(
      imageCaptionPattern,
      (_match, open, _old, close) => `${open}${escapeXmlText(expected.description)}${close}`
    );
  }

  return updated;
}

export function verifyStaticMetadata({
  indexHtml,
  manifestRaw,
  sitemapRaw,
  syncedProfile,
  editorialProfile,
  photoManifest,
}) {
  const expected = buildExpectedMetadata(syncedProfile, editorialProfile, photoManifest);
  const errors = [];

  const titleMatch = indexHtml.match(/<title>([\s\S]*?)<\/title>/i);
  const actualTitle = titleMatch ? titleMatch[1].trim() : null;
  if (actualTitle !== escapeHtmlText(expected.title)) {
    errors.push(`index.html <title> mismatch: expected "${expected.title}", got "${actualTitle}"`);
  }

  const metaChecks = [
    { attr: 'name', key: 'description', expectedValue: expected.description },
    { attr: 'name', key: 'author', expectedValue: expected.author },
    { attr: 'name', key: 'keywords', expectedValue: expected.keywords },
    { attr: 'property', key: 'og:site_name', expectedValue: expected.siteName },
    { attr: 'property', key: 'og:title', expectedValue: expected.ogTitle },
    { attr: 'property', key: 'og:description', expectedValue: expected.ogDescription },
    { attr: 'property', key: 'og:image', expectedValue: expected.ogImage },
    { attr: 'property', key: 'og:image:secure_url', expectedValue: expected.ogImageSecureUrl },
    { attr: 'property', key: 'og:image:type', expectedValue: expected.ogImageType },
    { attr: 'property', key: 'og:image:width', expectedValue: expected.ogImageWidth },
    { attr: 'property', key: 'og:image:height', expectedValue: expected.ogImageHeight },
    { attr: 'property', key: 'og:image:alt', expectedValue: expected.ogImageAlt },
    { attr: 'property', key: 'profile:first_name', expectedValue: expected.firstName },
    { attr: 'property', key: 'profile:last_name', expectedValue: expected.lastName },
    { attr: 'property', key: 'profile:username', expectedValue: expected.profileUsername },
    { attr: 'name', key: 'twitter:title', expectedValue: expected.twitterTitle },
    { attr: 'name', key: 'twitter:description', expectedValue: expected.twitterDescription },
    { attr: 'name', key: 'twitter:image', expectedValue: expected.twitterImage },
    { attr: 'name', key: 'twitter:image:alt', expectedValue: expected.twitterImageAlt },
  ];

  for (const { attr, key, expectedValue } of metaChecks) {
    const actualVal = extractMetaContent(indexHtml, attr, key);
    if (actualVal !== escapeHtmlAttr(expectedValue)) {
      errors.push(
        `index.html <meta ${attr}="${key}"> mismatch: expected "${expectedValue}", got "${actualVal}"`
      );
    }
  }

  const jsonLdMatch = indexHtml.match(
    /<script type="application\/ld\+json">\s*([\s\S]*?)\s*<\/script>/i
  );
  if (!jsonLdMatch) {
    errors.push('index.html missing JSON-LD script block');
  } else {
    const parsed = JSON.parse(jsonLdMatch[1]);
    const graph = Array.isArray(parsed['@graph']) ? parsed['@graph'] : [];
    const person = graph.find((node) => node['@type'] === 'Person');
    const website = graph.find((node) => node['@type'] === 'WebSite');

    if (!person) {
      errors.push('index.html JSON-LD missing Person node');
    } else {
      if (person.name !== expected.fullName) {
        errors.push(
          `index.html JSON-LD Person.name mismatch: expected "${expected.fullName}", got "${person.name}"`
        );
      }
      if (person.givenName !== expected.firstName) {
        errors.push(
          `index.html JSON-LD Person.givenName mismatch: expected "${expected.firstName}", got "${person.givenName}"`
        );
      }
      if (person.familyName !== expected.lastName) {
        errors.push(
          `index.html JSON-LD Person.familyName mismatch: expected "${expected.lastName}", got "${person.familyName}"`
        );
      }
      if (person.jobTitle !== expected.headline) {
        errors.push(
          `index.html JSON-LD Person.jobTitle mismatch: expected "${expected.headline}", got "${person.jobTitle}"`
        );
      }
      if (person.description !== expected.description) {
        errors.push(
          `index.html JSON-LD Person.description mismatch: expected "${expected.description}", got "${person.description}"`
        );
      }
      if (JSON.stringify(person.sameAs) !== JSON.stringify(expected.sameAs)) {
        errors.push(
          `index.html JSON-LD Person.sameAs mismatch: expected ${JSON.stringify(expected.sameAs)}, got ${JSON.stringify(person.sameAs)}`
        );
      }
      const actualAddress =
        person.address && typeof person.address === 'object' ? person.address : null;
      if (actualAddress?.['@type'] !== 'PostalAddress') {
        errors.push('index.html JSON-LD Person.address missing PostalAddress node');
      } else {
        if ((actualAddress.addressLocality ?? '') !== (expected.address.addressLocality ?? '')) {
          errors.push(
            `index.html JSON-LD Person.address.addressLocality mismatch: expected "${expected.address.addressLocality ?? ''}", got "${actualAddress.addressLocality ?? ''}"`
          );
        }
        if ((actualAddress.addressCountry ?? '') !== (expected.address.addressCountry ?? '')) {
          errors.push(
            `index.html JSON-LD Person.address.addressCountry mismatch: expected "${expected.address.addressCountry ?? ''}", got "${actualAddress.addressCountry ?? ''}"`
          );
        }
      }
      if (JSON.stringify(person.knowsAbout) !== JSON.stringify(expected.knowsAbout)) {
        errors.push(
          `index.html JSON-LD Person.knowsAbout mismatch: expected ${JSON.stringify(expected.knowsAbout)}, got ${JSON.stringify(person.knowsAbout)}`
        );
      }
    }

    if (!website) {
      errors.push('index.html JSON-LD missing WebSite node');
    } else {
      if (website.name !== expected.siteName) {
        errors.push(
          `index.html JSON-LD WebSite.name mismatch: expected "${expected.siteName}", got "${website.name}"`
        );
      }
      if (website.description !== expected.websiteDescription) {
        errors.push(
          `index.html JSON-LD WebSite.description mismatch: expected "${expected.websiteDescription}", got "${website.description}"`
        );
      }
    }
  }

  const manifest = JSON.parse(manifestRaw);
  if (manifest.name !== expected.manifestName) {
    errors.push(
      `public/manifest.json name mismatch: expected "${expected.manifestName}", got "${manifest.name}"`
    );
  }
  if (manifest.short_name !== expected.manifestShortName) {
    errors.push(
      `public/manifest.json short_name mismatch: expected "${expected.manifestShortName}", got "${manifest.short_name}"`
    );
  }
  if (manifest.description !== expected.manifestDescription) {
    errors.push(
      `public/manifest.json description mismatch: expected "${expected.manifestDescription}", got "${manifest.description}"`
    );
  }

  if (typeof sitemapRaw !== 'string') {
    errors.push('public/sitemap.xml content is missing');
  } else {
    const sitemapTitleMatch = sitemapRaw.match(/<image:title>([\s\S]*?)<\/image:title>/i);
    const actualSitemapTitle = sitemapTitleMatch ? sitemapTitleMatch[1].trim() : null;
    if (actualSitemapTitle !== escapeXmlText(expected.sitemapImageTitle)) {
      errors.push(
        `public/sitemap.xml <image:title> mismatch: expected "${expected.sitemapImageTitle}", got "${actualSitemapTitle}"`
      );
    }

    const sitemapCaptionMatch = sitemapRaw.match(/<image:caption>([\s\S]*?)<\/image:caption>/i);
    if (sitemapCaptionMatch) {
      const actualSitemapCaption = sitemapCaptionMatch[1].trim();
      if (actualSitemapCaption !== escapeXmlText(expected.description)) {
        errors.push(
          `public/sitemap.xml <image:caption> mismatch: expected "${expected.description}", got "${actualSitemapCaption}"`
        );
      }
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    expected,
  };
}

export async function runSyncMetadata({ checkOnly = false, paths = DEFAULT_PATHS } = {}) {
  const syncedProfile = JSON.parse(readFileSync(paths.syncedProfile, 'utf8'));
  const editorialProfile = JSON.parse(readFileSync(paths.editorialProfile, 'utf8'));
  const photoManifest = JSON.parse(readFileSync(paths.photoManifest, 'utf8'));
  const indexHtml = readFileSync(paths.indexHtml, 'utf8');
  const manifestRaw = readFileSync(paths.manifestJson, 'utf8');
  const sitemapRaw = readFileSync(paths.sitemapXml, 'utf8');

  const ogPaths = {
    syncedProfile: paths.syncedProfile,
    editorialProfile: paths.editorialProfile,
    portraitPhoto: paths.portraitPhoto ?? DEFAULT_PATHS.portraitPhoto,
    outputPng: paths.ogCardPng ?? join(dirname(paths.manifestJson), OG_CARD_FILENAME),
    outputManifest:
      paths.ogCardManifest ?? join(dirname(paths.manifestJson), 'og-card-manifest.json'),
  };

  if (checkOnly) {
    const metadataResult = verifyStaticMetadata({
      indexHtml,
      manifestRaw,
      sitemapRaw,
      syncedProfile,
      editorialProfile,
      photoManifest,
    });
    const ogResult = await runGenerateOgCard({ checkOnly: true, paths: ogPaths });
    const errors = [...metadataResult.errors, ...ogResult.errors];
    return {
      ok: errors.length === 0,
      errors,
      expected: metadataResult.expected,
    };
  }

  await runGenerateOgCard({ checkOnly: false, paths: ogPaths });

  const expected = buildExpectedMetadata(syncedProfile, editorialProfile, photoManifest);
  const nextIndexHtml = syncIndexHtml(indexHtml, expected);
  const nextManifestJson = syncManifestJson(manifestRaw, expected);
  const nextSitemapXml = syncSitemapXml(sitemapRaw, expected);

  writeFileSync(paths.indexHtml, nextIndexHtml, 'utf8');
  writeFileSync(paths.manifestJson, nextManifestJson, 'utf8');
  writeFileSync(paths.sitemapXml, nextSitemapXml, 'utf8');

  return {
    ok: true,
    errors: [],
    expected,
  };
}

const isMainModule = Boolean(process.argv[1]) && resolve(process.argv[1]) === resolve(__filename);

if (isMainModule) {
  const checkOnly = process.argv.includes('--check');
  const result = await runSyncMetadata({ checkOnly });

  if (!result.ok) {
    console.error('Static metadata or OG card is out of sync with profile data:');
    for (const err of result.errors) {
      console.error(`  - ${err}`);
    }
    console.error(
      'Run `pnpm run sync:metadata` to synchronize src/index.html, public/manifest.json, public/sitemap.xml, and public/og-card.png.'
    );
    process.exit(1);
  }

  console.log(
    checkOnly
      ? 'Static metadata check passed: src/index.html, public/manifest.json, public/sitemap.xml, and public/og-card.png are in sync.'
      : 'Synchronized src/index.html, public/manifest.json, public/sitemap.xml, and public/og-card.png from merged profile metadata.'
  );
}

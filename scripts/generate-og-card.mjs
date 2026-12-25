#!/usr/bin/env node
/**
 * Generates the 1200x630 Art Deco Open Graph marquee card (public/og-card.png)
 * and its verification manifest (public/og-card-manifest.json) from merged
 * profile data (profile.synced.json + profile.editorial.json) and
 * public/profile-photo-large.jpg using sharp + SVG.
 *
 * Usage:
 *   pnpm run generate:og
 *   node scripts/generate-og-card.mjs --check
 */
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { mergeProfileData } from '../src/app/core/utils/profile-merge.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
export const ROOT_DIR = resolve(__dirname, '..');

export const OG_CARD_WIDTH = 1200;
export const OG_CARD_HEIGHT = 630;
export const OG_CARD_FILENAME = 'og-card.png';

export const DEFAULT_OG_PATHS = {
  syncedProfile: join(ROOT_DIR, 'src/assets/data/profile.synced.json'),
  editorialProfile: join(ROOT_DIR, 'src/assets/data/profile.editorial.json'),
  portraitPhoto: join(ROOT_DIR, 'public/profile-photo-large.jpg'),
  outputPng: join(ROOT_DIR, 'public/og-card.png'),
  outputManifest: join(ROOT_DIR, 'public/og-card-manifest.json'),
};

export function escapeXml(value = '') {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function sha256(input) {
  return createHash('sha256').update(input).digest('hex');
}

function splitNameLines(firstName, lastName, maxLineLength = 18) {
  const first = firstName.trim().toUpperCase();
  const last = lastName.trim().toUpperCase();
  if (!first && !last) {
    return [{ firstPart: 'PORTFOLIO', restPart: '' }];
  }
  if (!last) {
    return [{ firstPart: first, restPart: '' }];
  }

  const lastWords = last.split(/\s+/).filter(Boolean);
  const firstLineTokens = [first];
  const secondLineTokens = [];

  for (const word of lastWords) {
    const candidate = [...firstLineTokens, word].join(' ');
    if (secondLineTokens.length === 0 && candidate.length <= maxLineLength) {
      firstLineTokens.push(word);
    } else {
      secondLineTokens.push(word);
    }
  }

  const lines = [
    {
      firstPart: first,
      restPart: firstLineTokens.slice(1).join(' '),
    },
  ];

  if (secondLineTokens.length > 0) {
    lines.push({
      firstPart: '',
      restPart: secondLineTokens.join(' '),
    });
  }

  return lines;
}

function buildFooterItems(profile) {
  const items = [];
  const seen = new Set();

  const pushUnique = (raw) => {
    if (typeof raw !== 'string') return;
    const trimmed = raw.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    items.push(trimmed);
  };

  const preferredSkills = Array.isArray(profile.featuredSkills) ? profile.featuredSkills : [];
  for (const skill of preferredSkills) {
    if (items.length >= 3) break;
    if (typeof skill === 'string' && skill.trim().toLowerCase() === 'architectural design') {
      continue;
    }
    pushUnique(skill);
  }

  if (items.length < 3) {
    for (const skill of preferredSkills) {
      if (items.length >= 3) break;
      pushUnique(skill);
    }
  }

  const locationParts = [profile.location?.city, profile.location?.country]
    .filter((part) => typeof part === 'string' && part.trim().length > 0)
    .map((part) => part.trim());

  if (locationParts.length > 0) {
    pushUnique(locationParts.join(', '));
  }

  return items;
}

export function buildOgCardData(syncedProfile, editorialProfile) {
  const profile = mergeProfileData(syncedProfile, editorialProfile);
  const firstName = profile.firstName?.trim() || 'Gaspar';
  const lastName = profile.lastName?.trim() || 'Rodríguez Valero';
  const fullName = profile.fullName?.trim() || `${firstName} ${lastName}`.trim();
  const headline = profile.headline?.trim() || 'Front End Architect';
  const footerLine = buildFooterItems(profile).join('  ·  ');

  return {
    firstName,
    lastName,
    fullName,
    headline,
    footerLine,
  };
}

export function buildOgCardSvg(ogData) {
  const nameLines = splitNameLines(ogData.firstName, ogData.lastName);
  const hasTwoNameLines = nameLines.length > 1;
  const line1Y = hasTwoNameLines ? 268 : 292;
  const line2Y = 336;
  const headlineY = hasTwoNameLines ? 394 : 362;
  const dividerY = hasTwoNameLines ? 444 : 422;
  const footerY = hasTwoNameLines ? 492 : 472;

  const line1 = nameLines[0];
  const line1Markup = line1.restPart
    ? `<tspan fill="#e8c179">${escapeXml(line1.firstPart)}</tspan><tspan dx="18" fill="#f8f0dd">${escapeXml(line1.restPart)}</tspan>`
    : `<tspan fill="#e8c179">${escapeXml(line1.firstPart)}</tspan>`;

  const line2Markup = hasTwoNameLines
    ? `<text x="456" y="${line2Y}" font-family="Georgia, 'Times New Roman', serif" font-size="56" font-weight="700" letter-spacing="2.5" fill="#f8f0dd">${escapeXml(nameLines[1].restPart)}</text>`
    : '';

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${OG_CARD_WIDTH}" height="${OG_CARD_HEIGHT}" viewBox="0 0 ${OG_CARD_WIDTH} ${OG_CARD_HEIGHT}">
  <defs>
    <radialGradient id="bg-glow" cx="32%" cy="50%" r="72%">
      <stop offset="0%" stop-color="#352408"/>
      <stop offset="55%" stop-color="#241702"/>
      <stop offset="100%" stop-color="#170e00"/>
    </radialGradient>
    <linearGradient id="gold-rule" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="#e8c179" stop-opacity="0.72"/>
      <stop offset="85%" stop-color="#e8c179" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="#e8c179" stop-opacity="0"/>
    </linearGradient>
  </defs>

  <!-- Deep espresso Art Deco background -->
  <rect width="${OG_CARD_WIDTH}" height="${OG_CARD_HEIGHT}" fill="url(#bg-glow)"/>

  <!-- Outer & inner Art Deco frames -->
  <rect x="20" y="20" width="1160" height="590" fill="none" stroke="#c9a962" stroke-width="2" stroke-opacity="0.88"/>
  <rect x="34" y="34" width="1132" height="562" fill="none" stroke="#e8c179" stroke-width="1" stroke-opacity="0.52"/>

  <!-- Corner diamond ornaments -->
  <polygon points="20,12 28,20 20,28 12,20" fill="#e8c179"/>
  <polygon points="1180,12 1188,20 1180,28 1172,20" fill="#e8c179"/>
  <polygon points="20,602 28,610 20,618 12,610" fill="#e8c179"/>
  <polygon points="1180,602 1188,610 1180,618 1172,610" fill="#e8c179"/>

  <!-- Portrait medallion backing and double gold rings -->
  <circle cx="242" cy="315" r="154" fill="#1e1508" stroke="#e8c179" stroke-width="3.5"/>
  <circle cx="242" cy="315" r="142" fill="none" stroke="#e8c179" stroke-width="1.25" stroke-opacity="0.55"/>

  <!-- Eyebrow -->
  <text x="456" y="190" font-family="'DejaVu Sans', Arial, sans-serif" font-size="16" font-weight="600" letter-spacing="6" fill="#e8c179">MCMXXVI</text>

  <!-- Candidate Name -->
  <text x="456" y="${line1Y}" font-family="Georgia, 'Times New Roman', serif" font-size="56" font-weight="700" letter-spacing="2.5">${line1Markup}</text>
  ${line2Markup}

  <!-- Headline -->
  <text x="456" y="${headlineY}" font-family="Georgia, 'Times New Roman', serif" font-size="30" font-style="italic" fill="#f8f0dd" fill-opacity="0.88">${escapeXml(ogData.headline)}</text>

  <!-- Hairline divider -->
  <rect x="456" y="${dividerY}" width="656" height="1.5" fill="url(#gold-rule)"/>

  <!-- Specialties & Location Footer -->
  <text x="456" y="${footerY}" font-family="'DejaVu Sans', Arial, sans-serif" font-size="18" font-weight="500" letter-spacing="1.8" fill="#e8c179" fill-opacity="0.92">${escapeXml(ogData.footerLine)}</text>
</svg>`;
}

export function computeOgInputHash(svgMarkup, photoBuffer) {
  const photoHash = sha256(photoBuffer);
  return sha256(`${svgMarkup}\n::photo::${photoHash}`);
}

export async function renderOgCardPngBuffer({ syncedProfile, editorialProfile, photoBuffer }) {
  const ogData = buildOgCardData(syncedProfile, editorialProfile);
  const svgMarkup = buildOgCardSvg(ogData);
  const inputHash = computeOgInputHash(svgMarkup, photoBuffer);

  const portraitDiameter = 276;
  const circleMask = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${portraitDiameter}" height="${portraitDiameter}"><circle cx="${portraitDiameter / 2}" cy="${portraitDiameter / 2}" r="${portraitDiameter / 2}" fill="#ffffff"/></svg>`
  );

  // Prepare warm monochrome-sepia circular portrait medallion
  const portraitCircle = await sharp(photoBuffer)
    .resize(portraitDiameter, portraitDiameter, {
      fit: 'cover',
      position: 'center',
    })
    .grayscale()
    .tint({ r: 222, g: 196, b: 154 })
    .modulate({ brightness: 0.96 })
    .ensureAlpha()
    .composite([{ input: circleMask, blend: 'dest-in' }])
    .png()
    .toBuffer();

  // Render background + typography SVG and composite circular portrait inside the medallion
  const pngBuffer = await sharp(Buffer.from(svgMarkup))
    .resize(OG_CARD_WIDTH, OG_CARD_HEIGHT)
    .composite([
      {
        input: portraitCircle,
        left: 242 - portraitDiameter / 2,
        top: 315 - portraitDiameter / 2,
      },
    ])
    .png({ compressionLevel: 9, palette: false })
    .toBuffer();

  return {
    pngBuffer,
    svgMarkup,
    inputHash,
    outputHash: sha256(pngBuffer),
    ogData,
  };
}

export async function verifyOgCard({
  syncedProfile,
  editorialProfile,
  photoBuffer,
  outputPngPath,
  outputManifestPath,
}) {
  const errors = [];

  if (!existsSync(outputPngPath)) {
    errors.push(`Missing generated OG card image: ${outputPngPath}`);
    return { ok: false, errors };
  }

  const existingPng = readFileSync(outputPngPath);
  try {
    const metadata = await sharp(existingPng).metadata();
    if (metadata.format !== 'png') {
      errors.push(`public/og-card.png format mismatch: expected "png", got "${metadata.format}"`);
    }
    if (metadata.width !== OG_CARD_WIDTH || metadata.height !== OG_CARD_HEIGHT) {
      errors.push(
        `public/og-card.png dimensions mismatch: expected ${OG_CARD_WIDTH}x${OG_CARD_HEIGHT}, got ${metadata.width}x${metadata.height}`
      );
    }
  } catch (error) {
    errors.push(`Unable to read public/og-card.png metadata: ${error.message}`);
    return { ok: false, errors };
  }

  if (!existsSync(outputManifestPath)) {
    errors.push(`Missing OG card manifest: ${outputManifestPath}`);
    return { ok: false, errors };
  }

  let manifest;
  try {
    manifest = JSON.parse(readFileSync(outputManifestPath, 'utf8'));
  } catch (error) {
    errors.push(`Invalid JSON in public/og-card-manifest.json: ${error.message}`);
    return { ok: false, errors };
  }

  const ogData = buildOgCardData(syncedProfile, editorialProfile);
  const svgMarkup = buildOgCardSvg(ogData);
  const expectedInputHash = computeOgInputHash(svgMarkup, photoBuffer);
  const actualOutputHash = sha256(existingPng);

  if (manifest.width !== OG_CARD_WIDTH || manifest.height !== OG_CARD_HEIGHT) {
    errors.push(
      `public/og-card-manifest.json dimensions mismatch: expected ${OG_CARD_WIDTH}x${OG_CARD_HEIGHT}, got ${manifest.width}x${manifest.height}`
    );
  }
  if (manifest.inputHash !== expectedInputHash) {
    errors.push(
      'public/og-card.png is out of sync with profile data or source portrait (inputHash mismatch)'
    );
  }
  if (manifest.outputHash !== actualOutputHash) {
    errors.push(
      'public/og-card.png contents do not match public/og-card-manifest.json (outputHash mismatch)'
    );
  }

  return {
    ok: errors.length === 0,
    errors,
  };
}

export async function runGenerateOgCard({ checkOnly = false, paths = DEFAULT_OG_PATHS } = {}) {
  const syncedProfile = JSON.parse(readFileSync(paths.syncedProfile, 'utf8'));
  const editorialProfile = JSON.parse(readFileSync(paths.editorialProfile, 'utf8'));
  const photoBuffer = readFileSync(paths.portraitPhoto);

  if (checkOnly) {
    return verifyOgCard({
      syncedProfile,
      editorialProfile,
      photoBuffer,
      outputPngPath: paths.outputPng,
      outputManifestPath: paths.outputManifest,
    });
  }

  const rendered = await renderOgCardPngBuffer({
    syncedProfile,
    editorialProfile,
    photoBuffer,
  });

  const manifest = {
    output: `public/${OG_CARD_FILENAME}`,
    width: OG_CARD_WIDTH,
    height: OG_CARD_HEIGHT,
    inputHash: rendered.inputHash,
    outputHash: rendered.outputHash,
  };

  writeFileSync(paths.outputPng, rendered.pngBuffer);
  writeFileSync(paths.outputManifest, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');

  return {
    ok: true,
    errors: [],
    manifest,
  };
}

const isMainModule = Boolean(process.argv[1]) && resolve(process.argv[1]) === resolve(__filename);

if (isMainModule) {
  const checkOnly = process.argv.includes('--check');
  const result = await runGenerateOgCard({ checkOnly });

  if (!result.ok) {
    console.error('OG card verification failed:');
    for (const err of result.errors) {
      console.error(`  - ${err}`);
    }
    console.error('Run `pnpm run sync:metadata` or `pnpm run generate:og` to regenerate.');
    process.exit(1);
  }

  console.log(
    checkOnly
      ? `OG card check passed: public/${OG_CARD_FILENAME} (${OG_CARD_WIDTH}x${OG_CARD_HEIGHT}) is in sync.`
      : `Generated public/${OG_CARD_FILENAME} (${OG_CARD_WIDTH}x${OG_CARD_HEIGHT}) and public/og-card-manifest.json.`
  );
}

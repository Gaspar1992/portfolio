#!/usr/bin/env node

/**
 * Validates src/assets/data/profile.synced.json + profile.editorial.json
 * against the shared LinkedInProfile Zod schema, and optionally builds or
 * checks the pre-merged build artifact src/assets/data/profile.generated.json.
 *
 * Usage:
 *   pnpm run validate:profile
 *   pnpm run build:profile
 *   node scripts/validate-profile.mjs --write
 *   node scripts/validate-profile.mjs --check
 *   node scripts/validate-profile.mjs [path/to/profile.json]
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  parseLinkedInProfile,
  parseProfileEditorial,
} from '../src/app/core/schemas/profile.schema.ts';
import {
  findOrphanedEditorialKeys,
  formatOrphanedEditorialKeys,
  mergeProfileData,
} from '../src/app/core/utils/profile-merge.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const PERSONAL_EMAIL_REGEX = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;

export const DEFAULT_PROFILE_PATH = join(
  __dirname,
  '..',
  'src',
  'assets',
  'data',
  'profile.synced.json'
);

export const DEFAULT_EDITORIAL_PATH = join(
  __dirname,
  '..',
  'src',
  'assets',
  'data',
  'profile.editorial.json'
);

export const DEFAULT_EDITORIAL_ES_PATH = join(
  __dirname,
  '..',
  'src',
  'assets',
  'data',
  'profile.editorial.es.json'
);

export const DEFAULT_GENERATED_PATH = join(
  __dirname,
  '..',
  'src',
  'assets',
  'data',
  'profile.generated.json'
);

export const DEFAULT_GENERATED_ES_PATH = join(
  __dirname,
  '..',
  'src',
  'assets',
  'data',
  'profile.generated.es.json'
);

export function validateProfileFile(filePath = DEFAULT_PROFILE_PATH) {
  const raw = readFileSync(filePath, 'utf8');
  const parsed = JSON.parse(raw);
  return parseLinkedInProfile(parsed);
}

export function validateEditorialFile(filePath = DEFAULT_EDITORIAL_PATH) {
  const raw = readFileSync(filePath, 'utf8');
  const parsed = JSON.parse(raw);
  return parseProfileEditorial(parsed);
}

export function validateOrphanedEditorialKeys(synced, editorial, label) {
  const orphans = findOrphanedEditorialKeys(synced, editorial);
  if (orphans.hasOrphans) {
    const scope = label ? ` in ${label}` : '';
    throw new Error(
      `Orphaned profile editorial keys detected${scope} (${orphans.totalCount}):\n${formatOrphanedEditorialKeys(orphans)}`
    );
  }
  return orphans;
}

export function validateMergedProfile(
  syncedPath = DEFAULT_PROFILE_PATH,
  editorialPath = DEFAULT_EDITORIAL_PATH
) {
  const synced = validateProfileFile(syncedPath);
  const editorial = validateEditorialFile(editorialPath);
  validateOrphanedEditorialKeys(synced, editorial, basename(editorialPath));
  return parseLinkedInProfile(mergeProfileData(synced, editorial));
}

function assertNoPersonalEmail(profile) {
  if (profile.email !== null || profile.contactInfo?.email !== null) {
    throw new Error('Merged profile must not contain a personal email address.');
  }
  const serialized = JSON.stringify(profile);
  if (PERSONAL_EMAIL_REGEX.test(serialized)) {
    throw new Error('Merged profile serialized output must not contain an email address.');
  }
}

export function buildGeneratedProfile({
  syncedPath = DEFAULT_PROFILE_PATH,
  editorialPath = DEFAULT_EDITORIAL_PATH,
  outputPath = DEFAULT_GENERATED_PATH,
} = {}) {
  validateProfileFile(syncedPath);
  const mergedProfile = validateMergedProfile(syncedPath, editorialPath);
  assertNoPersonalEmail(mergedProfile);

  const serialized = `${JSON.stringify(mergedProfile, null, 2)}\n`;
  const existing = existsSync(outputPath) ? readFileSync(outputPath, 'utf8') : null;
  if (existing !== serialized) {
    mkdirSync(dirname(outputPath), { recursive: true });
    writeFileSync(outputPath, serialized, 'utf8');
  }

  return mergedProfile;
}

export function checkGeneratedProfile({
  syncedPath = DEFAULT_PROFILE_PATH,
  editorialPath = DEFAULT_EDITORIAL_PATH,
  outputPath = DEFAULT_GENERATED_PATH,
} = {}) {
  validateProfileFile(syncedPath);
  const expectedProfile = validateMergedProfile(syncedPath, editorialPath);
  assertNoPersonalEmail(expectedProfile);

  if (!existsSync(outputPath)) {
    throw new Error(
      `Generated profile is missing at ${outputPath}. Run "pnpm run build:profile" to generate it.`
    );
  }

  const actualRaw = readFileSync(outputPath, 'utf8');
  const expectedRaw = `${JSON.stringify(expectedProfile, null, 2)}\n`;
  if (actualRaw !== expectedRaw) {
    throw new Error(
      `Generated profile at ${outputPath} is out of date. Run "pnpm run build:profile" to regenerate it.`
    );
  }

  return expectedProfile;
}

export function main(args = process.argv.slice(2)) {
  if (args.includes('--write')) {
    const mergedProfile = buildGeneratedProfile();
    const mergedEsProfile = buildGeneratedProfile({
      syncedPath: DEFAULT_PROFILE_PATH,
      editorialPath: DEFAULT_EDITORIAL_ES_PATH,
      outputPath: DEFAULT_GENERATED_ES_PATH,
    });
    console.log(
      `Generated validated profile artifacts: ${DEFAULT_GENERATED_PATH}, ${DEFAULT_GENERATED_ES_PATH} (${mergedProfile.fullName} / ${mergedEsProfile.fullName})`
    );
    return mergedProfile;
  }

  if (args.includes('--check')) {
    const mergedProfile = checkGeneratedProfile();
    checkGeneratedProfile({
      syncedPath: DEFAULT_PROFILE_PATH,
      editorialPath: DEFAULT_EDITORIAL_ES_PATH,
      outputPath: DEFAULT_GENERATED_ES_PATH,
    });
    console.log(
      `Generated profile artifacts are up to date: ${DEFAULT_GENERATED_PATH}, ${DEFAULT_GENERATED_ES_PATH} (${mergedProfile.fullName})`
    );
    return mergedProfile;
  }

  if (args[0] && !args[0].startsWith('--')) {
    const targetPath = resolve(args[0]);
    const profile = validateProfileFile(targetPath);
    console.log(`Profile schema validation passed: ${targetPath} (${profile.fullName})`);
    return profile;
  }

  const mergedProfile = validateMergedProfile(DEFAULT_PROFILE_PATH, DEFAULT_EDITORIAL_PATH);
  assertNoPersonalEmail(mergedProfile);
  const mergedEsProfile = validateMergedProfile(DEFAULT_PROFILE_PATH, DEFAULT_EDITORIAL_ES_PATH);
  assertNoPersonalEmail(mergedEsProfile);
  console.log(
    `Profile schema validation passed (synced + merged EN/ES editorial): ${DEFAULT_PROFILE_PATH} (${mergedProfile.fullName})`
  );
  return mergedProfile;
}

if (process.argv[1] && resolve(process.argv[1]) === __filename) {
  try {
    main();
  } catch (error) {
    console.error('Profile schema validation failed:');
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

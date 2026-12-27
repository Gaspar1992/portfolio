#!/usr/bin/env node

/**
 * Validates src/assets/data/profile.json (or a provided JSON file path)
 * against the shared LinkedInProfile Zod schema.
 *
 * Usage:
 *   pnpm run validate:profile
 *   node scripts/validate-profile.mjs [path/to/profile.json]
 */

import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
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

export function validateOrphanedEditorialKeys(synced, editorial) {
  const orphans = findOrphanedEditorialKeys(synced, editorial);
  if (orphans.hasOrphans) {
    throw new Error(
      `Orphaned profile editorial keys detected (${orphans.totalCount}):\n${formatOrphanedEditorialKeys(orphans)}`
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
  validateOrphanedEditorialKeys(synced, editorial);
  return parseLinkedInProfile(mergeProfileData(synced, editorial));
}

export function main(args = process.argv.slice(2)) {
  if (args[0]) {
    const targetPath = resolve(args[0]);
    const profile = validateProfileFile(targetPath);
    console.log(`Profile schema validation passed: ${targetPath} (${profile.fullName})`);
    return profile;
  }

  const mergedProfile = validateMergedProfile(DEFAULT_PROFILE_PATH, DEFAULT_EDITORIAL_PATH);
  validateMergedProfile(DEFAULT_PROFILE_PATH, DEFAULT_EDITORIAL_ES_PATH);
  console.log(
    `Profile schema validation passed (synced + editorial + merged EN/ES): ${DEFAULT_PROFILE_PATH} (${mergedProfile.fullName})`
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

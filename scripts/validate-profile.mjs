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
import { parseLinkedInProfile } from '../src/app/core/schemas/profile.schema.ts';
import { mergeProfileData } from '../src/app/core/utils/profile-merge.mjs';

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

export function validateMergedProfile(
  syncedPath = DEFAULT_PROFILE_PATH,
  editorialPath = DEFAULT_EDITORIAL_PATH
) {
  const synced = JSON.parse(readFileSync(syncedPath, 'utf8'));
  const editorial = JSON.parse(readFileSync(editorialPath, 'utf8'));
  return parseLinkedInProfile(mergeProfileData(synced, editorial));
}

export function main(args = process.argv.slice(2)) {
  if (args[0]) {
    const targetPath = resolve(args[0]);
    const profile = validateProfileFile(targetPath);
    console.log(`Profile schema validation passed: ${targetPath} (${profile.fullName})`);
    return profile;
  }

  validateProfileFile(DEFAULT_PROFILE_PATH);
  const mergedProfile = validateMergedProfile(DEFAULT_PROFILE_PATH, DEFAULT_EDITORIAL_PATH);
  validateMergedProfile(DEFAULT_PROFILE_PATH, DEFAULT_EDITORIAL_ES_PATH);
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

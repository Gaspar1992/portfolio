#!/usr/bin/env node

/**
 * Validates src/assets/data/profile.synced.json (and its merged composition with
 * src/assets/data/profile.editorial.json), or a provided JSON file path,
 * against the shared LinkedInProfile Zod schema.
 *
 * Usage:
 *   pnpm run validate:profile
 *   node scripts/validate-profile.mjs [path/to/profile.synced.json]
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

export function validateProfileFile(filePath = DEFAULT_PROFILE_PATH) {
  const raw = readFileSync(filePath, 'utf8');
  const parsed = JSON.parse(raw);
  return parseLinkedInProfile(parsed);
}

export function main(args = process.argv.slice(2)) {
  const targetPath = args[0] ? resolve(args[0]) : DEFAULT_PROFILE_PATH;
  const profile = validateProfileFile(targetPath);
  if (!args[0]) {
    const editorial = JSON.parse(readFileSync(DEFAULT_EDITORIAL_PATH, 'utf8'));
    parseLinkedInProfile(mergeProfileData(profile, editorial));
  }
  console.log(`Profile schema validation passed: ${targetPath} (${profile.fullName})`);
  return profile;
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

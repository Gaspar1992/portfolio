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
  parseMergedLinkedInProfile,
  parseProfileEditorial,
  parseProfileProjectBlueprints,
  parseProfileShellBundle,
} from '../src/app/core/schemas/profile.schema.ts';
import { isFeaturedProject } from '../src/app/core/utils/profile-curation.mjs';
import {
  isArchitectRoleTitle,
  parseValidUtcYear,
} from '../src/app/core/utils/profile-formatting.mjs';
import {
  findOrphanedEditorialKeys,
  findProjectIntegrityIssues,
  formatOrphanedEditorialKeys,
  formatProjectIntegrityIssues,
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

export const DEFAULT_GENERATED_BLUEPRINTS_PATH = join(
  __dirname,
  '..',
  'src',
  'assets',
  'data',
  'profile.blueprints.generated.json'
);

export const DEFAULT_GENERATED_BLUEPRINTS_ES_PATH = join(
  __dirname,
  '..',
  'src',
  'assets',
  'data',
  'profile.blueprints.generated.es.json'
);

export const PROJECT_BLUEPRINT_KEYS = Object.freeze([
  'narrative',
  'layers',
  'decisions',
  'artifacts',
]);

export const DEFAULT_GENERATED_SHELL_PATH = join(
  __dirname,
  '..',
  'src',
  'assets',
  'data',
  'profile.shell.generated.json'
);

export function validateProfileFile(filePath = DEFAULT_PROFILE_PATH) {
  const raw = readFileSync(filePath, 'utf8');
  const parsed = JSON.parse(raw);
  return parseLinkedInProfile(parsed);
}

export function validateGeneratedProfileFile(filePath = DEFAULT_GENERATED_PATH) {
  const raw = readFileSync(filePath, 'utf8');
  const parsed = JSON.parse(raw);
  return parseMergedLinkedInProfile(parsed);
}

export function validateGeneratedBlueprintsFile(filePath = DEFAULT_GENERATED_BLUEPRINTS_PATH) {
  const raw = readFileSync(filePath, 'utf8');
  const parsed = JSON.parse(raw);
  return parseProfileProjectBlueprints(parsed);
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

export function validateProjectIntegrity(profile, label) {
  const issues = findProjectIntegrityIssues(profile);
  if (issues.hasIssues) {
    const scope = label ? ` in ${label}` : '';
    throw new Error(
      `Project integrity validation failed${scope} (${issues.totalCount}):\n${formatProjectIntegrityIssues(issues)}`
    );
  }
  return issues;
}

export function validateMergedProfile(
  syncedPath = DEFAULT_PROFILE_PATH,
  editorialPath = DEFAULT_EDITORIAL_PATH
) {
  const synced = validateProfileFile(syncedPath);
  const editorial = validateEditorialFile(editorialPath);
  validateOrphanedEditorialKeys(synced, editorial, basename(editorialPath));
  const merged = parseMergedLinkedInProfile(mergeProfileData(synced, editorial));
  validateProjectIntegrity(merged, basename(editorialPath));
  return merged;
}

function assertNoPersonalEmail(profile) {
  if ('email' in profile && profile.email !== null) {
    throw new Error('Merged profile must not contain a personal email address.');
  }
  if (profile.contactInfo?.email !== null && profile.contactInfo?.email !== undefined) {
    throw new Error('Merged profile must not contain a personal email address.');
  }
  const serialized = JSON.stringify(profile);
  if (PERSONAL_EMAIL_REGEX.test(serialized)) {
    throw new Error('Merged profile serialized output must not contain an email address.');
  }
}

function assertNoPersonalEmailInShellBundle(shellBundle) {
  for (const locale of ['en', 'es']) {
    assertNoPersonalEmail(shellBundle[locale]);
  }
  const serialized = JSON.stringify(shellBundle);
  if (PERSONAL_EMAIL_REGEX.test(serialized)) {
    throw new Error('Profile shell serialized output must not contain an email address.');
  }
}

function assertNoPersonalEmailInBlueprints(blueprints) {
  const serialized = JSON.stringify(blueprints);
  if (PERSONAL_EMAIL_REGEX.test(serialized)) {
    throw new Error('Profile blueprints serialized output must not contain an email address.');
  }
}

export function splitProfileBlueprints(mergedProfile) {
  const blueprints = {};
  const coreProjects = (mergedProfile.projects ?? []).map((project) => {
    const coreProject = { ...project };
    const blueprint = {};
    for (const key of PROJECT_BLUEPRINT_KEYS) {
      if (coreProject[key] !== undefined) {
        blueprint[key] = coreProject[key];
        delete coreProject[key];
      }
    }
    if (Object.keys(blueprint).length > 0) {
      blueprints[project.id] = blueprint;
    }
    return coreProject;
  });

  const coreProfile = parseMergedLinkedInProfile({
    ...mergedProfile,
    projects: coreProjects,
  });
  const validatedBlueprints = parseProfileProjectBlueprints(blueprints);

  assertNoPersonalEmail(coreProfile);
  assertNoPersonalEmailInBlueprints(validatedBlueprints);

  return {
    coreProfile,
    blueprints: validatedBlueprints,
  };
}

export function validateBilingualBlueprintParity(enBlueprints, esBlueprints) {
  const enIds = Object.keys(enBlueprints).sort();
  const esIds = Object.keys(esBlueprints).sort();
  if (enIds.join(',') !== esIds.join(',')) {
    throw new Error(
      `Bilingual blueprint project ID mismatch: EN=[${enIds.join(', ')}] vs ES=[${esIds.join(', ')}]`
    );
  }

  for (const projectId of enIds) {
    const enBp = enBlueprints[projectId];
    const esBp = esBlueprints[projectId];
    const enKeys = Object.keys(enBp).sort();
    const esKeys = Object.keys(esBp).sort();
    if (enKeys.join(',') !== esKeys.join(',')) {
      throw new Error(
        `Bilingual blueprint field mismatch for "${projectId}": EN=[${enKeys.join(', ')}] vs ES=[${esKeys.join(', ')}]`
      );
    }

    const enLayerIds = (enBp.layers ?? []).map((layer) => layer.id);
    const esLayerIds = (esBp.layers ?? []).map((layer) => layer.id);
    if (enLayerIds.join(',') !== esLayerIds.join(',')) {
      throw new Error(
        `Bilingual blueprint layer ID mismatch for "${projectId}": EN=[${enLayerIds.join(', ')}] vs ES=[${esLayerIds.join(', ')}]`
      );
    }

    const enDecisionIds = (enBp.decisions ?? []).map((decision) => decision.id);
    const esDecisionIds = (esBp.decisions ?? []).map((decision) => decision.id);
    if (enDecisionIds.join(',') !== esDecisionIds.join(',')) {
      throw new Error(
        `Bilingual blueprint decision ID mismatch for "${projectId}": EN=[${enDecisionIds.join(', ')}] vs ES=[${esDecisionIds.join(', ')}]`
      );
    }

    const enArtifactCount = (enBp.artifacts ?? []).length;
    const esArtifactCount = (esBp.artifacts ?? []).length;
    if (enArtifactCount !== esArtifactCount) {
      throw new Error(
        `Bilingual blueprint artifact count mismatch for "${projectId}": EN=${enArtifactCount} vs ES=${esArtifactCount}`
      );
    }
  }
}

function resolveBlueprintsOutputPath(outputPath, blueprintsOutputPath) {
  if (blueprintsOutputPath !== undefined) {
    return blueprintsOutputPath;
  }
  if (outputPath === DEFAULT_GENERATED_PATH) {
    return DEFAULT_GENERATED_BLUEPRINTS_PATH;
  }
  if (outputPath === DEFAULT_GENERATED_ES_PATH) {
    return DEFAULT_GENERATED_BLUEPRINTS_ES_PATH;
  }
  const file = basename(outputPath);
  const derivedName = file.includes('.generated.')
    ? file.replace('.generated.', '.blueprints.generated.')
    : `${file}.blueprints.json`;
  return join(dirname(outputPath), derivedName);
}

export function deriveProfileShell(profile) {
  const experience = Array.isArray(profile.experience) ? profile.experience : [];
  const experienceYears = experience
    .map((exp) => parseValidUtcYear(exp.startDate))
    .filter((year) => year !== null);
  const careerStartYear = experienceYears.length > 0 ? Math.min(...experienceYears) : null;

  const architectYears = experience
    .filter((exp) => isArchitectRoleTitle(exp.title))
    .map((exp) => parseValidUtcYear(exp.startDate))
    .filter((year) => year !== null);
  const architectSince = architectYears.length > 0 ? Math.min(...architectYears) : null;

  const projects = Array.isArray(profile.projects) ? profile.projects : [];
  const featuredProjectItems = projects.filter((proj) => isFeaturedProject(proj));
  const featuredProjects = featuredProjectItems
    .map((proj) => (typeof proj.name === 'string' ? proj.name.trim() : ''))
    .filter(Boolean);
  const featuredProjectsCount = featuredProjectItems.length;

  const featuredSkills =
    Array.isArray(profile.featuredSkills) && profile.featuredSkills.length > 0
      ? profile.featuredSkills
      : (profile.skills ?? [])
          .filter((skill) => skill.expert)
          .slice(0, 6)
          .map((skill) => skill.name);

  return {
    firstName: profile.firstName,
    lastName: profile.lastName,
    fullName: profile.fullName,
    headline: profile.headline ?? null,
    valueProposition: profile.valueProposition ?? null,
    locationDisplay: profile.locationDisplay ?? null,
    location: profile.location,
    linkedInUrl: profile.linkedInUrl ?? null,
    featuredSkills,
    contactInfo: profile.contactInfo,
    careerStartYear,
    architectSince,
    featuredProjects,
    featuredProjectsCount,
  };
}

export function deriveProfileShellBundle(enProfile, esProfile) {
  const bundle = parseProfileShellBundle({
    en: deriveProfileShell(enProfile),
    es: deriveProfileShell(esProfile),
  });
  assertNoPersonalEmailInShellBundle(bundle);
  return bundle;
}

export function buildGeneratedProfile({
  syncedPath = DEFAULT_PROFILE_PATH,
  editorialPath = DEFAULT_EDITORIAL_PATH,
  outputPath = DEFAULT_GENERATED_PATH,
  blueprintsOutputPath,
} = {}) {
  validateProfileFile(syncedPath);
  const mergedProfile = validateMergedProfile(syncedPath, editorialPath);
  assertNoPersonalEmail(mergedProfile);
  const { coreProfile, blueprints } = splitProfileBlueprints(mergedProfile);

  const serializedCore = `${JSON.stringify(coreProfile, null, 2)}\n`;
  const existingCore = existsSync(outputPath) ? readFileSync(outputPath, 'utf8') : null;
  if (existingCore !== serializedCore) {
    mkdirSync(dirname(outputPath), { recursive: true });
    writeFileSync(outputPath, serializedCore, 'utf8');
  }

  const resolvedBlueprintsPath = resolveBlueprintsOutputPath(outputPath, blueprintsOutputPath);
  if (resolvedBlueprintsPath) {
    const serializedBlueprints = `${JSON.stringify(blueprints, null, 2)}\n`;
    const existingBlueprints = existsSync(resolvedBlueprintsPath)
      ? readFileSync(resolvedBlueprintsPath, 'utf8')
      : null;
    if (existingBlueprints !== serializedBlueprints) {
      mkdirSync(dirname(resolvedBlueprintsPath), { recursive: true });
      writeFileSync(resolvedBlueprintsPath, serializedBlueprints, 'utf8');
    }
  }

  return mergedProfile;
}

export function buildGeneratedProfileShell({
  syncedPath = DEFAULT_PROFILE_PATH,
  editorialPath = DEFAULT_EDITORIAL_PATH,
  editorialEsPath = DEFAULT_EDITORIAL_ES_PATH,
  outputPath = DEFAULT_GENERATED_SHELL_PATH,
  enProfile,
  esProfile,
} = {}) {
  const resolvedEn = enProfile ?? validateMergedProfile(syncedPath, editorialPath);
  const resolvedEs = esProfile ?? validateMergedProfile(syncedPath, editorialEsPath);
  assertNoPersonalEmail(resolvedEn);
  assertNoPersonalEmail(resolvedEs);

  const shellBundle = deriveProfileShellBundle(resolvedEn, resolvedEs);
  const serialized = `${JSON.stringify(shellBundle)}\n`;
  const existing = existsSync(outputPath) ? readFileSync(outputPath, 'utf8') : null;
  if (existing !== serialized) {
    mkdirSync(dirname(outputPath), { recursive: true });
    writeFileSync(outputPath, serialized, 'utf8');
  }

  return shellBundle;
}

export function checkGeneratedProfile({
  syncedPath = DEFAULT_PROFILE_PATH,
  editorialPath = DEFAULT_EDITORIAL_PATH,
  outputPath = DEFAULT_GENERATED_PATH,
  blueprintsOutputPath,
} = {}) {
  validateProfileFile(syncedPath);
  const expectedProfile = validateMergedProfile(syncedPath, editorialPath);
  assertNoPersonalEmail(expectedProfile);
  const { coreProfile, blueprints } = splitProfileBlueprints(expectedProfile);

  if (!existsSync(outputPath)) {
    throw new Error(
      `Generated profile is missing at ${outputPath}. Run "pnpm run build:profile" to generate it.`
    );
  }

  const actualRaw = readFileSync(outputPath, 'utf8');
  const expectedRaw = `${JSON.stringify(coreProfile, null, 2)}\n`;
  if (actualRaw !== expectedRaw) {
    throw new Error(
      `Generated profile at ${outputPath} is out of date. Run "pnpm run build:profile" to regenerate it.`
    );
  }

  const resolvedBlueprintsPath = resolveBlueprintsOutputPath(outputPath, blueprintsOutputPath);
  if (resolvedBlueprintsPath) {
    if (!existsSync(resolvedBlueprintsPath)) {
      throw new Error(
        `Generated profile blueprints are missing at ${resolvedBlueprintsPath}. Run "pnpm run build:profile" to generate them.`
      );
    }

    const actualBlueprintsRaw = readFileSync(resolvedBlueprintsPath, 'utf8');
    const expectedBlueprintsRaw = `${JSON.stringify(blueprints, null, 2)}\n`;
    if (actualBlueprintsRaw !== expectedBlueprintsRaw) {
      throw new Error(
        `Generated profile blueprints at ${resolvedBlueprintsPath} are out of date. Run "pnpm run build:profile" to regenerate them.`
      );
    }
  }

  return expectedProfile;
}

export function checkGeneratedProfileShell({
  syncedPath = DEFAULT_PROFILE_PATH,
  editorialPath = DEFAULT_EDITORIAL_PATH,
  editorialEsPath = DEFAULT_EDITORIAL_ES_PATH,
  outputPath = DEFAULT_GENERATED_SHELL_PATH,
  enProfile,
  esProfile,
} = {}) {
  const resolvedEn = enProfile ?? validateMergedProfile(syncedPath, editorialPath);
  const resolvedEs = esProfile ?? validateMergedProfile(syncedPath, editorialEsPath);
  assertNoPersonalEmail(resolvedEn);
  assertNoPersonalEmail(resolvedEs);

  const expectedBundle = deriveProfileShellBundle(resolvedEn, resolvedEs);

  if (!existsSync(outputPath)) {
    throw new Error(
      `Generated profile shell is missing at ${outputPath}. Run "pnpm run build:profile" to generate it.`
    );
  }

  const actualRaw = readFileSync(outputPath, 'utf8');
  const expectedRaw = `${JSON.stringify(expectedBundle)}\n`;
  if (actualRaw !== expectedRaw) {
    throw new Error(
      `Generated profile shell at ${outputPath} is out of date. Run "pnpm run build:profile" to regenerate it.`
    );
  }

  return expectedBundle;
}

export function main(args = process.argv.slice(2)) {
  if (args.includes('--write')) {
    const mergedProfile = buildGeneratedProfile();
    const mergedEsProfile = buildGeneratedProfile({
      syncedPath: DEFAULT_PROFILE_PATH,
      editorialPath: DEFAULT_EDITORIAL_ES_PATH,
      outputPath: DEFAULT_GENERATED_ES_PATH,
      blueprintsOutputPath: DEFAULT_GENERATED_BLUEPRINTS_ES_PATH,
    });
    const { blueprints: enBlueprints } = splitProfileBlueprints(mergedProfile);
    const { blueprints: esBlueprints } = splitProfileBlueprints(mergedEsProfile);
    validateBilingualBlueprintParity(enBlueprints, esBlueprints);
    buildGeneratedProfileShell({
      enProfile: mergedProfile,
      esProfile: mergedEsProfile,
      outputPath: DEFAULT_GENERATED_SHELL_PATH,
    });
    console.log(
      `Generated validated profile artifacts: ${DEFAULT_GENERATED_PATH}, ${DEFAULT_GENERATED_ES_PATH}, ${DEFAULT_GENERATED_BLUEPRINTS_PATH}, ${DEFAULT_GENERATED_BLUEPRINTS_ES_PATH}, ${DEFAULT_GENERATED_SHELL_PATH} (${mergedProfile.fullName} / ${mergedEsProfile.fullName})`
    );
    return mergedProfile;
  }

  if (args.includes('--check')) {
    const mergedProfile = checkGeneratedProfile();
    const mergedEsProfile = checkGeneratedProfile({
      syncedPath: DEFAULT_PROFILE_PATH,
      editorialPath: DEFAULT_EDITORIAL_ES_PATH,
      outputPath: DEFAULT_GENERATED_ES_PATH,
      blueprintsOutputPath: DEFAULT_GENERATED_BLUEPRINTS_ES_PATH,
    });
    const { blueprints: enBlueprints } = splitProfileBlueprints(mergedProfile);
    const { blueprints: esBlueprints } = splitProfileBlueprints(mergedEsProfile);
    validateBilingualBlueprintParity(enBlueprints, esBlueprints);
    checkGeneratedProfileShell({
      enProfile: mergedProfile,
      esProfile: mergedEsProfile,
      outputPath: DEFAULT_GENERATED_SHELL_PATH,
    });
    console.log(
      `Generated profile artifacts are up to date: ${DEFAULT_GENERATED_PATH}, ${DEFAULT_GENERATED_ES_PATH}, ${DEFAULT_GENERATED_BLUEPRINTS_PATH}, ${DEFAULT_GENERATED_BLUEPRINTS_ES_PATH}, ${DEFAULT_GENERATED_SHELL_PATH} (${mergedProfile.fullName})`
    );
    return mergedProfile;
  }

  if (args[0] && !args[0].startsWith('--')) {
    const targetPath = resolve(args[0]);
    const targetName = basename(targetPath);
    if (targetName.includes('.blueprints.generated.')) {
      const blueprints = validateGeneratedBlueprintsFile(targetPath);
      assertNoPersonalEmailInBlueprints(blueprints);
      console.log(
        `Profile blueprints schema validation passed: ${targetPath} (${Object.keys(blueprints).length} projects)`
      );
      return blueprints;
    }
    const profile = targetName.includes('.generated.')
      ? validateGeneratedProfileFile(targetPath)
      : validateProfileFile(targetPath);
    console.log(`Profile schema validation passed: ${targetPath} (${profile.fullName})`);
    return profile;
  }

  const mergedProfile = validateMergedProfile(DEFAULT_PROFILE_PATH, DEFAULT_EDITORIAL_PATH);
  assertNoPersonalEmail(mergedProfile);
  const { blueprints: enBlueprints } = splitProfileBlueprints(mergedProfile);
  const mergedEsProfile = validateMergedProfile(DEFAULT_PROFILE_PATH, DEFAULT_EDITORIAL_ES_PATH);
  assertNoPersonalEmail(mergedEsProfile);
  const { blueprints: esBlueprints } = splitProfileBlueprints(mergedEsProfile);
  validateBilingualBlueprintParity(enBlueprints, esBlueprints);
  deriveProfileShellBundle(mergedProfile, mergedEsProfile);
  console.log(
    `Profile schema validation passed (synced + merged EN/ES editorial + blueprints + shell): ${DEFAULT_PROFILE_PATH} (${mergedProfile.fullName})`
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

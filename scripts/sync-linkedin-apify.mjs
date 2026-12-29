#!/usr/bin/env node

/**
 * Syncs LinkedIn public profile data via Apify into src/assets/data/profile.json.
 * Enforces strict payload validation, identity checks, live vs. fallback telemetry,
 * freshness evaluation, and structured status reporting.
 *
 * Usage:
 *   APIFY_TOKEN=apify_api_xxx pnpm run sync:linkedin
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseLinkedInProfile } from '../src/app/core/schemas/profile.schema.ts';
import {
  DEFAULT_MAX_PROFILE_AGE_DAYS,
  evaluateProfileFreshness,
  formatSyncSummary,
  mapApifyProfile as mapApifyProfileCore,
  normalizeCertifications as normalizeCertificationsCore,
  normalizeEducation as normalizeEducationCore,
  normalizeExperience as normalizeExperienceCore,
  normalizeHonors as normalizeHonorsCore,
  normalizeProjects as normalizeProjectsCore,
  normalizeSkills as normalizeSkillsCore,
  processApifySync,
  sanitizeDiagnosticText,
  sanitizeSecret,
  TRACKED_FIELDS,
} from './linkedin-sync-core.mjs';

export function normalizeExperience(rawList, fallback) {
  return normalizeExperienceCore(rawList, fallback).value;
}
export function normalizeEducation(rawList, fallback) {
  return normalizeEducationCore(rawList, fallback).value;
}
export function normalizeSkills(rawList, fallback) {
  return normalizeSkillsCore(rawList, fallback).value;
}
export function normalizeCertifications(rawList, fallback) {
  return normalizeCertificationsCore(rawList, fallback).value;
}
export function normalizeProjects(rawList, fallback) {
  return normalizeProjectsCore(rawList, fallback).value;
}
export function normalizeHonors(rawList, fallback) {
  return normalizeHonorsCore(rawList, fallback).value;
}
export { formatSyncSummary, processApifySync };

export function mapApifyProfile(raw, existing, options = {}) {
  return parseLinkedInProfile(mapApifyProfileCore(raw, existing, options).profile);
}

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const DEFAULT_PROFILE_PATH = join(__dirname, '..', 'src', 'assets', 'data', 'profile.synced.json');
const DEFAULT_EDITORIAL_PATH = join(
  __dirname,
  '..',
  'src',
  'assets',
  'data',
  'profile.editorial.json'
);
const DEFAULT_EDITORIAL_ES_PATH = join(
  __dirname,
  '..',
  'src',
  'assets',
  'data',
  'profile.editorial.es.json'
);
const DEFAULT_ACTOR_ID = 'dev_fusion~linkedin-profile-scraper';

function parseMaxAgeDays(rawValue) {
  if (!rawValue) return DEFAULT_MAX_PROFILE_AGE_DAYS;
  const parsed = Number.parseInt(String(rawValue).trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_PROFILE_AGE_DAYS;
}

function writeReportIfConfigured(reportPath, report) {
  if (!reportPath) return;
  mkdirSync(dirname(reportPath), { recursive: true });
  const serializable = {
    ok: report.ok,
    status: report.status,
    hasChanges: report.hasChanges,
    changedFields: report.changedFields,
    matchedHandle: report.matchedHandle,
    telemetry: report.telemetry,
    freshness: report.freshness,
    verifiedAt: report.verifiedAt,
    orphanedEditorialKeys: report.orphanedEditorialKeys ?? null,
    errors: report.errors,
    pullRequestOpened: Boolean(report.pullRequestOpened),
    pullRequestNumber: report.pullRequestNumber ?? null,
    alertAction: report.alertAction ?? null,
  };
  writeFileSync(reportPath, `${JSON.stringify(serializable, null, 2)}\n`, 'utf8');
}

function buildErrorReport({ status, existing, maxAgeDays, errors }) {
  return {
    ok: false,
    status,
    profile: null,
    hasChanges: false,
    changedFields: [],
    matchedHandle: null,
    telemetry: {
      liveFields: [],
      fallbackFields: [...TRACKED_FIELDS],
      liveCount: 0,
      fallbackCount: TRACKED_FIELDS.length,
      totalTrackedFields: TRACKED_FIELDS.length,
    },
    freshness: evaluateProfileFreshness(existing, { maxAgeDays }),
    verifiedAt: null,
    orphanedEditorialKeys: {
      experienceEnrichments: [],
      educationEnrichments: [],
      certificationEnrichments: [],
      projectEnrichments: [],
      languageEnrichments: [],
      skills: [],
      byLocale: {},
      totalCount: 0,
      hasOrphans: false,
    },
    errors,
    pullRequestOpened: false,
    pullRequestNumber: null,
  };
}

async function fetchApifyDatasetItems({ actorId, token, profileUrl, payloadFile }) {
  if (payloadFile) {
    const rawText = readFileSync(payloadFile, 'utf8');
    return JSON.parse(rawText);
  }

  const endpoint = `https://api.apify.com/v2/acts/${encodeURIComponent(actorId)}/run-sync-get-dataset-items`;
  console.log(`Running Apify actor "${actorId}" for ${profileUrl}...`);

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ profileUrls: [profileUrl] }),
  });

  if (!response.ok) {
    const rawErrorText = await response.text();
    const safeErrorText = sanitizeDiagnosticText(sanitizeSecret(rawErrorText, token));
    throw new Error(
      `Apify API error (${response.status}): ${safeErrorText || 'Empty error response'}`
    );
  }

  return response.json();
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const profilePath = process.env.PROFILE_PATH?.trim() || DEFAULT_PROFILE_PATH;
  const editorialPath = process.env.EDITORIAL_PATH?.trim() || DEFAULT_EDITORIAL_PATH;
  const editorialEsPath = process.env.EDITORIAL_ES_PATH?.trim() || DEFAULT_EDITORIAL_ES_PATH;
  const reportPath = process.env.SYNC_REPORT_PATH?.trim() || null;
  const maxAgeDays = parseMaxAgeDays(process.env.PROFILE_MAX_AGE_DAYS);
  const existing = JSON.parse(readFileSync(profilePath, 'utf8'));
  const editorial = existsSync(editorialPath)
    ? JSON.parse(readFileSync(editorialPath, 'utf8'))
    : null;
  const editorialEs = existsSync(editorialEsPath)
    ? JSON.parse(readFileSync(editorialEsPath, 'utf8'))
    : null;

  if (args.has('--report-missing-credentials')) {
    const report = buildErrorReport({
      status: 'missing-credentials',
      existing,
      maxAgeDays,
      errors: [
        'Missing APIFY_TOKEN secret. Configure APIFY_TOKEN in repository secrets to enable LinkedIn profile sync.',
      ],
    });
    writeReportIfConfigured(reportPath, report);
    console.error(formatSyncSummary(report));
    process.exit(1);
  }

  const token = process.env.APIFY_TOKEN?.trim();
  const payloadFile = process.env.APIFY_PAYLOAD_FILE?.trim() || null;

  if (!token && !payloadFile) {
    const report = buildErrorReport({
      status: 'missing-credentials',
      existing,
      maxAgeDays,
      errors: ['Missing APIFY_TOKEN environment variable.'],
    });
    writeReportIfConfigured(reportPath, report);
    console.error(formatSyncSummary(report));
    process.exit(1);
  }

  const actorId = process.env.APIFY_ACTOR_ID?.trim() || DEFAULT_ACTOR_ID;
  const profileUrl = process.env.LINKEDIN_PROFILE_URL?.trim() || existing.linkedInUrl;

  if (!profileUrl) {
    const report = buildErrorReport({
      status: 'configuration-error',
      existing,
      maxAgeDays,
      errors: ['Missing LINKEDIN_PROFILE_URL and existing linkedInUrl in profile.json.'],
    });
    writeReportIfConfigured(reportPath, report);
    console.error(formatSyncSummary(report));
    process.exit(1);
  }

  let items;
  try {
    items = await fetchApifyDatasetItems({ actorId, token, profileUrl, payloadFile });
  } catch (err) {
    const safeMessage =
      sanitizeDiagnosticText(
        sanitizeSecret(err instanceof Error ? err.message : String(err), token)
      ) || 'Apify fetch failed';
    const report = buildErrorReport({
      status: 'fetch-failed',
      existing,
      maxAgeDays,
      errors: [safeMessage],
    });
    writeReportIfConfigured(reportPath, report);
    console.error(formatSyncSummary(report));
    process.exit(1);
  }

  const result = processApifySync(items, existing, {
    maxAgeDays,
    expectedProfileUrl: profileUrl,
    editorial,
    editorialEs,
  });

  if (Array.isArray(result.errors) && result.errors.length > 0) {
    result.errors = result.errors
      .map((err) => sanitizeDiagnosticText(sanitizeSecret(err, token)))
      .filter(Boolean);
  }

  if (!result.ok) {
    writeReportIfConfigured(reportPath, result);
    console.error(formatSyncSummary(result));
    process.exit(1);
  }

  if (result.hasChanges) {
    let validated;
    try {
      validated = parseLinkedInProfile(result.profile);
    } catch (err) {
      const safeMessage =
        sanitizeDiagnosticText(
          sanitizeSecret(err instanceof Error ? err.message : String(err), token)
        ) || 'Mapped LinkedIn profile failed schema validation.';
      const report = {
        ...result,
        ok: false,
        status: 'validation-failed',
        profile: null,
        hasChanges: false,
        changedFields: [],
        freshness: evaluateProfileFreshness(existing, { maxAgeDays }),
        verifiedAt: null,
        errors: [safeMessage],
        pullRequestOpened: false,
        pullRequestNumber: null,
      };
      writeReportIfConfigured(reportPath, report);
      console.error(formatSyncSummary(report));
      process.exit(1);
    }
    writeFileSync(profilePath, `${JSON.stringify(validated, null, 2)}\n`, 'utf8');
    console.log(`Updated ${profilePath} successfully.`);
  } else {
    console.log(
      `Verified live LinkedIn profile (${result.matchedHandle}) with no changes. Skipping profile.json write.`
    );
  }

  writeReportIfConfigured(reportPath, result);
  console.log(formatSyncSummary(result));
}

const isMainModule = process.argv[1] && resolve(process.argv[1]) === __filename;
if (isMainModule) {
  main().catch((err) => {
    const safeMessage = sanitizeDiagnosticText(
      sanitizeSecret(err instanceof Error ? err.message : String(err), process.env.APIFY_TOKEN)
    );
    console.error('LinkedIn sync failed:', safeMessage);
    process.exit(1);
  });
}

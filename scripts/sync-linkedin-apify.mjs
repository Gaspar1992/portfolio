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
  isProviderPlanBlockedError,
  mapApifyProfile as mapApifyProfileCore,
  normalizeCertifications as normalizeCertificationsCore,
  normalizeEducation as normalizeEducationCore,
  normalizeExperience as normalizeExperienceCore,
  normalizeHonors as normalizeHonorsCore,
  normalizeProjects as normalizeProjectsCore,
  normalizeSkills as normalizeSkillsCore,
  processApifySync,
  processProviderSync,
  sanitizeDiagnosticText,
  TRACKED_FIELDS,
} from './linkedin-sync-core.mjs';
import {
  DEFAULT_ACTOR_ID,
  normalizeProviderName,
  redactSecrets,
  resolveSyncProvider,
  SUPPORTED_SYNC_PROVIDERS,
} from './linkedin-sync-providers.mjs';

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
export { formatSyncSummary, processApifySync, processProviderSync, resolveSyncProvider };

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
    provider: report.provider ?? 'apify',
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

function buildErrorReport({ status, provider = 'apify', existing, maxAgeDays, errors }) {
  return {
    ok: false,
    status,
    provider,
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

function sanitizeErrors(errors, secrets) {
  if (!Array.isArray(errors)) return [];
  return errors.map((err) => sanitizeDiagnosticText(redactSecrets(err, secrets))).filter(Boolean);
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

  const providerName = normalizeProviderName(process.env.LINKEDIN_SYNC_PROVIDER);
  const provider = resolveSyncProvider(providerName);

  if (args.has('--report-missing-credentials')) {
    const missingMessage =
      providerName === 'http-json'
        ? 'Missing LINKEDIN_PROVIDER_URL configuration for http-json provider.'
        : providerName === 'linkedin-export' || providerName === 'json-payload'
          ? `Missing fallback payload input for ${providerName} provider.`
          : 'Missing APIFY_TOKEN secret. Configure APIFY_TOKEN in repository secrets to enable LinkedIn profile sync.';
    const report = buildErrorReport({
      status: 'missing-credentials',
      provider: providerName,
      existing,
      maxAgeDays,
      errors: [missingMessage],
    });
    writeReportIfConfigured(reportPath, report);
    console.error(formatSyncSummary(report));
    process.exit(1);
  }

  if (!provider) {
    const report = buildErrorReport({
      status: 'configuration-error',
      provider: providerName,
      existing,
      maxAgeDays,
      errors: [
        `Unsupported LINKEDIN_SYNC_PROVIDER "${providerName}". Supported providers: ${SUPPORTED_SYNC_PROVIDERS.join(', ')}.`,
      ],
    });
    writeReportIfConfigured(reportPath, report);
    console.error(formatSyncSummary(report));
    process.exit(1);
  }

  const secrets = provider.getSecrets(process.env);
  const configValidation = provider.validateConfig({ env: process.env });
  if (!configValidation.ok) {
    const report = buildErrorReport({
      status: configValidation.status ?? 'configuration-error',
      provider: provider.id,
      existing,
      maxAgeDays,
      errors: sanitizeErrors(
        configValidation.errors ?? ['Invalid provider configuration.'],
        secrets
      ),
    });
    writeReportIfConfigured(reportPath, report);
    console.error(formatSyncSummary(report));
    process.exit(1);
  }

  const profileUrl = process.env.LINKEDIN_PROFILE_URL?.trim() || existing.linkedInUrl;

  if (!profileUrl) {
    const report = buildErrorReport({
      status: 'configuration-error',
      provider: provider.id,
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
    items = await provider.fetchPayload({
      env: process.env,
      profileUrl,
      existing,
      defaultActorId: DEFAULT_ACTOR_ID,
    });
  } catch (err) {
    const rawMessage = err instanceof Error ? err.message : String(err);
    const safeMessage =
      sanitizeDiagnosticText(redactSecrets(rawMessage, secrets)) ||
      `${provider.displayName} fetch failed`;
    const explicitStatus =
      err && typeof err === 'object' && typeof err.syncStatus === 'string' ? err.syncStatus : null;
    const status =
      explicitStatus ??
      (isProviderPlanBlockedError(safeMessage) ? 'provider-plan-blocked' : 'fetch-failed');
    const report = buildErrorReport({
      status,
      provider: provider.id,
      existing,
      maxAgeDays,
      errors: [safeMessage],
    });
    writeReportIfConfigured(reportPath, report);
    console.error(formatSyncSummary(report));
    process.exit(1);
  }

  const result = processProviderSync(items, existing, {
    maxAgeDays,
    expectedProfileUrl: profileUrl,
    provider: provider.id,
    providerLabel: provider.displayName,
    metaSource: provider.metaSource,
    metaNote: provider.metaNote,
    editorial,
    editorialEs,
  });

  if (Array.isArray(result.errors) && result.errors.length > 0) {
    result.errors = sanitizeErrors(result.errors, secrets);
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
          redactSecrets(err instanceof Error ? err.message : String(err), secrets)
        ) || 'Mapped LinkedIn profile failed schema validation.';
      const report = {
        ...result,
        ok: false,
        status: 'validation-failed',
        provider: provider.id,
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
    console.log(`Updated ${profilePath} successfully via ${provider.displayName}.`);
  } else {
    console.log(
      `Verified live LinkedIn profile (${result.matchedHandle}) via ${provider.displayName} with no changes. Skipping profile.json write.`
    );
  }

  writeReportIfConfigured(reportPath, result);
  console.log(formatSyncSummary(result));
}

const isMainModule = process.argv[1] && resolve(process.argv[1]) === __filename;
if (isMainModule) {
  main().catch((err) => {
    const safeMessage = sanitizeDiagnosticText(
      redactSecrets(err instanceof Error ? err.message : String(err), [
        process.env.APIFY_TOKEN,
        process.env.LINKEDIN_PROVIDER_TOKEN,
      ])
    );
    console.error('LinkedIn sync failed:', safeMessage);
    process.exit(1);
  });
}

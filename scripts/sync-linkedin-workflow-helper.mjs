#!/usr/bin/env node

/**
 * GitHub Actions helper for the LinkedIn sync workflow.
 * - Evaluates final workflow status + profile freshness
 * - Opens, updates, or closes the single idempotent alert issue via `gh`
 * - Writes the plain-text status summary to stdout and $GITHUB_STEP_SUMMARY
 */

import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ALERT_ISSUE_MARKER,
  ALERT_ISSUE_TITLE,
  DEFAULT_MAX_PROFILE_AGE_DAYS,
  evaluateProfileFreshness,
  formatAlertIssueBody,
  formatSyncSummary,
  TRACKED_FIELDS,
  wrapInCodeFence,
} from './linkedin-sync-core.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DEFAULT_PROFILE_PATH = join(__dirname, '..', 'src', 'assets', 'data', 'profile.synced.json');

function parseMaxAgeDays(rawValue) {
  if (!rawValue) return DEFAULT_MAX_PROFILE_AGE_DAYS;
  const parsed = Number.parseInt(String(rawValue).trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_PROFILE_AGE_DAYS;
}

function writeReport(reportPath, report) {
  if (!reportPath) return;
  mkdirSync(dirname(reportPath), { recursive: true });
  writeFileSync(reportPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
}

function buildErrorReport({ status, profile, maxAgeDays, errors }) {
  return {
    ok: false,
    status,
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
    freshness: evaluateProfileFreshness(profile, { maxAgeDays }),
    verifiedAt: null,
    errors,
    pullRequestOpened: false,
    pullRequestNumber: null,
    alertAction: null,
  };
}

function loadOrBuildReport() {
  const reportPath = process.env.SYNC_REPORT_PATH?.trim();
  const profilePath = process.env.PROFILE_PATH?.trim() || DEFAULT_PROFILE_PATH;
  const maxAgeDays = parseMaxAgeDays(process.env.PROFILE_MAX_AGE_DAYS);

  if (reportPath && existsSync(reportPath)) {
    return JSON.parse(readFileSync(reportPath, 'utf8'));
  }

  const profile = JSON.parse(readFileSync(profilePath, 'utf8'));
  return buildErrorReport({
    status: 'workflow-failed',
    profile,
    maxAgeDays,
    errors: ['Sync step did not produce a report before workflow termination.'],
  });
}

function runGh(args) {
  return execFileSync('gh', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim();
}

function findExistingAlertIssue() {
  const rawJson = runGh([
    'issue',
    'list',
    '--state',
    'open',
    '--limit',
    '50',
    '--json',
    'number,title,body',
  ]);
  const issues = JSON.parse(rawJson || '[]');
  return (
    issues.find(
      (issue) =>
        issue.title === ALERT_ISSUE_TITLE ||
        (typeof issue.body === 'string' && issue.body.includes(ALERT_ISSUE_MARKER))
    ) ?? null
  );
}

function manageAlertIssue(report, { shouldAlert, runUrl }) {
  if (!process.env.GH_TOKEN) {
    return 'skipped (no GH_TOKEN)';
  }

  const existingIssue = findExistingAlertIssue();

  if (shouldAlert) {
    const body = formatAlertIssueBody(report, { runUrl });
    if (existingIssue) {
      runGh([
        'issue',
        'edit',
        String(existingIssue.number),
        '--title',
        ALERT_ISSUE_TITLE,
        '--body',
        body,
      ]);
      return `updated (#${existingIssue.number})`;
    }

    const createdUrl = runGh(['issue', 'create', '--title', ALERT_ISSUE_TITLE, '--body', body]);
    const match = createdUrl.match(/\/issues\/(\d+)/);
    return match ? `created (#${match[1]})` : 'created';
  }

  if (existingIssue) {
    const resolvedComment = [
      'LinkedIn profile sync completed successfully and profile freshness is within the configured threshold.',
      runUrl ? `Resolved in workflow run: ${runUrl}` : '',
    ]
      .filter(Boolean)
      .join('\n');
    runGh(['issue', 'close', String(existingIssue.number), '--comment', resolvedComment]);
    return `closed (#${existingIssue.number})`;
  }

  return 'none';
}

function main() {
  const args = new Set(process.argv.slice(2));
  const reportPath = process.env.SYNC_REPORT_PATH?.trim() || null;

  if (args.has('--report-missing-credentials')) {
    const profilePath = process.env.PROFILE_PATH?.trim() || DEFAULT_PROFILE_PATH;
    const maxAgeDays = parseMaxAgeDays(process.env.PROFILE_MAX_AGE_DAYS);
    const profile = JSON.parse(readFileSync(profilePath, 'utf8'));
    const report = buildErrorReport({
      status: 'missing-credentials',
      profile,
      maxAgeDays,
      errors: [
        'Missing APIFY_TOKEN secret. Configure APIFY_TOKEN in repository secrets to enable LinkedIn profile sync.',
      ],
    });
    writeReport(reportPath, report);
    console.error(formatSyncSummary(report));
    process.exit(1);
  }

  const report = loadOrBuildReport();

  const verifyOutcome = process.env.VERIFY_OUTCOME?.trim() || '';
  const prOutcome = process.env.PR_OUTCOME?.trim() || '';
  const prOpened = process.env.PR_OPENED?.trim() === 'true';
  const prNumber = process.env.PR_NUMBER?.trim() || null;
  const runUrl =
    process.env.GITHUB_SERVER_URL && process.env.GITHUB_REPOSITORY && process.env.GITHUB_RUN_ID
      ? `${process.env.GITHUB_SERVER_URL}/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`
      : null;

  report.pullRequestOpened = prOpened;
  report.pullRequestNumber = prNumber;

  if (verifyOutcome === 'failure') {
    report.ok = false;
    report.status = 'verification-failed';
    report.errors = [
      ...(Array.isArray(report.errors) ? report.errors : []),
      'Lint, unit tests, or production build failed after updating profile.json.',
    ];
  }

  if (prOutcome === 'failure') {
    report.ok = false;
    report.status = 'pr-creation-failed';
    report.errors = [
      ...(Array.isArray(report.errors) ? report.errors : []),
      'Failed to push chore/sync-linkedin-profile or open/update Pull Request.',
    ];
  }

  const shouldAlert =
    !report.ok ||
    Boolean(report.freshness?.isStale) ||
    Boolean(report.orphanedEditorialKeys?.hasOrphans);

  try {
    report.alertAction = manageAlertIssue(report, { shouldAlert, runUrl });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    report.alertAction = `failed (${message})`;
    console.error('Failed to manage sync alert issue:', message);
  }

  writeReport(reportPath, report);

  const summary = formatSyncSummary(report);
  console.log(summary);

  const stepSummaryPath = process.env.GITHUB_STEP_SUMMARY?.trim();
  if (stepSummaryPath) {
    appendFileSync(stepSummaryPath, `${wrapInCodeFence(summary, 'text')}\n`, 'utf8');
  }
}

main();

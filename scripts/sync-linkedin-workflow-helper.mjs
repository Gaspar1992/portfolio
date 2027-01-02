#!/usr/bin/env node

/**
 * GitHub Actions helper for the LinkedIn sync workflow.
 * - Evaluates final workflow status + profile freshness
 * - Dispatches alerts via pluggable channels (GitHub Issues + optional webhook)
 * - Writes the plain-text status summary to stdout and $GITHUB_STEP_SUMMARY
 * - Fails loud (::error:: + exit code 1) when an alert is required and no channel delivers
 */

import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  ALERT_ISSUE_MARKER,
  ALERT_ISSUE_TITLE,
  DEFAULT_MAX_PROFILE_AGE_DAYS,
  evaluateProfileFreshness,
  formatAlertIssueBody,
  formatSyncSummary,
  sanitizeDiagnosticText,
  sanitizeSecret,
  TRACKED_FIELDS,
  wrapInCodeFence,
} from './linkedin-sync-core.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const DEFAULT_PROFILE_PATH = join(__dirname, '..', 'src', 'assets', 'data', 'profile.synced.json');

export const DEFAULT_WEBHOOK_TIMEOUT_MS = 10_000;
export const TRUSTED_ALERT_ISSUE_AUTHOR = 'app/github-actions';
const TRUSTED_ALERT_ISSUE_AUTHOR_LOGINS = new Set(['app/github-actions', 'github-actions[bot]']);
const DISABLED_ISSUES_PATTERN = /has disabled issues|issues are disabled/i;
const FALSY_TOGGLE_VALUES = new Set(['false', '0', 'no', 'off']);

export function isTrustedAlertIssueAuthor(issue) {
  const login = issue?.author?.login;
  return (
    typeof login === 'string' && TRUSTED_ALERT_ISSUE_AUTHOR_LOGINS.has(login.trim().toLowerCase())
  );
}

export function isGitHubIssuesAlertEnabled(rawValue = process.env.SYNC_ALERT_GITHUB_ISSUES) {
  if (rawValue === undefined || rawValue === null) return true;
  const normalized = String(rawValue).trim().toLowerCase();
  if (!normalized) return true;
  return !FALSY_TOGGLE_VALUES.has(normalized);
}

function collectSecrets(env = process.env) {
  const secrets = [];
  const ghToken = env.GH_TOKEN?.trim();
  if (ghToken) {
    secrets.push(ghToken);
  }
  const webhookUrl = env.SYNC_ALERT_WEBHOOK_URL?.trim();
  if (webhookUrl) {
    secrets.push(webhookUrl);
    try {
      const parsed = new URL(webhookUrl);
      if (parsed.href && parsed.href !== webhookUrl) {
        secrets.push(parsed.href);
      }
    } catch {
      // Ignore invalid URL while still redacting the raw value
    }
  }
  return secrets;
}

export function redactSecrets(text, secrets = []) {
  if (typeof text !== 'string') return '';
  let result = text;
  for (const secret of secrets) {
    result = sanitizeSecret(result, secret);
  }
  return result;
}

function extractErrorDetails(err) {
  if (!err) return '';
  if (typeof err === 'string') return err;
  const parts = [];
  const stderr =
    err.stderr instanceof Uint8Array
      ? Buffer.from(err.stderr).toString('utf8').trim()
      : typeof err.stderr === 'string'
        ? err.stderr.trim()
        : '';
  if (stderr) parts.push(stderr);
  const message = err instanceof Error ? err.message.trim() : String(err).trim();
  if (message && !parts.includes(message)) parts.push(message);
  const causeMessage =
    err.cause instanceof Error
      ? err.cause.message.trim()
      : typeof err.cause === 'string'
        ? err.cause.trim()
        : '';
  if (causeMessage && !parts.includes(causeMessage)) parts.push(causeMessage);
  return parts.join(' | ');
}

export function isGitHubIssuesDisabledError(err) {
  return DISABLED_ISSUES_PATTERN.test(extractErrorDetails(err));
}

function parseMaxAgeDays(rawValue) {
  if (!rawValue) return DEFAULT_MAX_PROFILE_AGE_DAYS;
  const parsed = Number.parseInt(String(rawValue).trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_MAX_PROFILE_AGE_DAYS;
}

function parseWebhookTimeoutMs(rawValue) {
  if (!rawValue) return DEFAULT_WEBHOOK_TIMEOUT_MS;
  const parsed = Number.parseInt(String(rawValue).trim(), 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : DEFAULT_WEBHOOK_TIMEOUT_MS;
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

export function findExistingAlertIssue(ghRunner = runGh) {
  const rawJson = ghRunner([
    'issue',
    'list',
    '--state',
    'open',
    '--author',
    TRUSTED_ALERT_ISSUE_AUTHOR,
    '--limit',
    '50',
    '--json',
    'number,title,body,author',
  ]);
  const issues = JSON.parse(rawJson || '[]');
  if (!Array.isArray(issues)) return null;
  return (
    issues.find(
      (issue) =>
        isTrustedAlertIssueAuthor(issue) &&
        (issue.title === ALERT_ISSUE_TITLE ||
          (typeof issue.body === 'string' && issue.body.includes(ALERT_ISSUE_MARKER)))
    ) ?? null
  );
}

export function manageAlertIssue(
  report,
  { shouldAlert, runUrl, ghRunner = runGh, env = process.env }
) {
  if (!isGitHubIssuesAlertEnabled(env.SYNC_ALERT_GITHUB_ISSUES)) {
    return 'disabled (SYNC_ALERT_GITHUB_ISSUES=false)';
  }

  if (!env.GH_TOKEN?.trim()) {
    return 'skipped (no GH_TOKEN)';
  }

  const existingIssue = findExistingAlertIssue(ghRunner);

  if (shouldAlert) {
    const body = formatAlertIssueBody(report, { runUrl });
    if (existingIssue) {
      ghRunner([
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

    const createdUrl = ghRunner(['issue', 'create', '--title', ALERT_ISSUE_TITLE, '--body', body]);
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
    ghRunner(['issue', 'close', String(existingIssue.number), '--comment', resolvedComment]);
    return `closed (#${existingIssue.number})`;
  }

  return 'none';
}

function runGitHubIssuesChannel(report, { shouldAlert, runUrl, ghRunner, env, secrets }) {
  if (!isGitHubIssuesAlertEnabled(env.SYNC_ALERT_GITHUB_ISSUES)) {
    return {
      channel: 'github-issues',
      delivered: false,
      status: 'disabled (SYNC_ALERT_GITHUB_ISSUES=false)',
    };
  }

  if (!env.GH_TOKEN?.trim()) {
    return {
      channel: 'github-issues',
      delivered: false,
      status: 'skipped (no GH_TOKEN)',
    };
  }

  try {
    const action = manageAlertIssue(report, { shouldAlert, runUrl, ghRunner, env });
    const delivered =
      Boolean(shouldAlert) && (action.startsWith('created') || action.startsWith('updated'));
    return {
      channel: 'github-issues',
      delivered,
      status: redactSecrets(action, secrets),
    };
  } catch (err) {
    if (isGitHubIssuesDisabledError(err)) {
      return {
        channel: 'github-issues',
        delivered: false,
        status: shouldAlert
          ? 'disabled (repository issues disabled)'
          : 'skipped (repository issues disabled)',
      };
    }

    const safeMessage = sanitizeDiagnosticText(redactSecrets(extractErrorDetails(err), secrets));
    console.error('Failed to manage sync alert issue:', safeMessage);
    return {
      channel: 'github-issues',
      delivered: false,
      status: `failed (${safeMessage || 'unknown error'})`,
    };
  }
}

export async function sendWebhookAlert(
  report,
  {
    shouldAlert,
    runUrl = null,
    webhookUrl,
    env = process.env,
    fetchImpl = globalThis.fetch,
    timeoutMs = DEFAULT_WEBHOOK_TIMEOUT_MS,
  } = {}
) {
  const rawUrl =
    typeof webhookUrl === 'string' ? webhookUrl.trim() : env.SYNC_ALERT_WEBHOOK_URL?.trim() || '';
  const secrets = collectSecrets({
    ...env,
    SYNC_ALERT_WEBHOOK_URL: rawUrl || env.SYNC_ALERT_WEBHOOK_URL,
  });

  if (!rawUrl) {
    return {
      channel: 'webhook',
      delivered: false,
      status: 'skipped (not configured)',
    };
  }

  if (!shouldAlert) {
    return {
      channel: 'webhook',
      delivered: false,
      status: 'skipped (no alert needed)',
    };
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    return {
      channel: 'webhook',
      delivered: false,
      status: 'failed (invalid webhook URL)',
    };
  }

  if (parsedUrl.protocol !== 'https:' && parsedUrl.protocol !== 'http:') {
    return {
      channel: 'webhook',
      delivered: false,
      status: 'failed (unsupported webhook protocol)',
    };
  }

  const payload = {
    event: 'linkedin-sync-alert',
    title: ALERT_ISSUE_TITLE,
    status: report.status ?? 'unknown',
    ok: Boolean(report.ok),
    text: redactSecrets(formatSyncSummary(report), secrets),
    freshness: report.freshness ?? null,
    errors: Array.isArray(report.errors)
      ? report.errors
          .map((err) => sanitizeDiagnosticText(redactSecrets(String(err ?? ''), secrets)))
          .filter(Boolean)
      : [],
    runUrl: runUrl ?? null,
    repository: env.GITHUB_REPOSITORY?.trim() || null,
    timestamp: new Date().toISOString(),
  };

  try {
    const response = await fetchImpl(parsedUrl.href, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'user-agent': 'portfolio-linkedin-sync-alert/1.0',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(timeoutMs),
    });

    if (response.ok) {
      return {
        channel: 'webhook',
        delivered: true,
        status: `sent (HTTP ${response.status})`,
      };
    }

    let snippet = '';
    try {
      const responseText = await response.text();
      snippet = sanitizeDiagnosticText(redactSecrets(responseText, secrets), 120);
    } catch {
      // Ignore body read failure on error responses
    }
    const statusText = snippet
      ? `failed (HTTP ${response.status}: ${snippet})`
      : `failed (HTTP ${response.status})`;
    return {
      channel: 'webhook',
      delivered: false,
      status: statusText,
    };
  } catch (err) {
    if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
      return {
        channel: 'webhook',
        delivered: false,
        status: `failed (timeout after ${timeoutMs}ms)`,
      };
    }
    const safeMessage = sanitizeDiagnosticText(redactSecrets(extractErrorDetails(err), secrets));
    return {
      channel: 'webhook',
      delivered: false,
      status: `failed (${safeMessage || 'request failed'})`,
    };
  }
}

export async function dispatchAlerts(
  report,
  {
    shouldAlert,
    runUrl = null,
    env = process.env,
    ghRunner = runGh,
    fetchImpl = globalThis.fetch,
    webhookTimeoutMs = parseWebhookTimeoutMs(env.SYNC_ALERT_WEBHOOK_TIMEOUT_MS),
    channels,
  } = {}
) {
  const secrets = collectSecrets(env);
  const channelHandlers = channels ?? [
    (currentReport, ctx) => runGitHubIssuesChannel(currentReport, ctx),
    (currentReport, ctx) =>
      sendWebhookAlert(currentReport, {
        shouldAlert: ctx.shouldAlert,
        runUrl: ctx.runUrl,
        env: ctx.env,
        fetchImpl: ctx.fetchImpl,
        timeoutMs: ctx.webhookTimeoutMs,
      }),
  ];

  const results = [];
  for (const handler of channelHandlers) {
    const result = await handler(report, {
      shouldAlert,
      runUrl,
      ghRunner,
      env,
      fetchImpl,
      webhookTimeoutMs,
      secrets,
    });
    if (result && typeof result.channel === 'string' && typeof result.status === 'string') {
      results.push({
        channel: result.channel,
        delivered: Boolean(result.delivered),
        status: redactSecrets(result.status, secrets),
      });
    }
  }

  const delivered = results.some((result) => result.delivered);
  const alertAction = redactSecrets(
    results.map((result) => `${result.channel}: ${result.status}`).join('; '),
    secrets
  );
  const channelMap = Object.fromEntries(results.map((result) => [result.channel, result.status]));

  return {
    delivered,
    alertAction,
    channels: channelMap,
    results,
  };
}

async function main() {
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

  const secrets = collectSecrets(process.env);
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

  const alertResult = await dispatchAlerts(report, {
    shouldAlert,
    runUrl,
    env: process.env,
  });
  report.alertAction = redactSecrets(alertResult.alertAction, secrets);

  writeReport(reportPath, report);

  const summary = redactSecrets(formatSyncSummary(report), secrets);
  console.log(summary);

  const stepSummaryPath = process.env.GITHUB_STEP_SUMMARY?.trim();
  if (stepSummaryPath) {
    appendFileSync(stepSummaryPath, `${wrapInCodeFence(summary, 'text')}\n`, 'utf8');
  }

  if (shouldAlert && !alertResult.delivered) {
    const safeAnnotation = sanitizeDiagnosticText(
      redactSecrets(
        `LinkedIn sync alert delivery failed (${report.alertAction || 'no channels delivered'}). Configure SYNC_ALERT_WEBHOOK_URL or enable GitHub Issues to receive alerts.`,
        secrets
      ),
      600
    );
    console.error(`::error::${safeAnnotation}`);
    process.exitCode = 1;
  }
}

function isExecutedDirectly() {
  if (!process.argv[1]) {
    return false;
  }
  return import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
}

if (isExecutedDirectly()) {
  main().catch((err) => {
    const secrets = collectSecrets(process.env);
    const safeMessage = sanitizeDiagnosticText(redactSecrets(extractErrorDetails(err), secrets));
    console.error(`::error::LinkedIn sync alert helper crashed: ${safeMessage || 'unknown error'}`);
    process.exitCode = 1;
  });
}

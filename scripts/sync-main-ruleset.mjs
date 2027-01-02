#!/usr/bin/env node

/**
 * Validates and synchronizes GitHub repository ruleset 16644123 (`MAIN PROTECTED`)
 * for `Gaspar1992/portfolio` from `.github/rulesets/main-protected.json`.
 *
 * Modes:
 *   --check    Offline contract check: verifies `.github/rulesets/main-protected.json`
 *              matches the exact job names across `.github/workflows/tests.yml` and
 *              `.github/workflows/pr-coordination.yml`.
 *   --audit    Read-only live drift audit: fetches ruleset 16644123 via GitHub API
 *              and fails if it diverges from `.github/rulesets/main-protected.json`.
 *   --dry-run  Fetches ruleset 16644123 via GitHub API, merges required_status_checks
 *              and merge_queue while preserving all existing rules, and prints the payload.
 *   --apply    Applies the merged payload via PUT /repos/{owner}/{repo}/rulesets/{id}.
 */

import { appendFileSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const REPO_ROOT = resolve(__dirname, '..');

export const DEFAULT_RULESET_CONFIG_PATH = join(
  REPO_ROOT,
  '.github',
  'rulesets',
  'main-protected.json'
);
export const DEFAULT_TESTS_WORKFLOW_PATH = join(REPO_ROOT, '.github', 'workflows', 'tests.yml');
export const DEFAULT_PR_COORDINATION_WORKFLOW_PATH = join(
  REPO_ROOT,
  '.github',
  'workflows',
  'pr-coordination.yml'
);
export const DEFAULT_DEPLOY_WORKFLOW_PATH = join(REPO_ROOT, '.github', 'workflows', 'deploy.yml');
export const DEFAULT_DRIFT_AUDIT_WORKFLOW_PATH = join(
  REPO_ROOT,
  '.github',
  'workflows',
  'audit-main-ruleset.yml'
);

export function loadRulesetConfig(configPath = DEFAULT_RULESET_CONFIG_PATH) {
  const raw = readFileSync(configPath, 'utf8');
  return JSON.parse(raw);
}

/**
 * Extracts job `name:` values from `.github/workflows/tests.yml`.
 */
export function extractWorkflowJobNames(workflowYaml) {
  const names = [];
  const lines = String(workflowYaml ?? '').split('\n');
  let inJobs = false;

  for (const line of lines) {
    if (/^jobs:\s*$/.test(line)) {
      inJobs = true;
      continue;
    }
    if (inJobs && /^\S/.test(line)) {
      break;
    }
    if (!inJobs) {
      continue;
    }
    const match = line.match(/^ {4}name:\s*(.+?)\s*$/);
    if (match) {
      const cleaned = match[1].replace(/^['"]|['"]$/g, '').trim();
      if (cleaned) {
        names.push(cleaned);
      }
    }
  }

  return names;
}

/**
 * Validates that every required status check in the ruleset config exists
 * verbatim as a job name across the configured workflow files (`.github/workflows/tests.yml`
 * and `.github/workflows/pr-coordination.yml`) and enforces the repository guardrails
 * (SQUASH, ALLGREEN, bounded batch size, 0 manual approvals).
 */
export function validateRulesetConfigAgainstWorkflows(
  config,
  testsWorkflowYaml,
  prCoordinationWorkflowYaml = ''
) {
  const errors = [];

  if (!config || typeof config !== 'object') {
    return { ok: false, errors: ['Ruleset config must be a JSON object.'] };
  }

  if (config.pullRequest?.required_approving_review_count !== 0) {
    errors.push('pullRequest.required_approving_review_count must remain 0.');
  }

  const mergeQueue = config.mergeQueue ?? {};
  if (mergeQueue.merge_method !== 'SQUASH') {
    errors.push('mergeQueue.merge_method must be "SQUASH" to satisfy required_linear_history.');
  }
  if (mergeQueue.grouping_strategy !== 'ALLGREEN') {
    errors.push('mergeQueue.grouping_strategy must be "ALLGREEN".');
  }
  if (mergeQueue.min_entries_to_merge !== 1) {
    errors.push('mergeQueue.min_entries_to_merge must be 1.');
  }
  if (mergeQueue.max_entries_to_merge !== 3 || mergeQueue.max_entries_to_build !== 3) {
    errors.push('mergeQueue.max_entries_to_merge and max_entries_to_build must be 3.');
  }
  if (
    !Number.isInteger(mergeQueue.check_response_timeout_minutes) ||
    mergeQueue.check_response_timeout_minutes < 15 ||
    mergeQueue.check_response_timeout_minutes > 60
  ) {
    errors.push(
      'mergeQueue.check_response_timeout_minutes must be an integer between 15 and 60 minutes.'
    );
  }

  const workflowYamls = Array.isArray(testsWorkflowYaml)
    ? testsWorkflowYaml
    : [testsWorkflowYaml, prCoordinationWorkflowYaml].filter(Boolean);

  const workflowJobNames = [];
  for (const yaml of workflowYamls) {
    for (const jobName of extractWorkflowJobNames(yaml)) {
      if (!workflowJobNames.includes(jobName)) {
        workflowJobNames.push(jobName);
      }
    }
  }

  const configuredContexts = (config.requiredStatusChecks?.required_status_checks ?? []).map(
    (entry) => entry.context
  );

  if (configuredContexts.length === 0) {
    errors.push('Expected at least one required_status_checks context, found 0.');
  }

  const seenContexts = new Set();
  for (const context of configuredContexts) {
    if (seenContexts.has(context)) {
      errors.push(`Duplicate required status check context "${context}" in ruleset config.`);
    }
    seenContexts.add(context);

    if (!workflowJobNames.includes(context)) {
      errors.push(
        `Required status check "${context}" was not found in required workflow jobs (${workflowJobNames.join(', ')}).`
      );
    }
  }

  for (const jobName of workflowJobNames) {
    if (!seenContexts.has(jobName)) {
      errors.push(
        `Workflow job "${jobName}" is missing from requiredStatusChecks.required_status_checks.`
      );
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    workflowJobNames,
    configuredContexts,
  };
}

/**
 * Compares a live GitHub Ruleset response against the repository contract
 * (`.github/rulesets/main-protected.json`) without mutating anything.
 */
export function auditLiveRulesetDrift(liveRuleset, config) {
  const diffs = [];

  if (!liveRuleset || typeof liveRuleset !== 'object') {
    return {
      ok: false,
      diffs: ['Live ruleset payload is missing or invalid.'],
      activeRuleCount: 0,
      activeRuleTypes: [],
    };
  }

  if (liveRuleset.id != null && liveRuleset.id !== config.rulesetId) {
    diffs.push(`Expected ruleset id ${config.rulesetId}, found ${liveRuleset.id}.`);
  }
  if (liveRuleset.name !== config.name) {
    diffs.push(`Expected ruleset name "${config.name}", found "${liveRuleset.name ?? ''}".`);
  }
  if (liveRuleset.target !== config.target) {
    diffs.push(`Expected ruleset target "${config.target}", found "${liveRuleset.target ?? ''}".`);
  }
  if (liveRuleset.enforcement !== config.enforcement) {
    diffs.push(
      `Expected ruleset enforcement "${config.enforcement}", found "${liveRuleset.enforcement ?? ''}".`
    );
  }

  const liveRules = Array.isArray(liveRuleset.rules) ? liveRuleset.rules : [];
  const activeRuleTypes = liveRules.map((rule) => rule?.type).filter(Boolean);
  const activeRuleTypeSet = new Set(activeRuleTypes);

  for (const preservedType of config.preservedRuleTypes ?? []) {
    if (!activeRuleTypeSet.has(preservedType)) {
      diffs.push(`Missing preserved rule "${preservedType}" in live ruleset.`);
    }
  }

  const prRule = liveRules.find((rule) => rule?.type === 'pull_request');
  if (prRule) {
    const actualApprovals = prRule.parameters?.required_approving_review_count;
    const expectedApprovals = config.pullRequest?.required_approving_review_count;
    if (actualApprovals !== expectedApprovals) {
      diffs.push(
        `pull_request.required_approving_review_count drifted: expected ${expectedApprovals}, found ${actualApprovals}.`
      );
    }
  }

  const statusChecksRule = liveRules.find((rule) => rule?.type === 'required_status_checks');
  if (!statusChecksRule) {
    diffs.push('Missing required rule "required_status_checks" in live ruleset.');
  } else {
    const params = statusChecksRule.parameters ?? {};
    const expectedParams = config.requiredStatusChecks ?? {};

    if (
      params.strict_required_status_checks_policy !==
      expectedParams.strict_required_status_checks_policy
    ) {
      diffs.push(
        `required_status_checks.strict_required_status_checks_policy drifted: expected ${expectedParams.strict_required_status_checks_policy}, found ${params.strict_required_status_checks_policy}.`
      );
    }
    if (params.do_not_enforce_on_create !== expectedParams.do_not_enforce_on_create) {
      diffs.push(
        `required_status_checks.do_not_enforce_on_create drifted: expected ${expectedParams.do_not_enforce_on_create}, found ${params.do_not_enforce_on_create}.`
      );
    }

    const expectedContexts = (expectedParams.required_status_checks ?? []).map(
      (entry) => entry.context
    );
    const actualContexts = (params.required_status_checks ?? []).map((entry) => entry?.context);
    const actualContextSet = new Set(actualContexts);
    const expectedContextSet = new Set(expectedContexts);

    for (const expectedContext of expectedContexts) {
      if (!actualContextSet.has(expectedContext)) {
        diffs.push(`Missing required status check context "${expectedContext}" in live ruleset.`);
      }
    }
    for (const actualContext of actualContexts) {
      if (actualContext && !expectedContextSet.has(actualContext)) {
        diffs.push(`Unexpected required status check context "${actualContext}" in live ruleset.`);
      }
    }
  }

  const mergeQueueRule = liveRules.find((rule) => rule?.type === 'merge_queue');
  if (!mergeQueueRule) {
    diffs.push('Missing required rule "merge_queue" in live ruleset.');
  } else {
    const actualQueue = mergeQueueRule.parameters ?? {};
    for (const [key, expectedValue] of Object.entries(config.mergeQueue ?? {})) {
      if (actualQueue[key] !== expectedValue) {
        diffs.push(
          `merge_queue.${key} drifted: expected ${JSON.stringify(expectedValue)}, found ${JSON.stringify(actualQueue[key])}.`
        );
      }
    }
  }

  return {
    ok: diffs.length === 0,
    diffs,
    activeRuleCount: liveRules.length,
    activeRuleTypes,
  };
}

export function formatDriftAuditReport(auditResult, config) {
  const header = `### Main Ruleset Drift Audit (\`${config.rulesetId}\` · \`${config.name}\`)`;
  if (auditResult.ok) {
    return [
      header,
      '',
      `✅ Live ruleset matches \`.github/rulesets/main-protected.json\` (${auditResult.activeRuleCount} active rules).`,
    ].join('\n');
  }

  return [
    header,
    '',
    `❌ Detected ${auditResult.diffs.length} drift item(s) against \`.github/rulesets/main-protected.json\` (live active rules: ${auditResult.activeRuleCount}):`,
    ...auditResult.diffs.map((diff) => `- ${diff}`),
  ].join('\n');
}

/**
 * Merges `required_status_checks` and `merge_queue` into an existing GitHub
 * Ruleset object while preserving every pre-existing rule (`required_linear_history`,
 * `required_signatures`, `code_scanning`, `code_quality`, `pull_request` with
 * `required_approving_review_count: 0`, etc.).
 */
export function buildUpdatedRulesetPayload(existingRuleset, config) {
  const existingRules = Array.isArray(existingRuleset?.rules) ? existingRuleset.rules : [];

  const preservedRules = existingRules
    .filter((rule) => rule?.type !== 'required_status_checks' && rule?.type !== 'merge_queue')
    .map((rule) => {
      if (rule?.type === 'pull_request') {
        return {
          ...rule,
          parameters: {
            ...(rule.parameters ?? {}),
            required_approving_review_count: config.pullRequest.required_approving_review_count,
          },
        };
      }
      return rule;
    });

  const requiredStatusChecksRule = {
    type: 'required_status_checks',
    parameters: {
      strict_required_status_checks_policy:
        config.requiredStatusChecks.strict_required_status_checks_policy,
      do_not_enforce_on_create: config.requiredStatusChecks.do_not_enforce_on_create,
      required_status_checks: config.requiredStatusChecks.required_status_checks.map((item) => ({
        context: item.context,
      })),
    },
  };

  const mergeQueueRule = {
    type: 'merge_queue',
    parameters: {
      merge_method: config.mergeQueue.merge_method,
      grouping_strategy: config.mergeQueue.grouping_strategy,
      min_entries_to_merge: config.mergeQueue.min_entries_to_merge,
      max_entries_to_merge: config.mergeQueue.max_entries_to_merge,
      max_entries_to_build: config.mergeQueue.max_entries_to_build,
      min_entries_to_merge_wait_minutes: config.mergeQueue.min_entries_to_merge_wait_minutes,
      check_response_timeout_minutes: config.mergeQueue.check_response_timeout_minutes,
    },
  };

  return {
    name: existingRuleset?.name ?? config.name,
    target: existingRuleset?.target ?? config.target,
    enforcement: existingRuleset?.enforcement ?? config.enforcement,
    conditions: existingRuleset?.conditions,
    bypass_actors: existingRuleset?.bypass_actors ?? [],
    rules: [...preservedRules, requiredStatusChecksRule, mergeQueueRule],
  };
}

export function createRulesetApiClient({
  token,
  repository,
  apiBaseUrl = 'https://api.github.com',
  fetchImpl = globalThis.fetch,
}) {
  if (!token) {
    throw new Error('Missing GITHUB_TOKEN with Repository Administration permissions.');
  }
  if (!repository?.includes('/')) {
    throw new Error('Missing or invalid repository (expected "owner/repo").');
  }

  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'portfolio-ruleset-sync',
  };

  async function request(path, { method = 'GET', body } = {}) {
    const url = `${apiBaseUrl}/repos/${repository}${path}`;
    const response = await fetchImpl(url, {
      method,
      headers: body ? { ...headers, 'Content-Type': 'application/json' } : headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await response.text();
    const data = text ? JSON.parse(text) : null;

    if (!response.ok) {
      throw new Error(
        `GitHub API ${method} ${url} failed (${response.status}): ${data?.message ?? text}`
      );
    }

    return data;
  }

  return {
    getRuleset(rulesetId) {
      return request(`/rulesets/${rulesetId}`);
    },
    updateRuleset(rulesetId, payload) {
      return request(`/rulesets/${rulesetId}`, { method: 'PUT', body: payload });
    },
  };
}

function writeStepSummary(markdown) {
  const summaryPath = process.env.GITHUB_STEP_SUMMARY?.trim();
  if (!summaryPath) {
    return;
  }
  appendFileSync(summaryPath, `${markdown}\n`, 'utf8');
}

function isExecutedDirectly() {
  if (!process.argv[1]) {
    return false;
  }
  return import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
}

if (isExecutedDirectly()) {
  const args = new Set(process.argv.slice(2));
  const config = loadRulesetConfig();
  const testsWorkflowYaml = readFileSync(DEFAULT_TESTS_WORKFLOW_PATH, 'utf8');
  const prCoordinationWorkflowYaml = readFileSync(DEFAULT_PR_COORDINATION_WORKFLOW_PATH, 'utf8');
  const validation = validateRulesetConfigAgainstWorkflows(
    config,
    testsWorkflowYaml,
    prCoordinationWorkflowYaml
  );

  if (!validation.ok) {
    console.error(
      `❌ Ruleset configuration validation failed:\n- ${validation.errors.join('\n- ')}`
    );
    process.exit(1);
  }

  const isCheckOnly =
    args.has('--check') || (!args.has('--apply') && !args.has('--dry-run') && !args.has('--audit'));
  if (isCheckOnly) {
    console.log(
      `✅ Ruleset ${config.rulesetId} (${config.name}) config matches tests.yml and pr-coordination.yml (${validation.configuredContexts.join(', ')}).`
    );
    process.exit(0);
  }

  const token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
  const client = createRulesetApiClient({
    token,
    repository: config.repository,
  });

  const existing = await client.getRuleset(config.rulesetId);

  if (args.has('--audit')) {
    const audit = auditLiveRulesetDrift(existing, config);
    const report = formatDriftAuditReport(audit, config);
    writeStepSummary(report);
    if (!audit.ok) {
      console.error(report);
      process.exit(1);
    }
    console.log(report);
    process.exit(0);
  }

  const payload = buildUpdatedRulesetPayload(existing, config);

  if (args.has('--dry-run') && !args.has('--apply')) {
    console.log(JSON.stringify(payload, null, 2));
    process.exit(0);
  }

  const updated = await client.updateRuleset(config.rulesetId, payload);
  console.log(
    `✅ Updated ruleset ${updated.id} (${updated.name}) on ${config.repository} with ${updated.rules?.length ?? 0} active rules.`
  );
}

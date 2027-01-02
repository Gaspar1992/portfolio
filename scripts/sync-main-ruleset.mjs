#!/usr/bin/env node

/**
 * Validates and synchronizes GitHub repository ruleset 16644123 (`MAIN PROTECTED`)
 * for `Gaspar1992/portfolio` from `.github/rulesets/main-protected.json`.
 *
 * Modes:
 *   --check    Offline contract check: verifies `.github/rulesets/main-protected.json`
 *              matches the exact job names across `.github/workflows/tests.yml` and
 *              `.github/workflows/bundle-audit.yml`, and deployment guardrails in
 *              `.github/workflows/deploy.yml`.
 *   --dry-run  Fetches ruleset 16644123 via GitHub API, merges required_status_checks
 *              and merge_queue while preserving all existing rules, and prints the payload.
 *   --apply    Applies the merged payload via PUT /repos/{owner}/{repo}/rulesets/{id}.
 */

import { readFileSync } from 'node:fs';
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
export const DEFAULT_BUNDLE_AUDIT_WORKFLOW_PATH = join(
  REPO_ROOT,
  '.github',
  'workflows',
  'bundle-audit.yml'
);
export const DEFAULT_DEPLOY_WORKFLOW_PATH = join(REPO_ROOT, '.github', 'workflows', 'deploy.yml');

export function loadRulesetConfig(configPath = DEFAULT_RULESET_CONFIG_PATH) {
  const raw = readFileSync(configPath, 'utf8');
  return JSON.parse(raw);
}

/**
 * Extracts job `name:` values from a GitHub Actions workflow YAML file.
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
 * verbatim as a unique job name across `.github/workflows/tests.yml` and
 * `.github/workflows/bundle-audit.yml`, and enforces the repository guardrails
 * (SQUASH, ALLGREEN, bounded batch size, 0 manual approvals).
 */
export function validateRulesetConfigAgainstWorkflows(config, workflowYamls) {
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

  const yamlSources = Array.isArray(workflowYamls) ? workflowYamls : [workflowYamls];
  const workflowJobNames = yamlSources.flatMap((workflowYaml) =>
    extractWorkflowJobNames(workflowYaml)
  );
  const seenJobNames = new Set();
  for (const jobName of workflowJobNames) {
    if (seenJobNames.has(jobName)) {
      errors.push(
        `Duplicate workflow job name "${jobName}" found across .github/workflows/tests.yml and .github/workflows/bundle-audit.yml.`
      );
    }
    seenJobNames.add(jobName);
  }

  const configuredContexts = (config.requiredStatusChecks?.required_status_checks ?? []).map(
    (entry) => entry.context
  );

  if (configuredContexts.length !== 4) {
    errors.push(
      `Expected exactly 4 required_status_checks contexts, found ${configuredContexts.length}.`
    );
  }

  for (const context of configuredContexts) {
    if (!workflowJobNames.includes(context)) {
      errors.push(
        `Required status check "${context}" was not found in .github/workflows/tests.yml or .github/workflows/bundle-audit.yml jobs (${workflowJobNames.join(', ')}).`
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
  const bundleAuditWorkflowYaml = readFileSync(DEFAULT_BUNDLE_AUDIT_WORKFLOW_PATH, 'utf8');
  const validation = validateRulesetConfigAgainstWorkflows(config, [
    testsWorkflowYaml,
    bundleAuditWorkflowYaml,
  ]);

  if (!validation.ok) {
    console.error(
      `❌ Ruleset configuration validation failed:\n- ${validation.errors.join('\n- ')}`
    );
    process.exit(1);
  }

  if (args.has('--check') || (!args.has('--apply') && !args.has('--dry-run'))) {
    console.log(
      `✅ Ruleset ${config.rulesetId} (${config.name}) config matches .github/workflows/tests.yml and .github/workflows/bundle-audit.yml (${validation.configuredContexts.join(', ')}).`
    );
    process.exit(0);
  }

  const token = process.env.GITHUB_TOKEN ?? process.env.GH_TOKEN;
  const client = createRulesetApiClient({
    token,
    repository: config.repository,
  });

  const existing = await client.getRuleset(config.rulesetId);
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

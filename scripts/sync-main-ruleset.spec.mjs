import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  buildUpdatedRulesetPayload,
  DEFAULT_BUNDLE_AUDIT_WORKFLOW_PATH,
  DEFAULT_DEPLOY_WORKFLOW_PATH,
  DEFAULT_RULESET_CONFIG_PATH,
  DEFAULT_TESTS_WORKFLOW_PATH,
  extractWorkflowJobNames,
  loadRulesetConfig,
  validateRulesetConfigAgainstWorkflows,
} from './sync-main-ruleset.mjs';

describe('sync-main-ruleset', () => {
  it('aligns .github/rulesets/main-protected.json with all four job names across tests.yml and bundle-audit.yml', () => {
    const config = loadRulesetConfig(DEFAULT_RULESET_CONFIG_PATH);
    const testsWorkflowYaml = readFileSync(DEFAULT_TESTS_WORKFLOW_PATH, 'utf8');
    const bundleAuditWorkflowYaml = readFileSync(DEFAULT_BUNDLE_AUDIT_WORKFLOW_PATH, 'utf8');

    const validation = validateRulesetConfigAgainstWorkflows(config, [
      testsWorkflowYaml,
      bundleAuditWorkflowYaml,
    ]);

    expect(validation.ok).toBe(true);
    expect(validation.errors).toEqual([]);
    expect(validation.configuredContexts).toEqual([
      'Unit Tests (Vitest)',
      'Lint & Format Check',
      'Bundle Audit (Deferred Chunks & Budgets)',
      'E2E Tests (Playwright Chromium)',
    ]);
    expect(extractWorkflowJobNames(testsWorkflowYaml)).toEqual([
      'Unit Tests (Vitest)',
      'Lint & Format Check',
      'E2E Tests (Playwright Chromium)',
    ]);
    expect(extractWorkflowJobNames(bundleAuditWorkflowYaml)).toEqual([
      'Bundle Audit (Deferred Chunks & Budgets)',
    ]);
  });

  it('merges required_status_checks and merge_queue while preserving all existing ruleset 16644123 rules', () => {
    const config = loadRulesetConfig(DEFAULT_RULESET_CONFIG_PATH);
    const existingRuleset = {
      id: 16644123,
      name: 'MAIN PROTECTED',
      target: 'branch',
      enforcement: 'active',
      conditions: {
        ref_name: {
          include: ['~DEFAULT_BRANCH'],
          exclude: [],
        },
      },
      bypass_actors: [],
      rules: [
        { type: 'deletion' },
        { type: 'non_fast_forward' },
        { type: 'creation' },
        { type: 'update' },
        { type: 'required_linear_history' },
        { type: 'required_deployments', parameters: { required_deployment_environments: [] } },
        { type: 'required_signatures' },
        {
          type: 'pull_request',
          parameters: {
            required_approving_review_count: 0,
            dismiss_stale_reviews_on_push: false,
            require_code_owner_review: false,
            require_last_push_approval: false,
            required_review_thread_resolution: false,
          },
        },
        {
          type: 'code_scanning',
          parameters: {
            code_scanning_tools: [
              {
                tool: 'CodeQL',
                alerts_threshold: 'errors',
                security_alerts_threshold: 'high_or_higher',
              },
            ],
          },
        },
        { type: 'code_quality' },
      ],
    };

    const payload = buildUpdatedRulesetPayload(existingRuleset, config);
    const ruleTypes = payload.rules.map((rule) => rule.type);

    for (const preservedType of config.preservedRuleTypes) {
      expect(ruleTypes).toContain(preservedType);
    }

    const prRule = payload.rules.find((rule) => rule.type === 'pull_request');
    expect(prRule?.parameters?.required_approving_review_count).toBe(0);

    const statusChecksRule = payload.rules.find((rule) => rule.type === 'required_status_checks');
    expect(statusChecksRule?.parameters?.required_status_checks).toEqual([
      { context: 'Unit Tests (Vitest)' },
      { context: 'Lint & Format Check' },
      { context: 'Bundle Audit (Deferred Chunks & Budgets)' },
      { context: 'E2E Tests (Playwright Chromium)' },
    ]);

    const mergeQueueRule = payload.rules.find((rule) => rule.type === 'merge_queue');
    expect(mergeQueueRule?.parameters).toEqual({
      merge_method: 'SQUASH',
      grouping_strategy: 'ALLGREEN',
      min_entries_to_merge: 1,
      max_entries_to_merge: 3,
      max_entries_to_build: 3,
      min_entries_to_merge_wait_minutes: 1,
      check_response_timeout_minutes: 30,
    });
  });

  it('configures tests.yml concurrency for merge_group and main push SHA isolation without unlabeled trigger or bundle-audit steps', () => {
    const testsWorkflow = readFileSync(DEFAULT_TESTS_WORKFLOW_PATH, 'utf8');

    expect(testsWorkflow).toContain('types: [opened, synchronize, reopened, labeled]');
    expect(testsWorkflow).not.toContain('unlabeled');
    expect(testsWorkflow).toContain("github.event_name == 'merge_group'");
    expect(testsWorkflow).toContain('github.event.merge_group.head_ref || github.ref');
    expect(testsWorkflow).toContain(
      "(github.event_name == 'push' && github.ref == 'refs/heads/main') && format('main-{0}', github.sha)"
    );
    expect(testsWorkflow).not.toContain('pull-requests: read');
    expect(testsWorkflow).not.toContain('node scripts/resolve-urgent-fix-bypass.mjs');
    expect(testsWorkflow).not.toContain('id: urgent_fix_bypass');
    expect(testsWorkflow).not.toContain('id: audit_context');
  });

  it('configures bundle-audit.yml triggers, concurrency isolation, and unified audit_context resolver', () => {
    const bundleAuditWorkflow = readFileSync(DEFAULT_BUNDLE_AUDIT_WORKFLOW_PATH, 'utf8');

    expect(bundleAuditWorkflow).toContain('branches: [main, develop]');
    expect(bundleAuditWorkflow).toContain(
      'types: [opened, synchronize, reopened, labeled, unlabeled]'
    );
    expect(bundleAuditWorkflow).toContain('merge_group:');
    expect(bundleAuditWorkflow).toContain('types: [checks_requested]');
    expect(bundleAuditWorkflow).toContain("github.event_name == 'merge_group'");
    expect(bundleAuditWorkflow).toContain('github.event.merge_group.head_ref || github.ref');
    expect(bundleAuditWorkflow).toContain(
      "(github.event_name == 'push' && github.ref == 'refs/heads/main') && format('main-{0}', github.sha)"
    );
    expect(bundleAuditWorkflow).toMatch(
      /cancel-in-progress:\s*\$\{\{\s*github\.ref != 'refs\/heads\/main'\s*\}\}/
    );
    expect(bundleAuditWorkflow).toContain('pull-requests: read');
    expect(bundleAuditWorkflow).not.toContain('node scripts/resolve-urgent-fix-bypass.mjs');
    expect(bundleAuditWorkflow).not.toContain('id: urgent_fix_bypass');
    expect(bundleAuditWorkflow).toContain('id: audit_context');
    expect(bundleAuditWorkflow).toContain(
      'node scripts/audit-cross-loop-budgets.mjs --resolve-ci-context'
    );
    expect(bundleAuditWorkflow).toMatch(
      /URGENT_FIX_BYPASS:\s*\$\{\{\s*steps\.audit_context\.outputs\.urgent_fix_bypass\s*\}\}/
    );
    expect(bundleAuditWorkflow).toMatch(
      /BUNDLE_BASE_SHA:\s*\$\{\{\s*steps\.audit_context\.outputs\.base_sha\s*\}\}/
    );
    expect(bundleAuditWorkflow).not.toMatch(/continue-on-error:\s*true\b/);

    const usesLines = bundleAuditWorkflow
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.startsWith('uses:'));
    expect(usesLines.length).toBeGreaterThanOrEqual(4);
    for (const line of usesLines) {
      expect(line).toMatch(/@[0-9a-f]{40}\b/);
    }
  });

  it('configures deploy.yml to deploy every validated main commit without stale head_sha skips', () => {
    const deployWorkflow = readFileSync(DEFAULT_DEPLOY_WORKFLOW_PATH, 'utf8');

    expect(deployWorkflow).not.toContain('github.event.workflow_run.head_sha == github.sha');
    expect(deployWorkflow).toContain("github.event.workflow_run.head_branch == 'main'");
    expect(deployWorkflow).toMatch(/ref:\s*\$\{\{\s*github\.event\.workflow_run\.head_sha\s*\}\}/);
  });
});

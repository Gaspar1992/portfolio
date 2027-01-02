import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  auditLiveRulesetDrift,
  buildUpdatedRulesetPayload,
  DEFAULT_DEPLOY_WORKFLOW_PATH,
  DEFAULT_DRIFT_AUDIT_WORKFLOW_PATH,
  DEFAULT_PR_COORDINATION_WORKFLOW_PATH,
  DEFAULT_RULESET_CONFIG_PATH,
  DEFAULT_TESTS_WORKFLOW_PATH,
  extractWorkflowJobNames,
  formatDriftAuditReport,
  loadRulesetConfig,
  validateRulesetConfigAgainstWorkflows,
} from './sync-main-ruleset.mjs';

function createExistingTenRuleRuleset() {
  return {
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
}

describe('sync-main-ruleset', () => {
  it('aligns .github/rulesets/main-protected.json with all five job names across tests.yml and pr-coordination.yml', () => {
    const config = loadRulesetConfig(DEFAULT_RULESET_CONFIG_PATH);
    const testsWorkflowYaml = readFileSync(DEFAULT_TESTS_WORKFLOW_PATH, 'utf8');
    const prCoordinationWorkflowYaml = readFileSync(DEFAULT_PR_COORDINATION_WORKFLOW_PATH, 'utf8');

    const validation = validateRulesetConfigAgainstWorkflows(
      config,
      testsWorkflowYaml,
      prCoordinationWorkflowYaml
    );

    expect(validation.ok).toBe(true);
    expect(validation.errors).toEqual([]);
    expect(validation.configuredContexts).toEqual([
      'Unit Tests (Vitest)',
      'Lint & Format Check',
      'Bundle Audit (Deferred Chunks & Budgets)',
      'E2E Tests (Playwright Chromium)',
      'Detect Surface Overlap & Fast-Track Lane',
    ]);
    expect([
      ...extractWorkflowJobNames(testsWorkflowYaml),
      ...extractWorkflowJobNames(prCoordinationWorkflowYaml),
    ]).toEqual(validation.configuredContexts);
  });

  it('rejects missing workflow jobs, unknown contexts, and duplicate contexts without hardcoding length 4', () => {
    const config = loadRulesetConfig(DEFAULT_RULESET_CONFIG_PATH);
    const testsWorkflowYaml = readFileSync(DEFAULT_TESTS_WORKFLOW_PATH, 'utf8');
    const prCoordinationWorkflowYaml = readFileSync(DEFAULT_PR_COORDINATION_WORKFLOW_PATH, 'utf8');

    const missingCoordination = {
      ...config,
      requiredStatusChecks: {
        ...config.requiredStatusChecks,
        required_status_checks: config.requiredStatusChecks.required_status_checks.filter(
          (entry) => entry.context !== 'Detect Surface Overlap & Fast-Track Lane'
        ),
      },
    };
    const missingResult = validateRulesetConfigAgainstWorkflows(
      missingCoordination,
      testsWorkflowYaml,
      prCoordinationWorkflowYaml
    );
    expect(missingResult.ok).toBe(false);
    expect(
      missingResult.errors.some((e) => e.includes('Detect Surface Overlap & Fast-Track Lane'))
    ).toBe(true);

    const duplicateAndUnknown = {
      ...config,
      requiredStatusChecks: {
        ...config.requiredStatusChecks,
        required_status_checks: [
          ...config.requiredStatusChecks.required_status_checks,
          { context: 'Unit Tests (Vitest)' },
          { context: 'Non-Existent Check' },
        ],
      },
    };
    const duplicateResult = validateRulesetConfigAgainstWorkflows(
      duplicateAndUnknown,
      testsWorkflowYaml,
      prCoordinationWorkflowYaml
    );
    expect(duplicateResult.ok).toBe(false);
    expect(duplicateResult.errors.some((e) => e.includes('Duplicate'))).toBe(true);
    expect(duplicateResult.errors.some((e) => e.includes('Non-Existent Check'))).toBe(true);
  });

  it('merges required_status_checks (5 contexts) and merge_queue while preserving all 10 existing ruleset 16644123 rules', () => {
    const config = loadRulesetConfig(DEFAULT_RULESET_CONFIG_PATH);
    const existingRuleset = createExistingTenRuleRuleset();

    const payload = buildUpdatedRulesetPayload(existingRuleset, config);
    const ruleTypes = payload.rules.map((rule) => rule.type);

    expect(payload.rules).toHaveLength(12);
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
      { context: 'Detect Surface Overlap & Fast-Track Lane' },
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

  it('audits live ruleset drift: passes when all 12 rules match and fails when required_status_checks or merge_queue is missing or drifted', () => {
    const config = loadRulesetConfig(DEFAULT_RULESET_CONFIG_PATH);
    const baselineTenRules = createExistingTenRuleRuleset();

    // Missing required_status_checks and merge_queue (live drift state)
    const missingRulesAudit = auditLiveRulesetDrift(baselineTenRules, config);
    expect(missingRulesAudit.ok).toBe(false);
    expect(missingRulesAudit.activeRuleCount).toBe(10);
    expect(missingRulesAudit.diffs).toContain(
      'Missing required rule "required_status_checks" in live ruleset.'
    );
    expect(missingRulesAudit.diffs).toContain(
      'Missing required rule "merge_queue" in live ruleset.'
    );
    expect(formatDriftAuditReport(missingRulesAudit, config)).toContain('❌ Detected');

    // Synced 12-rule payload matches without drift
    const syncedLiveRuleset = {
      id: 16644123,
      ...buildUpdatedRulesetPayload(baselineTenRules, config),
    };
    const matchingAudit = auditLiveRulesetDrift(syncedLiveRuleset, config);
    expect(matchingAudit.ok).toBe(true);
    expect(matchingAudit.diffs).toEqual([]);
    expect(matchingAudit.activeRuleCount).toBe(12);
    expect(formatDriftAuditReport(matchingAudit, config)).toContain('✅ Live ruleset matches');

    // Drifted context and merge_method
    const driftedRuleset = structuredClone(syncedLiveRuleset);
    const checksRule = driftedRuleset.rules.find((r) => r.type === 'required_status_checks');
    checksRule.parameters.required_status_checks =
      checksRule.parameters.required_status_checks.filter(
        (c) => c.context !== 'Detect Surface Overlap & Fast-Track Lane'
      );
    const mqRule = driftedRuleset.rules.find((r) => r.type === 'merge_queue');
    mqRule.parameters.merge_method = 'MERGE';

    const driftedAudit = auditLiveRulesetDrift(driftedRuleset, config);
    expect(driftedAudit.ok).toBe(false);
    expect(
      driftedAudit.diffs.some((d) =>
        d.includes(
          'Missing required status check context "Detect Surface Overlap & Fast-Track Lane"'
        )
      )
    ).toBe(true);
    expect(driftedAudit.diffs.some((d) => d.includes('merge_queue.merge_method drifted'))).toBe(
      true
    );
  });

  it('configures pr-coordination.yml for merge_group checks_requested and read-only gate execution', () => {
    const prCoordinationWorkflow = readFileSync(DEFAULT_PR_COORDINATION_WORKFLOW_PATH, 'utf8');

    expect(prCoordinationWorkflow).toContain('merge_group:');
    expect(prCoordinationWorkflow).toContain('types: [checks_requested]');
    expect(prCoordinationWorkflow).toContain("github.event_name == 'merge_group'");
    expect(prCoordinationWorkflow).toContain('github.event.merge_group.head_ref || github.ref');
    expect(prCoordinationWorkflow).toContain("if: github.event_name == 'pull_request'");
    expect(prCoordinationWorkflow).toContain('GITHUB_EVENT_NAME: ${{ github.event_name }}');
    expect(prCoordinationWorkflow).toContain('GITHUB_EVENT_PATH: ${{ github.event_path }}');
  });

  it('configures audit-main-ruleset.yml as a read-only schedule and workflow_dispatch drift audit', () => {
    const auditWorkflow = readFileSync(DEFAULT_DRIFT_AUDIT_WORKFLOW_PATH, 'utf8');

    expect(auditWorkflow).toContain('schedule:');
    expect(auditWorkflow).toContain('workflow_dispatch:');
    expect(auditWorkflow).toContain('contents: read');
    expect(auditWorkflow).toContain('node scripts/sync-main-ruleset.mjs --check');
    expect(auditWorkflow).toContain('node scripts/sync-main-ruleset.mjs --audit');
    expect(auditWorkflow).not.toContain('--apply');
  });

  it('configures tests.yml concurrency for merge_group and main push SHA isolation plus unified audit_context resolver', () => {
    const testsWorkflow = readFileSync(DEFAULT_TESTS_WORKFLOW_PATH, 'utf8');

    expect(testsWorkflow).toContain("github.event_name == 'merge_group'");
    expect(testsWorkflow).toContain('github.event.merge_group.head_ref || github.ref');
    expect(testsWorkflow).toContain(
      "(github.event_name == 'push' && github.ref == 'refs/heads/main') && format('main-{0}', github.sha)"
    );
    expect(testsWorkflow).toContain('pull-requests: read');
    expect(testsWorkflow).not.toContain('node scripts/resolve-urgent-fix-bypass.mjs');
    expect(testsWorkflow).not.toContain('id: urgent_fix_bypass');
    expect(testsWorkflow).toContain('id: audit_context');
    expect(testsWorkflow).toContain(
      'node scripts/audit-cross-loop-budgets.mjs --resolve-ci-context'
    );
    expect(testsWorkflow).toMatch(
      /URGENT_FIX_BYPASS:\s*\$\{\{\s*steps\.audit_context\.outputs\.urgent_fix_bypass\s*\}\}/
    );
    expect(testsWorkflow).toMatch(
      /BUNDLE_BASE_SHA:\s*\$\{\{\s*steps\.audit_context\.outputs\.base_sha\s*\}\}/
    );
    expect(testsWorkflow).not.toMatch(/continue-on-error:\s*true\b/);
  });

  it('configures deploy.yml to deploy every validated main commit without stale head_sha skips', () => {
    const deployWorkflow = readFileSync(DEFAULT_DEPLOY_WORKFLOW_PATH, 'utf8');

    expect(deployWorkflow).not.toContain('github.event.workflow_run.head_sha == github.sha');
    expect(deployWorkflow).toContain("github.event.workflow_run.head_branch == 'main'");
    expect(deployWorkflow).toContain('group: pages');
    expect(deployWorkflow).toContain('cancel-in-progress: false');
    expect(deployWorkflow).toMatch(/ref:\s*\$\{\{\s*github\.event\.workflow_run\.head_sha\s*\}\}/);
  });
});

#!/usr/bin/env node

/**
 * Resolves whether `URGENT_FIX_BYPASS` should be enabled for the Bundle Audit job
 * during both `pull_request` and `merge_group` GitHub Actions events.
 *
 * - For `pull_request`: inspects `event.pull_request.labels` directly.
 * - For `merge_group`: discovers PR numbers included in the merge group from
 *   `merge_group.head_ref`, `merge_group.head_commit.message`, and the GitHub
 *   Compare API (`base_sha...head_sha`), then checks each PR's labels for
 *   `urgent-fix`.
 */

import { appendFileSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { DEFAULT_GITHUB_API_CONCURRENCY, mapWithConcurrency } from './github-api-concurrency.mjs';

export const URGENT_FIX_LABEL = 'urgent-fix';

const MERGE_GROUP_REF_PR_PATTERN = /\/pr-(\d+)(?:-|$)/i;
const MERGE_COMMIT_PR_PATTERN = /Merge pull request #(\d+)\b/gi;
const SQUASH_COMMIT_PR_PATTERN = /\(#(\d+)\)/g;

export function hasUrgentFixLabel(labels) {
  if (!Array.isArray(labels)) {
    return false;
  }

  return labels.some((label) => {
    const name = typeof label === 'string' ? label : label?.name;
    return (
      String(name ?? '')
        .trim()
        .toLowerCase() === URGENT_FIX_LABEL
    );
  });
}

export function extractPrNumbersFromText(text) {
  const input = String(text ?? '');
  const numbers = new Set();

  for (const match of input.matchAll(MERGE_COMMIT_PR_PATTERN)) {
    const parsed = Number.parseInt(match[1], 10);
    if (Number.isInteger(parsed) && parsed > 0) {
      numbers.add(parsed);
    }
  }

  for (const match of input.matchAll(SQUASH_COMMIT_PR_PATTERN)) {
    const parsed = Number.parseInt(match[1], 10);
    if (Number.isInteger(parsed) && parsed > 0) {
      numbers.add(parsed);
    }
  }

  return [...numbers].sort((a, b) => a - b);
}

export function extractPrNumbersFromMergeGroup(mergeGroup, compareCommits = []) {
  const numbers = new Set();

  const headRef = String(mergeGroup?.head_ref ?? '');
  const refMatch = headRef.match(MERGE_GROUP_REF_PR_PATTERN);
  if (refMatch) {
    const parsed = Number.parseInt(refMatch[1], 10);
    if (Number.isInteger(parsed) && parsed > 0) {
      numbers.add(parsed);
    }
  }

  for (const prNumber of extractPrNumbersFromText(mergeGroup?.head_commit?.message)) {
    numbers.add(prNumber);
  }

  for (const entry of compareCommits ?? []) {
    const message = entry?.commit?.message ?? entry?.message ?? '';
    for (const prNumber of extractPrNumbersFromText(message)) {
      numbers.add(prNumber);
    }
  }

  return [...numbers].sort((a, b) => a - b);
}

export function createGitHubMergeGroupClient({
  token,
  repository,
  apiBaseUrl = 'https://api.github.com',
  fetchImpl = globalThis.fetch,
}) {
  if (!token) {
    throw new Error('Missing GITHUB_TOKEN for GitHub API requests.');
  }
  if (!repository?.includes('/')) {
    throw new Error('Missing or invalid GITHUB_REPOSITORY (expected "owner/repo").');
  }

  const headers = {
    Accept: 'application/vnd.github+json',
    Authorization: `Bearer ${token}`,
    'X-GitHub-Api-Version': '2022-11-28',
    'User-Agent': 'portfolio-urgent-fix-bypass-resolver',
  };

  async function requestJson(path) {
    const url = `${apiBaseUrl}/repos/${repository}${path}`;
    const response = await fetchImpl(url, { headers });
    let text = '';
    let data = null;

    if (typeof response.text === 'function') {
      text = await response.text();
      data = text ? JSON.parse(text) : null;
    } else if (typeof response.json === 'function') {
      data = await response.json();
    }

    if (!response.ok) {
      const error = new Error(
        `GitHub API GET ${url} failed (${response.status}): ${data?.message ?? text}`
      );
      error.status = response.status;
      throw error;
    }

    return data;
  }

  return {
    async compareCommits(baseSha, headSha) {
      const data = await requestJson(
        `/compare/${encodeURIComponent(baseSha)}...${encodeURIComponent(headSha)}`
      );
      return Array.isArray(data?.commits) ? data.commits : [];
    },
    async getPullRequest(prNumber) {
      return requestJson(`/pulls/${prNumber}`);
    },
    async listCommitPullRequests(commitSha) {
      const data = await requestJson(`/commits/${encodeURIComponent(commitSha)}/pulls`);
      return Array.isArray(data) ? data : [];
    },
  };
}

export async function resolveUrgentFixBypass({
  eventName,
  eventPayload,
  client = null,
  concurrency = DEFAULT_GITHUB_API_CONCURRENCY,
  onWarning = (message) => console.warn(message),
}) {
  if (eventName === 'pull_request') {
    const pr = eventPayload?.pull_request;
    const bypass = hasUrgentFixLabel(pr?.labels);
    const prNumber = Number(pr?.number);
    return {
      bypass,
      reason: bypass ? 'pull_request:label' : 'pull_request:no-urgent-fix-label',
      matchedPrNumbers: bypass && Number.isInteger(prNumber) && prNumber > 0 ? [prNumber] : [],
      inspectedPrNumbers: Number.isInteger(prNumber) && prNumber > 0 ? [prNumber] : [],
    };
  }

  if (eventName === 'merge_group') {
    const mergeGroup = eventPayload?.merge_group ?? {};
    let compareCommits = [];

    if (client && mergeGroup.base_sha && mergeGroup.head_sha) {
      try {
        compareCommits = await client.compareCommits(mergeGroup.base_sha, mergeGroup.head_sha);
      } catch (error) {
        onWarning(
          `⚠️ Could not compare ${mergeGroup.base_sha}...${mergeGroup.head_sha}: ${error.message}`
        );
      }
    }

    const candidateNumbers = new Set(extractPrNumbersFromMergeGroup(mergeGroup, compareCommits));

    if (client && typeof client.listCommitPullRequests === 'function') {
      const commitsNeedingLookup = compareCommits.filter((entry) => {
        const message = entry?.commit?.message ?? entry?.message ?? '';
        return Boolean(entry?.sha) && extractPrNumbersFromText(message).length === 0;
      });

      const commitPrResults = await mapWithConcurrency(
        commitsNeedingLookup,
        async (entry) => {
          const commitSha = entry.sha;
          try {
            const prs = await client.listCommitPullRequests(commitSha);
            return Array.isArray(prs) ? prs : [];
          } catch (error) {
            onWarning(`⚠️ Could not list PRs for commit ${commitSha}: ${error.message}`);
            return [];
          }
        },
        { concurrency }
      );

      for (const prs of commitPrResults) {
        for (const pr of prs) {
          const parsed = Number(pr?.number);
          if (Number.isInteger(parsed) && parsed > 0) {
            candidateNumbers.add(parsed);
          }
        }
      }
    }

    const inspectedPrNumbers = [...candidateNumbers].sort((a, b) => a - b);
    let matchedPrNumbers = [];

    if (client && inspectedPrNumbers.length > 0) {
      const prChecks = await mapWithConcurrency(
        inspectedPrNumbers,
        async (prNumber) => {
          try {
            const pr = await client.getPullRequest(prNumber);
            return hasUrgentFixLabel(pr?.labels) ? prNumber : null;
          } catch (error) {
            onWarning(`⚠️ Could not fetch PR #${prNumber}: ${error.message}`);
            return null;
          }
        },
        { concurrency }
      );

      matchedPrNumbers = prChecks.filter((prNumber) => prNumber !== null);
    }

    const bypass = matchedPrNumbers.length > 0;
    return {
      bypass,
      reason: bypass ? 'merge_group:pr-label' : 'merge_group:no-urgent-fix-label',
      matchedPrNumbers,
      inspectedPrNumbers,
    };
  }

  return {
    bypass: false,
    reason: 'unsupported-event',
    matchedPrNumbers: [],
    inspectedPrNumbers: [],
  };
}

function isExecutedDirectly() {
  if (!process.argv[1]) {
    return false;
  }
  return import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
}

if (isExecutedDirectly()) {
  const eventName = String(process.env.GITHUB_EVENT_NAME ?? '').trim();
  const eventPath = process.env.GITHUB_EVENT_PATH;
  const eventPayload = eventPath ? JSON.parse(readFileSync(eventPath, 'utf8')) : {};

  let client = null;
  if (eventName === 'merge_group' && process.env.GITHUB_TOKEN && process.env.GITHUB_REPOSITORY) {
    client = createGitHubMergeGroupClient({
      token: process.env.GITHUB_TOKEN,
      repository: process.env.GITHUB_REPOSITORY,
    });
  }

  const result = await resolveUrgentFixBypass({ eventName, eventPayload, client });
  const outputValue = result.bypass ? 'true' : 'false';

  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `urgent_fix_bypass=${outputValue}\n`, 'utf8');
  }

  console.log(
    `URGENT_FIX_BYPASS=${outputValue} (${result.reason}; inspected=${result.inspectedPrNumbers.join(',') || 'none'}; matched=${result.matchedPrNumbers.join(',') || 'none'})`
  );
}

import { describe, expect, it, vi } from 'vitest';
import {
  extractPrNumbersFromMergeGroup,
  extractPrNumbersFromText,
  hasUrgentFixLabel,
  resolveUrgentFixBypass,
} from './resolve-urgent-fix-bypass.mjs';

describe('resolve-urgent-fix-bypass', () => {
  it('detects urgent-fix label across string and GitHub label object formats', () => {
    expect(hasUrgentFixLabel(['bug', 'urgent-fix'])).toBe(true);
    expect(hasUrgentFixLabel([{ name: 'priority:p0' }, { name: 'URGENT-FIX' }])).toBe(true);
    expect(hasUrgentFixLabel([{ name: 'priority:p0' }, { name: 'hotfix' }])).toBe(false);
    expect(hasUrgentFixLabel(null)).toBe(false);
  });

  it('extracts PR numbers from merge and squash commit messages', () => {
    expect(
      extractPrNumbersFromText(
        'Merge pull request #195 from Gaspar1992/fix\n\nfix: patch bundle (#180)'
      )
    ).toEqual([180, 195]);
  });

  it('extracts PR numbers from merge_group head_ref, head_commit, and compare commits', () => {
    const prNumbers = extractPrNumbersFromMergeGroup(
      {
        head_ref: 'refs/heads/gh-readonly-queue/main/pr-210-3fdf8f3',
        head_commit: {
          message: 'Merge pull request #210 from Gaspar1992/hotfix',
        },
      },
      [
        { sha: 'aaa', commit: { message: 'feat: first change (#208)' } },
        { sha: 'bbb', commit: { message: 'fix: urgent fix (#210)' } },
      ]
    );

    expect(prNumbers).toEqual([208, 210]);
  });

  it('enables bypass on pull_request events with urgent-fix label', async () => {
    const result = await resolveUrgentFixBypass({
      eventName: 'pull_request',
      eventPayload: {
        pull_request: {
          number: 215,
          labels: [{ name: 'priority:p0' }, { name: 'urgent-fix' }],
        },
      },
    });

    expect(result).toEqual({
      bypass: true,
      reason: 'pull_request:label',
      matchedPrNumbers: [215],
      inspectedPrNumbers: [215],
    });
  });

  it('disables bypass on pull_request events without urgent-fix label', async () => {
    const result = await resolveUrgentFixBypass({
      eventName: 'pull_request',
      eventPayload: {
        pull_request: {
          number: 216,
          labels: [{ name: 'priority:p1' }],
        },
      },
    });

    expect(result.bypass).toBe(false);
    expect(result.matchedPrNumbers).toEqual([]);
  });

  it('enables bypass on merge_group when any queued PR carries the urgent-fix label', async () => {
    const client = {
      compareCommits: vi.fn().mockResolvedValue([
        { sha: 'c1', commit: { message: 'feat: regular PR (#201)' } },
        { sha: 'c2', commit: { message: 'fix: p0 hotfix (#202)' } },
      ]),
      getPullRequest: vi.fn().mockImplementation(async (prNumber) => {
        if (prNumber === 202) {
          return { number: 202, labels: [{ name: 'priority:p0' }, { name: 'urgent-fix' }] };
        }
        return { number: prNumber, labels: [{ name: 'surface:hero' }] };
      }),
      listCommitPullRequests: vi.fn().mockResolvedValue([]),
    };

    const result = await resolveUrgentFixBypass({
      eventName: 'merge_group',
      eventPayload: {
        merge_group: {
          base_sha: 'base123',
          head_sha: 'head456',
          head_ref: 'refs/heads/gh-readonly-queue/main/pr-201-head456',
          head_commit: { message: 'Merge group for batch' },
        },
      },
      client,
    });

    expect(client.compareCommits).toHaveBeenCalledWith('base123', 'head456');
    expect(result).toEqual({
      bypass: true,
      reason: 'merge_group:pr-label',
      matchedPrNumbers: [202],
      inspectedPrNumbers: [201, 202],
    });
  });

  it('falls back to head_ref when compareCommits fails during merge_group', async () => {
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const client = {
      compareCommits: vi.fn().mockRejectedValue(new Error('404 Not Found')),
      getPullRequest: vi.fn().mockResolvedValue({
        number: 220,
        labels: [{ name: 'urgent-fix' }],
      }),
    };

    const result = await resolveUrgentFixBypass({
      eventName: 'merge_group',
      eventPayload: {
        merge_group: {
          base_sha: 'base123',
          head_sha: 'head456',
          head_ref: 'refs/heads/gh-readonly-queue/main/pr-220-head456',
        },
      },
      client,
    });

    warnSpy.mockRestore();
    expect(result.bypass).toBe(true);
    expect(result.matchedPrNumbers).toEqual([220]);
  });

  it('falls back to commit PR lookup when a merge_group commit omits PR numbers', async () => {
    const client = {
      compareCommits: vi
        .fn()
        .mockResolvedValue([
          { sha: 'deadbeef', commit: { message: 'hotfix: emergency patch without PR suffix' } },
        ]),
      listCommitPullRequests: vi.fn().mockResolvedValue([{ number: 230 }]),
      getPullRequest: vi.fn().mockResolvedValue({
        number: 230,
        labels: [{ name: 'urgent-fix' }],
      }),
    };

    const result = await resolveUrgentFixBypass({
      eventName: 'merge_group',
      eventPayload: {
        merge_group: {
          base_sha: 'base123',
          head_sha: 'head456',
          head_ref: 'refs/heads/gh-readonly-queue/main/batch-head456',
        },
      },
      client,
    });

    expect(client.listCommitPullRequests).toHaveBeenCalledWith('deadbeef');
    expect(result.bypass).toBe(true);
    expect(result.matchedPrNumbers).toEqual([230]);
  });

  it('disables bypass on push events', async () => {
    const result = await resolveUrgentFixBypass({
      eventName: 'push',
      eventPayload: {},
    });

    expect(result.bypass).toBe(false);
    expect(result.reason).toBe('unsupported-event');
  });

  it('bounds concurrent commit and PR lookups during merge_group while preserving deterministic order and per-item resilience', async () => {
    const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const cap = 3;

    let activeInFlight = 0;
    let maxInFlight = 0;
    const trackCall = async (ms, fn) => {
      activeInFlight += 1;
      maxInFlight = Math.max(maxInFlight, activeInFlight);
      try {
        await delay(ms);
        return fn();
      } finally {
        activeInFlight -= 1;
      }
    };

    const commitToPr = new Map([
      ['sha-1', [{ number: 305 }]],
      ['sha-2', [{ number: 302 }]],
      ['sha-3', [{ number: 304 }]],
      ['sha-4', [{ number: 301 }]],
      ['sha-5', [{ number: 303 }]],
    ]);

    const prDelays = new Map([
      [301, 35],
      [302, 10],
      [303, 25],
      [304, 15],
      [305, 5],
    ]);

    const client = {
      compareCommits: vi.fn(() =>
        trackCall(10, () =>
          [...commitToPr.keys()].map((sha) => ({
            sha,
            commit: { message: `chore: commit ${sha} without PR suffix` },
          }))
        )
      ),
      listCommitPullRequests: vi.fn((sha) =>
        trackCall(20, () => {
          if (sha === 'sha-3') {
            throw new Error('transient 502');
          }
          return commitToPr.get(sha) ?? [];
        })
      ),
      getPullRequest: vi.fn((prNumber) =>
        trackCall(prDelays.get(prNumber) ?? 15, () => {
          if (prNumber === 303) {
            throw new Error('transient 500');
          }
          const labels =
            prNumber === 301 || prNumber === 305 ? [{ name: 'urgent-fix' }] : [{ name: 'chore' }];
          return { number: prNumber, labels };
        })
      ),
    };

    const result = await resolveUrgentFixBypass({
      eventName: 'merge_group',
      eventPayload: {
        merge_group: {
          base_sha: 'base123',
          head_sha: 'head456',
          head_ref: 'refs/heads/gh-readonly-queue/main/batch-head456',
        },
      },
      client,
      concurrency: cap,
    });

    warnSpy.mockRestore();
    expect(maxInFlight).toBeGreaterThan(1);
    expect(maxInFlight).toBeLessThanOrEqual(cap);
    expect(result).toEqual({
      bypass: true,
      reason: 'merge_group:pr-label',
      inspectedPrNumbers: [301, 302, 303, 305],
      matchedPrNumbers: [301, 305],
    });
  });
});

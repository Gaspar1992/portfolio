import { describe, expect, it, vi } from 'vitest';
import {
  createConcurrencyLimiter,
  DEFAULT_GITHUB_API_CONCURRENCY,
  limitClientMethods,
  mapWithConcurrency,
  syncLabelsConcurrently,
} from './github-api-concurrency.mjs';

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

describe('github-api-concurrency', () => {
  it('defaults concurrency cap to 4', () => {
    expect(DEFAULT_GITHUB_API_CONCURRENCY).toBe(4);
  });

  it('returns an empty array for empty input', async () => {
    const mapper = vi.fn();
    expect(await mapWithConcurrency([], mapper)).toEqual([]);
    expect(mapper).not.toHaveBeenCalled();
  });

  it('enforces the configured concurrency cap and preserves input order', async () => {
    const items = [10, 20, 30, 40, 50, 60, 70, 80];
    const delays = new Map([
      [10, 45],
      [20, 10],
      [30, 35],
      [40, 5],
      [50, 25],
      [60, 15],
      [70, 20],
      [80, 5],
    ]);

    let active = 0;
    let maxActive = 0;

    const results = await mapWithConcurrency(
      items,
      async (item, index) => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        try {
          await delay(delays.get(item));
          return `${index}:${item * 2}`;
        } finally {
          active -= 1;
        }
      },
      { concurrency: 3 }
    );

    expect(maxActive).toBeGreaterThan(1);
    expect(maxActive).toBeLessThanOrEqual(3);
    expect(results).toEqual(['0:20', '1:40', '2:60', '3:80', '4:100', '5:120', '6:140', '7:160']);
  });

  it('accepts Set iterables and numeric concurrency overrides', async () => {
    const input = new Set(['a', 'b', 'c', 'd', 'e']);
    let active = 0;
    let maxActive = 0;

    const results = await mapWithConcurrency(
      input,
      async (item) => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        try {
          await delay(15);
          return item.toUpperCase();
        } finally {
          active -= 1;
        }
      },
      2
    );

    expect(maxActive).toBe(2);
    expect(results).toEqual(['A', 'B', 'C', 'D', 'E']);
  });

  it('propagates errors and stops claiming remaining work after a failure', async () => {
    const started = [];

    await expect(
      mapWithConcurrency(
        [1, 2, 3, 4, 5, 6],
        async (item) => {
          started.push(item);
          await delay(10);
          if (item === 2) {
            throw new Error('boom on item 2');
          }
          return item;
        },
        { concurrency: 2 }
      )
    ).rejects.toThrow('boom on item 2');

    expect(started.length).toBeLessThan(6);
  });

  it('rejects invalid concurrency values with RangeError', async () => {
    await expect(mapWithConcurrency([1], async (x) => x, { concurrency: 0 })).rejects.toThrow(
      RangeError
    );
    await expect(mapWithConcurrency([1], async (x) => x, { concurrency: -2 })).rejects.toThrow(
      RangeError
    );
    await expect(
      mapWithConcurrency([1], async (x) => x, { concurrency: Number.NaN })
    ).rejects.toThrow(RangeError);
    expect(() => createConcurrencyLimiter(0)).toThrow(RangeError);
  });

  it('runs addLabels and removeLabel concurrently within cap in syncLabelsConcurrently', async () => {
    let active = 0;
    let maxActive = 0;
    const removed = [];
    const added = [];

    const client = {
      addLabels: vi.fn(async (_prNumber, labels) => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        try {
          await delay(25);
          added.push(...labels);
        } finally {
          active -= 1;
        }
      }),
      removeLabel: vi.fn(async (_prNumber, label) => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        try {
          await delay(25);
          removed.push(label);
        } finally {
          active -= 1;
        }
      }),
    };

    const diff = {
      toAdd: ['surface:hero', 'overlap:detected'],
      toRemove: ['surface:old-1', 'surface:old-2', 'surface:old-3', 'surface:old-4'],
    };

    const returned = await syncLabelsConcurrently(client, 42, diff, { concurrency: 3 });

    expect(returned).toBe(diff);
    expect(maxActive).toBeGreaterThan(1);
    expect(maxActive).toBeLessThanOrEqual(3);
    expect(added).toEqual(['surface:hero', 'overlap:detected']);
    expect(removed).toHaveLength(4);
    expect(removed).toEqual(expect.arrayContaining(diff.toRemove));
  });

  it('does not invoke client methods when syncLabelsConcurrently receives an empty diff', async () => {
    const client = {
      addLabels: vi.fn(),
      removeLabel: vi.fn(),
    };

    const diff = { toAdd: [], toRemove: [] };
    const returned = await syncLabelsConcurrently(client, 42, diff);

    expect(returned).toBe(diff);
    expect(client.addLabels).not.toHaveBeenCalled();
    expect(client.removeLabel).not.toHaveBeenCalled();
  });

  it('enforces a global cap across nested client calls with limitClientMethods', async () => {
    let active = 0;
    let maxActive = 0;

    const rawClient = {
      callA: vi.fn(async (id) => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        try {
          await delay(20);
          return `A:${id}`;
        } finally {
          active -= 1;
        }
      }),
      callB: vi.fn(async (id) => {
        active += 1;
        maxActive = Math.max(maxActive, active);
        try {
          await delay(20);
          return `B:${id}`;
        } finally {
          active -= 1;
        }
      }),
    };

    const limitedClient = limitClientMethods(rawClient, 3);
    const results = await mapWithConcurrency(
      [1, 2, 3, 4],
      async (id) => Promise.all([limitedClient.callA(id), limitedClient.callB(id)]),
      { concurrency: 4 }
    );

    expect(maxActive).toBe(3);
    expect(results).toEqual([
      ['A:1', 'B:1'],
      ['A:2', 'B:2'],
      ['A:3', 'B:3'],
      ['A:4', 'B:4'],
    ]);
  });
});

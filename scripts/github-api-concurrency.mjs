/**
 * Shared zero-dependency bounded-concurrency helper for GitHub REST API scripts.
 *
 * Bounds concurrent in-flight API requests (default: 4) to avoid GitHub secondary
 * rate limits while eliminating serial request waterfalls across CI workflows.
 */

export const DEFAULT_GITHUB_API_CONCURRENCY = 4;

function normalizeConcurrency(options) {
  const raw =
    typeof options === 'number'
      ? options
      : (options?.concurrency ?? DEFAULT_GITHUB_API_CONCURRENCY);

  if (!Number.isFinite(raw) || raw < 1) {
    throw new RangeError(
      `Expected concurrency to be a positive finite number, received ${String(raw)}.`
    );
  }

  return Math.floor(raw);
}

/**
 * Creates a FIFO concurrency limiter (semaphore) that ensures at most `concurrency`
 * async tasks execute simultaneously.
 */
export function createConcurrencyLimiter(concurrency = DEFAULT_GITHUB_API_CONCURRENCY) {
  const limit = normalizeConcurrency(concurrency);
  let activeCount = 0;
  const queue = [];

  const runNext = () => {
    if (activeCount >= limit || queue.length === 0) {
      return;
    }

    const { task, resolve, reject } = queue.shift();
    activeCount += 1;

    Promise.resolve()
      .then(task)
      .then(resolve, reject)
      .finally(() => {
        activeCount -= 1;
        runNext();
      });
  };

  return function limitTask(task) {
    return new Promise((resolve, reject) => {
      queue.push({ task, resolve, reject });
      runNext();
    });
  };
}

/**
 * Wraps every function property on a GitHub client object with a shared
 * concurrency limiter so nested concurrent operations never exceed the cap.
 */
export function limitClientMethods(client, concurrency = DEFAULT_GITHUB_API_CONCURRENCY) {
  if (!client || typeof client !== 'object') {
    return client;
  }

  const limitTask = createConcurrencyLimiter(concurrency);
  const wrapped = { ...client };

  for (const [key, value] of Object.entries(client)) {
    if (typeof value === 'function') {
      wrapped[key] = (...args) => limitTask(() => value.apply(client, args));
    }
  }

  return wrapped;
}

/**
 * Maps an iterable through an async `mapper` using a bounded worker pool.
 * Preserves input order in the returned array and propagates the first error.
 */
export async function mapWithConcurrency(items, mapper, options = {}) {
  const list = Array.from(items ?? []);
  if (list.length === 0) {
    return [];
  }

  const concurrency = normalizeConcurrency(options);
  const workerCount = Math.min(concurrency, list.length);
  const results = new Array(list.length);
  let nextIndex = 0;
  let failed = false;

  const worker = async () => {
    while (!failed) {
      const currentIndex = nextIndex;
      if (currentIndex >= list.length) {
        return;
      }
      nextIndex += 1;

      try {
        results[currentIndex] = await mapper(list[currentIndex], currentIndex);
      } catch (error) {
        failed = true;
        throw error;
      }
    }
  };

  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}

/**
 * Runs `addLabels` (if needed) and all `removeLabel` mutations concurrently
 * under the configured concurrency cap, returning the original `diff`.
 */
export async function syncLabelsConcurrently(client, prNumber, diff, options = {}) {
  const tasks = [];

  if (Array.isArray(diff?.toAdd) && diff.toAdd.length > 0) {
    tasks.push(() => client.addLabels(prNumber, diff.toAdd));
  }

  if (Array.isArray(diff?.toRemove)) {
    for (const label of diff.toRemove) {
      tasks.push(() => client.removeLabel(prNumber, label));
    }
  }

  if (tasks.length > 0) {
    await mapWithConcurrency(tasks, (task) => task(), options);
  }

  return diff;
}

import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { expect, test } from '@playwright/test';

const DIST_DIR = path.resolve(process.cwd(), 'dist/portfolio/browser');
const DIST_INDEX = path.join(DIST_DIR, 'index.html');
const CHUNK_URL_RE = /\/chunk-[^/?]+\.js(\?|$)/;

const MIME_TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
};

/**
 * E2E Test: Deferred View Loading & Error Fallbacks
 * Verifies chunk-failure error cards, direct EN/ES CV download links on Playbill failure,
 * Escape/Close dismissal with trigger focus restoration, and in-place chunk retry without reload.
 *
 * Runs against the production bundle (`dist/portfolio/browser` mounted at `/portfolio/`)
 * because `ng serve` eagerly bundles `@defer` targets in dev mode.
 */
test.describe('Deferred View Fallback E2E Tests', () => {
  test.skip(
    !fs.existsSync(DIST_INDEX),
    'Requires production bundle (pnpm run build:prod) to exercise @defer chunk-failure fallbacks'
  );

  let server: http.Server | null = null;
  let baseUrl = '';

  test.beforeAll(async () => {
    if (!fs.existsSync(DIST_INDEX)) return;
    server = http.createServer((req, res) => {
      const urlPath = (req.url || '/').split('?')[0];
      let rel = urlPath.startsWith('/portfolio/')
        ? urlPath.slice('/portfolio/'.length)
        : urlPath.replace(/^\/+/, '');
      if (!rel || rel.endsWith('/')) rel += 'index.html';
      const filePath = path.join(DIST_DIR, rel);
      if (
        !filePath.startsWith(DIST_DIR) ||
        !fs.existsSync(filePath) ||
        fs.statSync(filePath).isDirectory()
      ) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(filePath);
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
      fs.createReadStream(filePath).pipe(res);
    });
    await new Promise<void>((resolve) => server?.listen(0, '127.0.0.1', resolve));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}/portfolio/`;
  });

  test.afterAll(async () => {
    if (server) {
      await new Promise<void>((resolve) => server?.close(() => resolve()));
      server = null;
    }
  });

  async function waitForIdlePrefetch(page: import('@playwright/test').Page): Promise<void> {
    await page.evaluate(
      () =>
        new Promise<void>((resolve) => {
          const idle = (window as Window & { requestIdleCallback?: (cb: () => void) => number })
            .requestIdleCallback;
          if (typeof idle === 'function') {
            idle(() => resolve());
          } else {
            setTimeout(resolve, 50);
          }
        })
    );
    await page.waitForLoadState('networkidle');
  }

  test('Playbill Dossier fallback exposes working EN/ES CV PDF links and recovers in-place on Retry', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await waitForIdlePrefetch(page);

    let navigations = 0;
    page.on('framenavigated', () => {
      navigations += 1;
    });

    let blockChunks = true;
    await page.route(CHUNK_URL_RE, (route) =>
      blockChunks ? route.abort('failed') : route.continue()
    );

    const trigger = page.locator('app-playbill-trigger-button button >> visible=true').first();
    await trigger.click();

    const errorFallback = page.locator('[data-testid="playbill-defer-error"]');
    await expect(errorFallback).toBeVisible();
    await expect(errorFallback.locator('#playbill-dossier-dialog[role="alert"]')).toBeVisible();

    const cvEnLink = errorFallback.locator('[data-testid="playbill-defer-cv-en"]');
    const cvEsLink = errorFallback.locator('[data-testid="playbill-defer-cv-es"]');
    await expect(cvEnLink).toBeVisible();
    await expect(cvEsLink).toBeVisible();

    const enHref = await cvEnLink.getAttribute('href');
    const esHref = await cvEsLink.getAttribute('href');
    expect(enHref).toBeTruthy();
    expect(esHref).toBeTruthy();

    const enResponse = await page.request.get(new URL(enHref as string, baseUrl).toString());
    const esResponse = await page.request.get(new URL(esHref as string, baseUrl).toString());
    expect(enResponse.status()).toBe(200);
    expect(esResponse.status()).toBe(200);

    blockChunks = false;
    await errorFallback.locator('[data-testid="playbill-defer-retry"]').click();

    await expect(
      page.locator('app-playbill-dossier [data-testid="playbill-dossier-dialog"]')
    ).toBeVisible();
    expect(navigations).toBe(0);
  });

  test('Keyboard Shortcuts fallback dismisses cleanly, restores focus to toggle, and retries in-place', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await waitForIdlePrefetch(page);

    let blockChunks = true;
    await page.route(CHUNK_URL_RE, (route) =>
      blockChunks ? route.abort('failed') : route.continue()
    );

    const kbToggle = page.locator('.keyboard-toggle');
    await kbToggle.click();

    const errorFallback = page.locator('[data-testid="keyboard-shortcuts-defer-error"]');
    await expect(errorFallback).toBeVisible();
    await expect(errorFallback.locator('#keyboard-panel[role="alert"]')).toBeVisible();

    await errorFallback.locator('[data-testid="keyboard-shortcuts-defer-close"]').click();
    await expect(errorFallback).toBeHidden();
    await expect(kbToggle).toBeVisible();
    await expect(kbToggle).toBeFocused();

    await kbToggle.click();
    await expect(errorFallback).toBeVisible();

    blockChunks = false;
    await errorFallback.locator('[data-testid="keyboard-shortcuts-defer-retry"]').click();
    await expect(page.locator('app-keyboard-shortcuts #keyboard-panel')).toBeVisible();
  });

  test('Reel Index fallback dismisses on Escape and restores focus to trigger', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(baseUrl, { waitUntil: 'networkidle' });
    await waitForIdlePrefetch(page);

    await page.route(CHUNK_URL_RE, (route) => route.abort('failed'));

    const reelTrigger = page.locator('[data-testid="reel-index-trigger"]');
    await reelTrigger.click();

    const errorFallback = page.locator('[data-testid="reel-index-defer-error"]');
    await expect(page.locator('#reel-index-dialog')).toBeVisible();
    await expect(errorFallback).toBeVisible();
    await expect(errorFallback).toHaveAttribute('role', 'alert');

    await page.keyboard.press('Escape');
    await expect(errorFallback).toBeHidden();
    await expect(reelTrigger).toBeFocused();
  });

  test('Projects archive inline fallback recovers in-place on Retry', async ({ page }) => {
    const statsPath = path.resolve(DIST_DIR, '..', 'browser-stats.json');
    let archiveChunkName = '';
    if (fs.existsSync(statsPath)) {
      const stats = JSON.parse(fs.readFileSync(statsPath, 'utf8')) as {
        outputs?: Record<string, { inputs?: Record<string, unknown> }>;
      };
      for (const [outputKey, meta] of Object.entries(stats.outputs ?? {})) {
        if (
          Object.keys(meta?.inputs ?? {}).some((input) =>
            input.includes('project-archive-grid.component.ts')
          )
        ) {
          archiveChunkName = path.basename(outputKey);
          break;
        }
      }
    }
    expect(archiveChunkName).toMatch(/^chunk-[^/?]+\.js$/);

    let blockChunks = true;
    await page.route(
      (url) => url.pathname.endsWith(`/${archiveChunkName}`),
      (route) => (blockChunks ? route.abort('failed') : route.continue())
    );

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${baseUrl}#projects`, { waitUntil: 'networkidle' });
    await expect(page.locator('app-projects')).toBeVisible();

    const archiveToggle = page.locator('[data-testid="projects-archive-toggle"]');
    await archiveToggle.scrollIntoViewIfNeeded();
    await archiveToggle.click();

    const archiveError = page.locator('[data-testid="project-archive-defer-error"]');
    await expect(archiveError).toBeVisible();
    await expect(archiveError.locator('[role="alert"]')).toBeVisible();

    blockChunks = false;
    await archiveError.locator('[data-testid="project-archive-defer-retry"]').click();
    await expect(page.locator('app-project-archive-grid')).toBeVisible();
  });
});

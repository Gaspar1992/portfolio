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

  test('Playbill Dossier fallback exposes working EN/ES CV PDF links and recovers in-place on Retry', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(baseUrl, { waitUntil: 'networkidle' });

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
    await expect(
      errorFallback.locator('#playbill-dossier-dialog[role="dialog"][aria-modal="true"]')
    ).toBeVisible();
    await expect(errorFallback.locator('#playbill-dossier-dialog [role="alert"]')).toBeVisible();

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

    let blockChunks = true;
    await page.route(CHUNK_URL_RE, (route) =>
      blockChunks ? route.abort('failed') : route.continue()
    );

    const kbToggle = page.locator('.keyboard-toggle');
    await kbToggle.click();

    const errorFallback = page.locator('[data-testid="keyboard-shortcuts-defer-error"]');
    await expect(errorFallback).toBeVisible();
    await expect(
      errorFallback.locator('#keyboard-panel[role="dialog"][aria-modal="true"]')
    ).toBeVisible();
    await expect(errorFallback.locator('#keyboard-panel [role="alert"]')).toBeVisible();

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

  test('WebMCP Inspector shows loading and error fallbacks and recovers in-place on Retry', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${baseUrl}#projects`, { waitUntil: 'networkidle' });
    await expect(page.locator('app-projects')).toBeVisible();

    const aiProjectTab = page.locator('#project-tab-proj-ai-systems-mcps');
    await expect(aiProjectTab).toBeVisible();
    await aiProjectTab.click();

    let navigations = 0;
    page.on('framenavigated', () => {
      navigations += 1;
    });

    let mode: 'stall' | 'fail' | 'allow' = 'stall';
    let releaseStall: (() => void) | null = null;
    await page.route(CHUNK_URL_RE, async (route) => {
      if (mode === 'stall') {
        await new Promise<void>((resolve) => {
          releaseStall = resolve;
        });
        await route.abort('failed');
        return;
      }
      if (mode === 'fail') {
        await route.abort('failed');
        return;
      }
      await route.continue();
    });

    const trigger = page.locator('[data-testid="project-inspect-webmcp-btn"]').first();
    await trigger.scrollIntoViewIfNeeded();
    await trigger.click();

    const loadingFallback = page.locator('[data-testid="webmcp-defer-loading"]');
    await expect(loadingFallback).toBeVisible();
    await expect(
      loadingFallback.locator('#webmcp-inspector-dialog[role="dialog"][aria-modal="true"]')
    ).toBeVisible();
    await expect(loadingFallback.locator('#webmcp-inspector-dialog [role="status"]')).toBeVisible();
    const loadingClose = loadingFallback.locator('[data-testid="webmcp-defer-close"]');
    await expect(loadingClose).toBeVisible();
    await expect(loadingClose).toBeFocused();

    mode = 'fail';
    releaseStall?.();

    const errorFallback = page.locator('[data-testid="webmcp-defer-error"]');
    await expect(errorFallback).toBeVisible();
    await expect(
      errorFallback.locator('#webmcp-inspector-dialog[role="dialog"][aria-modal="true"]')
    ).toBeVisible();
    await expect(errorFallback.locator('#webmcp-inspector-dialog [role="alert"]')).toBeVisible();
    await expect(errorFallback.locator('[data-testid="webmcp-defer-retry"]')).toBeVisible();
    await expect(errorFallback.locator('[data-testid="webmcp-defer-reload"]')).toBeVisible();
    await expect(errorFallback.locator('[data-testid="webmcp-defer-close"]')).toBeVisible();

    mode = 'allow';
    await errorFallback.locator('[data-testid="webmcp-defer-retry"]').click();

    await expect(
      page.locator('app-web-mcp-inspector-modal [data-testid="webmcp-inspector-dialog"]')
    ).toBeVisible();
    expect(navigations).toBe(0);
  });

  test('Modal loading fallbacks trap Tab on the Close button and restore focus to trigger on Close or Escape', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(baseUrl, { waitUntil: 'networkidle' });

    const pendingReleases: Array<() => void> = [];
    await page.route(CHUNK_URL_RE, async (route) => {
      await new Promise<void>((resolve) => {
        pendingReleases.push(resolve);
      });
      await route.abort('failed');
    });

    // Playbill loading focus containment + Escape restore
    const playbillTrigger = page
      .locator('app-playbill-trigger-button button >> visible=true')
      .first();
    await playbillTrigger.click();

    const pbLoading = page.locator('[data-testid="playbill-defer-loading"]');
    await expect(pbLoading).toBeVisible();
    const pbClose = pbLoading.locator('[data-testid="playbill-defer-close"]');
    await expect(pbClose).toBeVisible();
    await expect(pbClose).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(pbClose).toBeFocused();
    await page.keyboard.press('Shift+Tab');
    await expect(pbClose).toBeFocused();

    await page.keyboard.press('Escape');
    await expect(pbLoading).toBeHidden();
    await expect(playbillTrigger).toBeFocused();

    // Keyboard Shortcuts loading focus containment + Close button restore
    const kbToggle = page.locator('.keyboard-toggle');
    await kbToggle.click();

    const kbLoading = page.locator('[data-testid="keyboard-shortcuts-defer-loading"]');
    await expect(kbLoading).toBeVisible();
    const kbClose = kbLoading.locator('[data-testid="keyboard-shortcuts-defer-close"]');
    await expect(kbClose).toBeVisible();
    await expect(kbClose).toBeFocused();

    await page.keyboard.press('Tab');
    await expect(kbClose).toBeFocused();

    await kbClose.click();
    await expect(kbLoading).toBeHidden();
    await expect(kbToggle).toBeVisible();
    await expect(kbToggle).toBeFocused();

    for (const release of pendingReleases) release();
  });

  test('Playbill error card stays within 667x375 landscape viewport with scrollable access to all actions', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 667, height: 375 });
    await page.goto(baseUrl, { waitUntil: 'networkidle' });

    await page.route(CHUNK_URL_RE, (route) => route.abort('failed'));

    const trigger = page.locator('app-playbill-trigger-button button >> visible=true').first();
    await trigger.click();

    const errorFallback = page.locator('[data-testid="playbill-defer-error"]');
    await expect(errorFallback).toBeVisible();

    const card = errorFallback.locator('#playbill-dossier-dialog');
    const cardMetrics = await card.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      return {
        top: rect.top,
        bottom: rect.bottom,
        overflowY: style.overflowY,
      };
    });
    expect(cardMetrics.top).toBeGreaterThanOrEqual(0);
    expect(cardMetrics.bottom).toBeLessThanOrEqual(375);
    expect(cardMetrics.overflowY).toBe('auto');

    for (const testId of [
      'playbill-defer-cv-en',
      'playbill-defer-cv-es',
      'playbill-defer-retry',
      'playbill-defer-reload',
      'playbill-defer-close',
    ]) {
      const action = errorFallback.locator(`[data-testid="${testId}"]`);
      await action.scrollIntoViewIfNeeded();
      await expect(action).toBeVisible();
      const box = await action.boundingBox();
      expect(box).not.toBeNull();
      expect(box!.y).toBeGreaterThanOrEqual(0);
      expect(box!.y + box!.height).toBeLessThanOrEqual(375);
    }
  });

  test('Deferred portfolio sections expose Retry and Reload page and recover in-place without reloading', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });

    let blockChunks = false;
    await page.route(CHUNK_URL_RE, (route) =>
      blockChunks ? route.abort('failed') : route.continue()
    );

    await page.goto(baseUrl, { waitUntil: 'networkidle' });

    let navigations = 0;
    page.on('framenavigated', () => {
      navigations += 1;
    });

    blockChunks = true;
    await page.locator('a[href="#about"], button[title*="About"]').first().click();

    const aboutSection = page.locator('section#about[data-testid="about-section"]');
    const aboutRetry = aboutSection.locator('[data-testid="about-section-retry"]');
    const aboutReload = aboutSection.locator('[data-testid="about-section-reload"]');
    await expect(aboutRetry).toBeVisible();
    await expect(aboutReload).toBeVisible();

    navigations = 0;
    blockChunks = false;
    await aboutRetry.click();

    await expect(page.locator('app-about.cinema-slide')).toBeVisible();
    await expect(page.locator('app-about #about[data-testid="about-section"]')).toBeVisible();
    expect(navigations).toBe(0);
  });

  test('Reel Index fallback dismisses on Escape and restores focus to trigger', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(baseUrl, { waitUntil: 'networkidle' });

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
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto(`${baseUrl}#projects`, { waitUntil: 'networkidle' });
    await expect(page.locator('app-projects')).toBeVisible();

    let blockChunks = true;
    await page.route(CHUNK_URL_RE, (route) =>
      blockChunks ? route.abort('failed') : route.continue()
    );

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

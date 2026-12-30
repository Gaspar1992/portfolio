import { expect, type Page, test } from '@playwright/test';

type ChunkDecision = 'continue' | 'abort' | Promise<void>;

/**
 * Intercepts hashed Angular lazy chunks for the English (`profile.generated.json`)
 * and Spanish (`profile.generated.es.json`) full profile payloads regardless of
 * dev/prod chunk hash filenames.
 */
async function interceptProfileChunks(
  page: Page,
  handlers: {
    onEnglish?: () => ChunkDecision;
    onSpanish?: () => ChunkDecision;
  }
): Promise<void> {
  await page.route(/\.js(?:\?|$)/, async (route) => {
    const url = route.request().url();
    if (
      url.includes('/main') ||
      url.includes('polyfills') ||
      url.includes('@vite') ||
      url.includes('styles')
    ) {
      await route.continue();
      return;
    }

    const response = await route.fetch();
    const body = await response.text();

    const isProfileChunk = body.includes('grodriguez1992') && body.includes('certifications');
    const isSpanishChunk = isProfileChunk && body.includes('Arquitecto Front End');
    const isEnglishChunk =
      isProfileChunk && !isSpanishChunk && body.includes('Front End Architect');

    let decision: ChunkDecision = 'continue';
    if (isEnglishChunk && handlers.onEnglish) {
      decision = handlers.onEnglish();
    } else if (isSpanishChunk && handlers.onSpanish) {
      decision = handlers.onSpanish();
    }

    if (decision === 'abort') {
      await route.abort('failed');
      return;
    }

    if (decision !== 'continue') {
      await decision;
    }

    await route.fulfill({ response, body });
  });
}

test.describe('Profile Chunk Loading, Failure Recovery & Shell Resilience', () => {
  test('should show Art Deco error cards with zero false empties or uncaught rejections when English chunk aborts, and recover via Retry', async ({
    page,
  }) => {
    const pageErrors: string[] = [];
    const uncaughtConsoleErrors: string[] = [];

    page.on('pageerror', (err) => {
      pageErrors.push(err.message);
    });
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        // Browser emits a standard resource network error log for aborted routes,
        // but must never emit uncaught promise/module rejection errors.
        if (!text.includes('ERR_FAILED') && !text.includes('Failed to load resource')) {
          uncaughtConsoleErrors.push(text);
        }
      }
    });

    let abortEnglish = true;
    await interceptProfileChunks(page, {
      onEnglish: () => (abortEnglish ? 'abort' : 'continue'),
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('.cinema-screen-header');

    // Navigate to Projects (Reel 4)
    await page.keyboard.press('4');
    await expect(page.locator('app-projects')).toBeVisible();

    const projectsErrorCard = page.locator(
      '[data-testid="projects-section"] [data-testid="section-error-card"]'
    );
    await expect(projectsErrorCard).toBeVisible();
    await expect(projectsErrorCard).toHaveAttribute('role', 'alert');
    await expect(projectsErrorCard).toContainText(/Unable to load Featured Productions/i);
    await expect(page.locator('[data-testid="projects-empty"]')).toHaveCount(0);

    // Navigate to Education (Reel 6) and Certifications (Reel 7) — zero false empty states
    await page.keyboard.press('6');
    await expect(page.locator('app-education')).toBeVisible();
    await expect(
      page.locator('[data-testid="education-section"] [data-testid="section-error-card"]')
    ).toBeVisible();
    await expect(page.locator('[data-testid="education-empty"]')).toHaveCount(0);

    await page.keyboard.press('7');
    await expect(page.locator('app-certifications')).toBeVisible();
    await expect(
      page.locator('[data-testid="certifications-section"] [data-testid="section-error-card"]')
    ).toBeVisible();
    await expect(page.locator('[data-testid="certifications-empty"]')).toHaveCount(0);

    // Return to Projects, wait for reel transition to settle, then allow chunk to succeed and click Retry
    await page.keyboard.press('4');
    await expect(projectsErrorCard).toBeVisible();
    const retryBtn = page.locator(
      '[data-testid="projects-section"] [data-testid="section-retry-btn"]'
    );
    await retryBtn.focus();

    abortEnglish = false;
    await page.keyboard.press('Enter');

    await expect(page.locator('#projects-title')).toBeFocused();
    await expect(projectsErrorCard).toHaveCount(0);
    await expect(page.locator('[data-testid="projects-grid"]')).toBeVisible();

    expect(pageErrors).toEqual([]);
    expect(uncaughtConsoleErrors).toEqual([]);
  });

  test('should display Art Deco loading placeholder while English profile chunk is pending and replace it on resolve', async ({
    page,
  }) => {
    let releaseEnglishChunk!: () => void;
    const chunkGate = new Promise<void>((resolve) => {
      releaseEnglishChunk = resolve;
    });

    await interceptProfileChunks(page, {
      onEnglish: () => chunkGate,
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('.cinema-screen-header');

    await page.keyboard.press('4');
    await expect(page.locator('app-projects')).toBeVisible();

    const loadingState = page.locator(
      '[data-testid="projects-section"] [data-testid="section-loading-state"]'
    );
    const statusRegion = page.locator(
      '[data-testid="projects-section"] [data-testid="section-status-region"]'
    );
    await expect(loadingState).toBeVisible();
    await expect(loadingState).not.toHaveAttribute('aria-busy');
    await expect(statusRegion).toHaveAttribute('role', 'status');
    await expect(statusRegion).toHaveAttribute('aria-live', 'polite');
    await expect(statusRegion).not.toHaveAttribute('aria-busy');
    await expect(statusRegion).toContainText(/Loading Featured Productions/i);
    await expect(page.locator('[data-testid="projects-empty"]')).toHaveCount(0);

    releaseEnglishChunk();

    await expect(loadingState).toHaveCount(0);
    await expect(statusRegion).toHaveCount(1);
    await expect(statusRegion).toHaveText('');
    await expect(page.locator('[data-testid="projects-grid"]')).toBeVisible();
  });

  test('should keep English content readable with a Spanish inline retry banner when Spanish chunk aborts, and recover on Retry', async ({
    page,
  }) => {
    let abortSpanish = true;
    await interceptProfileChunks(page, {
      onSpanish: () => (abortSpanish ? 'abort' : 'continue'),
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('.cinema-screen-header');

    // Load Projects in English first
    await page.keyboard.press('4');
    await expect(page.locator('[data-testid="projects-grid"]')).toBeVisible();

    // Switch to Spanish while ES chunk aborts
    await page.locator('[data-testid="lang-switch-es"] >> visible=true').click();

    const localeBanner = page.locator(
      '[data-testid="projects-section"] [data-testid="locale-switch-error-banner"]'
    );
    await expect(localeBanner).toBeVisible();
    await expect(localeBanner).toHaveAttribute('role', 'alert');
    await expect(localeBanner).toContainText(/No se pudieron cargar los detalles en español/i);

    // Existing English project content remains visible
    await expect(page.locator('[data-testid="projects-grid"]')).toBeVisible();

    // Allow Spanish chunk and click Retry
    abortSpanish = false;
    const localeRetryBtn = page.locator(
      '[data-testid="projects-section"] [data-testid="locale-switch-retry-btn"]'
    );
    await localeRetryBtn.focus();
    await page.keyboard.press('Enter');

    await expect(page.locator('#projects-title')).toBeFocused();
    await expect(localeBanner).toHaveCount(0);
    await expect(page.locator('[data-testid="projects-section"] h2')).toContainText(
      /Proyectos Destacados/i
    );
    await expect(page.locator('[data-testid="projects-grid"]')).toBeVisible();
  });

  test('should render Contact links, location, and working Recruiter Brief copy from shell() while profile chunks are aborted in EN and ES', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      const copiedTexts: string[] = [];
      (window as unknown as { __copiedTexts: string[] }).__copiedTexts = copiedTexts;
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: async (text: string) => {
            copiedTexts.push(text);
          },
        },
        configurable: true,
      });
    });

    await interceptProfileChunks(page, {
      onEnglish: () => 'abort',
      onSpanish: () => 'abort',
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('.cinema-screen-header');

    // Jump straight to Contact (Reel 8)
    await page.keyboard.press('8');
    await expect(page.locator('app-contact')).toBeVisible();

    await expect(page.locator('[data-testid="contact-draft-primary-action"]')).toBeVisible();
    await expect(page.locator('[data-testid="contact-draft-primary-action"]')).toHaveAttribute(
      'href',
      /linkedin\.com/
    );
    await expect(page.locator('[data-testid="contact-linkedin"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="contact-playbill-btn"]')).toBeVisible();
    await expect(page.locator('[data-testid="contact-github"]')).toBeVisible();
    await expect(page.locator('[data-testid="contact-availability"]')).toContainText(
      /Alicante, Spain/i
    );

    const copyDraftBtn = page.locator('[data-testid="contact-copy-draft"]');
    await expect(copyDraftBtn).toBeVisible();
    await copyDraftBtn.click();

    await expect(copyDraftBtn).toContainText(/Draft Copied|Copied/i);
    const copiedEn = await page.evaluate(
      () => (window as unknown as { __copiedTexts: string[] }).__copiedTexts[0] ?? ''
    );
    expect(copiedEn).toContain('Architecture Advisory Inquiry');

    // Switch to Spanish while Spanish chunk is also aborted: Contact remains functional via shell()
    await page.locator('[data-testid="lang-switch-es"] >> visible=true').click();
    await expect(page.locator('[data-testid="contact-availability"]')).toContainText(/España/i);
    await expect(page.locator('[data-testid="contact-draft-primary-action"]')).toBeVisible();
    await expect(page.locator('[data-testid="contact-playbill-btn"]')).toBeVisible();
    await expect(page.locator('[data-testid="contact-github"]')).toBeVisible();

    await copyDraftBtn.click();
    const copiedCount = await page.evaluate(
      () => (window as unknown as { __copiedTexts: string[] }).__copiedTexts.length
    );
    expect(copiedCount).toBeGreaterThanOrEqual(2);
  });
});

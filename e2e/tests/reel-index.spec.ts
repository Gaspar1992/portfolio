import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const WCAG_22_TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] as const;

test.describe('Cinema Mode Reel Index & Navigable Hero Metrics', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('app-hero');
  });

  test('opens Reel Index via .screen-indicator and K, passes WCAG 2.2 AA in Sepia & Noir, and jumps to project and skill', async ({
    page,
  }) => {
    const trigger = page.locator('[data-testid="reel-index-trigger"]');
    await expect(trigger).toBeVisible();
    await expect(trigger).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('app-reel-index')).toHaveCount(0);
    await expect(page.locator('#reel-index-dialog')).toHaveCount(0);

    // Open via K shortcut
    await page.keyboard.press('k');
    const dialog = page.locator('#reel-index-dialog');
    await expect(dialog).toBeVisible();
    await expect(trigger).toHaveAttribute('aria-expanded', 'true');

    // Verify 9 reels, 3 featured productions, and 6 featured skills
    await expect(dialog.locator('.reel-index-reel-btn')).toHaveCount(9);
    await expect(dialog.locator('[data-testid="reel-index-reel-hero"]')).toHaveAttribute(
      'aria-current',
      'step'
    );
    await expect(dialog.locator('.reel-production-btn')).toHaveCount(3);
    await expect(dialog.locator('.reel-skill-btn')).toHaveCount(6);

    // WCAG 2.2 AA axe-core audit in Sepia
    const sepiaAxe = await new AxeBuilder({ page })
      .include('#reel-index-dialog')
      .withTags([...WCAG_22_TAGS])
      .analyze();
    expect(sepiaAxe.violations).toEqual([]);

    // Escape closes dialog and restores focus to trigger
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(trigger).toBeFocused();

    // Switch to Film Noir, reopen via trigger click, and run axe-core audit
    await page.keyboard.press('t');
    await expect(page.locator('.film-container')).toHaveAttribute('data-theme', 'noir');
    await trigger.click();
    await expect(dialog).toBeVisible();

    const noirAxe = await new AxeBuilder({ page })
      .include('#reel-index-dialog')
      .withTags([...WCAG_22_TAGS])
      .analyze();
    expect(noirAxe.violations).toEqual([]);

    // Select featured production "Angular & Nx Platform"
    await dialog.locator('[data-testid="reel-index-project-proj-angular-nx-platform"]').click();
    await expect(dialog).not.toBeVisible();
    await expect(page.locator('.screen-indicator')).toContainText(/REEL 04 \/ 09.*PROJECTS/i);
    await expect(page.locator('app-projects')).toBeVisible();
    await expect(page.locator('#project-panel-proj-angular-nx-platform')).toBeVisible();
    await expect(page.locator('#project-panel-proj-angular-nx-platform')).toBeFocused();
    await expect(trigger).not.toBeFocused();

    // Reopen via K and select skill "Architectural Design"
    await page.keyboard.press('k');
    await expect(dialog).toBeVisible();
    await dialog.locator('[data-testid="reel-index-skill-architectural-design"]').click();
    await expect(dialog).not.toBeVisible();
    await expect(page.locator('.screen-indicator')).toContainText(/REEL 05 \/ 09.*SKILLS/i);
    await expect(page.locator('app-skills')).toBeVisible();
    await expect(page.locator('#skill-evidence-panel')).toBeVisible();
    await expect(page.locator('#skill-evidence-panel')).toBeFocused();
    await expect(trigger).not.toBeFocused();

    // Reopen via trigger click and select a reel ("About")
    await trigger.click();
    await expect(dialog).toBeVisible();
    await dialog.locator('[data-testid="reel-index-reel-about"]').click();
    await expect(dialog).not.toBeVisible();
    await expect(page.locator('.screen-indicator')).toContainText(/REEL 02 \/ 09.*ABOUT/i);
    await expect(page.locator('app-about')).toBeVisible();
    await expect(page.locator('app-about h2').first()).toBeFocused();
    await expect(trigger).not.toBeFocused();
  });

  test('disables K when singleKeyShortcutsEnabled is false while keeping .screen-indicator button operational', async ({
    page,
  }) => {
    await page.locator('button.keyboard-toggle').click();
    const shortcutsPanel = page.locator('#keyboard-panel');
    await expect(shortcutsPanel).toBeVisible();
    await shortcutsPanel.locator('button.shortcuts-switch').click();
    await page.keyboard.press('Escape');
    await expect(shortcutsPanel).not.toBeVisible();

    // K does not open Reel Index when single-key shortcuts are disabled
    await page.keyboard.press('k');
    const dialog = page.locator('#reel-index-dialog');
    await expect(dialog).not.toBeVisible();

    // Clicking .screen-indicator still opens Reel Index
    const trigger = page.locator('[data-testid="reel-index-trigger"]');
    await trigger.click();
    await expect(dialog).toBeVisible();
    await dialog.locator('[data-testid="reel-index-reel-contact"]').click();
    await expect(dialog).not.toBeVisible();
    await expect(page.locator('.screen-indicator')).toContainText(/REEL 08 \/ 09.*CONTACT/i);
    await expect(trigger).not.toBeFocused();
    await expect
      .poll(() =>
        page.evaluate(() => {
          const active = document.activeElement;
          return Boolean(active?.closest('#contact, app-contact'));
        })
      )
      .toBe(true);
  });

  test('navigates and highlights target sections when activating Hero proof strip metrics', async ({
    page,
  }) => {
    const architectBtn = page.locator('[data-testid="hero-proof-btn-architect-since"]');
    await expect(architectBtn).toBeVisible();
    await architectBtn.click();

    await expect(page.locator('.screen-indicator')).toContainText(/REEL 03 \/ 09.*EXPERIENCE/i);
    await expect(page.locator('app-experience')).toBeVisible();
    await expect(page.locator('#experience-item-exp-001')).toBeVisible();

    // Return to Hero and click Featured Productions metric
    await page.keyboard.press('Home');
    await expect(page.locator('.screen-indicator')).toContainText(/REEL 01 \/ 09.*HOME/i);

    const projectsBtn = page.locator('[data-testid="hero-proof-btn-featured-productions"]');
    await expect(projectsBtn).toBeVisible();
    await projectsBtn.click();

    await expect(page.locator('.screen-indicator')).toContainText(/REEL 04 \/ 09.*PROJECTS/i);
    await expect(page.locator('app-projects')).toBeVisible();
  });

  test('keeps keyboard focus inside #reel-index-dialog on inline retry failure and success with persistent status region', async ({
    page,
  }) => {
    let abortEnglish = true;
    let englishAbortCount = 0;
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
      const isEnglishProfile =
        body.includes('grodriguez1992') &&
        body.includes('certifications') &&
        !body.includes('Arquitecto Front End') &&
        body.includes('Front End Architect');
      if (isEnglishProfile && abortEnglish) {
        englishAbortCount += 1;
        await route.abort('failed');
        return;
      }
      await route.fulfill({ response, body });
    });

    await page.goto('/');
    await page.waitForSelector('.cinema-screen-header');

    // Persistent defer status live region exists before opening Reel Index
    const deferStatus = page.locator('[data-testid="reel-index-defer-status"]');
    await expect(deferStatus).toHaveCount(1);
    await expect(deferStatus).toHaveAttribute('role', 'status');
    await expect(deferStatus).toHaveAttribute('aria-live', 'polite');

    // Open Reel Index via K shortcut while English profile chunk aborts
    await page.keyboard.press('k');
    const dialog = page.locator('#reel-index-dialog');
    await expect(dialog).toBeVisible();

    const productionsStatus = dialog.locator('[data-testid="reel-index-productions-status"]');
    await expect(productionsStatus).toHaveCount(1);
    await expect(productionsStatus).toHaveAttribute('role', 'status');
    await expect(productionsStatus).toHaveAttribute('aria-live', 'polite');

    const retryBtn = dialog.locator('[data-testid="reel-index-productions-retry"]');
    await expect(retryBtn).toBeVisible();

    // Retry while still failing: wait for the aborted chunk request before asserting post-failure state
    const abortsBeforeRetry = englishAbortCount;
    const retryRequestFailed = page.waitForEvent('requestfailed', (request) =>
      /\.js(?:\?|$)/.test(request.url())
    );
    await retryBtn.focus();
    await page.keyboard.press('Enter');
    await retryRequestFailed;
    await expect.poll(() => englishAbortCount).toBeGreaterThan(abortsBeforeRetry);
    await expect(dialog.locator('#reel-index-productions-heading')).toBeFocused();
    await expect(retryBtn).toBeVisible();
    await expect(retryBtn).toBeEnabled();

    const focusAfterFailure = await page.evaluate(() => ({
      id: document.activeElement?.id ?? '',
      insideDialog: Boolean(document.activeElement?.closest('#reel-index-dialog')),
    }));
    expect(focusAfterFailure).toEqual({
      id: 'reel-index-productions-heading',
      insideDialog: true,
    });

    // Retry with chunk allowed: focus stays on #reel-index-productions-heading inside dialog as productions render
    abortEnglish = false;
    await retryBtn.focus();
    await page.keyboard.press('Enter');
    await expect(dialog.locator('.reel-production-btn')).toHaveCount(3);

    const focusAfterSuccess = await page.evaluate(() => ({
      id: document.activeElement?.id ?? '',
      insideDialog: Boolean(document.activeElement?.closest('#reel-index-dialog')),
    }));
    expect(focusAfterSuccess).toEqual({
      id: 'reel-index-productions-heading',
      insideDialog: true,
    });
  });

  test('opens universal Command Palette in Classic Mode via nav trigger and Ctrl+K, searches Nx/Vesper/ADR, and runs Quick Actions', async ({
    page,
  }) => {
    // Switch to Classic Mode
    await page.locator('.view-mode-toggle').click();
    await expect(page.locator('[data-testid="reel-index-trigger"]')).toHaveCount(0);

    const navTrigger = page.locator('[data-testid="nav-reel-index-trigger"]');
    await expect(navTrigger).toBeVisible();
    await expect(navTrigger).toHaveAttribute('aria-expanded', 'false');

    // Open via nav trigger
    await navTrigger.click();
    const dialog = page.locator('#reel-index-dialog');
    await expect(dialog).toBeVisible();
    await expect(navTrigger).toHaveAttribute('aria-expanded', 'true');

    const searchInput = dialog.locator('[data-testid="reel-index-search"]');
    await expect(searchInput).toBeFocused();
    await expect(dialog.locator('.reel-index-reel-btn')).toHaveCount(8);

    // WCAG 2.2 AA axe-core audit in Classic Mode Sepia
    const classicAxe = await new AxeBuilder({ page })
      .include('#reel-index-dialog')
      .withTags([...WCAG_22_TAGS])
      .analyze();
    expect(classicAxe.violations).toEqual([]);

    // Escape closes and restores focus to navTrigger
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(navTrigger).toBeFocused();

    // Reopen via Control+k, search "Nx", verify Featured Production + ADRs + Skills
    await page.keyboard.press('Control+k');
    await expect(dialog).toBeVisible();
    await searchInput.fill('Nx');
    await expect(
      dialog.locator('[data-testid="reel-index-project-proj-angular-nx-platform"]')
    ).toBeVisible();
    await expect(
      dialog.locator('[data-testid="reel-index-adrs-list"] button').first()
    ).toBeVisible();

    // Search Vault project "Vesper" and activate via ArrowDown + Enter
    await searchInput.fill('Vesper');
    const vesperBtn = dialog.locator('[data-testid^="reel-index-vault-"]').first();
    await expect(vesperBtn).toBeVisible();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(dialog).not.toBeVisible();
    await expect(page.locator('app-projects')).toBeVisible();
    await expect(page.locator('#projects')).toContainText(/Vesper/i);

    // Quick Action: Open Playbill must close Command Palette synchronously so only 1 dialog[open] exists
    await page.keyboard.press('Control+k');
    await expect(dialog).toBeVisible();
    await dialog.locator('[data-testid="reel-index-action-playbill"]').click();
    await expect(dialog).not.toBeVisible();
    await expect(page.locator('dialog[open]')).toHaveCount(1);
    await expect(page.locator('#playbill-dossier-dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#playbill-dossier-dialog')).not.toBeVisible();

    // Quick Action: Toggle Theme (Sepia -> Film Noir)
    await page.keyboard.press('Control+k');
    await expect(dialog).toBeVisible();
    await dialog.locator('[data-testid="reel-index-action-theme"]').click();
    await expect(page.locator('.film-container')).toHaveAttribute('data-theme', 'noir');
  });

  test('opens universal Command Palette on mobile viewport via nav trigger and passes WCAG 2.2 AA', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.waitForSelector('app-hero');

    const navTrigger = page.locator('[data-testid="nav-reel-index-trigger"]');
    await expect(navTrigger).toBeVisible();
    await navTrigger.click();

    const dialog = page.locator('#reel-index-dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('[data-testid="reel-index-action-mode"]')).toHaveCount(0);

    const mobileAxe = await new AxeBuilder({ page })
      .include('#reel-index-dialog')
      .withTags([...WCAG_22_TAGS])
      .analyze();
    expect(mobileAxe.violations).toEqual([]);

    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(navTrigger).toBeFocused();
  });
});

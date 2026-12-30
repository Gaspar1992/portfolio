import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { WCAG_22_TAGS } from '../helpers/a11y-state-matrix';

test.describe('Playbill Dossier & CV Preview', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('[data-testid="hero-section"]');
  });

  test('opens from Hero Recruiter Playbill button, tailors recruiter brief by role focus, and switches to CV Preview with EN/ES editions', async ({
    page,
  }) => {
    const heroPlaybillBtn = page.locator('[data-testid="hero-playbill-btn"]');
    await expect(heroPlaybillBtn).toBeVisible();

    await heroPlaybillBtn.click();

    const dialog = page.locator('[data-testid="playbill-dossier-dialog"]');
    await expect(dialog).toBeVisible();
    await expect(page.locator('[data-testid="playbill-panel-brief"]')).toBeVisible();

    const initialFocusText = await page
      .locator('[data-testid="playbill-brief-focus"]')
      .textContent();

    // Switch role focus to Staff Engineering
    await page.locator('[data-testid="playbill-role-staff-engineering"]').click();
    await expect(page.locator('[data-testid="playbill-role-staff-engineering"]')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    const staffFocusText = await page.locator('[data-testid="playbill-brief-focus"]').textContent();
    expect(staffFocusText).not.toBe(initialFocusText);

    // Switch role focus to AI & MCP Systems
    await page.locator('[data-testid="playbill-role-ai-mcp-systems"]').click();
    await expect(page.locator('[data-testid="playbill-brief-skills"]')).toContainText('AI');

    // Toggle CV edition on Recruiter Brief tab
    const briefDownload = page.locator('[data-testid="playbill-download-cv"]');
    await expect(briefDownload).toHaveAttribute('href', /cv-gaspar-rodriguez\.pdf$/);
    await page.locator('[data-testid="playbill-cv-edition-es"]').click();
    await expect(briefDownload).toHaveAttribute('href', /cv-gaspar-rodriguez-es\.pdf$/);

    // Switch to CV Preview tab
    await page.locator('[data-testid="playbill-tab-cv"]').click();
    await expect(page.locator('[data-testid="playbill-panel-cv"]')).toBeVisible();
    await expect(page.locator('[data-testid="playbill-cv-featured-projects"]')).toBeVisible();

    // Edition stays synced across tabs and toggles back to EN
    const cvTabDownload = page.locator('[data-testid="playbill-cv-tab-download"]');
    await expect(cvTabDownload).toHaveAttribute('href', /cv-gaspar-rodriguez-es\.pdf$/);
    await page.locator('[data-testid="playbill-cv-tab-edition-en"]').click();
    await expect(cvTabDownload).toHaveAttribute('href', /cv-gaspar-rodriguez\.pdf$/);

    // Pressing Escape closes dialog and restores focus to Hero Playbill trigger
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(heroPlaybillBtn).toBeFocused();
  });

  test('initiates native PDF downloads from Download CV links without opening Playbill and opens Playbill from Contact and Footer entry points', async ({
    page,
  }) => {
    const dialog = page.locator('[data-testid="playbill-dossier-dialog"]');

    // Hero Download CV triggers a direct browser download and does not open Playbill
    const heroCvLink = page.locator('[data-testid="hero-cv-link"]');
    await expect(heroCvLink).toHaveAttribute('href', /cv-gaspar-rodriguez\.pdf$/);
    await expect(heroCvLink).toHaveAttribute('download', '');
    const [heroDownload] = await Promise.all([page.waitForEvent('download'), heroCvLink.click()]);
    expect(heroDownload.suggestedFilename()).toBe('cv-gaspar-rodriguez.pdf');
    await expect(dialog).not.toBeVisible();

    // Desktop Nav Download CV triggers a direct browser download and does not open Playbill
    const navCvLink = page.locator('[data-testid="nav-cv-link"]');
    const [navDownload] = await Promise.all([page.waitForEvent('download'), navCvLink.click()]);
    expect(navDownload.suggestedFilename()).toBe('cv-gaspar-rodriguez.pdf');
    await expect(dialog).not.toBeVisible();

    // Switch to Classic mode to scroll directly to Contact and Footer
    const viewToggle = page.locator('.view-mode-toggle');
    if ((await viewToggle.getAttribute('aria-pressed')) === 'true') {
      await viewToggle.click();
    }

    // Contact Playbill button opens Playbill on brief tab (scroll #contact into view to hydrate @defer)
    await page.locator('#contact').scrollIntoViewIfNeeded();
    const contactPlaybillBtn = page.locator('[data-testid="contact-playbill-btn"]');
    await expect(contactPlaybillBtn).toBeVisible();
    await contactPlaybillBtn.click();
    await expect(dialog).toBeVisible();
    await expect(page.locator('[data-testid="playbill-panel-brief"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();

    // Contact Download CV triggers a direct browser download and does not open Playbill
    const contactCvLink = page.locator('[data-testid="contact-cv-download"]');
    const [contactDownload] = await Promise.all([
      page.waitForEvent('download'),
      contactCvLink.click(),
    ]);
    expect(contactDownload.suggestedFilename()).toBe('cv-gaspar-rodriguez.pdf');
    await expect(dialog).not.toBeVisible();

    // Footer Playbill button
    const footerPlaybillBtn = page.locator('[data-testid="footer-playbill-btn"]');
    await footerPlaybillBtn.scrollIntoViewIfNeeded();
    await expect(footerPlaybillBtn).toBeVisible();
    await footerPlaybillBtn.click();
    await expect(dialog).toBeVisible();
    await expect(page.locator('[data-testid="playbill-panel-brief"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
  });

  test('opens from mobile drawer and passes WCAG 2.2 AA axe checks in Sepia and Film Noir', async ({
    page,
  }) => {
    const dialog = page.locator('[data-testid="playbill-dossier-dialog"]');

    // Sepia axe check
    await page.locator('[data-testid="hero-playbill-btn"]').click();
    await expect(dialog).toBeVisible();
    const sepiaResults = await new AxeBuilder({ page })
      .include('[data-testid="playbill-dossier-dialog"]')
      .withTags(WCAG_22_TAGS)
      .analyze();
    expect(sepiaResults.violations).toEqual([]);

    // CV Preview tab axe check in Sepia
    await page.locator('[data-testid="playbill-tab-cv"]').click();
    await expect(page.locator('[data-testid="playbill-panel-cv"]')).toBeVisible();
    const sepiaCvResults = await new AxeBuilder({ page })
      .include('[data-testid="playbill-dossier-dialog"]')
      .withTags(WCAG_22_TAGS)
      .analyze();
    expect(sepiaCvResults.violations).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // Switch to Film Noir and run axe check
    const themeToggle = page.locator('[data-testid="noir-toggle"]');
    await themeToggle.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'noir');
    await page.keyboard.press('1');

    const heroPlaybillBtn = page.locator('[data-testid="hero-playbill-btn"]');
    await expect(heroPlaybillBtn).toBeVisible();
    await heroPlaybillBtn.click();
    await expect(dialog).toBeVisible();
    const noirResults = await new AxeBuilder({ page })
      .include('[data-testid="playbill-dossier-dialog"]')
      .withTags(WCAG_22_TAGS)
      .analyze();
    expect(noirResults.violations).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // Mobile drawer Download CV initiates direct download and closes drawer
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileToggle = page.locator('.mobile-menu-toggle');
    await mobileToggle.click();
    const drawerCvLink = page.locator('[data-testid="nav-drawer-cv-link"]');
    await expect(drawerCvLink).toBeVisible();
    const [drawerDownload] = await Promise.all([
      page.waitForEvent('download'),
      drawerCvLink.click(),
    ]);
    expect(drawerDownload.suggestedFilename()).toBe('cv-gaspar-rodriguez.pdf');
    await expect(dialog).not.toBeVisible();
    await expect(mobileToggle).toHaveAttribute('aria-expanded', 'false');

    // Mobile drawer Recruiter Playbill button opens Playbill on brief tab
    await mobileToggle.click();
    const drawerPlaybillBtn = page.locator('[data-testid="nav-drawer-playbill-btn"]');
    await expect(drawerPlaybillBtn).toBeVisible();
    await drawerPlaybillBtn.click();
    await expect(dialog).toBeVisible();
    await expect(page.locator('[data-testid="playbill-panel-brief"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
  });

  test('downloads PDF directly from Cinema End Slide without opening Playbill', async ({
    page,
  }) => {
    const dialog = page.locator('[data-testid="playbill-dossier-dialog"]');

    // Jump to Cinema End Slide (reel 9) and verify direct PDF download without opening Playbill
    await page.keyboard.press('9');
    const theEndCvLink = page.locator('[data-testid="the-end-cv-link"]');
    await expect(theEndCvLink).toBeVisible();
    await expect(theEndCvLink).toHaveAttribute('href', /cv-gaspar-rodriguez\.pdf$/);
    await expect(theEndCvLink).toHaveAttribute('download', '');
    const [endDownload] = await Promise.all([page.waitForEvent('download'), theEndCvLink.click()]);
    expect(endDownload.suggestedFilename()).toBe('cv-gaspar-rodriguez.pdf');
    await expect(dialog).not.toBeVisible();
  });

  test('stacks CV Preview metrics without horizontal overflow or label overlap at 390x844 in EN and ES', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });

    for (const route of ['/', '/?lang=es']) {
      await page.goto(route);
      await page.waitForSelector('[data-testid="hero-section"]');

      await page.locator('.mobile-menu-toggle').click();
      const drawerPlaybillBtn = page.locator('[data-testid="nav-drawer-playbill-btn"]');
      await expect(drawerPlaybillBtn).toBeVisible();
      await drawerPlaybillBtn.click();

      const dialog = page.locator('[data-testid="playbill-dossier-dialog"]');
      await expect(dialog).toBeVisible();

      await page.locator('[data-testid="playbill-tab-cv"]').click();
      await expect(page.locator('[data-testid="playbill-panel-cv"]')).toBeVisible();

      const card = page.locator('.cv-folio-card');
      const metrics = page.locator('.cv-folio-metrics');
      await expect(card).toBeVisible();
      await expect(metrics).toBeVisible();

      const overflow = await page.evaluate(() => {
        const folioCard = document.querySelector<HTMLElement>('.cv-folio-card');
        const folioMetrics = document.querySelector<HTMLElement>('.cv-folio-metrics');
        return {
          cardScrollWidth: folioCard?.scrollWidth ?? -1,
          cardClientWidth: folioCard?.clientWidth ?? -1,
          metricsScrollWidth: folioMetrics?.scrollWidth ?? -1,
          metricsClientWidth: folioMetrics?.clientWidth ?? -1,
        };
      });

      expect(overflow.cardScrollWidth).toBeLessThanOrEqual(overflow.cardClientWidth);
      expect(overflow.metricsScrollWidth).toBeLessThanOrEqual(overflow.metricsClientWidth);

      const labels = page.locator('.cv-folio-metric-label');
      const labelCount = await labels.count();
      expect(labelCount).toBeGreaterThanOrEqual(3);

      const boxes: Array<{ left: number; right: number; top: number; bottom: number }> = [];
      for (let i = 0; i < labelCount; i++) {
        const box = await labels.nth(i).boundingBox();
        expect(box).not.toBeNull();
        if (box) {
          boxes.push({
            left: box.x,
            right: box.x + box.width,
            top: box.y,
            bottom: box.y + box.height,
          });
        }
      }

      for (let i = 0; i < boxes.length; i++) {
        for (let j = i + 1; j < boxes.length; j++) {
          const a = boxes[i];
          const b = boxes[j];
          const overlaps =
            a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
          expect(overlaps).toBe(false);
        }
      }

      await page.keyboard.press('Escape');
      await expect(dialog).not.toBeVisible();
    }
  });
});

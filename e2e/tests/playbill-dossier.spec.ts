import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { expectNoSemanticAriaViolations } from '../helpers/a11y-semantic-aria';
import { WCAG_22_TAGS } from '../helpers/a11y-state-matrix';

test.describe('Playbill Dossier & CV Preview', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('[data-testid="hero-section"]');
  });

  test('opens from Hero, tailors recruiter brief by role focus, and switches to CV Preview with EN/ES editions', async ({
    page,
  }) => {
    const heroCvBtn = page.locator('[data-testid="hero-cv-link"]');
    await expect(heroCvBtn).toHaveRole('button');
    await expect(heroCvBtn).toHaveAttribute('aria-haspopup', 'dialog');
    await expect(heroCvBtn).not.toHaveAttribute('href');
    await expect(heroCvBtn).not.toHaveAttribute('aria-controls');

    await heroCvBtn.click();

    const dialog = page.locator('[data-testid="playbill-dossier-dialog"]');
    await expect(dialog).toBeVisible();
    await expect(heroCvBtn).toHaveAttribute('aria-controls', 'playbill-dossier-dialog');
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

    // Pressing Escape closes dialog and restores focus to Hero CV trigger
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(heroCvBtn).not.toHaveAttribute('aria-controls');
    await expect(heroCvBtn).toBeFocused();
  });

  test('opens from Desktop Nav, Contact, and Footer entry points', async ({ page }) => {
    const dialog = page.locator('[data-testid="playbill-dossier-dialog"]');

    // Desktop Nav
    const navCvLink = page.locator('[data-testid="nav-cv-link"]');
    await navCvLink.click();
    await expect(dialog).toBeVisible();
    await page.locator('[data-testid="playbill-close-btn"]').click();
    await expect(dialog).not.toBeVisible();

    // Switch to Classic mode to scroll directly to Contact and Footer
    const viewToggle = page.locator('.view-mode-toggle');
    if ((await viewToggle.getAttribute('aria-pressed')) === 'true') {
      await viewToggle.click();
    }

    // Contact Playbill button (scroll #contact into view to hydrate @defer)
    await page.locator('#contact').scrollIntoViewIfNeeded();
    const contactPlaybillBtn = page.locator('[data-testid="contact-playbill-btn"]');
    await expect(contactPlaybillBtn).toBeVisible();
    await contactPlaybillBtn.click();
    await expect(dialog).toBeVisible();
    await expect(page.locator('[data-testid="playbill-panel-brief"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();

    // Footer Playbill button (scroll [data-testid="footer"] into view to hydrate @defer)
    const footerPlaybillBtn = page.locator('[data-testid="footer-playbill-btn"]');
    await expect(async () => {
      await page
        .locator('[data-testid="footer"]')
        .evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
      await expect(footerPlaybillBtn).toBeVisible({ timeout: 1000 });
    }).toPass({ timeout: 10_000 });
    await footerPlaybillBtn.scrollIntoViewIfNeeded();
    await footerPlaybillBtn.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
  });

  test('opens from mobile drawer and passes WCAG 2.2 AA axe checks in Sepia and Film Noir', async ({
    page,
  }) => {
    const dialog = page.locator('[data-testid="playbill-dossier-dialog"]');

    // Closed state semantic ARIA check
    await expectNoSemanticAriaViolations(page, 'playbill-closed-sepia');

    // Sepia axe + semantic ARIA check (Recruiter Brief tab)
    await page.locator('[data-testid="hero-cv-link"]').click();
    await expect(dialog).toBeVisible();
    await expect(page.locator('#playbill-tab-brief')).toHaveAttribute(
      'aria-controls',
      'playbill-panel-brief'
    );
    await expect(page.locator('#playbill-tab-cv')).not.toHaveAttribute('aria-controls');
    await expect(page.locator('nav.brief-links[aria-label]')).toBeVisible();
    await expectNoSemanticAriaViolations(page, 'playbill-brief-sepia');
    const sepiaResults = await new AxeBuilder({ page })
      .include('[data-testid="playbill-dossier-dialog"]')
      .withTags(WCAG_22_TAGS)
      .analyze();
    expect(sepiaResults.violations).toEqual([]);

    // CV Preview tab axe + semantic ARIA check in Sepia
    await page.locator('[data-testid="playbill-tab-cv"]').click();
    await expect(page.locator('[data-testid="playbill-panel-cv"]')).toBeVisible();
    await expect(page.locator('#playbill-tab-cv')).toHaveAttribute(
      'aria-controls',
      'playbill-panel-cv'
    );
    await expect(page.locator('#playbill-tab-brief')).not.toHaveAttribute('aria-controls');
    await expectNoSemanticAriaViolations(page, 'playbill-cv-sepia');
    const sepiaCvResults = await new AxeBuilder({ page })
      .include('[data-testid="playbill-dossier-dialog"]')
      .withTags(WCAG_22_TAGS)
      .analyze();
    expect(sepiaCvResults.violations).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // Switch to Film Noir and run axe + semantic ARIA checks on Brief and CV tabs
    const themeToggle = page.locator('[data-testid="noir-toggle"]');
    await themeToggle.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'noir');
    await page.keyboard.press('1');

    const heroCvLink = page.locator('[data-testid="hero-cv-link"]');
    await expect(heroCvLink).toBeVisible();
    await heroCvLink.click();
    await expect(dialog).toBeVisible();
    await expectNoSemanticAriaViolations(page, 'playbill-brief-noir');
    const noirResults = await new AxeBuilder({ page })
      .include('[data-testid="playbill-dossier-dialog"]')
      .withTags(WCAG_22_TAGS)
      .analyze();
    expect(noirResults.violations).toEqual([]);

    await page.locator('[data-testid="playbill-tab-cv"]').click();
    await expect(page.locator('[data-testid="playbill-panel-cv"]')).toBeVisible();
    await expectNoSemanticAriaViolations(page, 'playbill-cv-noir');
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // Mobile drawer entry point
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileToggle = page.locator('.mobile-menu-toggle');
    await mobileToggle.click();
    const drawerCvLink = page.locator('[data-testid="nav-drawer-cv-link"]');
    await expect(drawerCvLink).toBeVisible();
    await drawerCvLink.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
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
      const drawerCvLink = page.locator('[data-testid="nav-drawer-cv-link"]');
      await expect(drawerCvLink).toBeVisible();
      await drawerCvLink.click();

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

  test('omits aria-controls on all playbill triggers before mount and sets it once mounted across Cinema, Classic, Mobile, EN, and ES', async ({
    page,
  }) => {
    const playbillTriggerTestIds = [
      'nav-cv-link',
      'nav-drawer-cv-link',
      'hero-cv-link',
      'the-end-cv-link',
      'contact-playbill-btn',
      'footer-playbill-btn',
    ] as const;

    for (const locale of [
      { label: 'en', route: '/' },
      { label: 'es', route: '/?lang=es' },
    ]) {
      // 1. Desktop Cinema initial load
      await page.setViewportSize({ width: 1280, height: 800 });
      await page.goto(locale.route);
      await page.waitForSelector('[data-testid="hero-section"]');

      for (const testId of playbillTriggerTestIds) {
        const trigger = page.locator(`[data-testid="${testId}"]`);
        if ((await trigger.count()) > 0) {
          await expect(trigger).not.toHaveAttribute('aria-controls');
          await expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
        }
      }
      await expectNoSemanticAriaViolations(page, `playbill-initial-cinema-${locale.label}`);

      // 2. Desktop Classic with Contact and Footer hydrated
      const viewToggle = page.locator('.view-mode-toggle');
      if ((await viewToggle.getAttribute('aria-pressed')) === 'true') {
        await viewToggle.click();
      }
      await page.locator('#contact').scrollIntoViewIfNeeded();
      await expect(page.locator('[data-testid="contact-playbill-btn"]')).toBeVisible();
      const footerPlaybillBtn = page.locator('[data-testid="footer-playbill-btn"]');
      await expect(async () => {
        await page
          .locator('[data-testid="footer"]')
          .evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
        await expect(footerPlaybillBtn).toBeVisible({ timeout: 1000 });
      }).toPass({ timeout: 10_000 });
      await footerPlaybillBtn.scrollIntoViewIfNeeded();

      for (const testId of playbillTriggerTestIds) {
        const trigger = page.locator(`[data-testid="${testId}"]`);
        if ((await trigger.count()) > 0) {
          await expect(trigger).not.toHaveAttribute('aria-controls');
          await expect(trigger).toHaveAttribute('aria-haspopup', 'dialog');
        }
      }
      await expectNoSemanticAriaViolations(page, `playbill-initial-classic-${locale.label}`);

      // 3. Open playbill from Contact and verify aria-controls mounts cleanly
      await page.locator('[data-testid="contact-playbill-btn"]').click();
      const dialog = page.locator('#playbill-dossier-dialog');
      await expect(dialog).toBeVisible();

      for (const testId of [
        'nav-cv-link',
        'hero-cv-link',
        'contact-playbill-btn',
        'footer-playbill-btn',
      ]) {
        const trigger = page.locator(`[data-testid="${testId}"]`);
        if ((await trigger.count()) > 0) {
          await expect(trigger).toHaveAttribute('aria-controls', 'playbill-dossier-dialog');
        }
      }
      await expectNoSemanticAriaViolations(page, `playbill-open-classic-${locale.label}`);

      await page.keyboard.press('Escape');
      await expect(dialog).not.toBeVisible();

      // 4. Mobile initial load (fresh page so dialog is unmounted)
      await page.setViewportSize({ width: 390, height: 844 });
      await page.goto(locale.route);
      await page.waitForSelector('[data-testid="hero-section"]');

      for (const testId of playbillTriggerTestIds) {
        const trigger = page.locator(`[data-testid="${testId}"]`);
        if ((await trigger.count()) > 0) {
          await expect(trigger).not.toHaveAttribute('aria-controls');
        }
      }
      await expectNoSemanticAriaViolations(page, `playbill-initial-mobile-${locale.label}`);
    }
  });
});

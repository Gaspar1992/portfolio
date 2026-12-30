import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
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
    await expect(heroCvBtn).toHaveAttribute('type', 'button');
    await expect(heroCvBtn).toHaveAttribute('aria-haspopup', 'dialog');
    await expect(heroCvBtn).toHaveAttribute('aria-controls', 'playbill-dossier-dialog');
    await expect(heroCvBtn).not.toHaveAttribute('href');
    await expect(heroCvBtn).not.toHaveAttribute('download');
    await expect(heroCvBtn).toHaveAccessibleName('Preview & Download CV');

    await heroCvBtn.click();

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

    // Pressing Escape closes dialog and restores focus to Hero CV trigger
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(heroCvBtn).toBeFocused();

    // Pressing Enter or Space on the native button also opens the dialog and restores focus
    await page.keyboard.press('Enter');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(heroCvBtn).toBeFocused();

    await page.keyboard.press('Space');
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(heroCvBtn).toBeFocused();
  });

  test('opens from Desktop Nav, Contact, and Footer entry points', async ({ page }) => {
    const dialog = page.locator('[data-testid="playbill-dossier-dialog"]');

    // Desktop Nav
    const navCvBtn = page.locator('[data-testid="nav-cv-link"]');
    await expect(navCvBtn).toHaveRole('button');
    await expect(navCvBtn).toHaveAttribute('aria-haspopup', 'dialog');
    await expect(navCvBtn).toHaveAttribute('aria-controls', 'playbill-dossier-dialog');
    await expect(navCvBtn).not.toHaveAttribute('href');
    await navCvBtn.click();
    await expect(dialog).toBeVisible();
    await page.locator('[data-testid="playbill-close-btn"]').click();
    await expect(dialog).not.toBeVisible();

    // Switch to Classic mode to scroll directly to Contact and Footer
    const viewToggle = page.locator('.view-mode-toggle');
    if ((await viewToggle.getAttribute('aria-pressed')) === 'true') {
      await viewToggle.click();
    }

    // Contact Playbill button + CV download trigger (scroll #contact into view to hydrate @defer)
    await page.locator('#contact').scrollIntoViewIfNeeded();
    const contactPlaybillBtn = page.locator('[data-testid="contact-playbill-btn"]');
    await expect(contactPlaybillBtn).toBeVisible();
    await expect(contactPlaybillBtn).toHaveAttribute('aria-haspopup', 'dialog');
    await expect(contactPlaybillBtn).toHaveAttribute('aria-controls', 'playbill-dossier-dialog');
    await contactPlaybillBtn.click();
    await expect(dialog).toBeVisible();
    await expect(page.locator('[data-testid="playbill-panel-brief"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();

    const contactCvBtn = page.locator('[data-testid="contact-cv-download"]');
    await expect(contactCvBtn).toHaveRole('button');
    await expect(contactCvBtn).toHaveAttribute('aria-haspopup', 'dialog');
    await expect(contactCvBtn).toHaveAttribute('aria-controls', 'playbill-dossier-dialog');
    await expect(contactCvBtn).not.toHaveAttribute('href');
    await contactCvBtn.click();
    await expect(dialog).toBeVisible();
    await expect(page.locator('[data-testid="playbill-panel-cv"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();

    // Footer Playbill button
    const footerPlaybillBtn = page.locator('[data-testid="footer-playbill-btn"]');
    await footerPlaybillBtn.scrollIntoViewIfNeeded();
    await expect(footerPlaybillBtn).toBeVisible();
    await expect(footerPlaybillBtn).toHaveAttribute('aria-haspopup', 'dialog');
    await footerPlaybillBtn.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
  });

  test('opens from mobile drawer and passes WCAG 2.2 AA axe checks in Sepia and Film Noir', async ({
    page,
  }) => {
    const dialog = page.locator('[data-testid="playbill-dossier-dialog"]');

    // Sepia axe check
    await page.locator('[data-testid="hero-cv-link"]').click();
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

    const heroCvLink = page.locator('[data-testid="hero-cv-link"]');
    await expect(heroCvLink).toBeVisible();
    await heroCvLink.click();
    await expect(dialog).toBeVisible();
    const noirResults = await new AxeBuilder({ page })
      .include('[data-testid="playbill-dossier-dialog"]')
      .withTags(WCAG_22_TAGS)
      .analyze();
    expect(noirResults.violations).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();

    // Mobile drawer entry point
    await page.setViewportSize({ width: 390, height: 844 });
    const mobileToggle = page.locator('.mobile-menu-toggle');
    await mobileToggle.click();
    const drawerCvBtn = page.locator('[data-testid="nav-drawer-cv-link"]');
    await expect(drawerCvBtn).toBeVisible();
    await expect(drawerCvBtn).toHaveRole('button');
    await expect(drawerCvBtn).toHaveAttribute('aria-haspopup', 'dialog');
    await expect(drawerCvBtn).toHaveAttribute('aria-controls', 'playbill-dossier-dialog');
    await expect(drawerCvBtn).not.toHaveAttribute('href');
    await drawerCvBtn.click();
    await expect(dialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(dialog).not.toBeVisible();
    await expect(mobileToggle).toBeFocused();
  });
});

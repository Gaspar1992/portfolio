import { expect, test } from '@playwright/test';

/**
 * E2E Accessibility Tests
 * Verifies WCAG compliance and screen reader compatibility
 */

test.describe('Accessibility E2E Tests', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
    await page.waitForSelector('app-hero');
  });

  test('should have proper heading hierarchy', async ({ page }) => {
    // Check that h1 exists (only one per page)
    const h1Count = await page.locator('h1').count();
    expect(h1Count).toBeGreaterThanOrEqual(1);
    expect(h1Count).toBeLessThanOrEqual(2); // Allow for h1 in hero

    // Check that section titles use h2
    const h2Elements = page.locator('section h2');
    await expect(h2Elements.first()).toBeVisible();

    // Verify no heading level is skipped
    const headings = await page.locator('h1, h2, h3, h4, h5, h6').all();
    let previousLevel = 0;

    for (const heading of headings) {
      const tagName = await heading.evaluate((el) => el.tagName.toLowerCase());
      const currentLevel = parseInt(tagName.replace('h', ''), 10);

      // Headings should not skip levels (h1 -> h3 is bad)
      expect(currentLevel).toBeLessThanOrEqual(previousLevel + 1);
      previousLevel = currentLevel;
    }
  });

  test('should have ARIA landmarks', async ({ page }) => {
    // Check for main landmark
    const main = page.locator('main, [role="main"]');
    await expect(main).toHaveCount(1);

    // Check for hero presentation section
    const hero = page.locator('[data-testid="hero-section"]');
    await expect(hero).toBeVisible();

    // Check for navigation
    const navigation = page.locator('nav[aria-label="Main navigation"]');
    await expect(navigation).toBeVisible();

    // Footer is visible in Classic Mode (in Cinema Mode, #the-end slide replaces it)
    const toggle = page.locator('.view-mode-toggle');
    if (await toggle.isVisible().catch(() => false)) {
      const label = await toggle.getAttribute('aria-label');
      if (label?.includes('classic')) {
        await toggle.click();
      }
    }
    const footer = page.locator('[data-testid="footer"]');
    await expect(footer).toBeVisible();
  });

  test('should have alt text for images', async ({ page }) => {
    const images = await page.locator('img').all();

    for (const img of images) {
      const hasAlt = await img.evaluate((el) => {
        const alt = el.getAttribute('alt');
        // Alt can be empty for decorative images, but must exist
        return alt !== null;
      });
      expect(hasAlt).toBe(true);
    }
  });

  test('should have proper aria-labels on interactive elements', async ({ page }) => {
    // Check buttons have accessible names
    const buttons = await page.locator('button, a.btn-deco, a[role="button"]').all();

    for (const button of buttons) {
      const accessibleName = await button.evaluate((el) => {
        return el.getAttribute('aria-label') || el.textContent || el.getAttribute('title');
      });
      expect(accessibleName).toBeTruthy();
    }
  });

  test('should support keyboard navigation', async ({ page }) => {
    // Tab to first interactive element
    await page.keyboard.press('Tab');

    // Check that focus is visible
    const focusedElement = page.locator(':focus');
    await expect(focusedElement).toBeVisible();

    // Tab through all interactive elements
    let tabCount = 0;
    const maxTabs = 20; // Prevent infinite loop

    while (tabCount < maxTabs) {
      const previousFocus = await focusedElement.evaluate((el) => el.outerHTML);
      await page.keyboard.press('Tab');

      const currentFocus = await focusedElement.evaluate((el) => el.outerHTML);
      if (previousFocus === currentFocus) break; // We've cycled through

      tabCount++;

      // Check each focused element is visible
      await expect(focusedElement).toBeVisible();
    }

    expect(tabCount).toBeGreaterThan(0);
  });

  test('should have sufficient color contrast', async ({ page }) => {
    // Check that text elements have sufficient contrast
    // This is a basic check - full contrast testing requires a11y tools

    const body = page.locator('body');
    const bgColor = await body.evaluate((el) => window.getComputedStyle(el).backgroundColor);

    // Body should have a background color
    expect(bgColor).not.toBe('rgba(0, 0, 0, 0)');
    expect(bgColor).not.toBe('transparent');
  });

  test('should have skip links or equivalent', async ({ page }) => {
    // Check for skip link
    const skipLink = page.locator('.skip-link, [href^="#"]').first();
    await expect(skipLink).toBeVisible();
  });

  test('should have proper list markup', async ({ page }) => {
    // Check that navigation uses proper list structure using data-testid
    const navLists = page.locator('nav ul, nav ol, [role="navigation"] ul');
    await expect(navLists.first()).toBeVisible();

    // Navigate to skills section to ensure it's loaded
    await page.goto('/#skills');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);

    // Check that skills use native ul/li elements
    const skillsList = page.locator('[data-testid="skills-list"]');
    await expect(skillsList).toBeVisible();

    // Navigate to contact section to ensure it's loaded
    await page.goto('/#contact');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(1000);

    // Check that contact methods use native ul/li elements
    const contactList = page.locator('[data-testid="contact-methods"]');
    await expect(contactList).toBeVisible();

    // Check that list items are direct children of lists
    const listItems = page.locator('ul > li, ol > li');
    const count = await listItems.count();
    expect(count).toBeGreaterThan(0);
  });

  test('should have visible focus indicators', async ({ page }) => {
    // Tab to a link
    await page.keyboard.press('Tab');

    const focusedElement = page.locator(':focus');
    await expect(focusedElement).toBeVisible();

    // Check focus outline is visible (not 0 or none)
    const outline = await focusedElement.evaluate((el) => window.getComputedStyle(el).outline);

    // Focus outline should not be "0px none" or similar
    expect(outline).not.toMatch(/^0px\s+none/);
    expect(outline).not.toBe('none');
  });

  test('should manage focus, modal containment, and arrow pause in keyboard shortcuts dialog', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('.keyboard-toggle');

    const toggle = page.locator('.keyboard-toggle');
    const dialog = page.locator('dialog#keyboard-panel');
    const closeBtn = dialog.locator('.close-btn');

    await expect(toggle).toBeVisible();
    await toggle.click();

    await expect(dialog).toBeVisible();
    await expect(dialog).toHaveAttribute('open', '');
    await expect(dialog).toHaveAttribute('aria-labelledby', 'keyboard-shortcuts-title');
    await expect(closeBtn).toBeFocused();

    // Tab and Shift+Tab should stay contained inside the modal dialog
    await page.keyboard.press('Tab');
    const activeAfterTab = await page.evaluate(() =>
      Boolean(document.getElementById('keyboard-panel')?.contains(document.activeElement))
    );
    expect(activeAfterTab).toBe(true);

    await page.keyboard.press('Shift+Tab');
    const activeAfterShiftTab = await page.evaluate(() =>
      Boolean(document.getElementById('keyboard-panel')?.contains(document.activeElement))
    );
    expect(activeAfterShiftTab).toBe(true);

    // ArrowDown and ArrowUp should not scroll background sections while dialog is open
    const progressBefore = await dialog.locator('.section-progress').textContent();
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(150);
    await expect(dialog.locator('.section-progress')).toHaveText(progressBefore ?? '');

    // Pressing Escape should close dialog and restore focus to .keyboard-toggle
    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toBeFocused();

    // Re-open and close via .close-btn should also restore focus to .keyboard-toggle
    await toggle.click();
    await expect(closeBtn).toBeFocused();
    await closeBtn.click();
    await expect(dialog).toBeHidden();
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toBeFocused();
  });

  test('should dismiss mobile navigation menu on Escape and preserve nav link navigation focus', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.waitForSelector('nav.main-nav');

    const nav = page.locator('nav.main-nav');
    const mobileToggle = page.locator('.mobile-menu-toggle');

    await expect(mobileToggle).toBeVisible();
    await mobileToggle.click();

    await expect(nav).toHaveClass(/mobile-open/);
    await expect(mobileToggle).toHaveAttribute('aria-expanded', 'true');

    // Escape closes mobile menu and restores focus to .mobile-menu-toggle
    await page.keyboard.press('Escape');
    await expect(nav).not.toHaveClass(/mobile-open/);
    await expect(mobileToggle).toHaveAttribute('aria-expanded', 'false');
    await expect(mobileToggle).toBeFocused();

    // Re-open and select a nav link: closes menu without pulling focus back to .mobile-menu-toggle
    await mobileToggle.click();
    await expect(nav).toHaveClass(/mobile-open/);

    const aboutLink = page.locator('#nav-list a[href="#about"]');
    await aboutLink.click();
    await expect(nav).not.toHaveClass(/mobile-open/);
    await expect(mobileToggle).not.toBeFocused();
  });
});

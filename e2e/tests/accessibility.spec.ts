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

      if ((await focusedElement.count()) === 0) break; // Cycled past the last focusable element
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

  test('should display 3px focus ring on .mobile-menu-toggle at 375px in Sepia and Film Noir themes', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto('/');
    await page.waitForSelector('.mobile-menu-toggle');

    const toggle = page.locator('.mobile-menu-toggle');
    await expect(toggle).toBeVisible();

    // Tab until .mobile-menu-toggle receives keyboard focus
    let focusedToggle = false;
    for (let i = 0; i < 10; i++) {
      await page.keyboard.press('Tab');
      if (await toggle.evaluate((el) => el === document.activeElement)) {
        focusedToggle = true;
        break;
      }
    }
    expect(focusedToggle).toBe(true);

    await expect(toggle).toHaveCSS('outline-width', '3px');
    await expect(toggle).toHaveCSS('outline-style', 'solid');
    await expect(toggle).toHaveCSS('outline-color', 'rgb(122, 95, 29)');
    await expect(toggle).toHaveCSS('outline-offset', '3px');

    // Switch to Film Noir theme and re-verify keyboard focus ring
    await page.locator('[data-testid="noir-toggle"]').click();
    await expect(page.locator('.film-container')).toHaveAttribute('data-theme', 'noir');

    // Move focus back to .mobile-menu-toggle via keyboard
    await page.keyboard.press('Shift+Tab');
    if (!(await toggle.evaluate((el) => el === document.activeElement))) {
      await toggle.evaluate((el) => (el as HTMLElement).blur());
      await page.keyboard.press('Tab');
      for (let i = 0; i < 10; i++) {
        if (await toggle.evaluate((el) => el === document.activeElement)) break;
        await page.keyboard.press('Tab');
      }
    }
    expect(await toggle.evaluate((el) => el === document.activeElement)).toBe(true);

    await expect(toggle).toHaveCSS('outline-width', '3px');
    await expect(toggle).toHaveCSS('outline-style', 'solid');
    await expect(toggle).toHaveCSS('outline-color', 'rgb(216, 188, 120)');
    await expect(toggle).toHaveCSS('outline-offset', '3px');
  });

  test('should display 3px focus ring on .nav-link, summary.certs-archive-toggle, and button.btn-rewind', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('app-hero');

    // 1. Skip link retains its dedicated black outline
    await page.keyboard.press('Tab');
    const skipLink = page.locator('.skip-link');
    expect(await skipLink.evaluate((el) => el === document.activeElement)).toBe(true);
    await expect(skipLink).toHaveCSS('outline-width', '3px');
    await expect(skipLink).toHaveCSS('outline-style', 'solid');
    await expect(skipLink).toHaveCSS('outline-color', 'rgb(10, 10, 12)');
    await expect(skipLink).toHaveCSS('outline-offset', '2px');

    // 2. Nav link receives shared 3px focus ring on Tab (Cinema Mode header uses color-scheme: dark),
    // and no :focus-visible ring on mouse click
    await page.keyboard.press('Tab');
    const firstNavLink = page.locator('.nav-link').first();
    expect(await firstNavLink.evaluate((el) => el === document.activeElement)).toBe(true);
    await expect(firstNavLink).toHaveCSS('outline-width', '3px');
    await expect(firstNavLink).toHaveCSS('outline-style', 'solid');
    await expect(firstNavLink).toHaveCSS('outline-color', 'rgb(216, 188, 120)');
    await expect(firstNavLink).toHaveCSS('outline-offset', '3px');

    // Mouse click on another nav link should not trigger :focus-visible outline
    const secondNavLink = page.locator('.nav-link').nth(1);
    await secondNavLink.click();
    const navMouseFocusVisible = await secondNavLink.evaluate((el) => el.matches(':focus-visible'));
    expect(navMouseFocusVisible).toBe(false);
    await expect(secondNavLink).toHaveCSS('outline-style', 'none');

    // 3. Cinema Mode finale button.btn-rewind receives 3px solid focus ring
    const rewindButton = page.locator('button.btn-rewind');
    await rewindButton.scrollIntoViewIfNeeded();
    await expect(rewindButton).toBeVisible();
    await rewindButton.evaluate((el) =>
      (el as HTMLElement).focus({ focusVisible: true } as FocusOptions)
    );
    expect(await rewindButton.evaluate((el) => el.matches(':focus-visible'))).toBe(true);
    await expect(rewindButton).toHaveCSS('outline-width', '3px');
    await expect(rewindButton).toHaveCSS('outline-style', 'solid');
    await expect(rewindButton).toHaveCSS('outline-color', 'rgb(122, 95, 29)');
    await expect(rewindButton).toHaveCSS('outline-offset', '3px');

    // 4. Certifications archive summary.certs-archive-toggle receives 3px solid focus ring
    await page
      .locator('#certifications')
      .evaluate((el) => el.scrollIntoView({ behavior: 'instant', block: 'start' }));
    const summaryToggle = page.locator('summary.certs-archive-toggle');
    await expect(summaryToggle).toBeVisible();
    await summaryToggle.scrollIntoViewIfNeeded();
    await summaryToggle.evaluate((el) =>
      (el as HTMLElement).focus({ focusVisible: true } as FocusOptions)
    );
    expect(await summaryToggle.evaluate((el) => el.matches(':focus-visible'))).toBe(true);
    await expect(summaryToggle).toHaveCSS('outline-width', '3px');
    await expect(summaryToggle).toHaveCSS('outline-style', 'solid');
    await expect(summaryToggle).toHaveCSS('outline-color', 'rgb(122, 95, 29)');
    await expect(summaryToggle).toHaveCSS('outline-offset', '3px');
  });

  test('should scale focus ring to 4px under prefers-contrast: more', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.emulateMedia({ contrast: 'more' });
    await page.goto('/');
    await page.waitForSelector('app-hero');

    // Hydrate deferred certifications section so summary.certs-archive-toggle is rendered
    await page
      .locator('#certifications')
      .evaluate((el) => el.scrollIntoView({ behavior: 'instant', block: 'start' }));
    await expect(page.locator('summary.certs-archive-toggle')).toBeVisible();

    const selectors = [
      '.nav-link',
      'button.btn-rewind',
      'summary.certs-archive-toggle',
      '[tabindex]:not([tabindex="-1"])',
    ];

    for (const selector of selectors) {
      const locator = page.locator(selector).first();
      if ((await locator.count()) === 0) continue;
      await locator.scrollIntoViewIfNeeded();
      await locator.evaluate((el) =>
        (el as HTMLElement).focus({ focusVisible: true } as FocusOptions)
      );
      expect(await locator.evaluate((el) => el.matches(':focus-visible'))).toBe(true);
      await expect(locator).toHaveCSS('outline-width', '4px');
      await expect(locator).toHaveCSS('outline-style', 'solid');
      await expect(locator).toHaveCSS('outline-offset', '4px');
    }
  });
});

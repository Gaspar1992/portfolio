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

  test('should wrap desktop navigation and toggles at 200% text resize without horizontal clipping', async ({
    page,
  }) => {
    for (const width of [1280, 1024]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/');
      await page.waitForSelector('.main-nav');

      await page.evaluate(() => {
        document.documentElement.style.fontSize = '200%';
      });
      await page.waitForTimeout(100);

      const navLinks = await page.locator('.main-nav .nav-link').all();
      expect(navLinks.length).toBe(7);

      for (const link of navLinks) {
        await expect(link).toBeVisible();
        const box = await link.boundingBox();
        expect(box).not.toBeNull();
        if (box) {
          expect(box.x).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
        }
      }

      const modeButtons = await page.locator('.nav-view-mode button:visible').all();
      expect(modeButtons.length).toBeGreaterThanOrEqual(2);
      for (const button of modeButtons) {
        const box = await button.boundingBox();
        expect(box).not.toBeNull();
        if (box) {
          expect(box.x).toBeGreaterThanOrEqual(0);
          expect(box.x + box.width).toBeLessThanOrEqual(width + 1);
        }
      }
    }
  });

  test('should wrap Cinema Mode hero buttons cleanly inside viewport at 200% text resize', async ({
    page,
  }) => {
    for (const width of [1280, 1024]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto('/');
      await page.waitForSelector('.cinema-screen-viewport');

      await page.evaluate(() => {
        document.documentElement.style.fontSize = '200%';
      });
      await page.waitForTimeout(100);

      const viewportBox = await page.locator('.cinema-screen-viewport').boundingBox();
      expect(viewportBox).not.toBeNull();

      const heroButtons = await page.locator('.hero-actions .btn-deco').all();
      expect(heroButtons.length).toBe(3);

      for (const button of heroButtons) {
        await expect(button).toBeVisible();
        const box = await button.boundingBox();
        expect(box).not.toBeNull();
        if (box && viewportBox) {
          expect(box.x).toBeGreaterThanOrEqual(viewportBox.x - 1);
          expect(box.x + box.width).toBeLessThanOrEqual(viewportBox.x + viewportBox.width + 1);
        }
      }
    }
  });

  test('should display full certification titles without line-clamping or redundant tooltips', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/#certifications');
    await page.waitForSelector('[data-testid="certifications-section"]');

    const archiveToggle = page.locator('.certs-archive-toggle');
    if (await archiveToggle.isVisible().catch(() => false)) {
      await archiveToggle.click();
    }

    const headings = await page.locator('[data-testid="certification-name"]').all();
    expect(headings.length).toBeGreaterThan(0);

    for (const heading of headings) {
      await expect(heading).toBeVisible();
      const metrics = await heading.evaluate((el) => {
        const style = window.getComputedStyle(el);
        return {
          hasTitleAttr: el.hasAttribute('title'),
          lineClamp: style.getPropertyValue('-webkit-line-clamp'),
          scrollHeight: el.scrollHeight,
          clientHeight: el.clientHeight,
        };
      });
      expect(metrics.hasTitleAttr).toBe(false);
      expect(metrics.lineClamp).not.toBe('2');
      expect(metrics.scrollHeight).toBeLessThanOrEqual(metrics.clientHeight + 2);
    }
  });

  test('should close mobile navigation menu on Escape and restore focus to toggle button', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/');

    const toggle = page.locator('.mobile-menu-toggle');
    const mainNav = page.locator('.main-nav');

    await expect(toggle).toBeVisible();
    await toggle.click();

    await expect(mainNav).toHaveClass(/mobile-open/);
    await expect(toggle).toHaveAttribute('aria-expanded', 'true');

    await page.keyboard.press('Escape');

    await expect(mainNav).not.toHaveClass(/mobile-open/);
    await expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await expect(toggle).toBeFocused();
  });
});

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

  test('should meet WCAG AA 4.5:1 contrast in Sepia for gold button, skip link, and copy button', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('[data-testid="hero-cv-link"]');

    const measureContrast = async (selector: string) => {
      return page.locator(selector).evaluate((el) => {
        const parseRgba = (color: string): [number, number, number, number] => {
          const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
          if (!match) return [0, 0, 0, 0];
          return [
            Number(match[1]),
            Number(match[2]),
            Number(match[3]),
            match[4] !== undefined ? Number(match[4]) : 1,
          ];
        };

        const composite = (
          fg: [number, number, number, number],
          bg: [number, number, number, number]
        ): [number, number, number, number] => {
          const a = fg[3];
          return [
            fg[0] * a + bg[0] * (1 - a),
            fg[1] * a + bg[1] * (1 - a),
            fg[2] * a + bg[2] * (1 - a),
            1,
          ];
        };

        const getEffectiveBg = (node: Element): [number, number, number, number] => {
          const layers: [number, number, number, number][] = [];
          let cur: Element | null = node;
          while (cur) {
            const bg = parseRgba(window.getComputedStyle(cur).backgroundColor);
            if (bg[3] > 0) {
              layers.push(bg);
              if (bg[3] >= 1) break;
            }
            cur = cur.parentElement;
          }
          let result: [number, number, number, number] = [255, 255, 255, 1];
          for (let i = layers.length - 1; i >= 0; i--) {
            result = composite(layers[i], result);
          }
          return result;
        };

        const luminance = ([r, g, b]: [number, number, number, number]) => {
          const toLinear = (c: number) => {
            const s = c / 255;
            return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          };
          return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
        };

        const fgRaw = parseRgba(window.getComputedStyle(el).color);
        const bg = getEffectiveBg(el);
        const fg = fgRaw[3] < 1 ? composite(fgRaw, bg) : fgRaw;
        const l1 = Math.max(luminance(fg), luminance(bg));
        const l2 = Math.min(luminance(fg), luminance(bg));
        return (l1 + 0.05) / (l2 + 0.05);
      });
    };

    expect(await measureContrast('[data-testid="hero-cv-link"]')).toBeGreaterThanOrEqual(4.5);
    expect(await measureContrast('.skip-link')).toBeGreaterThanOrEqual(4.5);

    const copyBtn = page.locator('[data-testid="contact-copy-email"]');
    await copyBtn.scrollIntoViewIfNeeded();
    await expect(copyBtn).toBeVisible();
    expect(await measureContrast('[data-testid="contact-copy-email"]')).toBeGreaterThanOrEqual(4.5);
  });

  test('should meet WCAG AA 4.5:1 contrast in Film Noir Cinema Mode including THE END slide', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('[data-testid="noir-toggle"]');

    await page.locator('[data-testid="noir-toggle"]').click();
    await expect(page.locator('.film-container')).toHaveAttribute('data-theme', 'noir');
    await expect(page.locator('.film-container')).toHaveAttribute('data-view-mode', 'cinema');

    const measureContrast = async (selector: string) => {
      return page.locator(selector).evaluate((el) => {
        const parseRgba = (color: string): [number, number, number, number] => {
          const match = color.match(/rgba?\((\d+),\s*(\d+),\s*(\d+)(?:,\s*([\d.]+))?\)/);
          if (!match) return [0, 0, 0, 0];
          return [
            Number(match[1]),
            Number(match[2]),
            Number(match[3]),
            match[4] !== undefined ? Number(match[4]) : 1,
          ];
        };

        const composite = (
          fg: [number, number, number, number],
          bg: [number, number, number, number]
        ): [number, number, number, number] => {
          const a = fg[3];
          return [
            fg[0] * a + bg[0] * (1 - a),
            fg[1] * a + bg[1] * (1 - a),
            fg[2] * a + bg[2] * (1 - a),
            1,
          ];
        };

        const getEffectiveBg = (node: Element): [number, number, number, number] => {
          const layers: [number, number, number, number][] = [];
          let cur: Element | null = node;
          while (cur) {
            const bg = parseRgba(window.getComputedStyle(cur).backgroundColor);
            if (bg[3] > 0) {
              layers.push(bg);
              if (bg[3] >= 1) break;
            }
            cur = cur.parentElement;
          }
          let result: [number, number, number, number] = [16, 16, 20, 1];
          for (let i = layers.length - 1; i >= 0; i--) {
            result = composite(layers[i], result);
          }
          return result;
        };

        const luminance = ([r, g, b]: [number, number, number, number]) => {
          const toLinear = (c: number) => {
            const s = c / 255;
            return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
          };
          return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b);
        };

        const fgRaw = parseRgba(window.getComputedStyle(el).color);
        const bg = getEffectiveBg(el);
        const fg = fgRaw[3] < 1 ? composite(fgRaw, bg) : fgRaw;
        const l1 = Math.max(luminance(fg), luminance(bg));
        const l2 = Math.min(luminance(fg), luminance(bg));
        return (l1 + 0.05) / (l2 + 0.05);
      });
    };

    expect(await measureContrast('[data-testid="hero-cv-link"]')).toBeGreaterThanOrEqual(4.5);
    expect(await measureContrast('.skip-link')).toBeGreaterThanOrEqual(4.5);
    expect(await measureContrast('[data-testid="contact-copy-email"]')).toBeGreaterThanOrEqual(4.5);

    const theEndSlide = page.locator('#the-end');
    await theEndSlide.scrollIntoViewIfNeeded();
    await expect(theEndSlide.locator('.the-end-frame')).toBeVisible();

    for (const selector of [
      '.the-end-frame .the-end-badge',
      '.the-end-frame .the-end-title',
      '.the-end-frame .the-end-author',
      '.the-end-frame .the-end-credits',
      '.the-end-frame .btn-rewind',
    ]) {
      expect(await measureContrast(selector)).toBeGreaterThanOrEqual(4.5);
    }
  });

  test('should render cinema vignette only in desktop Cinema Mode without sticky viewport pseudo-element', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('.cinema-screen-vignette');

    const vignette = page.locator('.cinema-screen-vignette');
    const cinemaStyles = await vignette.evaluate((el) => {
      const s = window.getComputedStyle(el);
      return { display: s.display, position: s.position, pointerEvents: s.pointerEvents };
    });
    expect(cinemaStyles).toEqual({
      display: 'block',
      position: 'absolute',
      pointerEvents: 'none',
    });

    const viewportAfterContent = await page
      .locator('.cinema-screen-viewport')
      .evaluate((el) => window.getComputedStyle(el, '::after').content);
    expect(viewportAfterContent).toBe('none');

    // Classic Mode hides vignette
    await page.locator('.view-mode-toggle').click();
    await expect(page.locator('.film-container')).toHaveAttribute('data-view-mode', 'standard');
    expect(await vignette.evaluate((el) => window.getComputedStyle(el).display)).toBe('none');

    // Mobile viewport hides vignette even in cinema mode
    await page.locator('.view-mode-toggle').click();
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await vignette.evaluate((el) => window.getComputedStyle(el).display)).toBe('none');
  });
});

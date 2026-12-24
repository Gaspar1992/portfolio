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

  test('should display skip-link immediately inside viewport on focus and move focus to main/hero', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('section#hero');

    // Cinema Mode: focus .skip-link immediately renders with top >= 0
    const skipLink = page.locator('.skip-link');
    await skipLink.focus();
    const cinemaBox = await skipLink.boundingBox();
    expect(cinemaBox).not.toBeNull();
    expect(cinemaBox?.y).toBeGreaterThanOrEqual(0);

    // Activate skip-link with Enter -> focus moves to #main-content or #hero (not body)
    await page.keyboard.press('Enter');
    const activeIdCinema = await page.evaluate(() => document.activeElement?.id ?? '');
    expect(['main-content', 'hero']).toContain(activeIdCinema);

    // Standard Mode: focus .skip-link immediately renders with top >= 0 and moves focus on Enter
    await page.locator('.view-mode-toggle').click();
    await expect(page.locator('.film-container')).toHaveAttribute('data-view-mode', 'standard');

    await skipLink.focus();
    const standardBox = await skipLink.boundingBox();
    expect(standardBox).not.toBeNull();
    expect(standardBox?.y).toBeGreaterThanOrEqual(0);

    await page.keyboard.press('Enter');
    const activeIdStandard = await page.evaluate(() => document.activeElement?.id ?? '');
    expect(['main-content', 'hero']).toContain(activeIdStandard);
  });

  test('should keep all Tab stops inside main within the active visible Cinema slide', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('section#contact');

    // Verify inactive slides are marked inert in Cinema Mode
    const inertState = await page.evaluate(() => {
      const slides = Array.from(document.querySelectorAll<HTMLElement>('.cinema-slide'));
      return slides.map((s) => ({
        tag: s.tagName.toLowerCase(),
        id: s.id || s.querySelector('section')?.id || '',
        inert: s.hasAttribute('inert'),
      }));
    });
    expect(inertState.find((s) => s.id === 'hero')?.inert).toBe(false);
    expect(inertState.filter((s) => s.id !== 'hero').every((s) => s.inert)).toBe(true);

    // Tab through the entire document and ensure every Tab stop inside <main> is inside .cinema-screen-viewport
    for (let i = 0; i < 25; i++) {
      await page.keyboard.press('Tab');
      const check = await page.evaluate(() => {
        const el = document.activeElement as HTMLElement | null;
        if (!el) return { inMain: false };
        const main = document.querySelector('main#main-content');
        const viewport = document.querySelector<HTMLElement>('.cinema-screen-viewport');
        if (!main || !viewport || !main.contains(el)) {
          return { inMain: false };
        }
        if (el === viewport) {
          return { inMain: true, isViewport: true, inBounds: true, inActiveSlide: true };
        }
        const vpRect = viewport.getBoundingClientRect();
        const elRect = el.getBoundingClientRect();
        const slide = el.closest<HTMLElement>('.cinema-slide');
        const inActiveSlide = Boolean(slide && !slide.hasAttribute('inert'));
        const inBounds =
          elRect.bottom >= vpRect.top - 2 &&
          elRect.top <= vpRect.bottom + 2 &&
          elRect.right >= vpRect.left - 2 &&
          elRect.left <= vpRect.right + 2;
        return { inMain: true, isViewport: false, inBounds, inActiveSlide };
      });

      if (check.inMain) {
        expect(check.inActiveSlide).toBe(true);
        expect(check.inBounds).toBe(true);
      }
    }
  });

  test('should move focus on nav links, Hero CTAs, and Rewind, scroll tall slides on ArrowDown, and reach #the-end', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('section#the-end');

    // Hero CTA moves focus to #experience
    await page.locator('[data-testid="hero-experience-link"]').click();
    await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe('experience');

    // Nav link moves focus to #projects (a tall slide)
    await page.locator('a[href="#projects"]:not(.skip-link)').first().click();
    await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe('projects');

    // Wait for smooth scroll to settle on #projects
    await expect
      .poll(() =>
        page.evaluate(() => {
          const vp = document.querySelector<HTMLElement>('.cinema-screen-viewport');
          const slide = document.querySelector<HTMLElement>('app-projects.cinema-slide');
          if (!vp || !slide) return false;
          return Math.abs(vp.scrollTop - slide.offsetTop) <= 4;
        })
      )
      .toBe(true);

    // Pressing ArrowDown inside tall Projects slide should scroll vertically before advancing
    const scrollBefore = await page.evaluate(
      () => document.querySelector<HTMLElement>('.cinema-screen-viewport')?.scrollTop ?? 0
    );
    const projectsFitsInViewport = await page.evaluate(() => {
      const vp = document.querySelector<HTMLElement>('.cinema-screen-viewport');
      const slide = document.querySelector<HTMLElement>('app-projects.cinema-slide');
      if (!vp || !slide) return true;
      return slide.getBoundingClientRect().bottom <= vp.getBoundingClientRect().bottom + 4;
    });

    if (!projectsFitsInViewport) {
      await page.keyboard.press('ArrowDown');
      await expect
        .poll(() =>
          page.evaluate(
            () => document.querySelector<HTMLElement>('.cinema-screen-viewport')?.scrollTop ?? 0
          )
        )
        .toBeGreaterThan(scrollBefore);
      const stillOnProjects = await page.evaluate(() => {
        const slide = document.querySelector<HTMLElement>('app-projects.cinema-slide');
        return Boolean(slide && !slide.hasAttribute('inert'));
      });
      expect(stillOnProjects).toBe(true);
    }

    // Navigate to Contact, then press PageDown to reach #the-end and activate Rewind by keyboard
    await page.locator('a[href="#contact"]:not(.skip-link)').first().click();
    await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe('contact');

    await page.keyboard.press('PageDown');
    await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe('the-end');

    const rewindButton = page.locator('#the-end .btn-rewind');
    await rewindButton.focus();
    await expect(rewindButton).toBeFocused();
    await page.keyboard.press('Enter');
    await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe('hero');
  });

  test('should clear inert from all cinema slides when switching to Standard Mode or resizing below 1024px', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('section#contact');

    // Switch to Standard Mode -> zero inert slides
    await page.locator('.view-mode-toggle').click();
    await expect(page.locator('.film-container')).toHaveAttribute('data-view-mode', 'standard');
    const standardInertCount = await page.evaluate(
      () => document.querySelectorAll('.cinema-slide[inert]').length
    );
    expect(standardInertCount).toBe(0);

    // Switch back to Cinema Mode -> inactive slides are inert again
    await page.locator('.view-mode-toggle').click();
    await expect(page.locator('.film-container')).toHaveAttribute('data-view-mode', 'cinema');
    await expect
      .poll(() => page.evaluate(() => document.querySelectorAll('.cinema-slide[inert]').length))
      .toBeGreaterThan(0);

    // Resize below 1024px -> zero inert slides
    await page.setViewportSize({ width: 900, height: 800 });
    await expect
      .poll(() => page.evaluate(() => document.querySelectorAll('.cinema-slide[inert]').length))
      .toBe(0);
  });
});

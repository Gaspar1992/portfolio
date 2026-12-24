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

  test('should satisfy WCAG 2.5.3 Label in Name across interactive controls and headings', async ({
    page,
  }) => {
    // Hero CTA buttons & CV link
    const expBtn = page.locator('[data-testid="hero-experience-link"]');
    await expect(expBtn).toHaveText(/View Experience/);
    expect(await expBtn.getAttribute('aria-label')).toBeNull();

    const cvLink = page.locator('[data-testid="hero-cv-link"]');
    await expect(cvLink).toHaveAttribute('aria-label', /^Get The Reel \(CV\)/);

    const contactBtn = page.locator('[data-testid="hero-contact-link"]');
    await expect(contactBtn).toHaveText(/Get In Touch/);
    expect(await contactBtn.getAttribute('aria-label')).toBeNull();

    // Navigation theme and view mode toggles
    const noirToggle = page.locator('[data-testid="noir-toggle"]');
    await expect(noirToggle).toHaveAttribute('aria-label', /^Noir/);

    const viewToggle = page.locator('.view-mode-toggle');
    if (await viewToggle.isVisible().catch(() => false)) {
      const visibleLabel = (await viewToggle.locator('.view-mode-label').textContent())?.trim();
      const ariaLabel = await viewToggle.getAttribute('aria-label');
      expect(visibleLabel).toBeTruthy();
      expect(ariaLabel?.startsWith(visibleLabel ?? '')).toBe(true);
    }

    // Rewind Reel button
    const rewindBtn = page.locator('.btn-rewind');
    if ((await rewindBtn.count()) > 0) {
      await expect(rewindBtn).toHaveAttribute('aria-label', /^Rewind Reel/);
    }

    // Project links
    const projectLinks = await page.locator('[data-testid="project-link"]').all();
    expect(projectLinks.length).toBeGreaterThan(0);
    for (const link of projectLinks) {
      await expect(link).toHaveAttribute('aria-label', /^View Project/);
    }

    // Contact links
    const emailLink = page.locator('[data-testid="contact-email"]');
    if ((await emailLink.count()) > 0) {
      await expect(emailLink).toHaveAttribute('aria-label', /^Email/);
    }
    const linkedinLink = page.locator('[data-testid="contact-linkedin"]');
    if ((await linkedinLink.count()) > 0) {
      await expect(linkedinLink).toHaveAttribute('aria-label', /^LinkedIn/);
    }
    const githubLink = page.locator('[data-testid="contact-github"]');
    if ((await githubLink.count()) > 0) {
      await expect(githubLink).toHaveAttribute('aria-label', /^GitHub/);
    }

    // Skills h3 headings should not override visible STARRING / ALSO FEATURING text
    const starringHeading = page.locator('#skills h3', { hasText: 'STARRING' });
    if ((await starringHeading.count()) > 0) {
      expect(await starringHeading.first().getAttribute('aria-label')).toBeNull();
    }
    const featuringHeading = page.locator('#skills h3', { hasText: 'ALSO FEATURING' });
    if ((await featuringHeading.count()) > 0) {
      expect(await featuringHeading.first().getAttribute('aria-label')).toBeNull();
    }
  });

  test('should avoid invalid article role="listitem" and hero role="navigation"', async ({
    page,
  }) => {
    await expect(page.locator('article[role="listitem"]')).toHaveCount(0);
    await expect(page.locator('#hero [role="navigation"]')).toHaveCount(0);
    await expect(page.locator('[data-testid="hero-actions"]')).toHaveAttribute('role', 'group');

    await expect(page.locator('#experience ul.timeline-achievements[role="list"]')).toHaveCount(0);
    await expect(
      page.locator('#experience ul.timeline-achievements li[role="listitem"]')
    ).toHaveCount(0);
  });

  test('should render visible focus-visible outline on mobile menu toggle and rewind button', async ({
    page,
  }) => {
    // 1. Mobile menu toggle focus-visible
    await page.setViewportSize({ width: 375, height: 667 });
    await page.goto('/');
    await page.waitForSelector('.mobile-menu-toggle');

    // Enter keyboard modality and focus the mobile menu toggle
    await page.keyboard.press('Tab');
    const mobileToggle = page.locator('.mobile-menu-toggle');
    await mobileToggle.focus();
    const mobileOutline = await mobileToggle.evaluate((el) => {
      const style = window.getComputedStyle(el);
      return {
        outlineStyle: style.outlineStyle,
        outlineWidth: style.outlineWidth,
        matchesFocusVisible: el.matches(':focus-visible'),
      };
    });
    expect(mobileOutline.matchesFocusVisible).toBe(true);
    expect(mobileOutline.outlineStyle).not.toBe('none');
    expect(mobileOutline.outlineWidth).not.toBe('0px');

    // 2. Cinema mode .btn-rewind focus-visible
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('.btn-rewind');

    const rewindBtn = page.locator('.btn-rewind');
    await rewindBtn.scrollIntoViewIfNeeded();
    await page.keyboard.press('Tab');
    await rewindBtn.focus();
    const rewindOutline = await rewindBtn.evaluate((el) => {
      const style = window.getComputedStyle(el);
      return {
        outlineStyle: style.outlineStyle,
        outlineWidth: style.outlineWidth,
        matchesFocusVisible: el.matches(':focus-visible'),
      };
    });
    expect(rewindOutline.matchesFocusVisible).toBe(true);
    expect(rewindOutline.outlineStyle).not.toBe('none');
    expect(rewindOutline.outlineWidth).not.toBe('0px');
  });

  test('should allow ArrowDown scrolling inside tall #experience section without prematurely jumping', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('#experience');

    // Navigate to Experience section
    const expNavLink = page.locator('a[href="#experience"]:not(.skip-link)').first();
    await expNavLink.click();
    await page.waitForTimeout(400);

    // Ensure #experience is taller than viewport
    const expHeight = await page
      .locator('#experience')
      .evaluate((el) => el.getBoundingClientRect().height);
    expect(expHeight).toBeGreaterThan(800);

    // Press ArrowDown: should NOT jump straight to #skills
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(300);

    await expect(expNavLink).toHaveAttribute('aria-current', 'location');
    const skillsNavLink = page.locator('a[href="#skills"]:not(.skip-link)').first();
    await expect(skillsNavLink).not.toHaveAttribute('aria-current', 'location');
  });

  test('should enforce scroll-behavior: auto under prefers-reduced-motion: reduce', async ({
    page,
  }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('.cinema-screen-viewport');

    const scrollBehaviors = await page.evaluate(() => {
      const htmlStyle = window.getComputedStyle(document.documentElement).scrollBehavior;
      const snapEl = document.querySelector('.snap-container');
      const snapStyle = snapEl ? window.getComputedStyle(snapEl).scrollBehavior : null;
      const cinemaEl = document.querySelector('.cinema-screen-viewport');
      const cinemaStyle = cinemaEl ? window.getComputedStyle(cinemaEl).scrollBehavior : null;
      return { htmlStyle, snapStyle, cinemaStyle };
    });

    expect(scrollBehaviors.htmlStyle).toBe('auto');
    expect(scrollBehaviors.snapStyle).toBe('auto');
    expect(scrollBehaviors.cinemaStyle).toBe('auto');
  });
});

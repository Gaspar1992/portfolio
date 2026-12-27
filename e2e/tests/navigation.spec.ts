import { expect, test } from '@playwright/test';

/**
 * E2E Test: Portfolio Navigation and Content
 * Tests full user journey through the portfolio website
 */

test.describe('Portfolio E2E Tests', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/');
  });

  test('should load homepage with hero section', async ({ page }) => {
    // Verify hero section is visible
    const heroSection = page.locator('[data-testid="hero-section"]');
    await expect(heroSection).toBeVisible();

    // Check main title is present
    const title = page.locator('h1');
    await expect(title).toBeVisible();
    await expect(title).not.toBeEmpty();

    // Verify streamlined hero primary CTAs (Download CV + Explore Projects)
    const heroActions = page.locator('[data-testid="hero-actions"] > *');
    await expect(heroActions).toHaveCount(2);
    const cvLink = page.locator('[data-testid="hero-cv-link"]');
    const projectsButton = page.locator('[data-testid="hero-projects-link"]');
    await expect(cvLink).toBeVisible();
    await expect(cvLink).toContainText('Download CV');
    await expect(projectsButton).toBeVisible();
    await expect(projectsButton).toContainText('Explore Projects');

    // Verify top navigation includes Home link first and persistent Download CV link
    const navHomeLink = page.locator('#nav-list a[href="#hero"]');
    await expect(navHomeLink).toBeVisible();
    await expect(navHomeLink).toHaveAttribute('aria-current', 'location');
    const navCvLink = page.locator('[data-testid="nav-cv-link"]');
    await expect(navCvLink).toBeVisible();
    await expect(navCvLink).toHaveAttribute('href', 'cv-gaspar-rodriguez.pdf');
  });

  test('should navigate to all sections via anchor links', async ({ page }) => {
    const sections = [
      'hero',
      'about',
      'experience',
      'projects',
      'skills',
      'education',
      'certifications',
      'contact',
    ];

    for (const sectionId of sections) {
      // Scroll to top to access navigation
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(100);

      // Find and click the navigation link (exclude skip-links)
      const link = page.locator(`a[href="#${sectionId}"]:not(.skip-link)`).first();
      await link.click({ force: true });

      // Wait for scroll animation
      await page.waitForTimeout(500);

      // Verify section is in viewport
      const section = page.locator(`section#${sectionId}`);
      await expect(section).toBeVisible();
    }
  });

  test('should display all major content sections', async ({ page }) => {
    // Scroll through each section and verify content using data-testid
    const sections = [
      { testid: 'about-section', title: 'The Artist', id: 'about' },
      { testid: 'experience-section', title: 'Motion Picture Credits', id: 'experience' },
      { testid: 'skills-section', title: 'Technical Repertoire', id: 'skills' },
      { testid: 'projects-section', title: 'Featured Productions', id: 'projects' },
      { testid: 'education-section', title: 'Academy Training', id: 'education' },
      { testid: 'certifications-section', title: 'Credentials', id: 'certifications' },
      { testid: 'contact-section', title: 'Get In Touch', id: 'contact' },
    ];

    for (const section of sections) {
      const anchor = page.locator(`#${section.id}`);
      await anchor.evaluate((el) => el.scrollIntoView({ behavior: 'instant', block: 'start' }));

      const sectionElement = page.locator(`[data-testid="${section.testid}"]`);
      await expect(sectionElement).toBeVisible();

      const sectionTitle = sectionElement.locator('h2');
      await expect(sectionTitle).toContainText(section.title);
    }
  });

  test('should have working contact links', async ({ page }) => {
    // Navigate to contact section
    await page.goto('/#contact');
    await page.waitForLoadState('networkidle');

    // Check email link
    const emailLink = page.locator('a[href^="mailto:"]').first();
    if (await emailLink.isVisible().catch(() => false)) {
      await expect(emailLink).toHaveAttribute('href', /^mailto:/);
    }

    // Check LinkedIn link
    const linkedinLink = page.locator('a[href*="linkedin.com"]').first();
    if (await linkedinLink.isVisible().catch(() => false)) {
      await expect(linkedinLink).toHaveAttribute('target', '_blank');
      await expect(linkedinLink).toHaveAttribute('rel', /noopener/);
    }

    // Check GitHub link
    const githubLink = page.locator('a[href*="github.com"]').first();
    if (await githubLink.isVisible().catch(() => false)) {
      await expect(githubLink).toHaveAttribute('target', '_blank');
    }
  });

  test('should navigate to sections in both Cinema and Classic modes', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // Cinema mode (default on desktop)
    const aboutLink = page.locator('a[href="#about"]:not(.skip-link)').first();
    await aboutLink.click();
    await expect(page.locator('section#about')).toBeInViewport();

    // Switch to Classic mode and verify navigation still scrolls properly
    const toggle = page.locator('.view-mode-toggle');
    await toggle.click();
    await expect(page.locator('.film-container')).toHaveAttribute('data-view-mode', 'standard');

    const expLink = page.locator('a[href="#experience"]:not(.skip-link)').first();
    await expLink.click();
    await expect(page.locator('section#experience')).toBeInViewport();
  });

  test('should have proper footer content', async ({ page }) => {
    // Switch to Classic mode on desktop so .footer-section is rendered instead of #the-end slide
    const toggle = page.locator('.view-mode-toggle');
    if (await toggle.isVisible().catch(() => false)) {
      const pressed = await toggle.getAttribute('aria-pressed');
      if (pressed === 'true') {
        await toggle.click();
      }
    }

    // Navigate to contact section and scroll to bottom to ensure footer is loaded
    await page.goto('/#contact');
    await page.waitForLoadState('networkidle');
    await page.waitForTimeout(500);

    // Scroll to bottom to make sure footer is in viewport
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(300);

    const footer = page.locator('[data-testid="footer"]');
    await expect(footer).toBeVisible();
    await expect(footer).toContainText('THE END');
  });

  test('should maintain Art Deco styling throughout', async ({ page }) => {
    // Check for Art Deco color scheme - gold accent color
    const goldElement = page.locator('.divider-icon, .btn-deco').first();
    await expect(goldElement).toBeVisible();

    // Check for decorative elements
    const decoElements = page.locator('.card-deco, .divider-deco, .corner-deco');
    await expect(decoElements.first()).toBeVisible();
  });

  test('should unlock section#the-end in Desktop Cinema Mode and rewind to hero via Rewind Reel', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('.cinema-screen-header');

    // Header should reflect 9 active reels in Desktop Cinema Mode
    await expect(page.locator('.screen-chapter-btn')).toHaveCount(9);
    await expect(page.locator('.screen-hint')).toContainText('KEYS 1-9');

    // Jump to THE END (9th reel) via chapter button
    await page.locator('.screen-chapter-btn').nth(8).click();

    const theEndSlide = page.locator('section#the-end');
    await expect(theEndSlide).toBeVisible();
    await expect(theEndSlide).not.toHaveAttribute('inert');
    await expect(page.locator('.screen-indicator')).toContainText('REEL 09 / 09');

    // Focus and activate Rewind Reel button to return to hero
    const rewindBtn = page.locator('section#the-end button.btn-rewind');
    await rewindBtn.focus();
    await expect(rewindBtn).toBeFocused();
    await page.keyboard.press('Enter');

    await expect(page.locator('.screen-indicator')).toContainText('REEL 01 / 09');
  });

  test('should allow disabling single-character shortcuts in Keyboard panel with reload persistence', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('.keyboard-toggle');

    // Open Keyboard panel via visible toggle button
    await page.locator('.keyboard-toggle').click();
    const panel = page.locator('#keyboard-panel');
    await expect(panel).toBeVisible();

    // Toggle single-character shortcuts OFF
    const shortcutsSwitch = panel.locator('button.shortcuts-switch');
    await expect(shortcutsSwitch).toHaveAttribute('aria-pressed', 'true');
    await shortcutsSwitch.click();
    await expect(shortcutsSwitch).toHaveAttribute('aria-pressed', 'false');

    // Close panel via Escape
    await page.keyboard.press('Escape');
    await expect(panel).not.toBeVisible();

    // Pressing single-character shortcuts (?, 5, c, t, p) should not trigger global actions
    const initialMode = await page.locator('.film-container').getAttribute('data-view-mode');
    const initialTheme = await page.locator('.film-container').getAttribute('data-theme');
    const initialEffects = await page
      .locator('.film-container')
      .getAttribute('data-effects-paused');

    await page.keyboard.press('?');
    await expect(panel).not.toBeVisible();
    await page.keyboard.press('5');
    await page.keyboard.press('c');
    await page.keyboard.press('t');
    await page.keyboard.press('p');

    await expect(page.locator('.screen-indicator')).toContainText('REEL 01 / 09');
    await expect(page.locator('.film-container')).toHaveAttribute(
      'data-view-mode',
      initialMode ?? 'cinema'
    );
    await expect(page.locator('.film-container')).toHaveAttribute(
      'data-theme',
      initialTheme ?? 'sepia'
    );
    await expect(page.locator('.film-container')).toHaveAttribute(
      'data-effects-paused',
      initialEffects ?? 'false'
    );

    // Reload page and confirm preference persisted
    await page.reload();
    await page.waitForSelector('.keyboard-toggle');
    await page.locator('.keyboard-toggle').click();
    await expect(page.locator('#keyboard-panel button.shortcuts-switch')).toHaveAttribute(
      'aria-pressed',
      'false'
    );
  });

  test('should preserve active section across Cinema/Classic toggle and fall back from the-end to contact', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('.cinema-screen-header');

    // Navigate to Projects (reel 4, directly after Experience) in Cinema Mode
    await page.locator('.screen-chapter-btn').nth(3).click();
    await expect(page.locator('.screen-indicator')).toContainText('REEL 04 / 09');

    // Switch to Classic Mode -> Projects remains in viewport
    const toggle = page.locator('.view-mode-toggle');
    await toggle.click();
    await expect(page.locator('.film-container')).toHaveAttribute('data-view-mode', 'standard');
    await expect(page.locator('section#projects')).toBeInViewport();

    // Switch back to Cinema Mode -> navigate to THE END (reel 9)
    await toggle.click();
    await expect(page.locator('.film-container')).toHaveAttribute('data-view-mode', 'cinema');
    await page.locator('.screen-chapter-btn').nth(8).click();
    await expect(page.locator('.screen-indicator')).toContainText('REEL 09 / 09');

    // Switch to Classic Mode from THE END -> safely falls back to Contact
    await toggle.click();
    await expect(page.locator('.film-container')).toHaveAttribute('data-view-mode', 'standard');
    await expect(page.locator('section#contact')).toBeInViewport();
  });

  test('should support browser Back and Forward navigation across Hero CTA, header links, Skill Evidence, and Cinema chapter jumps', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.waitForSelector('.cinema-screen-header');

    const initialHistoryLength = await page.evaluate(() => window.history.length);

    // 1. Hero CTA -> #projects
    await page.locator('[data-testid="hero-projects-link"]').click();
    await expect(page).toHaveURL(/#projects$/);
    await expect(page.locator('.screen-indicator')).toContainText('REEL 04 / 09');
    await expect(page.locator('section#projects h2')).toBeInViewport();

    // 2. Header navigation link -> #skills
    await page.locator('#nav-list a[href="#skills"]').click();
    await expect(page).toHaveURL(/#skills$/);
    await expect(page.locator('.screen-indicator')).toContainText('REEL 05 / 09');
    await expect(page.locator('section#skills h2')).toBeInViewport();

    // 3. Skill Evidence jump -> #experience
    await page.locator('[data-testid="skill-btn-headliner"]').first().click();
    await expect(page.locator('[data-testid="skill-evidence-panel"]')).toBeVisible();
    await page.locator('[data-testid="evidence-experience-item"]').first().click();
    await expect(page).toHaveURL(/#experience$/);
    await expect(page.locator('.screen-indicator')).toContainText('REEL 03 / 09');
    await expect(page.locator('section#experience')).toBeInViewport();

    // 4. Cinema chapter jump -> #contact (reel 8)
    await page.locator('.screen-chapter-btn').nth(7).click();
    await expect(page).toHaveURL(/#contact$/);
    await expect(page.locator('.screen-indicator')).toContainText('REEL 08 / 09');
    await expect(page.locator('section#contact h2')).toBeInViewport();

    const afterJumpsHistoryLength = await page.evaluate(() => window.history.length);
    expect(afterJumpsHistoryLength).toBe(initialHistoryLength + 4);

    // Step Back through every visited section back to initial empty-hash #hero
    await page.goBack();
    await expect(page).toHaveURL(/#experience$/);
    await expect(page.locator('.screen-indicator')).toContainText('REEL 03 / 09');
    await expect(page.locator('section#experience')).toBeInViewport();

    await page.goBack();
    await expect(page).toHaveURL(/#skills$/);
    await expect(page.locator('.screen-indicator')).toContainText('REEL 05 / 09');
    await expect(page.locator('section#skills')).toBeInViewport();

    await page.goBack();
    await expect(page).toHaveURL(/#projects$/);
    await expect(page.locator('.screen-indicator')).toContainText('REEL 04 / 09');
    await expect(page.locator('section#projects')).toBeInViewport();

    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
    await expect(page.locator('.screen-indicator')).toContainText('REEL 01 / 09');
    await expect(page.locator('section#hero')).toBeInViewport();

    // Step Forward back through the history stack
    await page.goForward();
    await expect(page).toHaveURL(/#projects$/);
    await expect(page.locator('.screen-indicator')).toContainText('REEL 04 / 09');
    await expect(page.locator('section#projects')).toBeInViewport();

    await page.goForward();
    await expect(page).toHaveURL(/#skills$/);
    await expect(page.locator('.screen-indicator')).toContainText('REEL 05 / 09');
    await expect(page.locator('section#skills')).toBeInViewport();

    await page.goForward();
    await expect(page).toHaveURL(/#experience$/);
    await expect(page.locator('.screen-indicator')).toContainText('REEL 03 / 09');
    await expect(page.locator('section#experience')).toBeInViewport();

    await page.goForward();
    await expect(page).toHaveURL(/#contact$/);
    await expect(page.locator('.screen-indicator')).toContainText('REEL 08 / 09');
    await expect(page.locator('section#contact')).toBeInViewport();
  });
});

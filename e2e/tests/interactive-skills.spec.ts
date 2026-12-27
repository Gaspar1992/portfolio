import { expect, test } from '@playwright/test';

test.describe('Interactive Skills Cross-Evidence, Hash Sync & Mobile Reel', () => {
  test('should open Angular cross-evidence panel and jump to highlighted Experience and Projects', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/#skills');

    const angularBtn = page.locator('#skill-btn-angular');
    await expect(angularBtn).toBeVisible();
    await expect(angularBtn).toHaveAttribute('aria-expanded', 'false');
    await expect(angularBtn).toHaveAttribute('aria-controls', 'skill-evidence-panel');

    await angularBtn.click();
    await expect(angularBtn).toHaveAttribute('aria-expanded', 'true');

    const panel = page.locator('[data-testid="skill-evidence-panel"]');
    await expect(panel).toBeVisible();
    await expect(panel).toContainText('Evidence for Angular');
    await expect(panel).toContainText('EXPERIENCE (4)');
    await expect(panel).toContainText('knowmad mood');
    await expect(panel).toContainText('PROJECTS (2)');
    await expect(panel).toContainText('Angular-helpers');
    await expect(panel).toContainText('Angular & Nx Platform');

    // Jump to Experience via first role item
    await panel.locator('[data-testid="evidence-experience-item"]').first().click();
    await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#experience');
    await expect(page.locator('#experience-item-exp-001')).toHaveClass(/is-highlighted/);

    // Return to Skills and jump to Projects
    await page.locator('a[href="#skills"]:not(.skip-link)').first().click();
    await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#skills');

    const projectsBtn = page.locator('[data-testid="evidence-view-projects"]');
    await expect(projectsBtn).toBeVisible();
    await projectsBtn.click();

    await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#projects');
    await expect(page.locator('[data-testid="project-card"].is-highlighted')).toBeVisible();
  });

  test('should navigate from The Artist skill button to Technical Repertoire evidence panel for AI', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/#about');

    const aboutSkillButtons = page.locator('[data-testid="about-skill-tag"]');
    await expect(aboutSkillButtons).toHaveCount(6);

    const aiTagButton = aboutSkillButtons.filter({ hasText: /^AI/ }).first();
    await expect(aiTagButton).toBeVisible();
    await aiTagButton.click();

    await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#skills');

    const panel = page.locator('[data-testid="skill-evidence-panel"]');
    await expect(panel).toBeVisible();
    await expect(panel).toContainText('Evidence for AI');
    await expect(panel).toContainText('EXPERIENCE (1)');
    await expect(panel).toContainText('knowmad mood');
    await expect(panel).toContainText('PROJECTS (1)');
    await expect(panel).toContainText('AI Systems & MCPs');
    await expect(panel.locator('[data-testid="evidence-empty"]')).toHaveCount(0);

    // Verify Architectural Design and specialized skills have non-empty evidence
    await page.locator('#skill-btn-architectural-design').click();
    await expect(panel).toContainText('Evidence for Architectural Design');
    await expect(panel).toContainText('EXPERIENCE (2)');
    await expect(panel).toContainText('PROJECTS (1)');
    await expect(panel).toContainText('Angular & Nx Platform');

    await page.locator('#skill-btn-browser-apis').click();
    await expect(panel).toContainText('Evidence for Browser APIs');
    await expect(panel).toContainText('Angular-helpers');
    await expect(panel.locator('[data-testid="evidence-empty"]')).toHaveCount(0);
  });

  test('should sync URL hash without polluting history and copy section link', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    const initialHistoryLength = await page.evaluate(() => window.history.length);

    await page.locator('a[href="#skills"]:not(.skip-link)').first().click();
    await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#skills');

    await page.locator('a[href="#projects"]:not(.skip-link)').first().click();
    await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#projects');

    const afterHistoryLength = await page.evaluate(() => window.history.length);
    expect(afterHistoryLength).toBe(initialHistoryLength);

    const copyBtn = page.locator('#projects [data-testid="section-copy-link"]');
    await expect(copyBtn).toBeVisible();
    await copyBtn.click();

    const feedback = page.locator('#projects [data-testid="section-copy-link-feedback"]');
    await expect(feedback).toBeVisible();
    await expect(feedback).toHaveText('Copied');
    await expect(feedback).toHaveClass(/is-copied/);

    const status = page.locator('#projects [data-testid="section-copy-link-status"]');
    await expect(status).toContainText('Link to Featured Productions copied to clipboard');

    const clipboardText = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboardText).toMatch(/#projects$/);
  });

  test('should display visible Copy failed badge when clipboard write rejects', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'clipboard', {
        value: {
          writeText: () => Promise.reject(new Error('Clipboard blocked')),
        },
        configurable: true,
      });
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#certifications');

    const copyBtn = page.locator('#certifications [data-testid="section-copy-link"]');
    await expect(copyBtn).toBeVisible();
    await copyBtn.click();

    const feedback = page.locator('#certifications [data-testid="section-copy-link-feedback"]');
    await expect(feedback).toBeVisible();
    await expect(feedback).toHaveText('Copy failed');
    await expect(feedback).toHaveClass(/is-failed/);

    const status = page.locator('#certifications [data-testid="section-copy-link-status"]');
    await expect(status).toContainText('Unable to copy link to Credentials');
  });

  test('should enforce 44x44px minimum touch targets on mobile and tablet viewports without horizontal overflow', async ({
    page,
  }) => {
    for (const viewport of [
      { width: 390, height: 844 },
      { width: 768, height: 1024 },
    ]) {
      await page.setViewportSize(viewport);
      await page.goto('/#certifications');

      // Ensure all deferred sections render by scrolling through the page
      for (const id of [
        'about',
        'experience',
        'projects',
        'skills',
        'education',
        'certifications',
        'contact',
      ]) {
        const section = page.locator(`#${id}`);
        await section.scrollIntoViewIfNeeded();
        await expect(section).toBeVisible();
      }

      // Open skill evidence panel so overlay controls are measured too
      const angularBtn = page.locator('#skill-btn-angular');
      await angularBtn.scrollIntoViewIfNeeded();
      await expect(angularBtn).toBeVisible();
      if ((await angularBtn.getAttribute('aria-expanded')) !== 'true') {
        await angularBtn.click();
      }
      await expect(page.locator('[data-testid="skill-evidence-panel"]')).toBeVisible();

      // Open keyboard shortcuts overlay so .shortcuts-switch is measured too
      await page.keyboard.press('Shift+?');
      await expect(page.locator('#keyboard-panel')).toBeVisible();

      const selectors = [
        '[data-testid="section-copy-link"]',
        '[data-testid="project-copy-link"]',
        '[data-testid="evidence-close-btn"]',
        '[data-testid="evidence-view-experience"]',
        '[data-testid="evidence-view-projects"]',
        'button.shortcuts-switch',
        '[data-testid="experience-skills-toggle"]',
        '[data-testid="skill-btn-additional"]',
        '[data-testid="certification-link"]',
      ];

      const undersized = await page.evaluate((sels) => {
        const failures: { selector: string; width: number; height: number }[] = [];
        for (const selector of sels) {
          for (const el of Array.from(document.querySelectorAll(selector))) {
            const rect = el.getBoundingClientRect();
            if (rect.width === 0 && rect.height === 0) continue;
            if (rect.width < 43.9 || rect.height < 43.9) {
              failures.push({
                selector,
                width: Math.round(rect.width * 10) / 10,
                height: Math.round(rect.height * 10) / 10,
              });
            }
          }
        }
        return failures;
      }, selectors);

      expect(undersized, `Undersized controls at ${viewport.width}x${viewport.height}`).toEqual([]);

      const hasHorizontalOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(
        hasHorizontalOverflow,
        `Horizontal overflow at ${viewport.width}x${viewport.height}`
      ).toBe(false);

      await page.keyboard.press('Escape');
      await expect(page.locator('#keyboard-panel')).toBeHidden();
    }
  });

  test('should display and update compact mobile reel indicator below 1024px', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/#skills');

    const reelIndicator = page.locator('[data-testid="mobile-reel-indicator"]');
    await expect(reelIndicator).toBeVisible();
    await expect(reelIndicator.locator('.mobile-reel-text')).toHaveText(/REEL 05 \/ 08 • Skills/i);

    // Clicking the reel indicator opens the mobile chapter navigation menu
    await reelIndicator.click();
    await expect(reelIndicator).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#nav-list')).toBeVisible();
    await expect(page.locator('[data-testid="nav-drawer-cv-link"]')).toBeVisible();

    // Selecting Projects closes the menu and updates the reel indicator
    await page.locator('#nav-list a[href="#projects"]').click();
    await expect(reelIndicator).toHaveAttribute('aria-expanded', 'false');
    await expect(reelIndicator.locator('.mobile-reel-text')).toHaveText(
      /REEL 04 \/ 08 • Projects/i
    );
  });
});

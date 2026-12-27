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

    const status = page.locator('#projects [data-testid="section-copy-link-status"]');
    await expect(status).toContainText('Link to Featured Productions copied to clipboard');

    const clipboardText = await page.evaluate(() => navigator.clipboard.readText());
    expect(clipboardText).toMatch(/#projects$/);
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

  for (const scenario of [
    { name: 'Desktop Cinema', viewport: { width: 1280, height: 800 }, mode: 'cinema' as const },
    { name: 'Desktop Classic', viewport: { width: 1280, height: 800 }, mode: 'standard' as const },
    { name: 'Mobile', viewport: { width: 390, height: 844 }, mode: 'mobile' as const },
  ]) {
    test(`should land directly on lower experience role and featured project in ${scenario.name}`, async ({
      page,
    }) => {
      await page.setViewportSize(scenario.viewport);
      await page.goto('/#skills');

      if (scenario.mode === 'cinema') {
        await expect(page.locator('.film-container')).toHaveAttribute('data-view-mode', 'cinema');
      } else if (scenario.mode === 'standard') {
        await page.locator('.view-mode-toggle').click();
        await expect(page.locator('.film-container')).toHaveAttribute('data-view-mode', 'standard');
      }

      const assertCardTopVisible = async (selector: string) => {
        const card = page.locator(selector);
        await expect(card).toBeVisible();
        await expect(card).toHaveClass(/is-highlighted/);

        await expect
          .poll(
            async () =>
              page.evaluate(
                ({ cardSelector, isCinema }) => {
                  const el = document.querySelector<HTMLElement>(cardSelector);
                  if (!el) return { inBounds: false, top: null, minTop: null, maxTop: null };

                  const rect = el.getBoundingClientRect();
                  if (isCinema) {
                    const stage = document.querySelector<HTMLElement>('.cinema-screen-viewport');
                    const stageRect = stage?.getBoundingClientRect();
                    if (!stageRect) {
                      return { inBounds: false, top: rect.top, minTop: null, maxTop: null };
                    }
                    const minTop = stageRect.top - 2;
                    const maxTop = stageRect.bottom - 40;
                    return {
                      inBounds: rect.top >= minTop && rect.top <= maxTop,
                      top: Math.round(rect.top),
                      minTop: Math.round(minTop),
                      maxTop: Math.round(maxTop),
                    };
                  }

                  const nav = document.querySelector<HTMLElement>('.main-nav');
                  const navBottom = nav ? nav.getBoundingClientRect().bottom : 0;
                  const minTop = Math.max(0, navBottom - 2);
                  const maxTop = window.innerHeight - 40;
                  return {
                    inBounds: rect.top >= minTop && rect.top <= maxTop,
                    top: Math.round(rect.top),
                    minTop: Math.round(minTop),
                    maxTop: Math.round(maxTop),
                  };
                },
                { cardSelector: selector, isCinema: scenario.mode === 'cinema' }
              ),
            { timeout: 3000 }
          )
          .toMatchObject({ inBounds: true });

        // Highlight must still be active once the target card has landed in view
        await expect(card).toHaveClass(/is-highlighted/);
      };

      // Open Angular evidence panel and jump to lower experience role (exp-004)
      const angularBtn = page.locator('#skill-btn-angular');
      await expect(angularBtn).toBeVisible();
      await angularBtn.click();

      const panel = page.locator('[data-testid="skill-evidence-panel"]');
      await expect(panel).toBeVisible();

      await panel.locator('[data-testid="evidence-experience-item"]').last().click();
      await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#experience');
      await assertCardTopVisible('#experience-item-exp-004');

      // Return to Skills and jump to featured project (proj-005)
      if (scenario.mode === 'mobile') {
        const reelIndicator = page.locator('[data-testid="mobile-reel-indicator"]');
        await reelIndicator.click();
        await page.locator('#nav-list a[href="#skills"]').click();
      } else {
        await page.locator('a[href="#skills"]:not(.skip-link)').first().click();
      }
      await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#skills');

      await expect(panel).toBeVisible();
      await panel
        .locator('[data-testid="evidence-project-item"]')
        .filter({ hasText: 'Angular & Nx Platform' })
        .click();

      await expect.poll(() => page.evaluate(() => window.location.hash)).toMatch(/^#projects/);
      await assertCardTopVisible('#project-panel-proj-005');
    });
  }
});

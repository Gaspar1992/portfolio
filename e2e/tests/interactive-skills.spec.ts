import { expect, test } from '@playwright/test';
import { loadGeneratedProfile } from '../helpers/profile-data';

const generatedProfile = loadGeneratedProfile();
const knowmadExperience = generatedProfile.experience.find((exp) => exp.company === 'knowmad mood');
const knowmadExperienceId = knowmadExperience?.id ?? 'exp-001';

test.describe('Interactive Skills Cross-Evidence, Hash Sync & Mobile Reel', () => {
  test('should open Angular cross-evidence panel and jump to highlighted Experience and Projects', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/#skills');

    const angularBtn = page.locator('#skill-btn-angular');
    await expect(angularBtn).toBeVisible();
    await expect(angularBtn).toHaveAttribute('aria-expanded', 'false');
    await expect(angularBtn).not.toHaveAttribute('aria-controls');

    await angularBtn.click();
    await expect(angularBtn).toHaveAttribute('aria-expanded', 'true');
    await expect(angularBtn).toHaveAttribute('aria-controls', 'skill-evidence-panel');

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

    await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#skills/ai');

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

  test('should push URL hash history on explicit jumps and copy section link', async ({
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
    expect(afterHistoryLength).toBe(initialHistoryLength + 2);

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
      await expect(page.locator('app-certifications #certifications')).toBeVisible({
        timeout: 15000,
      });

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
        const target = page.locator(`app-${id} #${id}`);
        await expect
          .poll(
            async () => {
              if ((await target.count()) > 0 && (await target.first().isVisible())) {
                return true;
              }
              const placeholder = page.locator(`#${id}`);
              if ((await placeholder.count()) > 0) {
                await placeholder
                  .first()
                  .evaluate((el) => el.scrollIntoView({ behavior: 'instant' }));
              }
              return (await target.count()) > 0 && (await target.first().isVisible());
            },
            { timeout: 15000 }
          )
          .toBe(true);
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

  test('should hide mobile reel indicator at desktop width and restore Escape focus on mobile', async ({
    page,
  }) => {
    // At desktop width (1024x768), #nav-list is permanently visible so .mobile-reel-indicator must be hidden
    await page.setViewportSize({ width: 1024, height: 768 });
    await page.goto('/#skills');

    const reelIndicator = page.locator('[data-testid="mobile-reel-indicator"]');
    await expect(page.locator('#nav-list')).toBeVisible();
    await expect(reelIndicator).toBeHidden();

    // At mobile width (390x844), .mobile-reel-indicator is visible and controls the mobile drawer
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(reelIndicator).toBeVisible();
    await expect(reelIndicator.locator('.mobile-reel-text')).toHaveText(/REEL 05 \/ 08 • Skills/i);

    // Clicking the reel indicator opens the mobile chapter navigation menu
    await reelIndicator.click();
    await expect(reelIndicator).toHaveAttribute('aria-expanded', 'true');
    await expect(page.locator('#nav-list')).toBeVisible();
    await expect(page.locator('[data-testid="nav-drawer-cv-link"]')).toBeVisible();

    // Pressing Escape closes the drawer and returns focus to .mobile-reel-indicator
    await page.keyboard.press('Escape');
    await expect(reelIndicator).toHaveAttribute('aria-expanded', 'false');
    await expect(page.locator('#nav-list')).toBeHidden();
    await expect(reelIndicator).toBeFocused();

    // Re-opening via the reel indicator and selecting Projects closes the menu and updates the reel indicator
    await reelIndicator.click();
    await expect(reelIndicator).toHaveAttribute('aria-expanded', 'true');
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

      // Return to Skills and jump to featured project (proj-angular-nx-platform)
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
      await assertCardTopVisible('#project-panel-proj-angular-nx-platform');
    });
  }

  test('should showcase current role with expanded notes, open Related Production case study, and cross-link skills from Experience and Projects', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/#experience');

    const experienceItems = page.locator('[data-testid="experience-item"]');
    const expectedExperienceCount = generatedProfile.experience.length;
    expect(expectedExperienceCount).toBeGreaterThanOrEqual(1);
    await expect(experienceItems).toHaveCount(expectedExperienceCount);

    const currentRoles = page.locator('[data-testid="experience-item"].is-current');
    const expectedCurrentCount = generatedProfile.experience.filter((exp) => exp.isCurrent).length;
    expect(expectedCurrentCount).toBeGreaterThanOrEqual(1);
    await expect(currentRoles).toHaveCount(expectedCurrentCount);

    const take01 = page.locator(`#experience-item-${knowmadExperienceId}`);
    await expect(take01).toHaveClass(/is-current/);
    await expect(take01.locator('[data-testid="experience-current-badge"]')).toHaveText(
      'HEADLINER · CURRENT ROLE'
    );
    await expect(take01.locator('[data-testid="experience-notes-toggle"]')).toHaveAttribute(
      'aria-expanded',
      'true'
    );
    await expect(take01.locator('[data-testid="experience-scope"]')).toBeVisible();
    await expect(take01.locator('[data-testid="experience-impact"]')).toBeVisible();

    // Non-current roles remain collapsed by default
    const previousRoles = page.locator('[data-testid="experience-item"]:not(.is-current)');
    const expectedPreviousCount = generatedProfile.experience.filter(
      (exp) => !exp.isCurrent
    ).length;
    expect(expectedPreviousCount).toBeGreaterThanOrEqual(1);
    await expect(previousRoles).toHaveCount(expectedPreviousCount);

    let collapsedToggleCount = 0;
    for (let i = 0; i < expectedPreviousCount; i++) {
      const prevRole = previousRoles.nth(i);
      await expect(prevRole.locator('[data-testid="experience-current-badge"]')).toHaveCount(0);
      await expect(prevRole.locator('[data-testid="experience-notes-panel"]')).toHaveCount(0);

      const notesToggle = prevRole.locator('[data-testid="experience-notes-toggle"]');
      if ((await notesToggle.count()) > 0) {
        await expect(notesToggle).toHaveAttribute('aria-expanded', 'false');
        collapsedToggleCount += 1;
      }
    }
    expect(collapsedToggleCount).toBeGreaterThanOrEqual(1);

    // Related Productions chips on TAKE 01
    const relatedChips = take01.locator('[data-testid="experience-related-project-chip"]');
    await expect(relatedChips).toHaveCount(2);
    await expect(relatedChips.nth(0)).toContainText('Angular & Nx Platform');
    await expect(relatedChips.nth(1)).toContainText('AI Systems & MCPs');

    // Clicking Angular & Nx Platform chip jumps to #projects/angular-nx-platform and highlights panel
    await relatedChips.nth(0).click();
    await expect
      .poll(() => page.evaluate(() => window.location.hash))
      .toBe('#projects/angular-nx-platform');

    const nxPanel = page.locator('#project-panel-proj-angular-nx-platform');
    await expect(nxPanel).toBeVisible();
    await expect(nxPanel).toHaveClass(/is-highlighted/);

    // Clicking Nx Monorepo technology button in #projects opens Evidence for Nx monorepo in #skills
    const nxTechBtn = nxPanel
      .locator('[data-testid="project-skill-tag"]')
      .filter({ hasText: 'Nx Monorepo' });
    await expect(nxTechBtn).toBeVisible();
    await nxTechBtn.click();

    await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#skills/nx-monorepo');
    const evidencePanel = page.locator('[data-testid="skill-evidence-panel"]');
    await expect(evidencePanel).toBeVisible();
    await expect(evidencePanel).toContainText('Evidence for Nx monorepo');

    // Return to #experience and click TypeScript skill button to open Evidence for TypeScript
    await page.locator('a[href="#experience"]:not(.skip-link)').first().click();
    await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#experience');

    const tsSkillBtn = take01
      .locator('[data-testid="experience-skill-tag"]')
      .filter({ hasText: 'TypeScript' });
    await expect(tsSkillBtn).toBeVisible();
    await tsSkillBtn.click();

    await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#skills/typescript');
    await expect(evidencePanel).toBeVisible();
    await expect(evidencePanel).toContainText('Evidence for TypeScript');
  });
});
